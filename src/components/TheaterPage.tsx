import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { fmtDate, fmtDecimal, useI18n } from '../i18n'
import { compressPhoto } from '../lib/photo'
import { Stub } from './Stub'
import { Hero } from './Hero'
import { Programme, type SeenPick } from './Programme'
import { useSeen } from '../lib/filmId'
import type { Showtimes } from '../lib/showtimes'

interface Props {
  theater: Theater
  screenings: Screening[]
  onBack: () => void
  /** opened from the list of cinemas, not from a film or another page */
  fromList: boolean
  onUpdate: (patch: Partial<Theater>) => void
  onEdit: (id: string) => void
  onLogHere: () => void
  showtimes: Showtimes | null
  onSeen: (p: SeenPick) => void
  onOpenProgFilm: (title: string, day: string) => void
}

export function TheaterPage({ theater: th, screenings, onBack, fromList, onUpdate, onEdit, onLogHere, showtimes, onSeen, onOpenProgFilm }: Props) {
  const { t } = useI18n()
  const list = screenings.filter((s) => s.theaterId === th.id).sort((a, b) => b.date.localeCompare(a.date))
  const rated = list.filter((s) => s.rating)
  const avg = rated.length ? fmtDecimal(rated.reduce((a, s) => a + (s.rating ?? 0), 0) / rated.length, t) : '–'
  const [photoError, setPhotoError] = useState('')

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      onUpdate({ userPhoto: await compressPhoto(f) })
      setPhotoError('')
    } catch {
      setPhotoError(t.theater.photoError)
    }
  }

  const prog = showtimes?.cinemas[th.id]
  // seen anywhere, not only here
  const seen = useSeen(screenings, prog?.films.map((f) => f.title) ?? [])
  // each hall stays on one line with its seats
  const halls = th.halls && th.halls.length > 1 ? th.halls.map((h) => (h.seats ? `${h.name} (${t.theater.seats(h.seats)})` : h.name).replaceAll(' ', '\u00a0')).join(', ') : null
  const facts = [th.area, halls ?? (th.screens ? t.theater.screens(th.screens) + (th.seats ? ` (${t.theater.seats(th.seats)})` : '') : null), th.seasonal ? t.summerOnly : null, th.closed ? t.closedSince(th.closed) : null].filter(Boolean).join(' · ')

  return (
    <div className="stack theater">
      <button className="back" onClick={onBack}>{fromList ? t.theater.back : t.film.back}</button>
      <Hero theater={th}>
        <span className="hero-facts">{facts}</span>
        <h1>{th.name}</h1>
        <span className="hero-address">{th.address}</span>
      </Hero>
      <div className="photo-actions">
        <label className="chip-btn">
          {th.userPhoto ? t.theater.changePhoto : t.theater.addPhoto}
          <input className="vh" type="file" accept="image/*" onChange={pickPhoto} />
        </label>
        {th.userPhoto && <button className="chip-btn quiet" onClick={() => onUpdate({ userPhoto: undefined })}>{t.theater.removePhoto}</button>}
      </div>
      {photoError && <div className="banner error">{photoError}</div>}
      <div className="tiles three">
        <div className="tile"><b className="amber">{list.length}</b><span>{t.theater.filmsHere}</span></div>
        <div className="tile"><b>{avg}</b><span>{t.theater.avg}</span></div>
        <div className="tile"><b className="small">{list.length ? fmtDate(list[list.length - 1].date, t) : '–'}</b><span>{t.theater.first}</span></div>
      </div>
      <div className="actions single">
        <button className="btn" onClick={onLogHere}>{t.theater.logHere}</button>
      </div>
      {prog && prog.films.length > 0 && <Programme films={prog.films} url={prog.url} isSeen={(title) => seen(title).length > 0} onSeen={onSeen} onOpenFilm={onOpenProgFilm}
        onOpenLog={(title) => { const mine = seen(title); const here = mine.find((s) => s.theaterId === th.id) ?? mine[0]; if (here) onEdit(here.id) }} />}
      {!(prog && prog.films.length > 0) && th.programmeUrl && (
        <a className="btn ghost" href={th.programmeUrl} target="_blank" rel="noreferrer">{t.prog.onSite} ↗</a>
      )}
      <h2 className="label">{t.theater.stubs}</h2>
      {list.length === 0 && <p className="sub">{t.theater.empty}</p>}
      {list.map((s, i) => <div key={s.id} className="stagger" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}><Stub screening={s} onClick={() => onEdit(s.id)} /></div>)}
    </div>
  )
}
