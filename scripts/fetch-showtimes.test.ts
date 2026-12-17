import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS script without types
import { parseProgramme, splitTitle, isoDay, parseEdenEvent, parseEdenList } from './fetch-showtimes.mjs'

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


describe('Nuovo Eden (Brescia Musei)', () => {
  it('reads the films in sala, not the festivals below', () => {
    const html = `<h2 class="x">In sala</h2><article class="card"><a href="https://www.bresciamusei.com/evento/storie-parallele/"><picture><source data-srcset="https://www.bresciamusei.com/wp-content/uploads/2026/11/SP-538x768.jpg.webp 1200w"><img data-src="https://www.bresciamusei.com/wp-content/uploads/2026/11/SP-538x768.jpg" ></picture></a><h2 class="card__title">Storie parallele</h2></article>
      <h2>Rassegne e eventi</h2><article><a href="https://www.bresciamusei.com/evento/focus/"><h2 class="card__title">Focus</h2></a></article>`
    expect(parseEdenList(html)).toEqual([{ url: 'https://www.bresciamusei.com/evento/storie-parallele/', title: 'Storie parallele', poster: 'https://www.bresciamusei.com/wp-content/uploads/2026/11/SP-538x768.jpg' }])
  })
  it('reads shows, version, director and running time from a film page', () => {
    const html = `<p class="t"><span class="mr-2"><svg></svg></span>
<span>17 dicembre 2026 - 18:15</span>
<span class="ml-3 text-primary">
<span>/ Sala 1</span>
<span> / </span>
<span>o.v. sub. it.</span>
</span></p><p><span>18 dicembre 2026 - 17:00</span><span class="ml-3"><span>/ Sala 1</span><span> / </span><span></span></span></p>
<div class="a">
Un film di</div><div class="b">
Asghar Farhadi</div><div class="a">Durata</div><div class="b">139′</div>`
    expect(parseEdenEvent(html)).toEqual({ director: 'Asghar Farhadi', runtime: 139, shows: [{ d: '2026-12-17', t: '18:15', v: 'o.v. sub. it.' }, { d: '2026-12-18', t: '17:00' }] })
  })
})
