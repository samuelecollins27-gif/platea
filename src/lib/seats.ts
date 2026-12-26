import type { Theater } from '../types'

/**
 * A screen's seating as the user drew it: rows lettered from the front (A), seats numbered from the left.
 * The app ships no plans of its own: the cinemas' were copied without permission and were removed on 2026-12-26.
 */
export interface Layout { rows: number; seats: number }

/** Where drawing a hall starts from: never shown as if it were the hall. */
export const DEFAULT_LAYOUT: Layout = { rows: 12, seats: 16 }
export const ROWS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** "F7", "f 7", "F-7" → { row: 5, seat: 7 }; null for anything else ("10/7", "AA3", "A♿1"), which stays as written. */
export function parseSeat(s: string | undefined): { row: number; seat: number } | null {
  const m = s?.trim().toUpperCase().match(/^([A-Z])\s*[-/ ]?\s*(\d{1,3})$/)
  return m ? { row: ROWS.indexOf(m[1]), seat: Number(m[2]) } : null
}
export const seatName = (row: number, seat: number) => `${ROWS[row]}${seat}`

/** Key a layout is stored under: the screen name, or "" for a cinema with one screen. */
export const layoutKey = (screen: string | undefined) => (screen ?? '').trim().toLowerCase()

/** The seating of a screen, if the user has drawn it. */
export const layoutFor = (th: Theater | undefined, screen: string | undefined): Layout | null =>
  th?.layouts?.[layoutKey(screen)] ?? th?.layouts?.[''] ?? null

/** Where a seat is in a drawn hall: row from the screen (0 = front) and place from the left (1…); null if the drawing doesn't have it. */
export function placeSeat(seat: string | undefined, layout: Layout | null): { row: number; x: number } | null {
  const p = parseSeat(seat)
  return p && layout && p.row < layout.rows && p.seat >= 1 && p.seat <= layout.seats ? { row: p.row, x: p.seat } : null
}
