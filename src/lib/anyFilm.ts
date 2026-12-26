import { useEffect, useState } from 'react'
import type { Lang } from '../i18n'
import type { Screening } from '../types'
import { todayISO } from './format'
import { sameFilm, sameTitle } from './titleKey'
import { searchFilms, tmdbEnabled, tmdbGet, type FilmHit } from './tmdb'

/* ---------- searching any film ---------- */

/** results since the app opened: coming back from a film finds the list as it was */
const found = new Map<string, FilmHit[]>()

export interface AnyFilms { films: FilmHit[]; state: 'idle' | 'searching' | 'done' | 'failed'; retry: () => void }

/** Any film on TMDb, from two letters, a moment after the last key. The last list stays until the next one comes. */
export function useAnyFilm(query: string, lang: Lang): AnyFilms {
  const q = query.trim()
  const k = `${lang}|${q.toLowerCase()}`
  const on = tmdbEnabled() && q.length >= 2
  const [last, setLast] = useState<{ k: string; films: FilmHit[]; failed?: boolean }>({ k: '', films: [] })
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!on || found.has(k)) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      searchFilms(q, lang, ctrl.signal, 20)
        // entries without poster and date are mostly leftovers
        .then((r) => { const films = r.filter((f) => f.poster || f.year); found.set(k, films); setLast({ k, films }) })
        .catch(() => { if (!ctrl.signal.aborted) setLast({ k, films: [], failed: true }) })
    }, 280)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [on, k, q, lang, tries])
  const retry = () => { setLast({ k: '', films: [] }); setTries((n) => n + 1) }
  if (!on) return { films: [], state: 'idle', retry }
  const here = found.get(k)
  if (here) return { films: here, state: 'done', retry }
  if (last.k === k && last.failed) return { films: [], state: 'failed', retry }
  return { films: last.films, state: 'searching', retry }
}

/* ---------- one film: its titles and its days in Italian cinemas ---------- */

interface Movie {
  title?: string
  original_title?: string
  release_date?: string
  poster_path?: string | null
  release_dates?: { results?: { iso_3166_1: string; release_dates: { type: number; release_date: string }[] }[] }
  translations?: { translations?: { data?: { title?: string } }[] }
}
export interface FilmDetails { titles: string[]; year?: number; /** the days it came, or comes, to Italian cinemas, oldest first */ italy: string[] }

/** TMDb's kinds of release that are in cinemas: limited and wide. Premières at festivals (1) are not. */
const IN_CINEMAS = [2, 3]

export function toDetails(m: Movie): FilmDetails {
  const italy = m.release_dates?.results?.find((r) => r.iso_3166_1 === 'IT')?.release_dates ?? []
  return {
    titles: [...new Set([m.title, m.original_title, ...(m.translations?.translations ?? []).map((x) => x.data?.title)].filter((x): x is string => !!x))],
    year: Number(m.release_date?.slice(0, 4)) || undefined,
    italy: italy.filter((r) => IN_CINEMAS.includes(r.type)).map((r) => r.release_date.slice(0, 10)).sort(),
  }
}

const details = new Map<number, FilmDetails>()

/** undefined while asking, null when TMDb can't be reached */
export function useFilmDetails(id: number | undefined): FilmDetails | null | undefined {
  const [, redraw] = useState(0)
  const [failed, setFailed] = useState<number>()
  useEffect(() => {
    if (!id || details.has(id)) return
    let live = true
    const ask = () => tmdbGet<Movie>(`movie/${id}`, { language: 'it-IT', append_to_response: 'release_dates,translations' })
      .then((m) => { details.set(id, toDetails(m)); if (live) { setFailed(undefined); redraw((n) => n + 1) } })
      .catch(() => { if (live) setFailed(id) })
    void ask()
    window.addEventListener('online', ask)
    return () => { live = false; window.removeEventListener('online', ask) }
  }, [id])
  if (!id) return null
  return details.get(id) ?? (failed === id ? null : undefined)
}

export type InItaly = { is: 'now' | 'soon' | 'no'; /** the day it came out, or comes */ day?: string } | { is: 'asking' | 'unknown' }

/** How long after its Italian release a film counts as in cinemas: about what TMDb's own list does. */
const RUN = 42

/** Whether a film is in Italian cinemas, from TMDb's list of films on now and its Italian release dates. */
export function inItaly(listed: boolean, film: Pick<FilmDetails, 'italy'> | null | undefined, today = todayISO()): InItaly {
  if (!film) return listed ? { is: 'now' } : { is: film === null ? 'unknown' : 'asking' }
  const out = film.italy.filter((d) => d <= today).at(-1)
  const next = film.italy.find((d) => d > today)
  const recent = !!out && Date.parse(today) - Date.parse(out) <= RUN * 86400000
  if (recent || (listed && !next)) return { is: 'now', day: recent ? out : undefined }
  if (next) return { is: 'soon', day: next }
  return { is: 'no', day: out }
}

/* ---------- which of your screenings are of a film ---------- */

/**
 * Your screenings of this film, newest first. The year tells remakes apart; an entry without a year is
 * this film when it has its very title or, logged when the film was new, one close to it.
 */
export function screeningsOf(screenings: Screening[], film: { titles: string[]; years: (number | undefined)[] }): Screening[] {
  const years = film.years.filter((y): y is number => !!y)
  return screenings.filter((s) => {
    if (film.titles.some((x) => sameTitle(s.title, x))) return !s.year || !years.length || years.some((y) => Math.abs(y - s.year!) <= 1)
    const seen = Number(s.date.slice(0, 4))
    return !s.year && years.some((y) => seen - y >= 0 && seen - y <= 1) && film.titles.some((x) => sameFilm(s.title, x))
  }).sort((a, b) => b.date.localeCompare(a.date))
}
