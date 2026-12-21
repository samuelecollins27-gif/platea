import { describe, expect, it } from 'vitest'
import { yearStats } from './stats'
import { BRESCIA_THEATERS } from '../data/theaters'
import type { Screening } from '../types'

const s = (p: Partial<Screening>): Screening => ({ id: Math.random().toString(), title: 'X', date: '2026-01-01', theaterId: 'eden', format: 'Digital', source: 'manual', ...p })

describe('yearStats formats', () => {
  it('counts a VO screening as digital too', () => {
    const st = yearStats(2026, [s({}), s({ vo: true }), s({ format: '70mm' })], BRESCIA_THEATERS)
    expect(st.formats).toEqual([{ label: 'Digital', n: 2 }, { label: 'VO', n: 1 }, { label: '70mm', n: 1 }])
  })
  it('leaves out screenings without a date or cinema', () => {
    expect(yearStats('all', [s({}), s({ date: '' }), s({ theaterId: null })], BRESCIA_THEATERS).films).toBe(1)
  })
})
