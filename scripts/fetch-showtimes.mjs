// Fetches this week's programme for the Brescia cinemas that publish it on
// ilregnodelcinema.com (Moretto, Multisala Oz, Sociale) and writes
// public/showtimes.json. Run by the deploy workflow before each build and on a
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

// Nuovo Eden publishes its programme on the Fondazione Brescia Musei site: a list of the films
// "in sala", each with its own page listing every show ("17 dicembre 2026 - 18:15 / Sala 1 / o.v.").
export const EDEN = 'https://www.bresciamusei.com/musei-e-luoghi/cinema-nuovo-eden/'
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']

/** The films in the "In sala" section of the Eden page: title, page and poster. */
export function parseEdenList(html) {
  const start = html.search(/<h2[^>]*>\s*In sala\s*<\/h2>/)
  const end = html.search(/<h2[^>]*>\s*Rassegne e eventi\s*<\/h2>/)
  if (start < 0) return []
  const section = html.slice(start, end > start ? end : undefined)
  const films = new Map()
  for (const card of section.split(/<article\b/).slice(1)) {
    const url = card.match(/href="(https:\/\/www\.bresciamusei\.com\/evento\/[^"]+)"/)?.[1]
    const title = card.match(/<h2 class="card__title">([\s\S]*?)<\/h2>/)?.[1]
    if (!url || !title || films.has(url)) continue
    const poster = card.match(/(?:data-)?src(?:set)?="(https:\/\/www\.bresciamusei\.com\/wp-content\/uploads\/[^"\s]+?\.(?:jpe?g|png))[\s"]/i)?.[1]
    films.set(url, { url, title: text(title), ...(poster ? { poster } : {}) })
  }
  return [...films.values()]
}

/** One Eden film page: its shows, director and running time. */
export function parseEdenEvent(html) {
  const shows = []
  for (const m of html.matchAll(/<span>\s*(\d{1,2}) ([a-zà]+) (\d{4}) - (\d{1,2})[:.](\d{2})\s*<\/span>([\s\S]{0,400}?)<\/p>/gi)) {
    const month = MONTHS.indexOf(m[2].toLowerCase())
    if (month < 0) continue
    const extra = [...m[6].matchAll(/<span>([^<]*)<\/span>/g)].map((x) => text(x[1]).replace(/^\/\s*/, '')).filter(Boolean)
    const version = extra.filter((x) => !/^sala\b/i.test(x)).join(' ')
    shows.push({
      d: `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`,
      t: `${m[4].padStart(2, '0')}:${m[5]}`,
      ...(version ? { v: version } : {}),
    })
  }
  const info = (label) => {
    const m = html.match(new RegExp(`>\\s*${label}\\s*</div>\\s*<div[^>]*>([\\s\\S]*?)</div>`))
    return m ? text(m[1]) : undefined
  }
  const runtime = Number(info('Durata')?.match(/\d+/)?.[0]) || undefined
  return { director: info('Un film di'), runtime, shows }
}

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Platea (personal cinema diary)' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

/** Eden programme from today to two weeks ahead, in the same shape as the other cinemas. */
async function fetchEden(now = new Date()) {
  const from = now.toISOString().slice(0, 10)
  const to = new Date(now.getTime() + 14 * 864e5).toISOString().slice(0, 10)
  const films = []
  for (const f of parseEdenList(await get(EDEN))) {
    try {
      const ev = parseEdenEvent(await get(f.url))
      const shows = ev.shows.filter((s) => s.d >= from && s.d <= to)
      if (!shows.length) continue
      const same = films.find((x) => x.title.toLowerCase() === f.title.toLowerCase())
      if (same) { same.shows.push(...shows); same.shows.sort((x, y) => (x.d + x.t).localeCompare(y.d + y.t)); continue }
      films.push({ title: f.title, poster: f.poster, director: ev.director, runtime: ev.runtime, shows })
    } catch (e) {
      console.warn(`eden ${f.title}: skipped (${e.message})`)
    }
  }
  return films.sort((a, b) => a.title.localeCompare(b.title, 'it'))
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
  try {
    const films = await fetchEden()
    out.cinemas.eden = { url: EDEN, films }
    console.log(`eden: ${films.length} films`)
  } catch (e) {
    console.warn(`eden: skipped (${e.message})`)
  }
  const dir = fileURLToPath(new URL('../public/', import.meta.url))
  await mkdir(dir, { recursive: true })
  await writeFile(dir + 'showtimes.json', JSON.stringify(out))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
