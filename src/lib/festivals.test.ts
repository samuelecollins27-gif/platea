import { describe, expect, it } from 'vitest'
import { festivalById, festivalFromTag, festivalLabel, FESTIVAL_PINS, FESTIVALS, festivalsFromSavedTags, searchFestivals, isPlaced, placeKey, resolveFestival } from './festivals'
import { importDiary, plainCinemaTag, resolveCinema } from './letterboxd'
import { yearStats } from './stats'
import { isAbroad } from './abroad'
import { ALL_THEATERS, isListed } from '../data/theaters'
import type { Screening } from '../types'

const s = (p: Partial<Screening>): Screening => ({ id: 'x', title: 'X', date: '2026-09-05', theaterId: null, format: 'Digital', source: 'letterboxd', ...p })
let n = 0
/** one diary row per [date, tags], with the title "f0", "f1"… */
const read = (rows: [string, string][], existing: Screening[] = []) => importDiary(
  'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n' + rows.map(([d, tags], i) => `${d},f${i},2026,https://boxd.it/f${i},4,,"${tags}",${d}`).join('\n'),
  'diary.csv', ALL_THEATERS, existing, () => `id${n++}`)
const fest = (r: ReturnType<typeof read>) => r.kept.map((x) => [x.title, x.festival, x.screen, x.theaterId])

describe('festivals from Letterboxd tags', () => {
  it('reads the festival and its venue, with or without a cinema tag', () => {
    const r = read([['2026-09-05', '🎥, biennale, venezia83, palabiennale'], ['2025-09-01', 'venezia82, grande'], ['2026-11-25', 'tff44, massimo'], ['2025-09-20', 'desenzano film festival']])
    expect(fest(r)).toEqual([['f0', 'venezia', 'PalaBiennale', null], ['f1', 'venezia', 'Sala Grande', null], ['f2', 'torino', 'Cinema Massimo', null], ['f3', 'desenzano', undefined, null]])
    expect(r).toMatchObject({ autoPlaced: 4, atFestival: 4, offFestival: 0 })
  })
  it('reads the edition before the name, and the other festivals in the diary', () => {
    const r = read([['2024-11-25', '🎥, 42tff, massimo'], ['2026-11-05', '67fdp'], ['2024-06-20', 'mubifest, adi design museum'], ['2025-08-01', 'film festival del garda'], ['2024-09-02', 'venezia81, corinto']])
    expect(fest(r)).toEqual([['f0', 'torino', 'Cinema Massimo', null], ['f1', 'popoli', undefined, null], ['f2', 'mubifest', 'ADI Design Museum', null], ['f3', 'garda', undefined, null], ['f4', 'venezia', 'Sala Corinto', null]])
  })
  it('reads the Lessinia festival, only in its days', () => {
    expect(fest(read([['2025-08-25', 'lessinia film festival'], ['2026-08-28', '32ffdl'], ['2026-03-01', '🎥, lessinia film festival']])).map((x) => x[1])).toEqual(['lessinia', 'lessinia', undefined])
  })
  it('takes no edition number or format for a festival', () => {
    expect(fest(read([['2026-11-25', '🎥, 70mm, 3d, 1985, 30s']]))).toEqual([['f0', undefined, undefined, null]])
  })
  it('places the Milan cinemas and Arcadia from their bare names', () => {
    const r = read([['2026-03-01', '🎥, arcadia di melzo'], ['2026-03-02', '🎥, anteo'], ['2026-03-03', '🎥, anteo citylife'], ['2026-03-04', '🎥, beltrade'], ['2026-03-05', '🎥, mo.ca']])
    expect(r.kept.map((x) => x.theaterId)).toEqual(['arcadia', 'lo-anteo-palazzo-del-cinema-milano', 'lo-citylife-anteo-milano', 'lo-cinema-beltrade-milano', 'moca'])
  })
  it('places the Padova cinemas from their names', () => {
    const r = read([['2026-03-01', '🎥, porto astra'], ['2026-03-02', '🎥 multiastra'], ['2026-03-03', '🎥, rex']])
    expect(r.kept.map((x) => x.theaterId)).toEqual(['portoastra', 'multiastra', 'rex'])
  })
  it('does not label a film from the festival seen later, in another town or at home', () => {
    const r = read([['2026-10-20', '🎥, sociale, venezia83'], ['2026-09-05', '🎥, oz, biennale'], ['2026-09-06', 'mubi, venezia83'], ['2026-11-20', '🎥, venezia83']])
    expect(fest(r)).toEqual([['f0', undefined, undefined, 'sociale'], ['f1', undefined, undefined, 'oz'], ['f3', undefined, undefined, null]])
    expect(r).toMatchObject({ notCinema: 1, offFestival: 3 })
  })
  it('leaves venue names alone without a festival', () => {
    expect(fest(read([['2026-03-05', '🎥, grande']]))).toEqual([['f0', undefined, undefined, null]])
  })
  it('does not report "📽️ venezia" as an unknown cinema', () => {
    const r = read([['2025-09-01', '📽️ venezia']])
    expect(r.unknownCinemas).toEqual([])
    expect(r.kept[0].festival).toBe('venezia')
  })
  it('keeps a festival film on re-import instead of dropping it as stale', () => {
    const first = read([['2026-09-05', 'venezia83']])
    const again = read([['2026-09-05', 'venezia83']], first.kept)
    expect([again.kept.length, again.stale.length, again.duplicates]).toEqual([0, 0, 1])
  })
})

