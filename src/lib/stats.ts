import type { Screening, Theater } from '../types'
import { formatParts } from './format'

export interface YearStats {
  films: number
  cinemas: number
  avgRating: number | null
  months: number[]
  formats: { label: string; n: number }[]
  home: { theater: Theater; n: number } | null
  areas: string[]
}

/** A real cinema screening: logged with a date and placed in a cinema we know. */
export function isCounted(s: Screening, theaterIds: Set<string>): boolean {
  return !!s.theaterId && theaterIds.has(s.theaterId) && /^\d{4}-\d{2}-\d{2}/.test(s.date)
}

export function yearStats(year: number | 'all', screenings: Screening[], theaters: Theater[]): YearStats {
  const byId = new Map(theaters.map((t) => [t.id, t]))
  const ids = new Set(byId.keys())
  const list = screenings.filter((s) => isCounted(s, ids) && (year === 'all' || s.date.startsWith(String(year))))
  const months = new Array(12).fill(0)
  const formats = new Map<string, number>()
  const perTheater = new Map<string, number>()
  let rSum = 0, rN = 0
  for (const s of list) {
    const m = Number(s.date.slice(5, 7)) - 1
    if (m >= 0 && m < 12) months[m]++
    for (const f of statFormats(s)) formats.set(f, (formats.get(f) ?? 0) + 1)
    perTheater.set(s.theaterId!, (perTheater.get(s.theaterId!) ?? 0) + 1)
    if (s.rating) { rSum += s.rating; rN++ }
  }
  let home: YearStats['home'] = null
  for (const [id, n] of perTheater) {
    const theater = byId.get(id)
    if (theater && (!home || n > home.n)) home = { theater, n }
  }
  const areas = [...new Set([...perTheater.keys()].map((id) => byId.get(id)?.area).filter((a): a is string => !!a))]
  return {
    films: list.length,
    cinemas: perTheater.size,
    avgRating: rN ? rSum / rN : null,
    months,
    formats: [...formats].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
    home,
    areas,
  }
}

/** Every screening counts under its projection (digital too when it was also in VO), plus VO and open air. */
function statFormats(s: Screening): string[] {
  const p = formatParts(s)
  return [p.projection, ...(p.vo ? ['VO'] : []), ...(p.openAir ? ['Open air'] : [])]
}
