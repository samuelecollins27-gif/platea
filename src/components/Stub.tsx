import { fmtDate, stars, useI18n } from '../i18n'
import type { Screening } from '../types'

interface Props {
  screening: Pick<Screening, 'title' | 'year' | 'date' | 'format' | 'seat' | 'rating' | 'screen'>
  theaterName?: string
  onClick?: () => void
}

export function Stub({ screening: s, theaterName, onClick }: Props) {
  const { t } = useI18n()
  const body = (
    <>
      <div className="stub-main">
        {theaterName && <div className="stub-venue">{theaterName}</div>}
        <div className="stub-title">{s.title || t.filmTitle}</div>
        <div className="stub-meta">
          {s.year ? `${s.year} · ` : ''}<span className="stub-stars">{stars(s.rating, t)}</span>
        </div>
        <div className="stub-mono">{[fmtDate(s.date, t), s.screen, t.formats[s.format]].filter(Boolean).join(' · ')}</div>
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
