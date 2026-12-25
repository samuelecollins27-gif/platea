import { expect, it } from 'vitest'
import { sameFilm, titleKey } from './titleKey'

it('matches Italian programme titles with Letterboxd titles', () => {
  expect(titleKey('DUNE PARTE TRE')).toBe(titleKey('Dune: Part Three'))
  expect(titleKey('Dune - Parte Due')).toBe(titleKey('Dune: Part Two'))
  expect(titleKey('Avatar: Fuoco e cenere')).toBe(titleKey('AVATAR - FUOCO E CENERE'))
  expect(titleKey('Dune: Part Two')).not.toBe(titleKey('Dune: Part Three'))
})

it('matches a shorter title inside a longer one, but not a different part', () => {
  expect(sameFilm('DUNE PARTE TRE', 'Dune: Part Three - Messiah')).toBe(true)
  expect(sameFilm('Dune Parte Tre', 'dune parte 3')).toBe(true)
  expect(sameFilm('DUNE PARTE TRE', 'Dune: Part Two')).toBe(false)
  expect(sameFilm('Dune', 'Dune: Part Two')).toBe(false)
})

it('spots re-releases from the Letterboxd tag', async () => {
  const { isReRelease } = await import('./format')
  expect(isReRelease({ tags: ['📽', 're release'] })).toBe(true)
  expect(isReRelease({ tags: ['re-release'] })).toBe(true)
  expect(isReRelease({ tags: ['release'] })).toBe(false)
})

it('tells apart titles in other scripts', () => {
  expect(sameFilm('千と千尋の神隠し', 'もののけ姫')).toBe(false)
  expect(sameFilm('Сталкер', 'Солярис')).toBe(false)
  expect(sameFilm('もののけ姫', ' もののけ姫 ')).toBe(true)
})
