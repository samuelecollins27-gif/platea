import { useState, type ReactNode } from 'react'
import { useKept } from '../lib/kept'
import type { Screening, Theater } from '../types'
import { fmtDay, useI18n } from '../i18n'
import { areaOf } from '../lib/abroad'
import { FESTIVALS, festivalFullName, festivalKey, HOW_MANY_MORE, isPlaced } from '../lib/festivals'
import { tagsAreNew, tagsAreRead } from '../lib/letterboxd'
import { isYearOnly } from '../lib/format'
import { km } from '../lib/distance'
import type { NowFilm } from '../lib/inCinemas'
import { byDistance, usePosition } from '../lib/position'
import { NearButton } from './NearButton'
import { NowStrip } from './NowStrip'
import { FestivalRow, hoverPin, PlaceRow, type RowActions } from './PlaceRow'
import { Shelf } from './Shelf'

interface Props extends RowActions {
  theaters: Theater[]
  screenings: Screening[]
  /** the films in Italian cinemas */
  nowFilms: NowFilm[]
  /** any film, on TMDb */
  onOpenFilm: (film: NowFilm) => void
  /** one of your screenings */
  onOpenSeen: (id: string) => void
  onSearch: () => void
  onGoImport: () => void
  onGoPile: () => void
  onGoLog: () => void
}

/** cinemas shown with their posters before the others are asked for */
const FEW = 8

/** A place where you've been: its name like a sign, and the posters of what you saw there. */
function Visited({ id, name, sub, films, big, onOpen, onOpenSeen, onHover }: { id: string; name: string; sub: ReactNode; films: Screening[]; big?: boolean; onOpen: () => void; onOpenSeen: (id: string) => void; onHover: RowActions['onHover'] }) {
  const { t } = useI18n()
  return (
    <section className={`visited${big ? ' first' : ''}`} {...hoverPin(id, onHover)}>
      <button type="button" className="visited-head" onClick={onOpen}>
        <span className="visited-name"><b className="sign">{name}</b><span>{t.stats.nFilms(films.length)}</span></span>
        <small>{sub}</small>
      </button>
      <Shelf id={id} films={films} big={big} onOpen={onOpenSeen} onAll={onOpen} allLabel={name} />
    </section>
  )
}

