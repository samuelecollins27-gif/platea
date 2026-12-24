import { describe, expect, it } from 'vitest'
import { companionsOf, taggable, toggleCompanion } from './together'
import { emptyData, mergeData, reducer } from './store'

const luca = { id: 'l', username: 'luca', accepted: true }
const anna = { id: 'a', username: 'anna', accepted: false }

describe('friends on a film', () => {
  it('uses the current username, and the saved one once no longer friends', () => {
    const s = { with: [{ id: 'l', name: 'luca.old' }, { id: 'x', name: 'gone' }] }
    expect(companionsOf(s, [luca])).toEqual([{ id: 'l', name: 'luca', friend: true }, { id: 'x', name: 'gone', friend: false }])
    expect(companionsOf({}, [luca])).toEqual([])
  })
  it('offers only accepted friends, plus whoever is already on the film', () => {
    expect(taggable([{ id: 'x', name: 'gone' }], [luca, anna]).map((c) => c.name)).toEqual(['luca', 'gone'])
  })
  it('adds and removes', () => {
    const one = toggleCompanion([], { id: 'l', name: 'luca' })
    expect(one).toHaveLength(1)
    expect(toggleCompanion(one, { id: 'l', name: 'luca' })).toEqual([])
  })
  it('survives a sync, and so does taking a friend off', () => {
    const film = { id: 'f', title: 'X', date: '2026-01-01', theaterId: null, format: 'Digital' as const, source: 'manual' as const, updatedAt: 1, with: [{ id: 'l', name: 'luca' }] }
    const cloud = { ...emptyData(), screenings: [film] }
    expect(mergeData(emptyData(), cloud).screenings[0].with).toEqual(film.with)
    const off = reducer(cloud, { type: 'updateScreening', id: 'f', patch: { with: undefined } })
    expect(mergeData(cloud, off).screenings[0].with).toBeUndefined()
  })
})
