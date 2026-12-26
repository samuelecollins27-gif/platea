import { useEffect, useState } from 'react'

/** a day the film is on: the times are never published (see daysOnly in scripts/fetch-showtimes.mjs) */
export interface Show { d: string; v?: string }
export interface ProgrammeFilm { title: string; /** its original title, where the source gives it */ original?: string; poster?: string; director?: string; genre?: string; runtime?: number; shows: Show[] }
export interface Showtimes { updated: string; cinemas: Record<string, { url: string; /** when it was read */ at?: string; films: ProgrammeFilm[] }> }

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

/** "AVENGERS - DOOMSDAY" → "Avengers - Doomsday", "Bentornati Al Sud" → "Bentornati al Sud", keeping short words lower case after the first. */
export function niceTitle(s: string): string {
  const small = new Set(['di', 'del', 'della', 'delle', 'dei', 'e', 'il', 'la', 'le', 'lo', 'gli', 'un', 'una', 'nel', 'nella', 'al', 'sulla', 'per', 'a', 'da', 'in', 'of', 'the', 'and'])
  // "Bentornati Al Sud", as Webtic writes: only the short words need lowering, except after a dash or a full stop
  if (s !== s.toUpperCase()) return s.replace(/(?<=[\p{L}\d,'’] )(A|Ai|Al|Alla|Che|Col|Con|Da|Dal|Dalla|Dei|Del|Della|Delle|Degli|Di|E|Gli|I|Il|In|La|Le|Lo|Nel|Nella|Per|Sul|Sulla|Un|Una)(?= )/gu, (w) => w.toLowerCase())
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
