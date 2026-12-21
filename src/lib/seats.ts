import type { Theater } from '../types'
import plans from '../data/seatmaps.json'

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

/** A real seating plan (from the cinema's booking system): rows from the screen back, each
 *  seat as [column from the left, seat number, kind] — kind D wheelchair space (no number),
 *  A companion seat, R reserved, absent = standard. */
export interface Plan { name: string; cols: number; rows: [string, (number | string)[][]][] }
type PlanSeat = { col: number; num: number; kind?: string }

const PLANS = plans as unknown as Record<string, Record<string, Plan>>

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

/**
 * How the screen looks from a seat, for SeatView: its width as a share of the view (it fills
 * more of it up close) and how far it turns away when you sit off-centre (yaw, degrees), plus how far back you sat (0 front … 1 back) and
 * where you sit across the row (-1 far left … 1 far right).
 */
export function viewFromSeat(row: number, seat: number, layout: Layout) {
  const depth = 4 + row * 0.9 // metres from the screen
  const half = (layout.seats - 1) / 2 || 1
  const across = (seat - (layout.seats + 1) / 2) / half // -1 … 1
  const W = Math.max(7, layout.seats * 0.5) // screen width, metres
  const angle = (2 * Math.atan(W / 2 / depth) * 180) / Math.PI // degrees it spans
  const width = Math.max(30, Math.min(86, angle * 0.75))
  const off = across * W * 0.45 // metres off the screen's centre line
  const yaw = Math.max(-22, Math.min(22, (Math.atan2(off, depth) * 180) / Math.PI))
  return { width, yaw, across, back: layout.rows > 1 ? row / (layout.rows - 1) : 0 }
}
