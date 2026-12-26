import { fmtDate, stars, useI18n } from '../i18n'
import type { Screening } from '../types'
import { festivalLabel } from '../lib/festivals'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'
import { formatLabels, isPremiere, returnLabel } from '../lib/format'

interface Props {
  screening: Pick<Screening, 'title' | 'year' | 'date' | 'format' | 'seat' | 'rating' | 'screen' | 'poster' | 'vo' | 'openAir' | 'reRelease' | 'premiere' | 'rewatch' | 'tags' | 'projections' | 'festival'>
  theaterName?: string
  onClick?: () => void
  /** look up the poster when it isn't saved, and the title in the app's language (off while typing a title) */
  lookup?: boolean
  /** the same ticket was just on screen: draw its poster at once */
  eager?: boolean
  /** a word more next to the year, e.g. the running time */
  note?: string
}

export function Stub({ screening: s, theaterName, onClick, lookup = true, eager, note }: Props) {
  const { t } = useI18n()
  const name = useFilmName()
  // at a festival the ticket is headed by it, then the venue: "Venezia 2025 · Sala Grande"
  const fest = festivalLabel(s)
  const venue = fest ? [fest, theaterName || s.screen].filter(Boolean).join(' · ') : theaterName
  const screen = fest && !theaterName ? null : s.screen
  const again = returnLabel(s)
  const body = (
    <>
      {s.title ? <Poster title={s.title} year={s.year} src={s.poster} className="stub-poster" lookup={lookup} eager={eager} /> : null}
      <div className="stub-main">
        {venue && <div className="stub-venue">{venue}</div>}
        <div className="stub-title">{(lookup ? name(s) : s.title) || t.filmTitle}</div>
        <div className="stub-meta">
          {s.year ? `${s.year} · ` : ''}{note ? `${note} · ` : ''}<span className="stub-stars">{stars(s.rating, t)}</span>
        </div>
        <div className="stub-mono">{[fmtDate(s.date, t), screen, ...formatLabels(s).map((f) => t.formats[f]), isPremiere(s) && t.log.premiere, again && t.log[again]].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="stub-seat">
        <span>{t.seat}</span>
        <strong>{s.seat || '–'}</strong>
      </div>
    </>
  )
  return onClick ? (
    <button type="button" className="stub" onClick={onClick}>{body}</button>
  ) : (
    <div className="stub">{body}</div>
  )
}
