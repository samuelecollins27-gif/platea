import { describe, expect, it } from 'vitest'
import { withDefaults } from './store'
import { BRESCIA_THEATERS } from '../data/theaters'

describe('withDefaults', () => {
  const oz = BRESCIA_THEATERS.find((t) => t.id === 'oz')!
  it('updates old built-in positions but keeps notes', () => {
    const d = withDefaults({ version: 1, screenings: [], theaters: [{ ...oz, lat: 45.57, lon: 10.2135, note: 'good seats' }] })
    const t = d.theaters.find((x) => x.id === 'oz')!
    expect([t.lat, t.lon, t.note]).toEqual([oz.lat, oz.lon, 'good seats'])
    expect(d.theaters).toHaveLength(BRESCIA_THEATERS.length)
  })
  it('keeps pins the user moved, and custom cinemas', () => {
    const custom = { id: 'x', name: 'X', city: '', area: '', address: '', lat: 1, lon: 2, custom: true }
    const d = withDefaults({ version: 1, screenings: [], theaters: [{ ...oz, lat: 1, lon: 1, moved: true }, custom] })
    expect(d.theaters.find((x) => x.id === 'oz')!.lat).toBe(1)
    expect(d.theaters.find((x) => x.id === 'x')).toEqual(custom)
  })
})
