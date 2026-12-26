import { describe, expect, it } from 'vitest'
import { withDefaults, emptyData, mergeData, reducer, removedKeys, slim, stable, validate } from './store'
import { ALL_THEATERS } from '../data/theaters'
import type { Screening } from '../types'

describe('withDefaults', () => {
  const oz = ALL_THEATERS.find((t) => t.id === 'oz')!
  it('updates old built-in positions but keeps the user\'s photo', () => {
    const d = withDefaults({ version: 1, screenings: [], theaters: [{ ...oz, lat: 45.57, lon: 10.2135, userPhoto: 'data:x' }] })
    const t = d.theaters.find((x) => x.id === 'oz')!
    expect([t.lat, t.lon, t.userPhoto]).toEqual([oz.lat, oz.lon, 'data:x'])
    expect(d.theaters).toHaveLength(ALL_THEATERS.length)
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
  it('drops the same Letterboxd entry imported on both devices', () => {
    const lb = (id: string, theaterId: string | null, updatedAt: number) => ({ ...s(id, 'Dune', updatedAt), letterboxdUri: 'https://boxd.it/x', theaterId })
    const phone = { ...base, screenings: [lb('p1', null, 9), s('m', 'Mine', 1)] }
    const pc = { ...base, screenings: [lb('c1', 'oz', 2)] }
    const m = mergeData(phone, pc)
    expect(m.screenings.map((x) => x.id)).toEqual(['c1', 'm'])
    expect(m.deleted?.p1).toBe(9)
    expect(mergeData(pc, phone)).toEqual(m)
    expect(mergeData(m, phone)).toEqual(m)
  })
})

describe('a diary from before accounts joining one', () => {
  const base = emptyData()
  const film = (id: string, extra: object) => ({ id, title: 'Dune', year: 2021, date: '2026-01-01', theaterId: 'oz', format: 'Digital' as const, source: 'manual' as const, ...extra })
  it('keeps the details that only one copy of a film has, whichever way round, and settles', () => {
    const phone = { ...base, screenings: [film('p', { rating: 4, seat: 'F7', updatedAt: 1 })] }
    const pc = { ...base, screenings: [film('c', { vo: true, updatedAt: 5 })] }
    const m = mergeData(phone, pc, true)
    expect(m.screenings).toHaveLength(1)
    expect(m.screenings[0]).toMatchObject({ rating: 4, seat: 'F7', vo: true })
    expect(mergeData(pc, phone, true)).toEqual(m)
    // a device still holding its own copy ends up with the same film
    expect(mergeData(pc, m)).toEqual(m)
    expect(mergeData(phone, m)).toEqual(m)
  })
  it('does not put a seat from one cinema into another', () => {
    const m = mergeData({ ...base, screenings: [film('p', { theaterId: 'eden', seat: 'F7', updatedAt: 1 })] }, { ...base, screenings: [film('c', { updatedAt: 5 })] })
    expect(m.screenings[0].seat).toBeUndefined()
  })
  it('keeps the photo from one device and the seat plan from the other', () => {
    const own = (patch: object) => ({ ...base, theaters: base.theaters.map((t) => (t.id === 'oz' ? { ...t, ...patch } : t)) })
    const phone = own({ userPhoto: 'data:x', updatedAt: 1 })
    const pc = own({ layouts: { '': { rows: 9, seats: 9 } }, updatedAt: 5 })
    const oz = mergeData(phone, pc, true).theaters.find((t) => t.id === 'oz')!
    expect(oz).toMatchObject({ userPhoto: 'data:x', layouts: { '': { rows: 9, seats: 9 } } })
    // in everyday sync a photo removed on one device stays removed
    expect(mergeData(own({ updatedAt: 9 }), phone).theaters.find((t) => t.id === 'oz')!.userPhoto).toBeUndefined()
  })
})

describe('notes are gone', () => {
  const s = (id: string, extra: object) => ({ id, title: id, date: '2026-01-01', theaterId: null, format: 'Digital' as const, source: 'manual' as const, updatedAt: 1, ...extra })
  const old = { version: 1 as const, theaters: [{ ...ALL_THEATERS[0], note: 'x' }], screenings: [s('a', { note: 'private' })] }
  it('drops them from saved data', () => {
    expect(JSON.stringify(withDefaults(old))).not.toContain('"note"')
  })
  it('drops them when merging with the cloud, and the cloud copy then counts as changed', () => {
    const merged = mergeData(emptyData(), old)
    expect(JSON.stringify(merged)).not.toContain('"note"')
    expect(stable(merged)).not.toBe(stable({ ...merged, screenings: old.screenings }))
  })
})

describe('stable', () => {
  it('ignores the order of films and of their fields', () => {
    const a = { ...emptyData(), screenings: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }] as never }
    const b = { ...emptyData(), screenings: [{ title: 'B', id: 'b' }, { title: 'A', id: 'a' }] as never }
    expect(stable(a)).toBe(stable(b))
  })
})

