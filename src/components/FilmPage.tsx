import type { Screening, Theater } from '../types'
import { fmtDate, useI18n } from '../i18n'
import { useFilmInfo, useFilmPlot } from '../lib/filmInfo'
import type { InItaly } from '../lib/anyFilm'
import { usePoster } from '../lib/posters'
import type { Friend } from '../lib/friends'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'
import { FilmTicket } from './FilmTicket'
import { FilmPlot } from './FilmPlot'
import { SeatView } from './SeatView'
import { SeatMap } from './SeatMap'
import { layoutFor, placeSeat } from '../lib/seats'

interface Props {
  /** the screening this page opened from; absent for a film in cinemas you haven't logged */
  screening?: Screening
  /** title, year and poster when there is no screening (a film in cinemas now) */
  film?: { title: string; year?: number; poster?: string }
  /** every time you saw this film at the cinema */
  others: Screening[]
  theaters: Theater[]
  onBack: () => void
  /** a film from a friend's diary: the screenings are theirs */
  theirs?: boolean
  /** edits one screening; absent for a friend's film (read-only) */
  onEdit?: (id: string) => void
  /** rates one screening from its ticket; absent where the page is read-only */
  onRate?: (id: string, rating: number | undefined) => void
  /** your friends, to show who you saw it with; absent for a friend's film */
  friends?: Friend[]
  /** your account, to say "with you" on a friend's film they tagged you on */
  me?: string | null
  onOpenFriend?: (id: string, username: string) => void
  onOpenTheater: (id: string) => void
  onOpenFestival: (id: string) => void
  /** tapping one of your screenings opens it */
  onOpenVisit?: (id: string) => void
  /** whether it is in Italian cinemas; absent when the page is about a screening */
  inItaly?: InItaly
  /** extra blocks above the plot (the log button) */
  children?: React.ReactNode
}

/** Whether the film is in Italian cinemas, as far as TMDb knows. */
function InCinemas({ at }: { at: InItaly }) {
  const { t } = useI18n()
  const day = 'day' in at && at.day ? fmtDate(at.day, t) : ''
  const w = t.film.italy
  return (
    <p className={`film-italy ${at.is}`} role="status">
      <b>{at.is === 'soon' ? w.soon(day) : w[at.is]}</b>
      {(at.is === 'now' || at.is === 'no') && day && <span>{w.out(day)}</span>}
      {at.is === 'no' && <span>{w.maybe}</span>}
    </p>
  )
}

/** A film's page: poster and credits, a ticket for each of your screenings, then the plot. */
export function FilmPage({ screening, film, others, theaters, theirs, friends, me, onOpenFriend, onBack, onEdit, onRate, onOpenTheater, onOpenFestival, onOpenVisit, inItaly, children }: Props) {
  const { t } = useI18n()
  const name = useFilmName()
  const s: Pick<Screening, 'title' | 'year' | 'poster' | 'seat' | 'theaterId' | 'screen' | 'letterboxdUri'> & { id?: string } =
    screening ?? { title: film?.title ?? '', year: film?.year ?? others[0]?.year, poster: film?.poster ?? others[0]?.poster, theaterId: null, letterboxdUri: others[0]?.letterboxdUri }
  const { info, loading } = useFilmInfo(s.title, s.year)
  const plot = useFilmPlot(s.title, s.year)
  const poster = s.poster ?? info?.poster
  const glow = usePoster(s.title, s.year, poster, true)
  const theater = (id: string | null) => theaters.find((x) => x.id === id)
  const facts = [s.year, info?.runtime ? `${info.runtime} min` : null, info?.countries.join(', ') || null].filter(Boolean).join(', ')
  const lbUrl = s.letterboxdUri ?? `https://letterboxd.com/search/${encodeURIComponent(s.title)}/`

  return (
    <div className="stack film">
      {glow && <div className="film-glow" aria-hidden="true"><img src={glow} alt="" referrerPolicy="no-referrer" /></div>}
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <div className="film-head">
        <Poster title={s.title} year={s.year} src={poster} className="film-poster" />
        <div className="film-titles">
          <h1>{name(s)}</h1>
          {facts && <span className="sub">{facts}</span>}
          {info?.directors.length ? <span className="film-dir">{t.film.by(info.directors.join(', '))}</span> : null}
        </div>
      </div>
      {inItaly && <InCinemas at={inItaly} />}
      {(theirs ? others.length > 0 : others.length > 1) && <h2 className="label">{others.length > 1 ? (theirs ? t.film.theyTimes : t.film.seenTimes)(others.length) : t.film.theirScreening}</h2>}
      {others.map((o) => (
        <FilmTicket key={o.id} screening={o} theater={theater(o.theaterId)} current={others.length > 1 && o.id === s.id}
          me={me} friends={friends} onOpenFriend={onOpenFriend} onOpen={onOpenVisit} onEdit={others.length > 1 ? onEdit : undefined} onRate={onRate} onOpenTheater={onOpenTheater} onOpenFestival={onOpenFestival} />
      ))}
      {onEdit && screening && others.length < 2 && <button className="link film-edit" onClick={() => onEdit(screening.id)}>{t.film.edit}</button>}
      {children}
      {/* a Wikipedia summary only when TMDb has no plot: it is mostly about how the film was made */}
      {plot ? <FilmPlot text={plot.text} /> : plot === undefined || loading ? <p className="sub film-wait">{t.film.loading}</p> : info?.summary ? <FilmPlot text={info.summary} /> : <p className="sub">{t.film.noInfo}</p>}
      {/* only in a hall you drew: without its seating, the place of a seat would be made up (the ticket has its name) */}
      {(() => {
        const layout = layoutFor(theater(s.theaterId), s.screen)
        return layout && placeSeat(s.seat, layout) && (
          <details className="film-seat">
            <summary><span>{theirs ? t.seats.titleTheirs : t.seats.title}</span><span>{t.seats.seat(s.seat!)}</span></summary>
            <SeatView seat={s.seat!} layout={layout} title={[theater(s.theaterId)?.name, s.screen].filter(Boolean).join(' · ')} />
            <SeatMap layout={layout} seat={s.seat} />
          </details>
        )
      })()}
      <div className="film-links">
        <a href={lbUrl} target="_blank" rel="noreferrer">Letterboxd</a>
        {info?.wikiUrl && <a href={info.wikiUrl} target="_blank" rel="noreferrer">Wikipedia</a>}
        {plot && <a href={plot.url} target="_blank" rel="noreferrer">TMDB</a>}
      </div>
    </div>
  )
}
