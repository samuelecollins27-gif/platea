import { PREMIERE_TAGS, PROJECTION_ORDER, RE_RELEASE_TAGS, VO_TAGS, formatParts, isPremiere, isReRelease, isYearOnly, projectionsFromTags } from './format'
import { festivalFromTag, festivalFromTags, hallFromTags } from './festivals'
import { sameFilm, screeningKey } from './titleKey'
import { safeSet } from './storage'
import JSZip from 'jszip'
import { parseCSV } from './csv'
import { fromLongList } from '../data/theaters'
import { cityNames } from './abroad'
import type { Screening, Theater } from '../types'

export interface ImportReport {
  fileName: string
  total: number
  kept: Screening[]
  autoPlaced: number
  duplicates: number
  notCinema: number
  /** most used tags in the file, to help when nothing matched */
  topTags: string[]
  /** films of the file taken out of the diary by hand: not added again */
  removed: Screening[]
  /** films imported earlier and still unplaced that a cinema tag now places */
  placements: { id: string; theaterId: string | null; tags: string[] }[]
  /** films already in the diary that the file changes or fills in */
  updates: { id: string; patch: Partial<Screening> }[]
  /** how many of them changed in something you can see (rating, date, format…), new cinemas aside */
  changed: number
  /** cinema names from tags like "📽️ arcadia" that match no known cinema */
  unknownCinemas: string[]
  /** films imported earlier from Letterboxd that are no longer cinema entries of this diary (deleted, or tag removed) */
  stale: string[]
  /** films seen at a festival, among those read */
  atFestival: number
  /** films with a festival's tag but seen on other days or elsewhere: left without the festival */
  offFestival: number
  /** rows with no watched date: not logged in the diary */
  notLogged: number
}

export type ImportErrorCode = 'empty' | 'noColumns' | 'noDiary'
export class ImportError extends Error {
  code: ImportErrorCode
  constructor(code: ImportErrorCode) { super(code); this.code = code }
}

/**
 * Rows the import skips are not kept, so films under a tag it learned later need the file again.
 * Raise this when new tags let in films skipped before: the home page then suggests importing again.
 */
const TAGS_VERSION = '2026-12-22'
const TAGS_KEY = 'platea:import:tags'
export const tagsAreNew = () => localStorage.getItem(TAGS_KEY) !== TAGS_VERSION
/** After an import, or when the suggestion is closed. */
export const tagsAreRead = () => { safeSet(TAGS_KEY, TAGS_VERSION) }

/** Tags that mark a diary entry as watched at the cinema. Emoji are compared without variation selectors. */
const CINEMA_TAGS = new Set(['cinema', '📽', '🎥', '🎬', '🎟'])
const TAG_PREFIX = 'cinema-'
/** "📽 oz", "📽-moretto", "🎬 eden": a cinema emoji followed by the cinema's name */
const EMOJI_NAMED = /^(📽|🎥|🎬|🎟)[\s\-_:]*(.+)$/u

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '')
/** Extra names people use for the built-in cinemas. */
const ALIASES: Record<string, string> = { moca: 'moca', centroperlenuoveculture: 'moca', morettosottolestelle: 'moretto-stelle', nuovoeden: 'eden', multisalaoz: 'oz', castello: 'arena', arenacastello: 'arena', arcadiadimelzo: 'arcadia', anteo: 'lo-anteo-palazzo-del-cinema-milano', anteocitylife: 'lo-citylife-anteo-milano', beltrade: 'lo-cinema-beltrade-milano', castlebar: 'mayomovieworld', mayo: 'mayomovieworld' }

/** The cinema name a tag points at ("📽 oz" → "oz", "cinema-eden" → "eden"), or null. Expects a normalized tag. */
export function cinemaNameFromTag(tag: string): string | null {
  const m = tag.match(EMOJI_NAMED)
  if (m) return m[2].trim()
  if (tag.startsWith(TAG_PREFIX)) return tag.slice(TAG_PREFIX.length)
  return null
}

/** Tags that mean a format, not a cinema, even when a cinema has the same name ("arena"). */
const FORMAT_WORDS = new Set(['imax', '3d', '70mm', '35mm', 'open-air', 'arena', 'digital', 'digitale'])

