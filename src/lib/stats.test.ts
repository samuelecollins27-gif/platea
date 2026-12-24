import { describe, expect, it } from 'vitest'
import { overLastYear, pickedFilms, topRated, type StatPick, undatedMoments, yearStats } from './stats'
import { BRESCIA_THEATERS } from '../data/theaters'
import type { Screening } from '../types'

const s = (p: Partial<Screening>): Screening => ({ id: Math.random().toString(), title: 'X', date: '2026-01-01', theaterId: 'eden', format: 'Digital', source: 'manual', ...p })

describe('yearStats formats', () => {
  it('leaves plain digital out and counts only special formats', () => {
    const st = yearStats(2026, [s({}), s({ vo: true }), s({ format: '70mm' }), s({ format: '70mm' })], BRESCIA_THEATERS)
    expect(st.formats).toEqual([{ label: '70mm', n: 2 }, { label: 'VO', n: 1 }])
  })
  it('counts every projection of a combined screening (IMAX + 3D)', () => {
    const st = yearStats(2026, [s({ format: 'IMAX', projections: ['IMAX', '3D'] }), s({ format: '3D', projections: ['3D'] })], BRESCIA_THEATERS)
    expect(st.formats).toEqual([{ label: '3D', n: 2 }, { label: 'IMAX', n: 1 }])
  })
  it('reads 3D and other projections from saved tags of films imported earlier', () => {
    const st = yearStats(2026, [s({ format: 'IMAX', tags: ['imax', '3d'] }), s({ tags: ['3d', 'o.v.'] }), s({ projections: [], tags: ['3d'] })], BRESCIA_THEATERS)
    expect(st.formats).toEqual([{ label: '3D', n: 2 }, { label: 'IMAX', n: 1 }, { label: 'VO', n: 1 }])
  })
  it('leaves out screenings without a date or cinema', () => {
    expect(yearStats('all', [s({}), s({ date: '' }), s({ theaterId: null })], BRESCIA_THEATERS).films).toBe(1)
  })
})

describe('films with only the year', () => {
  const st = (year: number | 'all', ...x: Partial<Screening>[]) => yearStats(year, x.map(s), BRESCIA_THEATERS)
  it('count in the year and in the total, not by month or weekday', () => {
    const y = st(2009, { date: '2009', rating: 4 }, { date: '2009-03-02' }, { date: '2010' })
    expect(y).toMatchObject({ films: 2, dated: 1, rated: 1, cinemas: 1 })
    expect(y.months).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(y.weekdays).toEqual([1, 0, 0, 0, 0, 0, 0])
    expect(st('all', { date: '2009' }, { date: '2009-03-02' }, { date: '2010' }).films).toBe(3)
  })
  it('are the first or last film only when that is certain', () => {
    expect(st(2009, { date: '2009' }, { date: '2009-03-02' }).first?.date).toBe('2009-03-02')
    expect(st('all', { date: '2003' }, { date: '2009-03-02' }).first?.date).toBe('2003')
    expect(st('all', { date: '2003' }, { date: '2003' }, { date: '2009-03-02' }).first).toBeNull()
  })
})

