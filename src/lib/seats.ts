import type { Theater } from '../types'

/** A screen's seating: rows lettered from the front (A), seats numbered from the left. */
export interface Layout { rows: number; seats: number }

export const DEFAULT_LAYOUT: Layout = { rows: 12, seats: 16 }
export const ROWS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** "F7", "f 7", "F-7" → { row: 5, seat: 7 }; null if it isn't a row letter and a number. */
export function parseSeat(s: string | undefined): { row: number; seat: number } | null {
  const m = s?.trim().toUpperCase().match(/^([A-Z])\s*[-/ ]?\s*(\d{1,3})$/)
  if (!m) return null
  return { row: ROWS.indexOf(m[1]), seat: Number(m[2]) }
}
export const seatName = (row: number, seat: number) => `${ROWS[row]}${seat}`

/** Key a layout is stored under: the screen name, or "" for a cinema with one screen. */
export const layoutKey = (screen: string | undefined) => (screen ?? '').trim().toLowerCase()

export function layoutFor(th: Theater | undefined, screen: string | undefined): Layout {
  return th?.layouts?.[layoutKey(screen)] ?? th?.layouts?.[''] ?? DEFAULT_LAYOUT
}

/**
 * What the screen looks like from a seat: a perspective projection of a 16:9 screen from the
 * seat's position, the viewer turned towards the screen's centre. Returns the screen corners
 * in a 0–100 × 0–60 view box, plus how far back you sat (0 front … 1 back).
 */
export function viewFromSeat(row: number, seat: number, layout: Layout) {
  const depth = 3.6 + row * 0.75 // metres from the screen
  const across = (seat - (layout.seats + 1) / 2) * 0.45 // metres right of centre
  const W = Math.max(8, layout.seats * 0.55 * 0.9), H = (W * 9) / 16
  const eye = 1.1 + row * 0.12 // stepped seating
  const base = 1.6, theta = Math.atan2(-across, depth)
  const f = 32
  const project = (x: number, y: number): [number, number] => {
    const dx = x - across, dz = depth
    const cx = dx * Math.cos(theta) - dz * Math.sin(theta)
    const cz = dx * Math.sin(theta) + dz * Math.cos(theta)
    return [50 + (f * cx) / cz, 30 - (f * (y - eye)) / cz]
  }
  const raw = [project(-W / 2, base + H), project(W / 2, base + H), project(W / 2, base), project(-W / 2, base)]
  // you look up at the screen: centre it a little above the middle of the view
  const mid = raw.reduce((a, [, y]) => a + y, 0) / 4
  let corners = raw.map(([x, y]) => [x, y - mid + 27] as [number, number])
  // up close the screen overflows the view: shrink it to fit, keeping its shape
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1])
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys)
  const k = Math.min(1, 92 / w, 48 / h)
  {
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2
    corners = corners.map(([x, y]) => [50 + (x - cx) * k, 28 + (y - cy) * k] as [number, number])
  }
  return { corners, back: layout.rows > 1 ? row / (layout.rows - 1) : 0 }
}
