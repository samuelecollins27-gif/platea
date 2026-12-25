import type { Screening, Theater } from '../types'
import type { FilmInfo } from './filmInfo'
import { formatParts, isPremiere, isReRelease, isYearOnly } from './format'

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
  premieres: number
  /** films seen with at least one friend */
  accompanied: number
  /** the friends you went with, most films first */
  together: { id: string; name: string; n: number }[]
}

/** A real cinema screening: logged with a date (or at least the year) and placed in a cinema we know or at a festival. */
export function isCounted(s: Screening, theaterIds: Set<string>): boolean {
  return (!!s.festival || (!!s.theaterId && theaterIds.has(s.theaterId))) && (isYearOnly(s.date) || /^\d{4}-\d{2}-\d{2}/.test(s.date))
}

/** Monday = 0; null when the day isn't known */
function weekdayOf(s: Screening): number | null {
  if (isYearOnly(s.date)) return null
  const wd = new Date(`${s.date.slice(0, 10)}T12:00:00`).getDay()
  return Number.isNaN(wd) ? null : (wd + 6) % 7
}

/** January = 0; null when the day isn't known */
function monthOf(s: Screening): number | null {
  if (isYearOnly(s.date)) return null
  const m = Number(s.date.slice(5, 7)) - 1
  return m >= 0 && m < 12 ? m : null
}

/** The bucket of a rating, half a star = 0, five stars = 9; null without one */
const ratingOf = (s: Screening): number | null => (s.rating ? Math.min(9, Math.max(0, Math.round(s.rating * 2) - 1)) : null)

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
  const company = new Map<string, { name: string; n: number }>()
  let accompanied = 0
  let rSum = 0, rN = 0, reReleases = 0, rewatches = 0, premieres = 0
  for (const s of list) {
    const wd = weekdayOf(s), m = monthOf(s), r = ratingOf(s)
    if (wd !== null) weekdays[wd]++
    if (m !== null) months[m]++
    if (r !== null) ratings[r]++
    if (isReRelease(s)) reReleases++
    if (s.rewatch) rewatches++
    if (isPremiere(s)) premieres++
    if (s.with?.length) accompanied++
    for (const c of s.with ?? []) company.set(c.id, { name: c.name, n: (company.get(c.id)?.n ?? 0) + 1 })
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
    premieres,
    accompanied,
    together: [...company].map(([id, c]) => ({ id, ...c })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)),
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

/** A number tapped in the statistics. `value` counts from 0 like the arrays of YearStats. */
export type StatPick =
  | { kind: 'films' | 'cinemas' | 'hours' | 'rated' | 'reReleases' | 'rewatches' | 'premieres' | 'together' }
  | { kind: 'rating' | 'month' | 'weekday'; value: number }
  | { kind: 'theater' | 'format' | 'director' | 'friend'; value: string }

/** The films behind a number of the statistics, latest first (longest first for the hours), in groups where that helps. */
export function pickedFilms(pick: StatPick, st: Pick<YearStats, 'list' | 'theaters'>, info: (s: Screening) => FilmInfo | null | undefined): { key: string; films: Screening[] }[] {
  const latest = [...st.list].reverse()
  const only = (test: (s: Screening) => boolean) => [{ key: '', films: latest.filter(test) }].filter((g) => g.films.length)
  switch (pick.kind) {
    case 'films': return only(() => true)
    case 'reReleases': return only(isReRelease)
    case 'rewatches': return only((s) => !!s.rewatch)
    case 'premieres': return only(isPremiere)
    case 'together': return only((s) => !!s.with?.length)
    case 'friend': return only((s) => !!s.with?.some((c) => c.id === pick.value))
    case 'rating': return only((s) => ratingOf(s) === pick.value)
    case 'month': return only((s) => monthOf(s) === pick.value)
    case 'weekday': return only((s) => weekdayOf(s) === pick.value)
    case 'theater': return only((s) => s.theaterId === pick.value)
    case 'format': return only((s) => statFormats(s).includes(pick.value))
    case 'director': return only((s) => !!info(s)?.directors.includes(pick.value))
    case 'cinemas': return st.theaters.map(({ theater }) => ({ key: theater.id, films: latest.filter((s) => s.theaterId === theater.id) }))
    case 'rated': return [9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((r) => ({ key: String(r), films: latest.filter((s) => ratingOf(s) === r) })).filter((g) => g.films.length)
    case 'hours': {
      const min = (s: Screening) => info(s)?.runtime ?? 0
      return [
        { key: 'known', films: latest.filter(min).sort((a, b) => min(b) - min(a)) },
        { key: 'unknown', films: latest.filter((s) => !min(s)) },
      ].filter((g) => g.films.length)
    }
  }
}
