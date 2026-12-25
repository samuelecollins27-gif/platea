// Fetches the programme of the cinemas shown in the app and writes public/showtimes.json:
// Moretto, Oz and Sociale from ilregnodelcinema.com; Nuovo Eden, Arcadia Melzo and Porto Astra from Webtic;
// MultiAstra and Mayo Movie World from their own sites; Sereno, Santa Giulia and Rex from listing sites;
// the main cinema of every province from Webtic or ComingSoon (scripts/venues.mjs).
// The cinemas' sites are read only by the deploy workflow's two scheduled runs a day. A deploy for new code
// runs this with --keep, which takes the programme already online and asks the cinemas nothing.
// A cinema whose page can't be read keeps the programme published last time, or is left out.
import { writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { COMINGSOON_PAGES, WEBTIC_IDS } from './venues.mjs'

const BASE = 'https://www.ilregnodelcinema.com'
export const SOURCES = {
  moretto: `${BASE}/moretto/index.php`,
  oz: `${BASE}/multisalaoz/index.php`,
  sociale: `${BASE}/sociale/index.php`,
}

const ENTITIES = { amp: '&', quot: '"', apos: "'", nbsp: ' ', agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù', Agrave: 'À', Egrave: 'È', Eacute: 'É', Igrave: 'Ì', Ograve: 'Ò', Ugrave: 'Ù', rsquo: '’', lsquo: '‘' }
const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-zA-Z]+);/g, (m, n) => ENTITIES[n] ?? m)
const text = (s) => decode(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const field = (block, cls) => {
  const m = block.match(new RegExp(`<div class="${cls}">([\\s\\S]*?)</div>`))
  // "Regia: …" loses its label; a title keeps its colon ("JUMANJI: OPEN WORLD")
  return m ? text(cls === 'titolo' ? m[1] : m[1].replace(/<strong>[^<]*:\s*<\/strong>/, '')) : undefined
}

/** "17/12" → "2026-12-17", picking the year that puts the date closest to `now`. */
export function isoDay(dm, now = new Date()) {
  const [d, m] = dm.split('/').map(Number)
  let y = now.getFullYear()
  if (m < now.getMonth() + 1 - 6) y += 1
  else if (m > now.getMonth() + 1 + 6) y -= 1
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Splits "AVENGERS - DOOMSDAY | FILM IN INGLESE" into a clean title and a version label. */
export function splitTitle(raw) {
  let t = raw.replace(/^NEW!\s*/i, '').replace(/\[[^\]]*\]/g, '').replace(/\s+-\s+V\.?M\.?\s*1[48]\b/i, '').trim()
  let version
  const bar = t.indexOf(' | ')
  if (bar > 0) { version = t.slice(bar + 3).trim(); t = t.slice(0, bar).trim() }
  return { title: t.replace(/\s{2,}/g, ' '), version }
}

/** Reads one cinema page into a list of films with their show times. */
export function parseProgramme(html, now = new Date()) {
  const films = new Map()
  const blocks = html.split(/<div class="filmContainer[^"]*"/).slice(1)
  for (const block of blocks) {
    const titleRaw = field(block, 'titolo')
    if (!titleRaw) continue
    const { title, version } = splitTitle(titleRaw)
    const id = block.match(/idFilm="(\d+)"/i)?.[1]
    const shows = []
    for (const li of block.matchAll(/<li class="hours[^"]*">([\s\S]*?)<\/li>/g)) {
      const day = li[1].match(/(\d{1,2}\/\d{1,2})/)?.[1]
      if (!day) continue
      for (const tm of li[1].matchAll(/<span class="orario[^"]*"[^>]*>\s*(\d{1,2}[:.]\d{2})\s*<\/span>/g)) {
        shows.push({ d: isoDay(day, now), t: tm[1].replace('.', ':').padStart(5, '0'), ...(version ? { v: version } : {}) })
      }
    }
    if (!shows.length) continue
    const key = title.toLowerCase()
    const prev = films.get(key)
    if (prev) { prev.shows.push(...shows); continue }
    const runtime = Number(field(block, 'durata')?.match(/\d+/)?.[0]) || undefined
    films.set(key, {
      title,
      ...(id ? { poster: `${BASE}/cvu/modules/img_switcher.php?idfilm=${id}&type=446&ext=jpg` } : {}),
      director: field(block, 'regia'),
      genre: field(block, 'genere'),
      runtime,
      shows,
    })
  }
  for (const f of films.values()) f.shows.sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t))
  return [...films.values()].sort((a, b) => a.title.localeCompare(b.title, 'it'))
}

