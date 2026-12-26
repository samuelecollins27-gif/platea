import { expect, it } from 'vitest'
import { km } from './distance'
import { searchNow, toFilms } from './inCinemas'

const films = toFilms([
  { total_pages: 2, results: [{ id: 1, title: 'Hexe: Il Regno delle Streghe', original_title: 'Hexed', release_date: '2026-11-25', poster_path: '/a.jpg' }, { id: 2, title: 'Salute!', original_title: 'Salute!', poster_path: null }] },
  { results: [{ id: 2, title: 'Salute!' }, { id: 3, title: 'Il Regno', release_date: '2026-12-01' }] },
])

it('joins the pages, each film once', () => {
  expect(films.map((f) => f.id)).toEqual([1, 2, 3])
  expect(films[0]).toEqual({ id: 1, title: 'Hexe: Il Regno delle Streghe', original: 'Hexed', year: 2026, poster: 'https://image.tmdb.org/t/p/w342/a.jpg' })
  expect(films[1]).toEqual({ id: 2, title: 'Salute!', original: undefined, year: undefined, poster: undefined })
})
it('searches by the start of any word, Italian or original', () => {
  const ids = (q: string) => searchNow(films, q).map((f) => f.id)
  expect(ids('il regno')).toEqual([3, 1])
  expect(ids('STRÉGHE')).toEqual([1])
  expect(ids('hexed')).toEqual([1])
  expect(ids('egno')).toEqual([])
  expect(ids(' ')).toEqual([])
})
it('measures distances', () => {
  expect(km({ lat: 45.5416, lon: 10.2118 }, { lat: 45.4642, lon: 9.19 })).toBeCloseTo(80, -1)
})
