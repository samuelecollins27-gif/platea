import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS script without types
import { parseProgramme, splitTitle, isoDay } from './fetch-showtimes.mjs'

describe('programme scraper', () => {
  it('cleans titles and splits the version', () => {
    expect(splitTitle('NEW! CLUB KID - V.M.14')).toEqual({ title: 'CLUB KID', version: undefined })
    expect(splitTitle('AVENGERS - DOOMSDAY | FILM IN INGLESE')).toEqual({ title: 'AVENGERS - DOOMSDAY', version: 'FILM IN INGLESE' })
    expect(splitTitle('IL GRINCH - FOUR SEASONS [RDC]').title).toBe('IL GRINCH - FOUR SEASONS')
  })
  it('puts day/month in the right year around new year', () => {
    expect(isoDay('2/1', new Date('2026-12-30'))).toBe('2027-01-02')
    expect(isoDay('30/12', new Date('2027-01-02'))).toBe('2026-12-30')
  })
  it('reads a saved cinema page', () => {
    const films = parseProgramme(readFileSync(new URL('./fixtures/sociale.html', import.meta.url), 'utf8'), new Date('2026-12-17'))
    expect(films.length).toBeGreaterThan(2)
    const f = films.find((x: { title: string }) => x.title === 'CLUB KID')
    expect(f.poster).toMatch(/idfilm=\d+/)
    expect(f.runtime).toBe(122)
    expect(f.shows[0]).toMatchObject({ d: expect.stringMatching(/^2026-12-\d\d$/), t: expect.stringMatching(/^\d\d:\d\d$/) })
  })
})
