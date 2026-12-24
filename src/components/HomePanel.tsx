import { useState } from 'react'
import { useKept } from '../lib/kept'
import type { Screening, Theater } from '../types'
import { fmtDate, useI18n } from '../i18n'
import { CinemaStamp } from './CinemaStamp'
import { FESTIVALS, festivalFullName, festivalKey, festivalPlace, isPlaced } from '../lib/festivals'
import { tagsAreNew, tagsAreRead } from '../lib/letterboxd'
import { todayISO } from '../lib/format'
import type { Showtimes } from '../lib/showtimes'

interface Props {
  theaters: Theater[]
  screenings: Screening[]
  showtimes: Showtimes | null
  onOpenTheater: (id: string) => void
  /** pointer over a cinema card (null when it leaves): highlights its pin */
  onHover: (id: string | null) => void
  onOpenFestival: (id: string) => void
  onGoImport: () => void
  onGoPile: () => void
  onGoLog: () => void
}

export function HomePanel(p: Props) {
  const { t } = useI18n()
  const byTheater = new Map<string, Screening[]>()
  for (const s of p.screenings) if (s.theaterId) byTheater.set(s.theaterId, [...(byTheater.get(s.theaterId) ?? []), s])
  for (const list of byTheater.values()) list.sort((a, b) => b.date.localeCompare(a.date))
  const unplaced = p.screenings.filter((s) => !isPlaced(s)).length
  const placed = p.screenings.length - unplaced
  const visited = p.theaters.filter((x) => byTheater.has(x.id)).sort((a, b) => byTheater.get(b.id)!.length - byTheater.get(a.id)!.length)
  const festivals = new Map<string, Screening[]>()
  for (const s of p.screenings) if (s.festival) festivals.set(s.festival, [...(festivals.get(s.festival) ?? []), s])
  const [reimport, setReimport] = useState(tagsAreNew)
  const [query, setQuery] = useKept('query', () => '')
  const q = fold(query.trim())
  // the list shows Brescia and the hand-picked cinemas; the main ones of each province come up in the search
  const notYetAll = p.theaters.filter((x) => !byTheater.has(x.id))
  const near = (x: Theater) => x.city === 'Brescia' || x.custom || x.listed
  const notYet = q
    ? notYetAll.filter((x) => fold(`${x.name} ${x.city} ${x.area}`).includes(q)).slice(0, 60)
    : notYetAll.filter(near)
  const elsewhere = notYetAll.length - notYetAll.filter(near).length
  const otherFestivals = FESTIVALS.filter((f) => !festivals.has(f.id) && (!q || fold(`${f.fullName} ${f.city}`).includes(q)))
  const today = todayISO()
  const onToday = (id: string) => p.showtimes?.cinemas[id]?.films.filter((f) => f.shows.some((s) => s.d === today)).length ?? 0
  const nowOn = (id: string) => { const n = onToday(id); return n ? <span className="now-on">{t.prog.nowOn(n)}</span> : null }
  const [films, filmsWord, cinemas, cinemasWord] = t.home.summary(placed, visited.length, p.theaters.length)

  return (
    <div className="stack">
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

      {visited.length > 0 && <h2 className="label">{t.home.yours}</h2>}
      {visited.map((x) => (
        <button key={x.id} className="row" onClick={() => p.onOpenTheater(x.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && p.onHover(x.id)} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(x.id)} onBlur={() => p.onHover(null)}>
          <CinemaStamp theater={x} visited />
          <span className="row-text">
            <span className="row-title">{x.name}</span>
            <span className="row-sub">{t.home.lastVisit(x.area, fmtDate(byTheater.get(x.id)![0].date, t))}</span>
            {nowOn(x.id)}
          </span>
          <span className="row-count" aria-label={t.theater.filmsHere}>{byTheater.get(x.id)!.length}</span>
        </button>
      ))}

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

      <h2 className="label">{q ? t.home.found(notYet.length + otherFestivals.length) : visited.length ? t.home.notYet : t.home.allCinemas}</h2>
      <input className="fld search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={elsewhere ? t.home.searchCinemas(elsewhere) : t.home.searchBrescia} aria-label={t.home.searchAria} />
      {notYet.map((x) => (
        <button key={x.id} className="row quiet" onClick={() => p.onOpenTheater(x.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && p.onHover(x.id)} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(x.id)} onBlur={() => p.onHover(null)}>
          <CinemaStamp theater={x} visited={false} />
          <span className="row-text">
            <span className="row-title">{x.name}</span>
            <span className="row-sub">{x.city !== 'Brescia' && x.area === x.city ? x.address + ', ' : ''}{x.area}{x.seasonal ? `, ${t.summerOnly}` : ''}{x.closed ? `, ${t.closedSince(x.closed)}` : ''}</span>
            {nowOn(x.id)}
          </span>
        </button>
      ))}
      {otherFestivals.length > 0 && <h2 className="label">{festivals.size ? t.festival.notYet : t.festival.label}</h2>}
      {otherFestivals.map((f) => (
        <button key={f.id} className="row quiet" onClick={() => p.onOpenFestival(f.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && p.onHover(festivalKey(f.id))} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(festivalKey(f.id))} onBlur={() => p.onHover(null)}>
          <CinemaStamp theater={festivalPlace(f.id)} visited={false} />
          <span className="row-text">
            <span className="row-title">{f.fullName}</span>
            {f.city && <span className="row-sub">{f.city}</span>}
          </span>
        </button>
      ))}
      {q && notYet.length === 0 && otherFestivals.length === 0 && (
        <p className="empty-search">{t.home.noMatch} <button type="button" className="link" onClick={() => setQuery('')}>{t.home.clearSearch}</button></p>
      )}
    </div>
  )
}

/** lower case without accents, for searching */
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