// Nuovo Eden sells its tickets through Webtic, whose public programme feed lists every show
// for the coming days. (Its own page on bresciamusei.com refuses requests from GitHub.)
export const WEBTIC = 'https://secure.webtic.it/api/wtjsonservices.ashx'
export const EDEN = { local: 5209, url: 'https://www.bresciamusei.com/musei-e-luoghi/cinema-nuovo-eden/agenda-cinema/' }
/** Cinemas whose programme comes from Webtic: app id → Webtic venue id and the page to link. */
export const WEBTIC_VENUES = {
  eden: EDEN,
  // Arcadia Melzo sells through Webtic too (venue 5085); its own site lists the same shows
  arcadia: { local: 5085, url: 'https://www.arcadiacinema.com/melzo' },
  portoastra: { local: 5082, url: 'https://portoastra.it/' },
  ...Object.fromEntries(Object.entries(WEBTIC_IDS).map(([id, venue]) => [id, { local: Number(venue.split('/')[1]), url: `https://www.webtic.it/app/shopping/loadLocal/${venue}` }])),
}

/** "Essi Vivono (O.V.)", "Essi Vivono 4k" → title "Essi Vivono" and the version label. */
export function webticVersion(title, props = []) {
  const fmt = [], lang = []
  let t = title.replace(/\s+-\s+Op$/i, '')
  /** takes a label out of the title and notes it */
  const take = (re, label, into = fmt) => { if (re.test(t)) { t = t.replace(re, ' ').trim(); if (label && !into.includes(label)) into.push(label) } }
  // the chains' prefixes: "(Sala XL) …", "4senses- …", "Atmos - …", "Anteprima - …"
  take(/^\(\s*sala xl\s*\)/i, 'Sala XL')
  take(/^4\s?senses\b\s*-?/i, '4senses')
  take(/^atmos\b\s*-?/i, 'Atmos')
  take(/^(?:anteprima|premiere)\s*-/i, 'Anteprima')
  take(/^cinegenitori\s*-/i, 'Cinegenitori')
  take(/\s-\s*ospite in sala\s*$/i, 'Ospite in sala')
  take(/\bsala isens\w*/i, 'iSense')
  take(/\(\s*(?:riedizione|ed\.?\s*rest\.?)\s*\)/i, 'Riedizione')
  take(/\s\(?v\.?m\.?\s*1[48]\)?\s*$/i)
  take(/\(?\b3d\b\)?/i, '3D')
  take(/\bimax\b/i, 'IMAX')
  // the language, before or after the title: "(JP) …", "… (De)", "V.O. sott. ita - …"
  take(/\(\s*it[a]?\s*\)/i)
  take(/\(\s*de\s*\)/i, 'in tedesco', lang)
  take(/\(\s*lingua originale\s*\)/i, 'O.V.', lang)
  if (props.includes('O.V.')) take(/\(\s*(?:en|jp|kor|hi|fr|es)\s*\)/i, 'O.V.', lang)
  else take(/\(\s*en\s*\)/i, 'in inglese', lang)
  take(/^\(?v\.\s?o\.?\)?\s*sott?\.?\s*ita\.?\s*-?/i, 'O.V. sub ita', lang)
  if (/\b70\s?mm\b/i.test(t)) fmt.push('70mm')
  // Arcadia: "70mm Energia - Dune - Parte Tre", "Energia Doomsday Infinity Vision"
  if (/^(?:\(\S+\)\s*)?(?:70\s?mm\s+)?energia\b/i.test(t)) fmt.push('Energia')
  // Porto Astra: "Vos Dune - Part Three"
  if (/^vos\s+\S/i.test(t)) { t = t.replace(/^vos\s+/i, ''); lang.push('O.V.'); if (!props.includes('SUB-IT')) lang.push('sub ita') }
  if (/\b4k\b/i.test(t)) fmt.push('4K')
  if (/\binfinity vision\b/i.test(t)) fmt.push('Infinity Vision')
  if (!lang.length && (/\(\s*v\.?\s*o\.?\s*\)|\(\s*o\.?\s*v\.?\s*\)/i.test(t) || props.includes('O.V.'))) lang.push('O.V.')
  if (props.includes('SUB-IT') && !lang.some((l) => /sub ita|tedesco/.test(l))) lang.push('sub ita')
  t = t.replace(/\(\s*(?:o\.?\s*v|v\.?\s*o)\.?\s*\)/gi, '').replace(/\b4k\b/gi, '').replace(/\b70\s?mm\b/gi, '')
    .replace(/^\s*energia\b\s*-?\s*/i, '').replace(/\binfinity vision\b/gi, '').replace(/^\s*-\s*/, '').replace(/\s{2,}/g, ' ').trim()
  const tags = [...fmt, ...lang]
  return { title: t, version: tags.length ? tags.join(' ') : undefined }
}

