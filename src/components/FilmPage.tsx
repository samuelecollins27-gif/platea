import type { Screening, Theater } from '../types'
import { fmtDate, stars, useI18n } from '../i18n'
import { formatLabels, isReRelease } from '../lib/format'
import { useFilmInfo } from '../lib/filmInfo'
import { Poster } from './Poster'
import { SeatView } from './SeatView'
import { SeatMap } from './SeatMap'
import { layoutFor, parseSeat, planFor } from '../lib/seats'

interface Props {
  screening: Screening
  /** every time you saw this film at the cinema */
  others: Screening[]
  theaters: Theater[]
  onBack: () => void
  /** absent for a friend's film (read-only) */
  onEdit?: () => void
  onOpenTheater: (id: string) => void
}

/** A film's page: poster, plot and credits from Wikipedia, and your screenings of it. */
export function FilmPage({ screening: s, others, theaters, onBack, onEdit, onOpenTheater }: Props) {
  const { t } = useI18n()
  const { info, loading } = useFilmInfo(s.title, s.year)
  const theater = (id: string | null) => theaters.find((x) => x.id === id)
  const facts = [s.year, info?.runtime ? `${info.runtime}′` : null, info?.countries.join(', ') || null].filter(Boolean).join(' · ')
  const lbUrl = s.letterboxdUri ?? `https://letterboxd.com/search/${encodeURIComponent(s.title)}/`

  return (
    <div className="stack film">
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <div className="film-head">
        <Poster title={s.title} year={s.year} src={s.poster ?? info?.poster} className="film-poster" />
        <div className="film-titles">
          <h1>{s.title}</h1>
          {facts && <span className="sub">{facts}</span>}
          {info?.directors.length ? <span className="film-dir">{t.film.by(info.directors.join(', '))}</span> : null}
        </div>
      </div>
      <div className="card">
        <span className="label">{t.film.plot}</span>
        {loading ? <p className="sub">{t.film.loading}</p> : info?.summary ? <p className="film-plot">{info.summary}</p> : <p className="sub">{t.film.noInfo}</p>}
        <div className="film-links">
          <a href={lbUrl} target="_blank" rel="noreferrer">Letterboxd</a>
          {info?.wikiUrl && <a href={info.wikiUrl} target="_blank" rel="noreferrer">Wikipedia</a>}
        </div>
      </div>
      {parseSeat(s.seat) && (() => {
        const layout = layoutFor(theater(s.theaterId), s.screen)
        const plan = planFor(s.theaterId, s.screen)
        return (
          <section className="stack tight">
            <h2 className="label">{t.seats.title}</h2>
            <SeatView seat={s.seat!} layout={layout} plan={plan} title={[theater(s.theaterId)?.name, s.screen].filter(Boolean).join(' · ')} />
            <SeatMap layout={layout} plan={plan} seat={s.seat} />
          </section>
        )
      })()}
      <h2 className="label">{others.length > 1 ? t.film.seenTimes(others.length) : t.film.yourScreening}</h2>
      {others.map((o) => {
        const th = theater(o.theaterId)
        return (
          <div key={o.id} className={`card visit${o.id === s.id ? ' on' : ''}`}>
            <div className="visit-top">
              <b>{fmtDate(o.date, t)}</b>
              <span className="stub-stars amber">{stars(o.rating, t)}</span>
            </div>
            <div className="sub">
              {th ? <button className="link inline" onClick={() => onOpenTheater(th.id)}>{th.name}</button> : t.log.notPlaced}
              {[o.screen, o.seat ? `${t.log.seat} ${o.seat}` : null, ...formatLabels(o).map((f) => t.formats[f]), isReRelease(o) ? t.log.reRelease : null].filter(Boolean).map((x) => ` · ${x}`).join('')}
            </div>
            {o.note && <p className="film-note">“{o.note}”</p>}
          </div>
        )
      })}
      {onEdit && <button className="btn ghost" onClick={onEdit}>{t.film.edit}</button>}
    </div>
  )
}
