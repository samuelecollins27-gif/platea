// Fetches this week's programme for the Brescia cinemas and writes public/showtimes.json:
// Moretto, Oz and Sociale from ilregnodelcinema.com; Nuovo Eden, Arcadia Melzo and Porto Astra from Webtic;
// MultiAstra and Mayo Movie World from their own sites; Sereno, Santa Giulia and Rex from listing sites.
// Run by the deploy workflow before each build and on a
// schedule, so the site always ships a fresh copy. Never fails the build: a
// cinema whose page can't be read is just left out.
import { writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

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
  return m ? text(m[1]).replace(/^[^:]+:\s*/, '') : undefined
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
}

/** "Essi Vivono (O.V.)", "Essi Vivono 4k" → title "Essi Vivono" and the version label. */
export function webticVersion(title, props = []) {
  const fmt = [], lang = []
  let t = title
  if (/\b70\s?mm\b/i.test(t)) fmt.push('70mm')
  // Arcadia: "70mm Energia - Dune - Parte Tre", "Energia Doomsday Infinity Vision"
  if (/^(?:\(\S+\)\s*)?(?:70\s?mm\s+)?energia\b/i.test(t)) fmt.push('Energia')
  // Porto Astra: "Vos Dune - Part Three"
  if (/^vos\s+\S/i.test(t)) { t = t.replace(/^vos\s+/i, ''); lang.push('O.V.'); if (!props.includes('SUB-IT')) lang.push('sub ita') }
  if (/\b4k\b/i.test(t)) fmt.push('4K')
  if (/\binfinity vision\b/i.test(t)) fmt.push('Infinity Vision')
  if (!lang.length && (/\(\s*v\.?\s*o\.?\s*\)|\(\s*o\.?\s*v\.?\s*\)/i.test(t) || props.includes('O.V.'))) lang.push('O.V.')
  if (props.includes('SUB-IT')) lang.push('sub ita')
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

/** Webtic getFullScheduling → films. The same film in other versions (O.V., 4K, 70mm) is one entry,
 *  named after its plainest version. */
export function parseWebtic(json) {
  const events = json?.DS?.Scheduling?.Events ?? []
  const byFilm = new Map()
  for (const e of events) {
    const { title: raw, version } = webticVersion(e.Title, e.Properties ?? [])
    const title = withAccents(raw, e.OriginalTitle)
    const key = (e.OriginalTitle || title).toLowerCase().trim()
    const shows = []
    for (const day of e.Days ?? []) for (const p of day.Performances ?? []) {
      const [d, time] = String(p.StartTime).split('T')
      shows.push({ d, t: (p.Time || time).slice(0, 5), ...(version ? { v: version } : {}) })
    }
    if (!shows.length) continue
    const [h, m] = String(e.Duration ?? '').split(':').map(Number)
    const film = byFilm.get(key)
    // the fewer labels, the plainer the version ("Radio Praga - Le Onde Della Libertà", not "Radio Praga")
    const rank = version ? version.split(' ').length : 0
    if (film) {
      film.shows.push(...shows)
      if (rank < film.rank) { film.title = title; film.rank = rank }
      continue
    }
    byFilm.set(key, {
      title,
      rank,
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

/** A ComingSoon cinema page: one card per film with today's times ("Sala 1 | V.O. … 19.30 / 6,00€"). */
export function parseComingSoon(html, now = new Date()) {
  const d = romeDay(now)
  const films = []
  for (const block of html.split('<div class="header-scheda').slice(1)) {
    const title = decode(block.match(/class="tit_olo h1">([^<]+)</)?.[1] ?? '').trim()
    if (!title) continue
    const shows = []
    for (const m of block.matchAll(/<span>\s*<i class="fx"><\/i>([^<]*)<\/span>\s*<span><i class="fx clock"><\/i>\s*(\d{1,2})[.:](\d{2})/g)) {
      const v = m[1].split('|').map((x) => x.trim()).filter((x) => x && !/^(sala|posti)\b/i.test(x)).join(' ')
      shows.push({ d, t: `${m[2].padStart(2, '0')}:${m[3]}`, ...(v ? { v } : {}) })
    }
    if (!shows.length) continue
    const poster = block.match(/<img src="(https:\/\/mr\.comingsoon\.it\/imgdb\/locandine\/[^"]+)"/)?.[1]
    films.push({
      title,
      ...(poster ? { poster } : {}),
      genre: block.match(/<b>Genere:<\/b>\s*<span>([^<]+)</)?.[1],
      runtime: Number(block.match(/<b>Durata:<\/b>\s*<span>(\d+)/)?.[1]) || undefined,
      shows: shows.sort((a, b) => a.t.localeCompare(b.t)),
    })
  }
  return films
}

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

async function fetchListing(sources) {
  for (const s of sources) {
    try {
      const res = await fetch(s.url, { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'it-IT,it;q=0.9' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const html = await res.text()
      const films = s.kind === 'mymovies' ? parseMyMovies(html) : parseComingSoon(html)
      if (films.length) return { url: s.url, films }
    } catch (e) {
      console.warn(`${s.url}: skipped (${e.message})`)
    }
  }
  return { url: sources[0].url, films: [] }
}

async function main() {
  const out = { updated: new Date().toISOString(), source: BASE, cinemas: {} }
  for (const [id, url] of Object.entries(SOURCES)) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Platea (personal cinema diary)' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const films = parseProgramme(await res.text())
      out.cinemas[id] = { url, films }
      console.log(`${id}: ${films.length} films`)
    } catch (e) {
      console.warn(`${id}: skipped (${e.message})`)
    }
  }
  for (const [id, v] of Object.entries(WEBTIC_VENUES)) {
    try {
      const res = await fetch(`${WEBTIC}?wtid=getFullScheduling&trackid=25&localid=${v.local}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const films = parseWebtic(await res.json())
      out.cinemas[id] = { url: v.url, films }
      console.log(`${id}: ${films.length} films`)
    } catch (e) {
      console.warn(`${id}: skipped (${e.message})`)
    }
  }
  try {
    const res = await fetch(MULTIASTRA, { headers: { 'User-Agent': 'Platea (personal cinema diary)' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const films = parseMultiAstra(await res.text())
    out.cinemas.multiastra = { url: MULTIASTRA, films }
    console.log(`multiastra: ${films.length} films`)
  } catch (e) {
    console.warn(`multiastra: skipped (${e.message})`)
  }
  try {
    const films = await fetchMayo()
    out.cinemas.mayomovieworld = { url: MAYO, films }
    console.log(`mayomovieworld: ${films.length} films`)
  } catch (e) {
    console.warn(`mayomovieworld: skipped (${e.message})`)
  }
  for (const [id, sources] of Object.entries(LISTINGS)) {
    const prog = await fetchListing(sources)
    out.cinemas[id] = prog
    console.log(`${id}: ${prog.films.length} films`)
  }
  const dir = fileURLToPath(new URL('../public/', import.meta.url))
  await mkdir(dir, { recursive: true })
  await writeFile(dir + 'showtimes.json', JSON.stringify(out))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
