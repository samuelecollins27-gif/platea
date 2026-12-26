import type { Screening, Theater } from '../types'
import { ALL_THEATERS } from '../data/theaters'
import european from '../data/festivals.json'
import { fold, matches } from './cinemaSearch'

/** A film festival: an event with a new edition every year, at venues that mostly aren't in the app. */
export interface Festival {
  id: string
  /** as on the ticket, before the year: "Venezia 2025" */
  name: string
  fullName: string
  /** '' and no position for one that changes town (MUBI Fest): it gets no pin */
  city: string
  lat: number
  lon: number
  /** the days of the year it falls in, generously (MM-DD); absent when they vary too much */
  days?: [string, string]
  /** tags that can only mean this festival */
  tags: string[]
  /** its city, also used as a tag ("venezia83") */
  cityTags?: string[]
  /** from the open European list: placed on its town, not on a venue, and with no dates checked */
  minor?: true
  /** its other names, only for searching */
  also?: string[]
  /** its venues, with the tag that names them; read only on films seen at this festival */
  halls?: Record<string, string>
}

/** The ones checked by hand, always shown. */
export const FESTIVALS: Festival[] = [
  { id: 'venezia', name: 'Venezia', fullName: 'Mostra del Cinema di Venezia', city: 'Venezia', lat: 45.4058, lon: 12.3672, days: ['08-25', '09-15'],
    tags: ['biennale', 'biennalecinema', 'mostradelcinema', 'mostradelcinemadivenezia', 'mostradivenezia', 'festivaldivenezia', 'veneziafilmfestival', 'venicefilmfestival'], cityTags: ['venezia', 'venice'],
    halls: { grande: 'Sala Grande', salagrande: 'Sala Grande', darsena: 'Sala Darsena', saladarsena: 'Sala Darsena', palabiennale: 'PalaBiennale', perla: 'Sala Perla', salaperla: 'Sala Perla', giardino: 'Sala Giardino', salagiardino: 'Sala Giardino', casino: 'Sala Casinò', salacasino: 'Sala Casinò', corinto: 'Sala Corinto', salacorinto: 'Sala Corinto' } },
  { id: 'torino', name: 'Torino', fullName: 'Torino Film Festival', city: 'Torino', lat: 45.0690, lon: 7.6935, days: ['11-10', '12-10'],
    tags: ['tff', 'torinofilmfestival', 'torinofilmfest', 'festivalditorino'], cityTags: ['torino', 'turin'],
    halls: { massimo: 'Cinema Massimo', cinemamassimo: 'Cinema Massimo' } },
  { id: 'desenzano', name: 'Desenzano', fullName: 'Desenzano Film Festival', city: 'Desenzano del Garda', lat: 45.4700, lon: 10.5375, days: ['09-10', '10-20'], tags: ['desenzanofilmfestival', 'desenzanofilmfest'] },
  { id: 'lessinia', name: 'Lessinia', fullName: 'Film Festival della Lessinia', city: 'Bosco Chiesanuova', lat: 45.6211, lon: 11.0298, days: ['08-15', '09-10'], tags: ['lessiniafilmfestival', 'filmfestivaldellalessinia', 'filmfestivallessinia', 'ffdl'], cityTags: ['lessinia'] },
  { id: 'garda', name: 'Filmfestival del Garda', fullName: 'Filmfestival del Garda', city: 'San Felice del Benaco', lat: 45.585, lon: 10.548, tags: ['filmfestivaldelgarda', 'gardafilmfestival'] },
  { id: 'brixia', name: 'Brixia', fullName: 'Brixia Film Festival', city: 'Brescia', lat: 45.53519, lon: 10.22295, tags: ['brixiafilmfestival', 'brixiafilmfest'] },
  { id: 'bergamo', name: 'Bergamo Film Meeting', fullName: 'Bergamo Film Meeting', city: 'Bergamo', lat: 45.695, lon: 9.67, tags: ['bergamofilmmeeting'] },
  { id: 'popoli', name: 'Festival dei Popoli', fullName: 'Festival dei Popoli', city: 'Firenze', lat: 43.7757, lon: 11.258, days: ['10-20', '12-05'], tags: ['fdp', 'festivaldeipopoli'] },
  { id: 'mubifest', name: 'MUBI Fest', fullName: 'MUBI Fest', city: '', lat: NaN, lon: NaN, tags: ['mubifest'], halls: { adidesignmuseum: 'ADI Design Museum' } },
  { id: 'roma', name: 'Roma', fullName: 'Festa del Cinema di Roma', city: 'Roma', lat: 41.929, lon: 12.475, days: ['10-08', '11-20'], tags: ['festadelcinemadiroma', 'romafilmfest', 'romafilmfestival', 'romefilmfestival'], cityTags: ['roma', 'rome'] },
  { id: 'bologna', name: 'Il Cinema Ritrovato', fullName: 'Il Cinema Ritrovato', city: 'Bologna', lat: 44.4938, lon: 11.3431, tags: ['cinemaritrovato', 'ilcinemaritrovato'] },
  { id: 'udine', name: 'Far East', fullName: 'Far East Film Festival', city: 'Udine', lat: 46.06, lon: 13.227, tags: ['fareastfilmfestival', 'fareastfilm', 'feff'] },
  { id: 'locarno', name: 'Locarno', fullName: 'Locarno Film Festival', city: 'Locarno', lat: 46.1687, lon: 8.7946, days: ['07-31', '08-20'], tags: ['locarnofilmfestival', 'festivaldilocarno'], cityTags: ['locarno'] },
  { id: 'cannes', name: 'Cannes', fullName: 'Festival di Cannes', city: 'Cannes', lat: 43.5506, lon: 7.0174, days: ['05-05', '06-01'], tags: ['festivaldecannes', 'festivaldicannes', 'cannesfilmfestival'], cityTags: ['cannes'] },
  { id: 'berlino', name: 'Berlino', fullName: 'Berlinale', city: 'Berlino', lat: 52.5096, lon: 13.3739, days: ['02-01', '03-05'], tags: ['berlinale', 'festivaldiberlino'], cityTags: ['berlino', 'berlin'] },
  { id: 'sansebastian', name: 'San Sebastián', fullName: 'Festival di San Sebastián', city: 'San Sebastián', lat: 43.3245, lon: -1.9786, days: ['09-12', '10-02'], tags: ['ssiff', 'zinemaldia', 'sansebastianfilmfestival'], cityTags: ['sansebastian', 'donostia'] },
]

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '')

