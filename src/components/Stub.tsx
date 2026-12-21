import { fmtDate, stars, useI18n } from '../i18n'
import type { Screening } from '../types'
import { Poster } from './Poster'
import { formatLabels, isReRelease } from '../lib/format'

interface Props {
  screening: Pick<Screening, 'title' | 'year' | 'date' | 'format' | 'seat' | 'rating' | 'screen' | 'poster' | 'vo' | 'openAir' | 'reRelease' | 'tags' | 'projections'>
  theaterName?: string
  onClick?: () => void
  /** look the poster up on Wikipedia when it isn't saved (off while typing a title) */
  lookup?: boolean
}

export function Stub({ screening: s, theaterName, onClick, lookup = true }: Props) {
  const { t } = useI18n()
  const body = (
    <>
      {s.title ? <Poster title={s.title} year={s.year} src={s.poster} className="stub-poster" lookup={lookup} /> : null}
      <div className="stub-main">
        {theaterName && <div className="stub-venue">{theaterName}</div>}
        <div className="stub-title">{s.title || t.filmTitle}</div>
        <div className="stub-meta">
          {s.year ? `${s.year} · ` : ''}<span className="stub-stars">{stars(s.rating, t)}</span>
        </div>
        <div className="stub-mono">{[fmtDate(s.date, t), s.screen, ...formatLabels(s).map((f) => t.formats[f]), isReRelease(s) ? t.log.reRelease : null].filter(Boolean).join(' · ')}</div>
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