describe('years with few details', () => {
  it('compare with the year before even when it has no films, not when nothing is earlier', () => {
    const n = new Map([[2011, 3], [2013, 2], [2014, 1]])
    expect([2011, 2013, 2014].map((y) => overLastYear(y, n))).toEqual([null, 2, -1])
  })
  it('fill the moments with films of unknown date, without repeating any', () => {
    const list = [s({ id: 'a', date: '2013' }), s({ id: 'b', date: '2013' }), s({ id: 'c', date: '2013' }), s({ id: 'd', date: '2013-05-01' })]
    expect(undatedMoments({ list }, [null, null, undefined]).map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(undatedMoments({ list }, [list[3], list[3], list[0]]).map((x) => x.id)).toEqual(['b'])
  })
})

describe('topRated', () => {
  it('gives every film that shares the highest rating, each once', () => {
    const list = [s({ id: 'a', title: 'A', rating: 5, date: '2026-01-01' }), s({ id: 'b', title: 'B', rating: 5, date: '2026-03-01' }), s({ id: 'a2', title: 'A', rating: 5, date: '2026-02-01' }), s({ title: 'C', rating: 4.5 }), s({ title: 'D' })]
    expect(topRated(list).map((x) => x.id)).toEqual(['b', 'a2'])
    expect(topRated([s({})])).toEqual([])
  })
})

describe('yearStats extras', () => {
  it('counts weekdays from Monday, ratings in half stars and ranks cinemas', () => {
    // 2026-12-21 is a Monday, 2026-12-27 a Sunday
    const st = yearStats(2026, [s({ date: '2026-12-21', rating: 4.5 }), s({ date: '2026-12-27', rating: 0.5, theaterId: 'oz' }), s({ date: '2026-12-21', theaterId: 'oz' })], BRESCIA_THEATERS)
    expect(st.weekdays).toEqual([2, 0, 0, 0, 0, 0, 1])
    expect(st.ratings[8]).toBe(1)
    expect(st.ratings[0]).toBe(1)
    expect(st.rated).toBe(2)
    expect(st.theaters.map((x) => [x.theater.id, x.n])).toEqual([['oz', 2], ['eden', 1]])
    expect(st.home?.theater.id).toBe('oz')
  })
})

describe('films behind a number', () => {
  const list = [
    s({ id: 'a', date: '2026-01-05', rating: 5, vo: true, rewatch: true, reRelease: true }),
    s({ id: 'b', date: '2026-03-07', rating: 3.5, theaterId: 'oz', title: 'Y', premiere: true }),
    s({ id: 'c', date: '2026', rating: 5, theaterId: 'oz', tags: ['riedizione'] }),
    s({ id: 'd', date: '2025-01-05', rating: 5 }),
    s({ id: 'e', date: '2026-01-06', theaterId: null }),
  ]
  const facts = (x: Screening) => (x.title === 'Y' ? { title: 'Y', directors: ['Lynch'], countries: [], runtime: 90 } : x.id === 'a' ? { title: 'X', directors: ['Leone'], countries: [], runtime: 120 } : null)
  const st = yearStats(2026, list, BRESCIA_THEATERS)
  const ids = (p: StatPick) => pickedFilms(p, st, facts).map((g) => g.films.map((x) => x.id))

  it('always matches the number shown', () => {
    const n = (p: StatPick) => ids(p).flat().length
    st.months.forEach((x, value) => expect(n({ kind: 'month', value })).toBe(x))
    st.weekdays.forEach((x, value) => expect(n({ kind: 'weekday', value })).toBe(x))
    st.ratings.forEach((x, value) => expect(n({ kind: 'rating', value })).toBe(x))
    st.theaters.forEach((x) => expect(n({ kind: 'theater', value: x.theater.id })).toBe(x.n))
    st.formats.forEach((x) => expect(n({ kind: 'format', value: x.label })).toBe(x.n))
    expect([n({ kind: 'films' }), n({ kind: 'rated' }), n({ kind: 'reReleases' }), n({ kind: 'rewatches' }), n({ kind: 'premieres' })]).toEqual([st.films, st.rated, st.reReleases, st.rewatches, 1])
    expect(ids({ kind: 'cinemas' }).length).toBe(st.cinemas)
  })
  it('keeps to the period, latest first', () => {
    expect(ids({ kind: 'films' })).toEqual([['b', 'a', 'c']])
    expect(ids({ kind: 'rating', value: 9 })).toEqual([['a', 'c']])
  })
  it('finds a director, and puts the longest film first with the unknown ones apart', () => {
    expect(ids({ kind: 'director', value: 'Lynch' })).toEqual([['b']])
    expect(ids({ kind: 'hours' })).toEqual([['a', 'b'], ['c']])
  })
})
