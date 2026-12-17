import { fmtDate, stars } from '../lib/format'
import type { Screening } from '../types'

interface Props {
  screening: Pick<Screening, 'title' | 'year' | 'date' | 'format' | 'seat' | 'rating'>
  theaterName?: string
  onClick?: () => void
}

export function Stub({ screening: s, theaterName, onClick }: Props) {
  const body = (
    <>
      <div className="stub-main">
        {theaterName && <div className="stub-venue">{theaterName}</div>}
        <div className="stub-title">{s.title || 'Film title'}</div>
        <div className="stub-meta">
          {s.year ? `${s.year} · ` : ''}<span className="stub-stars">{stars(s.rating)}</span>
        </div>
        <div className="stub-mono">{fmtDate(s.date)} · {s.format}</div>
      </div>
      <div className="stub-seat">
        <span>SEAT</span>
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
