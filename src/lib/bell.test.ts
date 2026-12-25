import { describe, expect, it } from 'vitest'
import { stillThere, tagsOf } from './bell'
import type { Screening } from '../types'

const film = (id: string, updatedAt: number, who?: string): Screening => ({ id, title: id, date: '2026-01-01', theaterId: null, format: 'Digital', source: 'manual', updatedAt, ...(who ? { with: [{ id: who, name: who }] } : {}) })

describe('tagsOf', () => {
  it('finds only films tagged with you, latest first', () => {
    const rows = [{ user_id: 'luca', films: [film('a', 1, 'me'), film('b', 5, 'anna'), film('c', 3)] }, { user_id: 'anna', films: [film('d', 9, 'me')] }, { user_id: 'x', films: null }]
    expect(tagsOf('me', rows).map((x) => x.key)).toEqual(['anna:d', 'luca:a'])
  })
  it('ignores your own diary', () => {
    expect(tagsOf('me', [{ user_id: 'me', films: [film('a', 1, 'me')] }])).toEqual([])
  })
})

describe('stillThere', () => {
  it('forgets answered requests and tags taken off, so they ring again if they come back', () => {
    expect(stillThere(['luca:a', 'req:x', 'req:y'], { requests: ['req:x'] })).toEqual(['luca:a', 'req:x'])
    expect(stillThere(['luca:a', 'luca:b', 'req:x'], { tags: ['luca:a'] })).toEqual(['luca:a', 'req:x'])
  })
})