describe('a film logged by hand and imported from Letterboxd', () => {
  const manual = { id: 'm', title: 'Dune - Parte Tre', date: '2026-12-18', theaterId: 'oz', seat: 'F7', rating: 4, format: 'Digital' as const, projections: ['IMAX' as const], vo: true, source: 'manual' as const, updatedAt: 5 }
  const lb = { id: 'l', title: 'Dune: Part 3', year: 2026, date: '2026-12-18', theaterId: null, rating: 3.5, format: 'Digital' as const, letterboxdUri: 'https://boxd.it/x', source: 'letterboxd' as const, updatedAt: 9 }
  const d = (...x: object[]) => ({ ...emptyData(), screenings: x as never })
  it('becomes one, keeping the details written by hand', () => {
    const m = mergeData(d(manual), d(lb))
    expect(m.screenings).toHaveLength(1)
    expect(m.screenings[0]).toMatchObject({ id: 'l', theaterId: 'oz', seat: 'F7', rating: 4, vo: true, projections: ['IMAX'], letterboxdUri: 'https://boxd.it/x' })
  })
  it('gives the same result on every device and does not change again', () => {
    const m = mergeData(d(manual), d(lb))
    expect(stable(mergeData(d(lb), d(manual)))).toBe(stable(m))
    expect(stable(mergeData(m, d(manual, lb)))).toBe(stable(m))
  })
  it('never merges two visits of which only the year is known', () => {
    expect(mergeData(d({ ...manual, date: '2009' }), d({ ...manual, id: 'n', date: '2009' })).screenings).toHaveLength(2)
  })
  it('leaves films of different years alone', () => {
    expect(mergeData(d({ ...manual, title: 'Dune: Part 3', year: 1984 }), d(lb)).screenings).toHaveLength(2)
  })
})

describe('damaged films', () => {
  const ok: Screening = { id: 'a', title: 'A', date: '2026-01-01', theaterId: 'oz', format: 'Digital', source: 'manual' }
  it('drops what is not a film and gives the rest a title and a date, so no screen breaks', () => {
    const d = validate({ version: 1, theaters: [], screenings: [ok, null, { title: 'no id' }, { id: 'b', theaterId: 'oz' }] })
    expect(d.screenings[0]).toBe(ok)
    expect(d.screenings.map((s) => [s.id, s.title, s.date])).toEqual([['a', 'A', '2026-01-01'], ['b', '', '']])
  })
})

describe('erasing everything from the account', () => {
  it('takes away the photo of a cinema too, instead of getting it back from the cloud', () => {
    const cloud = { ...emptyData(), theaters: emptyData().theaters.map((t) => (t.id === 'oz' ? { ...t, userPhoto: 'data:x', updatedAt: 5 } : t)) }
    const erased = reducer(cloud, { type: 'replaceAll', data: emptyData() })
    expect(mergeData(erased, cloud).theaters.find((t) => t.id === 'oz')?.userPhoto).toBeUndefined()
  })
})

