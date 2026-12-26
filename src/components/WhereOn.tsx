import { useMemo } from 'react'
import type { Theater } from '../types'
import { fmtDate, useI18n } from '../i18n'
import { matches } from '../lib/cinemaSearch'
import { useKept } from '../lib/kept'
import { todayISO } from '../lib/format'
import { plain, km, placesWith, type NowFilm } from '../lib/nowShowing'
import type { Showtimes } from '../lib/showtimes'
import { usePosition } from '../lib/position'
import { NearButton } from './NearButton'

interface Props {
  film: NowFilm
  showtimes: Showtimes
  theaters: Theater[]
  /** the cinemas are listed by distance from here, until the phone's position is asked for */
  home: Theater
  onOpenTheater: (id: string) => void
}

const FIRST = 8

/** Which cinemas have a film, the nearest first; for the times there is each cinema's own site. */
export function WhereOn({ film, showtimes, theaters, home, onOpenTheater }: Props) {
  const { t } = useI18n()
  const today = todayISO()
  const first = useMemo(() => placesWith(film, today), [film, today])
  const [query, setQuery] = useKept('where', () => '')
  const [all, setAll] = useKept('whereAll', () => false)
  const { from, status } = usePosition()

  if (!first.size) return <p className="sub">{t.where.over}</p>

  const q = plain(query)
  const places = theaters.filter((x) => first.has(x.id)).map((th) => ({ th, day: first.get(th.id)!, far: km(from ?? home, th) })).sort((a, b) => a.far - b.far)
  const found = q ? places.filter(({ th }) => matches(q, `${th.name} ${th.city} ${th.area}`)) : places
  const list = all || q ? found : found.slice(0, FIRST)

  return (
    <section className="where">
      <h2 className="label">{t.where.title}</h2>
      <div className="where-find">
        <input className="fld search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.where.filter} aria-label={t.where.filter} />
        <NearButton />
      </div>
      <p className="sub small where-note" aria-live="polite">{status === 'failed' ? t.where.noPosition : `${t.where.count(found.length)}, ${from ? t.where.fromYou : t.where.from(home.name)}`}</p>
      <div key={`${from?.lat},${from?.lon}`} className="where-list fade-in">
        {list.map(({ th, day, far }) => (
          <button key={th.id} type="button" className="where-row" onClick={() => onOpenTheater(th.id)}>
            <span className="where-head">
              <span className="row-title">{th.name}</span>
              {from && <span className="where-km">{t.where.km(far)}</span>}
            </span>
            <span className="row-sub">{th.area === th.city ? th.city : th.area.includes(th.city) ? th.area : `${th.area}, ${th.city}`}{day > today && `, ${t.prog.since(fmtDate(day, t))}`}</span>
          </button>
        ))}
      </div>
      {list.length < found.length && <button type="button" className="btn ghost" onClick={() => setAll(true)}>{t.where.showAll(found.length)}</button>}
      {!found.length && <p className="sub">{t.where.none}</p>}
      <p className="sub small">{t.where.read(fmtDate(showtimes.updated.slice(0, 10), t))}</p>
    </section>
  )
}
