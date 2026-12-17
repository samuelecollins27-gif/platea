import { useMemo } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { Screening, Theater } from '../types'
import { fmtDate } from '../lib/format'

export type PickMode = { kind: 'add' } | { kind: 'move'; id: string } | null

interface Props {
  theaters: Theater[]
  screenings: Screening[]
  pickMode: PickMode
  onPick: (lat: number, lon: number) => void
  onCancelPick: () => void
  onOpenTheater: (id: string) => void
  onStartAdd: () => void
  unplacedCount: number
  onGoImport: () => void
}

function PickHandler({ onPick }: { onPick: (lat: number, lon: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  return null
}

function pinIcon(n: number) {
  return L.divIcon({
    className: '',
    html: n ? `<div class="pin pin-on">${n}</div>` : '<div class="pin pin-off"></div>',
    iconSize: n ? [32, 32] : [16, 16],
    iconAnchor: n ? [16, 16] : [8, 8],
  })
}

export function MapView(p: Props) {
  const counts = useMemo(() => {
    const m = new Map<string, Screening[]>()
    for (const s of p.screenings) if (s.theaterId) m.set(s.theaterId, [...(m.get(s.theaterId) ?? []), s])
    for (const list of m.values()) list.sort((a, b) => b.date.localeCompare(a.date))
    return m
  }, [p.screenings])
  const placed = p.screenings.filter((s) => s.theaterId).length
  const visited = p.theaters
    .filter((t) => counts.has(t.id))
    .sort((a, b) => counts.get(b.id)!.length - counts.get(a.id)!.length)

  return (
    <div className="stack">
      <div>
        <h1>Your Brescia,<br />one screen at a time</h1>
        <p className="sub">
          {placed} {placed === 1 ? 'film' : 'films'} across {visited.length} {visited.length === 1 ? 'cinema' : 'cinemas'}. Tap a pin to open its page.
        </p>
      </div>
      {p.unplacedCount > 0 && (
        <button className="banner" onClick={p.onGoImport}>
          {p.unplacedCount} imported {p.unplacedCount === 1 ? 'film is' : 'films are'} waiting for a cinema. <b>Place them</b>
        </button>
      )}
      {p.pickMode && (
        <div className="pickbar">
          <span>{p.pickMode.kind === 'add' ? 'Tap the map where the new cinema is.' : 'Tap the map at the cinema’s real spot.'}</span>
          <button className="link" onClick={p.onCancelPick}>Cancel</button>
        </div>
      )}
      <div className={`map${p.pickMode ? ' picking' : ''}`}>
        <MapContainer center={[45.54, 10.22]} zoom={13} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
            className="dark-tiles"
          />
          {p.pickMode && <PickHandler onPick={p.onPick} />}
          {p.theaters.map((t) => (
            <Marker
              key={t.id}
              position={[t.lat, t.lon]}
              icon={pinIcon(counts.get(t.id)?.length ?? 0)}
              title={t.name}
              alt={`${t.name}, ${counts.get(t.id)?.length ?? 0} films`}
              eventHandlers={{ click: () => !p.pickMode && p.onOpenTheater(t.id) }}
            />
          ))}
        </MapContainer>
      </div>
      <div className="legend">
        <span><i className="dot on" />visited</span>
        <span><i className="dot off" />not yet</span>
        <button className="link" onClick={p.onStartAdd}>+ Add a cinema</button>
      </div>
      <h2 className="label">Your cinemas</h2>
      {visited.length === 0 && <p className="sub">No films placed yet. Import your Letterboxd diary or log a screening.</p>}
      {visited.map((t) => (
        <button key={t.id} className="row" onClick={() => p.onOpenTheater(t.id)}>
          <span className="count">{counts.get(t.id)!.length}</span>
          <span className="row-text">
            <span className="row-title">{t.name}</span>
            <span className="row-sub">{t.area} · last: {fmtDate(counts.get(t.id)![0].date)}</span>
          </span>
        </button>
      ))}
      <h2 className="label">Not yet visited</h2>
      {p.theaters.filter((t) => !counts.has(t.id)).map((t) => (
        <button key={t.id} className="row quiet" onClick={() => p.onOpenTheater(t.id)}>
          <span className="count off" />
          <span className="row-text">
            <span className="row-title">{t.name}</span>
            <span className="row-sub">{t.area}{t.seasonal ? ' · summer' : ''}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
