import { describe, expect, it } from 'vitest'
import { pickPlot } from './tmdb'
import { nextRating } from './rating'

const hit = (id: number, title: string, year: number, original_title = title) => ({ id, title, original_title, release_date: `${year}-10-03` })

describe('pickPlot', () => {
  const stars = [hit(1, 'È nata una stella', 1976, 'A Star Is Born'), hit(2, 'Altro film', 2018), hit(3, 'A Star Is Born', 2018)]
  it('takes the same title from the right year, not a remake', () => expect(pickPlot(stars, 'A Star Is Born', 2018)?.id).toBe(3))
  it('takes a film listed under its Italian title', () => expect(pickPlot([hit(4, 'La grande bellezza', 2013)], 'The Great Beauty', 2013)?.id).toBe(4))
  it('takes nothing rather than a film from another year', () => expect(pickPlot(stars, 'A Star Is Born', 1954)).toBeUndefined())
  it('without a year, needs the same title', () => {
    expect(pickPlot(stars, 'A Star Is Born')?.id).toBe(1)
    expect(pickPlot(stars, 'Una stella')).toBeUndefined()
  })
})

it('nextRating: full, half, none', () => {
  expect([nextRating(0, 4), nextRating(4, 4), nextRating(3.5, 4), nextRating(3.5, 5)]).toEqual([4, 3.5, 0, 5])
})
