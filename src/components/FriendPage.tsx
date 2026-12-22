import { useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { festivalFullName, isPlaced, keyFestival, placeKey } from '../lib/festivals'
import { Stub } from './Stub'

interface Props {
  username: string
  /** null while loading */
  screenings: Screening[] | null
  theaters: Theater[]
  state: 'loading' | 'ready' | 'empty' | 'error'
  /** a cinema tapped on the map: only the films seen there */
  theaterId: string | null
  onPickTheater: (id: string | null) => void
  onOpenFilm: (id: string) => void
  onBack: () => void
  onRemove: () => void
}

/** A friend's cinema map: their pins are on the map, the panel shows their numbers, cinemas and films (read-only). */
export function FriendPage({ username, screenings, theaters, state, theaterId, onPickTheater, onOpenFilm, onBack, onRemove }: Props) {
  const { t } = useI18n()
  const tf = t.friends
  const name = (id: string | null) => { const f = keyFestival(id); return f ? festivalFullName(f) : cinema(id) }
  const cinema = (id: string | null) => theaters.find((x) => x.id === id)?.name ?? ''
  const placed = (screenings ?? []).filter(isPlaced).sort((a, b) => b.date.localeCompare(a.date))
  const year = String(new Date().getFullYear())
  const byTheater = new Map<string, number>()
  for (const s of placed) byTheater.set(placeKey(s)!, (byTheater.get(placeKey(s)!) ?? 0) + 1)
  const top = [...byTheater.entries()].sort((a, b) => b[1] - a[1])
  const shown = theaterId ? placed.filter((s) => placeKey(s) === theaterId) : placed.slice(0, 20)

  return (
    <div className="stack flow">
      <button className="back" onClick={onBack}>{tf.back}</button>
      <h1>{tf.mapOf(username)}</h1>
      {state === 'loading' && <p className="sub">{tf.loading}</p>}
      {state === 'empty' && <p className="sub">{tf.noDiary}</p>}
      {state === 'error' && <div className="banner error">{tf.loadError}</div>}
      {state === 'ready' && (
        <>
          <div className="tiles three">
            <div className="tile"><b className="amber">{placed.length}</b><span>{tf.films}</span></div>
            <div className="tile"><b>{new Set(placed.map((s) => s.theaterId).filter(Boolean)).size}</b><span>{tf.cinemas}</span></div>
            <div className="tile"><b>{placed.filter((s) => s.date.startsWith(year)).length}</b><span>{tf.thisYear}</span></div>
          </div>
          {!theaterId && top.length > 0 && (
            <section className="stack">
              <h2 className="label">{tf.topCinemas}</h2>
              {top.map(([id, n]) => (
                <button key={id} className="row" onClick={() => onPickTheater(id)}>
                  <span className="row-text"><span className="row-title">{name(id)}</span></span>
                  <span className="row-count">{n}</span>
                </button>
              ))}
            </section>
          )}
          <section className="stack">
            <h2 className="label">{theaterId ? tf.atCinema(name(theaterId)) : tf.recent}</h2>
            {theaterId && <button className="link" onClick={() => onPickTheater(null)}>‹ {tf.showAll}</button>}
            {shown.map((s) => <Stub key={s.id} screening={s} theaterName={theaterId ? undefined : cinema(s.theaterId)} onClick={() => onOpenFilm(s.id)} />)}
          </section>
        </>
      )}
      <button className="link danger" onClick={() => { if (confirm(tf.removeConfirm(username))) onRemove() }}>{tf.remove}</button>
    </div>
  )
}
