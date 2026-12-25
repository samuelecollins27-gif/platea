import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS script without types
import { parseProgramme, splitTitle, isoDay, parseWebtic, webticVersion, parseMyMovies, parseComingSoon, parseMultiAstra, withAccents, mayoFilmPages, parseMayo, parseComingSoonTickets, tidy, kept } from './fetch-showtimes.mjs'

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


describe('Nuovo Eden (Webtic)', () => {
  const json = JSON.parse(readFileSync(new URL('./fixtures/eden-webtic.json', import.meta.url), 'utf8'))
  it('splits the version out of the title', () => {
    expect(webticVersion('Essi Vivono (O.V.)')).toEqual({ title: 'Essi Vivono', version: 'O.V.' })
    expect(webticVersion('Il Dottor Stranamore 4k')).toEqual({ title: 'Il Dottor Stranamore', version: '4K' })
    expect(webticVersion('Fatherland (O.V.)', ['2D', 'SUB-IT', 'O.V.'])).toEqual({ title: 'Fatherland', version: 'O.V. sub ita' })
    expect(webticVersion('Dio Ride', ['2D'])).toEqual({ title: 'Dio Ride', version: undefined })
  })
  it('reads the saved programme, one entry per film across versions', () => {
    const films = parseWebtic(json)
    const titles = films.map((f: { title: string }) => f.title)
    expect(titles).toContain('Radio Praga - Le Onde Della Libertà')
    expect(titles).not.toContain('Radio Praga')
    expect(titles.filter((t: string) => t === 'Essi Vivono')).toHaveLength(1)
    const dio = films.find((f: { title: string }) => f.title === 'Dio Ride')
    expect(dio).toMatchObject({ director: 'Giovanni Veronesi', runtime: 113, poster: expect.stringMatching(/^https:\/\/secure\.webtic\.it\/api\/HandlerLocandinaEx/) })
    expect(dio.shows[0]).toEqual({ d: '2026-12-18', t: '19:30' })
    const praga = films.find((f: { title: string }) => f.title.startsWith('Radio Praga'))
    expect(praga.shows.some((s: { v?: string }) => s.v === 'O.V.')).toBe(true)
  })
})

describe('listing sites (Sereno, Santa Giulia)', () => {
  const now = new Date('2026-12-18T13:00:00Z')
  it('reads a MYmovies cinema page', () => {
    const html = `<div id="poster-div-1"><a href="x"><img id="poster-1" alt="Locandina Wild Horse Nine" class="p" src="https://pad.mymovies.it/filmclub/2026/04/140/imm.jpg"></img></a></div>
<div class="schedine-titolo"><a href="https://www.mymovies.it/film/2026/wild-horse-nine/" title="Wild Horse Nine">WILD HORSE NINE</a></div>
<div class="mm-line-height-130 schedine-lancio">Esilarante. <a title="Film Commedia" href="c">Commedia</a>, 2026. <strong>Durata 118 Minuti.</strong></div>
<div>Un film di <a href="m">Martin McDonagh</a>.   <span>Con <a>John Malkovich</a></span></div>
<strong>OGGI AL CINEMA</strong><div class="mm-padding-8 orari-dettaglio"><span class="mm-medium mm-weight-700">20:50</span><br /><span class="mm-medium mm-weight-700">16.30</span></div>
<div class="schedine-titolo"><a href="g" title="Senza orari">SENZA ORARI</a></div>`
    expect(parseMyMovies(html, now)).toEqual([{ title: 'Wild Horse Nine', poster: 'https://pad.mymovies.it/filmclub/2026/04/140/imm.jpg', director: 'Martin McDonagh', genre: 'Commedia', runtime: 118, shows: [{ d: '2026-12-18', t: '20:50' }, { d: '2026-12-18', t: '16:30' }] }])
  })
  it('reads a ComingSoon cinema page', () => {
    const html = `<div class="header-scheda streaming min"><img src="https://mr.comingsoon.it/imgdb/locandine/235x336/69130.jpg" alt="Dio Ride"><a href="/cinema/brescia/?idf=22281" class="tit_olo h1">Dio Ride</a>
<div class='p'><b>Genere:</b> <span>Drammatico, Storico</span></div><div class='p'><b>Durata:</b> <span>114 Minuti</span></div>
<span> <i class="fx"></i> Sala 1 | Posti 219 | V.O. </span> <span><i class="fx clock"></i> 21.35 / 6,00€</span>
<span> <i class="fx"></i> Sala 2 </span> <span><i class="fx clock"></i> 18.00 / 6,00€</span></div>`
    expect(parseComingSoon(html, now)).toEqual([{ title: 'Dio Ride', poster: 'https://mr.comingsoon.it/imgdb/locandine/235x336/69130.jpg', genre: 'Drammatico, Storico', runtime: 114, shows: [{ d: '2026-12-18', t: '18:00' }, { d: '2026-12-18', t: '21:35', v: 'V.O.' }] }])
  })
})