/** Webtic writes accents as apostrophes ("Succedera' Questa Notte"): when the original title is the
 *  same words, it has the right spelling. */
export function withAccents(title, original = '') {
  const bare = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '')
  return /[aeiou]'(?=\s|$)/i.test(title) && bare(title) === bare(original) ? original : title
}

/** Theatres on Webtic also sell plays and concerts: only what is shown on a screen counts (opera live from the Met too). */
const onScreen = (e) => !e.Type || /cinema/i.test(e.Type) || (/lirico/i.test(e.Type) && /\blive\b/i.test(e.Category ?? ''))

/** Webtic getFullScheduling → films. The same film in other versions (O.V., 4K, 70mm) is one entry,
 *  named after its plainest version. */
export function parseWebtic(json) {
  const events = json?.DS?.Scheduling?.Events ?? []
  const byFilm = new Map()
  for (const e of events) {
    if (!onScreen(e)) continue
    const { title: raw, version } = webticVersion(e.Title, e.Properties ?? [])
    const title = withAccents(raw, e.OriginalTitle)
    const original = (e.OriginalTitle ?? '').replace(/\s+/g, ' ').trim()
    const key = (original || title).toLowerCase()
    const shows = []
    for (const day of e.Days ?? []) for (const p of day.Performances ?? []) {
      const [d, time] = String(p.StartTime).split('T')
      shows.push({ d, t: (p.Time || time).slice(0, 5), ...(version ? { v: version } : {}) })
    }
    if (!shows.length) continue
    const [h, m] = String(e.Duration ?? '').split(':').map(Number)
    const film = byFilm.get(key)
    // the fewer labels, the plainer the version ("Radio Praga - Le Onde Della Libertà", not "Radio Praga")
    // (a title cut at Webtic's 40 characters comes last)
    const rank = (version ? version.split(' ').length : 0) + (e.Title.length >= 40 ? 10 : 0)
    if (film) {
      film.shows.push(...shows)
      if (rank < film.rank) { film.title = title; film.rank = rank }
      continue
    }
    byFilm.set(key, {
      title,
      rank,
      ...(original && original.toLowerCase() !== title.toLowerCase() ? { original } : {}),
      ...(e.Picture ? { poster: `https://secure.webtic.it/api/${e.Picture}` } : {}),
      director: e.Director || undefined,
      genre: e.Category ? e.Category.toLowerCase().replace(/(^|, )\p{L}/gu, (c) => c.toUpperCase()) : undefined,
      runtime: h * 60 + m || undefined,
      shows,
    })
  }
  return [...byFilm.values()].map(({ rank, ...f }) => {
    f.shows.sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t))
    return f
  }).sort((a, b) => a.title.localeCompare(b.title, 'it'))
}

