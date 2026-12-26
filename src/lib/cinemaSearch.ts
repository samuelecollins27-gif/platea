import type { Screening, Theater } from '../types'
import { km, type Point } from './distance'
import { cityNames, isAbroad, searchText } from './abroad'

/** lower case without accents, for searching */
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Every word typed is somewhere in the text, in any order: "roma adriano" finds Adriano in Rome. */
export function matches(query: string, text: string) {
  const inside = fold(text)
  return fold(query).split(/\s+/).every((w) => inside.includes(w))
}

/** What each cinema is searched by, worked out once: there are over two thousand, looked through at every letter typed. */
const texts = new WeakMap<Theater, string>()
function textOf(x: Theater) {
  let s = texts.get(x)
  if (s === undefined) texts.set(x, (s = fold(searchText(x))))
  return s
}

export interface CinemaGroup { /** a town, or null for your own cinemas and for the results of a search */ city: string | null; cinemas: Theater[] }

const byName = (a: Theater, b: Theater) => a.name.localeCompare(b.name, 'it')

/** What a list shows at most, out of the many hundreds of cinemas there are: the others come up in the search. */
export const MOST = 60

/** The cinemas a search finds: those of the town typed first ("roma" is the city before the many "Cinema Roma"), then by `order`, those in Italy, the main ones and the name. */
export function findCinemas(theaters: Theater[], query: string, order: (a: Theater, b: Theater) => number): Theater[] {
  const q = fold(query.trim())
  if (!q) return []
  const inTown = (x: Theater) => (cityNames(x).some((c) => fold(c) === q) ? 0 : 1)
  const main = (x: Theater) => (x.listed || x.main ? 0 : 1)
  const words = q.split(/\s+/)
  const abroad = (x: Theater) => (isAbroad(x) ? 1 : 0)
  return theaters.filter((x) => { const text = textOf(x); return words.every((w) => text.includes(w)) })
    .sort((a, b) => inTown(a) - inTown(b) || order(a, b) || abroad(a) - abroad(b) || main(a) - main(b) || byName(a, b))
    .slice(0, MOST)
}

/** The cinemas to choose from: yours first, the most visited on top, then town by town with Brescia first, or the nearest town when it is known where you are. A long list stops at the nearest or the main ones. A search gives one plain list. */
export function cinemaGroups(theaters: Theater[], diary: Pick<Screening, 'theaterId'>[], query: string, from: Point | null = null): CinemaGroup[] {
  const visits = new Map<string, number>()
  for (const s of diary) if (s.theaterId) visits.set(s.theaterId, (visits.get(s.theaterId) ?? 0) + 1)
  const n = (x: Theater) => visits.get(x.id) ?? 0
  const nearer = (a: Theater, b: Theater) => (from ? km(from, a) - km(from, b) : 0)

  if (query.trim()) {
    const found = findCinemas(theaters, query, (a, b) => n(b) - n(a) || nearer(a, b))
    return found.length ? [{ city: null, cinemas: found }] : []
  }
  const mine = theaters.filter((x) => n(x) > 0).sort((a, b) => n(b) - n(a) || nearer(a, b) || byName(a, b))
  let others = theaters.filter((x) => !n(x))
  if (others.length > MOST) {
    others = from
      ? [...others.filter((x) => x.custom), ...others.filter((x) => !x.custom).sort(nearer).slice(0, MOST)]
      : others.filter((x) => x.custom || x.city === 'Brescia' || x.listed || x.main)
  }
  const towns = new Map<string, Theater[]>()
  for (const x of others) {
    const city = x.custom || !x.city ? '—' : x.city
    towns.set(city, [...(towns.get(city) ?? []), x])
  }
  for (const list of towns.values()) list.sort((a, b) => nearer(a, b) || byName(a, b))
  const cities = [...towns.keys()].sort((a, b) => (from ? nearer(towns.get(a)![0], towns.get(b)![0]) : a === 'Brescia' ? -1 : b === 'Brescia' ? 1 : a.localeCompare(b, 'it')))
  return [...(mine.length ? [{ city: null, cinemas: mine }] : []), ...cities.map((city) => ({ city, cinemas: towns.get(city)! }))]
}
