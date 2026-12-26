import type { Theater } from '../types'
import type { Lang } from '../i18n'
import world from '../data/world.json'

/** The cities' names in English, then as their people write them, where they differ from the Italian ones. */
const NAMES: Record<string, string[]> = world.cities

/** A cinema of the world list: its id says the country, "w-fr-parigi-le-grand-rex". */
export const isAbroad = (t: Pick<Theater, 'id'>) => t.id.startsWith('w-')

const names = new Map<string, Intl.DisplayNames>()
/** A country in the app's language. The short names keep "Hong Kong" from being "RAS di Hong Kong". */
function country(code: string, lang: Lang) {
  const style = /^(HK|MO|PS)$/.test(code) ? 'short' : 'long'
  const key = lang + style
  if (!names.has(key)) names.set(key, new Intl.DisplayNames([lang], { type: 'region', style }))
  return names.get(key)!.of(code) ?? code
}

/** Every name of a cinema's city, the Italian one first. */
export const cityNames = (t: Pick<Theater, 'id' | 'city'>) => (isAbroad(t) ? [t.city, ...(NAMES[t.city] ?? [])] : [t.city])

/** The city in the app's language. */
export const cityOf = (t: Pick<Theater, 'id' | 'city'>, lang: Lang) => (lang === 'en' && cityNames(t)[1]) || t.city

/** Where a cinema is, as shown under its name: abroad, always with the country. */
export function areaOf(t: Pick<Theater, 'id' | 'city' | 'area'>, lang: Lang): string {
  if (!isAbroad(t)) return t.area
  const city = cityOf(t, lang), land = country(t.id.slice(2, 4).toUpperCase(), lang)
  return city === land ? city : `${city}, ${land}`
}

/** What a search looks through: abroad, the city and the country in both languages and in the local one. */
export const searchText = (t: Theater) => [t.name, ...cityNames(t), areaOf(t, 'it'), ...(isAbroad(t) ? [areaOf(t, 'en')] : [])].join(' ')
