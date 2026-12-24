import { expect, test } from 'vitest'
import { looksReRelease } from './format'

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