describe('festivals on films already in the diary', () => {
  it('labels them from the saved tags, but not where it was set or removed by hand', () => {
    const tags = ['🎥', 'biennale', 'darsena']
    expect(festivalsFromSavedTags([s({ id: 'a', tags }), s({ id: 'b', tags, festival: '' }), s({ id: 'c', tags, screen: 'Mia' })], ALL_THEATERS))
      .toEqual([{ id: 'a', patch: { festival: 'venezia', screen: 'Sala Darsena' } }, { id: 'c', patch: { festival: 'venezia' } }])
  })
  it('pins them on the festival unless they were in a cinema the app shows', () => {
    expect(placeKey(s({ festival: 'venezia' }))).toBe('fest:venezia')
    expect(placeKey(s({ festival: 'brixia', theaterId: 'moca' }))).toBe('fest:brixia')
    expect(placeKey(s({ festival: 'brixia', theaterId: 'eden' }))).toBe('eden')
    const pins = FESTIVAL_PINS.map((p) => p.id)
    expect(pins).toContain('fest:venezia')
    // it changes town
    expect(pins).not.toContain('fest:mubifest')
    expect([isPlaced(s({ festival: '' })), isPlaced(s({ festival: 'venezia' }))]).toEqual([false, true])
  })
  it('names the edition by year and recognizes a festival typed by hand', () => {
    expect(festivalLabel(s({ festival: 'venezia' }))).toBe('Venezia 2026')
    expect(resolveFestival('torino film festival')).toBe('torino')
    expect(resolveFestival('trieste film festival', ['Trieste Film Festival'])).toBe('Trieste Film Festival')
  })
})

describe('cinemas shown to everyone', () => {
  const main = ALL_THEATERS.filter((t) => t.main)
  it('has the main cinema of all 110 provinces (Brescia, Milan and Padova are hand-picked)', () => {
    expect(main.length + 3).toBe(110)
    expect(main.every((t) => isListed(t) && t.lat > 35 && t.lat < 47.2 && t.lon > 6.6 && t.lon < 18.6)).toBe(true)
    expect(new Set(ALL_THEATERS.map((t) => t.id)).size).toBe(ALL_THEATERS.length)
  })
  it('never places a film in one of them from a bare tag', () => {
    expect(['ariston', 'moderno', 'the space cinema bologna', 'latina'].map((x) => plainCinemaTag(x, ALL_THEATERS))).toEqual([null, null, null, null])
  })
  it('are the permanent ones of all Italy, each with an id and a position of its own', () => {
    const shown = ALL_THEATERS.filter((t) => isListed(t) && !isAbroad(t))
    expect(shown.length).toBeGreaterThan(1300)
    expect(shown.filter((t) => t.seasonal || t.event || t.hidden)).toEqual([])
    const outside = shown.filter((t) => !(t.lat > 35 && t.lat < 47.2 && t.lon > 6.6 && t.lon < 18.6)).map((t) => t.name)
    expect(outside).toEqual(['Mayo Movie World'])
    const spots = new Map<string, string>()
    for (const t of shown) {
      const spot = `${t.name}|${t.city}`
      expect(spots.has(spot), spot).toBe(false)
      spots.set(spot, t.id)
    }
  })
  it('match a tag with their town only', () => {
    const t = ALL_THEATERS.find((x) => x.id.startsWith('it-') && !x.main && x.name === 'Cinema Eden' ) ?? ALL_THEATERS.find((x) => x.id.startsWith('it-') && !x.main && /Eden/.test(x.name))!
    expect(resolveCinema('eden', ALL_THEATERS)).toBe('eden')
    expect(resolveCinema(`${t.name} ${t.city}`, ALL_THEATERS)).toBe(t.id)
    expect(['cinema italia', 'cinema roma', 'aurora', 'cristallo'].map((x) => resolveCinema(x, ALL_THEATERS)).map((id) => ALL_THEATERS.find((c) => c.id === id)).filter((c) => c?.id.startsWith('it-') && !c.main)).toEqual([])
  })
})

describe('festivals in the stats', () => {
  it('counts the films and editions, not a cinema more', () => {
    const st = yearStats('all', [s({ festival: 'venezia' }), s({ festival: 'venezia', date: '2025-09-01' }), s({ theaterId: 'eden' }), s({})], ALL_THEATERS)
    expect([st.films, st.cinemas]).toEqual([3, 1])
    expect(st.festivals).toEqual([{ id: 'venezia', n: 2, years: ['2025', '2026'] }])
  })
})

describe('the other festivals of Europe', () => {
  const minor = FESTIVAL_PINS.map((p) => festivalById(p.id.slice(5))!).filter((f) => f.minor)
  it('have a name of their own and a place in Europe', () => {
    expect(minor.length).toBeGreaterThan(1100)
    expect(new Set(FESTIVAL_PINS.map((p) => p.id)).size).toBe(FESTIVAL_PINS.length)
    expect(minor.filter((f) => !f.city || f.lat < 27 || f.lat > 79 || f.lon < -32 || f.lon > 60)).toEqual([])
    expect(minor.filter((f) => FESTIVALS.some((x) => x.id === f.id || x.fullName === f.fullName))).toEqual([])
  })
  it('are found by name in any language or by town, after those checked by hand', () => {
    expect(searchFestivals('vienna international')[0].id).toBe('Viennale')
    expect(searchFestivals('cannes')[0].id).toBe('cannes')
    expect(searchFestivals('trieste').length).toBeGreaterThan(2)
  })
  it('are recognised from their whole name as a tag, never from a common word', () => {
    expect(festivalFromTag('giffoni film festival')?.city).toBe('Giffoni Valle Piana')
    expect(['cinema', 'film festival', 'festival', 'cinema city', 'short film festival', 'roma', 'venezia83'].map((x) => festivalFromTag(x)?.id)).toEqual([undefined, undefined, undefined, undefined, undefined, 'roma', 'venezia'])
  })
})
