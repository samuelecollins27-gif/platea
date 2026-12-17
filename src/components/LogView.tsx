import { useState } from 'react'
import { FORMATS, type Screening, type Theater } from '../types'
import { todayISO } from '../lib/format'
import { Stub } from './Stub'

interface Props {
  theaters: Theater[]
  existing?: Screening
  defaultTheaterId?: string
  onSave: (s: Omit<Screening, 'id' | 'source'>) => void
  onDelete?: () => void
  onCancel?: () => void
}

export function LogView({ theaters, existing, defaultTheaterId, onSave, onDelete, onCancel }: Props) {
  const sorted = [...theaters].sort((a, b) => a.name.localeCompare(b.name))
  const [d, setD] = useState({
    title: existing?.title ?? '',
    year: existing?.year ? String(existing.year) : '',
    date: existing?.date ?? todayISO(),
    theaterId: existing?.theaterId ?? defaultTheaterId ?? sorted[0]?.id ?? '',
    format: existing?.format ?? 'Digital',
    seat: existing?.seat ?? '',
    rating: existing?.rating ?? 0,
    note: existing?.note ?? '',
  })
  const [error, setError] = useState('')
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD({ ...d, [k]: v })
  const theater = theaters.find((t) => t.id === d.theaterId)

  function rate(n: number) {
    // tap a star to set it; tap the same star again for a half star; again to clear
    set('rating', d.rating === n ? n - 0.5 : d.rating === n - 0.5 ? 0 : n)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!d.title.trim()) { setError('Give the film a title first.'); return }
    const year = Number(d.year)
    onSave({
      title: d.title.trim(),
      year: Number.isFinite(year) && year > 1800 ? year : undefined,
      date: d.date,
      theaterId: d.theaterId || null,
      format: d.format,
      seat: d.seat.trim() || undefined,
      rating: d.rating || undefined,
      note: d.note.trim() || undefined,
      rewatch: existing?.rewatch,
      letterboxdUri: existing?.letterboxdUri,
    })
  }

  return (
    <form className="stack" onSubmit={submit}>
      {onCancel && <button type="button" className="back" onClick={onCancel}>‹ Back</button>}
      <h1>{existing ? 'Edit screening' : 'Log a screening'}</h1>
      <Stub screening={{ ...d, year: Number(d.year) || undefined }} theaterName={theater?.name.toUpperCase()} />
      <label className="field">Film
        <input className="fld" value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Sentimental Value" />
      </label>
      <div className="grid2">
        <label className="field">Date
          <input className="fld" type="date" value={d.date} onChange={(e) => set('date', e.target.value)} required />
        </label>
        <label className="field">Year of film
          <input className="fld" inputMode="numeric" value={d.year} onChange={(e) => set('year', e.target.value)} placeholder="2025" />
        </label>
      </div>
      <div className="grid2">
        <label className="field">Cinema
          <select className="fld" value={d.theaterId} onChange={(e) => set('theaterId', e.target.value)}>
            {existing && <option value="">Not placed yet</option>}
            {sorted.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="field">Seat
          <input className="fld" value={d.seat} onChange={(e) => set('seat', e.target.value)} placeholder="F7" />
        </label>
      </div>
      <fieldset className="field">
        <legend>Format</legend>
        <div className="pills">
          {FORMATS.map((f) => (
            <button type="button" key={f} className={`pill${d.format === f ? ' on' : ''}`} aria-pressed={d.format === f} onClick={() => set('format', f)}>{f}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Rating <span className="hint">(tap again for a half star)</span></legend>
        <div className="stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} aria-label={`${n} stars`} className={d.rating >= n ? 'on' : d.rating === n - 0.5 ? 'half' : ''} onClick={() => rate(n)}>★</button>
          ))}
        </div>
      </fieldset>
      <label className="field">Note
        <textarea className="fld" rows={2} value={d.note} onChange={(e) => set('note', e.target.value)} placeholder="Who you went with, the crowd, the projection…" />
      </label>
      {error && <div className="banner error">{error}</div>}
      <button type="submit" className="btn big">{existing ? 'Save changes' : 'Tear the stub, save it'}</button>
      {onDelete && <button type="button" className="link danger" onClick={onDelete}>Delete this screening</button>}
    </form>
  )
}