/** Words any festival may have in its name: on their own they name none. */
const COMMON = /festivals?|filmfest|fest|films?|movies?|cinematografic[ao]|cinema|cine(?!s)|kino|kurz|international[ea]?s?|internazionale|internacional|europe(an|en|o)|independent|shorts?|cortometra(ggio|jes)|documentary|animation|animated|mountain|queer|jewish|women|the|del?|di|du|of/g
/** Its whole name written as a tag, when nothing else could be meant by it. */
const nameTags = (names: string[]) => names.map(slug).filter((k) => /fest|filmtage|filmwoche|rencontres/.test(k) && k.replace(COMMON, '').length >= 4)

/**
 * The other festivals of Europe, from Wikidata (CC0): name, town, position of the town, other names.
 * Their id is the name itself, as for one written by hand, so a diary stays readable and one already
 * written by hand finds its town. Without a town (null position) they can be chosen but get no pin.
 */
const EUROPEAN = (european as unknown as [string, string, number | null, number | null, ...string[]][]).map(([name, city, lat, lon, ...also]): Festival => (
  { id: name, name, fullName: name, city, lat: lat ?? NaN, lon: lon ?? NaN, tags: city ? nameTags([name, ...also]) : [], minor: true, also }
))
const ALL = [...FESTIVALS, ...EUROPEAN]
export const HOW_MANY_MORE = EUROPEAN.length

