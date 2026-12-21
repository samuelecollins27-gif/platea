export function todayISO(daysAgo = 0): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

import type { Format, Screening } from '../types'

/** Projection format plus language / open-air flags. Older entries stored VO or Open air as the format itself. */
export function formatParts(s: Pick<Screening, 'format' | 'vo' | 'openAir'> & { projections?: Format[]; tags?: string[] }): { projection: Format; projections: Format[]; vo: boolean; openAir: boolean } {
  const legacyVo = s.format === 'VO', legacyAir = s.format === 'Open air'
  // VO: the flag when it was set (false = switched off by hand), else the old format or an "o.v." tag
  const vo = s.vo ?? (legacyVo || !!s.tags?.some((t) => VO_TAGS.test(t)))
  const single: Format = legacyVo || legacyAir ? 'Digital' : s.format
  const projections = (s.projections ?? (single !== 'Digital' ? [single] : [])).filter((f) => f !== 'Digital' && f !== 'VO' && f !== 'Open air')
  return { projection: projections[0] ?? 'Digital', projections, vo, openAir: !!s.openAir || legacyAir }
}

/** The order special projections are shown in. */
export const PROJECTION_ORDER: Format[] = ['IMAX', '3D', '70mm', '35mm']

/** Letterboxd tags that mark an original-language screening (Sam uses "o.v."). Expects normalized tags. */
export const VO_TAGS = /^(vo|v\.?o\.?|ov|o\.?v\.?|original[\s-]?language|versione originale|lingua originale|sub|sub[\s-]?ita|sottotitolato)$/

/** Letterboxd tags that mark an old film back in cinemas (Sam uses "re release"). */
export const RE_RELEASE_TAGS = /^(re[\s._-]?release|riedizione|restaurato|restored)$/

/** True for a re-release, from the flag or, for films imported before the flag existed, from the saved tags. */
export function isReRelease(s: Pick<Screening, 'reRelease' | 'tags'>): boolean {
  return !!s.reRelease || !!s.tags?.some((t) => RE_RELEASE_TAGS.test(t))
}

/** Labels to show for a screening's format, e.g. ["IMAX", "VO"]. Digital is the standard and is never shown. */
export function formatLabels(s: Pick<Screening, 'format' | 'vo' | 'openAir'> & { projections?: Format[]; tags?: string[] }): Format[] {
  const p = formatParts(s)
  const out: Format[] = [...p.projections]
  if (p.vo) out.push('VO')
  if (p.openAir) out.push('Open air')
  return out
}

export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
