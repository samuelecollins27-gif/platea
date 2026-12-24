import { useEffect, useState } from 'react'

export interface Show { d: string; t: string; v?: string }
export interface ProgrammeFilm { title: string; poster?: string; director?: string; genre?: string; runtime?: number; shows: Show[] }
export interface Showtimes { updated: string; source: string; cinemas: Record<string, { url: string; films: ProgrammeFilm[] }> }

let cache: Promise<Showtimes | null> | null = null

/** This week's programme, generated at deploy time into showtimes.json. null while loading or if missing. */
export function useShowtimes(): Showtimes | null {
  const [data, setData] = useState<Showtimes | null>(null)
  useEffect(() => {
    let alive = true
    let fresh = false
    // the programme of last time, kept for offline use, is there at once: the list doesn't grow a moment later
    if (!cache && 'caches' in window) caches.match(new URL('showtimes.json', document.baseURI).href).then((r) => r?.json()).then((d) => { if (d && !fresh && alive) setData(d) }).catch(() => { /* none kept */ })
    cache ??= fetch(`${import.meta.env.BASE_URL}showtimes.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    cache.then((d) => { if (!d) return; fresh = true; if (alive) setData((now) => (now?.updated && now.updated === d.updated ? now : d)) })
    return () => { alive = false }
  }, [])
  return data
}

/** "AVENGERS - DOOMSDAY" → "Avengers - Doomsday", keeping short words lower case after the first. */
export function niceTitle(s: string): string {
  const small = new Set(['di', 'del', 'della', 'delle', 'dei', 'e', 'il', 'la', 'le', 'lo', 'gli', 'un', 'una', 'nel', 'nella', 'al', 'sulla', 'per', 'a', 'da', 'in', 'of', 'the', 'and'])
  if (s !== s.toUpperCase()) return s
  const parts = s.toLowerCase().split(/(\s+|-)/)
  const prev = (i: number) => parts.slice(0, i).join('').trimEnd()
  return parts.map((w, i) => (i > 0 && small.has(w) && !/[.!?:]\s*$/.test(prev(i)) ? w : w.replace(/^(\p{L})/u, (c) => c.toUpperCase()).replace(/(['’])(\p{L})/u, (_, a, c) => a + c.toUpperCase()))).join('')
}

/** Guess projection and language from the cinema's version label ("FILM IN INGLESE", "70mm Energia O.V. sub ita"…). */
export function formatFromVersion(v = ''): { format: 'IMAX' | '70mm' | '3D' | 'Digital'; vo: boolean } {
  const vo = /ingles|originale|v\.?o\b|o\.v\.|sottotit/i.test(v)
  const format = /\b70\s?mm\b/i.test(v) ? '70mm' : /imax/i.test(v) ? 'IMAX' : /\b3\s?d\b/i.test(v) ? '3D' : 'Digital'
  return { format, vo }
}
