import { ask } from '../lib/ask'
import { useKept } from '../lib/kept'
import { fmtDate, useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { festivalFullName, festivalLabel, isPlaced, keyFestival, placeKey } from '../lib/festivals'
import { StatsView } from './StatsView'
import type { StatPick } from '../lib/stats'
import { bold } from './bold'
import { Back } from './Back'
import { FilmGrid } from './FilmGrid'
import { Shelf } from './Shelf'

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
  const placeName = (id: string | null) => { const f = keyFestival(id); return f ? festivalFullName(f) : cinema(id) }
  const cinema = (id: string | null) => theaters.find((x) => x.id === id)?.name ?? ''
  const placed = (screenings ?? []).filter(isPlaced).sort((a, b) => b.date.localeCompare(a.date))
  const year = String(new Date().getFullYear())
  const byTheater = new Map<string, number>()
  for (const s of placed) byTheater.set(placeKey(s)!, (byTheater.get(placeKey(s)!) ?? 0) + 1)
  const top = [...byTheater.entries()].sort((a, b) => b[1] - a[1])
  const [allCinemas, setAllCinemas] = useKept('friendCinemas', () => false)
  const shown = theaterId ? placed.filter((s) => placeKey(s) === theaterId) : placed.slice(0, 20)

  return (
    <>
      <Back onClick={onBack} label={fromFilm ? undefined : tf.back} />
      <div className="stack">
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
          {!theaterId && <p className="said small">{bold(tf.said(placed.length, new Set(placed.map((s) => s.theaterId).filter(Boolean)).size, placed.filter((s) => s.date.startsWith(year)).length))}</p>}
          {!theaterId && together.length > 0 && (
            <section>
              <h2>{tf.together} <small>{together.length}</small></h2>
              <Shelf id="together" films={together.map((x) => x.film)} big onOpen={(id) => onOpenTogether(id, together.find((x) => x.film.id === id)!.theirs)}
                note={(s) => <>{fmtDate(s.date, t)}{together.find((x) => x.film.id === s.id)!.theirs && <><br />{tf.onlyTheirs}</>}</>} />
            </section>
          )}
          {!theaterId && top.length > 0 && (
            <section>
              <h2>{tf.topCinemas}</h2>
              {(allCinemas ? top : top.slice(0, 3)).map(([id, n]) => <button key={id} type="button" className="line" onClick={() => onPickTheater(id)}><span className="sign">{placeName(id)}</span><b>{n}</b></button>)}
              {top.length > 3 && !allCinemas && <button type="button" className="link more" onClick={() => setAllCinemas(true)}>{tf.allCinemas(top.length)}</button>}
            </section>
          )}
          <section>
            <h2>{theaterId ? tf.atCinema(placeName(theaterId)) : tf.recent}</h2>
            {theaterId && <button type="button" className="link" onClick={() => onPickTheater(null)}>{tf.showAll}</button>}
            <FilmGrid films={shown} onOpen={onOpenFilm} place={theaterId ? undefined : (s) => cinema(s.theaterId) || (festivalLabel(s) ?? '')} />
          </section>
        </div>
      )}
      <button className="link danger" onClick={async () => { if (await ask({ ...tf.removeConfirm(username), danger: true })) onRemove() }}>{tf.remove}</button>
      </div>
    </>
  )
}