const BY_ID = new Map(ALL.map((f) => [f.id, f]))
/** The first to claim a name keeps it: those checked by hand come before the others. */
const firstOf = (pairs: [string, Festival][]) => { const m = new Map<string, Festival>(); for (const [k, f] of pairs) if (!m.has(k)) m.set(k, f); return m }
const BY_TAG = firstOf(ALL.flatMap((f) => f.tags.map((k): [string, Festival] => [k, f])))
const BY_CITY_TAG = firstOf(ALL.flatMap((f) => (f.cityTags ?? []).map((k): [string, Festival] => [k, f])))
const BY_NAME = firstOf(ALL.flatMap((f) => [f.id, f.name, f.fullName, ...f.tags, ...(f.cityTags ?? []), ...(f.also ?? [])].map((x): [string, Festival] => [slug(x), f])))

const TEXT = ALL.map((f) => fold([f.fullName, f.city, ...(f.also ?? [])].join(' ')))
/** The festivals with these words in the name or town: those checked by hand first, then the names that start that way. */
export function searchFestivals(query: string): Festival[] {
  const q = fold(query.trim())
  if (!q) return []
  const rank = (f: Festival) => (f.minor ? ([f.fullName, ...(f.also ?? [])].some((n) => fold(n).startsWith(q)) ? 1 : 2) : 0)
  return ALL.filter((_, i) => matches(q, TEXT[i])).sort((a, b) => rank(a) - rank(b))
}
export const festivalById = (id: string | undefined) => (id ? BY_ID.get(id) : undefined)
/** Name for a ticket or list; a festival written by hand is stored under its own name. */
export const festivalName = (id: string) => BY_ID.get(id)?.name ?? id
export const festivalFullName = (id: string) => BY_ID.get(id)?.fullName ?? id
/** "Venezia 2025": the edition is the year the film was seen. */
export function festivalLabel(s: Pick<Screening, 'festival' | 'date'>): string | null {
  return s.festival ? [festivalName(s.festival), s.date.slice(0, 4)].filter(Boolean).join(' ') : null
}

/** A name typed by hand: a festival we know, one already in the diary written differently, or a new one. */
export function resolveFestival(name: string, used: string[] = []): string {
  const k = slug(name)
  const known = BY_NAME.get(k)
  return known?.id ?? used.find((u) => slug(u) === k) ?? name.trim()
}

/** Tags of films watched at home: a festival tag beside them only says where the film premiered. */
const HOME_TAGS = new Set(['💻', '📺', '🏠', 'home', 'casa', 'home theatre', 'home theater', 'netflix', 'mubi', 'prime video', 'disney+', 'appletv', 'sky', 'youtube', 'raiplay', 'timvision', 'chili', 'plex', 'vimeo', 'artetv', 'sky arte', 'italia 1', 'paramount+', 'mymovies one', 'bluray', 'dvd', '4k'])
const CINEMA_EMOJI = /^(📽|🎥|🎬|🎟)[\s\-_:]*/u

/** The festival one tag names, dates aside: "biennale", "venezia83", "44tff", "📽️ venezia". Expects a normalized tag. */
export function festivalFromTag(tag: string): Festival | null {
  const k = slug(tag.replace(CINEMA_EMOJI, '').replace(/^cinema-/, ''))
  // the edition comes after the name (venezia83) or before it (44tff)
  const base = k.replace(/^\d{1,4}|\d{1,4}$/g, '')
  if (!base) return null
  return BY_TAG.get(k) ?? BY_TAG.get(base) ?? BY_CITY_TAG.get(base) ?? null
}

/**
 * The festival a film was seen at, from its Letterboxd tags. People also tag a film "venezia83" when it
 * premiered there and they saw it later at their own cinema or at home, so the date must fall within the
 * festival and no cinema of another town, nor a home tag, may be on it.
 */
export function festivalFromTags(tags: string[], date: string, theater?: Pick<Theater, 'city'> | null): string | undefined {
  if (tags.some((t) => HOME_TAGS.has(t))) return undefined
  const day = date.slice(5, 10)
  for (const t of tags) {
    const f = festivalFromTag(t)
    if (!f || (f.days && (day < f.days[0] || day > f.days[1]))) continue
    if (theater && f.city && theater.city !== f.city) continue
    return f.id
  }
  return undefined
}

