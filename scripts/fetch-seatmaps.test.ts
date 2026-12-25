import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS module
import { seatLabel, toPlan } from './fetch-seatmaps.mjs'
import { placeSeat, planFor, layoutFor } from '../src/lib/seats'
import { readAllPlans } from '../src/lib/plans.testutil'

readAllPlans()

const seat = (fila: number, colonna: number, alias: string, tipologia = 'STANDARD') => ({ fila, colonna, alias, tipologia, web_visible: 1 })

describe('toPlan', () => {
  it('keeps Webtic\'s order: the top line is the front row, whatever its letter', () => {
    const plan = toPlan([
      seat(2, 3, 'B/1'), seat(2, 4, 'FILA B POSTO 2'),
      seat(3, 2, 'P.D.', 'DISABILE'), seat(3, 3, 'FILA A POSTO 1'), seat(3, 4, 'FILA A POSTO 2'),
      seat(3, 4, 'FILA A POSTO 2'), // group seats come twice
    ])
    expect(plan.cols).toBe(3)
    expect(plan.rows).toEqual([
      ['B', [[2, 1], [3, 2]]],
      ['A', [[1, 0, 'D'], [2, 1], [3, 2]]],
    ])
  })
})

describe('seatLabel', () => {
  it('reads every way Webtic names a seat', () => {
    expect(['B/3', 'FILA B POSTO 3', '12/ 3', 'AA/3', 'POLTRONA FILA 18 POSTO 3', 'GALLERIA FILA 2 POSTO 3', 'PALCO 4 POSTO 3', 'P. D.', 'D8/', 'E/12.'].map(seatLabel))
      .toEqual([['B', 3], ['B', 3], ['12', 3], ['AA', 3], ['18', 3], ['G2', 3], ['P4', 3], ['', 0], ['D', 8], ['E', 12]])
  })
  it('leaves out halls with unnumbered seats', () => {
    expect(seatLabel('POSTO UNICO')).toBeNull()
    expect(toPlan([seat(1, 1, 'POSTO UNICO')])).toBeNull()
  })
})

describe('real plans', () => {
  it('finds Oz screens however the number is written', () => {
    expect(planFor('oz', 'Sala 5')?.name).toBe('Sala 5')
    expect(planFor('oz', 'sala 05')?.name).toBe('Sala 5')
    expect(planFor('sociale', undefined)).not.toBeNull()
    expect(planFor('eden', 'Sala 1')?.rows.length).toBe(17)
    expect(planFor('eden', 'Sala 2')?.rows.length).toBe(4)
    expect(planFor('sereno', undefined)).toBeNull()
  })
  it('places a seat where it really is', () => {
    const plan = planFor('sociale', '')!
    const layout = layoutFor({ id: 'sociale' } as never, '')
    const p = placeSeat('P1', layout, plan)!
    expect(p.row).toBe(0)
    expect(p.x).toBeGreaterThan(0)
    expect(p.x).toBeLessThanOrEqual(layout.seats)
  })
})

describe('wheelchair spaces', () => {
  it('can be picked and placed: "A♿2" is the second one in row A', () => {
    const plan = planFor('moretto', 'Super')!
    const r = plan.rows.findIndex(([l]) => l === 'F')
    const p = placeSeat('F♿2', layoutFor({ id: 'moretto' } as never, 'Super'), plan)
    expect(p).toEqual({ row: r, x: 13 })
    expect(placeSeat('F♿1', layoutFor({ id: 'moretto' } as never, 'Super'), plan)).toEqual({ row: r, x: 1 })
  })
})
