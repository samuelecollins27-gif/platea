import type { Theater } from '../types'
import { plansOf } from './plans'

/** A screen's seating (made-up grid): rows lettered from the front (A), seats numbered from the left. */
export interface Layout { rows: number; seats: number }

export const DEFAULT_LAYOUT: Layout = { rows: 12, seats: 16 }
export const ROWS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Marks a wheelchair space, which has no seat number: "A♿1" is the first one in row A. */
export const WHEEL = '♿'

/** "F7", "f 7", "F-7" → { row: 5, seat: 7 }; "A♿1" → { row: 0, seat: 1, wheel: true };
 *  null if it isn't a row letter and a number. */
export function parseSeat(s: string | undefined): { row: number; seat: number; wheel?: boolean } | null {
  const m = s?.trim().toUpperCase().match(/^([A-Z])\s*(♿\uFE0F?)?\s*[-/ ]?\s*(\d{1,3})$/u)
  if (!m) return null
  return m[2] ? { row: ROWS.indexOf(m[1]), seat: Number(m[3]), wheel: true } : { row: ROWS.indexOf(m[1]), seat: Number(m[3]) }
}
export const seatName = (row: number, seat: number, wheel?: boolean) => `${ROWS[row]}${wheel ? WHEEL : ''}${seat}`

/** Key a layout is stored under: the screen name, or "" for a cinema with one screen. */
export const layoutKey = (screen: string | undefined) => (screen ?? '').trim().toLowerCase()

/** A real seating plan (from the cinema's booking system or its own map): rows from the screen back, a row
 *  with no seats being a cross aisle, each
 *  seat as [column from the left, seat number, kind, label] — kind D wheelchair space (no number),
 *  A companion seat, R reserved, S or absent = standard; label only when it isn't its row's. */
export interface Plan { name: string; cols: number; rows: [string, (number | string)[][]][] }
/** `name` is what the seat is called: "F7", or "12/7" and "G1/7" where the row's label ends in a number. */
export interface PlanSeat { col: number; num: number; kind?: string; wheel: boolean; name: string }

/** The real plan of a screen, when we have it (and it has been loaded: see usePlans). A cinema with one screen has it under "". */
export function planFor(theaterId: string | null | undefined, screen: string | undefined): Plan | null {
  const byScreen = plansOf(theaterId)
  if (!byScreen) return null
  const key = layoutKey(screen).replace(/^sala\s*0*(\d+)$/, 'sala $1')
  return byScreen[key] ?? (Object.keys(byScreen).length === 1 ? byScreen[''] ?? null : null)
}
export const planScreens = (theaterId: string | undefined) => Object.values(plansOf(theaterId) ?? {}).map((p) => p.name).filter(Boolean)
export function planSeats([row, seats]: Plan['rows'][number]): PlanSeat[] {
  let wheels = 0
  return seats.map(([col, num, kind, own]) => {
    const label = (own ?? row) as string
    const wheel = kind === 'D' || !num
    // wheelchair spaces have no number: they're named by their order in the row
    const name = wheel ? `${row}${WHEEL}${++wheels}` : `${label}${/\d$/.test(label) ? '/' : ''}${num}`
    return { col: col as number, num: num as number, kind: kind as string | undefined, wheel, name }
  })
}

/** The seat of a plan someone wrote by hand ("f 7", "12-7", "g1/7"), with the row it is in (0 = front). */
export function findSeat(plan: Plan, seat: string | undefined): (PlanSeat & { row: number }) | null {
  const wanted = seat?.toUpperCase().replace(/[\s\uFE0F]/g, '').replace(/-/g, '/').replace(/^([A-Z]+)\/(?=\d)/, '$1')
  if (!wanted) return null
  for (let row = 0; row < plan.rows.length; row++) {
    const hit = planSeats(plan.rows[row]).find((s) => s.name === wanted)
    if (hit) return { ...hit, row }
  }
  return null
}

export function layoutFor(th: Theater | undefined, screen: string | undefined): Layout {
  const plan = planFor(th?.id, screen)
  if (plan) return { rows: plan.rows.length, seats: plan.cols }
  return th?.layouts?.[layoutKey(screen)] ?? th?.layouts?.[''] ?? DEFAULT_LAYOUT
}

/**
 * Where a seat is in the hall: row counted from the screen (0 = front) and its position
 * across, 1…layout.seats from the left. Uses the real plan when there is one.
 */
export function placeSeat(seat: string | undefined, layout: Layout, plan: Plan | null): { row: number; x: number } | null {
  const hit = plan && findSeat(plan, seat)
  if (hit) return { row: hit.row, x: hit.col }
  const p = parseSeat(seat)
  return p && { row: Math.min(p.row, layout.rows - 1), x: Math.min(p.seat, layout.seats) }
}
