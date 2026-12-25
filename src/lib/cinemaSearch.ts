import type { Screening, Theater } from '../types'
import { km, type Point } from './nowShowing'

/** lower case without accents, for searching */
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Every word typed is somewhere in the text, in any order: "roma adriano" finds Adriano in Rome. */
export function matches(query: string, text: string) {
  const inside = fold(text)
  return fold(query).split(/\s+/).every((w) => inside.includes(w))
}

export interface CinemaGroup { /** a town, or null for your own cinemas and for the results of a search */ city: string | null; cinemas: Theater[] }

const byName = (a: Theater, b: Theater) => a.name.localeCompare(b.name, 'it')

/** The cinemas to choose from: yours first, the most visited on top, then town by town with Brescia first, or the nearest town when it is known where you are. A search gives one plain list. */
export function cinemaGroups(theaters: Theater[], diary: Pick<Screening, 'theaterId'>[], query: string, from: Point | null = null): CinemaGroup[] {
  const visits = new Map<string, number>()
  for (const s of diary) if (s.theaterId) visits.set(s.theaterId, (visits.get(s.theaterId) ?? 0) + 1)
  const n = (x: Theater) => visits.get(x.id) ?? 0
  const nearer = (a: Theater, b: Theater) => (from ? km(from, a) - km(from, b) : 0)
  const mostVisited = (a: Theater, b: Theater) => n(b) - n(a) || nearer(a, b) || byName(a, b)

  if (query.trim()) {
    const found = theaters.filter((x) => matches(query, `${x.name} ${x.city} ${x.area}`)).sort(mostVisited)
    return found.length ? [{ city: null, cinemas: found }] : []
  }
  const mine = theaters.filter((x) => n(x) > 0).sort(mostVisited)
  const towns = new Map<string, Theater[]>()
  for (const x of theaters) {
    if (n(x) > 0) continue
    const city = x.custom || !x.city ? '—' : x.city
    towns.set(city, [...(towns.get(city) ?? []), x])
  }
  if (from) for (const list of towns.values()) list.sort(nearer)
  const cities = [...towns.keys()].sort((a, b) => (from ? nearer(towns.get(a)![0], towns.get(b)![0]) : a === 'Brescia' ? -1 : b === 'Brescia' ? 1 : a.localeCompare(b, 'it')))
  return [...(mine.length ? [{ city: null, cinemas: mine }] : []), ...cities.map((city) => ({ city, cinemas: towns.get(city)!.sort((a, b) => nearer(a, b) || byName(a, b)) }))]
}
