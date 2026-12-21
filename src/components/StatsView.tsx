import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { isCounted, yearStats } from '../lib/stats'
import { fmtDecimal, useI18n } from '../i18n'
import { Poster } from './Poster'

export function StatsView({ screenings, theaters, onOpenFilm }: { screenings: Screening[]; theaters: Theater[]; onOpenFilm: (id: string) => void }) {
  const { t } = useI18n()
  const ids = new Set(theaters.map((t) => t.id))
  const counted = screenings.filter((s) => isCounted(s, ids))
  const years = [...new Set(counted.map((s) => Number(s.date.slice(0, 4))))].filter(Boolean).sort((a, b) => b - a)
  const [year, setYear] = useState<number | 'all'>(() => years[0] ?? new Date().getFullYear())
  const all = year === 'all'
  const inPeriod = (s: Screening) => all || s.date.startsWith(String(year))
  const waiting = screenings.filter((s) => !s.theaterId && inPeriod(s)).length
  const st = yearStats(year, screenings, theaters)
  const asc = [...years].sort((a, b) => a - b)
  const perYear = asc.map((y) => counted.filter((s) => s.date.startsWith(String(y))).length)
  const bars = all ? perYear : st.months
  const barLabels = all ? asc.map((y) => `’${String(y).slice(2)}`) : t.months
  const maxM = Math.max(1, ...bars)
  const wall = counted.filter(inPeriod).sort((a, b) => b.date.localeCompare(a.date))
  const maxF = Math.max(1, ...st.formats.map((f) => f.n))

  return (
    <div className="stack">
      <div className="title-row">
        <h1>{all ? t.stats.titleAll : t.stats.title}</h1>
        {years.length > 0 && (
          <select className="year-select" value={year} onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label={t.stats.year}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
            <option value="all">{t.stats.allTime}</option>
          </select>
        )}
      </div>
      <div className="tiles">
        <div className="tile"><b className="amber big">{st.films}</b><span>{t.stats.films}</span>{waiting > 0 && <span className="tile-note">{t.stats.waiting(waiting)}</span>}</div>
        <div className="tile"><b className="big">{st.cinemas}</b><span>{t.stats.cinemas}</span></div>
        <div className="tile"><b className="big">{Math.round(st.films * 2.1)}</b><span>{t.stats.hours}</span></div>
        <div className="tile"><b className="big">{st.avgRating ? fmtDecimal(st.avgRating, t) : <span className="none">{t.stats.noRating}</span>}</b><span>{t.stats.avg}</span></div>
      </div>
      {wall.length > 0 && (
        <div className="card">
          <span className="label">{all ? t.stats.wallAll : t.stats.wall(year)}</span>
          <div className="poster-wall">
            {wall.map((s) => <button key={s.id} type="button" className="poster-btn" onClick={() => onOpenFilm(s.id)} aria-label={s.title}><Poster title={s.title} year={s.year} src={s.poster} /></button>)}
          </div>
        </div>
      )}
      {st.home && (
        <div className="card warm">
          <span className="label">{t.stats.home}</span>
          <div className="home">{st.home.theater.name}</div>
          <span className="sub">{all ? t.stats.homeLineAll(st.home.n) : t.stats.homeLine(st.home.n, year)}</span>
        </div>
      )}
      <div className="card">
        <span className="label">{all ? t.stats.perYear : t.stats.perMonth(year)}</span>
        <div className="bars">
          {bars.map((n, i) => (
            <div key={i} className="bar-col">
              <span>{n || ''}</span>
              <div className={`bar${n ? ' on' : ''}`} style={{ height: Math.max(3, Math.round((n / maxM) * 70)) }} />
              <span>{barLabels[i]}</span>
            </div>
          ))}
        </div>
      </div>
      {st.formats.length > 0 && (
        <div className="card">
          <span className="label">{t.stats.how}</span>
          {st.formats.map((f) => (
            <div key={f.label} className="hbar">
              <span>{t.formats[f.label as keyof typeof t.formats] ?? f.label}</span>
              <div><i style={{ width: `${Math.round((f.n / maxF) * 100)}%` }} /></div>
              <span className="mono">{f.n}</span>
            </div>
          ))}
        </div>
      )}
      {st.areas.length > 0 && (
        <div className="card">
          <span className="label">{t.stats.areas}</span>
          <div className="chips">{st.areas.map((a) => <span key={a} className="chip">{a}</span>)}</div>
        </div>
      )}
    </div>
  )
}
