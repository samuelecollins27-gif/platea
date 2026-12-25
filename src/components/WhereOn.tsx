import { useMemo, useState } from 'react'
import type { Theater } from '../types'
import { fmtDate, useI18n } from '../i18n'
import { matches } from '../lib/cinemaSearch'
import { useKept } from '../lib/kept'
import { todayISO } from '../lib/format'
import { plain, km, showsByDay, type NowFilm, type Point } from '../lib/nowShowing'
import { versionLabel } from '../lib/programmeText'
import type { Show, Showtimes } from '../lib/showtimes'
import { dayLabel } from './Programme'

interface Props {
  film: NowFilm
  showtimes: Showtimes
  theaters: Theater[]
  /** the cinemas are listed by distance from here, until the phone's position is asked for */
  home: Theater
  onOpenTheater: (id: string) => void
}

/** where the phone is, once asked: kept until the app closes, never saved or sent */
let here: Point | null = null
const FIRST = 8

/** Which cinemas have a film and when: a day at a time, the nearest cinema first. */
export function WhereOn({ film, showtimes, theaters, home, onOpenTheater }: Props) {
  const { t, lang } = useI18n()
  const today = todayISO()
  const now = new Date().toTimeString().slice(0, 5)
  const byDay = useMemo(() => showsByDay(film, today, now), [film, today, now])
  const days = [...byDay.keys()]
  const [picked, setDay] = useKept('whereDay', () => '')
  const day = byDay.has(picked) ? picked : days[0]
  const [query, setQuery] = useKept('where', () => '')
  const [all, setAll] = useKept('whereAll', () => false)
  const [from, setFrom] = useState(here)
  const [locating, setLocating] = useState<'' | 'asking' | 'failed'>('')

  function locate() {
    if (from) { here = null; setFrom(null); return }
    if (!navigator.geolocation) { setLocating('failed'); return }
    setLocating('asking')
    navigator.geolocation.getCurrentPosition(
      (p) => { here = { lat: p.coords.latitude, lon: p.coords.longitude }; setFrom(here); setLocating('') },
      () => setLocating('failed'),
      { timeout: 10000, maximumAge: 300000 },
    )
  }

  if (!days.length) return <p className="sub">{t.where.over}</p>

  const q = plain(query)
  const places = (byDay.get(day) ?? []).flatMap(({ theaterId, shows }) => {
    const th = theaters.find((x) => x.id === theaterId)
    return th ? [{ th, shows, far: km(from ?? home, th) }] : []
  }).sort((a, b) => a.far - b.far)
  const found = q ? places.filter(({ th }) => matches(q, `${th.name} ${th.city} ${th.area}`)) : places
  const list = all || q ? found : found.slice(0, FIRST)
  // cinemas that only publish today's times: on another day they may well have it too
  const unsure = day === today ? 0 : (byDay.get(today) ?? []).filter((x) => showtimes.cinemas[x.theaterId]?.todayOnly).length

  return (
    <section className="where">
      <h2 className="label">{t.where.title}</h2>
      <div className="day-strip" role="tablist">
        {days.map((d) => (
          <button key={d} role="tab" aria-selected={d === day} className={`day${d === day ? ' on' : ''}`} onClick={() => setDay(d)}>
            <span>{dayLabel(d, today, t)}</span>
            <b>{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>
      <div className="where-find">
        <input className="fld search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.where.filter} aria-label={t.where.filter} />
        <button type="button" className={`chip-btn${from ? ' on' : ''}`} aria-pressed={!!from} onClick={locate}>{locating === 'asking' ? t.where.locating : t.where.nearMe}</button>
      </div>
      <p className="sub small where-note" aria-live="polite">{locating === 'failed' ? t.where.noPosition : `${t.where.count(found.length)}, ${from ? t.where.fromYou : t.where.from(home.name)}`}</p>
      <div key={day} className="where-list fade-in">
        {list.map(({ th, shows, far }) => (
          <button key={th.id} type="button" className="where-row" onClick={() => onOpenTheater(th.id)}>
            <span className="where-head">
              <span className="row-title">{th.name}</span>
              {from && <span className="where-km">{t.where.km(far)}</span>}
            </span>
            <span className="row-sub">{th.area === th.city ? th.city : th.area.includes(th.city) ? th.area : `${th.area}, ${th.city}`}</span>
            {byVersion(shows).map(([v, times]) => (
              <span key={v} className="where-times">
                {times.map((time) => <span key={time} className={`time${v ? ' alt' : ''}`}>{time}</span>)}
                {v && <span className="where-version">{versionLabel(v, lang)}</span>}
              </span>
            ))}
          </button>
        ))}
      </div>
      {list.length < found.length && <button type="button" className="btn ghost" onClick={() => setAll(true)}>{t.where.showAll(found.length)}</button>}
      {!found.length && <p className="sub">{t.where.none}</p>}
      <p className="sub small">{unsure > 0 && `${t.where.unsure(unsure)} `}{t.where.read(fmtDate(showtimes.updated.slice(0, 10), t))}</p>
    </section>
  )
}

/** The normal shows first, then each version with its own times. */
function byVersion(shows: Show[]): [string, string[]][] {
  const m = new Map<string, string[]>()
  for (const s of shows) m.set(s.v ?? '', [...new Set([...(m.get(s.v ?? '') ?? []), s.t])])
  return [...m].sort((a, b) => Number(!!a[0]) - Number(!!b[0]))
}
