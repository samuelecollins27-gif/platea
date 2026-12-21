import { describe, expect, it } from 'vitest'
import { yearStats } from './stats'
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
