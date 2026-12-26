import { ask } from '../lib/ask'
import { useKept } from '../lib/kept'
import { fmtDate, useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { festivalFullName, isPlaced, keyFestival, placeKey } from '../lib/festivals'
import { StatsView } from './StatsView'
import type { StatPick } from '../lib/stats'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'
import { Stub } from './Stub'

interface Props {
  username: string
  /** null while loading */
  screenings: Screening[] | null
  theaters: Theater[]
  /** the films you two saw together, latest first; `theirs`: only in their diary */
  together: { film: Screening; theirs: boolean }[]
  /** one of those: yours opens from your diary */
  onOpenTogether: (id: string, theirs: boolean) => void
  state: 'loading' | 'ready' | 'empty' | 'error'
  /** a cinema tapped on the map: only the films seen there */
  theaterId: string | null
  tab: 'map' | 'stats'
  onTab: (tab: 'map' | 'stats') => void
  onOpenFestival: (id: string) => void
  onPickTheater: (id: string | null) => void
  onOpenFilm: (id: string) => void
  /** opened from a film you saw together: ‹ goes back there */
  fromFilm?: boolean
  /** a number of their statistics was tapped */
  onPick: (pick: StatPick, year: number | 'all') => void
  onBack: () => void
  onRemove: () => void
}

/** A friend's cinema map: their pins are on the map, the panel shows their numbers, cinemas and films, or their statistics (read-only). */
export function FriendPage({ username, screenings, theaters, together, onOpenTogether, state, theaterId, tab, onTab, onOpenFestival, onPickTheater, onOpenFilm, onPick, fromFilm, onBack, onRemove }: Props) {
  const { t } = useI18n()
  const tf = t.friends
  const name = useFilmName()
  const placeName = (id: string | null) => { const f = keyFestival(id); return f ? festivalFullName(f) : cinema(id) }
  const cinema = (id: string | null) => theaters.find((x) => x.id === id)?.name ?? ''
  const placed = (screenings ?? []).filter(isPlaced).sort((a, b) => b.date.localeCompare(a.date))
  const year = String(new Date().getFullYear())
  const byTheater = new Map<string, number>()
  for (const s of placed) byTheater.set(placeKey(s)!, (byTheater.get(placeKey(s)!) ?? 0) + 1)
  const top = [...byTheater.entries()].sort((a, b) => b[1] - a[1])
  const [allCinemas, setAllCinemas] = useKept('friendCinemas', () => false)
  const [allTogether, setAllTogether] = useKept('friendTogether', () => false)
  const shown = theaterId ? placed.filter((s) => placeKey(s) === theaterId) : placed.slice(0, 20)

  return (
    <div className="stack flow">
      <button className="back" onClick={onBack}>{fromFilm ? t.film.back : tf.back}</button>
      <h1>@{username}</h1>
      {state === 'ready' && (
        <div className={`friend-tabs ${tab}`} role="tablist" aria-label={`@${username}`}>
          {(['map', 'stats'] as const).map((x) => <button key={x} type="button" role="tab" aria-selected={tab === x} className={tab === x ? 'on' : ''} onClick={() => onTab(x)}>{x === 'map' ? tf.tabMap : tf.tabStats}</button>)}
        </div>
      )}
      {state === 'loading' && <p className="sub">{tf.loading}</p>}
      {state === 'empty' && <p className="sub">{tf.noDiary}</p>}
      {state === 'error' && <div className="banner error">{tf.loadError}</div>}
      {state === 'ready' && tab === 'stats' && <div className="fade-in"><StatsView theirs screenings={screenings ?? []} theaters={theaters} onOpenFilm={onOpenFilm} onOpenFestival={onOpenFestival} onPick={onPick} /></div>}
      {state === 'ready' && tab === 'map' && (
        <div key={theaterId ?? ''} className="stack fade-in">
          <div className="tiles three">
            <div className="tile"><b className="amber">{placed.length}</b><span>{tf.films}</span></div>
            <div className="tile"><b>{new Set(placed.map((s) => s.theaterId).filter(Boolean)).size}</b><span>{tf.cinemas}</span></div>
            <div className="tile"><b>{placed.filter((s) => s.date.startsWith(year)).length}</b><span>{tf.thisYear}</span></div>
          </div>
          {!theaterId && together.length > 0 && (
            <section className="stack">
              <h2 className="label">{tf.together} <span className="mono">{together.length}</span></h2>
              <div className="moments">
                {(allTogether ? together : together.slice(0, 3)).map(({ film: s, theirs }, i) => (
                  <button key={s.id} type="button" className={`moment${i > 2 ? ' stagger' : ''}`} onClick={() => onOpenTogether(s.id, theirs)}>
                    <Poster title={s.title} year={s.year} src={s.poster} />
                    <span><b>{name(s)}</b><small>{fmtDate(s.date, t)}</small>{theirs && <i>{tf.onlyTheirs}</i>}</span>
                  </button>
                ))}
              </div>
              {together.length > 3 && !allTogether && <button className="link" onClick={() => setAllTogether(true)}>{tf.allTogether(together.length)}</button>}
            </section>
          )}
          {!theaterId && top.length > 0 && (
            <section className="stack">
              <h2 className="label">{tf.topCinemas}</h2>
              {(allCinemas ? top : top.slice(0, 3)).map(([id, n], i) => (
                <button key={id} className={`row${i > 2 ? ' stagger' : ''}`} onClick={() => onPickTheater(id)}>
                  <span className="row-text"><span className="row-title">{placeName(id)}</span></span>
                  <span className="row-count">{n}</span>
                </button>
              ))}
              {top.length > 3 && !allCinemas && <button className="link" onClick={() => setAllCinemas(true)}>{tf.allCinemas(top.length)}</button>}
            </section>
          )}
          <section className="stack">
            <h2 className="label">{theaterId ? tf.atCinema(placeName(theaterId)) : tf.recent}</h2>
            {theaterId && <button className="link" onClick={() => onPickTheater(null)}>‹ {tf.showAll}</button>}
            {shown.map((s) => <Stub key={s.id} screening={s} theaterName={theaterId ? undefined : cinema(s.theaterId)} onClick={() => onOpenFilm(s.id)} />)}
          </section>
        </div>
      )}
      <button className="link danger" onClick={async () => { if (await ask({ ...tf.removeConfirm(username), danger: true })) onRemove() }}>{tf.remove}</button>
    </div>
  )
}
