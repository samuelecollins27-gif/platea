import { TMDB_KEY } from '../config'
import type { Lang } from '../i18n'
import { sameTitle } from './titleKey'

export interface FilmHit { id: number; title: string; /** when it differs */ original?: string; year?: number; released?: string; poster?: string; small?: string }

export const tmdbEnabled = () => TMDB_KEY.trim().length > 0

/** Searches TMDb for films matching `q` with titles in the app's language. */
export async function searchFilms(q: string, lang: Lang, signal?: AbortSignal, most = 8): Promise<FilmHit[]> {
  const key = TMDB_KEY.trim()
  if (!key) return []
  const bearer = key.startsWith('eyJ') // v4 read access token
  const url = new URL('https://api.themoviedb.org/3/search/movie')
  url.searchParams.set('query', q)
  url.searchParams.set('language', lang === 'en' ? 'en-US' : 'it-IT')
  url.searchParams.set('include_adult', 'false')
  if (!bearer) url.searchParams.set('api_key', key)
  const res = await fetch(url, { signal, headers: bearer ? { Authorization: `Bearer ${key}` } : undefined })
  if (!res.ok) throw new Error(`TMDb ${res.status}`)
  const json = (await res.json()) as { results?: { id: number; title: string; original_title?: string; release_date?: string; poster_path?: string | null }[] }
  return (json.results ?? []).slice(0, most).map((r) => ({
    id: r.id,
    title: r.title,
    original: r.original_title && r.original_title !== r.title ? r.original_title : undefined,
    year: /^\d{4}/.test(r.release_date ?? '') ? Number(r.release_date!.slice(0, 4)) : undefined,
    released: r.release_date || undefined,
    poster: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : undefined,
    small: r.poster_path ? `https://image.tmdb.org/t/p/w92${r.poster_path}` : undefined,
  }))
}

export async function tmdbGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = TMDB_KEY.trim()
  const bearer = key.startsWith('eyJ')
  const url = new URL(`https://api.themoviedb.org/3/${path}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  if (!bearer) url.searchParams.set('api_key', key)
  const res = await fetch(url, { headers: bearer ? { Authorization: `Bearer ${key}` } : undefined })
  if (!res.ok) throw new Error(`TMDb ${res.status}`)
  return res.json() as Promise<T>
}

export interface Plot { text: string; url: string }
interface PlotHit { id: number; title?: string; original_title?: string; release_date?: string; overview?: string }

/** The search result that is this film: from about the right year (when known), the same title first; without a year only the same title will do. */
export function pickPlot(hits: PlotHit[], title: string, year?: number): PlotHit | undefined {
  const same = (h: PlotHit) => [h.title, h.original_title].some((x) => !!x && sameTitle(x, title))
  if (!year) return hits.find(same)
  const near = hits.filter((h) => h.release_date && Math.abs(Number(h.release_date.slice(0, 4)) - year) <= 1)
  return near.find(same) ?? near[0]
}

/** What the film is about, in the app's language, from TMDb; null when TMDb has no plot in it. */
export async function tmdbPlot(title: string, year: number | undefined, lang: Lang): Promise<Plot | null> {
  if (!tmdbEnabled()) return null
  const { results } = await tmdbGet<{ results?: PlotHit[] }>('search/movie', { query: title, include_adult: 'false', language: lang === 'en' ? 'en-US' : 'it-IT' })
  const hit = pickPlot(results ?? [], title, year)
  const text = hit?.overview?.trim()
  return text ? { text, url: `https://www.themoviedb.org/movie/${hit!.id}` } : null
}

/** The film's real running time in minutes from TMDb, or null when TMDb doesn't know the film or its length. */
export async function tmdbRuntime(title: string, year?: number): Promise<number | null> {
  if (!tmdbEnabled()) return null
  type Search = { results?: { id: number; release_date?: string }[] }
  let hits = (await tmdbGet<Search>('search/movie', { query: title, include_adult: 'false', ...(year ? { year: String(year) } : {}) })).results ?? []
  // Letterboxd years can be off by one from TMDb's release date: try again without the year
  if (!hits.length && year) hits = ((await tmdbGet<Search>('search/movie', { query: title, include_adult: 'false' })).results ?? [])
    .filter((h) => !h.release_date || Math.abs(Number(h.release_date.slice(0, 4)) - year) <= 1)
  if (!hits.length) return null
  const film = await tmdbGet<{ runtime?: number | null }>(`movie/${hits[0].id}`, {})
  return film.runtime && film.runtime > 0 ? film.runtime : null
}