describe('the main cinemas of the provinces', () => {
  const now = new Date('2026-12-30T13:00:00Z')
  it('reads every time of a hall on ComingSoon, the original title and the ticket page', () => {
    const html = `<div class="header-scheda"><a class="tit_olo h1">Hexe</a> <div class='sottotitolo h3'>( Hexed )</div>
<span> <i class="fx"></i> Nettuno </span> <span><i class="fx clock"></i> 11.15 / 7,00€ - 15.40 / 7,00€ - 19.30</span>
<span> <i class="fx"></i> Sala 2 | (3D) </span> <span><i class="fx clock"></i> 12.10 / 10,50€</span><a href="/cinema/verona/x/1/ticket/?idf=7">Acquista</a></div>`
    expect(parseComingSoon(html, now)).toEqual([expect.objectContaining({ title: 'Hexe', original: 'Hexed', tickets: '/cinema/verona/x/1/ticket/?idf=7',
      shows: [{ d: '2026-12-30', t: '11:15' }, { d: '2026-12-30', t: '12:10', v: '3D' }, { d: '2026-12-30', t: '15:40' }, { d: '2026-12-30', t: '19:30' }] })])
  })
  it('reads the days of a ticket page, across new year and by version', () => {
    const day = (dd: string, mm: string, t: string) => `<p class="calendar-icon tac"><span class="day">${dd}</span> <span class="month">${mm}</span></p><button class="btn-fab c" title="Sala 1" data-url="https://x/12:34">${t}</button>`
    const html = `<div id="salaFilmList"><p class="h1">DUNE</p>${day('31', 'DIC', '17:20')}${day('2', 'GEN', '9:05')}<p class="h1">V.O. SOTT. ITA - DUNE</p>${day('31', 'DIC', '21:00')}</div>`
    expect(parseComingSoonTickets(html, now)).toEqual([{ d: '2026-12-31', t: '17:20' }, { d: '2027-01-02', t: '09:05' }, { d: '2026-12-31', t: '21:00', v: 'O.V. sub ita' }])
  })
  it('takes the chains\' labels out of Webtic titles', () => {
    expect(webticVersion('(Sala XL) Avengers: Doomsday Infinity Vision', ['XL'])).toEqual({ title: 'Avengers: Doomsday', version: 'Sala XL Infinity Vision' })
    expect(webticVersion('(Lingua Originale) Dune - Parte III', ['EN', 'SUB-IT', 'O.V.'])).toEqual({ title: 'Dune - Parte III', version: 'O.V. sub ita' })
    expect(webticVersion('Avengers: Doomsday 3d (It)')).toEqual({ title: 'Avengers: Doomsday', version: '3D' })
    expect(webticVersion('Wie Verhext (DE)', ['O.V.', 'SUB-IT'])).toEqual({ title: 'Wie Verhext', version: 'in tedesco' })
    expect(webticVersion('Premiere - Rocky Sono Io')).toEqual({ title: 'Rocky Sono Io', version: 'Anteprima' })
    expect(webticVersion('Angry Birds 3 - Terremoto In Famiglia').version).toBeUndefined()
  })
  it('leaves out plays and concerts, keeps the opera shown on screen', () => {
    const event = (Title: string, Type: string, Category = '') => ({ Title, Type, Category, Days: [{ Performances: [{ StartTime: '2026-12-31T20:00:00' }] }] })
    const films = parseWebtic({ DS: { Scheduling: { Events: [event('Salute!', 'CINEMA'), event('Din Don Down', 'TEATRO PROSA'), event('Marco Masini', 'CONCERTI MUSICA LEGGERA'), event('Tosca', 'PROIEZIONI IN LOCALI CINEMA DIVERSE DA SPETTACOLO'), event('Otello', 'TEATRO LIRICO', 'OPERA, LIVE')] } } })
    expect(films.map((f: { title: string }) => f.title)).toEqual(['Otello', 'Salute!', 'Tosca'])
  })
  it('keeps the whole title when it has a colon', () => {
    const html = '<div class="filmContainer x"><div class="titolo">JUMANJI: OPEN WORLD</div><div class="regia"><strong>Regia:</strong> Jake Kasdan</div><li class="hours">Ven 25/12 <span class="orario">18:00</span></li>'
    expect(parseProgramme(html, now)[0]).toMatchObject({ title: 'JUMANJI: OPEN WORLD', director: 'Jake Kasdan' })
  })
  it('drops past days and shows listed twice', () => {
    expect(tidy([{ title: 'A', shows: [{ d: '2026-12-31', t: '18:00' }, { d: '2026-12-29', t: '18:00' }, { d: '2026-12-31', t: '18:00' }] }, { title: 'B', shows: [{ d: '2026-12-29', t: '18:00' }] }], '2026-12-30'))
      .toEqual([{ title: 'A', shows: [{ d: '2026-12-31', t: '18:00' }] }])
  })
})

