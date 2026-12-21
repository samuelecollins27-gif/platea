import { PROJECTION_ORDER, RE_RELEASE_TAGS, VO_TAGS, formatParts, projectionsFromTags } from './format'
import JSZip from 'jszip'
import { parseCSV } from './csv'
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
  /** films imported earlier and still unplaced that a cinema tag now places */
  placements: { id: string; theaterId: string | null; tags: string[] }[]
  /** films already in the diary whose tags, VO or re-release flag the file now fills in */
  updates: { id: string; patch: Partial<Screening> }[]
  /** cinema names from tags like "📽️ arcadia" that match no known cinema */
  unknownCinemas: string[]
  /** films imported earlier from Letterboxd that are no longer cinema entries of this diary (deleted, or tag removed) */
  stale: string[]
  /** rows with no watched date: not logged in the diary */
  notLogged: number
}

export type ImportErrorCode = 'empty' | 'noColumns' | 'noDiary'
export class ImportError extends Error {
  code: ImportErrorCode
  constructor(code: ImportErrorCode) { super(code); this.code = code }
}

/** Tags that mark a diary entry as watched at the cinema. Emoji are compared without variation selectors. */
const CINEMA_TAGS = new Set(['cinema', '📽', '🎬', '🎟'])
const TAG_PREFIX = 'cinema-'
/** "📽 oz", "📽-moretto", "🎬 eden": a cinema emoji followed by the cinema's name */
const EMOJI_NAMED = /^(📽|🎬|🎟)[\s\-_:]*(.+)$/u

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '')
/** Extra names people use for the built-in cinemas. */
const ALIASES: Record<string, string> = { moca: 'moca', centroperlenuoveculture: 'moca', morettosottolestelle: 'moretto-stelle', nuovoeden: 'eden', multisalaoz: 'oz', castello: 'arena', arenacastello: 'arena' }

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
 * ordinary tags don't match one of the hundreds of Lombardy cinemas by chance. Expects a normalized tag.
 */
export function plainCinemaTag(tag: string, theaters: Theater[]): string | null {
  if (FORMAT_WORDS.has(tag) || VO_TAGS.test(tag) || RE_RELEASE_TAGS.test(tag) || CINEMA_TAGS.has(tag)) return null
  if (cinemaNameFromTag(tag)) return null
  return resolveCinema(tag, theaters.filter((t) => !t.id.startsWith('lo-')))
}

/** The cinema a set of tags points at: "📽️ oz" / "cinema-oz" first, then a bare name like "oz". */
function cinemaFromTags(tags: string[], theaters: Theater[], unknown?: Set<string>): string | null {
  for (const t of tags) {
    const name = cinemaNameFromTag(t)
    if (!name) continue
    const id = resolveCinema(name, theaters)
    if (id) return id
    unknown?.add(name)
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
    if (s.theaterId || !s.tags) continue
    const id = cinemaFromTags(s.tags, theaters)
    if (id) out.push({ id: s.id, theaterId: id })
  }
  return out
}

/** Finds a cinema by id, name or alias: "oz", "moretto", "mo.ca", "nuovo-eden"… */
export function resolveCinema(name: string, theaters: Theater[]): string | null {
  const short = (n: string) => slug(n.replace(/^((cinema|multisala|arena|cine|teatro)\s+)+/i, ''))
  const k = slug(name)
  if (!k) return null
  const ks = short(name)
  for (const key of [k, ks]) if (ALIASES[key] && theaters.some((t) => t.id === ALIASES[key])) return ALIASES[key]
  const byId = theaters.find((t) => slug(t.id) === k || slug(t.id) === ks)
  if (byId) return byId.id
  // same name in several towns ("Cinema Eden"): the built-in Brescia cinemas come first, then Brescia, then the rest
  const named = theaters.filter((t) => slug(t.name) === k || short(t.name) === ks)
  const rank = (t: Theater) => (t.id.startsWith('lo-') ? 2 : 0) + (t.city === 'Brescia' ? 0 : 1) + (t.hidden ? 4 : 0)
  return named.sort((a, b) => rank(a) - rank(b))[0]?.id ?? null
}

/** Lowercase, trim and drop emoji variation selectors so "📽️" and "📽" match. */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/[\uFE0E\uFE0F]/g, '')
}

export function screeningKey(s: Pick<Screening, 'title' | 'date' | 'letterboxdUri'>): string {
  return s.letterboxdUri ? s.letterboxdUri : `${s.title.toLowerCase()}|${s.date}`
}

