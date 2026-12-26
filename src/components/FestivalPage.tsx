import { useKept } from '../lib/kept'
import type { Screening, Theater } from '../types'
import { fmtDecimal, useI18n } from '../i18n'
import { byEdition, festivalPlace } from '../lib/festivals'
import { Back } from './Back'
import { FilmGrid } from './FilmGrid'
import { Hero } from './Hero'

interface Props {
  id: string
  /** every film seen at this festival */
  films: Screening[]
  theaters: Theater[]
  onBack: () => void
  onOpenFilm: (id: string) => void
  onLogHere: () => void
}

/** A festival's page: your films there, one edition at a time (the newest first) or all together. */
export function FestivalPage({ id, films, theaters, onBack, onOpenFilm, onLogHere }: Props) {
  const { t } = useI18n()
  const place = festivalPlace(id)
  const editions = byEdition(films)
  // coming back from a film finds the same edition; opened afresh it starts from the newest
  const [picked, pick] = useKept<string | undefined>('edition', () => editions[0]?.[0])
  // the picked edition may have lost its last film meanwhile
  const year = picked === 'all' || editions.some(([y]) => y === picked) ? picked : editions[0]?.[0]
  const shown = year === 'all' ? editions : editions.filter(([y]) => y === year)
  // the totals follow the edition picked
  const inView = shown.flatMap(([, list]) => list)
  const rated = inView.filter((s) => s.rating)
  const about = [t.stats.nFilms(inView.length), editions.length > 1 && year === 'all' ? `${editions.length} ${t.festival.editions(editions.length)}` : null, rated.length ? t.theater.avg(fmtDecimal(rated.reduce((a, s) => a + s.rating!, 0) / rated.length, t)) : null].filter(Boolean).join(', ')
  return (
    <>
      <Back onClick={onBack} />
      <div className="venue">
        <Hero theater={place}><h1 className="sign">{place.name}</h1></Hero>
        <p className="venue-about">{place.city ? `${place.city}. ` : ''}{films.length > 0 && `${about}.`}</p>
        <div className="venue-actions"><button type="button" className="btn" onClick={onLogHere}>{t.theater.logHere}</button></div>
        {editions.length > 1 && (
          <div className="year-pills" role="group" aria-label={t.stats.year}>
            {[...editions.map(([y]) => y), 'all'].map((y) => <button key={y} type="button" aria-pressed={year === y} className={year === y ? 'on' : ''} onClick={() => pick(y)}>{y === 'all' ? t.stats.allTime : y}</button>)}
          </div>
        )}
        {films.length === 0 && <p className="sub">{t.theater.empty}</p>}
        {shown.map(([y, list]) => (
          <section key={`${year}-${y}`} className="fade-in">
            <h2>{y} <small>{t.stats.nFilms(list.length)}</small></h2>
            <FilmGrid films={list} short onOpen={onOpenFilm} place={(s) => theaters.find((x) => x.id === s.theaterId)?.name ?? s.screen ?? ''} />
          </section>
        ))}
      </div>
    </>
  )
}
