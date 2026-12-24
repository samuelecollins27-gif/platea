import { describe, expect, it } from 'vitest'
import { ALL_THEATERS } from '../data/theaters'
import { backdropFor } from './backdrops'
import { FESTIVAL_PINS } from './festivals'

describe('backdropFor', () => {
  it('gives every cinema and festival a photo with its credit', () => {
    for (const th of [...ALL_THEATERS, ...FESTIVAL_PINS]) {
      const b = backdropFor(th)
      expect(b.src && b.credit && b.page, th.id).toBeTruthy()
    }
  })

  it('gives the Brescia cinemas (and Rex) all different photos', () => {
    const ids = ['eden', 'moretto', 'sociale', 'oz', 'santagiulia', 'sereno', 'wiz', 'rex']
    expect(new Set(ids.map((id) => backdropFor(ALL_THEATERS.find((t) => t.id === id)!).src)).size).toBe(8)
  })

  it('uses all the photos, none on most of the cinemas', () => {
    const n = new Map<string, number>()
    for (const th of ALL_THEATERS) n.set(backdropFor(th).src, (n.get(backdropFor(th).src) ?? 0) + 1)
    expect(n.size).toBe(9)
    expect(Math.max(...n.values())).toBeLessThan(ALL_THEATERS.length / 3)
  })
})
