import { describe, expect, it, vi } from 'vitest'
import { clearDraft, readDraft, saveDraft } from './draft'
import { fakeStorage } from './fakeStorage.testutil'

describe('draft of a new log', () => {
  it('comes back after leaving the form, until it is saved', () => {
    vi.stubGlobal('sessionStorage', fakeStorage())
    saveDraft('', { title: 'Bozza' })
    expect(readDraft('')).toEqual({ title: 'Bozza' })
    clearDraft()
    expect(readDraft('')).toBeNull()
  })
  it('does not fill a form opened from the programme for another film', () => {
    vi.stubGlobal('sessionStorage', fakeStorage())
    saveDraft('', { title: 'Bozza' })
    expect(readDraft('Dune|2026-12-22')).toBeNull()
  })
  it('a film started from the programme is still there from the tab', () => {
    vi.stubGlobal('sessionStorage', fakeStorage())
    saveDraft('Dune|2026-12-22', { title: 'Dune' })
    expect(readDraft('')).toEqual({ title: 'Dune' })
  })
})
