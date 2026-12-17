import type { Screening, Theater } from '../types'
import type { PickMode } from './CinemaMap'
import { fmtDate } from '../lib/format'

interface Props {
  theaters: Theater[]
  screenings: Screening[]
  pickMode: PickMode
  onOpenTheater: (id: string) => void
  onStartAdd: () => void
  onCancelPick: () => void
  onGoImport: () => void
  onGoLog: () => void
}

export function HomePanel(p: Props) {
  const byTheater = new Map<string, Screening[]>()
  for (const s of p.screenings) if (s.theaterId) byTheater.set(s.theaterId, [...(byTheater.get(s.theaterId) ?? []), s])
  for (const list of byTheater.values()) list.sort((a, b) => b.date.localeCompare(a.date))
  const placed = p.screenings.length - p.screenings.filter((s) => !s.theaterId).length
  const unplaced = p.screenings.length - placed
  const visited = p.theaters.filter((t) => byTheater.has(t.id)).sort((a, b) => byTheater.get(b.id)!.length - byTheater.get(a.id)!.length)
  const notYet = p.theaters.filter((t) => !byTheater.has(t.id))

  return (
    <div className="stack">
      {p.pickMode && (
        <div className="pickbar" role="status">
          <span>{p.pickMode.kind === 'add' ? 'Tap the map where the new cinema is.' : 'Tap the map at the cinema’s exact spot.'}</span>
          <button className="link" onClick={p.onCancelPick}>Cancel</button>
        </div>
      )}

      {p.screenings.length === 0 ? (
        <div className="welcome">
          <h1>Every film you’ve seen on a big screen, pinned where you saw it.</h1>
          <p className="sub">Start with your Letterboxd diary: Platea keeps the films you tagged 📽️ and lets you place each one in its cinema.</p>
          <button className="btn big" onClick={p.onGoImport}>Import from Letterboxd</button>
          <button className="btn ghost" onClick={p.onGoLog}>Log a screening by hand</button>
        </div>
      ) : (
        <p className="summary">
          <b>{placed}</b> {placed === 1 ? 'film' : 'films'} in <b>{visited.length}</b> of {p.theaters.length} cinemas
        </p>
      )}

      {unplaced > 0 && (
        <button className="banner" onClick={p.onGoImport}>
          {unplaced} imported {unplaced === 1 ? 'film is' : 'films are'} waiting for a cinema. <b>Place them</b>
        </button>
      )}

      {visited.length > 0 && <h2 className="label">Your cinemas</h2>}
      {visited.map((t) => (
        <button key={t.id} className="row" onClick={() => p.onOpenTheater(t.id)}>
          <span className="count">{byTheater.get(t.id)!.length}</span>
          <span className="row-text">
            <span className="row-title">{t.name}</span>
            <span className="row-sub">{t.area}, last visit {fmtDate(byTheater.get(t.id)![0].date)}</span>
          </span>
        </button>
      ))}

      <h2 className="label">{visited.length ? 'Not yet visited' : 'Cinemas in Brescia'}</h2>
      {notYet.map((t) => (
        <button key={t.id} className="row quiet" onClick={() => p.onOpenTheater(t.id)}>
          <span className="count off" />
          <span className="row-text">
            <span className="row-title">{t.name}</span>
            <span className="row-sub">{t.area}{t.seasonal ? ', summer only' : ''}</span>
          </span>
        </button>
      ))}
      <button className="link" onClick={p.onStartAdd}>Add a cinema that’s missing</button>
    </div>
  )
}