// Cinema Sereno, Cinema Santa Giulia and Rex (parish cinemas, mostly weekends) publish nowhere but the
// listing sites, which show only today's shows. Sereno is on MYmovies, Santa Giulia on ComingSoon.
export const LISTINGS = {
  sereno: [{ kind: 'mymovies', url: 'https://www.mymovies.it/cinema/brescia/20630/' }, { kind: 'comingsoon', url: 'https://www.comingsoon.it/cinema/brescia/cinema-sereno/5426/' }],
  santagiulia: [{ kind: 'comingsoon', url: 'https://www.comingsoon.it/cinema/brescia/cinema-santa-giulia/5862/' }],
  // Rex's ticket shop (cinebot.it) forbids automated reading, so only what the listing sites show
  rex: [{ kind: 'comingsoon', url: 'https://www.comingsoon.it/cinema/padova/rex/1462/' }, { kind: 'mymovies', url: 'https://www.mymovies.it/cinema/padova/6270/' }],
}

/** MultiAstra (Padova) publishes the week on its own home page. */
export const MULTIASTRA = 'https://multiastra.it/'

/** MultiAstra's home page: a tab per day ("25/12"), each with its films and times; "V.O.S" marks subtitled shows. */
export function parseMultiAstra(html, now = new Date()) {
  const days = new Map()
  for (const m of html.matchAll(/<a id="x-legacy-tab-(\d+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const dm = m[2].match(/\d{1,2}\/\d{1,2}/)?.[0]
    if (dm) days.set(m[1], isoDay(dm, now))
  }
  const films = new Map()
  for (const panel of html.split('<div id="x-legacy-panel-').slice(1)) {
    const d = days.get(panel.match(/^\d+/)?.[0])
    if (!d) continue
    for (const block of panel.split(/<ul class='[^']*orariUl'>/).slice(1)) {
      // the film's link, without its "Anteprima" badge
      const link = block.match(/remotefilm[^>]*>([\s\S]*?)<\/a>/)?.[1]
      if (!link) continue
      // upper case like the other cinemas' titles: the app gives them their capitals back
      const title = text(link.replace(/<span[\s\S]*$/, '')).toUpperCase().replace(/(^|\s)E['’](?=\s)/g, '$1È')
      const shows = [...block.matchAll(/<span class='x-column[^']*'>([\s\S]*?)<\/a>/g)].flatMap(([, s]) => {
        const time = text(s).match(/(\d{1,2})[.:](\d{2})/)
        return time ? [{ d, t: `${time[1].padStart(2, '0')}:${time[2]}`, ...(/V\.\s?O/i.test(text(s)) ? { v: 'O.V. sub ita' } : {}) }] : []
      })
      if (!title || !shows.length) continue
      const film = films.get(title) ?? { title, shows: [] }
      film.shows.push(...shows)
      films.set(title, film)
    }
  }
  for (const f of films.values()) f.shows.sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t))
  return [...films.values()].sort((a, b) => a.title.localeCompare(b.title, 'it'))
}

/** Mayo Movie World (Castlebar): every film page carries its shows as schema.org data, made for machines. */
export const MAYO = 'https://www.mayomovieworld.ie/'

