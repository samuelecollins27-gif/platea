import { describe, expect, it } from 'vitest'
import { isReRelease } from './format'
import { pickFilm, cleanTitle } from './filmId'

it('a re-release switched off by hand stays off', () => {
  expect(isReRelease({ reRelease: false, tags: ['re release'] })).toBe(false)
  expect(isReRelease({ tags: ['re release'] })).toBe(true)
})

describe('pickFilm (TMDb results → one film)', () => {
  const hits = [{ id: 1, release_date: '2015-06-17' }, { id: 2, release_date: '2026-11-20' }]
  it('takes the film of the diary year', () => {
    expect(pickFilm(hits, 2015, '2026-12-22')).toBe(1)
    expect(pickFilm(hits, 2016, '2026-12-22')).toBe(1)
    expect(pickFilm(hits, 1999, '2026-12-22')).toBe(0)
  })
  it('without a year takes the one in cinemas now, else the first', () => {
    expect(pickFilm(hits, undefined, '2026-12-22')).toBe(2)
    expect(pickFilm([hits[0]], undefined, '2026-12-22')).toBe(1)
    expect(pickFilm([], undefined, '2026-12-22')).toBe(0)
  })
  it('drops what cinemas add to a title', () => {
    expect(cleanTitle('Mustang (2026)')).toBe('Mustang')
  })
})
