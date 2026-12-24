export function todayISO(daysAgo = 0): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

import type { Format, Screening } from '../types'
import { titleKey } from './titleKey'

/** True when only the year of the screening is remembered ("2009"). */
export const isYearOnly = (date: string) => /^\d{4}$/.test(date)

/** Projection format plus language / open-air flags. Older entries stored VO or Open air as the format itself. */
export function formatParts(s: Pick<Screening, 'format' | 'vo' | 'openAir'> & { projections?: Format[]; tags?: string[] }): { projection: Format; projections: Format[]; vo: boolean; openAir: boolean } {
  const legacyVo = s.format === 'VO', legacyAir = s.format === 'Open air'
  // VO: the flag when it was set (false = switched off by hand), else the old format or an "o.v." tag
  const vo = s.vo ?? (legacyVo || !!s.tags?.some((t) => VO_TAGS.test(t)))
  const single: Format = legacyVo || legacyAir ? 'Digital' : s.format
  // never edited by hand since projections existed: the saved Letterboxd tags fill in what the import of the time missed (3D, IMAX + 3D…)
  const fromOld = s.projections ?? PROJECTION_ORDER.filter((f) => f === single || projectionsFromTags(s.tags ?? []).includes(f))
  const projections = fromOld.filter((f) => f !== 'Digital' && f !== 'VO' && f !== 'Open air')
  const airTag = s.openAir === undefined && !!s.tags?.some((t) => t === 'open-air' || t === 'arena')
  return { projection: projections[0] ?? 'Digital', projections, vo, openAir: !!s.openAir || legacyAir || airTag }
}

/** Projection formats named in Letterboxd tags. Expects normalized tags. */
export function projectionsFromTags(tags: string[]): Format[] {
  return PROJECTION_ORDER.filter((f) => tags.includes(f.toLowerCase()))
}

/** The order special projections are shown in. */
export const PROJECTION_ORDER: Format[] = ['IMAX', '3D', '70mm', '35mm']

/** Letterboxd tags that mark an original-language screening (Sam uses "o.v."). Expects normalized tags. */
export const VO_TAGS = /^(vo|v\.?o\.?|ov|o\.?v\.?|original[\s-]?language|versione originale|lingua originale|sub|sub[\s-]?ita|sottotitolato)$/

/** Letterboxd tags that mark an old film back in cinemas (Sam uses "re release"). */
export const RE_RELEASE_TAGS = /^(re[\s._-]?release|riedizione|restaurato|restored)$/

/** True for a re-release, from the flag or, for films imported before the flag existed, from the saved tags. */
export function isReRelease(s: Pick<Screening, 'reRelease' | 'tags'>): boolean {
  return s.reRelease ?? !!s.tags?.some((t) => RE_RELEASE_TAGS.test(t))
}

/** Letterboxd tags that mark a première. Expects normalized tags. */
export const PREMIERE_TAGS = /^((world|italian)[\s._-])?premi[eè]re$/

/** True for a première, from the flag or, for films imported before the flag existed, from the saved tags. */
export function isPremiere(s: Pick<Screening, 'premiere' | 'tags'>): boolean {
  return s.premiere ?? !!s.tags?.some((t) => PREMIERE_TAGS.test(t))
}

/**
 * Guess for a film logged by hand: seen at least two years after it came out.
 * `released` is the full release day, when known; without it the years are compared.
 */
export function looksReRelease(date: string, year?: number, released?: string): boolean {
  if (!date || !year || year < 1880) return false
  if (!isYearOnly(date) && released && /^\d{4}-\d{2}-\d{2}$/.test(released) && released.startsWith(`${year}-`)) {
    return date >= `${year + 2}${released.slice(4)}`
  }
  return Number(date.slice(0, 4)) - year >= 2
}

/**
 * Guess for a film logged by hand: the diary already has it on an earlier day. Titles must match in
 * full ("Mad Max" isn't "Mad Max: Fury Road") and the film years, when both known, must agree (remakes).
 */
export function seenBefore(film: Pick<Screening, 'title' | 'year' | 'date'>, diary: Pick<Screening, 'title' | 'year' | 'date'>[]): boolean {
  const key = titleKey(film.title)
  if (!key || !film.date) return false
  return diary.some((s) => {
    if (!s.date || titleKey(s.title) !== key || (film.year && s.year && Math.abs(film.year - s.year) > 1)) return false
    // with only a year on either side, two visits in the same year can't be put in order
    return isYearOnly(s.date) || isYearOnly(film.date) ? s.date.slice(0, 4) < film.date.slice(0, 4) : s.date < film.date
  })
}

/** Which words a ticket carries for a film that came back, or that you went back to. */
export function returnLabel(s: Pick<Screening, 'reRelease' | 'rewatch' | 'tags'>): 'reRelease' | 'rewatch' | 'rewatchReRelease' | null {
  if (isReRelease(s)) return s.rewatch ? 'rewatchReRelease' : 'reRelease'
  return s.rewatch ? 'rewatch' : null
}

/** Labels to show for a screening's format, e.g. ["IMAX", "VO"]. Digital is the standard and is never shown. */
export function formatLabels(s: Pick<Screening, 'format' | 'vo' | 'openAir'> & { projections?: Format[]; tags?: string[] }): Format[] {
  const p = formatParts(s)
  const out: Format[] = [...p.projections]
  if (p.vo) out.push('VO')
  if (p.openAir) out.push('Open air')
  return out
}

/** exact time in the seat: whole hours, plus minutes when there are any (e.g. 41h 23m) */
export const fmtHours = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}`

export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
