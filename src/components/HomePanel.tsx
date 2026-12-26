import { useState } from 'react'
import { areaOf, isAbroad } from '../lib/abroad'
import { findCinemas, matches } from '../lib/cinemaSearch'
import { useKept } from '../lib/kept'
import type { Screening, Theater } from '../types'
import { fmtDate, useI18n } from '../i18n'
import { CinemaStamp } from './CinemaStamp'
import { FESTIVALS, festivalFullName, festivalKey, festivalPlace, HOW_MANY_MORE, isPlaced, searchFestivals } from '../lib/festivals'
import { tagsAreNew, tagsAreRead } from '../lib/letterboxd'
import { km } from '../lib/distance'
import { plain, searchNow, type NowFilm } from '../lib/inCinemas'
import { screeningsOf, useAnyFilm } from '../lib/anyFilm'
import { byDistance, usePosition } from '../lib/position'
import { NearButton } from './NearButton'
import { NowStrip } from './NowStrip'
import { Poster } from './Poster'

interface Props {
  theaters: Theater[]
  screenings: Screening[]
  /** the films in Italian cinemas */
  nowFilms: NowFilm[]
  /** any film, on TMDb */
  onOpenFilm: (film: NowFilm) => void
  /** one of your screenings */
  onOpenSeen: (id: string) => void
  onOpenTheater: (id: string) => void
  /** pointer over a cinema card (null when it leaves): highlights its pin */
  onHover: (id: string | null) => void
  onOpenFestival: (id: string) => void
  onGoImport: () => void
  onGoPile: () => void
  onGoLog: () => void
}

/** cinemas a search shows before the films, so the films stay in sight */
const FEW = 4

