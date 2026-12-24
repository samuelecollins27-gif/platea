import { describe, expect, it } from 'vitest'
import { isFilm, pickEntity } from './filmInfo'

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

describe('pickEntity', () => {
  const film = (title: string, dates: [number, string?][]) => ({
    claims: { P31: [claim('Q202866')], P577: dates.map(([y, rank]) => ({ rank: rank ?? 'normal', ...date(y) })) },
    sitelinks: { enwiki: { title } },
  })
  const across = film('Spider-Man: Across the Spider-Verse', [[2022, 'deprecated'], [2023]])
  it('ignores the outdated release date of a sequel listed first', () => {
    const beyond = film('Spider-Man: Beyond the Spider-Verse', [[2024, 'deprecated'], [2027]])
    expect(isFilm(beyond, 2023)).toBe(false)
    expect(pickEntity(['b', 'a'], { a: across, b: beyond }, 'Spider-Man: Across the Spider-Verse', 2023)).toBe('a')
  })
  it('prefers the same title over a sequel from the year after', () => {
    const ents = { a: film('Fear Street: 1994 (film)', [[2021]]), b: film('Fear Street: 1978', [[2021], [2022]]) }
    expect(pickEntity(['b', 'a'], ents, 'Fear Street 1994', 2021)).toBe('a')
  })
  it('keeps the search order when no title matches (a translated title)', () => {
    const ents = { a: film('Parallel Tales', [[2026]]), b: film('Other', [[2026]]) }
    expect(pickEntity(['a', 'b'], ents, 'Storie parallele', 2026)).toBe('a')
  })
})
