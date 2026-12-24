import { describe, expect, it } from 'vitest'
import { formatFromVersion } from './showtimes'
import { genreLabel, versionLabel } from './programmeText'
import { isReRelease } from './format'
import { pickFilm, cleanTitle } from './filmId'

describe('formatFromVersion', () => {
  it('keeps both the 70mm projection and the original language', () => {
    expect(formatFromVersion('70mm Energia O.V. sub ita')).toEqual({ format: '70mm', vo: true })
  })
  it('reads the other labels', () => {
    expect(formatFromVersion('FILM IN INGLESE IL CINE')).toEqual({ format: 'Digital', vo: true })
    expect(formatFromVersion('INFINITY VISION')).toEqual({ format: 'Digital', vo: false })
    expect(formatFromVersion()).toEqual({ format: 'Digital', vo: false })
  })
})

describe('programme labels', () => {
  it('translates the first genre in English and leaves Italian alone', () => {
    expect(genreLabel('Fantascienza, Azione', 'en')).toBe('Sci-fi')
    expect(genreLabel('Commedia Romantica', 'en')).toBe('Romantic comedy')
    expect(genreLabel('Fantascienza, Azione', 'it')).toBe('Fantascienza')
    expect(genreLabel('Adventure, Comedy', 'it')).toBe('Avventura')
    expect(genreLabel(' ', 'en')).toBe('')
  })
  it('translates version labels in English', () => {
    expect(versionLabel('70mm Energia O.V. sub ita', 'en')).toBe('70mm Energia original version, Italian subtitles')
    expect(versionLabel('OSPITE IN SALA', 'en')).toBe('Guest in attendance')
    expect(versionLabel('OSPITE IN SALA', 'it')).toBe('Ospite in Sala')
  })
})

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
