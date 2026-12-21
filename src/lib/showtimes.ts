import { useEffect, useState } from 'react'

export interface Show { d: string; t: string; v?: string }
export interface ProgrammeFilm { title: string; poster?: string; director?: string; genre?: string; runtime?: number; shows: Show[] }
export interface Showtimes { updated: string; source: string; cinemas: Record<string, { url: string; films: ProgrammeFilm[] }> }

let cache: Promise<Showtimes | null> | null = null

/** This week's programme, generated at deploy time into showtimes.json. null while loading or if missing. */
export function useShowtimes(): Showtimes | null {
  const [data, setData] = useState<Showtimes | null>(null)
  useEffect(() => {
    cache ??= fetch(`${import.meta.env.BASE_URL}showtimes.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    let alive = true
    cache.then((d) => alive && setData(d))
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

/** Guess the format from the cinema's version label ("FILM IN INGLESE", "INFINITY VISION"…). */
export function formatFromVersion(v?: string): 'VO' | 'IMAX' | '70mm' | '3D' | 'Digital' {
  if (!v) return 'Digital'
  if (/\b70\s?mm\b/i.test(v)) return '70mm'
  if (/ingles|originale|v\.?o\b|o\.v\.|sottotit/i.test(v)) return 'VO'
  if (/imax/i.test(v)) return 'IMAX'
  if (/\b3\s?d\b/i.test(v)) return '3D'
  return 'Digital'
}
