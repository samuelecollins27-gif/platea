import type { Theater } from '../types'
import { niceTitle, type ProgrammeFilm, type Show, type Showtimes } from './showtimes'
import { titleKey } from './titleKey'

/** A film showing now, with every cinema that has it. */
export interface NowFilm {
  /** what names it in a link: the key of its title */
  key: string
  title: string
  original?: string
  poster?: string
  director?: string
  at: { theaterId: string; film: ProgrammeFilm; /** it has a show today, also one already started */ today?: boolean }[]
}

/**
 * The films of every cinema's programme, each once. Cinemas write titles their own way ("DUNE PARTE TRE",
 * "Dune: Part Three"), so two entries are one film when their titles or original titles agree.
 * The most common spelling is shown; the film in most cinemas comes first.
 */
export function nowShowing(cinemas: Showtimes['cinemas'], ids: Set<string>): NowFilm[] {
  const groups = new Map<string, NowFilm['at']>()
  for (const [theaterId, { films }] of Object.entries(cinemas)) {
    if (!ids.has(theaterId)) continue
    for (const film of films) {
      const keys = [film.title, film.original].map((x) => nowKey(x ?? '')).filter(Boolean)
      const found = [...new Set(keys.map((k) => groups.get(k)).filter((g) => !!g))]
      const group = found[0] ?? []
      // this entry's two titles can join films that looked different until now
      for (const other of found.slice(1)) {
        group.push(...other)
        for (const [k, g] of groups) if (g === other) groups.set(k, group)
      }
      group.push({ theaterId, film })
      for (const k of keys) groups.set(k, group)
    }
  }
  return [...new Set(groups.values())].map((at) => {
    // not the name of Bolzano's German shows, and on a tie not the original one (Castlebar's)
    const names = at.filter((x) => !x.film.shows.every((s) => /tedesco/.test(s.v ?? '')))
    const translated = (x: NowFilm['at'][number]) => Number(!!x.film.original && titleKey(x.film.original) !== titleKey(x.film.title))
    const title = common((names.length ? names : at).slice().sort((a, b) => translated(b) - translated(a)).map((x) => niceTitle(noYear(x.film.title))))
    const original = common(at.map((x) => x.film.original))
    return { key: titleKey(title), title, original: original && titleKey(original) !== titleKey(title) ? original : undefined, poster: common(at.map((x) => x.film.poster)), director: common(at.map((x) => x.film.director)), at }
  }).sort((a, b) => places(b) - places(a) || a.title.localeCompare(b.title, 'it'))
}

/** The year some cinemas add to tell a film from an older one: "Mustang (2026)", and "Mustang2026" as its original title. */
const noYear = (title: string) => title.replace(/\s*\((19|20)\d\d\)\s*$/, '')
/** The title without its small words, which cinemas often forget. */
const nowKey = (title: string) => { const k = titleKey(noYear(title)); return k.split(' ').filter((w) => w !== 'the' && w !== 'and').join(' ') || k }

const places = (f: NowFilm) => new Set(f.at.map((x) => x.theaterId)).size

/** The value found most often, the first one on a tie. */
function common(values: string[]): string
function common(values: (string | undefined)[]): string | undefined
function common(values: (string | undefined)[]): string | undefined {
  const n = new Map<string, number>()
  for (const v of values) if (v) n.set(v, (n.get(v) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** The film a title names, as any of its cinemas writes it. */
export function findNow(films: NowFilm[], title: string): NowFilm | undefined {
  const k = nowKey(title)
  return films.find((f) => f.key === titleKey(title)) ?? films.find((f) => f.at.some((x) => nowKey(x.film.title) === k || nowKey(x.film.original ?? '') === k))
}

/** Lower case without accents and punctuation, for searching. */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** Films whose title (Italian or original) or director has every word typed, the ones starting with it first. */
export function searchNow(films: NowFilm[], query: string): NowFilm[] {
  const words = plain(query).split(' ').filter(Boolean)
  if (!words.length) return []
  const start = (f: NowFilm) => Number(plain(f.title).startsWith(words.join(' ')))
  return films.filter((f) => {
    const all = ` ${plain([f.title, f.original, f.director].filter(Boolean).join(' '))}`
    return words.every((w) => all.includes(` ${w}`))
  }).sort((a, b) => start(b) - start(a))
}

/** Where a film is still to be seen, day by day: today's shows that have already started are left out. */
export function showsByDay(film: NowFilm, today: string, now: string): Map<string, { theaterId: string; shows: Show[] }[]> {
  const days = new Map<string, Map<string, Show[]>>()
  for (const { theaterId, film: f } of film.at) for (const s of f.shows) {
    if (s.d < today || (s.d === today && s.t < now)) continue
    const day = days.get(s.d) ?? new Map<string, Show[]>()
    days.set(s.d, day.set(theaterId, [...(day.get(theaterId) ?? []), s]))
  }
  return new Map([...days].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([d, at]) => [d, [...at].map(([theaterId, shows]) => ({ theaterId, shows: shows.sort((a, b) => a.t.localeCompare(b.t)) }))]))
}

export interface Point { lat: number; lon: number }
/** Kilometres between two points, as the crow flies. */
export function km(a: Point, b: Point): number {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

export interface NearCinema { theater: Theater; far: number }

/** The cinema nearest to a place among those that have the film. */
export function nearestWith(film: NowFilm, theaters: Theater[], from: Point): NearCinema | undefined {
  const ids = new Set(film.at.map((x) => x.theaterId))
  return theaters.filter((x) => ids.has(x.id)).map((theater) => ({ theater, far: km(from, theater) })).sort((a, b) => a.far - b.far)[0]
}

/**
 * Every film on today, once, cinema by cinema: all those of the nearest one, then what the
 * second nearest adds, and so on. Cinemas that add nothing are left out; within one, the most widely shown come first.
 */
export function filmsByCinema(films: NowFilm[], theaters: Theater[], from: Point): (NearCinema & { films: NowFilm[] })[] {
  const left = new Set(films)
  const on = new Map<string, Set<NowFilm>>()
  for (const f of films) for (const { theaterId, today } of f.at) if (today) on.set(theaterId, (on.get(theaterId) ?? new Set()).add(f))
  return theaters.filter((x) => on.has(x.id)).map((theater) => ({ theater, far: km(from, theater) })).sort((a, b) => a.far - b.far).flatMap((c) => {
    const added = films.filter((f) => left.has(f) && on.get(c.theater.id)!.has(f))
    for (const f of added) left.delete(f)
    return added.length ? [{ ...c, films: added }] : []
  })
}
