import { describe, expect, it } from 'vitest'
import { ALL_THEATERS } from '../data/theaters'
import { readAllPlans } from './plans.testutil'
import { findSeat, layoutFor, placeSeat, planFor, planScreens, planSeats } from './seats'

readAllPlans()

const count = (id: string, hall = '') => planFor(id, hall)!.rows.reduce((n, r) => n + planSeats(r).length, 0)

describe('plans of the Padova cinemas', () => {
  it('has every hall, with the seats the cinema shows', () => {
    for (const id of ['portoastra', 'multiastra']) {
      const halls = ALL_THEATERS.find((t) => t.id === id)!.halls!
      expect(planScreens(id)).toEqual(halls.map((h) => h.name))
      expect(halls.map((h) => count(id, h.name))).toEqual(halls.map((h) => h.seats))
    }
    expect(count('rex')).toBe(364)
  })
  it('never puts two seats in one place or outside the hall', () => {
    for (const [id, hall] of [['multiastra', 'Technicolor'], ['multiastra', 'Astra'], ['multiastra', "D'Essai"], ['rex', '']]) {
      const plan = planFor(id, hall)!
      for (const row of plan.rows) {
        const cols = planSeats(row).map((s) => s.col)
        expect(new Set(cols).size).toBe(cols.length)
        expect(cols.every((c) => c >= 1 && c <= plan.cols)).toBe(true)
      }
    }
  })
  it('finds a seat where it is: Technicolor numbers from the right, Rex from the left', () => {
    const at = (id: string, hall: string, seat: string) => placeSeat(seat, layoutFor(ALL_THEATERS.find((t) => t.id === id), hall), planFor(id, hall))
    expect(at('multiastra', 'Technicolor', 'A24')).toEqual({ row: 0, x: 1 })
    expect(at('multiastra', 'Technicolor', 'G1')).toEqual({ row: 7, x: 25 })
    expect(at('rex', '', 'A9')).toEqual({ row: 0, x: 10 })
    expect(at('rex', '', 'Y12')).toEqual({ row: 25, x: 15 })
  })
})

describe('halls whose rows are not single letters', () => {
  const name = (id: string, hall: string, seat: string) => findSeat(planFor(id, hall)!, seat)?.name
  it('keeps row and seat apart when the row is a number', () => {
    expect(name('it-catania', 'Sala 1', '10/7')).toBe('10/7')
    expect(name('it-catania', 'Sala 1', '10-7')).toBe('10/7')
    expect(name('it-catania', 'Sala 1', '107')).toBeUndefined()
  })
  it('reads two letters, balcony rows and boxes', () => {
    expect(name('it-siracusa', 'Sala 4', 'aa 3')).toBe('AA3')
    expect(name('it-imperia', 'Ariston', 'g12/5')).toBe('G12/5')
    expect(name('it-imperia', 'Ariston', 'P7/2')).toBe('P7/2')
  })
  it('gives a seat its own row when it stands at the end of another', () => {
    expect(name('it-caserta', 'Sala 1', 'X16')).toBe('X16')
    expect(name('it-caserta', 'Sala 1', 'G15')).toBe('G15')
  })
  it('names wheelchair spaces in a row of their own', () => {
    expect(name('it-catania', 'Sala 6', '♿2')).toBe('♿2')
  })
})