/** The festival's venue named by a tag ("palabiennale", "grande"), for a film seen at that festival. */
export function hallFromTags(tags: string[], festival: string | undefined): string | undefined {
  const halls = festivalById(festival)?.halls
  return halls && tags.map((t) => halls[slug(t)]).find(Boolean)
}

/** For films in the diary whose saved tags name a festival. One set or removed by hand ('') is left alone. */
export function festivalsFromSavedTags(screenings: Screening[], theaters: Theater[]): { id: string; patch: Partial<Screening> }[] {
  const byId = new Map(theaters.map((t) => [t.id, t]))
  return screenings.flatMap((s) => {
    if (s.festival !== undefined || !s.tags) return []
    const festival = festivalFromTags(s.tags, s.date, s.theaterId ? byId.get(s.theaterId) : null)
    if (!festival) return []
    const screen = s.screen ? undefined : hallFromTags(s.tags, festival)
    return [{ id: s.id, patch: { festival, ...(screen ? { screen } : {}) } }]
  })
}

/** Placed: in a cinema, or at a festival even without saying which venue. */
export const isPlaced = (s: Pick<Screening, 'theaterId' | 'festival'>) => !!s.theaterId || !!s.festival

const PREFIX = 'fest:'
export const festivalKey = (id: string) => PREFIX + id
/** The festival id in a map or picker key ("fest:venezia"), or null for a cinema's. */
export const keyFestival = (key: string | null | undefined) => (key?.startsWith(PREFIX) ? key.slice(PREFIX.length) : null)

const HIDDEN = new Set(ALL_THEATERS.filter((t) => t.hidden).map((t) => t.id))
/** The pin a film belongs to: its cinema, or its festival when there is no cinema (or one the app keeps hidden, like MO.CA). */
export function placeKey(s: Pick<Screening, 'theaterId' | 'festival'>): string | null {
  if (s.festival && (!s.theaterId || HIDDEN.has(s.theaterId))) return festivalKey(s.festival)
  return s.theaterId
}

/** What picking a place in a list ("fest:venezia" or a cinema's id) writes on the film. */
export function placePatch(key: string): Partial<Screening> {
  const f = keyFestival(key)
  return f ? { festival: f } : { theaterId: key }
}

/** A festival as a place, for stamps and pins. Without a position when it was written by hand. */
export function festivalPlace(id: string): Theater {
  const f = BY_ID.get(id)
  return { id: festivalKey(id), name: f?.fullName ?? id, city: f?.city ?? '', area: f?.city ?? '', address: '', lat: f?.lat ?? NaN, lon: f?.lon ?? NaN }
}

/** On the map only from close up, unless you've been there: hundreds of them would bury the cinemas. */
export const isMinorPlace = (key: string) => !!festivalById(keyFestival(key) ?? '')?.minor

/** The festivals' pins, for everyone, been there or not: all those whose position we know. */
export const FESTIVAL_PINS: Theater[] = ALL.map((f) => festivalPlace(f.id)).filter((p) => Number.isFinite(p.lat))

/** Films grouped by edition (year), newest first. */
export function byEdition(films: Screening[]): [string, Screening[]][] {
  const m = new Map<string, Screening[]>()
  for (const s of [...films].sort((a, b) => b.date.localeCompare(a.date))) m.set(s.date.slice(0, 4), [...(m.get(s.date.slice(0, 4)) ?? []), s])
  return [...m]
}

/** The festivals in this diary, for the pickers: the ones with most films first. */
export function usedFestivals(screenings: Pick<Screening, 'festival'>[]): string[] {
  const n = new Map<string, number>()
  for (const { festival: f } of screenings) if (f) n.set(f, (n.get(f) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || festivalFullName(a[0]).localeCompare(festivalFullName(b[0]))).map(([id]) => id)
}
