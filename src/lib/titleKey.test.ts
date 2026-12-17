import { expect, it } from 'vitest'
import { titleKey } from './titleKey'

it('matches Italian programme titles with Letterboxd titles', () => {
  expect(titleKey('DUNE PARTE TRE')).toBe(titleKey('Dune: Part Three'))
  expect(titleKey('Dune - Parte Due')).toBe(titleKey('Dune: Part Two'))
  expect(titleKey('Avatar: Fuoco e cenere')).toBe(titleKey('AVATAR - FUOCO E CENERE'))
  expect(titleKey('Dune: Part Two')).not.toBe(titleKey('Dune: Part Three'))
})