/**
 * A tag that is only a cinema's name ("eden", "oz", "nuovo eden"), with no 📽️ or "cinema-" in
 * front. Only the cinemas we ship for Brescia and nearby (and ones the user added) count, so
 * ordinary tags don't match one of the hundreds of other cinemas by chance. Expects a normalized tag.
 */
export function plainCinemaTag(tag: string, theaters: Theater[]): string | null {
  if (FORMAT_WORDS.has(tag) || VO_TAGS.test(tag) || RE_RELEASE_TAGS.test(tag) || CINEMA_TAGS.has(tag)) return null
  if (cinemaNameFromTag(tag)) return null
  // …unless it is one of the names above, which can only mean that cinema
  const alias = ALIASES[slug(tag)]
  return resolveCinema(tag, theaters.filter((t) => !fromLongList(t.id) || t.id === alias))
}

/** The cinema a set of tags points at: "📽️ oz" / "cinema-oz" first, then a bare name like "oz". */
function cinemaFromTags(tags: string[], theaters: Theater[], unknown?: Set<string>): string | null {
  for (const t of tags) {
    const name = cinemaNameFromTag(t)
    if (!name) continue
    const id = resolveCinema(name, theaters)
    if (id) return id
    if (!festivalFromTag(t)) unknown?.add(name)
  }
  for (const t of tags) {
    const id = plainCinemaTag(t, theaters)
    if (id) return id
  }
  return null
}

/** For films not yet placed, finds their cinema from the saved tags (e.g. after a cinema is added). */
export function placeFromTags(screenings: Screening[], theaters: Theater[]): { id: string; theaterId: string }[] {
  const out: { id: string; theaterId: string }[] = []
  for (const s of screenings) {
    // '' = taken off by hand: the tag doesn't put it back
    if (s.theaterId || s.theaterId === '' || !s.tags) continue
    const id = cinemaFromTags(s.tags, theaters)
    if (id) out.push({ id: s.id, theaterId: id })
  }
  return out
}

const short = (n: string) => slug(n.replace(/^((cinema|multisala|arena|cine|teatro)\s+)+/i, ''))

/** What a tag can say to mean each cinema, worked out once: an import asks for hundreds of films, among over a thousand cinemas. */
const spellings = new WeakMap<Theater, { id: string; names: Set<string> }>()
function spelled(t: Theater) {
  let s = spellings.get(t)
  if (!s) {
    // the lists of all Italy and of the world have dozens of "Cinema Italia" and "Odeon": those match only with their town ("eden prato")
    const towns = cityNames(t)
    const names = !/^(it|w)-/.test(t.id) || t.main ? [t.name] : [...towns.map((c) => `${t.name} ${c}`), ...(towns.some((c) => slug(t.name).includes(slug(c))) ? [t.name] : [])]
    s = { id: slug(t.id), names: new Set(names.flatMap((n) => [`=${slug(n)}`, `~${short(n)}`])) }
    spellings.set(t, s)
  }
  return s
}

/** Finds a cinema by id, name or alias: "oz", "moretto", "mo.ca", "nuovo-eden"… */
export function resolveCinema(name: string, theaters: Theater[]): string | null {
  const k = slug(name)
  if (!k) return null
  const ks = short(name)
  for (const key of [k, ks]) if (ALIASES[key] && theaters.some((t) => t.id === ALIASES[key])) return ALIASES[key]
  const byId = theaters.find((t) => spelled(t).id === k || spelled(t).id === ks)
  if (byId) return byId.id
  // same name in several towns ("Cinema Eden"): the built-in Brescia cinemas come first, then Brescia, then the rest
  const named = theaters.filter((t) => spelled(t).names.has(`=${k}`) || spelled(t).names.has(`~${ks}`))
  const rank = (t: Theater) => (fromLongList(t.id) ? 2 : 0) + (t.city === 'Brescia' ? 0 : 1) + (t.hidden ? 4 : 0)
  return named.sort((a, b) => rank(a) - rank(b))[0]?.id ?? null
}

/** Lowercase, trim and drop emoji variation selectors so "📽️" and "📽" match. */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/[\uFE0E\uFE0F]/g, '')
}