describe('Arcadia Melzo (Webtic)', () => {
  const json = JSON.parse(readFileSync(new URL('./fixtures/arcadia-webtic.json', import.meta.url), 'utf8'))
  it('reads 70mm, Energia and Infinity Vision as versions of one film', () => {
    expect(webticVersion('70mm Energia - Dune - Parte Tre')).toEqual({ title: 'Dune - Parte Tre', version: '70mm Energia' })
    expect(webticVersion('(O.V.) 70mm Energia - Dune: Part Three', ['O.V.', 'SUB-IT'])).toEqual({ title: 'Dune: Part Three', version: '70mm Energia O.V. sub ita' })
    expect(webticVersion('Energia Doomsday Infinity Vision')).toEqual({ title: 'Doomsday', version: 'Energia Infinity Vision' })
    const films = parseWebtic(json)
    const titles = films.map((f) => f.title)
    expect(titles).toContain('Dune - Parte Tre')
    expect(titles).toContain('Avengers: Doomsday')
    expect(titles.some((t) => /energia|70mm|infinity/i.test(t))).toBe(false)
    const dune = films.find((f) => f.title === 'Dune - Parte Tre')!
    expect(new Set(dune.shows.map((s) => s.v ?? ''))).toEqual(new Set(['', '70mm Energia', 'O.V. sub ita', '70mm Energia O.V. sub ita']))
  })
})

