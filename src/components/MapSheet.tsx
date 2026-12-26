import { useLayoutEffect, useRef } from 'react'
import { fmtDate, stars, useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { byEdition } from '../lib/festivals'
import { useKept } from '../lib/kept'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'

interface Props {
  theater: Theater
  films: Screening[]
  /** a festival: its films are split by edition */
  festival?: boolean
  onClose: () => void
  onOpenFilm: (id: string) => void
  /** absent on a friend's map */
  onOpenTheater?: () => void
}

/** The card that opens over the map when you tap a cinema: the films seen there, each one tappable. */
export function MapSheet({ theater: th, films, festival, onClose, onOpenFilm, onOpenTheater }: Props) {
  const { t } = useI18n()
  const name = useFilmName()
  // back from a film, its poster is still in sight in the row
  const row = useRef<HTMLDivElement>(null)
  const [rowAt, setRowAt] = useKept(`sheet-${th.id}`, () => 0)
  useLayoutEffect(() => { if (row.current) row.current.scrollLeft = rowAt }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="map-sheet" role="dialog" aria-label={th.name}>
      <div className="map-sheet-head">
        <div>
          <b>{th.name}</b>
          <span className="sub">{films.length ? t.mapSheet.seen(films.length) : t.mapSheet.none}</span>
        </div>
        <button type="button" className="map-sheet-x" onClick={onClose} aria-label={t.map.close}>✕</button>
      </div>
      {films.length > 0 && (
        <div className="map-sheet-films" ref={row}>
          {(festival ? byEdition(films) : [['', films] as const]).map(([year, list]) => [
            year ? <span key={`y${year}`} className="map-sheet-year">{year}</span> : null,
            ...list.map((s) => (
            <button key={s.id} type="button" className="map-sheet-film" onClick={() => { setRowAt(row.current?.scrollLeft ?? 0); onOpenFilm(s.id) }}>
              <Poster title={s.title} year={s.year} src={s.poster} />
              <b>{name(s)}</b>
              <small>{fmtDate(s.date, t)}{s.rating ? <> · <span className="amber">{stars(s.rating, t)}</span></> : null}</small>
            </button>
            )),
          ])}
        </div>
      )}
      {onOpenTheater && <button type="button" className="btn ghost map-sheet-open" onClick={onOpenTheater}>{festival ? t.festival.open : t.mapSheet.open} ›</button>}
    </div>
  )
}