/** Tags a diary entry must carry to be imported: "cinema", 📽️ (or 🎬 🎟️), or "cinema-<theater id>". Expects normalized tags. */
export function isCinemaTag(tag: string): boolean {
  return CINEMA_TAGS.has(tag) || tag.startsWith(TAG_PREFIX) || EMOJI_NAMED.test(tag)
}

const isVO = (tags: string[]) => tags.some((t) => VO_TAGS.test(t))
const isOpenAir = (tags: string[]) => tags.includes('open-air') || tags.includes('arena')
const countChanged = (updates: ImportReport['updates']) => updates.filter((u) => Object.keys(u.patch).some((k) => !['tags', 'lb', 'theaterId'].includes(k))).length

/**
 * What a film already imported takes from its row in a newer export: only what changed on Letterboxd
 * since the last import, so a cinema, rating or VO corrected here by hand stays as it is.
 */
function changesFrom(row: Screening, old: Screening, theaters: Theater[]): Partial<Screening> {
  const patch: Partial<Screening> = {}
  const tags = row.tags ?? [], before = old.tags ?? []
  if (tags.join() !== before.join()) patch.tags = tags
  // the cinema tag is new or different, not just at odds with a cinema picked by hand
  if (old.theaterId && row.theaterId && row.theaterId !== old.theaterId && row.theaterId !== cinemaFromTags(before, theaters)) patch.theaterId = row.theaterId
  const is = formatParts(old)
  if (isVO(tags) !== isVO(before) && isVO(tags) !== is.vo) patch.vo = isVO(tags)
  if (isOpenAir(tags) !== isOpenAir(before) && isOpenAir(tags) !== is.openAir) patch.openAir = isOpenAir(tags)
  const again = tags.some((t) => RE_RELEASE_TAGS.test(t))
  if (again !== before.some((t) => RE_RELEASE_TAGS.test(t)) && again !== isReRelease(old)) patch.reRelease = again
  const premiere = tags.some((t) => PREMIERE_TAGS.test(t))
  if (premiere !== before.some((t) => PREMIERE_TAGS.test(t)) && premiere !== isPremiere(old)) patch.premiere = premiere
  const extra = projectionsFromTags(tags).filter((f) => !projectionsFromTags(before).includes(f) && !is.projections.includes(f))
  if (extra.length && old.projections) { patch.projections = PROJECTION_ORDER.filter((f) => is.projections.includes(f) || extra.includes(f)); patch.format = patch.projections[0] }
  // films from before `lb` existed: the edit form always leaves a projections list, so one that the tags don't explain means edited here
  const edited = !!old.projections && old.projections.join() !== projectionsFromTags(before).join() || old.projections?.length === 0
  const last = old.lb ?? (edited ? row.lb! : { rating: old.rating, date: old.date })
  if (row.rating !== last.rating && row.rating !== old.rating) patch.rating = row.rating
  if (row.date !== last.date && row.date !== old.date) patch.date = row.date
  if (!old.lb || old.lb.rating !== row.rating || old.lb.date !== row.date) patch.lb = row.lb
  return patch
}

/** Logged here with only the year: it can be a row of that year, unless the two name different cinemas. */
const sameYearOnly = (row: Screening, s: Screening) => isYearOnly(s.date) && row.date.startsWith(s.date) && !(s.theaterId && row.theaterId && s.theaterId !== row.theaterId)

/** Films logged here with the exact day first, so one with only a year is never linked in their place. */
const exactFirst = (list: Screening[]) => [...list].sort((a, b) => Number(isYearOnly(a.date)) - Number(isYearOnly(b.date)))

/** A film logged here with no Letterboxd link that could be this row: same day (or year, if that's all we have), film year not in conflict. */
const canLink = (row: Screening, s: Screening) => !!row.letterboxdUri && !s.letterboxdUri && (s.date === row.date || sameYearOnly(row, s)) && !(s.year && row.year && Math.abs(s.year - row.year) > 1)

