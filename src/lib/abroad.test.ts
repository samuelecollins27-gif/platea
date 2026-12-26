import { describe, expect, it } from 'vitest'
import { ALL_THEATERS, isListed, WORLD_THEATERS } from '../data/theaters'
import { areaOf, cityOf, isAbroad } from './abroad'
import { cinemaGroups, findCinemas } from './cinemaSearch'
import { plainCinemaTag, resolveCinema } from './letterboxd'
import { km } from './distance'

const by = (id: string) => ALL_THEATERS.find((t) => t.id === id)!
const find = (q: string) => findCinemas(ALL_THEATERS, q, () => 0).map((t) => t.id)

describe('the main cinemas of the world', () => {
  it('are shown, each with its own id, name in town and position, none in Italy', () => {
    expect(WORLD_THEATERS.length).toBeGreaterThan(800)
    expect(WORLD_THEATERS.every((t) => /^w-[a-z]{2}-[a-z0-9-]+$/.test(t.id) && !t.id.startsWith('w-it-') && isAbroad(t) && isListed(t))).toBe(true)
    expect(new Set(ALL_THEATERS.map((t) => t.id)).size).toBe(ALL_THEATERS.length)
    expect(new Set(WORLD_THEATERS.map((t) => `${t.name}|${areaOf(t, 'it')}`)).size).toBe(WORLD_THEATERS.length)
    expect(WORLD_THEATERS.filter((t) => !(Math.abs(t.lat) < 72 && Math.abs(t.lon) <= 180))).toEqual([])
  })
  it('stand near the others of their town: a pin in the wrong place would be far away', () => {
    const town = (t: (typeof WORLD_THEATERS)[number]) => t.id.slice(0, 5) + t.city
    const far = WORLD_THEATERS.filter((t) => WORLD_THEATERS.some((o) => town(o) === town(t) && km(t, o) > 45)).map((t) => t.id)
    expect(far).toEqual([])
  })
  it('say the city and the country in the language of the app', () => {
    const rex = by('w-fr-parigi-le-grand-rex')
    expect([areaOf(rex, 'it'), areaOf(rex, 'en'), cityOf(rex, 'en')]).toEqual(['Parigi, Francia', 'Paris, France', 'Paris'])
    expect(areaOf(by('w-hk-hong-kong-broadway-cinematheque'), 'it')).toBe('Hong Kong')
    expect(areaOf(by('mayomovieworld'), 'it')).toBe('Castlebar, Irlanda')
    expect(WORLD_THEATERS.filter((t) => /[A-Z]{2}$/.test(areaOf(t, 'it')))).toEqual([])
  })
  it('are found by city or country in either language', () => {
    for (const q of ['grand rex', 'parigi rex', 'paris rex', 'rex francia', 'france rex']) expect(find(q), q).toContain('w-fr-parigi-le-grand-rex')
    expect(find('münchen')).toEqual(find('monaco di baviera'))
    expect(find('giappone').length).toBeGreaterThan(20)
  })
  it('come after the Italian ones, and only by searching when it is not known where you are', () => {
    const odeon = find('odeon').map((id) => id.startsWith('w-'))
    expect(odeon.indexOf(true)).toBeGreaterThan(odeon.lastIndexOf(false))
    expect(cinemaGroups(ALL_THEATERS, [], '').flatMap((g) => g.cinemas).some(isAbroad)).toBe(false)
    expect(cinemaGroups(ALL_THEATERS, [], '', { lat: 48.86, lon: 2.35 })[0].cinemas[0].id).toMatch(/^w-fr-parigi/)
  })
  it('match a Letterboxd tag only with their city', () => {
    for (const tag of ['babylon', 'le champo', 'metrograph', 'arsenal']) expect([plainCinemaTag(tag, ALL_THEATERS), resolveCinema(tag, ALL_THEATERS)], tag).toEqual([null, null])
    expect(resolveCinema('babylon berlin', ALL_THEATERS)).toBe('w-de-berlino-babylon')
    expect(resolveCinema('babylon berlino', ALL_THEATERS)).toBe('w-de-berlino-babylon')
  })
})
