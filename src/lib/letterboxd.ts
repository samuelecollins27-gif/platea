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
}

export class ImportError extends Error {}

/** Tags that mark a diary entry as watched at the cinema. Emoji are compared without variation selectors. */
const CINEMA_TAGS = new Set(['cinema', '📽', '🎬', '🎟'])
const TAG_PREFIX = 'cinema-'

/** Lowercase, trim and drop emoji variation selectors so "📽️" and "📽" match. */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/[\uFE0E\uFE0F]/g, '')
}

export function screeningKey(s: Pick<Screening, 'title' | 'date' | 'letterboxdUri'>): string {
  return s.letterboxdUri ? s.letterboxdUri : `${s.title.toLowerCase()}|${s.date}`
}

/** Tags a diary entry must carry to be imported: "cinema", 📽️ (or 🎬 🎟️), or "cinema-<theater id>". Expects normalized tags. */
export function isCinemaTag(tag: string): boolean {
  return CINEMA_TAGS.has(tag) || tag.startsWith(TAG_PREFIX)
}

function formatFromTags(tags: string[]): Format {
  if (tags.includes('imax')) return 'IMAX'
  if (tags.includes('70mm')) return '70mm'
  if (tags.includes('35mm')) return '35mm'
  if (tags.includes('vo') || tags.includes('original-language')) return 'VO'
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
  if (rows.length === 0) throw new ImportError('That file is empty.')
  const head = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => head.indexOf(name)
  const iName = col('name'), iYear = col('year'), iUri = col('letterboxd uri'), iRating = col('rating')
  const iRewatch = col('rewatch'), iTags = col('tags'), iWatched = col('watched date'), iDate = col('date')
  if (iName < 0 || iTags < 0) {
    throw new ImportError('This file has no Name or Tags column. Pick diary.csv from the Letterboxd export (watched.csv has no tags).')
  }
  const known = new Set(existing.map(screeningKey))
  const theaterIds = new Set(theaters.map((t) => t.id))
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
    if (known.has(key)) { duplicates++; continue }
    known.add(key)
    const placeTag = tags.find((t) => t.startsWith(TAG_PREFIX) && theaterIds.has(t.slice(TAG_PREFIX.length)))
    const theaterId = placeTag ? placeTag.slice(TAG_PREFIX.length) : null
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
      rating: Number.isFinite(rating) && rating > 0 ? rating : undefined,
      rewatch: iRewatch >= 0 ? row[iRewatch]?.trim().toLowerCase() === 'yes' : undefined,
      letterboxdUri,
      source: 'letterboxd',
    })
  }
  const topTags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t)
  return { fileName, total, kept, autoPlaced, duplicates, notCinema, topTags }
}

/** Accepts either diary.csv or the whole Letterboxd export ZIP. */
export async function readDiaryFile(file: File): Promise<{ csv: string; name: string }> {
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
    const zip = await JSZip.loadAsync(file)
    const entry = Object.values(zip.files).find((f) => !f.dir && /(^|\/)diary\.csv$/i.test(f.name))
    if (!entry) throw new ImportError('No diary.csv found inside that ZIP. Is it the Letterboxd export?')
    return { csv: await entry.async('string'), name: `${file.name} › diary.csv` }
  }
  return { csv: await file.text(), name: file.name }
}
