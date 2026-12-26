import { expect, test } from 'vitest'
import { ALL_THEATERS } from '../data/theaters'
import { mapStart } from './mapStart'

const at = (id: string) => { const { lat, lon } = ALL_THEATERS.find((x) => x.id === id)!; return { lat, lon } }

test('an empty diary without a position opens on Italy', () => {
  expect(mapStart(ALL_THEATERS, new Map(), null).kind).toBe('italy')
})

test('without a position it opens on the cinemas you go to most, leaving out a far one', () => {
  const s = mapStart(ALL_THEATERS, new Map([['oz', 5], ['eden', 4], ['arcadia', 6]]), null)
  expect(s.kind).toBe('yours')
  expect(s.points).toHaveLength(2)
  expect(s.points).toContainEqual(at('oz'))
  expect(s.points).not.toContainEqual(at('arcadia'))
})

test('with a position it opens on you, in the middle of the nearest cinemas, whatever the diary says', () => {
  const rome = { lat: 41.9, lon: 12.49 }
  const s = mapStart(ALL_THEATERS, new Map([['oz', 5]]), rome)
  expect(s.kind).toBe('near')
  expect(s.points[0]).toEqual(rome)
  expect(s.points.length).toBeGreaterThan(1)
  const lats = s.points.map((p) => p.lat)
  expect((Math.min(...lats) + Math.max(...lats)) / 2).toBeCloseTo(rome.lat, 5)
  expect(s.points).not.toContainEqual(at('oz'))
})

test('closed cinemas are never the nearest', () => {
  expect(mapStart(ALL_THEATERS, new Map(), at('wiz')).points).not.toContainEqual(expect.objectContaining({ ...at('wiz'), id: 'wiz' }))
  expect(mapStart(ALL_THEATERS.filter((x) => x.id === 'wiz'), new Map(), { lat: 45.5, lon: 10.2 }).points).toHaveLength(1)
})
