import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { yearStats } from '../lib/stats'
import { fmtDecimal, useI18n } from '../i18n'
import { Poster } from './Poster'

export function StatsView({ screenings, theaters }: { screenings: Screening[]; theaters: Theater[] }) {
  const { t } = useI18n()
  const years = [...new Set(screenings.filter((s) => s.theaterId).map((s) => Number(s.date.slice(0, 4))))].filter(Boolean).sort((a, b) => b - a)
  const [year, setYear] = useState(() => years[0] ?? new Date().getFullYear())
  const placedTotal = screenings.filter((s) => s.theaterId).length
  const st = yearStats(year, screenings, theaters)
  const maxM = Math.max(1, ...st.months)
  const wall = screenings.filter((s) => s.theaterId && s.date.startsWith(String(year))).sort((a, b) => b.date.localeCompare(a.date))
  const maxF = Math.max(1, ...st.formats.map((f) => f.n))

  return (
    <div className="stack">
      <div className="title-row">
        <h1>{t.stats.title}</h1>
        {years.length > 0 && (
          <select className="year-select" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label={t.stats.year}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
      </div>
      <div className="tiles">
        <div className="tile"><b className="amber big">{st.films}</b><span>{t.stats.films}</span>{screenings.length > st.films && <span className="tile-note">{t.stats.ofTotal(screenings.length, screenings.length - placedTotal)}</span>}</div>
        <div className="tile"><b className="big">{st.cinemas}</b><span>{t.stats.cinemas}</span></div>
        <div className="tile"><b className="big">{Math.round(st.films * 2.1)}</b><span>{t.stats.hours}</span></div>
        <div className="tile"><b className="big">{st.avgRating ? fmtDecimal(st.avgRating, t) : <span className="none">{t.stats.noRating}</span>}</b><span>{t.stats.avg}</span></div>
      </div>
      {wall.length > 0 && (
        <div className="card">
          <span className="label">{t.stats.wall(year)}</span>
          <div className="poster-wall">
            {wall.map((s) => <Poster key={s.id} title={s.title} year={s.year} src={s.poster} />)}
          </div>
        </div>
      )}
      {st.home && (
        <div className="card warm">
          <span className="label">{t.stats.home}</span>
          <div className="home">{st.home.theater.name}</div>
          <span className="sub">{t.stats.homeLine(st.home.n, year)}</span>
        </div>
      )}
      <div className="card">
        <span className="label">{t.stats.perMonth(year)}</span>
        <div className="bars">
          {st.months.map((n, i) => (
            <div key={i} className="bar-col">
              <span>{n || ''}</span>
              <div className={`bar${n ? ' on' : ''}`} style={{ height: Math.max(3, Math.round((n / maxM) * 70)) }} />
              <span>{t.months[i]}</span>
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