describe('Padova', () => {
  it('reads Porto Astra\'s "Vos" titles and gives accents back', () => {
    expect(webticVersion('Vos Dune - Part Three', ['O.V.', '6+'])).toEqual({ title: 'Dune - Part Three', version: 'O.V. sub ita' })
    expect(withAccents("Succedera' Questa Notte", 'Succederà questa notte')).toBe('Succederà questa notte')
    expect(withAccents("Un Po' Di Te", 'A Bit of You')).toBe("Un Po' Di Te")
  })
  it('reads MultiAstra\'s week, day by day', () => {
    const film = (name: string, times: string) => `<ul class='x-block-grid two-up orariUl'><li class='block_grid_item'><b> <a style='color:white;' href='https://multiastra.it/?post_type=remotefilm&#38;p=1'>${name}</a></b></li><li class='block_grid_item'><b class=''>${times}</b></li></ul>`
    const time = (t: string) => `<span class='x-column x-sm '><a href='https://x/film/a/1#sala' target='_blank'><span class=''style='color:white;'>${t}</span></a></span>`
    const html = `<li><a id="x-legacy-tab-1" role="tab">31/12<br><b>Giovedì</b></a></li><li><a id="x-legacy-tab-2" role="tab">01/01<br><b>Venerdì</b></a></li>
<div id="x-legacy-panel-1" class="x-tab-pane">${film('i swear – e’ più forte di me', time('18.40') + time("9.15<span style='padding-left:3px;' class='nb nb1'>V.O.S</span>"))}${film("the debut<span class='nb'>Anteprima</span>", time('20.30'))}</div>
<div id="x-legacy-panel-2" class="x-tab-pane">${film('i swear – e’ più forte di me', time('15.00'))}</div>`
    expect(parseMultiAstra(html, new Date('2026-12-30'))).toEqual([
      { title: 'I SWEAR – È PIÙ FORTE DI ME', shows: [{ d: '2026-12-31', t: '09:15', v: 'O.V. sub ita' }, { d: '2026-12-31', t: '18:40' }, { d: '2027-01-01', t: '15:00' }] },
      { title: 'THE DEBUT', shows: [{ d: '2026-12-31', t: '20:30' }] },
    ])
  })
})

describe('Mayo Movie World (Castlebar)', () => {
  const page = (...graph: object[]) => `<script type="application/ld+json">${JSON.stringify({ '@graph': graph })}</script>`
  const show = (startDate: string, eventStatus = 'https://schema.org/EventScheduled') => ({ '@type': 'ScreeningEvent', name: 'Hexed – Screen 2', startDate, eventStatus })
  const movie = { '@type': 'Movie', name: 'Hexed', image: ['https://x/p.webp'], duration: 'PT1H45M', genre: ['Animation', 'Family'], director: [{ name: 'A B' }] }
  it('finds each film page once', () => {
    expect(mayoFilmPages('href="/movies/hexed-2026?location=all" <loc>https://www.mayomovieworld.ie/movies/hexed-2026</loc><loc>https://www.mayomovieworld.ie/events/rieu-2026</loc><loc>https://www.mayomovieworld.ie/movies/rieu-2026</loc> href="/faq"'))
      .toEqual(['https://www.mayomovieworld.ie/movies/hexed-2026', 'https://www.mayomovieworld.ie/events/rieu-2026'])
  })
  it('reads the shows in Irish time, winter and summer, without cancelled ones', () => {
    expect(parseMayo(page(movie, show('2027-07-01T19:00:00Z'), show('2026-12-27T13:00:00Z'), show('2026-12-28T13:00:00Z', 'https://schema.org/EventCancelled')))).toEqual({
      title: 'Hexed', poster: 'https://x/p.webp', director: 'A B', genre: 'Animation, Family', runtime: 105,
      shows: [{ d: '2026-12-27', t: '13:00' }, { d: '2027-07-01', t: '20:00' }],
    })
    expect(parseMayo(page(movie))).toBeNull()
  })
})

describe('kept', () => {
  const live = { updated: 'x', cinemas: { oz: { url: 'u', at: 'x', films: [{ title: 'Hexe', shows: [{ d: '2026-12-24', t: '21:00' }, { d: '2026-12-26', t: '18:00' }] }] } } }
  it('takes over the programme online, without the days gone by', () => {
    expect(kept(live, '2026-12-25')).toEqual({ updated: 'x', cinemas: { oz: { url: 'u', at: 'x', films: [{ title: 'Hexe', shows: [{ d: '2026-12-26', t: '18:00' }] }] } } })
  })
  it('refuses an empty one, so the site is never published without a programme', () => {
    expect(() => kept({ cinemas: {} })).toThrow()
    expect(() => kept(null)).toThrow()
  })
})
