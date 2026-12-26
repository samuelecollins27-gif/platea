import { describe, expect, it } from 'vitest'
import type { Screening } from '../types'
import { inItaly, screeningsOf, toDetails } from './anyFilm'

const today = '2026-12-26'
const it_ = (...italy: string[]) => ({ italy })

describe('inItaly', () => {
  it('in cinemas: on the list, or out in the last weeks', () => {
    expect(inItaly(true, it_('2026-12-03'), today)).toEqual({ is: 'now', day: '2026-12-03' })
    expect(inItaly(false, it_('2026-12-26'), today)).toEqual({ is: 'now', day: '2026-12-26' })
    expect(inItaly(true, it_('1999-05-07'), today)).toEqual({ is: 'now', day: undefined })
  })
  it('coming, or coming back', () => {
    expect(inItaly(false, it_('2027-01-15'), today)).toEqual({ is: 'soon', day: '2027-01-15' })
    expect(inItaly(false, it_('1999-05-07', '2027-02-01'), today)).toEqual({ is: 'soon', day: '2027-02-01' })
    expect(inItaly(true, it_('2027-01-01'), today)).toEqual({ is: 'soon', day: '2027-01-01' })
  })
  it('not in cinemas, only when TMDb answered', () => {
    expect(inItaly(false, it_('1999-05-07'), today)).toEqual({ is: 'no', day: '1999-05-07' })
    expect(inItaly(false, it_(), today)).toEqual({ is: 'no', day: undefined })
    expect(inItaly(false, null, today)).toEqual({ is: 'unknown' })
    expect(inItaly(false, undefined, today)).toEqual({ is: 'asking' })
    expect(inItaly(true, null, today)).toEqual({ is: 'now' })
  })
})

it('reads titles and Italian cinema dates, leaving out festivals and streaming', () => {
  expect(toDetails({
    title: 'Il ragazzo e l’airone', original_title: '君たちはどう生きるか', release_date: '2023-07-14',
    translations: { translations: [{ data: { title: 'The Boy and the Heron' } }, { data: { title: '' } }] },
    release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ type: 3, release_date: '2023-12-08T00:00:00.000Z' }] },
      { iso_3166_1: 'IT', release_dates: [{ type: 4, release_date: '2024-10-01T00:00:00.000Z' }, { type: 3, release_date: '2024-01-01T00:00:00.000Z' }, { type: 1, release_date: '2023-10-20T00:00:00.000Z' }] }] },
  })).toEqual({ titles: ['Il ragazzo e l’airone', '君たちはどう生きるか', 'The Boy and the Heron'], year: 2023, italy: ['2024-01-01'] })
})

describe('screeningsOf', () => {
  const s = (id: string, title: string, year: number | undefined, date = '2024-01-05') => ({ id, title, year, date }) as Screening
  const ids = (list: Screening[], titles: string[], ...years: number[]) => screeningsOf(list, { titles, years }).map((x) => x.id)
  it('tells remakes apart and knows translated titles', () => {
    const diary = [s('new', 'Dune', 2021), s('old', 'Dune', 1984), s('heron', 'The Boy and the Heron', 2023)]
    expect(ids(diary, ['Dune'], 1984)).toEqual(['old'])
    expect(ids(diary, ['Il ragazzo e l’airone', 'The Boy and the Heron'], 2023)).toEqual(['heron'])
  })
  it('does not take a longer title for this film', () => {
    expect(ids([s('a', 'Toy Story of Terror', 2013)], ['Toy Story'], 2013)).toEqual([])
  })
  it('an entry without a year: the same title, or a close one seen when it was new', () => {
    expect(ids([s('a', 'DUNE PARTE TRE', undefined, '2026-12-20')], ['Dune: Part Three – Messiah'], 2026)).toEqual(['a'])
    expect(ids([s('a', 'DUNE PARTE TRE', undefined, '2020-12-20')], ['Dune: Part Three – Messiah'], 2026)).toEqual([])
  })
})
