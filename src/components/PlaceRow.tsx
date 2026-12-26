import type { Theater } from '../types'
import { useI18n } from '../i18n'
import { areaOf, isAbroad } from '../lib/abroad'
import { festivalKey, type FESTIVALS } from '../lib/festivals'
import { km, type Point } from '../lib/distance'

export interface RowActions {
  onOpenTheater: (id: string) => void
  onOpenFestival: (id: string) => void
  /** pointer over a cinema (null when it leaves): highlights its pin */
  onHover: (id: string | null) => void
}

/** What a cinema in a list does to its pin on the map. */
export const hoverPin = (id: string, onHover: RowActions['onHover']) => ({
  onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') onHover(id) },
  onPointerLeave: () => onHover(null),
  onFocus: () => onHover(id),
  onBlur: () => onHover(null),
})

export function PlaceRow({ theater: x, from, onOpenTheater, onHover }: { theater: Theater; from: Point | null } & RowActions) {
  const { t, lang } = useI18n()
  const where = [x.city !== 'Brescia' && !isAbroad(x) && x.area === x.city ? x.address : null, areaOf(x, lang), !isAbroad(x) && !x.area.includes(x.city) ? x.city : null, x.seasonal ? t.summerOnly : null, x.closed ? t.closedSince(x.closed) : null].filter(Boolean).join(', ')
  return (
    <button type="button" className="place" onClick={() => onOpenTheater(x.id)} {...hoverPin(x.id, onHover)}>
      <span className="place-text"><b>{x.name}</b><small>{where}</small></span>
      {from && <small>{t.where.km(km(from, x))}</small>}
    </button>
  )
}

export function FestivalRow({ festival: f, onOpenFestival, onHover }: { festival: (typeof FESTIVALS)[number] } & RowActions) {
  return (
    <button type="button" className="place" onClick={() => onOpenFestival(f.id)} {...hoverPin(festivalKey(f.id), onHover)}>
      <span className="place-text"><b>{f.fullName}</b>{f.city && <small>{f.city}</small>}</span>
    </button>
  )
}
