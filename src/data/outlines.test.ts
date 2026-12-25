import { expect, test } from 'vitest'
import outlines from './outlines.json'
import { ALL_THEATERS } from './theaters'

/** Even-odd rule on the outer ring: the map lights this shape, so the cinema's pin must stand on it. */
function inside(ring: number[][], x: number, y: number) {
  let hit = false
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i]
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) hit = !hit
  }
  return hit
}

test('every lit building belongs to a cinema and holds its pin', () => {
  const wrong = Object.entries(outlines as unknown as Record<string, number[][][]>).filter(([id, rings]) => {
    const t = ALL_THEATERS.find((x) => x.id === id)
    return !t || !inside(rings[0], t.lon, t.lat)
  })
  expect(wrong.map(([id]) => id)).toEqual([])
})
