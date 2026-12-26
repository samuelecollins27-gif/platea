import type { Screening } from '../types'

export interface Question {
  title: string
  text?: string
  /** what the button does, in its own words ("Elimina", never "OK") */
  yes: string
  /** "Annulla" when left out */
  no?: string
  /** something is lost: the button is red */
  danger?: boolean
  /** the film it is about, shown as its ticket */
  film?: Screening
  cinema?: string
}

type Asker = (q: Question) => Promise<boolean>
let asker: Asker | null = null
/** AskHost, the one window that draws the questions, signs in here. */
export const setAsker = (a: Asker | null) => { asker = a }

/** Asks before something that can't be taken back lightly. Always this, never the browser's confirm(). */
export const ask: Asker = (q) => asker?.(q) ?? Promise.resolve(false)