/** The film pages named in the sitemap or on the home page, each once (a concert can be under both movies/ and events/). */
export function mayoFilmPages(text) {
  const bySlug = new Map()
  for (const [, kind, slug] of text.matchAll(/\/(movies|events)\/([a-z0-9-]+)(?=[?"<])/g)) {
    if (!bySlug.has(slug)) bySlug.set(slug, `${MAYO}${kind}/${slug}`)
  }
  return [...bySlug.values()]
}

/** One film page → the film with its shows in Irish time, or null when nothing is scheduled. */
export function parseMayo(html) {
  const nodes = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .flatMap(([, json]) => { try { return JSON.parse(json)['@graph'] ?? [] } catch { return [] } })
  const shows = nodes.filter((n) => n['@type'] === 'ScreeningEvent' && !/cancel/i.test(n.eventStatus ?? '')).flatMap((n) => {
    const at = new Date(n.startDate)
    if (Number.isNaN(at.getTime())) return []
    const [d, t] = at.toLocaleString('sv-SE', { timeZone: 'Europe/Dublin' }).split(' ')
    return [{ d, t: t.slice(0, 5) }]
  })
  const film = nodes.find((n) => n['@type'] === 'Movie')
  const title = decode(film?.name ?? nodes.find((n) => n['@type'] === 'ScreeningEvent')?.name.replace(/ – Screen \d+$/, '') ?? '').trim()
  if (!title || !shows.length) return null
  const [, h = 0, m = 0] = film?.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?/) ?? []
  return {
    title,
    poster: film?.image?.[0],
    director: film?.director?.map((x) => x.name).join(', ') || undefined,
    genre: film?.genre?.join(', ') || undefined,
    runtime: Number(h) * 60 + Number(m) || undefined,
    shows: shows.sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t)),
  }
}