describe('a film taken out by hand', () => {
  const film: Screening = { id: 'a', title: 'Dune', date: '2026-01-01', theaterId: null, format: 'Digital', source: 'letterboxd', letterboxdUri: 'https://boxd.it/x', updatedAt: 1 }
  const start = { ...emptyData(), screenings: [film] }
  const out = reducer(start, { type: 'deleteScreening', id: 'a', byHand: true })
  it('is remembered on every device, so the next import leaves it out', () => {
    expect(removedKeys(out)).toEqual(new Set(['https://boxd.it/x']))
    expect(removedKeys(mergeData(start, out))).toEqual(new Set(['https://boxd.it/x']))
    expect(removedKeys(reducer(start, { type: 'deleteScreening', id: 'a' }))).toEqual(new Set())
  })
  it('comes back with undo, even if the deletion already reached the cloud', () => {
    const back = reducer(out, { type: 'restoreScreenings', screenings: [film] })
    const merged = mergeData(back, out)
    expect(merged.screenings.map((s) => s.id)).toEqual(['a'])
    expect(removedKeys(merged)).toEqual(new Set())
  })
  it('can be imported again after erasing everything', () => {
    expect(removedKeys(mergeData(reducer(out, { type: 'replaceAll', data: emptyData() }), out))).toEqual(new Set())
  })
})

describe('running times kept in the diary', () => {
  const base = emptyData()
  const film = (over: Partial<Screening> = {}): Screening => ({ id: 'a', title: 'Dune', year: 2021, date: '2026-01-01', theaterId: null, format: 'Digital', source: 'manual', updatedAt: 100, ...over })
  const keep = (s: Screening) => reducer({ ...base, screenings: [s] }, { type: 'runtimes', found: { a: 155 } })
  it('are saved with the film and reach the account', () => {
    const d = keep(film())
    expect(d.screenings[0].runtime).toBe(155)
    expect(mergeData({ ...base, screenings: [film()] }, d).screenings[0].runtime).toBe(155)
    expect(reducer(d, { type: 'runtimes', found: { a: 90 } })).toBe(d)
  })
  it('never win over an edit made on another device, which keeps them', () => {
    const edited = { ...base, screenings: [film({ rating: 4, updatedAt: 200 })] }
    for (const m of [mergeData(keep(film()), edited), mergeData(edited, keep(film()))]) expect(m.screenings[0]).toMatchObject({ rating: 4, runtime: 155 })
  })
  it('go when the film becomes another one, and stay with any other edit', () => {
    const d = keep(film())
    const edit = (patch: Partial<Screening>) => reducer(d, { type: 'updateScreening', id: 'a', patch }).screenings[0].runtime
    expect(edit({ title: 'Dune', year: 2021, rating: 3 })).toBe(155)
    expect(edit({ title: 'Dune: Part Two', year: 2024 })).toBeUndefined()
    const renamed = reducer(d, { type: 'updateScreening', id: 'a', patch: { title: 'Alien' } })
    expect(mergeData(d, renamed).screenings[0].runtime).toBeUndefined()
  })
  it('are the same on every device when two were found', () => {
    const p = { ...base, screenings: [film({ runtime: 155 })] }, q = { ...base, screenings: [film({ runtime: 156 })] }
    expect(stable(mergeData(p, q))).toBe(stable(mergeData(q, p)))
  })
})

describe('slim', () => {
  it('leaves out the cinemas that come with the app, unless they are used or changed, and they come back when read', () => {
    const data = withDefaults({ version: 1, theaters: [], screenings: [{ id: 'a', title: 'A', date: '2026-01-01', theaterId: 'oz', format: 'Digital', source: 'manual' }] })
    const own = { id: 'mine', name: 'Mio', city: '', area: '', address: '', lat: 1, lon: 1, custom: true }
    const small = slim({ ...data, theaters: [...data.theaters.map((t) => (t.id === 'moretto' ? { ...t, userPhoto: 'data:x' } : t)), own] })
    expect(small.theaters.map((t) => t.id).sort()).toEqual(['mine', 'moretto', 'oz'])
    expect(withDefaults(small).theaters).toHaveLength(data.theaters.length + 1)
    expect(stable(small)).toBe(stable(withDefaults(small)))
  })
})
