import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore, removedKeys, stable } from './lib/store'
import { useI18n } from './i18n'
import { CinemaMap } from './components/CinemaMap'
import { MapNear } from './components/MapNear'
import { mapStart } from './lib/mapStart'
import { locate, neverAsked, refusePosition, usePosition } from './lib/position'
import { HomePanel } from './components/HomePanel'
import { SearchView } from './components/SearchView'
import { TheaterPage } from './components/TheaterPage'
import { ImportView, PileView } from './components/ImportView'
import { LogView } from './components/LogView'
import { StatsView } from './components/StatsView'
import { StatFilms } from './components/StatFilms'
import type { StatPick } from './lib/stats'
import { FilmPage } from './components/FilmPage'
import { DataView } from './components/DataView'
import { Moved } from './components/Moved'
import { SIGN_IN, useMoved } from './lib/moved'
import { Welcome } from './components/Welcome'
import { FriendsView } from './components/FriendsView'
import { BellView } from './components/BellView'
import { ask } from './lib/ask'
import { useBell } from './lib/bell'
import { FriendPage } from './components/FriendPage'
import { TabBar } from './components/TabBar'
import { MapSheet } from './components/MapSheet'
import { TicketTear, canTear, type Tearing } from './components/TicketTear'
import { useFriends, loadFriendDiary } from './lib/friends'
import { filmsWith, useShared } from './lib/together'
import { useInCinemas } from './lib/inCinemas'
import { todayISO } from './lib/format'
import { inItaly, screeningsOf, useFilmDetails } from './lib/anyFilm'
import { fromEmailLink, useSync } from './lib/sync'
import { hasOwner, safeSet } from './lib/storage'
import { placeFromTags } from './lib/letterboxd'
import type { AppData, Screening } from './types'
import { festivalFullName, festivalKey, FESTIVAL_PINS, festivalPlace, festivalsFromSavedTags, isPlaced, keyFestival, placeKey, placePatch, usedFestivals } from './lib/festivals'
import { FestivalPage } from './components/FestivalPage'
import { isListed } from './data/theaters'
import { useFilmName } from './lib/filmTitle'
import { keepScroll } from './lib/scrollKeep'

type View =
  | { name: 'map' }
  /** films, cinemas and festivals by name */
  | { name: 'search' }
  | { name: 'theater'; id: string }
  | { name: 'festival'; id: string }
  | { name: 'log'; theaterId?: string; festival?: string; prefill?: Partial<Pick<Screening, 'title' | 'date' | 'format' | 'vo' | 'poster' | 'year'>> }
  | { name: 'edit'; id: string }
  /** friendId: a film from a friend's diary (read-only) */
  | { name: 'film'; id: string; from?: View; friendId?: string }
  /** any film, opened from the row of films in cinemas or from the search; id: TMDb's */
  | { name: 'nowFilm'; title: string; year?: number; id?: number; original?: string; poster?: string }
  | { name: 'stats' }
  /** the films behind a number of the statistics; friend: of theirs */
  | { name: 'statFilms'; pick: StatPick; year: number | 'all'; friend?: { id: string; username: string } }
  | { name: 'data'; focus?: 'pile' | 'import' }
  /** create an account or sign in, opened from inside the app (on first launch it shows by itself) */
  | { name: 'account' }
  | { name: 'friends' }
  /** the bell: friends who tagged you */
  | { name: 'bell' }
  /** tab: their map and films, or their statistics */
  | { name: 'friend'; id: string; username: string; theaterId?: string; tab?: 'stats' }

