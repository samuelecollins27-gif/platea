import { describe, expect, it } from 'vitest'
import { isFilm } from './filmInfo'

const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } })
const date = (y: number) => ({ mainsnak: { datavalue: { value: { time: `+${y}-01-01T00:00:00Z` } } } })

describe('isFilm', () => {
  it('rejects articles that are not films (e.g. the 2025 conclave)', () => {
    expect(isFilm({ claims: { P31: [claim('Q2141')] } }, 2025)).toBe(false)
  })
  it('accepts a film from about the right year', () => {
    expect(isFilm({ claims: { P31: [claim('Q11424')], P577: [date(2025)] } }, 2025)).toBe(true)
    expect(isFilm({ claims: { P57: [claim('Q1')], P577: [date(2024)] } }, 2025)).toBe(true)
  })
  it('rejects a film from another year (a remake or namesake)', () => {
    expect(isFilm({ claims: { P31: [claim('Q11424')], P577: [date(1998)] } }, 2025)).toBe(false)
  })
})
