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