const TABS = [
  { name: 'map', icon: 'M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
  { name: 'log', icon: 'M12 5v14M5 12h14' },
  { name: 'stats', icon: 'M5 20V11M12 20V5M19 20v-7' },
  { name: 'friends', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 3.1a4 4 0 0 1 0 7.8M22 21v-1a6 6 0 0 0-4-5.6' },
] as const

/**
 * What each entry of the browser's history remembers, so the phone's back button walks the app:
 * the screen, what was open over the map, how far down it was scrolled, and the screen before it.
 */
interface Entry { v: View; big: boolean; pick: string | null; /** history steps the open map card and full-screen map take */ over: number; y: number; prev: string; /** what was picked on that screen (see useKept) */ kept?: Record<string, unknown> }
const entry = () => history.state as Entry | null
/** the screen in the history, unless it is one Platea no longer has (films on a cinema's programme, until 2026-12-26) */
const lastView = (): View | undefined => { const v = entry()?.v; return ['nowAll', 'progFilm'].includes(v?.name as string) ? { name: 'map' } : v }
const scroller = () => document.querySelector('.panel')
const scrolled = () => scroller()?.scrollTop || window.scrollY
const scrollTo = (y: number) => { scroller()?.scrollTo(0, y); window.scrollTo(0, y) }

/** set when someone chose to use Platea without an account, with how many films were here then ("films:9") */
const NO_ACCOUNT = 'platea:noAccount'
/**
 * That choice holds, except once there is something to lose: whoever skipped before logging any film
 * (or before the welcome screen said that films are kept) is asked again the next time the app opens.
 */
const skipHolds = (films: number) => {
  const saved = localStorage.getItem(NO_ACCOUNT)
  return !!saved && (films === 0 || Number(saved.split(':')[1]) > 0)
}

const EMPTY_COUNTS = new Map<string, number>()

export default function App() {
  const { data, dispatch, saved } = useStore()
  const { t, lang } = useI18n()
  const name = useFilmName()
  const [view, setView] = useState<View>(() => (fromEmailLink() ? { name: 'account' } : lastView() ?? { name: 'map' }))
  const [toast, setToast] = useState('')
  // the ticket of a film just logged, being torn over the form
  const [tearing, setTearing] = useState<Tearing | null>(null)
  // a cinema tapped on the map: a card over the map with the films seen there
  const [mapPick, setMapPick] = useState<string | null>(null)
  // the map opens full screen from its corner button; Esc or the close button folds it back
  const [mapBig, setMapBig] = useState(false)
  useEffect(() => {
    if (!mapBig) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMap() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mapBig])
  /** films just taken out, and the message that offers to put them back while it is on screen */
  const [undo, setUndo] = useState<{ toast: string; films: Screening[] } | null>(null)
  const undoing = toast && undo?.toast === toast ? undo : null
  // a toast fades by itself after a few seconds; a tap closes it sooner
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), undoing ? 7000 : 3500)
    return () => clearTimeout(id)
  }, [toast, undoing])
  /** takes a film out of the diary; returns the message to show, which carries «Annulla» */
  const takeOut = (id: string) => {
    const film = data.screenings.find((s) => s.id === id)
    if (!film) return ''
    dispatch({ type: 'deleteScreening', id, byHand: true })
    // several in a row are put back together
    const films = [...(undoing?.films ?? []), film]
    const message = t.toast.removed(films.map(name))
    setUndo({ toast: message, films })
    return message
  }
  const putBack = () => {
    if (undoing) dispatch({ type: 'restoreScreenings', screenings: undoing.films })
    setUndo(null)
    setToast('')
  }
  const nowFilms = useInCinemas(lang)
  const sync = useSync(data, dispatch)
  const friends = useFriends(sync.userId)
  const bell = useBell(sync.userId, friends.ready ? friends.friends.filter((f) => f.incoming && !f.accepted).map((f) => f.id) : null)
  const [noAccount, setNoAccount] = useState(() => skipHolds(data.screenings.length))
  // Platea has a new address and this is the old one
  const moved = useMoved()
  const [movedLater, setMovedLater] = useState(false)
  // shown on the welcome screen after signing out
  const [goodbye, setGoodbye] = useState('')
  const choosingPassword = !!sync.userId && sync.recovering
  const firstLaunch = sync.enabled && !sync.userId && !sync.session && !noAccount
  // the position is asked once, on opening; never right after the account screen: then it waits for the next opening
  const [askPlace] = useState(() => !firstLaunch && neverAsked())
  const canAskPlace = useRef(false)
  // not over the account screens, a film being written down or the notice of the new address
  canAskPlace.current = !firstLaunch && !choosingPassword && !(moved && !movedLater) && !mapPick && !['account', 'log', 'edit'].includes(view.name)
  useEffect(() => {
    if (!askPlace) return
    const id = setTimeout(async () => {
      if (!canAskPlace.current || !neverAsked() || document.querySelector('dialog[open]')) return
      if (await ask(t.place.ask)) locate()
      else if (neverAsked()) refusePosition()
    }, 1200)
    return () => clearTimeout(id)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // a friend's diary, read from the cloud each time you open their map (never stored on this device)
  const friendId = view.name === 'friend' ? view.id : view.name === 'film' && view.friendId ? view.friendId : view.name === 'statFilms' && view.friend ? view.friend.id : null
  const diaries = useRef(new Map<string, AppData>())
  const [friendDiary, setFriendDiary] = useState<{ id: string; state: 'loading' | 'ready' | 'empty' | 'error'; data: AppData | null }>({ id: '', state: 'loading', data: null })
  useEffect(() => {
    if (!friendId) return
    let live = true
    // opened before: it shows at once while the latest copy arrives
    const last = diaries.current.get(friendId)
    setFriendDiary({ id: friendId, state: last ? 'ready' : 'loading', data: last ?? null })
    loadFriendDiary(friendId)
      .then((d) => {
        if (!live) return
        if (d && last && stable(d) === stable(last)) return
        if (d) diaries.current.set(friendId, d)
        else diaries.current.delete(friendId)
        setFriendDiary({ id: friendId, state: d ? 'ready' : 'empty', data: d })
      })
      .catch(() => live && !last && setFriendDiary({ id: friendId, state: 'error', data: null }))
    return () => { live = false }
  }, [friendId])
  // they go with the account, whose friends they are
  useEffect(() => () => diaries.current.clear(), [sync.userId])
  // when you open the Friends tab, pick up new requests
  useEffect(() => { if (view.name === 'friends' || view.name === 'bell') friends.refresh(); if (view.name === 'bell') bell.refresh() }, [view.name]) // eslint-disable-line react-hooks/exhaustive-deps
  // films waiting for a cinema whose tag now matches one (e.g. a cinema added later)
  useEffect(() => {
    for (const p of placeFromTags(data.screenings, data.theaters)) dispatch({ type: 'updateScreening', id: p.id, patch: { theaterId: p.theaterId } })
    for (const p of festivalsFromSavedTags(data.screenings, data.theaters)) dispatch({ type: 'updateScreening', id: p.id, patch: p.patch })
  }, [data.screenings, data.theaters, dispatch])

  // the phone's (or browser's) back and forward buttons
  // the app reloads itself for a new version: it opens again where you were
  const scrollBack = useRef<number | null>(entry()?.y || null)
  /** set from asking the browser to step back until it has: a second quick tap must not step twice */
  const stepping = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stepBack = (steps = 1) => {
    if (stepping.current !== null) return
    stepping.current = setTimeout(() => { stepping.current = null }, 600)
    history.go(-steps)
  }
  /** the screen reached with the phone's own back swipe, already animated by the browser: it must not fade in again */
  const [swipedTo, setSwipedTo] = useState<View | null>(null)
  /** set while stepping back out of a finished edit: the message to show on arrival */
  const leaving = useRef<string | null>(null)
  /** set while stepping back to the page a film was logged from */
  const logged = useRef(false)
  const viewRef = useRef(view)
  viewRef.current = view
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const start = () => history.replaceState({ v: viewRef.current, big: false, pick: null, over: 0, y: entry()?.y ?? 0, prev: entry()?.prev ?? '', kept: entry()?.kept } satisfies Entry, '')
    start()
    const onPop = (ev: PopStateEvent) => {
      if (stepping.current !== null) { clearTimeout(stepping.current); stepping.current = null }
      const e = entry()
      const message = leaving.current ?? ''
      const loggedNow = logged.current
      logged.current = false
      leaving.current = null
      if (!e?.v) { start(); return }
      scrollBack.current = e.y
      setSwipedTo((ev as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition ? e.v : null)
      setView(lastView()!)
      setMapBig(e.big)
      setMapPick(e.pick)
      // back from the log form after saving: the ticket goes on tearing, then says so itself
      if (!loggedNow) { setTearing(null); setToast(message) }
    }
    const onHide = () => keepScroll(scrolled())
    window.addEventListener('popstate', onPop)
    window.addEventListener('pagehide', onHide)
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('pagehide', onHide) }
  }, [])
  useLayoutEffect(() => {
    const y = scrollBack.current
    if (y === null) return
    scrollBack.current = null
    scrollTo(y)
    // again once posters and lists have their height
    const id = requestAnimationFrame(() => scrollTo(y))
    return () => cancelAnimationFrame(id)
  }, [view, mapBig, mapPick])

  const push = (e: Omit<Entry, 'y' | 'prev' | 'kept'>, replace = false) => {
    const now = entry()
    // the same screen (e.g. with the map card open over it) keeps what was picked on it
    const kept = JSON.stringify(e.v) === JSON.stringify(now?.v) ? now?.kept : undefined
    if (replace) { history.replaceState({ ...e, y: 0, prev: now?.prev ?? '', kept } satisfies Entry, ''); return }
    history.replaceState({ ...now, y: scrolled() }, '')
    history.pushState({ ...e, y: 0, prev: JSON.stringify(now?.v ?? ''), kept } satisfies Entry, '')
  }
  /** opens the full-screen map or a cinema's card over it; back closes them */
  const openOver = (big: boolean, pick: string | null, v: View = view) => {
    const now = entry()
    // tapping another pin swaps the card instead of stacking one more step
    const swap = !!mapPick && !!pick && big === mapBig
    push({ v, big, pick, over: (now?.over ?? 0) + (swap ? 0 : 1) }, swap)
    setView(v); setMapBig(big); setMapPick(pick)
  }
  const closeOver = (steps: number) => {
    const over = entry()?.over ?? 0
    if (over >= steps && steps > 0) stepBack(steps)
    else { setMapBig(false); setMapPick(null) }
  }
  const closeMap = () => closeOver(entry()?.over ?? 0)
  const closePick = () => {
    if (mapBig && (entry()?.over ?? 0) < 2) { push({ v: view, big: true, pick: null, over: 1 }, true); setMapPick(null) } else closeOver(1)
  }

  // the old "Importa" tab now lives inside "Dati": any leftover reference lands on its "Da collocare" section
  const go = (to: View | { name: 'import' }, replace = false, /** the same page with something else in it: don't scroll */ stay = false) => {
    const v: View = to.name === 'import' ? { name: 'data', focus: 'pile' } : to
    // tapping the tab you are already on just goes back to the top
    push({ v, big: false, pick: null, over: 0 }, replace || (JSON.stringify(v) === JSON.stringify(view) && !mapBig && !mapPick))
    setView(v); setToast(''); setMapBig(false); setMapPick(null)
    if (!stay) scrollTo(0)
  }
  /** the ‹ button of a page: a real step back when that is where you came from, so the scroll position returns too */
  const goBack = (to: View) => { if (entry()?.prev === JSON.stringify(to)) stepBack(); else go(to) }
  /** done editing: back to the screen the film was opened from, past its page; `home` when there is no such screen */
  const leaveEdit = (home: View, message = '') => {
    if (leaving.current !== null) return
    const prev = entry()?.prev
    if (prev && JSON.parse(prev).name === 'film') {
      leaving.current = message
      stepBack(2)
    } else { go(home, true); setToast(message) }
  }
  /** a film was logged: its cinema's page takes the place of the form, so that back doesn't return to it */
  const leaveLog = (s: Tearing['screening']) => {
    const home = homeOf(s)
    // opened from that very page: step back to it, or it would be in the history twice
    if (entry()?.prev === JSON.stringify(home) && stepping.current === null) { logged.current = true; stepBack() } else go(home, true)
  }
  const afterLog = (s: Tearing['screening']) => { leaveLog(s); sayLogged(s) }
  const sayLogged = (s: Tearing['screening']) => setToast(t.toast.saved(name(s), isPlaced(s) ? theaterName(placeKey(s)!) : null))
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
    for (const s of data.screenings) { const k = placeKey(s); if (k) m.set(k, (m.get(k) ?? 0) + 1) }
    return m
  }, [data.screenings])
  // the map also shows the festivals
  const mapPlaces = useMemo(() => [...listed, ...FESTIVAL_PINS], [listed])
  const { from: position } = usePosition()
  const start = useMemo(() => mapStart(mapPlaces, counts, position), [mapPlaces, counts, position])
  const [toYou, setToYou] = useState(0)
  const festivalNames = useMemo(() => usedFestivals(data.screenings), [data.screenings])
  /** a cinema's or a festival's name, from its key on the map or in a picker */
  const theaterName = (id: string) => { const f = keyFestival(id); return f ? festivalFullName(f) : cinemaName(id) }
  const cinemaName = (id: string) => data.theaters.find((x) => x.id === id)?.name ?? ''
  // one the form can show: not a cinema that is hidden by now (MO.CA)
  const listedIds = useMemo(() => new Set(listed.map((x) => x.id)), [listed])
  const lastTheaterId = data.screenings.filter((s) => s.theaterId && listedIds.has(s.theaterId)).sort((a, b) => b.date.localeCompare(a.date))[0]?.theaterId ?? 'eden'
  // on a friend's map the pins, counts and selection are theirs
  const friendView = friendId && friendDiary.id === friendId ? friendDiary : null
  const friendMap = useMemo(() => {
    const d = friendView?.data
    if (!d) return null
    const used = new Set(d.screenings.map((s) => s.theaterId).filter(Boolean) as string[])
    const mine = new Set(data.theaters.map((x) => x.id))
    const all = [...data.theaters, ...d.theaters.filter((x) => !mine.has(x.id) && used.has(x.id))]
    const counts = new Map<string, number>()
    for (const s of d.screenings) { const k = placeKey(s); if (k) counts.set(k, (counts.get(k) ?? 0) + 1) }
    return { all, theaters: [...all.filter((x) => isListed(x, used.has(x.id))), ...FESTIVAL_PINS], counts }
  }, [friendView?.data, data.theaters])
  // your films, also marked with the friends who tagged you on them; the open friend's tags come from their latest diary
  const tagged = useMemo(() => {
    const d = friendView?.data
    if (!d || !friendId) return bell.tags
    return [...bell.tags.filter((x) => x.friendId !== friendId), ...d.screenings.filter((s) => s.with?.some((c) => c.id === sync.userId)).map((film) => ({ friendId, film }))]
  }, [bell.tags, friendView?.data, friendId, sync.userId])
  const shared = useShared(data.screenings, tagged, friends.friends)
  const activeTab = view.name === 'friend' || view.name === 'bell' ? 'friends' : view.name === 'statFilms' ? (view.friend ? 'friends' : 'stats') : view.name === 'search' || view.name === 'theater' || view.name === 'festival' || view.name === 'nowFilm' ? 'map' : view.name === 'edit' ? 'log' : view.name === 'film' ? (view.friendId || view.from?.name === 'friend' ? 'friends' : view.from?.name === 'stats' || view.from?.name === 'statFilms' ? 'stats' : view.from?.name === 'data' ? 'data' : 'map') : view.name

  /** where a film lives in the app: its cinema's page, its festival's, or the films still to place */
  const homeOf = (s: Pick<Screening, 'theaterId' | 'festival'>): View => (s.festival ? { name: 'festival', id: s.festival } : s.theaterId ? { name: 'theater', id: s.theaterId } : { name: 'data', focus: 'pile' })
  const viewed = view.name === 'film' ? data.screenings.find((x) => x.id === view.id) : undefined
  const viewedPlace = viewed ? placeKey(viewed) : null

  // cinema card under the pointer in the list, echoed on its map pin
  const [hoverId, setHoverId] = useState<string | null>(null)

  // a film opened from the search or the row: what TMDb knows of it
  const onNow = view.name === 'nowFilm' ? nowFilms.find((x) => (view.id ? x.id === view.id : x.title === view.title && x.year === view.year)) : undefined
  const details = useFilmDetails(view.name === 'nowFilm' ? view.id ?? onNow?.id : undefined)

  // back to a film that was deleted meanwhile (or signed out of): nothing to show, so home
  const missing = (view.name === 'edit' || (view.name === 'film' && !view.friendId)) && !data.screenings.some((x) => x.id === view.id)
  useEffect(() => { if (missing && leaving.current === null) go({ name: 'map' }, true) }, [missing]) // eslint-disable-line react-hooks/exhaustive-deps

  // signed in: the welcome screen gives way to where you were
  useEffect(() => {
    if (!sync.userId) return
    setGoodbye('')
    localStorage.removeItem(NO_ACCOUNT)
    setNoAccount(false)
    if (view.name !== 'account' || sync.recovering) return
    const expired = sync.error === 'badLink'
    if (entry()?.prev && !expired) stepBack()
    else { go({ name: 'map' }, true); if (expired) setToast(t.sync.badLinkIn) }
  }, [sync.userId, sync.recovering, view.name]) // eslint-disable-line react-hooks/exhaustive-deps

  let screen: React.ReactNode
  switch (view.name) {
    case 'map':
      screen = (
        <HomePanel
          theaters={listed}
          screenings={data.screenings}
          nowFilms={nowFilms}
          onOpenFilm={(f) => go({ name: 'nowFilm', id: f.id, title: f.title, year: f.year, original: f.original, poster: f.poster })}
          onOpenSeen={(id) => go({ name: 'film', id })}
          onOpenTheater={(id) => { setHoverId(null); go({ name: 'theater', id }) }}
          onOpenFestival={(id) => { setHoverId(null); go({ name: 'festival', id }) }}
          onHover={setHoverId}
          onSearch={() => go({ name: 'search' })}
          onGoImport={() => go({ name: 'data', focus: 'import' })}
          onGoPile={() => go({ name: 'data', focus: 'pile' })}
          onGoLog={() => go({ name: 'log' })}
        />
      )
      break
    case 'search':
      screen = (
        <SearchView
          theaters={listed}
          screenings={data.screenings}
          nowFilms={nowFilms}
          onOpenFilm={(f) => go({ name: 'nowFilm', id: f.id, title: f.title, year: f.year, original: f.original, poster: f.poster })}
          onOpenSeen={(id) => go({ name: 'film', id })}
          onOpenTheater={(id) => { setHoverId(null); go({ name: 'theater', id }) }}
          onOpenFestival={(id) => { setHoverId(null); go({ name: 'festival', id }) }}
          onHover={setHoverId}
          onBack={() => (entry()?.prev ? stepBack() : go({ name: 'map' }))}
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
          // to where it was opened from: the film whose cinemas you were looking at, the map with its card open
          onBack={() => (entry()?.prev ? stepBack() : go({ name: 'map' }))}
          fromList={!entry()?.prev || (JSON.parse(entry()!.prev) as View | '' || { name: 'map' }).name === 'map'}
          onUpdate={(patch) => dispatch({ type: 'updateTheater', id: th.id, patch })}
          onEdit={(id) => go({ name: 'film', id, from: { name: 'theater', id: th.id } })}
          onLogHere={() => go({ name: 'log', theaterId: th.id })}
        />
      ) : null
      break
    }
    case 'festival': {
      const v = view
      screen = (
        <FestivalPage
          key={v.id}
          id={v.id}
          films={data.screenings.filter((s) => s.festival === v.id)}
          theaters={data.theaters}
          onBack={() => (entry()?.prev ? stepBack() : go({ name: 'map' }))}
          onOpenFilm={(id) => go({ name: 'film', id, from: v })}
          onLogHere={() => go({ name: 'log', festival: v.id })}
        />
      )
      break
    }
    case 'log':
      screen = (
        <LogView
          key={`${view.theaterId ?? view.festival ?? 'log'}-${view.prefill?.title ?? ''}`}
          prefill={view.prefill}
          theaters={listed}
          diary={data.screenings}
          usedScreens={usedScreens}
          friends={friends.friends}
          onLayout={(theaterId, screen, l) => {
            const th = data.theaters.find((x) => x.id === theaterId)
            dispatch({ type: 'updateTheater', id: theaterId, patch: { layouts: { ...th?.layouts, [screen]: l } } })
          }}
          defaultTheaterId={view.theaterId ?? lastTheaterId}
          openedAt={view.theaterId}
          openedFestival={view.festival}
          usedFestivals={festivalNames}
          onSave={(s) => {
            dispatch({ type: 'addScreenings', screenings: [{ ...s, id: crypto.randomUUID(), source: 'manual' }] })
            const from = canTear() ? document.querySelector('.log-form .log-stage')?.getBoundingClientRect() : undefined
            if (!from) { afterLog(s); return }
            // folds the keyboard, and Enter can't save the film twice
            ;(document.activeElement as HTMLElement | null)?.blur()
            setTearing({ screening: s, venue: s.theaterId ? cinemaName(s.theaterId) : undefined, from })
          }}
        />
      )
      break
    case 'edit': {
      const s = data.screenings.find((x) => x.id === view.id)
      const home: View = s ? homeOf(s) : { name: 'map' }
      // opened from the film's page: ‹ returns there
      const back = () => (entry()?.prev ? stepBack() : go(home))
      screen = s ? (
        <LogView
          key={s.id}
          // a film logged at a hidden cinema (MO.CA) keeps its cinema in the picker while you edit it
          theaters={listed.some((x) => x.id === s.theaterId) ? listed : [...listed, ...data.theaters.filter((x) => x.id === s.theaterId)]}
          diary={data.screenings}
          usedScreens={usedScreens}
          friends={friends.friends}
          onLayout={(theaterId, screen, l) => {
            const th = data.theaters.find((x) => x.id === theaterId)
            dispatch({ type: 'updateTheater', id: theaterId, patch: { layouts: { ...th?.layouts, [screen]: l } } })
          }}
          existing={s}
          usedFestivals={festivalNames}
          onCancel={back}
          onSave={(patch) => {
            dispatch({ type: 'updateScreening', id: s.id, patch })
            leaveEdit(homeOf(patch), t.toast.edited)
          }}
          onDelete={async () => {
            if (!await ask({ ...t.toast.deleteConfirm, danger: true, film: s, cinema: data.theaters.find((x) => x.id === s.theaterId)?.name })) return
            leaveEdit(home, takeOut(s.id))
          }}
        />
      ) : null
      break
    }
    case 'film': {
      const pool = view.friendId ? friendView?.data?.screenings ?? [] : shared
      const s = pool.find((x) => x.id === view.id)
      const from = view.from
      // a friend's film opened from their page or from their statistics: their map is one tap away
      const theirPage = from?.name === 'friend' ? from : from?.name === 'statFilms' && from.friend ? { name: 'friend' as const, ...from.friend } : from?.name === 'bell' && view.friendId ? { name: 'friend' as const, id: view.friendId, username: friends.friends.find((f) => f.id === view.friendId)?.username ?? '?' } : null
      screen = s ? (
        <FilmPage
          key={s.id}
          screening={s}
          others={pool.filter((x) => x.year === s.year && (x.title.toLowerCase() === s.title.toLowerCase() || name(x) === name(s))).sort((a, b) => b.date.localeCompare(a.date))}
          theaters={view.friendId ? friendMap?.all ?? data.theaters : data.theaters}
          theirs={!!view.friendId}
          friends={view.friendId ? undefined : friends.friends}
          me={view.friendId ? sync.userId : undefined}
          onOpenFriend={(id, username) => go({ name: 'friend', id, username })}
          // to the screen it was opened from as it was, e.g. the map with the cinema's card open
          onBack={() => (entry()?.prev ? stepBack() : go(from ?? { name: 'map' }))}
          onEdit={view.friendId ? undefined : (id) => go({ name: 'edit', id })}
          onRate={view.friendId ? undefined : (id, rating) => dispatch({ type: 'updateScreening', id, patch: { rating } })}
          onOpenFestival={(id) => (view.friendId ? theirPage && go({ ...theirPage, tab: undefined, theaterId: festivalKey(id) }) : go({ name: 'festival', id }))}
          onOpenTheater={(id) => (view.friendId && theirPage ? go({ ...theirPage, tab: undefined, theaterId: id }) : go({ name: 'theater', id }))}
        />
      ) : view.friendId ? <p className="sub">{!friendView || friendView.state === 'loading' ? t.friends.loading : friendView.state === 'error' ? t.friends.loadError : t.bell.gone}</p> : null
      break
    }
    case 'nowFilm': {
      const v = view
      const year = details?.year ?? v.year
      const mine = screeningsOf(shared, { titles: [v.title, v.original, ...(details?.titles ?? [])].filter((x) => !!x) as string[], years: [year] })
      const poster = v.poster ?? onNow?.poster
      screen = (
        <FilmPage
          key={v.id ?? v.title}
          screening={mine[0]}
          film={{ title: v.title, year, poster }}
          others={mine}
          inItaly={inItaly(!!onNow, details)}
          theaters={data.theaters}
          friends={friends.friends}
          onOpenFriend={(id, username) => go({ name: 'friend', id, username })}
          onBack={() => (entry()?.prev ? stepBack() : go({ name: 'map' }))}
          onEdit={(id) => go({ name: 'edit', id })}
          onRate={(id, rating) => dispatch({ type: 'updateScreening', id, patch: { rating } })}
          onOpenTheater={(id) => go({ name: 'theater', id })}
          onOpenFestival={(id) => go({ name: 'festival', id })}
        >
          {!mine.length && <button type="button" className="btn ghost" onClick={() => go({ name: 'log', prefill: { title: v.title, year, date: todayISO(), poster } })}>{t.where.logIt}</button>}
        </FilmPage>
      )
      break
    }
    case 'stats':
      screen = <StatsView screenings={shared} onRuntimes={(found) => dispatch({ type: 'runtimes', found })} friends={friends.friends} theaters={data.theaters} onOpenFilm={(id) => go({ name: 'film', id, from: { name: 'stats' } })} onOpenFestival={(id) => go({ name: 'festival', id })} onPick={(pick, year) => go({ name: 'statFilms', pick, year })} />
      break
    case 'statFilms': {
      const v = view
      screen = v.friend && !friendView?.data ? <p className="sub">{friendView?.state === 'error' ? t.friends.loadError : t.friends.loading}</p> : (
        <StatFilms
          pick={v.pick}
          year={v.year}
          screenings={v.friend ? friendView!.data!.screenings : shared}
          theaters={v.friend ? friendMap!.all : data.theaters}
          onBack={() => goBack(v.friend ? { name: 'friend', ...v.friend, tab: 'stats' } : { name: 'stats' })}
          onOpenFilm={(id) => go({ name: 'film', id, friendId: v.friend?.id, from: v })}
          onOpenTheater={v.friend ? undefined : (id) => go({ name: 'theater', id })}
          friends={v.friend ? undefined : friends.friends}
          onOpenFriend={v.friend ? undefined : (id, username) => go({ name: 'friend', id, username })}
        />
      )
      break
    }
    case 'friends':
      screen = (
        <FriendsView
          friends={friends}
          signedIn={!!sync.userId || (sync.enabled && sync.session)}
          onSay={setToast}
          onGoSignIn={() => go({ name: 'account' })}
          onOpenFriend={(id, username) => go({ name: 'friend', id, username })}
        />
      )
      break
    case 'bell':
      screen = (
        <BellView
          bell={bell}
          friends={friends}
          onSay={setToast}
          theaters={data.theaters}
          onBack={() => (entry()?.prev ? stepBack() : go({ name: 'map' }))}
          onOpen={(x) => {
            // a copy of their diary from before the tag would not have this film
            if (!diaries.current.get(x.friendId)?.screenings.some((s) => s.id === x.film.id)) diaries.current.delete(x.friendId)
            go({ name: 'film', id: x.film.id, friendId: x.friendId, from: { name: 'bell' } })
          }}
        />
      )
      break
    case 'friend': {
      const v = view
      // from a film you saw together, not from one in their diary
      const before = entry()?.prev ? (JSON.parse(entry()!.prev) as View) : null
      const fromFilm = (before?.name === 'film' && !before.friendId)
      screen = (
        <FriendPage
          username={v.username}
          screenings={friendView?.data?.screenings ?? null}
          theaters={friendMap?.all ?? data.theaters}
          together={filmsWith(v.id, shared, tagged)}
          onOpenTogether={(id, theirs) => go({ name: 'film', id, friendId: theirs ? v.id : undefined, from: v })}
          state={friendView?.state ?? 'loading'}
          theaterId={v.theaterId ?? null}
          tab={v.tab ?? 'map'}
          // in place of the other tab, so that back leaves the friend's page
          onTab={(tab) => go({ ...v, theaterId: undefined, tab: tab === 'stats' ? tab : undefined }, true, true)}
          onOpenFestival={(id) => go({ ...v, tab: undefined, theaterId: festivalKey(id) })}
          onPickTheater={(id) => go({ ...v, theaterId: id ?? undefined })}
          onOpenFilm={(id) => go({ name: 'film', id, friendId: v.id, from: v })}
          onPick={(pick, year) => go({ name: 'statFilms', pick, year, friend: { id: v.id, username: v.username } })}
          fromFilm={fromFilm}
          onBack={() => (fromFilm ? stepBack() : goBack({ name: 'friends' }))}
          onRemove={() => { diaries.current.delete(v.id); friends.remove(v.id); go({ name: 'friends' }, true) }}
        />
      )
      break
    }
    case 'data':
      screen = (
        <DataView
          data={data}
          sync={sync}
          username={friends.username}
          focus={view.focus}
          onRestore={(d) => dispatch({ type: 'replaceAll', data: d })}
          onErase={async () => { await sync.eraseDevice(); go({ name: 'map' }, true) }}
          onDeleteAccount={async () => {
            if (!await sync.deleteAccount()) { setToast(t.data.deleteAccountFailed); return }
            setGoodbye(t.data.accountDeleted)
            go({ name: 'map' }, true)
          }}
          onSignOut={async () => {
            const safe = await sync.signOut()
            setGoodbye(safe ? t.sync.signedOut : t.sync.signedOutKept)
            go({ name: 'map' }, true)
          }}
          onJoin={() => go({ name: 'account' })}
          importer={
            <ImportView
              synced={!!sync.userId}
              allTheaters={data.theaters}
              screenings={data.screenings}
              takenOut={removedKeys(data)}
              onImported={(s) => s.length && dispatch({ type: 'addScreenings', screenings: s })}
              onPatch={(id, patch) => dispatch({ type: 'updateScreening', id, patch })}
              onIgnore={(id) => dispatch({ type: 'deleteScreening', id })}
            />
          }
          pile={
            <PileView
              theaters={listed}
              screenings={data.screenings}
              onPlace={(id, theaterId) => {
                dispatch({ type: 'updateScreening', id, patch: placePatch(theaterId) })
                const film = data.screenings.find((s) => s.id === id)
                setToast(t.toast.placed(film ? name(film) : '', theaterName(theaterId)))
              }}
              onPlaceMany={(ids, theaterId) => {
                for (const id of ids) dispatch({ type: 'updateScreening', id, patch: placePatch(theaterId) })
                setToast(t.toast.placedMany(ids.length, theaterName(theaterId)))
              }}
              onIgnore={(id) => setToast(takeOut(id))}
              onOpenFilm={(id) => go({ name: 'film', id, from: { name: 'data', focus: 'pile' } })}
            />
          }
        />
      )
      break
  }

  if (moved && !movedLater && !choosingPassword && view.name !== 'log' && view.name !== 'edit') {
    return <Moved to={moved} sync={sync} films={data.screenings.length} onLater={() => { sync.clearError(); sync.endReset(); setMovedLater(true) }} />
  }

  if (firstLaunch || choosingPassword || (view.name === 'account' && !sync.userId)) {
    const inside = view.name === 'account' && !firstLaunch && !choosingPassword
    return (
      <Welcome
        sync={sync}
        films={hasOwner() ? 0 : data.screenings.length}
        returning={hasOwner() || (!!goodbye && goodbye !== t.data.accountDeleted) || location.hash === SIGN_IN}
        note={goodbye}
        onSkip={() => {
          safeSet(NO_ACCOUNT, `films:${data.screenings.length}`)
          setNoAccount(true)
          setGoodbye('')
          sync.clearError(); sync.endReset()
          if (view.name === 'account') go({ name: 'map' }, true)
        }}
        onClose={inside ? () => { sync.clearError(); sync.endReset(); if (entry()?.prev) stepBack(); else go({ name: 'map' }, true) } : undefined}
      />
    )
  }

  // also over a friend's statistics: if it left, their whole page would jump up under the finger
  const mapOnPhone = view.name === 'map' || view.name === 'friend'
  // on the computer the map stays beside the pages about places, the others take the whole window
  const beside = mapOnPhone || view.name === 'search' || view.name === 'theater' || view.name === 'festival'
  // the sections carry their name in the header, the pages inside them only the way back (phone)
  const depth = view.name === 'map' ? 'home' : view.name === 'log' || view.name === 'stats' || view.name === 'friends' || view.name === 'data' ? 'section' : 'inner'
  const viewKey = view.name === 'theater' ? `theater-${view.id}` : view.name === 'festival' ? `festival-${view.id}` : view.name === 'edit' || view.name === 'film' ? `${view.name}-${view.id}` : view.name === 'data' ? `data-${view.focus ?? ''}` : view.name === 'friend' ? `friend-${view.id}` : view.name === 'statFilms' ? `stat-${JSON.stringify(view.pick)}-${view.year}` : view.name

  return (
    <div className={`app ${depth}${mapOnPhone ? ' with-map' : ''}${beside ? ' beside' : ''}${mapBig ? ' map-big' : ''}`}>
      <header className="top">
        <button type="button" className="brand logo" aria-label={t.aria.home} onClick={() => go({ name: 'map' })}>Platea</button>
        <TabBar tabs={TABS.map((tab) => ({ ...tab, label: t.tabs[tab.name] }))} active={activeTab} label={t.aria.sections} onPick={(name) => go({ name })} />
        <div className="top-tools">
          <button type="button" className="top-tool search-tool" aria-label={t.aria.search} onClick={() => go({ name: 'search' })}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5" /></svg>
          </button>
          <button type="button" className="btn top-log" aria-current={view.name === 'log' ? 'page' : undefined} onClick={() => go({ name: 'log' })}>{t.tabs.log}</button>
        {sync.userId && (
          <button type="button" className={`top-tool${view.name === 'bell' ? ' on' : ''}`} aria-label={t.bell.open(bell.unseen)} onClick={() => go({ name: 'bell' })}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2.2 2.2 0 0 0 4 0" /></svg>
            {bell.unseen > 0 && <span key={bell.unseen} className="bell-count" aria-hidden="true">{bell.unseen > 9 ? '9+' : bell.unseen}</span>}
          </button>
        )}
          <button type="button" className={`top-tool${view.name === 'data' ? ' on' : ''}`} aria-label={t.data.title} onClick={() => go({ name: 'data' })}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.2a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM4.5 20.5c.6-4 3.7-6.2 7.5-6.2s6.9 2.2 7.5 6.2" /></svg>
          </button>
        </div>
      </header>
      <div className="body">
        <section className="map-pane" aria-label={t.aria.map}>
          <CinemaMap
            theaters={view.name === 'friend' ? friendMap?.theaters ?? mapPlaces : mapPlaces}
            counts={view.name === 'friend' ? friendMap?.counts ?? EMPTY_COUNTS : counts}
            selectedId={mapPick ?? (view.name === 'friend' ? view.theaterId ?? null : view.name === 'theater' ? view.id : view.name === 'festival' ? festivalKey(view.id) : view.name === 'film' && !view.friendId ? viewedPlace : null)}
            hoverId={view.name === 'map' || view.name === 'search' ? hoverId : null}
            start={start}
            toYou={toYou}
            onOpen={(id) => {
              // on a phone the small map has no room for the card: it opens full screen
              openOver(mapBig || matchMedia('(max-width: 860px)').matches, id, view.name === 'friend' ? { ...view, theaterId: id } : view)
            }}
          />
          {mapPick && (() => {
            const fv = view.name === 'friend' ? view : null
            const fest = keyFestival(mapPick)
            const th = fest ? festivalPlace(fest) : (fv ? friendMap?.all : data.theaters)?.find((x) => x.id === mapPick)
            if (!th) return null
            const films = (fv ? friendView?.data?.screenings ?? [] : data.screenings).filter((x) => placeKey(x) === th.id).sort((a, b) => b.date.localeCompare(a.date))
            return (
              <MapSheet
                key={th.id}
                theater={th}
                films={films}
                festival={!!fest}
                onClose={closePick}
                onOpenFilm={(id) => go(fv ? { name: 'film', id, friendId: fv.id, from: { ...fv, theaterId: th.id } } : { name: 'film', id, from: fest ? { name: 'festival', id: fest } : { name: 'theater', id: th.id } })}
                onOpenTheater={fv ? undefined : () => go(fest ? { name: 'festival', id: fest } : { name: 'theater', id: th.id })}
              />
            )
          })()}
          {!mapPick && view.name !== 'friend' && <MapNear wide={start.kind === 'italy'} onGo={() => setToYou((n) => n + 1)} onFail={() => setToast(t.where.noPosition)} />}
          <button type="button" className="map-toggle" onClick={() => (mapBig ? closeMap() : openOver(true, null))} aria-expanded={mapBig} aria-label={mapBig ? t.map.close : t.map.expand}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={mapBig ? 'M6 6l12 12M18 6L6 18' : 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7'} />
            </svg>
          </button>
        </section>
        <main className="panel">
          {!saved && <div className="banner error full" role="alert">{t.storageFull}</div>}
          {toast && <div className="toast-spot">{undoing
            ? <div key={toast} className="toast undo" role="status"><span>{toast}</span><button type="button" onClick={putBack}>{t.toast.undo}</button></div>
            : <button key={toast} type="button" className="toast" role="status" onClick={() => setToast('')}>{toast}</button>}</div>}
          <div key={viewKey} className={view === swipedTo ? 'still' : 'screen-enter'}>{screen}</div>
        </main>
      </div>
      {tearing && <TicketTear ticket={tearing} onCovered={() => leaveLog(tearing.screening)} onDone={() => { setTearing(null); sayLogged(tearing.screening) }} />}
    </div>
  )
}
