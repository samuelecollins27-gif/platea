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

/** A festival's page: your films there, edition by edition. */
export function FestivalPage({ id, films, theaters, onBack, onOpenFilm, onLogHere }: Props) {
  const { t } = useI18n()
  const place = festivalPlace(id)
  const editions = byEdition(films)
  const rated = films.filter((s) => s.rating)
  const avg = rated.length ? fmtDecimal(rated.reduce((a, s) => a + s.rating!, 0) / rated.length, t) : '–'
  return (
    <div className="stack theater">
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <Hero theater={place}>
        <span className="hero-facts">{t.festival.kind}</span>
        <h1>{place.name}</h1>
        {place.city && <span className="hero-address">{place.city}</span>}
      </Hero>
      <div className="tiles three">
        <div className="tile"><b className="amber">{films.length}</b><span>{t.theater.filmsHere}</span></div>
        <div className="tile"><b>{editions.length}</b><span>{t.festival.editions(editions.length)}</span></div>
        <div className="tile"><b>{avg}</b><span>{t.theater.avg}</span></div>
      </div>
      <div className="actions single"><button className="btn" onClick={onLogHere}>{t.theater.logHere}</button></div>
      {films.length === 0 && <p className="sub">{t.theater.empty}</p>}
      {editions.map(([year, list]) => (
        <section key={year} className="stack">
          <h2 className="label">{year} · {t.stats.nFilms(list.length)}</h2>
          {list.map((s) => <Stub key={s.id} screening={s} theaterName={theaters.find((x) => x.id === s.theaterId)?.name} onClick={() => onOpenFilm(s.id)} />)}
        </section>
      ))}
    </div>
  )
}