/** Ties a film logged here to its Letterboxd entry: what was written here stays, the gaps are filled in. */
const linkPatch = (row: Screening, s: Screening): Partial<Screening> => ({
  letterboxdUri: row.letterboxdUri,
  tags: row.tags,
  lb: row.lb,
  ...(isYearOnly(s.date) ? { date: row.date } : {}),
  ...(s.year ? {} : { year: row.year }),
  ...(s.rating ? {} : { rating: row.rating }),
  ...(s.theaterId ? {} : { theaterId: row.theaterId }),
  ...(s.rewatch === undefined && row.rewatch ? { rewatch: true } : {}),
})

/**
 * Second look at the films an import would add: one logged here on the same day under a translated
 * title ("Storie Parallele" / "Parallel Tales") is linked instead of added again.
 */
export async function adoptTranslated(r: ImportReport, existing: Screening[], same: (a: Screening, b: Screening) => Promise<boolean>): Promise<ImportReport> {
  const taken = new Set(r.updates.map((u) => u.id))
  const candidates = exactFirst(existing)
  const kept: Screening[] = []
  const updates = [...r.updates]
  let { autoPlaced, duplicates } = r
  for (const row of r.kept) {
    let hand: Screening | undefined
    for (const s of candidates) if (!hand && !taken.has(s.id) && canLink(row, s) && (await same(row, s))) hand = s
    if (!hand) { kept.push(row); continue }
    taken.add(hand.id)
    updates.push({ id: hand.id, patch: linkPatch(row, hand) })
    duplicates++
    if (row.theaterId || row.festival) autoPlaced--
  }
  return { ...r, kept, updates, autoPlaced, duplicates, changed: countChanged(updates), stale: r.stale.filter((id) => !taken.has(id)) }
}

/**
 * Reads Letterboxd's diary.csv and returns only entries tagged "cinema" (or "cinema-<id>").
 * A "cinema-<id>" tag matching a known theater places the screening automatically.
 */
