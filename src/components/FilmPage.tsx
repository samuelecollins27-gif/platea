import type { Screening, Theater } from '../types'
import { fmtDate, stars, useI18n } from '../i18n'
import { formatLabels, isReRelease } from '../lib/format'
import { useFilmInfo } from '../lib/filmInfo'
import { festivalFullName, festivalLabel } from '../lib/festivals'
import { Poster } from './Poster'
import { SeatView } from './SeatView'
import { SeatMap } from './SeatMap'
import { layoutFor, parseSeat, planFor } from '../lib/seats'

interface Props {
  /** the screening this page opened from; absent for a film from a cinema's programme */
  screening?: Screening
  /** title, year and poster when there is no screening (a film on the programme) */
  film?: { title: string; year?: number; poster?: string }
  /** every time you saw this film at the cinema */
  others: Screening[]
  theaters: Theater[]
  onBack: () => void
  /** a film from a friend's diary: the screenings are theirs */
  theirs?: boolean
  /** edits one screening; absent for a friend's film (read-only) */
  onEdit?: (id: string) => void
  onOpenTheater: (id: string) => void
  onOpenFestival: (id: string) => void
  /** tapping one of your screenings opens it */
  onOpenVisit?: (id: string) => void
  /** extra blocks under the plot (showtimes, log button) */
  children?: React.ReactNode
}

/** A film's page: poster, plot and credits from Wikipedia, and your screenings of it. */
export function FilmPage({ screening, film, others, theaters, theirs, onBack, onEdit, onOpenTheater, onOpenFestival, onOpenVisit, children }: Props) {
  const { t } = useI18n()
  const s: Pick<Screening, 'title' | 'year' | 'poster' | 'seat' | 'theaterId' | 'screen' | 'letterboxdUri'> & { id?: string } =
    screening ?? { title: film?.title ?? '', year: film?.year ?? others[0]?.year, poster: film?.poster ?? others[0]?.poster, theaterId: null, letterboxdUri: others[0]?.letterboxdUri }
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
      {children}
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
      {others.length > 0 && <h2 className="label">{others.length > 1 ? (theirs ? t.film.theyTimes : t.film.seenTimes)(others.length) : theirs ? t.film.theirScreening : t.film.yourScreening}</h2>}
      {others.map((o) => {
        const th = theater(o.theaterId)
        return (
          <div key={o.id} className={`card visit${o.id === s.id ? ' on' : ''}${onOpenVisit ? ' tappable' : ''}`} role={onOpenVisit ? 'button' : undefined} tabIndex={onOpenVisit ? 0 : undefined}
            onClick={onOpenVisit ? (e) => { if (!(e.target as HTMLElement).closest('button')) onOpenVisit(o.id) } : undefined}
            onKeyDown={onOpenVisit ? (e) => { if (e.key === 'Enter') onOpenVisit(o.id) } : undefined}>
            <div className="visit-top">
              <b>{fmtDate(o.date, t)}</b>
              <span className="stub-stars amber">{stars(o.rating, t)}</span>
            </div>
            <div className="visit-foot">
              <div className="sub">
                {o.festival && <button className="link inline" title={festivalFullName(o.festival)} onClick={() => onOpenFestival(o.festival!)}>{festivalLabel(o)}</button>}
                {o.festival && th ? ' · ' : null}
                {th ? <button className="link inline" onClick={() => onOpenTheater(th.id)}>{th.name}</button> : o.festival ? null : t.log.notPlaced}
                {[o.screen, o.seat ? `${t.log.seat} ${o.seat}` : null, ...formatLabels(o).map((f) => t.formats[f]), isReRelease(o) ? t.log.reRelease : null].filter(Boolean).map((x) => ` · ${x}`).join('')}
              </div>
              {onEdit && others.length > 1 && <button className="link visit-edit" aria-label={t.film.editOne(fmtDate(o.date, t))} onClick={() => onEdit(o.id)}>{t.film.editShort}</button>}
            </div>
          </div>
        )
      })}
      {onEdit && screening && others.length < 2 && <button className="btn ghost" onClick={() => onEdit(screening.id)}>{t.film.edit}</button>}
    </div>
  )
}
