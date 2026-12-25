import { describe, expect, it } from 'vitest'
import type { Screening } from '../types'
import { pickedFilms, yearStats } from './stats'
import { BRESCIA_THEATERS } from '../data/theaters'
import { companionsOf, filmsWith, taggable, toggleCompanion, withTheirTags } from './together'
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

describe('films seen together', () => {
  const film = (p: Partial<Screening>): Screening => ({ id: 'x', title: 'Dune', date: '2026-01-01', theaterId: 'eden', format: 'Digital', source: 'manual', ...p })
  const theirs = (p: Partial<Screening>) => ({ friendId: 'l', film: film({ with: [{ id: 'me', name: 'sam' }], ...p }) })
  const l = [{ id: 'l', name: 'luca' }]
  const ids = (x: { film: Screening; theirs: boolean }[]) => x.map((y) => `${y.film.id}${y.theirs ? '*' : ''}`)

  it("counts a film once, whether you, they or both tagged it, and leaves your diary alone", () => {
    const mine = [film({ id: 'a', with: l }), film({ id: 'b', title: 'Oro', date: '2026-02-01' }), film({ id: 'c', title: 'Solo' })]
    const tags = [theirs({ id: 'A' }), theirs({ id: 'B', title: 'ORO', date: '2026-02-01' }), theirs({ id: 'D', title: 'Altro', date: '2026-03-01' })]
    const shared = withTheirTags(mine, tags, [luca])
    expect(shared.map((s) => s.with?.length ?? 0)).toEqual([1, 1, 0])
    expect(mine[1].with).toBeUndefined()
    expect(ids(filmsWith('l', shared, tags))).toEqual(['D*', 'b', 'a'])
  })
  it('needs the same day, or the same year when only that is known', () => {
    const at = (a: string, b: string) => withTheirTags([film({ date: a })], [theirs({ date: b })], [luca])[0].with?.length ?? 0
    expect([at('2026-01-01', '2026-01-02'), at('2026', '2026-01-02'), at('2025', '2026-01-02')]).toEqual([0, 1, 0])
  })
  it('marks one screening per tag when you saw it twice, and nothing from someone who is not a friend', () => {
    const twice = [film({ id: 'a' }), film({ id: 'b', date: '2026-05-01', with: l })]
    expect(withTheirTags(twice, [theirs({ date: '2026' })], [luca])).toBe(twice)
    expect(withTheirTags(twice, [theirs({})], [])).toBe(twice)
  })
  it('gives the statistics the friends and the films behind each number', () => {
    const anna2 = { id: 'a', name: 'anna' }
    const st = yearStats(2026, [film({ id: '1', with: l }), film({ id: '2', with: [...l, anna2] }), film({ id: '3' }), film({ id: '4', date: '2025-01-01', with: l })], BRESCIA_THEATERS)
    expect(st).toMatchObject({ accompanied: 2, together: [{ id: 'l', n: 2 }, { id: 'a', n: 1 }] })
    expect(pickedFilms({ kind: 'friend', value: 'a' }, st, () => null)[0].films.map((s) => s.id)).toEqual(['2'])
    expect(pickedFilms({ kind: 'together' }, st, () => null)[0].films).toHaveLength(2)
  })
})
