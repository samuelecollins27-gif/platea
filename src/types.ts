export type Format = 'Digital' | 'VO' | 'IMAX' | '35mm' | '70mm' | 'Open air'
export const FORMATS: Format[] = ['Digital', 'VO', 'IMAX', '35mm', '70mm', 'Open air']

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
  /** true once the user has moved the pin themselves; built-in positions then stop updating */
  moved?: boolean
  /** the user's own notes about the venue */
  note?: string
}

export interface Screening {
  id: string
  title: string
  year?: number
  /** watched date, YYYY-MM-DD */
  date: string
  theaterId: string | null
  format: Format
  seat?: string
  /** 0.5 to 5, in half stars */
  rating?: number
  note?: string
  rewatch?: boolean
  letterboxdUri?: string
  source: 'letterboxd' | 'manual'
}

export interface AppData {
  version: 1
  theaters: Theater[]
  screenings: Screening[]
}
