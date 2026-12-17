import { useState } from 'react'
import type { Screening, Theater } from '../types'
import type { PickMode } from './CinemaMap'
import { fmtDate, useI18n } from '../i18n'
import { Thumb } from './Hero'
import { todayISO } from '../lib/format'
import type { Showtimes } from '../lib/showtimes'

interface Props {
  theaters: Theater[]
  screenings: Screening[]
  showtimes: Showtimes | null
  pickMode: PickMode
  onOpenTheater: (id: string) => void
  /** pointer over a cinema card (null when it leaves): highlights its pin */
  onHover: (id: string | null) => void
  onStartAdd: () => void
  onCancelPick: () => void
  onGoImport: () => void
  onGoLog: () => void
}

export function HomePanel(p: Props) {
  const { t } = useI18n()
  const byTheater = new Map<string, Screening[]>()
  for (const s of p.screenings) if (s.theaterId) byTheater.set(s.theaterId, [...(byTheater.get(s.theaterId) ?? []), s])
  for (const list of byTheater.values()) list.sort((a, b) => b.date.localeCompare(a.date))
  const unplaced = p.screenings.filter((s) => !s.theaterId).length
  const placed = p.screenings.length - unplaced
  const visited = p.theaters.filter((x) => byTheater.has(x.id)).sort((a, b) => byTheater.get(b.id)!.length - byTheater.get(a.id)!.length)
  const [query, setQuery] = useState('')
  const q = fold(query.trim())
  // with all of Lombardy loaded, the list shows Brescia until you search for a cinema or a town
  const notYetAll = p.theaters.filter((x) => !byTheater.has(x.id))
  const notYet = q
    ? notYetAll.filter((x) => fold(`${x.name} ${x.city} ${x.area}`).includes(q)).slice(0, 60)
    : notYetAll.filter((x) => x.city === 'Brescia' || x.custom)
  const elsewhere = notYetAll.length - notYetAll.filter((x) => x.city === 'Brescia' || x.custom).length
  const today = todayISO()
  const onToday = (id: string) => p.showtimes?.cinemas[id]?.films.filter((f) => f.shows.some((s) => s.d === today)).length ?? 0
  const fallback = (id: string) => p.showtimes?.cinemas[id]?.films.find((f) => f.poster)?.poster
  const nowOn = (id: string) => { const n = onToday(id); return n ? <span className="now-on">{t.prog.nowOn(n)}</span> : null }
  const [films, filmsWord, cinemas, cinemasWord] = t.home.summary(placed, visited.length, p.theaters.length)

  return (
    <div className="stack">
      {p.pickMode && (
        <div className="pickbar" role="status">
          <span>{p.pickMode.kind === 'add' ? t.home.pickAdd : t.home.pickMove}</span>
          <button className="link" onClick={p.onCancelPick}>{t.home.cancel}</button>
        </div>
      )}

      {p.screenings.length === 0 ? (
        <div className="welcome">
          <h1>{t.home.welcomeTitle}</h1>
          <p className="sub">{t.home.welcomeText}</p>
          <button className="btn big" onClick={p.onGoImport}>{t.home.importCta}</button>
          <button className="btn ghost" onClick={p.onGoLog}>{t.home.logCta}</button>
        </div>
      ) : (
        <p className="summary"><b>{films}</b> {filmsWord} <b>{cinemas}</b> {cinemasWord}</p>
      )}

      {unplaced > 0 && (
        <button className="banner" onClick={p.onGoImport}>
          {t.home.waiting(unplaced)} <b>{t.home.placeThem(unplaced)}</b>
        </button>
      )}

      {visited.length > 0 && <h2 className="label">{t.home.yours}</h2>}
      {visited.length > 0 && (
        <div className="stamps">
          {visited.map((x) => {
            const n = byTheater.get(x.id)!.length
            return (
              <button key={x.id} className="stamp" style={{ '--tilt': `${tilt(x.id)}deg` } as React.CSSProperties}
                onClick={() => p.onOpenTheater(x.id)} onPointerEnter={() => p.onHover(x.id)} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(x.id)} onBlur={() => p.onHover(null)}
                aria-label={`${x.name}: ${t.home.stampAria(n)}`}>
                <span className="stamp-ink" aria-hidden="true">
                  <b>{n}</b>
                  <span className="stamp-name">{x.name.replace(/^(Cinema|Multisala)\s+/i, '')}</span>
                </span>
                <span className="stamp-when">{fmtDate(byTheater.get(x.id)![0].date, t)}</span>
                {nowOn(x.id)}
              </button>
            )
          })}
        </div>
      )}

      <h2 className="label">{q ? t.home.found(notYet.length) : visited.length ? t.home.notYet : t.home.allCinemas}</h2>
      <input className="fld search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={t.home.searchCinemas(elsewhere)} aria-label={t.home.searchAria} />
      {notYet.map((x) => (
        <button key={x.id} className="row quiet" onClick={() => p.onOpenTheater(x.id)} onPointerEnter={() => p.onHover(x.id)} onPointerLeave={() => p.onHover(null)} onFocus={() => p.onHover(x.id)} onBlur={() => p.onHover(null)}>
          <Thumb theater={x} fallback={fallback(x.id)} />
          <span className="row-text">
            <span className="row-title">{x.name}</span>
            <span className="row-sub">{x.city !== 'Brescia' && x.area === x.city ? x.address + ', ' : ''}{x.area}{x.seasonal ? `, ${t.summerOnly}` : ''}</span>
            {nowOn(x.id)}
          </span>
        </button>
      ))}
      <button className="link" onClick={p.onStartAdd}>{t.home.addMissing}</button>
    </div>
  )
}

/** lower case without accents, for searching */
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** A small fixed tilt per cinema, so the stamps look pressed by hand but stay put between visits. */
function tilt(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0
  return ((Math.abs(h) % 9) - 4) * 1.1
}
