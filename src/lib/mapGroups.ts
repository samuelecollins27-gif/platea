import type { Theater } from '../types'

/** A place on the map: x and y are its position on the whole world drawn as a square of side 1. */
export interface Pin { theater: Theater; n: number; x: number; y: number }

/** Width in pixels of the whole world at a zoom (MapLibre's own tiles are 512 wide). */
export const worldPx = (zoom: number) => 512 * 2 ** zoom

/** The places as pins, the ones with most films first. */
export const toPins = (theaters: Theater[], counts: Map<string, number>): Pin[] => theaters
  .map((theater) => ({
    theater,
    n: counts.get(theater.id) ?? 0,
    x: theater.lon / 360 + 0.5,
    y: 0.5 - Math.log(Math.tan(Math.PI / 4 + (theater.lat * Math.PI) / 360)) / (2 * Math.PI),
  }))
  .sort((a, b) => b.n - a.n)

/** Pins closer than `near` pixels to the most visited of them make one group. Looks only in the squares around each pin, so thousands stay quick. */
export function groupPins(pins: Pin[], zoom: number, near: number): Pin[][] {
  const cell = near / worldPx(zoom)
  const squares = new Map<string, Pin[]>()
  const key = (cx: number, cy: number) => `${cx},${cy}`
  for (const p of pins) {
    const k = key(Math.floor(p.x / cell), Math.floor(p.y / cell))
    const there = squares.get(k)
    if (there) there.push(p); else squares.set(k, [p])
  }
  const used = new Set<Pin>()
  const groups: Pin[][] = []
  for (const p of pins) {
    if (used.has(p)) continue
    used.add(p)
    const group = [p]
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell)
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) {
      const k = key(i, j)
      const free = squares.get(k)?.filter((o) => !used.has(o))
      if (!free) continue
      const rest: Pin[] = []
      for (const o of free) if (Math.hypot(o.x - p.x, o.y - p.y) < cell) { used.add(o); group.push(o) } else rest.push(o)
      squares.set(k, rest)
    }
    groups.push(group.length > 1 ? [p, ...group.slice(1).sort((a, b) => b.n - a.n)] : group)
  }
  return groups
}
