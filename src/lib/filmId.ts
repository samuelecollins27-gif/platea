import { useEffect, useMemo, useState } from 'react'
import { TMDB_KEY } from '../config'
import type { Screening } from '../types'
import { isYearOnly, todayISO } from './format'
import { safeSet } from './storage'
import { sameFilm } from './titleKey'

/**
 * Tells that "Storie Parallele" and "Parallel Tales" are one film: both titles are looked up on
 * TMDb, which knows every translation, and compared by its film id. Answers are cached on the device.
 */
const KEY = 'platea:filmids:v1'
let mem: Record<string, number> | null = null
const cache = () => (mem ??= (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number> } catch { return {} } })())

/** "Mustang (2026)" → "Mustang": cinemas add the year to tell remakes apart. */
export const cleanTitle = (t: string) => t.replace(/\s*\((19|20)\d\d\)\s*$/, '').trim()

/**
 * The film a search found: the one from the diary's year or, for a cinema's programme (no year),
 * the one that came out in the last year or so, else the best match. 0 = none.
 */
export function pickFilm(hits: { id: number; release_date?: string }[], year: number | undefined, today: string): number {
  if (year) return hits.find((h) => Math.abs(Number(h.release_date?.slice(0, 4)) - year) <= 1)?.id ?? 0
  const day = (iso?: string) => new Date(`${iso}T12:00:00`).getTime() / 86400000
  const recent = hits.find((h) => h.release_date && day(h.release_date) > day(today) - 420 && day(h.release_date) < day(today) + 120)
  return (recent ?? hits[0])?.id ?? 0
}

let running = 0
const waiting: (() => void)[] = []
const inflight = new Map<string, Promise<number>>()
const keyOf = (title: string, year?: number) => `${cleanTitle(title).toLowerCase()}|${year ?? ''}`

/** TMDb's id for a film, 0 when unknown or offline. */
export function filmId(title: string, year?: number): Promise<number> {
  const k = keyOf(title, year)
  const token = TMDB_KEY.trim()
  if (k in cache()) return Promise.resolve(cache()[k])
  if (!token) return Promise.resolve(0)
  const going = inflight.get(k)
  if (going) return going
  const job = (async () => {
    if (running >= 3) await new Promise<void>((go) => waiting.push(go))
    running++
    try {
      const bearer = token.startsWith('eyJ')
      const u = new URL('https://api.themoviedb.org/3/search/movie')
      u.searchParams.set('query', cleanTitle(title))
      u.searchParams.set('language', 'it-IT')
      if (!bearer) u.searchParams.set('api_key', token)
      const r = await fetch(u, { headers: bearer ? { Authorization: `Bearer ${token}` } : undefined })
      if (!r.ok) return 0
      const id = pickFilm(((await r.json()).results ?? []).slice(0, 10), year, todayISO())
      cache()[k] = id
      // a miss is only remembered until the app closes: the film may reach TMDb later
      safeSet(KEY, JSON.stringify(Object.fromEntries(Object.entries(cache()).filter(([, v]) => v))))
      return id
    } catch {
      return 0 // offline: try again next time
    } finally {
      running--
      waiting.shift()?.()
      inflight.delete(k)
    }
  })()
  inflight.set(k, job)
  return job
}

/** True when TMDb was already asked about both films and they are the same one. */
export function knownSame(a: { title: string; year?: number }, b: { title: string; year?: number }): boolean {
  const id = cache()[keyOf(a.title, a.year)]
  return !!id && id === cache()[keyOf(b.title, b.year)]
}

/** True when two films are the same on TMDb. */
export async function sameOnTmdb(a: { title: string; year?: number }, b: { title: string; year?: number }): Promise<boolean> {
  const [x, y] = await Promise.all([filmId(a.title, a.year), filmId(b.title, b.year)])
  return x > 0 && x === y
}

/**
 * For films on a cinema's programme: which of your screenings are of that film, newest first.
 * Titles are compared directly, then through TMDb for the ones translated beyond recognition.
 */
export function useSeen(screenings: Screening[], titles: string[]): (title: string) => Screening[] {
  const [, found] = useState(0)
  const byDate = useMemo(() => [...screenings].sort((a, b) => b.date.localeCompare(a.date)), [screenings])
  const sig = titles.join('\n')
  useEffect(() => {
    const open = titles.filter((title) => !byDate.some((s) => sameFilm(s.title, title)))
    if (!open.length) return
    // a film still showing was seen lately; older visits don't need a lookup each
    const since = todayISO(540)
    const jobs = [...open.map((title) => filmId(title)), ...byDate.filter((s) => s.date >= (isYearOnly(s.date) ? since.slice(0, 4) : since)).map((s) => filmId(s.title, s.year))]
    let alive = true
    Promise.all(jobs).then(() => alive && found((n) => n + 1))
    return () => { alive = false }
  }, [byDate, sig]) // eslint-disable-line react-hooks/exhaustive-deps
  return (title) => {
    const id = cache()[keyOf(title)]
    return byDate.filter((s) => sameFilm(s.title, title) || (!!id && cache()[keyOf(s.title, s.year)] === id))
  }
}