export function importDiary(
  csv: string,
  fileName: string,
  theaters: Theater[],
  existing: Screening[],
  makeId: () => string = () => crypto.randomUUID(),
  /** the file is the whole diary (Letterboxd's diary.csv): earlier imports missing from it are reported as stale */
  full = true,
  /** the films taken out by hand, by screeningKey */
  takenOut: Set<string> = new Set(),
): ImportReport {
  const rows = parseCSV(csv)
  if (rows.length === 0) throw new ImportError('empty')
  const head = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => head.indexOf(name)
  const iName = col('name'), iYear = col('year'), iUri = col('letterboxd uri'), iRating = col('rating')
  const iRewatch = col('rewatch'), iTags = col('tags'), iWatched = col('watched date'), iDate = col('date')
  if (iName < 0 || iTags < 0) {
    throw new ImportError('noColumns')
  }
  const byKey = new Map(existing.map((s) => [screeningKey(s), s]))
  const added = new Set<string>()
  // entries with no Letterboxd link yet, which a row of the file may turn out to be
  const unlinked = exactFirst(existing.filter((s) => !s.letterboxdUri))
  const matched = new Set<string>()
  const updates: ImportReport['updates'] = []
  const placements: ImportReport['placements'] = []
  const unknown = new Set<string>()
  const kept: Screening[] = []
  const removed: Screening[] = []
  let total = 0, autoPlaced = 0, duplicates = 0, notCinema = 0, notLogged = 0, atFestival = 0, offFestival = 0
  const seen = new Set<string>()
  const tagCounts = new Map<string, number>()

  for (const row of rows.slice(1)) {
    const title = (row[iName] ?? '').trim()
    if (!title) continue
    total++
    const tags = (row[iTags] ?? '').split(',').map(normalizeTag).filter(Boolean)
    for (const t of tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
    const date = ((iWatched >= 0 ? row[iWatched] : iDate >= 0 ? row[iDate] : '') || '').trim()
    const tagged = cinemaFromTags(tags, theaters)
    const festival = festivalFromTags(tags, date, theaters.find((t) => t.id === tagged))
    // a festival's tag is enough on its own when the date agrees
    if (!festival && !tags.some(isCinemaTag) && !tags.some((t) => plainCinemaTag(t, theaters))) { notCinema++; continue }
    // marked as watched but never logged with a date: not a screening
    if (!/^\d{4}-\d{2}-\d{2}/.test(date)) { notLogged++; continue }
    const letterboxdUri = iUri >= 0 && row[iUri] ? row[iUri].trim() : undefined
    const key = screeningKey({ title, date, letterboxdUri })
    seen.add(key)
    const theaterId = cinemaFromTags(tags, theaters, unknown)
    if (festival) atFestival++
    else if (tags.some(festivalFromTag)) offFestival++
    const rating = iRating >= 0 ? Number(row[iRating]) : NaN
    const year = iYear >= 0 ? Number(row[iYear]) : NaN
    const entry: Screening = {
      id: '',
      title,
      year: Number.isFinite(year) && year > 0 ? year : undefined,
      date,
      theaterId,
      festival,
      screen: hallFromTags(tags, festival),
      format: projectionsFromTags(tags)[0] ?? 'Digital',
      projections: projectionsFromTags(tags).length ? projectionsFromTags(tags) : undefined,
      openAir: isOpenAir(tags) || undefined,
      vo: isVO(tags) || undefined,
      reRelease: tags.some((t) => RE_RELEASE_TAGS.test(t)) || undefined,
      premiere: tags.some((t) => PREMIERE_TAGS.test(t)) || undefined,
      rating: Number.isFinite(rating) && rating > 0 ? rating : undefined,
      rewatch: iRewatch >= 0 ? row[iRewatch]?.trim().toLowerCase() === 'yes' : undefined,
      letterboxdUri,
      tags,
      source: 'letterboxd',
    }
    entry.lb = { rating: entry.rating, date }
    if (added.has(key)) { duplicates++; continue }
    const old = byKey.get(key)
    if (old && !matched.has(old.id)) {
      duplicates++
      matched.add(old.id)
      // one whose cinema was taken off by hand only follows a tag that changed
      const takenOff = old.theaterId === '' && theaterId === cinemaFromTags(old.tags ?? [], theaters)
      if (!old.theaterId && !takenOff) placements.push({ id: old.id, theaterId, tags })
      const patch = changesFrom(entry, old, theaters)
      if (Object.keys(patch).length) updates.push({ id: old.id, patch })
      continue
    }
    const hand = unlinked.find((s) => !matched.has(s.id) && canLink(entry, s) && sameFilm(s.title, title))
    if (hand) {
      duplicates++
      matched.add(hand.id)
      updates.push({ id: hand.id, patch: linkPatch(entry, hand) })
      continue
    }
    added.add(key)
    if (takenOut.has(key)) { removed.push({ ...entry, id: makeId() }); continue }
    if (theaterId || festival) autoPlaced++
    kept.push({ ...entry, id: makeId() })
  }
  const topTags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t)
  const stale = full && total > 0
    ? existing.filter((s) => s.source === 'letterboxd' && !matched.has(s.id) && !seen.has(screeningKey(s))).map((s) => s.id)
    : []
  return { fileName, total, kept, removed, autoPlaced, duplicates, notCinema, topTags, placements, updates, changed: countChanged(updates), unknownCinemas: [...unknown], stale, notLogged, atFestival, offFestival }
}

/** Accepts either diary.csv or the whole Letterboxd export ZIP. */
export async function readDiaryFile(file: File): Promise<{ csv: string; name: string; full: boolean }> {
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
    const zip = await JSZip.loadAsync(file)
    const entry = pickDiary(Object.values(zip.files).filter((f) => !f.dir).map((f) => f.name))
    if (!entry) throw new ImportError('noDiary')
    return { csv: await zip.files[entry].async('string'), name: `${file.name} › ${entry}`, full: true }
  }
  return { csv: await file.text(), name: file.name, full: /^diary\.csv$/i.test(file.name) }
}

/**
 * The export ZIP also holds deleted/diary.csv and orphaned/diary.csv (entries removed from the
 * diary): only the real diary counts, the one closest to the top of the archive.
 */
export function pickDiary(names: string[]): string | undefined {
  return names
    .filter((n) => /(^|\/)diary\.csv$/i.test(n) && !/(^|\/)(deleted|orphaned)\//i.test(n))
    .sort((a, b) => a.split('/').length - b.split('/').length)[0]
}
