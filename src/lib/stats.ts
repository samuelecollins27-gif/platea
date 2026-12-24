import type { Screening, Theater } from '../types'
import { formatParts, isReRelease, isYearOnly } from './format'

export interface YearStats {
  films: number
  cinemas: number
  avgRating: number | null
  /** films whose day is known: the only ones in `months` and `weekdays` */
  dated: number
  months: number[]
  formats: { label: string; n: number }[]
  home: { theater: Theater; n: number } | null
  areas: string[]
  /** every cinema you went to, most visited first */
  theaters: { theater: Theater; n: number }[]
  /** festivals you went to, most films first, with the years (editions) */
  festivals: { id: string; n: number; years: string[] }[]
  /** Monday first */
  weekdays: number[]
  /** 10 buckets, half a star to five stars */
  ratings: number[]
  rated: number
  /** the screenings in the period, oldest first (those with only a year come before the rest of that year) */
  list: Screening[]
  /** null when it can't be told: several films of that year and none with a day */
  first: Screening | null
  last: Screening | null
  reReleases: number
  rewatches: number
}

/** A real cinema screening: logged with a date (or at least the year) and placed in a cinema we know or at a festival. */
export function isCounted(s: Screening, theaterIds: Set<string>): boolean {
  return (!!s.festival || (!!s.theaterId && theaterIds.has(s.theaterId))) && (isYearOnly(s.date) || /^\d{4}-\d{2}-\d{2}/.test(s.date))
}

/** The first or last film of a list sorted by date. Films with only a year give way to the dated ones of the same year. */
function edge(sorted: Screening[], which: 'first' | 'last'): Screening | null {
  const year = sorted.at(which === 'first' ? 0 : -1)?.date.slice(0, 4)
  const group = sorted.filter((s) => s.date.slice(0, 4) === year)
  const dated = group.filter((s) => !isYearOnly(s.date))
  if (dated.length) return dated.at(which === 'first' ? 0 : -1)!
  return group.length === 1 ? group[0] : null
}

export function yearStats(year: number | 'all', screenings: Screening[], theaters: Theater[]): YearStats {
  const byId = new Map(theaters.map((t) => [t.id, t]))
  const ids = new Set(byId.keys())
  const list = screenings.filter((s) => isCounted(s, ids) && (year === 'all' || s.date.startsWith(String(year))))
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date))
  const months = new Array(12).fill(0)
  const formats = new Map<string, number>()
  const perTheater = new Map<string, number>()
  const fests = new Map<string, { n: number; years: Set<string> }>()
  const weekdays = new Array(7).fill(0)
  const ratings = new Array(10).fill(0)
  let rSum = 0, rN = 0, reReleases = 0, rewatches = 0
  for (const s of list) {
    if (!isYearOnly(s.date)) {
      const wd = new Date(`${s.date.slice(0, 10)}T12:00:00`).getDay()
      if (!Number.isNaN(wd)) weekdays[(wd + 6) % 7]++
      const m = Number(s.date.slice(5, 7)) - 1
      if (m >= 0 && m < 12) months[m]++
    }
    if (s.rating) ratings[Math.min(9, Math.max(0, Math.round(s.rating * 2) - 1))]++
    if (isReRelease(s)) reReleases++
    if (s.rewatch) rewatches++
    for (const f of statFormats(s)) formats.set(f, (formats.get(f) ?? 0) + 1)
    // a festival isn't a cinema: only a known cinema counts as one
    if (s.theaterId && ids.has(s.theaterId)) perTheater.set(s.theaterId, (perTheater.get(s.theaterId) ?? 0) + 1)
    if (s.festival) {
      const f = fests.get(s.festival) ?? { n: 0, years: new Set<string>() }
      f.n++; f.years.add(s.date.slice(0, 4))
      fests.set(s.festival, f)
    }
    if (s.rating) { rSum += s.rating; rN++ }
  }
  const ranked = [...perTheater].map(([id, n]) => ({ theater: byId.get(id)!, n })).filter((x) => x.theater).sort((a, b) => b.n - a.n)
  const home: YearStats['home'] = ranked[0] ?? null
  const areas = [...new Set([...perTheater.keys()].map((id) => byId.get(id)?.area).filter((a): a is string => !!a))]
  return {
    films: list.length,
    cinemas: perTheater.size,
    avgRating: rN ? rSum / rN : null,
    dated: list.filter((s) => !isYearOnly(s.date)).length,
    months,
    formats: [...formats].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
    home,
    areas,
    theaters: ranked,
    festivals: [...fests].map(([id, f]) => ({ id, n: f.n, years: [...f.years].sort() })).sort((a, b) => b.n - a.n),
    weekdays,
    ratings,
    rated: rN,
    list: sorted,
    first: edge(sorted, 'first'),
    last: edge(sorted, 'last'),
    reReleases,
    rewatches,
  }
}

/** Films over the year before, which may have none; null when nothing earlier is logged to compare with. */
export function overLastYear(year: number, perYear: Map<number, number>): number | null {
  if (![...perYear.keys()].some((y) => y < year)) return null
  return (perYear.get(year) ?? 0) - (perYear.get(year - 1) ?? 0)
}

/** Films to fill the "moments" with when their order isn't known: those with only a year, not already shown. */
export function undatedMoments(st: Pick<YearStats, 'list'>, shown: (Screening | null | undefined)[], slots = 3): Screening[] {
  const taken = new Set(shown.filter(Boolean).map((s) => s!.id))
  return st.list.filter((s) => isYearOnly(s.date) && !taken.has(s.id)).slice(0, Math.max(0, slots - taken.size))
}

/** Every film with the period's highest rating, latest first; one seen twice appears once. */
export function topRated(list: Screening[]): Screening[] {
  const top = Math.max(0, ...list.map((s) => s.rating ?? 0))
  if (!top) return []
  const films = new Map<string, Screening>()
  for (const s of list.filter((x) => x.rating === top).sort((a, b) => b.date.localeCompare(a.date))) {
    const k = `${s.title.trim().toLowerCase()}|${s.year ?? ''}`
    if (!films.has(k)) films.set(k, s)
  }
  return [...films.values()]
}

/** Special formats only: digital is the standard and isn't counted. */
function statFormats(s: Screening): string[] {
  const p = formatParts(s)
  return [...p.projections, ...(p.vo ? ['VO'] : []), ...(p.openAir ? ['Open air'] : [])]
}
