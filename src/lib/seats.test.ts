import { describe, expect, it } from 'vitest'
import type { Theater } from '../types'
import { layoutFor, parseSeat, placeSeat } from './seats'

const hall = { rows: 10, seats: 14 }
const oz = { id: 'oz', layouts: { 'sala 5': hall } } as unknown as Theater

describe('seats', () => {
  it('knows a hall only when the user drew it', () => {
    expect(layoutFor(oz, 'Sala 5')).toEqual(hall)
    expect(layoutFor(oz, 'Sala 1')).toBeNull()
    expect(layoutFor({ id: 'sociale' } as Theater, undefined)).toBeNull()
  })
  it('places a seat in a drawn hall, and never guesses', () => {
    expect(placeSeat('f 7', hall)).toEqual({ row: 5, x: 7 })
    expect(placeSeat('F7', null)).toBeNull()
    expect(placeSeat('P7', hall)).toBeNull()
    expect(placeSeat('F20', hall)).toBeNull()
  })
  it('leaves alone the seats picked on the old plans that are not a letter and a number', () => {
    for (const s of ['10/7', 'AA3', 'G12/5', 'A♿1', '']) expect(parseSeat(s)).toBeNull()
  })
})
