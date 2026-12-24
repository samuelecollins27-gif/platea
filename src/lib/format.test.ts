import { expect, test } from 'vitest'
import { isPremiere, looksReRelease, returnLabel, seenBefore } from './format'

test('a film seen two years or more after its release looks like a re-release', () => {
  expect(looksReRelease('2026-12-24', 1999)).toBe(true)
  expect(looksReRelease('2026-12-24', 2024)).toBe(true)
})

test('a film from this year or last year does not', () => {
  expect(looksReRelease('2026-12-24', 2026)).toBe(false)
  expect(looksReRelease('2026-01-05', 2025)).toBe(false)
})

test('the exact release day counts when it is known', () => {
  expect(looksReRelease('2026-01-05', 2024, '2024-12-20')).toBe(false)
  expect(looksReRelease('2026-12-20', 2024, '2024-12-20')).toBe(true)
})

test('a release day from another year than the one written is ignored', () => {
  expect(looksReRelease('2026-01-05', 1984, '2024-12-20')).toBe(true)
})

test('with only the year of the screening, the years are compared', () => {
  expect(looksReRelease('2009', 1982, '1982-06-25')).toBe(true)
  expect(looksReRelease('2009', 2008, '2008-06-25')).toBe(false)
})

test('nothing is guessed without a year or a date', () => {
  expect(looksReRelease('2026-12-24')).toBe(false)
  expect(looksReRelease('', 1999)).toBe(false)
  expect(looksReRelease('2026-12-24', 19)).toBe(false)
})

test('a film already in the diary on an earlier day was seen before', () => {
  const diary = [{ title: 'Paris, Texas', year: 1984, date: '2024-05-01' }]
  expect(seenBefore({ title: 'paris texas', year: 1984, date: '2026-12-24' }, diary)).toBe(true)
  expect(seenBefore({ title: 'Paris, Texas', date: '2026-12-24' }, diary)).toBe(true)
  expect(seenBefore({ title: 'Paris, Texas', year: 1984, date: '2024-05-01' }, diary)).toBe(false)
  expect(seenBefore({ title: 'Paris, Texas', year: 1984, date: '2023-05-01' }, diary)).toBe(false)
  expect(seenBefore({ title: 'Paris', date: '2026-12-24' }, diary)).toBe(false)
  expect(seenBefore({ title: '', date: '2026-12-24' }, diary)).toBe(false)
})

test('a remake with the same title was not seen before', () => {
  expect(seenBefore({ title: 'Suspiria', year: 2018, date: '2018-12-30' }, [{ title: 'Suspiria', year: 1977, date: '2017-01-01' }])).toBe(false)
})

test('with only a year, the film must have been seen in an earlier year', () => {
  const diary = [{ title: 'Alien', year: 1979, date: '2009' }]
  expect(seenBefore({ title: 'Alien', year: 1979, date: '2009-06-01' }, diary)).toBe(false)
  expect(seenBefore({ title: 'Alien', year: 1979, date: '2010' }, diary)).toBe(true)
})

test('rewatch and re-release combine into one label', () => {
  expect(returnLabel({ rewatch: true, reRelease: true })).toBe('rewatchReRelease')
  expect(returnLabel({ rewatch: true, tags: ['re release'] })).toBe('rewatchReRelease')
  expect(returnLabel({ rewatch: true })).toBe('rewatch')
  expect(returnLabel({ reRelease: true })).toBe('reRelease')
  expect(returnLabel({})).toBe(null)
})

test('a première comes from the flag, else from the Letterboxd tags', () => {
  expect(isPremiere({ premiere: true })).toBe(true)
  expect(isPremiere({ tags: ['première'] })).toBe(true)
  expect(isPremiere({ tags: ['world premiere'] })).toBe(true)
  expect(isPremiere({ premiere: false, tags: ['premiere'] })).toBe(false)
  expect(isPremiere({ tags: ['prima fila'] })).toBe(false)
})
