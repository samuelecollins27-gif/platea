import type { Theater } from '../types'
import plans from '../data/seatmaps.json'
import { HAND_PLANS } from '../data/handPlans'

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
 *  seat as [column from the left, seat number, kind] — kind D wheelchair space (no number),
 *  A companion seat, R reserved, absent = standard. */
export interface Plan { name: string; cols: number; rows: [string, (number | string)[][]][] }
type PlanSeat = { col: number; num: number; kind?: string }

const PLANS = { ...(plans as unknown as Record<string, Record<string, Plan>>), ...HAND_PLANS }

/** The real plan of a screen, when we have it. A cinema with one screen has it under "". */
export function planFor(theaterId: string | null | undefined, screen: string | undefined): Plan | null {
  const byScreen = theaterId ? PLANS[theaterId] : undefined
  if (!byScreen) return null
  const key = layoutKey(screen).replace(/^sala\s*0*(\d+)$/, 'sala $1')
  return byScreen[key] ?? (Object.keys(byScreen).length === 1 ? byScreen[''] ?? null : null)
}
export const planScreens = (theaterId: string | undefined) => Object.values((theaterId && PLANS[theaterId]) || {}).map((p) => p.name).filter(Boolean)
export const planSeats = (row: Plan['rows'][number]): PlanSeat[] => row[1].map(([col, num, kind]) => ({ col: col as number, num: num as number, kind: kind as string | undefined }))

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
  const p = parseSeat(seat)
  if (!p) return null
  if (plan) {
    const letter = ROWS[p.row]
    const r = plan.rows.findIndex(([l]) => l === letter)
    const seats = r >= 0 ? planSeats(plan.rows[r]) : []
    const hit = p.wheel ? seats.filter((s) => s.kind === 'D' || !s.num)[p.seat - 1] : seats.find((s) => s.num === p.seat)
    if (hit) return { row: r, x: hit.col }
  }
  return { row: Math.min(p.row, layout.rows - 1), x: Math.min(p.seat, layout.seats) }
}