export function HomePanel(p: Props) {
  const { t, lang } = useI18n()
  const { from, status } = usePosition()
  const nearFirst = byDistance(from)
  /** lists put in a new order come in softly instead of jumping */
  const orderKey = from ? `${from.lat},${from.lon}` : ''
  const byTheater = new Map<string, Screening[]>()
  for (const s of p.screenings) if (s.theaterId) byTheater.set(s.theaterId, [...(byTheater.get(s.theaterId) ?? []), s])
  for (const list of byTheater.values()) list.sort((a, b) => b.date.localeCompare(a.date))
  const unplaced = p.screenings.filter((s) => !isPlaced(s)).length
  const placed = p.screenings.length - unplaced
  const visited = p.theaters.filter((x) => byTheater.has(x.id)).sort((a, b) => nearFirst(a, b) || byTheater.get(b.id)!.length - byTheater.get(a.id)!.length)
  const festivals = new Map<string, Screening[]>()
  for (const s of p.screenings) if (s.festival) festivals.set(s.festival, [...(festivals.get(s.festival) ?? []), s])
  const [reimport, setReimport] = useState(tagsAreNew)
  const [query, setQuery] = useKept('query', () => '')
  const q = plain(query.trim())
  // the list shows the nearest cinemas or, without a position, Brescia and the hand-picked ones; the others come up in the search
  const notYetAll = p.theaters.filter((x) => !byTheater.has(x.id)).sort(nearFirst)
  const near = (x: Theater) => x.city === 'Brescia' || x.custom || x.listed
  const notYet = from ? notYetAll.filter((x, i) => i < 12 || x.custom) : notYetAll.filter(near)
  const foundFilms = q ? searchNow(p.nowFilms, q).slice(0, 12) : []
  const foundCinemas = findCinemas([...visited, ...notYetAll], query, (a, b) => nearFirst(a, b) || (from ? 0 : (byTheater.get(b.id)?.length ?? 0) - (byTheater.get(a.id)?.length ?? 0)))
  const [allCinemas, setAllCinemas] = useKept('allCinemas', () => '')
  const shownCinemas = allCinemas === q || foundCinemas.length <= FEW + 1 ? foundCinemas : foundCinemas.slice(0, FEW)
  // every other film comes last: it arrives a moment later and must not push down what is already there
  const any = useAnyFilm(query, lang)
  const otherFilms = any.films.filter((f) => !foundFilms.some((x) => x.id === f.id))
  const diaryFilms = q && any.state === 'failed' ? p.screenings.filter((s, i, all) => matches(q, s.title) && all.findIndex((x) => x.title === s.title && x.year === s.year) === i).slice(0, 12) : []
  const elsewhere = notYetAll.length - notYet.length
  const otherFestivals = q ? searchFestivals(q).slice(0, 40) : FESTIVALS.filter((f) => !festivals.has(f.id))
  const away = (x: Theater) => (from ? `, ${t.where.km(km(from, x))}` : '')
  /** the first list of cinemas, with the button that orders them all by distance */
  const nearHead = (label: string) => (
    <div>
      <div className="near-head"><h2 className="label">{label}</h2><NearButton /></div>
      {status === 'failed' && <p className="sub small" role="status">{t.where.noPosition}</p>}
    </div>
  )
  const [films, filmsWord, cinemas, cinemasWord] = t.home.summary(placed, visited.length, p.theaters.length)

  const cinemaRow = (x: Theater) => (
    <button key={x.id} className="row quiet" onClick={() => p.onOpenTheater(x.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && p.onHover(x.id)} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(x.id)} onBlur={() => p.onHover(null)}>
      <CinemaStamp theater={x} visited={byTheater.has(x.id)} />
      <span className="row-text">
        <span className="row-title">{x.name}</span>
        <span className="row-sub">{x.city !== 'Brescia' && !isAbroad(x) && x.area === x.city && x.address ? `${x.address}, ` : ''}{areaOf(x, lang)}{x.seasonal ? `, ${t.summerOnly}` : ''}{x.closed ? `, ${t.closedSince(x.closed)}` : ''}{away(x)}</span>
      </span>
    </button>
  )
  const festivalRow = (f: (typeof FESTIVALS)[number]) => (
    <button key={f.id} className="row quiet" onClick={() => p.onOpenFestival(f.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && p.onHover(festivalKey(f.id))} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(festivalKey(f.id))} onBlur={() => p.onHover(null)}>
      <CinemaStamp theater={festivalPlace(f.id)} visited={false} />
      <span className="row-text">
        <span className="row-title">{f.fullName}</span>
        {f.city && <span className="row-sub">{f.city}</span>}
      </span>
    </button>
  )
  const filmRow = (f: NowFilm, now = false) => (
    <button key={f.id} type="button" className="row quiet film-row" onClick={() => p.onOpenFilm(f)}>
      <Poster title={f.title} year={f.year} src={f.poster} className="sm" />
      <span className="row-text">
        <span className="row-title">{f.title}</span>
        {(f.year || f.original) && <span className="row-sub">{[f.year, f.original].filter(Boolean).join(', ')}</span>}
        {(now || seen(f)) && <span className="row-sub film-marks">{now && <b>{t.home.onNow}</b>}{seen(f) && <span>{t.home.seen}</span>}</span>}
      </span>
    </button>
  )
  const seen = (f: NowFilm) => screeningsOf(p.screenings, { titles: f.original ? [f.title, f.original] : [f.title], years: [f.year] }).length > 0
  // one search for everything: films in cinemas, cinemas by name or town, festivals, then any film
  const search = (
    <input className="fld search home-search" type="search" enterKeyHint="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)}
      onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'start', behavior: 'smooth' })}
      placeholder={t.home.searchAll} aria-label={t.home.searchAria} />
  )
  const strip = p.nowFilms.length > 0 && <NowStrip films={p.nowFilms} onOpen={p.onOpenFilm} />
  if (q) return (
    <div className="stack home-found">
      {search}
      {foundFilms.length > 0 && <h2 className="label">{t.where.now}</h2>}
      {foundFilms.map((f) => filmRow(f))}
      {foundCinemas.length > 0 && <h2 className="label">{t.home.allCinemas}</h2>}
      {shownCinemas.map(cinemaRow)}
      {shownCinemas.length < foundCinemas.length && <button type="button" className="link" onClick={() => setAllCinemas(q)}>{t.home.moreCinemas(foundCinemas.length - shownCinemas.length)}</button>}
      {otherFestivals.length > 0 && <h2 className="label">{t.festival.label}</h2>}
      {otherFestivals.map(festivalRow)}
      {otherFilms.length > 0 && <h2 className="label">{foundFilms.length ? t.home.moreFilms : t.home.films}</h2>}
      {otherFilms.map((f) => filmRow(f, p.nowFilms.some((x) => x.id === f.id)))}
      {diaryFilms.length > 0 && <h2 className="label">{t.home.seenFilms}</h2>}
      {diaryFilms.map((s) => (
        <button key={s.id} type="button" className="row quiet film-row" onClick={() => p.onOpenSeen(s.id)}>
          <Poster title={s.title} year={s.year} src={s.poster} className="sm" />
          <span className="row-text"><span className="row-title">{s.title}</span>{s.year && <span className="row-sub">{s.year}</span>}</span>
        </button>
      ))}
      {any.state === 'searching' && !otherFilms.length && <p className="empty-search" role="status">{t.home.searching}</p>}
      {any.state === 'failed' && <p className="empty-search" role="status">{t.home.noFilms} <button type="button" className="link" onClick={any.retry}>{t.home.retry}</button></p>}
      {(any.state === 'done' || any.state === 'idle') && !foundFilms.length && !foundCinemas.length && !otherFestivals.length && !otherFilms.length && (
        <p className="empty-search">{any.state === 'done' ? t.home.noMatch : t.home.noMatchHere} <button type="button" className="link" onClick={() => setQuery('')}>{t.home.clearSearch}</button></p>
      )}
    </div>
  )

  return (
    <div className="stack">
      {search}
      {p.screenings.length > 0 && strip}
      {p.screenings.length === 0 ? (
        <div className="welcome">
          <h1>{t.home.welcomeTitle}</h1>
          <p className="sub">{t.home.welcomeText}</p>
          <button className="btn big" onClick={p.onGoImport}>{t.home.importCta}</button>
          <button className="btn ghost" onClick={p.onGoLog}>{t.home.logCta}</button>
        </div>
      ) : (
        <p className="summary"><b>{films}</b> {filmsWord} <b>{cinemas}</b> {cinemasWord}{festivals.size > 0 && <> {t.festival.and} <b>{festivals.size}</b> {t.festival.count(festivals.size)}</>}</p>
      )}

      {p.screenings.length === 0 && strip}

      {unplaced > 0 && (
        <button className="banner" onClick={p.onGoPile}>
          {t.home.waiting(unplaced)} <b>{t.home.placeThem(unplaced)}</b>
        </button>
      )}

      {reimport && p.screenings.some((s) => s.source === 'letterboxd') && (
        <div className="banner reimport">
          <button type="button" onClick={p.onGoImport}>{t.home.reimport} <b>{t.home.reimportCta}</b></button>
          <button type="button" className="reimport-x" aria-label={t.map.close} onClick={() => { tagsAreRead(); setReimport(false) }}>✕</button>
        </div>
      )}

      {visited.length > 0 && nearHead(t.home.yours)}
      {visited.length > 0 && <div key={`yours ${orderKey}`} className="stack fade-in">{visited.map((x) => (
        <button key={x.id} className="row" onClick={() => p.onOpenTheater(x.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && p.onHover(x.id)} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(x.id)} onBlur={() => p.onHover(null)}>
          <CinemaStamp theater={x} visited />
          <span className="row-text">
            <span className="row-title">{x.name}</span>
            <span className="row-sub">{t.home.lastVisit(areaOf(x, lang), fmtDate(byTheater.get(x.id)![0].date, t))}{away(x)}</span>
          </span>
          <span className="row-count" aria-label={t.theater.filmsHere}>{byTheater.get(x.id)!.length}</span>
        </button>
      ))}</div>}

      {festivals.size > 0 && <h2 className="label">{t.festival.yours}</h2>}
      {[...festivals].sort((a, b) => b[1].length - a[1].length).map(([id, films]) => (
        <button key={id} className="row" onClick={() => p.onOpenFestival(id)} onPointerEnter={(e) => e.pointerType === 'mouse' && p.onHover(festivalKey(id))} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(festivalKey(id))} onBlur={() => p.onHover(null)}>
          <CinemaStamp theater={festivalPlace(id)} visited />
          <span className="row-text">
            <span className="row-title">{festivalFullName(id)}</span>
            <span className="row-sub">{[...new Set(films.map((s) => s.date.slice(0, 4)))].sort().join(', ')}</span>
          </span>
          <span className="row-count" aria-label={t.theater.filmsHere}>{films.length}</span>
        </button>
      ))}

      {visited.length ? <h2 className="label">{t.home.notYet}</h2> : nearHead(t.home.allCinemas)}
      <div key={`others ${orderKey}`} className="stack fade-in">{notYet.map(cinemaRow)}</div>
      {elsewhere > 0 && <p className="sub">{t.home.elsewhere(elsewhere)}</p>}
      {otherFestivals.length > 0 && <h2 className="label">{festivals.size ? t.festival.notYet : t.festival.label}</h2>}
      {otherFestivals.map(festivalRow)}
      <p className="sub">{t.festival.more(HOW_MANY_MORE)}</p>
    </div>
  )
}
