import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { yearStats } from '../lib/stats'
import { MONTH_LETTERS } from '../lib/format'

export function StatsView({ screenings, theaters }: { screenings: Screening[]; theaters: Theater[] }) {
  const years = [...new Set(screenings.filter((s) => s.theaterId).map((s) => Number(s.date.slice(0, 4))))].filter(Boolean).sort((a, b) => b - a)
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear())
  const st = yearStats(year, screenings, theaters)
  const maxM = Math.max(1, ...st.months)
  const maxF = Math.max(1, ...st.formats.map((f) => f.n))

  return (
    <div className="stack">
      <h1>Your year in the dark</h1>
      {years.length > 1 && (
        <div className="pills">
          {years.map((y) => <button key={y} className={`pill${y === year ? ' on' : ''}`} onClick={() => setYear(y)}>{y}</button>)}
        </div>
      )}
      <div className="tiles">
        <div className="tile"><b className="amber big">{st.films}</b><span>films at the cinema</span></div>
        <div className="tile"><b className="big">{st.cinemas}</b><span>cinemas stamped</span></div>
        <div className="tile"><b className="big">{Math.round(st.films * 2.1)}</b><span>hours in the seat (est.)</span></div>
        <div className="tile"><b className="big">{st.avgRating ? st.avgRating.toFixed(1) : '–'}</b><span>average rating</span></div>
      </div>
      {st.home && (
        <div className="card warm">
          <span className="label">Your home screen</span>
          <div className="home">{st.home.theater.name}</div>
          <span className="sub">{st.home.n} {st.home.n === 1 ? 'film' : 'films'} in {year}</span>
        </div>
      )}
      <div className="card">
        <span className="label">Films per month, {year}</span>
        <div className="bars">
          {st.months.map((n, i) => (
            <div key={i} className="bar-col">
              <span>{n || ''}</span>
              <div className={`bar${n ? ' on' : ''}`} style={{ height: Math.max(3, Math.round((n / maxM) * 70)) }} />
              <span>{MONTH_LETTERS[i]}</span>
            </div>
          ))}
        </div>
      </div>
      {st.formats.length > 0 && (
        <div className="card">
          <span className="label">How you watched</span>
          {st.formats.map((f) => (
            <div key={f.label} className="hbar">
              <span>{f.label}</span>
              <div><i style={{ width: `${Math.round((f.n / maxF) * 100)}%` }} /></div>
              <span className="mono">{f.n}</span>
            </div>
          ))}
        </div>
      )}
      {st.areas.length > 0 && (
        <div className="card">
          <span className="label">Neighbourhoods stamped</span>
          <div className="chips">{st.areas.map((a) => <span key={a} className="chip">{a}</span>)}</div>
        </div>
      )}
    </div>
  )
}
