import { fmtDate, fmtShort, stars, useI18n } from '../i18n'
import type { Screening } from '../types'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'

interface Props {
  films: Screening[]
  onOpen: (id: string) => void
  /** the year is already said above: only the day */
  short?: boolean
  /** where each was seen, when the page doesn't say it already */
  place?: (s: Screening) => string
}

/** Films as their posters, with rating and day underneath. */
export function FilmGrid({ films, onOpen, short, place }: Props) {
  const { t } = useI18n()
  const name = useFilmName()
  return (
    <div className="film-grid">
      {films.map((s) => (
        <button key={s.id} type="button" className="film-cell" onClick={() => onOpen(s.id)} aria-label={[name(s), place?.(s), fmtDate(s.date, t), stars(s.rating, t)].filter(Boolean).join(', ')}>
          <Poster title={s.title} year={s.year} src={s.poster} />
          <span className="film-cell-line">{s.rating ? <b>{stars(s.rating, t)}</b> : null}<small>{short ? fmtShort(s.date, t) : fmtDate(s.date, t)}</small></span>
          {place && <span className="film-cell-place">{place(s)}</span>}
        </button>
      ))}
    </div>
  )
}
