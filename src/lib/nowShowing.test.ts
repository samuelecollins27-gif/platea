import { describe, expect, it } from 'vitest'
import { findNow, km, filmsByCinema, nearestWith, nowShowing, searchNow, showsByDay } from './nowShowing'
import { niceTitle } from './showtimes'

const show = (d: string, t: string, v?: string) => ({ d, t, ...(v ? { v } : {}) })
const cinemas = {
  oz: { url: '', films: [{ title: 'DUNE PARTE TRE', shows: [show('2026-12-25', '15:00'), show('2026-12-25', '21:00')] }, { title: 'HEXE - IL REGNO DELLE STREGHE', shows: [show('2026-12-26', '15:00')] }] },
  milano: { url: '', films: [{ title: 'Dune - Parte Tre', original: 'Dune: Part Three', director: 'Denis Villeneuve', shows: [show('2026-12-26', '20:00', 'O.V.')] }, { title: 'Hexe: Il Regno Delle Streghe', original: 'Hexed', shows: [show('2026-12-26', '17:00')] }] },
  castlebar: { url: '', films: [{ title: 'Hexed', shows: [show('2026-12-26', '13:00')] }, { title: 'Dune: Part Two', shows: [show('2026-12-26', '13:00')] }] },
  bolzano: { url: '', films: [{ title: 'Wie Verhext', original: 'Hexed', shows: [show('2026-12-26', '13:00', 'in tedesco')] }] },
  hidden: { url: '', films: [{ title: 'Mustang', shows: [show('2026-12-26', '13:00')] }] },
}
const films = nowShowing(cinemas, new Set(['oz', 'milano', 'castlebar', 'bolzano']))

describe('films showing now', () => {
  it('joins the spellings and languages of one film, not its sequels', () => {
    expect(films.map((f) => [f.title, f.at.map((x) => x.theaterId)])).toEqual([
      ['Hexe: Il Regno delle Streghe', ['oz', 'milano', 'castlebar', 'bolzano']],
      ['Dune Parte Tre', ['oz', 'milano']],
      ['Dune: Part Two', ['castlebar']],
    ])
  })
  it('finds a film by part of its title, original title or director, without accents', () => {
    const titles = (q: string) => searchNow(films, q).map((f) => f.title)
    expect(titles('dune')).toEqual(['Dune Parte Tre', 'Dune: Part Two'])
    expect(titles('STRÉGHE')).toEqual(['Hexe: Il Regno delle Streghe'])
    expect(titles('hexed')).toEqual(['Hexe: Il Regno delle Streghe'])
    expect(titles('villeneuve')).toEqual(['Dune Parte Tre'])
    expect(titles('une')).toEqual([])
    expect(titles(' ')).toEqual([])
  })
  it('finds it again from any cinema’s title', () => {
    expect(findNow(films, 'Wie Verhext')?.title).toBe('Hexe: Il Regno delle Streghe')
    expect(findNow(films, 'Mustang')).toBeUndefined()
  })
  it('lists the days still to come, without today’s shows already started', () => {
    const days = showsByDay(findNow(films, 'Dune Parte Tre')!, '2026-12-25', '16:00')
    expect([...days]).toEqual([
      ['2026-12-25', [{ theaterId: 'oz', shows: [show('2026-12-25', '21:00')] }]],
      ['2026-12-26', [{ theaterId: 'milano', shows: [show('2026-12-26', '20:00', 'O.V.')] }]],
    ])
  })
  it('lists each film once, under the nearest cinema that has it', () => {
    const place = (id: string, lat: number) => ({ id, name: id, city: id, area: id, address: '', lat, lon: 10 })
    const theaters = [place('oz', 45.5), place('milano', 45.6), place('castlebar', 53), place('bolzano', 46.5)]
    const on = (day?: string) => films.map((f) => ({ ...f, at: f.at.map((x) => ({ ...x, today: !day || x.film.shows.some((s) => s.d === day) })) }))
    const order = (lat: number, day?: string) => filmsByCinema(on(day), theaters, { lat, lon: 10 }).map((x) => [x.theater.id, ...x.films.map((f) => f.title)])
    expect(order(53)).toEqual([['castlebar', 'Hexe: Il Regno delle Streghe', 'Dune: Part Two'], ['milano', 'Dune Parte Tre']])
    expect(order(45.4)).toEqual([['oz', 'Hexe: Il Regno delle Streghe', 'Dune Parte Tre'], ['castlebar', 'Dune: Part Two']])
    // only what is on that day
    expect(order(45.4, '2026-12-25')).toEqual([['oz', 'Dune Parte Tre']])
    expect(nearestWith(findNow(films, 'Dune: Part Two')!, theaters, { lat: 45.4, lon: 10 })?.theater.id).toBe('castlebar')
  })
  it('takes a title with its year for the same film', () => {
    const today = [show('2026-12-26', '15:00')]
    const [film, ...others] = nowShowing({ eden: { url: '', films: [{ title: 'Mustang (2026)', original: 'Mustang2026', shows: today }] }, anteo: { url: '', films: [{ title: 'Mustang', shows: today }] } }, new Set(['eden', 'anteo']))
    expect([film.title, film.at.length, others.length]).toEqual(['Mustang', 2, 0])
    expect(findNow([film], 'Mustang (2026)')).toBe(film)
  })
  it('measures distances', () => {
    expect(km({ lat: 45.5416, lon: 10.2118 }, { lat: 45.4642, lon: 9.19 })).toBeCloseTo(80, -1)
  })
})

it('lowers the short words of Webtic’s titles', () => {
  expect(niceTitle('Bentornati Al Sud')).toBe('Bentornati al Sud')
  expect(niceTitle('Radio Praga - Le Onde Della Libertà')).toBe('Radio Praga - Le Onde della Libertà')
  expect(niceTitle('E.T. L\'Extra-Terrestre')).toBe('E.T. L\'Extra-Terrestre')
})
