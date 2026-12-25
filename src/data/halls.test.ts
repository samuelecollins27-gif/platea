import { describe, expect, it } from 'vitest'
import { ALL_THEATERS, isListed } from './theaters'
import { HALLS } from './halls'
import { planFor, planScreens, planSeats } from '../lib/seats'
import { PLANNED } from '../lib/plans'
import { readAllPlans } from '../lib/plans.testutil'

readAllPlans()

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
  it('have real plans that can be drawn and picked from', () => {
    for (const id of PLANNED) {
      expect(byId.has(id), id).toBe(true)
      const names = byId.get(id)!.halls?.map((h) => h.name)
      for (const hall of planScreens(id)) expect(names, id).toContain(hall)
      for (const hall of planScreens(id).length ? planScreens(id) : ['']) {
        const plan = planFor(id, hall)!
        const seats = plan.rows.flatMap((r) => planSeats(r).map((s) => s.name))
        expect(new Set(seats).size, `${id} ${hall}: a name for every seat`).toBe(seats.length)
        for (const row of plan.rows) {
          const cols = planSeats(row).map((s) => s.col)
          expect(new Set(cols).size, `${id} ${hall} ${row[0]}`).toBe(cols.length)
          expect(cols.every((c) => c >= 1 && c <= plan.cols), `${id} ${hall} ${row[0]}`).toBe(true)
        }
      }
    }
  })
  it('are there for nearly every cinema shown', () => {
    const missing = ALL_THEATERS.filter((t) => isListed(t) && !t.seats && !t.halls?.some((h) => h.seats)).map((t) => t.id)
    expect(missing.length).toBeLessThan(20)
  })
})
