import { useEffect, useMemo, useState } from 'react'
import { useStore, emptyData } from './lib/store'
import { slugify } from './lib/format'
import { useI18n } from './i18n'
import { CinemaMap, type PickMode } from './components/CinemaMap'
import { HomePanel } from './components/HomePanel'
import { TheaterPage } from './components/TheaterPage'
import { ImportView } from './components/ImportView'
import { LogView } from './components/LogView'
import { StatsView } from './components/StatsView'
import { FilmPage } from './components/FilmPage'
import { BackupView } from './components/BackupView'
import { useShowtimes, formatFromVersion } from './lib/showtimes'
import { useSync } from './lib/sync'
import { placeFromTags } from './lib/letterboxd'
import type { Screening } from './types'
import { isListed } from './data/theaters'

type View =
  | { name: 'map' }
  | { name: 'theater'; id: string }
  | { name: 'log'; theaterId?: string; prefill?: Partial<Pick<Screening, 'title' | 'date' | 'format' | 'poster'>> }
  | { name: 'edit'; id: string }
  | { name: 'film'; id: string; from?: View }
  | { name: 'stats' }
  | { name: 'data'; focus?: 'pile' }

const TABS = [
  { name: 'map', icon: 'M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
  { name: 'log', icon: 'M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM12 7v12' },
  { name: 'stats', icon: 'M5 20V11M12 20V5M19 20v-7' },
  { name: 'data', icon: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3' },
] as const

export default function App() {
  const { data, dispatch } = useStore()
  const { t } = useI18n()
  const [view, setView] = useState<View>({ name: 'map' })
  const [pickMode, setPickMode] = useState<PickMode>(null)
  const [toast, setToast] = useState('')
  const showtimes = useShowtimes()
  const sync = useSync(data, dispatch)
  // films waiting for a cinema whose tag now matches one (e.g. a cinema added later)
  useEffect(() => {
    for (const p of placeFromTags(data.screenings, data.theaters)) dispatch({ type: 'updateScreening', id: p.id, patch: { theaterId: p.theaterId } })
  }, [data.screenings, data.theaters, dispatch])

  // the old "Importa" tab now lives inside "Dati": any leftover reference lands on its "Da collocare" section
  const go = (to: View | { name: 'import' }) => { const v: View = to.name === 'import' ? { name: 'data', focus: 'pile' } : to; setView(v); setToast(''); document.querySelector('.panel')?.scrollTo(0, 0); window.scrollTo(0, 0) }
  const usedScreens = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const s of data.screenings) if (s.theaterId && s.screen) m.set(s.theaterId, [...new Set([...(m.get(s.theaterId) ?? []), s.screen])])
    return m
  }, [data.screenings])
  // cinemas shown in lists, search, pickers and the map (see isListed); pages and stats still use them all
  const listed = useMemo(() => {
    const used = new Set(data.screenings.map((s) => s.theaterId))
    return data.theaters.filter((t) => isListed(t, used.has(t.id)))
  }, [data.theaters, data.screenings])
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of data.screenings) if (s.theaterId) m.set(s.theaterId, (m.get(s.theaterId) ?? 0) + 1)
    return m
  }, [data.screenings])
  const theaterName = (id: string) => data.theaters.find((x) => x.id === id)?.name ?? ''
  const lastTheaterId = [...data.screenings].filter((s) => s.theaterId).sort((a, b) => b.date.localeCompare(a.date))[0]?.theaterId ?? 'eden'
  const activeTab = view.name === 'theater' ? 'map' : view.name === 'edit' ? 'log' : view.name === 'film' ? (view.from?.name === 'stats' ? 'stats' : 'map') : view.name

  function onPick(lat: number, lon: number) {
    if (!pickMode) return
    if (pickMode.kind === 'move') {
      dispatch({ type: 'updateTheater', id: pickMode.id, patch: { lat, lon, moved: true } })
      setPickMode(null)
      go({ name: 'theater', id: pickMode.id })
      setToast(t.toast.pinMoved)
      return
    }
    const name = prompt(t.toast.askName)?.trim()
    setPickMode(null)
    if (!name) return
    let id = slugify(name) || 'cinema'
    while (data.theaters.some((t) => t.id === id)) id += '-2'
    const area = prompt(t.toast.askArea)?.trim() || ''
    dispatch({ type: 'addTheater', theater: { id, name, city: '', area, address: '', lat, lon, custom: true } })
    go({ name: 'theater', id })
    setToast(t.toast.cinemaAdded(name, id))
  }

  // cinema card under the pointer in the list, echoed on its map pin
  const [hoverId, setHoverId] = useState<string | null>(null)

  let screen: React.ReactNode
  switch (view.name) {
    case 'map':
      screen = (
        <HomePanel
          theaters={listed}
          screenings={data.screenings}
          showtimes={showtimes}
          pickMode={pickMode}
          onOpenTheater={(id) => { setHoverId(null); go({ name: 'theater', id }) }}
          onHover={setHoverId}
          onStartAdd={() => setPickMode({ kind: 'add' })}
          onCancelPick={() => setPickMode(null)}
          onGoImport={() => go({ name: 'data' })}
          onGoPile={() => go({ name: 'data', focus: 'pile' })}
          onGoLog={() => go({ name: 'log' })}
        />
      )
      break
    case 'theater': {
      const th = data.theaters.find((x) => x.id === view.id)
      screen = th ? (
        <TheaterPage
          key={th.id}
          theater={th}
          screenings={data.screenings}
          onBack={() => go({ name: 'map' })}
          onUpdate={(patch) => dispatch({ type: 'updateTheater', id: th.id, patch })}
          onMovePin={() => { setPickMode({ kind: 'move', id: th.id }); go({ name: 'map' }) }}
          onEdit={(id) => go({ name: 'film', id, from: { name: 'theater', id: th.id } })}
          onLogHere={() => go({ name: 'log', theaterId: th.id })}
          showtimes={showtimes}
          onSeen={(p) => go({ name: 'log', theaterId: th.id, prefill: { title: p.title, date: p.date, poster: p.poster, format: formatFromVersion(p.version) } })}
        />
      ) : null
      break
    }
    case 'log':
      screen = (
        <LogView
          key={`${view.theaterId ?? 'log'}-${view.prefill?.title ?? ''}`}
          prefill={view.prefill}
          theaters={listed}
          usedScreens={usedScreens}
          onLayout={(theaterId, screen, l) => {
            const th = data.theaters.find((x) => x.id === theaterId)
            dispatch({ type: 'updateTheater', id: theaterId, patch: { layouts: { ...th?.layouts, [screen]: l } } })
          }}
          defaultTheaterId={view.theaterId ?? lastTheaterId}
          onSave={(s) => {
            dispatch({ type: 'addScreenings', screenings: [{ ...s, id: crypto.randomUUID(), source: 'manual' }] })
            if (s.theaterId) go({ name: 'theater', id: s.theaterId })
            setToast(t.toast.saved(s.title, s.theaterId ? theaterName(s.theaterId) : null))
          }}
        />
      )
      break
    case 'edit': {
      const s = data.screenings.find((x) => x.id === view.id)
      const back = () => go(s?.theaterId ? { name: 'theater', id: s.theaterId } : { name: 'data', focus: 'pile' })
      screen = s ? (
        <LogView
          key={s.id}
          // a film logged at a hidden cinema (MO.CA) keeps its cinema in the picker while you edit it
          theaters={listed.some((x) => x.id === s.theaterId) ? listed : [...listed, ...data.theaters.filter((x) => x.id === s.theaterId)]}
          usedScreens={usedScreens}
          onLayout={(theaterId, screen, l) => {
            const th = data.theaters.find((x) => x.id === theaterId)
            dispatch({ type: 'updateTheater', id: theaterId, patch: { layouts: { ...th?.layouts, [screen]: l } } })
          }}
          existing={s}
          onCancel={back}
          onSave={(patch) => {
            dispatch({ type: 'updateScreening', id: s.id, patch })
            go(patch.theaterId ? { name: 'theater', id: patch.theaterId } : { name: 'data', focus: 'pile' })
            setToast(t.toast.edited)
          }}
          onDelete={() => {
            if (!confirm(t.toast.deleteConfirm(s.title))) return
            dispatch({ type: 'deleteScreening', id: s.id })
            back()
          }}
        />
      ) : null
      break
    }
    case 'film': {
      const s = data.screenings.find((x) => x.id === view.id)
      const from = view.from
      screen = s ? (
        <FilmPage
          key={s.id}
          screening={s}
          others={data.screenings.filter((x) => x.title.toLowerCase() === s.title.toLowerCase() && x.year === s.year).sort((a, b) => b.date.localeCompare(a.date))}
          theaters={data.theaters}
          onBack={() => go(from ?? { name: 'map' })}
          onEdit={() => go({ name: 'edit', id: s.id })}
          onOpenTheater={(id) => go({ name: 'theater', id })}
        />
      ) : null
      break
    }
    case 'stats':
      screen = <StatsView screenings={data.screenings} theaters={data.theaters} onOpenFilm={(id) => go({ name: 'film', id, from: { name: 'stats' } })} />
      break
    case 'data':
      screen = (
        <BackupView
          data={data}
          sync={sync}
          onRestore={(d) => dispatch({ type: 'replaceAll', data: d })}
          onErase={() => dispatch({ type: 'replaceAll', data: emptyData() })}
          focus={view.focus}
        >
            <ImportView
              theaters={listed}
              allTheaters={data.theaters}
              screenings={data.screenings}
              onImported={(s) => s.length && dispatch({ type: 'addScreenings', screenings: s })}
              onPatch={(id, patch) => dispatch({ type: 'updateScreening', id, patch })}
              onPlace={(id, theaterId) => {
                dispatch({ type: 'updateScreening', id, patch: { theaterId } })
                setToast(t.toast.placed(data.screenings.find((s) => s.id === id)?.title ?? '', theaterName(theaterId)))
              }}
              onPlaceMany={(ids, theaterId) => {
                for (const id of ids) dispatch({ type: 'updateScreening', id, patch: { theaterId } })
                setToast(t.toast.placedMany(ids.length, theaterName(theaterId)))
              }}
              onIgnore={(id) => dispatch({ type: 'deleteScreening', id })}
              onAddCinema={() => { setPickMode({ kind: 'add' }); go({ name: 'map' }) }}
            />
        </BackupView>
      )
      break
  }

  const mapOnPhone = view.name === 'map'
  const viewKey = view.name === 'theater' ? `theater-${view.id}` : view.name === 'edit' || view.name === 'film' ? `${view.name}-${view.id}` : view.name === 'data' ? `data-${view.focus ?? ''}` : view.name

  return (
    <div className={`app${mapOnPhone ? ' with-map' : ''}`}>
      <header className="top">
        <div className="brand"><span className="logo">Platea</span><span className="tag">{t.tagline}</span></div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((tab) => (
            <button key={tab.name} className={activeTab === tab.name ? 'on' : ''} aria-current={activeTab === tab.name ? 'page' : undefined} onClick={() => go({ name: tab.name })}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={tab.icon} /></svg>
              <span>{t.tabs[tab.name]}</span>
            </button>
          ))}
        </nav>
      </header>
      <div className="body">
        <section className="map-pane" aria-label="Map of your cinemas">
          <CinemaMap
            theaters={listed}
            counts={counts}
            selectedId={view.name === 'theater' ? view.id : view.name === 'film' ? data.screenings.find((x) => x.id === view.id)?.theaterId ?? null : null}
            hoverId={view.name === 'map' ? hoverId : null}
            pickMode={pickMode}
            onOpen={(id) => go({ name: 'theater', id })}
            onPick={onPick}
          />
          {pickMode && <div className="map-hint">{pickMode.kind === 'add' ? t.home.hintAdd : t.home.hintMove}</div>}
        </section>
        <main className="panel">
          {toast && <div className="toast" role="status">{toast}</div>}
          <div key={viewKey} className="screen-enter">{screen}</div>
        </main>
      </div>
    </div>
  )
}