/** The Cinema tab: every cinema you've been to with its films, what is on now, then the places still to visit. */
export function HomePanel({ theaters, screenings, nowFilms, onOpenFilm, onOpenSeen, onSearch, onGoImport, onGoPile, onGoLog, ...open }: Props) {
  const { t, lang } = useI18n()
  const { from, status } = usePosition()
  const nearFirst = byDistance(from)
  /** lists put in a new order come in softly instead of jumping */
  const orderKey = from ? `${from.lat},${from.lon}` : ''
  const byTheater = new Map<string, Screening[]>()
  const byFestival = new Map<string, Screening[]>()
  for (const s of [...screenings].sort((a, b) => b.date.localeCompare(a.date))) {
    if (s.theaterId) byTheater.set(s.theaterId, [...(byTheater.get(s.theaterId) ?? []), s])
    if (s.festival) byFestival.set(s.festival, [...(byFestival.get(s.festival) ?? []), s])
  }
  const unplaced = screenings.filter((s) => !isPlaced(s)).length
  const visited = theaters.filter((x) => byTheater.has(x.id)).sort((a, b) => nearFirst(a, b) || byTheater.get(b.id)!.length - byTheater.get(a.id)!.length)
  const festivals = [...byFestival].sort((a, b) => b[1].length - a[1].length)
  const [reimport, setReimport] = useState(tagsAreNew)
  const [allVisited, setAllVisited] = useKept('allVisited', () => false)
  const shown = allVisited || visited.length <= FEW + 1 ? visited : visited.slice(0, FEW)
  // the list shows the nearest cinemas or, without a position, Brescia and the hand-picked ones; the others come up in the search
  const notYetAll = theaters.filter((x) => !byTheater.has(x.id)).sort(nearFirst)
  const notYet = from ? notYetAll.filter((x, i) => i < 12 || x.custom) : notYetAll.filter((x) => x.city === 'Brescia' || x.custom || x.listed)
  const elsewhere = notYetAll.length - notYet.length
  const otherFestivals = FESTIVALS.filter((f) => !byFestival.has(f.id))
  const thisYear = String(new Date().getFullYear())
  const lastTime = (s: Screening) => t.home.lastVisit(isYearOnly(s.date) ? s.date : fmtDay(s.date, t, s.date.startsWith(thisYear)), isYearOnly(s.date))
  const away = (x: Theater) => (from ? `${t.where.km(km(from, x))}, ` : '')
  const noPosition = status === 'failed' && <p className="sub" role="status">{t.where.noPosition}</p>
  const strip = nowFilms.length > 0 && <NowStrip films={nowFilms} onOpen={onOpenFilm} />

  return (
    <div className="home">
      {unplaced > 0 && <button type="button" className="banner" onClick={onGoPile}>{t.home.waiting(unplaced)} <b>{t.home.placeThem(unplaced)}</b></button>}
      {reimport && screenings.some((s) => s.source === 'letterboxd') && (
        <div className="banner reimport">
          <button type="button" onClick={onGoImport}>{t.home.reimport} <b>{t.home.reimportCta}</b></button>
          <button type="button" className="reimport-x" aria-label={t.map.close} onClick={() => { tagsAreRead(); setReimport(false) }}>✕</button>
        </div>
      )}

      {screenings.length === 0 && (
        <section className="empty">
          <h1>{t.home.welcomeTitle}</h1>
          <p>{t.home.welcomeText}</p>
          <button type="button" className="btn" onClick={onGoLog}>{t.home.logCta}</button>
          <button type="button" className="link" onClick={onGoImport}>{t.home.importCta}</button>
        </section>
      )}

      {visited.length > 0 && (
        <>
          <div className="home-sum"><h1>{t.home.summary(screenings.length - unplaced, visited.length, festivals.length)}</h1><NearButton /></div>
          {noPosition}
          <div key={`yours ${orderKey}`} className="fade-in">
            {shown.map((x, i) => (
              <Visited key={x.id} id={x.id} name={x.name} films={byTheater.get(x.id)!} big={i === 0} sub={<>{away(x)}{areaOf(x, lang)}, {lastTime(byTheater.get(x.id)![0])}</>}
                onOpen={() => open.onOpenTheater(x.id)} onOpenSeen={onOpenSeen} onHover={open.onHover} />
            ))}
          </div>
          {shown.length < visited.length && <button type="button" className="link more" onClick={() => setAllVisited(true)}>{t.home.moreCinemas(visited.length - shown.length)}</button>}
        </>
      )}

      {strip}

      {festivals.length > 0 && (
        <section>
          <h2>{t.festival.yours}</h2>
          {festivals.map(([id, films]) => (
            <Visited key={id} id={festivalKey(id)} name={festivalFullName(id)} films={films} sub={[...new Set(films.map((s) => s.date.slice(0, 4)))].sort().join(', ')}
              onOpen={() => open.onOpenFestival(id)} onOpenSeen={onOpenSeen} onHover={open.onHover} />
          ))}
        </section>
      )}

      <section>
        <div className="home-sum"><h2>{visited.length ? t.home.notYet : t.home.allCinemas}</h2>{!visited.length && <NearButton />}</div>
        {!visited.length && noPosition}
        <div key={`others ${orderKey}`} className="fade-in">{notYet.map((x) => <PlaceRow key={x.id} theater={x} from={from} {...open} />)}</div>
        {elsewhere > 0 && <button type="button" className="link more" onClick={onSearch}>{t.home.searchOthers(elsewhere)}</button>}
      </section>
      {otherFestivals.length > 0 && <section><h2>{festivals.length ? t.festival.notYet : t.festival.label}</h2>{otherFestivals.map((f) => <FestivalRow key={f.id} festival={f} {...open} />)}
        <button type="button" className="link more" onClick={onSearch}>{t.festival.searchOthers(HOW_MANY_MORE)}</button></section>}
    </div>
  )
}
