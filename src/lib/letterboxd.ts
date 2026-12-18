import { RE_RELEASE_TAGS, VO_TAGS, formatParts } from './format'
import JSZip from 'jszip'
import { parseCSV } from './csv'
import type { Format, Screening, Theater } from '../types'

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

/** For films not yet placed, finds their cinema from the saved tags (e.g. after a cinema is added). */
export function placeFromTags(screenings: Screening[], theaters: Theater[]): { id: string; theaterId: string }[] {
  const out: { id: string; theaterId: string }[] = []
  for (const s of screenings) {
    if (s.theaterId || !s.tags) continue
    for (const t of s.tags) {
      const name = cinemaNameFromTag(t)
      const id = name ? resolveCinema(name, theaters) : null
      if (id) { out.push({ id: s.id, theaterId: id }); break }
    }
  }
  return out
}

/** Finds a cinema by id, name or alias: "oz", "moretto", "mo.ca", "nuovo-eden"… */
export function resolveCinema(name: string, theaters: Theater[]): string | null {
  const k = slug(name)
  if (!k) return null
  if (ALIASES[k] && theaters.some((t) => t.id === ALIASES[k])) return ALIASES[k]
  const short = (n: string) => slug(n.replace(/^(cinema|multisala|arena|cine|teatro)\s+/i, ''))
  return theaters.find((t) => slug(t.id) === k)?.id
    ?? theaters.find((t) => slug(t.name) === k || short(t.name) === k)?.id
    ?? null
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

function formatFromTags(tags: string[]): Format {
  if (tags.includes('imax')) return 'IMAX'
  if (tags.includes('70mm')) return '70mm'
  if (tags.includes('35mm')) return '35mm'
  if (tags.includes('open-air') || tags.includes('arena')) return 'Open air'
  return 'Digital'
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
  let total = 0, autoPlaced = 0, duplicates = 0, notCinema = 0
  const tagCounts = new Map<string, number>()

  for (const row of rows.slice(1)) {
    const title = (row[iName] ?? '').trim()
    if (!title) continue
    total++
    const tags = (row[iTags] ?? '').split(',').map(normalizeTag).filter(Boolean)
    for (const t of tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
    if (!tags.some(isCinemaTag)) { notCinema++; continue }
    const date = ((iWatched >= 0 && row[iWatched]) || (iDate >= 0 ? row[iDate] : '') || '').trim()
    const letterboxdUri = iUri >= 0 && row[iUri] ? row[iUri].trim() : undefined
    const key = screeningKey({ title, date, letterboxdUri })
    let theaterId: string | null = null
    for (const t of tags) {
      const name = cinemaNameFromTag(t)
      if (!name) continue
      const id = resolveCinema(name, theaters)
      if (id) { theaterId = id; break }
      unknown.add(name)
    }
    if (known.has(key)) {
      duplicates++
      const prev = unplacedByKey.get(key)
      if (prev) { placements.push({ id: prev, theaterId, tags }); unplacedByKey.delete(key) }
      // films imported before tags, VO or re-release were read: fill them in, never take a flag away
      const old = byKey.get(key)
      if (old) {
        const patch: Partial<Screening> = {}
        if (!prev && !old.tags?.length) patch.tags = tags
        if (tags.some((t) => VO_TAGS.test(t)) && !formatParts(old).vo) patch.vo = true
        if (tags.some((t) => RE_RELEASE_TAGS.test(t)) && !old.reRelease) patch.reRelease = true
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
      format: formatFromTags(tags),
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
  return { fileName, total, kept, autoPlaced, duplicates, notCinema, topTags, placements, updates, unknownCinemas: [...unknown] }
}

/** Accepts either diary.csv or the whole Letterboxd export ZIP. */
export async function readDiaryFile(file: File): Promise<{ csv: string; name: string }> {
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
    const zip = await JSZip.loadAsync(file)
    const entry = Object.values(zip.files).find((f) => !f.dir && /(^|\/)diary\.csv$/i.test(f.name))
    if (!entry) throw new ImportError('noDiary')
    return { csv: await entry.async('string'), name: `${file.name} › diary.csv` }
  }
  return { csv: await file.text(), name: file.name }
}
