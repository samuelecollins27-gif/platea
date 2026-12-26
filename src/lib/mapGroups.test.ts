import { describe, expect, it } from 'vitest'
import type { Theater } from '../types'
import { groupPins, toPins, worldPx } from './mapGroups'

const at = (id: string, lat: number, lon: number) => ({ id, name: id, lat, lon }) as Theater

describe('pins grouped on the map', () => {
  it('makes the same groups as looking at every pair, the most visited first', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const places = Array.from({ length: 400 }, (_, i) => at(`p${i}`, 36 + rnd() * 20, -8 + rnd() * 30))
    const pins = toPins(places, new Map(places.map((p) => [p.id, Math.floor(rnd() * 4)])))
    for (const zoom of [3.2, 5, 8]) {
      const used = new Set<string>(), slow: string[][] = []
      for (const p of pins) {
        if (used.has(p.theater.id)) continue
        const near = pins.filter((o) => !used.has(o.theater.id) && Math.hypot(o.x - p.x, o.y - p.y) * worldPx(zoom) < 44).map((o) => o.theater.id)
        near.forEach((id) => used.add(id))
        slow.push(near.sort())
      }
      expect(groupPins(pins, zoom, 44).map((g) => g.map((x) => x.theater.id).sort())).toEqual(slow)
    }
  })
  it('stays quick with thousands', () => {
    const pins = toPins(Array.from({ length: 5000 }, (_, i) => at(`p${i}`, 36 + (i % 71) / 5, 6 + (i % 113) / 9)), new Map())
    const start = performance.now()
    groupPins(pins, 5, 44)
    expect(performance.now() - start).toBeLessThan(200)
  })
})
