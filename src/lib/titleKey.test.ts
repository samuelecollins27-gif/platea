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
