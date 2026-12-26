import type { Theater } from '../types'
import italia from './italia.json'
import lombardia from './lombardia.json'
import province from './province.json'
import world from './world.json'
import { HALLS } from './halls'

const commons = (file: string, credit: string, license: string, caption?: string): Theater['photo'] => ({
  url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=1000`,
  page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
  credit,
  license,
  caption,
})

/**
 * Cinemas in Brescia, plus the few elsewhere that are always listed. Addresses come from the cinemas' own listings; coordinates were
 * checked against the official house numbers (scripts/positions.py) on 2026-12-24. Users can still "Move pin".
 */
export const BRESCIA_THEATERS: Theater[] = [
  { id: 'eden', name: 'Nuovo Eden', city: 'Brescia', area: 'Centro storico', address: 'Via Nino Bixio 9', lat: 45.5444, lon: 10.21739, screens: 2, halls: [{ name: 'Sala 1', seats: 217 }, { name: 'Sala 2', seats: 38 }],
    programmeUrl: 'https://www.bresciamusei.com/musei-e-luoghi/cinema-nuovo-eden/agenda-cinema/' },
  { id: 'moretto', name: 'Cinema Moretto', city: 'Brescia', area: 'Centro storico', address: 'Via Moretto 71', lat: 45.53545, lon: 10.22328, screens: 4, programmeUrl: 'https://www.ilregnodelcinema.com/moretto/index.php' },
  { id: 'sociale', name: 'Cinema Sociale', city: 'Brescia', area: 'Centro storico', address: 'Via Felice Cavallotti 20', lat: 45.53614, lon: 10.22021, screens: 1, programmeUrl: 'https://www.ilregnodelcinema.com/sociale/index.php',
    photo: commons('Sociale_Brescia.jpg', 'BresciaCity', 'CC BY-SA 3.0', 'Teatro Sociale') },
  { id: 'oz', name: 'Multisala Oz', city: 'Brescia', area: 'Chiesanuova', address: 'Via Sorbanella 12', lat: 45.5235, lon: 10.1781, screens: 10, programmeUrl: 'https://www.ilregnodelcinema.com/multisalaoz/index.php' },
  { id: 'santagiulia', name: 'Cinema Teatro Santa Giulia', city: 'Brescia', area: 'Villaggio Prealpino', address: 'Via Quinta 4', lat: 45.58258, lon: 10.23432, screens: 1 },
  { id: 'sereno', name: 'Cinema Sereno', city: 'Brescia', area: 'Villaggio Sereno', address: 'Traversa XII 158', lat: 45.51058, lon: 10.18694, screens: 1 },
  // closed since 16 January 2023 with the Freccia Rossa mall (Sam 2026-12-24): kept to log films seen there.
  // Halls and seats from the operator's sheet on lombardiaspettacolo.com, position from film.it.
  { id: 'wiz', name: 'Multisala Wiz', city: 'Brescia', area: 'Freccia Rossa', address: 'Viale Italia 31', lat: 45.5345, lon: 10.20714, closed: '2023', screens: 6,
    halls: [192, 125, 119, 120, 120, 119].map((seats, i) => ({ name: `Sala ${i + 1}`, seats })) },
  { id: 'arena', name: 'Arena Castello', city: 'Brescia', area: 'Castello', address: 'Castello di Brescia', lat: 45.54269, lon: 10.22505, seasonal: true, screens: 1,
    photo: commons('Brescia_Castello_fortificazioni_ingresso_500esco.jpg', 'Wolfgang Moroder', 'CC BY-SA 3.0', 'Castello di Brescia') },
  { id: 'moca', name: 'MO.CA', city: 'Brescia', area: 'Centro storico', address: 'Via Moretto 78', lat: 45.53519, lon: 10.22295, event: true, hidden: true,
    photo: commons('Palazzo_Martinengo_Colleoni_di_Malpaga_facciata_notte_Brescia.jpg', 'Wolfgang Moroder', 'CC BY-SA 3.0', 'Palazzo Martinengo Colleoni, sede del MO.CA') },
  { id: 'moretto-stelle', name: 'Moretto sotto le stelle', city: 'Brescia', area: 'Centro storico', address: 'Via Moretto 78', lat: 45.53513, lon: 10.22307, seasonal: true, screens: 1,
    photo: commons('Palazzo_Martinengo_Colleoni_di_Malpaga_facciata_notte_Brescia.jpg', 'Wolfgang Moroder', 'CC BY-SA 3.0', 'Palazzo Martinengo Colleoni, sede del MO.CA') },
  // outside Brescia: Sam's multiplex near Milan (position from OpenStreetMap, 2026-12-17). Halls and seats
  // from Webtic (2026-12-21); always listed, like the Brescia cinemas.
  { id: 'arcadia', name: 'Arcadia Melzo', city: 'Melzo (MI)', area: 'Melzo, Milano', address: 'Via Martiri della Libertà 5', lat: 45.49885, lon: 9.41905, listed: true,
    screens: 5, halls: [{ name: 'Acqua', seats: 220 }, { name: 'Aria', seats: 220 }, { name: 'Energia', seats: 630 }, { name: 'Fuoco', seats: 220 }, { name: 'Terra', seats: 220 }],
    programmeUrl: 'https://www.arcadiacinema.com/melzo' },
  // Padova (Sam 2026-12-24): always listed. Positions from Webtic (Porto Astra) and ComingSoon. Porto Astra's seats
  // were counted on Webtic, MultiAstra's on its ticket shop; Rex has one hall.
  { id: 'portoastra', name: 'Porto Astra', city: 'Padova', area: 'Padova', address: 'Via Santa Maria Assunta 20', lat: 45.38365, lon: 11.8656, listed: true,
    screens: 8, halls: [161, 223, 99, 99, 119, 119, 164, 204].map((seats, i) => ({ name: `Sala ${i + 1}`, seats })),
    programmeUrl: 'https://portoastra.it/' },
  { id: 'multiastra', name: 'MultiAstra', city: 'Padova', area: 'Padova', address: 'Via Tiziano Aspetti 21', lat: 45.42084, lon: 11.88053, listed: true,
    screens: 3, halls: [{ name: 'Technicolor', seats: 334 }, { name: 'Astra', seats: 120 }, { name: "D'Essai", seats: 77 }],
    programmeUrl: 'https://multiastra.it/' },
  { id: 'rex', name: 'Cinema Rex', city: 'Padova', area: 'Padova', address: "Via Sant'Osvaldo 2", lat: 45.39119, lon: 11.89193, listed: true, screens: 1,
    programmeUrl: 'https://www.cinemarex.it/' },
  // Castlebar, Ireland (Sam 2026-12-24): always listed. Position from Discover Ireland and Overture Maps; seat counts aren't published.
  { id: 'mayomovieworld', name: 'Mayo Movie World', city: 'Castlebar', area: 'Castlebar, Irlanda', address: 'Mayo Leisure Point, Moneen Road', lat: 53.85688, lon: -9.28723, listed: true,
    screens: 7, programmeUrl: 'https://www.mayomovieworld.ie/' },
]

/** Interior photos for the Lombardy cinemas, by id (only real photos of that cinema). */
const LOMBARDY_PHOTOS: Record<string, Theater['photo']> = {
  // the screening room
  'lo-cinema-incontro-besnate': commons('Besnate_-_cinema_Incontro_-_sala.jpg', 'Samuele.bistoletti', 'CC BY-SA 3.0', 'Cinema Incontro, la sala'),
  'lo-the-space-cinema-milano-odeon-milano': commons('Odeon_-_Sala_principale_3.jpg', 'Saggittarius A', 'CC BY-SA 4.0', 'Odeon, la sala principale'),
  // the cinema itself, from outside (no free photo of the room yet)
  'lo-ariston-multisala-treviglio': commons('Ariston_Multisala.jpg', 'Simauer', 'pubblico dominio', 'Ariston Multisala'),
  'lo-odeon-cinema-theater-vigevano': commons('Cinema_Odeon_-_Vigevano.jpg', 'Capricornis crispus', 'CC BY-SA 4.0', 'Cinema Odeon'),
  'lo-cinema-plinius-multisala-milano': commons('Cinema_Plinius.jpg', 'Sordelli', 'CC BY-SA 3.0', 'Multisala Plinius'),
  'lo-cinema-teatro-parrocchiale-cologne-cologne': commons('Cinema_Teatro_Cologne_provincia_di_Brescia.jpg', 'Wolfgang Moroder', 'CC BY-SA 4.0', 'Cinema teatro di Cologne'),
  'lo-multisala-troisi-san-donato-milanese': commons('Cinema_Troisi_a_San_Donato_Milanese_2013.JPG', 'Marcuscalabresus', 'CC BY-SA 3.0', 'Cinema Massimo Troisi'),
  'lo-cinema-teatro-mignon-tirano': commons('Cinema_teatro_mignon_tirano.jpg', 'Tuscanycalling', 'CC BY-SA 3.0', 'Cinema Teatro Mignon'),
  'lo-cinema-fanfulla-lodi': commons('Lodi_-_cinema_Fanfulla.jpg', 'Arbalete', 'CC BY-SA 4.0', 'Cinema Fanfulla'),
  'lo-cinema-teatro-aurora-lodi-vecchio-lodi-vecchio': commons('Lodi_Vecchio_-_cinema_teatro_Aurora.jpg', 'FC-1982', 'CC BY-SA 2.0', 'Cinema Teatro Aurora'),
  'lo-cinema-teatro-pedretti-morbegno': commons('Morbegno_-_Teatro_Pedretti.jpg', 'BARA1994', 'CC BY-SA 3.0', 'Teatro Pedretti'),
}

/**
 * The rest of Lombardy: built by scripts/lombardia.py from Overture Maps open data (2026-12-16 release),
 * filtered to real screening venues and checked by hand. Addresses and positions are the listings' own.
 */
/** Listed as cinemas but not showing films for now: hidden everywhere (Colonna is mainly a theatre, Sam 2026-12-18). */
const HIDDEN_LOMBARDY = new Set(['lo-cinema-teatro-colonna-brescia'])

/** Milan cinemas shown to everyone, been there or not (Sam 2026-12-22), like Arcadia. */
const LISTED_LOMBARDY = new Set(['lo-anteo-palazzo-del-cinema-milano', 'lo-citylife-anteo-milano', 'lo-cinema-beltrade-milano'])

/** The main cinemas of the Lombardy provinces (Brescia and Milan have theirs above), with the province to show and search by. */
const LOMBARDY_MAIN: Record<string, Partial<Theater>> = {
  'lo-uci-cinemas-azzano-san-paolo-azzano-san-paolo': { name: 'UCI Cinemas Orio', address: 'Via Toscana 2', area: 'Azzano San Paolo, Bergamo' },
  'lo-cinelandia-como-como': {},
  'lo-anteo-spaziocinema-cremonapo-cremona': {},
  'lo-cineteatro-palladium-lecco': {},
  'lo-cinelandia-pieve-fissiraga-pieve-fissiraga': { area: 'Pieve Fissiraga, Lodi' },
  'lo-cinecity-mantova-mantova': {},
  'lo-the-space-cinema-vimercate-vimercate': { area: 'Vimercate, Monza e Brianza' },
  'lo-movie-planet-pavia-san-martino-siccomario': { area: 'San Martino Siccomario, Pavia' },
  'lo-multisala-starplex-sondrio-sondrio': {},
  'lo-multiplex-impero-varese-varese': {},
}

/** Open-air summer screens: shown only to those who have been there. */
const SUMMER_LOMBARDY = new Set([
  'lo-cinema-in-cascina-besate', 'lo-cinema-sotto-le-stelle-biassono-biassono', 'lo-cinema-nel-parco-villa-ghirlanda-cinisello-balsa', 'lo-cinema-sotto-le-stelle-cologno-al-serio-cologno',
  'lo-arena-giardino-cremona', 'lo-cine-arena-baratta-mantova', 'lo-cinema-arena-palazzo-san-sebastiano-mantova', 'lo-cinema-sotto-le-stelle-monza-monza', 'lo-cinema-sotto-le-stelle-pavia-pavia',
  'lo-arena-san-felice-del-benaco-san-felice-del-benac', 'lo-cinema-sotto-le-stelle-arena-casa-morandi-saronn', 'lo-cinema-alla-riva-torno', 'lo-cinema-al-parco-bernini-toscolano-maderno',
])

/** Closed, or a second entry for a cinema that is already there (2026-12-26): shown only to those who have logged a film in them. */
const GONE_LOMBARDY = new Set(['lo-spazio-oberdan-milano', 'lo-multisala-skyline-milano', 'lo-notorious-cinema-milano-milano', 'lo-cinemainoratorio-san-rocco-monza', 'lo-multiplex-nexus-corte-franca', 'lo-cinestar-cortenuova-qmi-cortenuova'])

export const LOMBARDY_THEATERS: Theater[] = (lombardia as Omit<Theater, 'photo'>[]).map((t) => ({
  ...t,
  photo: LOMBARDY_PHOTOS[t.id],
  ...(HIDDEN_LOMBARDY.has(t.id) ? { hidden: true } : {}),
  ...(SUMMER_LOMBARDY.has(t.id) ? { seasonal: true } : {}),
  ...(GONE_LOMBARDY.has(t.id) ? { event: true } : {}),
  ...(LISTED_LOMBARDY.has(t.id) ? { listed: true } : {}),
  ...(t.id === 'lo-cinema-conca-verde-del-borgo-arena-santa-lucia-b' ? { name: 'Cinema del Borgo' } : {}),
  ...(LOMBARDY_MAIN[t.id] ? { ...LOMBARDY_MAIN[t.id], main: true } : {}),
}))

/**
 * The main cinema of every other Italian province (Sam 2026-12-24): the largest one still open in or near the
 * provincial capital. Chosen from the ComingSoon and MYmovies listings of December 2026; positions checked on
 * Overture Maps places, house numbers and building outlines.
 */
export const PROVINCE_THEATERS: Theater[] = (province as Theater[]).map((t) => ({ ...t, main: true }))

/**
 * Every other permanent cinema of Italy (Sam 2026-12-26), one line each in italia.json: id, name, town, province,
 * address, lat, lon. Built only from open data: OpenStreetMap (© OpenStreetMap contributors, ODbL) and Overture Maps
 * places, buildings and house numbers, release 2026-12-16 (CDLA Permissive 2.0 and the sources' own licences).
 * Summer arenas, closed cinemas and second entries were taken out by hand. The position is where at least two of
 * them agree; about one in ten has a single source. Ids must never change: people's films point to them.
 */
export const ITALY_THEATERS: Theater[] = (italia as [string, string, string, string, string, number, number][]).map(([id, name, city, province, address, lat, lon]) => ({
  id, name, city, area: city === province ? city : `${city}, ${province}`, address, lat, lon,
}))

/**
 * The main cinemas of the world outside Italy (Sam 2026-12-26): the historic ones, the film archives and the leading
 * ones of 250 big cities, in world.json. Chosen by hand; positions only from open data: OpenStreetMap (© OpenStreetMap
 * contributors, ODbL), checked against Overture Maps 2026-12-16 or Wikidata. The country is in the id (see
 * lib/abroad.ts, which also names city and country in the app's language). Ids must never change.
 */
export const WORLD_THEATERS: Theater[] = world.cinemas.map((t) => ({ ...t, area: t.city }))

/**
 * Whether a cinema appears in lists, search, pickers and on the map: permanent cinemas only (no summer
 * arenas or event spaces). Cinemas you've logged a film at always stay, so your history keeps its place.
 */
export function isListed(t: Theater, visited = false): boolean {
  if (t.hidden) return false
  return visited || !!t.custom || !!t.listed || !!t.main || !(t.seasonal || t.event)
}

/** Every built-in cinema: Brescia first (the map opens there and name matching prefers them). */
export const ALL_THEATERS: Theater[] = [...BRESCIA_THEATERS, ...LOMBARDY_THEATERS, ...PROVINCE_THEATERS, ...ITALY_THEATERS, ...WORLD_THEATERS].map((t) => ({ ...t, ...HALLS[t.id] }))

/** From the long lists (Lombardy, provinces, Italy, the world), not one of the hand-picked cinemas: their names never match a bare tag. */
export const fromLongList = (id: string) => /^(lo|it|w)-/.test(id)
