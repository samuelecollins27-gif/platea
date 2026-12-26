import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { fmtDay, fmtDecimal, useI18n } from '../i18n'
import { areaOf, isAbroad } from '../lib/abroad'
import { compressPhoto } from '../lib/photo'
import { isYearOnly } from '../lib/format'
import { byEdition } from '../lib/festivals'
import { Back } from './Back'
import { FilmGrid } from './FilmGrid'
import { Hero } from './Hero'

interface Props {
  theater: Theater
  screenings: Screening[]
  onBack: () => void
  /** opened from the list of cinemas, not from a film or another page */
  fromList: boolean
  onUpdate: (patch: Partial<Theater>) => void
  onEdit: (id: string) => void
  onLogHere: () => void
}

export function TheaterPage({ theater: th, screenings, onBack, fromList, onUpdate, onEdit, onLogHere }: Props) {
  const { t, lang } = useI18n()
  const list = screenings.filter((s) => s.theaterId === th.id).sort((a, b) => b.date.localeCompare(a.date))
  const rated = list.filter((s) => s.rating)
  const first = list.at(-1)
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

  const halls = th.halls && th.halls.length > 1 ? th.halls : []
  const seats = th.seats ?? (halls.length && halls.every((h) => h.seats) ? halls.reduce((n, h) => n + h.seats!, 0) : undefined)
  const screens = th.screens ?? (halls.length || undefined)
  const where = [th.address, isAbroad(th) ? areaOf(th, lang) : th.address.includes(th.city) ? null : th.city].filter(Boolean).join(', ')
  const size = [screens && t.theater.screens(screens), seats && t.theater.seats(seats)].filter(Boolean).join(', ')
  const about = [where, size && size[0].toUpperCase() + size.slice(1), th.seasonal && t.theater.summer, th.closed && t.theater.closed(th.closed)].filter(Boolean).map((x) => `${x}.`).join(' ')
  const yours = list.length > 0 && [
    t.stats.nFilms(list.length),
    rated.length ? t.theater.avg(fmtDecimal(rated.reduce((a, s) => a + s.rating!, 0) / rated.length, t)) : null,
    first && list.length > 1 ? t.theater.first(isYearOnly(first.date) ? first.date : fmtDay(first.date, t), isYearOnly(first.date)) : null,
  ].filter(Boolean).join(', ')

  return (
    <>
      <Back onClick={onBack} label={fromList ? t.theater.back : undefined} />
      <div className="venue">
        <Hero theater={th} action={(
          <label className="hero-photo" title={th.userPhoto ? t.theater.changePhoto : t.theater.addPhoto}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2.5h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" /></svg>
            <input className="vh" type="file" accept="image/*" aria-label={th.userPhoto ? t.theater.changePhoto : t.theater.addPhoto} onChange={pickPhoto} />
          </label>
        )}>
          <h1 className="sign">{th.name}</h1>
        </Hero>
        <p className="venue-about">{about}{yours && <><br />{yours}.</>}</p>
        {photoError && <div className="banner error" role="alert">{photoError}</div>}
        <div className="venue-actions">
          <button type="button" className="btn" onClick={onLogHere}>{t.theater.logHere}</button>
          {th.programmeUrl && <a className="link" href={th.programmeUrl} target="_blank" rel="noreferrer">{t.prog.onSite}</a>}
          {th.userPhoto && <button type="button" className="link" onClick={() => onUpdate({ userPhoto: undefined })}>{t.theater.removePhoto}</button>}
        </div>
        {list.length === 0 && <p className="sub">{t.theater.empty}</p>}
        {byEdition(list).map(([year, films]) => (
          <section key={year}>
            <h2>{year} <small>{t.stats.nFilms(films.length)}</small></h2>
            <FilmGrid films={films} short onOpen={onEdit} />
          </section>
        ))}
        {halls.length > 0 && (
          <section>
            <h2>{t.theater.halls}</h2>
            {halls.map((h) => <div key={h.name} className="line"><span>{h.name}</span>{h.seats ? <span>{t.theater.seats(h.seats)}</span> : null}</div>)}
          </section>
        )}
      </div>
    </>
  )
}
