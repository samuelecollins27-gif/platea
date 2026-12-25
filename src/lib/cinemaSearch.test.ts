import { describe, expect, it } from 'vitest'
import type { Theater } from '../types'
import { cinemaGroups, matches } from './cinemaSearch'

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
