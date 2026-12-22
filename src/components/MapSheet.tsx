import { fmtDate, stars, useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { byEdition } from '../lib/festivals'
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
        <div className="map-sheet-films">
          {(festival ? byEdition(films) : [['', films] as const]).map(([year, list]) => [
            year ? <span key={`y${year}`} className="map-sheet-year">{year}</span> : null,
            ...list.map((s) => (
            <button key={s.id} type="button" className="map-sheet-film" onClick={() => onOpenFilm(s.id)}>
              <Poster title={s.title} year={s.year} src={s.poster} />
              <b>{s.title}</b>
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
