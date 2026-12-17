import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { fmtDate, fmtDecimal, useI18n } from '../i18n'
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

export function TheaterPage({ theater: th, screenings, onBack, onSaveNote, onMovePin, onEdit, onLogHere }: Props) {
  const { t } = useI18n()
  const list = screenings.filter((s) => s.theaterId === th.id).sort((a, b) => b.date.localeCompare(a.date))
  const rated = list.filter((s) => s.rating)
  const avg = rated.length ? fmtDecimal(rated.reduce((a, s) => a + (s.rating ?? 0), 0) / rated.length, t) : '–'
  const [note, setNote] = useState(th.note ?? '')

  return (
    <div className="stack">
      <button className="back" onClick={onBack}>{t.theater.back}</button>
      <div>
        <span className="label">{th.area}, {th.address}{th.seasonal ? `, ${t.summerOnly}` : ''}</span>
        <h1>{th.name}</h1>
      </div>
      <div className="tiles three">
        <div className="tile"><b className="amber">{list.length}</b><span>{t.theater.filmsHere}</span></div>
        <div className="tile"><b>{avg}</b><span>{t.theater.avg}</span></div>
        <div className="tile"><b className="small">{list.length ? fmtDate(list[list.length - 1].date, t) : '–'}</b><span>{t.theater.first}</span></div>
      </div>
      <label className="card">
        <span className="label">{t.theater.notes}</span>
        <textarea
          className="fld notes"
          rows={3}
          placeholder={t.theater.notesPlaceholder}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== (th.note ?? '') && onSaveNote(note)}
        />
      </label>
      <div className="actions">
        <button className="btn" onClick={onLogHere}>{t.theater.logHere}</button>
        <button className="btn ghost" onClick={onMovePin}>{t.theater.movePin}</button>
      </div>
      <h2 className="label">{t.theater.stubs}</h2>
      {list.length === 0 && <p className="sub">{t.theater.empty}</p>}
      {list.map((s) => <Stub key={s.id} screening={s} onClick={() => onEdit(s.id)} />)}
    </div>
  )
}
