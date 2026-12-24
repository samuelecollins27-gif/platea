import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { fmtDecimal, useI18n } from '../i18n'
import { byEdition, festivalPlace } from '../lib/festivals'
import { Hero } from './Hero'
import { Stub } from './Stub'

interface Props {
  id: string
  /** every film seen at this festival */
  films: Screening[]
  theaters: Theater[]
  onBack: () => void
  onOpenFilm: (id: string) => void
  onLogHere: () => void
}

/** The edition last looked at, by festival: coming back from a film finds the same one. */
const lastYear = new Map<string, string>()

/** A festival's page: your films there, one edition at a time (the newest first) or all together. */
export function FestivalPage({ id, films, theaters, onBack, onOpenFilm, onLogHere }: Props) {
  const { t } = useI18n()
  const place = festivalPlace(id)
  const editions = byEdition(films)
  const [picked, setPicked] = useState(() => lastYear.get(id) ?? editions[0]?.[0])
  const pick = (y: string) => { lastYear.set(id, y); setPicked(y) }
  // the picked edition may have lost its last film meanwhile
  const year = picked === 'all' || editions.some(([y]) => y === picked) ? picked : editions[0]?.[0]
  const shown = year === 'all' ? editions : editions.filter(([y]) => y === year)
  // the totals follow the edition picked
  const inView = shown.flatMap(([, list]) => list)
  const rated = inView.filter((s) => s.rating)
  const avg = rated.length ? fmtDecimal(rated.reduce((a, s) => a + s.rating!, 0) / rated.length, t) : '–'
  return (
    <div className="stack theater">
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <Hero theater={place}>
        <span className="hero-facts">{t.festival.kind}</span>
        <h1>{place.name}</h1>
        {place.city && <span className="hero-address">{place.city}</span>}
      </Hero>
      {editions.length > 1 && (
        <div className="year-pills fest-years" role="group" aria-label={t.stats.year}>
          {[...editions.map(([y]) => y), 'all'].map((y) => <button key={y} type="button" aria-pressed={year === y} className={year === y ? 'on' : ''} onClick={() => pick(y)}>{y === 'all' ? t.stats.allTime : y}</button>)}
        </div>
      )}
      <div className="tiles three">
        <div className="tile"><b className="amber">{inView.length}</b><span>{t.theater.filmsHere}</span></div>
        <div className="tile"><b>{editions.length}</b><span>{t.festival.editions(editions.length)}</span></div>
        <div className="tile"><b>{avg}</b><span>{t.theater.avg}</span></div>
      </div>
      <div className="actions single"><button className="btn" onClick={onLogHere}>{t.theater.logHere}</button></div>
      {films.length === 0 && <p className="sub">{t.theater.empty}</p>}
      {shown.map(([y, list]) => (
        <section key={`${year}-${y}`} className="stack fade-in">
          <h2 className="label">{y} · {t.stats.nFilms(list.length)}</h2>
          {list.map((s) => <Stub key={s.id} screening={s} theaterName={theaters.find((x) => x.id === s.theaterId)?.name} onClick={() => onOpenFilm(s.id)} />)}
        </section>
      ))}
    </div>
  )
}
