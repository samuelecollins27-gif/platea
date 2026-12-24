import { describe, expect, it } from 'vitest'
import { ALL_THEATERS, isListed } from './theaters'
import { HALLS } from './halls'
import { planFor, planScreens, planSeats } from '../lib/seats'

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
  it('agree with the real plans we draw', () => {
    for (const t of ALL_THEATERS) {
      const count = (hall: string) => planFor(t.id, hall)!.rows.reduce((n, r) => n + planSeats(r).length, 0)
      if (planFor(t.id, '')) expect(t.seats, t.id).toBe(count(''))
      for (const name of planScreens(t.id)) expect(t.halls?.find((h) => h.name === name)?.seats, `${t.id} ${name}`).toBe(count(name))
    }
  })
  it('are there for nearly every cinema shown', () => {
    const missing = ALL_THEATERS.filter((t) => isListed(t) && !t.seats && !t.halls?.some((h) => h.seats)).map((t) => t.id)
    expect(missing.length).toBeLessThan(20)
  })
})