async function fetchMayo() {
  const page = async (url) => {
    const res = await fetch(url, { headers: { 'User-Agent': 'Platea (personal cinema diary)' }, signal: AbortSignal.timeout(20000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.text()
  }
  const films = []
  // one page at a time, to go easy on the site; a page that fails loses only its film
  for (const url of mayoFilmPages(await page(MAYO) + await page(`${MAYO}sitemap.xml`))) {
    try {
      const film = parseMayo(await page(url))
      if (film) films.push(film)
    } catch (e) {
      console.warn(`${url}: skipped (${e.message})`)
    }
  }
  return films.sort((a, b) => a.title.localeCompare(b.title, 'it'))
}

/** Today's date in Brescia, as YYYY-MM-DD. */
export const romeDay = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' })

/** A MYmovies cinema page: each film card, then its "oggi al cinema" times. */
export function parseMyMovies(html, now = new Date()) {
  const d = romeDay(now)
  const films = []
  const parts = html.split('<div class="schedine-titolo">')
  for (let i = 1; i < parts.length; i++) {
    const block = parts[i]
    const title = decode(block.match(/title="([^"]+)"/)?.[1] ?? '').trim()
    if (!title) continue
    const times = block.split('orari-dettaglio').slice(1).join(' ')
    const shows = [...times.matchAll(/<span class="mm-medium mm-weight-700">\s*(\d{1,2})[:.](\d{2})\s*<\/span>/g)].map((m) => ({ d, t: `${m[1].padStart(2, '0')}:${m[2]}` }))
    if (!shows.length) continue
    const poster = parts[i - 1].match(/alt="Locandina [^"]*"[^>]*src="(https:\/\/pad\.mymovies\.it\/[^"]+)"/)?.[1]
    const director = block.match(/Un film di ([\s\S]*?)\.\s*(?:<span|<\/div>)/)?.[1]
    const genre = block.match(/schedine-lancio">[\s\S]*?<a title="Film [^"]*"[^>]*>([^<]+)<\/a>/)?.[1]
    films.push({
      title,
      ...(poster ? { poster } : {}),
      director: director ? text(director) : undefined,
      genre,
      runtime: Number(block.match(/Durata (\d+) Minuti/)?.[1]) || undefined,
      shows,
    })
  }
  return films
}

/** What a ComingSoon label says about the version ("Sala 8 | Posti 92 | V.O."), without the hall, always first, and its seats. */
const comingSoonVersion = (label) => label.split('|').slice(1).map((x) => x.trim().replace(/^\((.*)\)$/, '$1')).filter((x) => x && !/^posti\b/i.test(x)).join(' ')

/** A ComingSoon cinema page: one card per film with today's times ("Sala 1 | V.O. … 16.30 / 6,00€ - 19.30 / 6,00€"),
 *  and the page with its other days, where the cinema sells online (`tickets`). */
export function parseComingSoon(html, now = new Date()) {
  const d = romeDay(now)
  const films = []
  for (const block of html.split('<div class="header-scheda').slice(1)) {
    const title = decode(block.match(/class="tit_olo h1">([^<]+)</)?.[1] ?? '').trim()
    if (!title) continue
    const shows = []
    for (const m of block.matchAll(/<span>\s*<i class="fx"><\/i>([^<]*)<\/span>\s*<span><i class="fx clock"><\/i>([^<]*)/g)) {
      const v = comingSoonVersion(m[1])
      for (const [, h, min] of m[2].matchAll(/(\d{1,2})[.:](\d{2})\s*(?:\/|-|$)/g)) shows.push({ d, t: `${h.padStart(2, '0')}:${min}`, ...(v ? { v } : {}) })
    }
    const tickets = block.match(/href="(\/cinema\/[^"]+\/ticket\/\?idf=\d+)"/)?.[1]
    if (!shows.length && !tickets) continue
    const poster = block.match(/<img src="(https:\/\/mr\.comingsoon\.it\/imgdb\/locandine\/[^"]+)"/)?.[1]
    const original = decode(block.match(/class=['"]sottotitolo h3['"]>\s*\(([^<]*)\)\s*</)?.[1] ?? '').trim()
    films.push({
      title,
      ...(original && original.toLowerCase() !== title.toLowerCase() ? { original } : {}),
      ...(poster ? { poster } : {}),
      genre: block.match(/<b>Genere:<\/b>\s*<span>([^<]+)</)?.[1],
      runtime: Number(block.match(/<b>Durata:<\/b>\s*<span>(\d+)/)?.[1]) || undefined,
      shows: shows.sort((a, b) => a.t.localeCompare(b.t)),
      ...(tickets ? { tickets } : {}),
    })
  }
  return films
}

const MONTHS = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC']

/** A film's ticket page on ComingSoon: a heading per version, under it the days, each with its times. */
export function parseComingSoonTickets(html, now = new Date()) {
  const shows = []
  for (const part of html.slice(html.indexOf('id="salaFilmList"')).split('<p class="h1">').slice(1)) {
    const { version } = webticVersion(decode(part.slice(0, part.indexOf('<'))).trim())
    for (const day of part.split('class="calendar-icon').slice(1)) {
      const month = MONTHS.indexOf(day.match(/class="month">\s*(\w{3})/)?.[1]?.toUpperCase()) + 1
      const dd = day.match(/class="day">\s*(\d{1,2})/)?.[1]
      if (!month || !dd) continue
      const d = isoDay(`${dd}/${month}`, now)
      for (const [, h, min] of day.matchAll(/<button class="btn-fab[^>]*>\s*(\d{1,2})[:.](\d{2})\s*</g)) shows.push({ d, t: `${h.padStart(2, '0')}:${min}`, ...(version ? { v: version } : {}) })
    }
  }
  return shows
}

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

async function page(url, headers = { 'User-Agent': BROWSER_UA, 'Accept-Language': 'it-IT,it;q=0.9' }) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

/** A cinema's page on ComingSoon and, one at a time, its films' ticket pages for the days after today. */
async function fetchComingSoon(url) {
  const today = romeDay()
  const films = []
  let ahead = false
  for (const { tickets, ...film } of parseComingSoon(await page(url))) {
    if (tickets) {
      try {
        film.shows.push(...parseComingSoonTickets(await page(new URL(tickets, url).href)).filter((s) => s.d > today))
        ahead = true
      } catch (e) {
        console.warn(`${tickets}: skipped (${e.message})`)
      }
    }
    if (film.shows.length) films.push(film)
  }
  return { films, ...(ahead ? {} : { todayOnly: true }) }
}

async function fetchListing(sources) {
  let failed
  for (const s of sources) {
    try {
      const prog = s.kind === 'mymovies' ? { films: parseMyMovies(await page(s.url)), todayOnly: true } : await fetchComingSoon(s.url)
      if (prog.films.length) return { url: s.url, ...prog }
    } catch (e) {
      failed = e
      console.warn(`${s.url}: skipped (${e.message})`)
    }
  }
  if (failed) throw failed
  return { url: sources[0].url, films: [] }
}

/** A venue's programme on Webtic. Now and then it answers with none for a cinema that has one: asked again, then taken as a failure. */
async function fetchWebtic(local) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((go) => setTimeout(go, 3000))
    const films = parseWebtic(JSON.parse(await page(`${WEBTIC}?wtid=getFullScheduling&trackid=25&localid=${local}`, { 'User-Agent': 'Platea (personal cinema diary)' })))
    if (films.length) return { films }
  }
  throw new Error('no shows')
}

/** Each show once (two halls can start the same film together), in order; past days dropped. */
export function tidy(films, today = romeDay()) {
  return films.map((f) => {
    const once = new Map(f.shows.filter((s) => s.d >= today).map((s) => [`${s.d} ${s.t} ${s.v ?? ''}`, s]))
    return { ...f, shows: [...once.values()].sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t)) }
  }).filter((f) => f.shows.length)
}

const LIVE = 'https://samuelecollins27-gif.github.io/platea/showtimes.json'

async function write(out) {
  const dir = fileURLToPath(new URL('../public/', import.meta.url))
  await mkdir(dir, { recursive: true })
  await writeFile(dir + 'showtimes.json', JSON.stringify(out))
}

/** The programme online now, without the days gone by. Throws when there is none to keep: the site then stays as it is. */
export function kept(live, today = romeDay()) {
  const cinemas = Object.entries(live?.cinemas ?? {}).map(([id, c]) => [id, { ...c, films: tidy(c.films, today) }])
  if (!cinemas.length) throw new Error('no programme online to keep')
  return { ...live, cinemas: Object.fromEntries(cinemas) }
}

async function keep() {
  for (let attempt = 1; ; attempt++) {
    try {
      const out = kept(JSON.parse(await page(`${LIVE}?t=${Date.now()}`)))
      await write(out)
      console.log(`${Object.keys(out.cinemas).length} cinemas kept, read ${out.updated}`)
      return
    } catch (e) {
      if (attempt === 4) throw e
      console.warn(`${LIVE}: ${e.message}, trying again`)
      await new Promise((go) => setTimeout(go, attempt * 5000))
    }
  }
}

async function main() {
  const out = { updated: new Date().toISOString(), source: BASE, cinemas: {} }
  const last = await fetch(LIVE, { signal: AbortSignal.timeout(20000) }).then((r) => r.json()).then((j) => j.cinemas ?? {}).catch(() => ({}))
  /** one cinema: what it publishes now, or what it published last time when it can't be read */
  async function add(id, url, read) {
    const old = last[id]
    try {
      const prog = await read()
      out.cinemas[id] = { url, at: out.updated, ...prog, films: tidy(prog.films) }
      console.log(`${id}: ${prog.films.length} films`)
    } catch (e) {
      const films = old ? tidy(old.films) : []
      if (films.length) out.cinemas[id] = { ...old, films }
      console.warn(`${id}: ${films.length ? 'kept from last time' : 'skipped'} (${e.message})`)
    }
  }
  const own = { 'User-Agent': 'Platea (personal cinema diary)' }
  const jobs = [
    ...Object.entries(SOURCES).map(([id, url]) => () => add(id, url, async () => ({ films: parseProgramme(await page(url, own)) }))),
    ...Object.entries(WEBTIC_VENUES).map(([id, v]) => () => add(id, v.url, () => fetchWebtic(v.local))),
    () => add('multiastra', MULTIASTRA, async () => ({ films: parseMultiAstra(await page(MULTIASTRA, own)) })),
    () => add('mayomovieworld', MAYO, async () => ({ films: await fetchMayo() })),
    ...Object.entries(LISTINGS).map(([id, sources]) => () => add(id, sources[0].url, () => fetchListing(sources))),
    ...Object.entries(COMINGSOON_PAGES).map(([id, path]) => () => { const url = `https://www.comingsoon.it/cinema/${path}/`; return add(id, url, () => fetchComingSoon(url)) }),
  ]
  // four cinemas at a time, to go easy on the sites
  await Promise.all(Array.from({ length: 4 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job() }))
  await write(out)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await (process.argv.includes('--keep') ? keep() : main())
