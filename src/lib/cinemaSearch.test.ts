import { describe, expect, it } from 'vitest'
import type { Theater } from '../types'
import { cinemaGroups, findCinemas, matches, MOST } from './cinemaSearch'

const cinema = (id: string, name: string, city: string): Theater => ({ id, name, city, area: city, address: '', lat: 0, lon: 0 })
const all = [cinema('ag', 'Multisala Ciak', 'Agrigento'), cinema('oz', 'Multisala Oz', 'Brescia'), cinema('eden', 'Nuovo Eden', 'Brescia'), cinema('rm', 'Adriano', 'Roma')]
const ids = (g: ReturnType<typeof cinemaGroups>) => g.map((x) => [x.city, ...x.cinemas.map((c) => c.id)])

describe('choosing a cinema', () => {
  it('puts yours first by visits, then Brescia, then the other towns', () => {
    const diary = [{ theaterId: 'rm' }, { theaterId: 'oz' }, { theaterId: 'oz' }, { theaterId: null }]
    expect(ids(cinemaGroups(all, diary, ''))).toEqual([[null, 'oz', 'rm'], ['Brescia', 'eden'], ['Agrigento', 'ag']])
  })
  it('has no group of yours in an empty diary', () => {
    expect(cinemaGroups(all, [], '')[0].city).toBe('Brescia')
  })
  it('searches name and town, words in any order, without accents', () => {
    expect(ids(cinemaGroups(all, [], 'roma adr'))).toEqual([[null, 'rm']])
    expect(ids(cinemaGroups(all, [{ theaterId: 'oz' }], ' multisala '))).toEqual([[null, 'oz', 'ag']])
    expect(cinemaGroups(all, [], 'zzz')).toEqual([])
    expect(matches('forli', 'Forlì')).toBe(true)
  })
})

it('puts the nearest town first once it is known where you are, yours still on top', () => {
  const at = (id: string, city: string, lat: number): Theater => ({ ...cinema(id, id, city), lat, lon: 10 })
  const spread = [at('bs', 'Brescia', 45.5), at('to', 'Torino', 45), at('rm1', 'Roma', 42), at('rm2', 'Roma', 41.9)]
  expect(ids(cinemaGroups(spread, [{ theaterId: 'to' }], '', { lat: 41.8, lon: 10 }))).toEqual([[null, 'to'], ['Roma', 'rm2', 'rm1'], ['Brescia', 'bs']])
})

describe('with all the cinemas of Italy', () => {
  const many = Array.from({ length: 300 }, (_, i): Theater => ({ ...cinema(`c${i}`, `Cinema ${i}`, `Town ${i}`), lat: 40 + i / 100, lon: 10, main: i === 200 }))
  const size = (g: ReturnType<typeof cinemaGroups>) => g.reduce((n, x) => n + x.cinemas.length, 0)
  it('shows the nearest ones, or the main ones without a position, and yours always', () => {
    const near = cinemaGroups(many, [{ theaterId: 'c299' }], '', { lat: 40, lon: 10 })
    expect(size(near)).toBe(MOST + 1)
    expect(ids(near).slice(0, 2)).toEqual([[null, 'c299'], ['Town 0', 'c0']])
    expect(ids(cinemaGroups(many, [], ''))).toEqual([['Town 200', 'c200']])
    expect(size(cinemaGroups(many, [], 'cinema'))).toBe(MOST)
  })
  it('puts the town typed before cinemas of that name elsewhere', () => {
    const list = [cinema('a', 'Cinema Roma', 'Cagliari'), cinema('b', 'Adriano', 'Roma')]
    expect(findCinemas(list, 'Roma', () => 0).map((x) => x.id)).toEqual(['b', 'a'])
  })
})
