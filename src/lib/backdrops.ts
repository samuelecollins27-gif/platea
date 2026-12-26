import type { Theater } from '../types'
import { keyFestival } from './festivals'
import arena from '../assets/backdrops/arena.webp'
import poltroneBuio from '../assets/backdrops/poltrone-buio.webp'
import poltroneLegno from '../assets/backdrops/poltrone-legno.webp'
import proiettore from '../assets/backdrops/proiettore.webp'
import salaRossa from '../assets/backdrops/sala-rossa.webp'
import schermo from '../assets/backdrops/schermo.webp'
import siparioLuce from '../assets/backdrops/sipario-luce.webp'
import siparioOro from '../assets/backdrops/sipario-oro.webp'
import siparioRosso from '../assets/backdrops/sipario-rosso.webp'

export interface Backdrop {
  src: string
  /** who took it, and their page for it: CC BY 2.0 asks for both */
  credit: string
  page: string
}

export const LICENSE_URL = 'https://creativecommons.org/licenses/by/2.0/'

/** Stock photos from Flickr (via Google's Open Images), all CC BY 2.0, cropped and toned to suit the app. */
const photo = (src: string, credit: string, path: string): Backdrop => ({ src, credit, page: `https://www.flickr.com/photos/${path}` })

/** an empty cinema seen from the seats: the background of Registra */
export const SCREEN_PHOTO = photo(schermo, 'Kevin Hutchinson', 'hutchike/4544347986')

const ROOMS = [
  photo(salaRossa, 'Peter_Peter', 'peter_peter/440891815'),
  photo(poltroneBuio, 'Tay Nascimento', 'tay/5018479649'),
  SCREEN_PHOTO,
  photo(poltroneLegno, 'Wikimania2009', 'wikimania2009/3856979327'),
]
const CURTAINS = [
  photo(siparioLuce, 'Kersten A. Riechers', 'daskerst/2256561258'),
  photo(siparioOro, 'Eli Christman', 'gammaman/5467404312'),
  photo(siparioRosso, 'bagaball', 'bagaball/4050056932'),
]
const PROJECTOR = photo(proiettore, 'Jörg Weingrill', 'joerg73/14932579500')
const OPEN_AIR = photo(arena, 'Kenneth Lu', 'toasty/1125019024')

type Kind = 'festival' | 'multisala' | 'storico' | 'arena'

/** A festival, a summer arena, a multiplex, or a cinema with a history (historic, d'essai, cultural). */
export function venueKind(th: Theater): Kind {
  if (keyFestival(th.id)) return 'festival'
  if (th.seasonal || /\barena\b|sotto le stelle/i.test(th.name)) return 'arena'
  if ((th.screens ?? 0) >= 3 || /multisala|multiplex|uci|the space|arcadia|notorious|cinelandia|starplex|movie planet|cinecity|cinestar/i.test(th.name)) return 'multisala'
  return 'storico'
}

const POOLS: Record<Kind, Backdrop[]> = {
  multisala: ROOMS,
  storico: [...ROOMS, ...CURTAINS, PROJECTOR],
  festival: CURTAINS,
  arena: [OPEN_AIR],
}

/** FNV-1a: spreads similar ids ("lo-cinema-…") over the photos. The starting value was picked so the Brescia cinemas all get different ones. */
function hash(s: string): number {
  let h = 3046
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h ^ (h >>> 15)) >>> 0
}

/** The stock photo behind a cinema with no photo of its own: worked out from its id, so it is always the same one and any cinema added later has one. */
export function backdropFor(th: Theater): Backdrop {
  const pool = POOLS[venueKind(th)]
  return pool[hash(th.id) % pool.length]
}
