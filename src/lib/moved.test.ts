import { expect, it } from 'vitest'
import { newAddress } from './moved'

const asked = 'https://someone.github.io/platea/version.json?t=1'
it('knows when the site answers from another address', () => {
  expect(newAddress('https://plateacinema.com/version.json?t=1', asked)).toBe('https://plateacinema.com/')
})
it('stays put at the same address, or while the new one has no https yet', () => {
  expect(newAddress(asked, asked)).toBeNull()
  expect(newAddress('http://plateacinema.com/version.json', asked)).toBeNull()
})
