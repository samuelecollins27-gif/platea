export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

import type { Format, Screening } from '../types'

/** Projection format plus language / open-air flags. Older entries stored VO or Open air as the format itself. */
export function formatParts(s: Pick<Screening, 'format' | 'vo' | 'openAir'>): { projection: Format; vo: boolean; openAir: boolean } {
  const legacyVo = s.format === 'VO', legacyAir = s.format === 'Open air'
  return { projection: legacyVo || legacyAir ? 'Digital' : s.format, vo: !!s.vo || legacyVo, openAir: !!s.openAir || legacyAir }
}

/** Labels to show for a screening's format, e.g. ["IMAX", "VO"]. Plain digital alone shows as "Digital". */
export function formatLabels(s: Pick<Screening, 'format' | 'vo' | 'openAir'>): Format[] {
  const p = formatParts(s)
  const out: Format[] = []
  if (p.projection !== 'Digital' || (!p.vo && !p.openAir)) out.push(p.projection)
  if (p.vo) out.push('VO')
  if (p.openAir) out.push('Open air')
  return out
}

export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
