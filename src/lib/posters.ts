import { useEffect, useState } from 'react'
import { TMDB_KEY } from '../config'
import { sameTitle } from './titleKey'

/**
 * Film posters looked up on TMDb (real posters), else Wikipedia (the lead image of the film's article),
 * cached on the device so each title is only asked once. Lookups run one or two
 * at a time so a big Letterboxd import doesn't flood Wikipedia.
 */
// v2: TMDb first; v1 only had Wikipedia and remembered many misses
// v3: Wikipedia posters are asked again, as v2 could hold a sequel's; TMDb ones carry over
const KEY = 'platea:posters:v3'
const OLD = 'platea:posters:v2'
type Cache = Record<string, string | ''>
let mem: Cache | null = null
const load = (): Cache => {
  try {
    const now = localStorage.getItem(KEY)
    if (now) return JSON.parse(now)
    const old = JSON.parse(localStorage.getItem(OLD) ?? '{}') as Cache
    localStorage.removeItem(OLD)
    const kept = Object.fromEntries(Object.entries(old).filter(([, src]) => src.startsWith('https://image.tmdb.org/')))
    localStorage.setItem(KEY, JSON.stringify(kept))
    return kept
  } catch { return {} }
}
const read = (): Cache => (mem ??= load())
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(read())) } catch { /* storage full: keep in memory */ } }

const inflight = new Map<string, Promise<string>>()
let running = 0
const queue: (() => void)[] = []
const slot = () => new Promise<void>((res) => { if (running < 3) { running++; res() } else queue.push(() => { running++; res() }) })
const release = () => { running--; queue.shift()?.() }

const BAD = /^(list of|lista di)|\((soundtrack|novel|album|romanzo|colonna sonora|franchise|serie)/i

async function search(lang: 'en' | 'it', q: string, title: string): Promise<string> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=3&gsrsearch=${encodeURIComponent(q)}&prop=pageimages&pilicense=any&piprop=thumbnail&pithumbsize=342`
  const r = await fetch(url)
  if (!r.ok) throw new Error(String(r.status))
  const j = await r.json()
  const pages = Object.values(j.query?.pages ?? {}) as { index: number; title: string; thumbnail?: { source: string } }[]
  const films = pages.sort((a, b) => a.index - b.index).filter((p) => !BAD.test(p.title))
  // the article with this very title first: a sequel often tops the search
  const best = films.find((p) => sameTitle(p.title, title)) ?? films[0]
  return best?.thumbnail?.source ?? ''
}

/** Best TMDb poster for a title: same year first (Letterboxd years can be off by one), else the top hit. */
async function tmdb(title: string, year?: number): Promise<string> {
  const key = TMDB_KEY.trim()
  if (!key) return ''
  const bearer = key.startsWith('eyJ')
  const ask = async (lang: string, withYear: boolean) => {
    const u = new URL('https://api.themoviedb.org/3/search/movie')
    u.searchParams.set('query', title)
    u.searchParams.set('language', lang)
    u.searchParams.set('include_adult', 'false')
    if (withYear && year) u.searchParams.set('year', String(year))
    if (!bearer) u.searchParams.set('api_key', key)
    const r = await fetch(u, { headers: bearer ? { Authorization: `Bearer ${key}` } : undefined })
    if (!r.ok) throw new Error(String(r.status))
    const j = (await r.json()) as { results?: { release_date?: string; poster_path?: string | null }[] }
    const hits = (j.results ?? []).filter((x) => x.poster_path)
    const near = year ? hits.find((x) => Math.abs(Number(x.release_date?.slice(0, 4)) - year) <= 1) : undefined
    const best = near ?? (withYear || !year ? hits[0] : undefined)
    return best?.poster_path ? `https://image.tmdb.org/t/p/w342${best.poster_path}` : ''
  }
  return (await ask('it-IT', true)) || (await ask('en-US', true)) || (await ask('it-IT', false))
}

export const posterKey = (title: string, year?: number) => `${title.trim().toLowerCase()}|${year ?? ''}`

export function findPoster(title: string, year?: number): Promise<string> {
  const k = posterKey(title, year)
  const c = read()[k]
  if (c !== undefined) return Promise.resolve(c)
  let p = inflight.get(k)
  if (!p) {
    p = (async () => {
      await slot()
      try {
        let failed = false
        let src = await tmdb(title, year).catch(() => { failed = true; return '' })
        if (!src) src = await search('en', `${title} ${year ?? ''} film`, title)
        if (!src) src = await search('it', `${title} film ${year ?? ''}`, title)
        if (!src && failed) return '' // TMDb unreachable: don't remember the miss
        read()[k] = src
        save()
        return src
      } catch {
        return '' // offline or blocked: try again next time
      } finally {
        release()
        inflight.delete(k)
      }
    })()
    inflight.set(k, p)
  }
  return p
}

/** The poster to show: the one saved on the screening, else a Wikipedia lookup once `visible`. */
export function usePoster(title: string, year: number | undefined, explicit: string | undefined, visible: boolean): string {
  const key = posterKey(title, year)
  const [found, setFound] = useState<{ key: string; src: string } | null>(null)
  useEffect(() => {
    if (explicit || !visible || !title.trim()) return
    let alive = true
    findPoster(title, year).then((src) => alive && setFound({ key, src }))
    return () => { alive = false }
  }, [key, title, year, explicit, visible])
  if (explicit) return explicit
  return found?.key === key ? found.src : read()[key] ?? ''
}
