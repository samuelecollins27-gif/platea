import { fmtDate, stars, useI18n } from '../i18n'
import type { Screening } from '../types'
import { festivalLabel } from '../lib/festivals'
import { useFilmName } from '../lib/filmTitle'
import { formatLabels, isPremiere, returnLabel } from '../lib/format'

interface Props {
  screening: Pick<Screening, 'title' | 'date' | 'format' | 'seat' | 'rating' | 'screen' | 'vo' | 'openAir' | 'reRelease' | 'premiere' | 'rewatch' | 'tags' | 'projections' | 'festival'>
  theaterName?: string
  /** look up the title in the app's language (off while typing it) */
  lookup?: boolean
}

/** A cinema ticket: where, what and when, with the seat on the part that tears off. */
export function Stub({ screening: s, theaterName, lookup = true }: Props) {
  const { t } = useI18n()
  const name = useFilmName()
  // at a festival the ticket is headed by it, then the venue: "Venezia 2025, Sala Grande"
  const fest = festivalLabel(s)
  const venue = fest ? [fest, theaterName || s.screen].filter(Boolean).join(', ') : theaterName
  const screen = fest && !theaterName ? null : s.screen
  const again = returnLabel(s)
  return (
    <div className="stub">
      <div className="stub-main">
        {venue && <div className="stub-venue sign">{venue}</div>}
        <div className="stub-title">{(lookup ? name(s) : s.title) || t.filmTitle}</div>
        <div className="stub-meta">{[fmtDate(s.date, t), screen, ...formatLabels(s).map((f) => t.formats[f]), isPremiere(s) && t.log.premiere, again && t.log[again]].filter(Boolean).join(', ')}</div>
        {s.rating ? <div className="stub-stars">{stars(s.rating, t)}</div> : null}
      </div>
      <div className="stub-seat">
        <span>{t.log.seat}</span>
        <strong>{s.seat || '–'}</strong>
      </div>
    </div>
  )
}
