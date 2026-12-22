import { beforeEach, describe, expect, it, vi } from 'vitest'
import { archiveNotes, eraseDeviceKeys, forgetOwner, safeSet, takeOver } from './storage'
import { emptyData } from './store'
import { fakeStorage } from './fakeStorage.testutil'
import type { Screening } from '../types'

const film = (id: string, extra: object = {}) => ({ id, title: id, date: '2026-01-01', theaterId: null, format: 'Digital', source: 'manual', ...extra }) as Screening
const diary = (...s: Screening[]) => ({ ...emptyData(), screenings: s })
beforeEach(() => { vi.stubGlobal('localStorage', fakeStorage()) })

describe('safeSet', () => {
  it('makes room by dropping the poster and film-info caches', () => {
    vi.stubGlobal('localStorage', fakeStorage(100))
    localStorage.setItem('platea:posters:v2', 'x'.repeat(70))
    expect(safeSet('platea:data:v1', 'y'.repeat(60))).toBe(true)
    expect(localStorage.getItem('platea:data:v1')).toHaveLength(60)
  })
  it('reports a full device instead of throwing', () => {
    vi.stubGlobal('localStorage', fakeStorage(20))
    expect(safeSet('platea:data:v1', 'y'.repeat(60))).toBe(false)
  })
})

describe('archiveNotes', () => {
  it('keeps the text of old notes, adding to what is already there', () => {
    archiveNotes({ ...diary({ ...film('a'), note: 'con Luca' } as Screening) })
    archiveNotes({ ...diary({ ...film('b'), note: 'fila A' } as Screening) })
    const kept = JSON.parse(localStorage.getItem('platea:notes-archive')!)
    expect([kept.a.note, kept.b.note]).toEqual(['con Luca', 'fila A'])
  })
  it('writes nothing when there are no notes', () => {
    archiveNotes(diary(film('a')))
    expect(localStorage.getItem('platea:notes-archive')).toBeNull()
  })
})

describe('takeOver (which account the diary on this device belongs to)', () => {
  it('lets the first account adopt a diary started without one', () => {
    expect(takeOver('sam', diary(film('a')))).toBeNull()
  })
  it('never hands one account the films of another', () => {
    takeOver('sam', diary(film('a')))
    expect(takeOver('luca', diary(film('a')))?.screenings).toEqual([])
  })
  it('gives the first account its films back', () => {
    takeOver('sam', diary(film('a')))
    takeOver('luca', diary(film('a')))
    expect(takeOver('sam', diary(film('b')))?.screenings.map((s) => s.id)).toEqual(['a'])
  })
  it('gives them back also after the other account signed out', () => {
    takeOver('sam', diary(film('a')))
    takeOver('luca', diary(film('a')))
    forgetOwner()
    expect(takeOver('sam', diary(film('new')))?.screenings.map((s) => s.id)).toEqual(['a', 'new'])
    expect(takeOver('sam', diary())).toBeNull()
  })
  it('refuses to switch when the old diary cannot be set aside', () => {
    takeOver('sam', diary())
    vi.stubGlobal('localStorage', fakeStorage(60))
    localStorage.setItem('platea:owner', 'sam')
    expect(() => takeOver('luca', diary(film('a')))).toThrow('storageFull')
    expect(localStorage.getItem('platea:owner')).toBe('sam')
  })
})

it('eraseDeviceKeys removes every trace of a diary but keeps the language', () => {
  for (const k of ['platea:owner', 'platea:stash:sam', 'platea:notes-archive', 'platea:lastSync', 'platea:lang']) localStorage.setItem(k, 'x')
  eraseDeviceKeys()
  expect(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))).toEqual(['platea:lang'])
})
