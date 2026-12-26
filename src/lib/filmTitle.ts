import { useEffect, useState } from 'react'
import { useI18n, type Lang } from '../i18n'
import { safeSet } from './storage'
import { sameTitle } from './titleKey'
import { tmdbEnabled, tmdbGet } from './tmdb'

/**
 * A film's title in the app's language: "The Boy and the Heron" is shown as "Il ragazzo e l'airone".
 * Only what is shown changes: the diary keeps the title it was logged or imported with, which
 * matches it with Letterboxd and with friends. Titles come from TMDb and are cached on the device.
 */
const KEY = 'platea:titles:v1'
/** Films without a different title are asked again after this long: a film seen early may get its Italian title later. */
const STALE = 30 * 86400000
/** After a failed request (offline), the wait before asking again. */
const RETRY = 60000

type Film = { title: string; year?: number }
interface TitleHit { id: number; title?: string; original_title?: string; release_date?: string }
/** the title found, or when none was (ms since epoch) */
type Cache = Record<string, string | number>

let mem: Cache | null = null
const cache = () => (mem ??= (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cache } catch { return {} } })())

/** The result that surely is this film: this very title, translated or original, from about the right year. */
export function pickTitled(hits: TitleHit[], title: string, year: number): TitleHit | undefined {
  const off = (h: TitleHit) => Math.abs(Number(h.release_date?.slice(0, 4)) - year)
  return hits
    .filter((h) => off(h) <= 1 && [h.title, h.original_title].some((x) => !!x && sameTitle(x, title)))
    .sort((a, b) => off(a) - off(b))[0]
}

type Get = <T>(path: string, params: Record<string, string>) => Promise<T>
const LOCALE: Record<Lang, string> = { it: 'it-IT', en: 'en-US' }

/** The film's title in `lang` on TMDb; undefined when TMDb has none or it isn't certain which film it is. */
export async function titleIn(lang: Lang, film: { title: string; year: number }, get: Get = tmdbGet): Promise<string | undefined> {
  const search = async (l: Lang) => (await get<{ results?: TitleHit[] }>('search/movie', { query: film.title, include_adult: 'false', language: LOCALE[l] })).results ?? []
  const hits = await search(lang)
  let hit = pickTitled(hits, film.title, film.year)
  if (!hit) {
    // neither its title here nor the original one: a Japanese film under its English title
    const known = pickTitled(await search(lang === 'it' ? 'en' : 'it'), film.title, film.year)
    if (!known) return undefined
    hit = hits.find((h) => h.id === known.id) ?? await get<TitleHit>(`movie/${known.id}`, { language: LOCALE[lang] })
  }
  // without a translation TMDb may answer in the film's own script
  return hit.title && /\p{Script=Latin}|\d/u.test(hit.title) ? hit.title : undefined
}

interface Job { k: string; lang: Lang; title: string; year: number }
let queue: Job[] = []
/** films asked about since the app opened → when they may be asked again */
const asked = new Map<string, number>()
const listeners = new Set<() => void>()
let running = 0
let telling: ReturnType<typeof setTimeout> | undefined

/** Saves and shows what was found, a few titles at a time rather than one redraw each. */
function tell() {
  telling ??= setTimeout(() => {
    telling = undefined
    safeSet(KEY, JSON.stringify(cache()))
    listeners.forEach((f) => f())
  }, 200)
}

async function work() {
  if (running >= 3) return
  running++
  for (let job = queue.shift(); job; job = queue.shift()) {
    try {
      const found = await titleIn(job.lang, job)
      cache()[job.k] = found && found !== job.title ? found : Date.now()
      tell()
    } catch {
      asked.set(job.k, Date.now() + RETRY) // offline: the title stays as written for now
    }
  }
  running--
}

const keyOf = (lang: Lang, f: Film) => `${lang}|${f.title.trim().toLowerCase()}|${f.year}`

/**
 * Names films in the app's language: `const name = useFilmName()`, then `name(film)`. Until the title
 * is found, or when there is none, a film has the title it was logged with. Without a year it always
 * does: a title alone can be of several films.
 */
export function useFilmName(): (film: Film) => string {
  const { lang } = useI18n()
  const [, redraw] = useState(0)
  useEffect(() => {
    const f = () => redraw((n) => n + 1)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [])
  const missing: Job[] = []
  // after every draw: the films named in it that nobody asked about yet, ahead of those of earlier screens
  useEffect(() => {
    const now = Date.now()
    const fresh = missing.filter((j) => (asked.get(j.k) ?? 0) <= now && asked.set(j.k, Infinity))
    if (!fresh.length) return
    queue = [...fresh, ...queue]
    for (let i = 0; i < 3; i++) void work()
  })
  return (film) => {
    if (!film.year || !film.title.trim()) return film.title
    const k = keyOf(lang, film)
    const known = cache()[k]
    if (typeof known === 'string') return known
    if (tmdbEnabled() && (known === undefined || Date.now() - known > STALE)) missing.push({ k, lang, title: film.title.trim(), year: film.year })
    return film.title
  }
}
