import { useEffect, useState } from 'react'
import type { Lang } from '../i18n'
import { todayISO } from './format'
import { safeSet } from './storage'
import { tmdbEnabled, tmdbGet } from './tmdb'

/**
 * The films in Italian cinemas, from TMDb. Platea does not read the cinemas' own sites (Sam 2026-12-26), so it
 * doesn't say which cinema has a film, nor when.
 */
export interface NowFilm { id: number; title: string; original?: string; year?: number; poster?: string }

interface Page { total_pages?: number; results?: { id: number; title: string; original_title?: string; release_date?: string; poster_path?: string | null }[] }

/** TMDb gives twenty films a page, the most popular first */
const PAGES = 6

/** TMDb's pages as one list, each film once: one can slip to the next page between two requests. */
export function toFilms(pages: Page[]): NowFilm[] {
  const films = new Map<number, NowFilm>()
  for (const r of pages.flatMap((p) => p.results ?? [])) {
    if (films.has(r.id) || !r.title) continue
    films.set(r.id, {
      id: r.id,
      title: r.title,
      original: r.original_title && r.original_title !== r.title ? r.original_title : undefined,
      year: Number(r.release_date?.slice(0, 4)) || undefined,
      poster: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : undefined,
    })
  }
  return [...films.values()]
}

async function load(lang: Lang): Promise<NowFilm[]> {
  const page = (n: number) => tmdbGet<Page>('movie/now_playing', { region: 'IT', language: lang === 'en' ? 'en-US' : 'it-IT', page: String(n) })
  const first = await page(1)
  const more = Math.min(first.total_pages ?? 1, PAGES) - 1
  return toFilms([first, ...await Promise.all(Array.from({ length: more }, (_, i) => page(i + 2)))])
}

const KEY = 'platea:inCinemas'
interface Saved { day: string; lang: Lang; films: NowFilm[] }
const saved = (lang: Lang): Saved | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    return s && s.lang === lang && Array.isArray(s.films) ? s : null
  } catch { return null }
}

/** Asked once a day; until the answer comes, or offline, the list of last time. */
export function useInCinemas(lang: Lang): NowFilm[] {
  const [list, setList] = useState<Saved | null>(() => saved(lang))
  useEffect(() => {
    const last = saved(lang)
    setList(last)
    if (!tmdbEnabled() || last?.day === todayISO()) return
    let live = true
    load(lang).then((films) => {
      if (!films.length) return
      const now = { day: todayISO(), lang, films }
      safeSet(KEY, JSON.stringify(now))
      if (live) setList(now)
    }).catch(() => { /* offline: next time */ })
    return () => { live = false }
  }, [lang])
  return list?.films ?? NONE
}
const NONE: NowFilm[] = []

/** Lower case without accents and punctuation, for searching. */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** Films whose title, Italian or original, has every word typed, the ones starting with it first. */
export function searchNow(films: NowFilm[], query: string): NowFilm[] {
  const words = plain(query).split(' ').filter(Boolean)
  if (!words.length) return []
  const start = (f: NowFilm) => Number(plain(f.title).startsWith(words.join(' ')))
  return films.filter((f) => {
    const all = ` ${plain([f.title, f.original].filter(Boolean).join(' '))}`
    return words.every((w) => all.includes(` ${w}`))
  }).sort((a, b) => start(b) - start(a))
}
