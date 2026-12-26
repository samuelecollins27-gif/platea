import { describe, expect, it } from 'vitest'
import { ALL_THEATERS, fromLongList, isListed } from './theaters'
import { HALLS } from './halls'

const byId = new Map(ALL_THEATERS.map((t) => [t.id, t]))

describe('screens and seats of the cinemas', () => {
  it('belong to cinemas that exist, with sound numbers', () => {
    for (const [id, info] of Object.entries(HALLS)) {
      expect(byId.has(id), id).toBe(true)
      const names = info.halls?.map((h) => h.name) ?? []
      expect(new Set(names).size, id).toBe(names.length)
      if (info.halls) expect(info.screens, id).toBe(names.length)
      for (const h of info.halls ?? []) if ('seats' in h) expect(h.seats, `${id} ${h.name}`).toBeGreaterThan(10)
    }
  })
  it('are there for nearly every hand-picked or main cinema', () => {
    const missing = ALL_THEATERS.filter((t) => isListed(t) && (t.main || !fromLongList(t.id)) && !t.seats && !t.halls?.some((h) => h.seats)).map((t) => t.id)
    expect(missing.length).toBeLessThan(20)
  })
})
