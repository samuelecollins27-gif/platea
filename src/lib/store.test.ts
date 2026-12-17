import { describe, expect, it } from 'vitest'
import { withDefaults, emptyData, mergeData, reducer } from './store'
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

describe('mergeData', () => {
  const base = emptyData()
  const s = (id: string, title: string, updatedAt: number) => ({ id, title, date: '2026-01-01', theaterId: null, format: 'Digital' as const, source: 'manual' as const, updatedAt })
  it('keeps the newest version of each screening and joins new ones', () => {
    const phone = { ...base, screenings: [s('a', 'Old', 1), s('b', 'Phone only', 5)] }
    const pc = { ...base, screenings: [s('a', 'New', 2), s('c', 'PC only', 3)] }
    const m = mergeData(phone, pc)
    expect(m.screenings.map((x) => x.title)).toEqual(['New', 'Phone only', 'PC only'])
    expect(mergeData(pc, phone)).toEqual(m)
  })
  it('lets a deletion win over older edits, but not newer ones', () => {
    const del = reducer({ ...base, screenings: [s('a', 'X', 1), s('b', 'Y', 1)] }, { type: 'deleteScreening', id: 'a' })
    const other = { ...base, screenings: [s('a', 'X', 1), s('b', 'Y', 1)] }
    expect(mergeData(other, del).screenings.map((x) => x.id)).toEqual(['b'])
    const edited = { ...base, screenings: [s('a', 'X edited later', Date.now() + 10_000)] }
    expect(mergeData(del, edited).screenings.map((x) => x.id)).toEqual(['a', 'b'])
  })
})
