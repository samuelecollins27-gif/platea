export type Format = 'Digital' | 'VO' | 'IMAX' | '3D' | '35mm' | '70mm' | 'Open air'
export const FORMATS: Format[] = ['Digital', 'VO', 'IMAX', '3D', '35mm', '70mm', 'Open air']
/** projection formats; language (VO) and open air are separate flags that combine with these */
export const PROJECTIONS: Format[] = ['Digital', 'IMAX', '3D', '35mm', '70mm']

export interface Theater {
  id: string
  name: string
  city: string
  area: string
  address: string
  lat: number
  lon: number
  /** true for cinemas the user added themselves */
  custom?: boolean
  /** summer-only / open-air venues */
  seasonal?: boolean
  /** the year it closed: still listed, to log films seen there */
  closed?: string
  /** true once the user has moved the pin themselves; built-in positions then stop updating */
  moved?: boolean
  /** a freely licensed photo (Wikimedia Commons), shown with its credit */
  photo?: { url: string; credit: string; license: string; page: string; caption?: string }
  /** the user's own photo, a compressed JPEG data URL kept on the device */
  userPhoto?: string
  /** an events venue, not a cinema that runs every day (hidden from lists unless you've been) */
  event?: boolean
  /** listed even outside Brescia while ONLY_BRESCIA is on */
  listed?: boolean
  /** the main cinema of its province: on the map, in the search and in the pickers, but not in the opening list */
  main?: boolean
  /** hidden everywhere for now, even with films logged there (the films themselves stay) */
  hidden?: boolean
  /** the screens with their real names and seat counts, when known */
  halls?: { name: string; seats?: number }[]
  /** seats in the whole cinema, when they aren't known hall by hall or there is only one */
  seats?: number
  /** number of screens (sale), when known */
  screens?: number
  /** seating per screen (key: screen name in lower case, '' = the only screen) */
  layouts?: Record<string, { rows: number; seats: number }>
  /** the cinema's own programme page, when we can't show its times in the app */
  programmeUrl?: string
  /** last change, ms since epoch (for syncing between devices) */
  updatedAt?: number
}

/** a friend you saw a film with: their account, and their username when you tagged them */
export interface Companion { id: string; name: string }

export interface Screening {
  id: string
  title: string
  year?: number
  /** watched date, YYYY-MM-DD, or just YYYY when only the year is remembered */
  date: string
  /** null = not placed yet; '' = its cinema was taken off by hand, so the tags don't put it back */
  theaterId: string | null
  /** the main projection format (the first of `projections`, kept for older copies of the app) */
  format: Format
  /** every special projection picked (IMAX, 3D, 35mm, 70mm); empty or missing = standard digital */
  projections?: Format[]
  seat?: string
  /** the screen / room, e.g. "Sala 2" */
  screen?: string
  /** the festival it was seen at: an id from lib/festivals or a name written by hand; '' = removed by hand */
  festival?: string
  /** 0.5 to 5, in half stars */
  rating?: number
  /** already seen before; combines with reRelease */
  rewatch?: boolean
  letterboxdUri?: string
  /** original-language screening (combines with the projection format) */
  vo?: boolean
  /** open-air screening */
  openAir?: boolean
  /** an old film back in cinemas (re-release / riedizione) */
  reRelease?: boolean
  /** a première: the film's first showing, or a special one ahead of its release */
  premiere?: boolean
  /** the friends it was seen with */
  with?: Companion[]
  /** Letterboxd tags, kept so films can be placed later when a new cinema matches */
  tags?: string[]
  /** rating and date as Letterboxd last had them, to tell a change made there from one made here */
  lb?: { rating?: number; date: string }
  /** poster image URL, when we know it (from the cinema's programme) */
  poster?: string
  /** the film's real running time in minutes, once found: kept here so the hours aren't counted from zero on every device */
  runtime?: number
  source: 'letterboxd' | 'manual'
  /** last change, ms since epoch (for syncing between devices) */
  updatedAt?: number
}

export interface AppData {
  version: 1
  theaters: Theater[]
  screenings: Screening[]
  /** ids of deleted screenings → when they were deleted, so a deletion reaches other devices */
  deleted?: Record<string, number>
  /** Letterboxd films taken out by hand (by screeningKey), so an import doesn't bring them back; `back` = wanted again since */
  removed?: Record<string, { at: number; back?: boolean }>
}
