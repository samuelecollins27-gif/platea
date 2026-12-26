import { useState } from 'react'
import { matches } from '../lib/cinemaSearch'
import { useKept } from '../lib/kept'
import type { Screening, Theater } from '../types'
import { useI18n } from '../i18n'
import { FESTIVALS } from '../lib/festivals'
import { plain, searchNow, type NowFilm } from '../lib/inCinemas'
import { screeningsOf, useAnyFilm } from '../lib/anyFilm'
import { byDistance, usePosition } from '../lib/position'
import { Back } from './Back'
import { FestivalRow, PlaceRow, type RowActions } from './PlaceRow'
import { NowStrip } from './NowStrip'
import { Poster } from './Poster'

interface Props extends RowActions {
  theaters: Theater[]
  screenings: Screening[]
  /** the films in Italian cinemas */
  nowFilms: NowFilm[]
  /** any film, on TMDb */
  onOpenFilm: (film: NowFilm) => void
  /** one of your screenings */
  onOpenSeen: (id: string) => void
  onBack: () => void
}

/** cinemas a search shows before the films, so the films stay in sight */
const FEW = 4

/** One search for everything: films in cinemas, cinemas by name or town, festivals, then any film. */
export function SearchView({ theaters, screenings, nowFilms, onOpenFilm, onOpenSeen, onBack, ...open }: Props) {
  const { t, lang } = useI18n()
  const { from } = usePosition()
  const nearFirst = byDistance(from)
  const been = new Set(screenings.map((s) => s.theaterId))
  const [query, setQuery] = useKept('query', () => '')
  const q = plain(query.trim())
  // coming back from a result, the keyboard stays down
  const [fresh] = useState(() => !query)
  const foundFilms = q ? searchNow(nowFilms, q).slice(0, 12) : []
  const foundCinemas = q ? theaters.filter((x) => matches(q, `${x.name} ${x.city} ${x.area}`)).sort((a, b) => nearFirst(a, b) || Number(been.has(b.id)) - Number(been.has(a.id))).slice(0, 60) : []
  const [allCinemas, setAllCinemas] = useKept('allCinemas', () => '')
  const shownCinemas = allCinemas === q || foundCinemas.length <= FEW + 1 ? foundCinemas : foundCinemas.slice(0, FEW)
  // every other film comes last: it arrives a moment later and must not push down what is already there
  const any = useAnyFilm(query, lang)
  const otherFilms = any.films.filter((f) => !foundFilms.some((x) => x.id === f.id))
  const diaryFilms = q && any.state === 'failed' ? screenings.filter((s, i, all) => matches(q, s.title) && all.findIndex((x) => x.title === s.title && x.year === s.year) === i).slice(0, 12) : []
  const festivals = q ? FESTIVALS.filter((f) => matches(q, `${f.fullName} ${f.city}`)) : []
  const seen = (f: NowFilm) => screeningsOf(screenings, { titles: f.original ? [f.title, f.original] : [f.title], years: [f.year] }).length > 0
  const filmRow = (f: NowFilm, now = false) => (
    <button key={f.id} type="button" className="place film-row" onClick={() => onOpenFilm(f)}>
      <Poster title={f.title} year={f.year} src={f.poster} />
      <span className="place-text">
        <b>{f.title}</b>
        {(f.year || f.original) && <small>{[f.year, f.original].filter(Boolean).join(', ')}</small>}
        {(now || seen(f)) && <small className="film-marks">{now && <b>{t.home.onNow}</b>}{seen(f) && <span>{t.home.seen}</span>}</small>}
      </span>
    </button>
  )

  return (
    <>
      <Back onClick={onBack} />
      <form className="search-head" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}>
        <input className="fld" type="search" enterKeyHint="search" autoComplete="off" autoFocus={fresh} value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={t.home.searchAll} aria-label={t.home.searchAria} />
      </form>
      <div className="found">
        {!q && nowFilms.length > 0 && <NowStrip films={nowFilms} onOpen={onOpenFilm} />}
        {foundFilms.length > 0 && <section><h2>{t.where.now}</h2>{foundFilms.map((f) => filmRow(f))}</section>}
        {foundCinemas.length > 0 && (
          <section>
            <h2>{t.home.allCinemas}</h2>
            {shownCinemas.map((x) => <PlaceRow key={x.id} theater={x} from={from} {...open} />)}
            {shownCinemas.length < foundCinemas.length && <button type="button" className="link" onClick={() => setAllCinemas(q)}>{t.home.moreCinemas(foundCinemas.length - shownCinemas.length)}</button>}
          </section>
        )}
        {festivals.length > 0 && <section><h2>{t.festival.label}</h2>{festivals.map((f) => <FestivalRow key={f.id} festival={f} {...open} />)}</section>}
        {otherFilms.length > 0 && <section><h2>{foundFilms.length ? t.home.moreFilms : t.home.films}</h2>{otherFilms.map((f) => filmRow(f, nowFilms.some((x) => x.id === f.id)))}</section>}
        {diaryFilms.length > 0 && (
          <section>
            <h2>{t.home.seenFilms}</h2>
            {diaryFilms.map((s) => (
              <button key={s.id} type="button" className="place film-row" onClick={() => onOpenSeen(s.id)}>
                <Poster title={s.title} year={s.year} src={s.poster} />
                <span className="place-text"><b>{s.title}</b>{s.year && <small>{s.year}</small>}</span>
              </button>
            ))}
          </section>
        )}
        {any.state === 'searching' && !otherFilms.length && <p className="sub" role="status">{t.home.searching}</p>}
        {any.state === 'failed' && <p className="sub" role="status">{t.home.noFilms} <button type="button" className="link inline" onClick={any.retry}>{t.home.retry}</button></p>}
        {!!q && (any.state === 'done' || any.state === 'idle') && !foundFilms.length && !foundCinemas.length && !festivals.length && !otherFilms.length && (
          <p className="sub">{any.state === 'done' ? t.home.noMatch : t.home.noMatchHere}</p>
        )}
      </div>
    </>
  )
}
