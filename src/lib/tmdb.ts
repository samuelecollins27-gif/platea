import { TMDB_KEY } from '../config'
import type { Lang } from '../i18n'

export interface FilmHit { id: number; title: string; year?: number; poster?: string; small?: string }

export const tmdbEnabled = () => TMDB_KEY.trim().length > 0

/** Searches TMDb for films matching `q` with titles in the app's language. */
export async function searchFilms(q: string, lang: Lang, signal?: AbortSignal): Promise<FilmHit[]> {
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
  const json = (await res.json()) as { results?: { id: number; title: string; release_date?: string; poster_path?: string | null }[] }
  return (json.results ?? []).slice(0, 8).map((r) => ({
    id: r.id,
    title: r.title,
    year: /^\d{4}/.test(r.release_date ?? '') ? Number(r.release_date!.slice(0, 4)) : undefined,
    poster: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : undefined,
    small: r.poster_path ? `https://image.tmdb.org/t/p/w92${r.poster_path}` : undefined,
  }))
}