/** Tags a diary entry must carry to be imported: "cinema", 📽️ (or 🎬 🎟️), or "cinema-<theater id>". Expects normalized tags. */
export function isCinemaTag(tag: string): boolean {
  return CINEMA_TAGS.has(tag) || tag.startsWith(TAG_PREFIX) || EMOJI_NAMED.test(tag)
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
  const known = new Set(existing.map(screeningKey))
  const unplacedByKey = new Map(existing.filter((s) => !s.theaterId).map((s) => [screeningKey(s), s.id]))
  const byKey = new Map(existing.map((s) => [screeningKey(s), s]))
  const updates: ImportReport['updates'] = []
  const placements: ImportReport['placements'] = []
  const unknown = new Set<string>()
  const kept: Screening[] = []
  let total = 0, autoPlaced = 0, duplicates = 0, notCinema = 0, notLogged = 0
  const seen = new Set<string>()
  const tagCounts = new Map<string, number>()

  for (const row of rows.slice(1)) {
    const title = (row[iName] ?? '').trim()
    if (!title) continue
    total++
    const tags = (row[iTags] ?? '').split(',').map(normalizeTag).filter(Boolean)
    for (const t of tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
    if (!tags.some(isCinemaTag) && !tags.some((t) => plainCinemaTag(t, theaters))) { notCinema++; continue }
    const date = ((iWatched >= 0 ? row[iWatched] : iDate >= 0 ? row[iDate] : '') || '').trim()
    // marked as watched but never logged with a date: not a screening
    if (!/^\d{4}-\d{2}-\d{2}/.test(date)) { notLogged++; continue }
    const letterboxdUri = iUri >= 0 && row[iUri] ? row[iUri].trim() : undefined
    const key = screeningKey({ title, date, letterboxdUri })
    seen.add(key)
    const theaterId = cinemaFromTags(tags, theaters, unknown)
    if (known.has(key)) {
      duplicates++
      const prev = unplacedByKey.get(key)
      if (prev) { placements.push({ id: prev, theaterId, tags }); unplacedByKey.delete(key) }
      // films imported before tags, VO or re-release were read: fill them in, never take a flag away
      const old = byKey.get(key)
      if (old) {
        const patch: Partial<Screening> = {}
        if (!prev && !old.tags?.length) patch.tags = tags
        // the tag names a cinema and the film sits somewhere else: the tag is right
        if (!prev && theaterId && old.source === 'letterboxd' && old.theaterId !== theaterId) { patch.theaterId = theaterId; patch.tags = tags }
        if (tags.some((t) => VO_TAGS.test(t)) && !formatParts(old).vo) patch.vo = true
        if (tags.some((t) => RE_RELEASE_TAGS.test(t)) && !old.reRelease) patch.reRelease = true
        // tags added on Letterboxd since the last import (e.g. "3d"): keep them, and add any new projection
        const added = tags.filter((t) => !(patch.tags ?? old.tags ?? []).includes(t))
        if (added.length && old.tags?.length && !patch.tags) patch.tags = [...old.tags, ...added]
        const had = formatParts(old).projections
        const extra = projectionsFromTags(tags).filter((f) => !had.includes(f))
        if (extra.length && old.projections) { patch.projections = PROJECTION_ORDER.filter((f) => had.includes(f) || extra.includes(f)); patch.format = patch.projections[0] }
        if ((tags.includes('open-air') || tags.includes('arena')) && !formatParts(old).openAir) patch.openAir = true
        if (Object.keys(patch).length) updates.push({ id: old.id, patch })
      }
      continue
    }
    known.add(key)
    if (theaterId) autoPlaced++
    const rating = iRating >= 0 ? Number(row[iRating]) : NaN
    const year = iYear >= 0 ? Number(row[iYear]) : NaN
    kept.push({
      id: makeId(),
      title,
      year: Number.isFinite(year) && year > 0 ? year : undefined,
      date,
      theaterId,
      format: projectionsFromTags(tags)[0] ?? 'Digital',
      projections: projectionsFromTags(tags).length ? projectionsFromTags(tags) : undefined,
      openAir: tags.includes('open-air') || tags.includes('arena') || undefined,
      vo: tags.some((t) => VO_TAGS.test(t)) || undefined,
      reRelease: tags.some((t) => RE_RELEASE_TAGS.test(t)) || undefined,
      rating: Number.isFinite(rating) && rating > 0 ? rating : undefined,
      rewatch: iRewatch >= 0 ? row[iRewatch]?.trim().toLowerCase() === 'yes' : undefined,
      letterboxdUri,
      tags,
      source: 'letterboxd',
    })
  }
  const topTags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t)
  const stale = full && total > 0
    ? existing.filter((s) => s.source === 'letterboxd' && !seen.has(screeningKey(s))).map((s) => s.id)
    : []
  return { fileName, total, kept, autoPlaced, duplicates, notCinema, topTags, placements, updates, unknownCinemas: [...unknown], stale, notLogged }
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
