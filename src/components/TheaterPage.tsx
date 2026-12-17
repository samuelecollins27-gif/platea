import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { fmtDate } from '../lib/format'
import { Stub } from './Stub'

interface Props {
  theater: Theater
  screenings: Screening[]
  onBack: () => void
  onSaveNote: (note: string) => void
  onMovePin: () => void
  onEdit: (id: string) => void
  onLogHere: () => void
}

export function TheaterPage({ theater: t, screenings, onBack, onSaveNote, onMovePin, onEdit, onLogHere }: Props) {
  const list = screenings.filter((s) => s.theaterId === t.id).sort((a, b) => b.date.localeCompare(a.date))
  const rated = list.filter((s) => s.rating)
  const avg = rated.length ? (rated.reduce((a, s) => a + (s.rating ?? 0), 0) / rated.length).toFixed(1) : '–'
  const [note, setNote] = useState(t.note ?? '')

  return (
    <div className="stack">
      <button className="back" onClick={onBack}>‹ All cinemas</button>
      <div>
        <span className="label">{t.area} · {t.address}{t.seasonal ? ' · summer' : ''}</span>
        <h1>{t.name}</h1>
      </div>
      <div className="tiles three">
        <div className="tile"><b className="amber">{list.length}</b><span>films here</span></div>
        <div className="tile"><b>{avg}</b><span>avg rating</span></div>
        <div className="tile"><b className="small">{list.length ? fmtDate(list[list.length - 1].date) : '–'}</b><span>first visit</span></div>
      </div>
      <label className="card">
        <span className="label">Your venue notes</span>
        <textarea
          className="fld notes"
          rows={3}
          placeholder="Best seats, the bar, which screen has the good sound…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== (t.note ?? '') && onSaveNote(note)}
        />
      </label>
      <div className="actions">
        <button className="btn" onClick={onLogHere}>Log a film here</button>
        <button className="btn ghost" onClick={onMovePin}>Move pin</button>
      </div>
      <h2 className="label">Ticket stubs</h2>
      {list.length === 0 && <p className="sub">No films here yet.</p>}
      {list.map((s) => <Stub key={s.id} screening={s} onClick={() => onEdit(s.id)} />)}
    </div>
  )
}
