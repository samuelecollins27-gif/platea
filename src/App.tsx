import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore, removedKeys, stable } from './lib/store'
import { useI18n } from './i18n'
import { CinemaMap } from './components/CinemaMap'
import { MapNear } from './components/MapNear'
import { mapStart } from './lib/mapStart'
import { usePosition } from './lib/position'
import { HomePanel } from './components/HomePanel'
import { WhereOn } from './components/WhereOn'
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
import { useShowtimes, formatFromVersion, niceTitle } from './lib/showtimes'
import { findNow, nowShowing } from './lib/nowShowing'
import { todayISO } from './lib/format'
import { useSeen } from './lib/filmId'
import { fromEmailLink, useSync } from './lib/sync'
import { hasOwner, safeSet } from './lib/storage'
import { placeFromTags } from './lib/letterboxd'
import type { AppData, Screening } from './types'
import { customFestivals, festivalFullName, festivalKey, FESTIVAL_PINS, festivalPlace, festivalsFromSavedTags, isPlaced, keyFestival, placeKey, placePatch } from './lib/festivals'
import { FestivalPage } from './components/FestivalPage'
import { isListed } from './data/theaters'
import { useFilmName } from './lib/filmTitle'
import { keepScroll } from './lib/scrollKeep'

type View =
  | { name: 'map' }
  | { name: 'theater'; id: string }
  | { name: 'festival'; id: string }
  | { name: 'log'; theaterId?: string; festival?: string; prefill?: Partial<Pick<Screening, 'title' | 'date' | 'format' | 'vo' | 'poster'>> }
  | { name: 'edit'; id: string }
  /** friendId: a film from a friend's diary (read-only) */
  | { name: 'film'; id: string; from?: View; friendId?: string }
  /** a film on a cinema's programme (title as the cinema writes it) */
  | { name: 'progFilm'; theaterId: string; title: string; day: string }
  /** a film showing now: which cinemas have it, and when */
  | { name: 'nowFilm'; title: string }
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
  { name: 'log', icon: 'M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM12 7v12' },
  { name: 'stats', icon: 'M5 20V11M12 20V5M19 20v-7' },
  { name: 'friends', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 3.1a4 4 0 0 1 0 7.8M22 21v-1a6 6 0 0 0-4-5.6' },
  { name: 'data', icon: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3' },
] as const

/**
 * What each entry of the browser's history remembers, so the phone's back button walks the app:
 * the screen, what was open over the map, how far down it was scrolled, and the screen before it.
 */
interface Entry { v: View; big: boolean; pick: string | null; /** history steps the open map card and full-screen map take */ over: number; y: number; prev: string; /** what was picked on that screen (see useKept) */ kept?: Record<string, unknown> }
const entry = () => history.state as Entry | null
/** the screen in the history, unless it is one Platea no longer has (all the films on now, for an hour on 2026-12-26) */
const lastView = (): View | undefined => { const v = entry()?.v; return (v?.name as string) === 'nowAll' ? { name: 'map' } : v }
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
  const { t } = useI18n()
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
  const showtimes = useShowtimes()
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
  // films with a show still to come, each with the cinemas that have it, only those shows, and whether it is on today
  const nowFilms = useMemo(() => {
    if (!showtimes) return []
    const [today, now] = [todayISO(), new Date().toTimeString().slice(0, 5)]
    return nowShowing(showtimes.cinemas, new Set(listed.map((x) => x.id)))
      .map((f) => ({ ...f, at: f.at.map((x) => ({ ...x, today: x.film.shows.some((s) => s.d === today), film: { ...x.film, shows: x.film.shows.filter((s) => s.d > today || (s.d === today && s.t >= now)) } })).filter((x) => x.film.shows.length > 0) }))
      .filter((f) => f.at.length > 0)
  }, [showtimes, listed])
  // the cinema you go to most: other cinemas are listed by distance from it
  const homeCinema = useMemo(() => {
    const n = new Map<string, number>()
    for (const s of data.screenings) if (s.theaterId) n.set(s.theaterId, (n.get(s.theaterId) ?? 0) + 1)
    const top = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'eden'
    return data.theaters.find((x) => x.id === top) ?? data.theaters[0]
  }, [data.screenings, data.theaters])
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
  const festivalNames = useMemo(() => customFestivals(data.screenings), [data.screenings])
  /** a cinema's or a festival's name, from its key on the map or in a picker */
  const theaterName = (id: string) => { const f = keyFestival(id); return f ? festivalFullName(f) : cinemaName(id) }
  const cinemaName = (id: string) => data.theaters.find((x) => x.id === id)?.name ?? ''
  // one the form can show: not a cinema that is hidden by now (MO.CA)
  const lastTheaterId = [...data.screenings].filter((s) => listed.some((x) => x.id === s.theaterId)).sort((a, b) => b.date.localeCompare(a.date))[0]?.theaterId ?? 'eden'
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
  const activeTab = view.name === 'friend' || view.name === 'bell' ? 'friends' : view.name === 'statFilms' ? (view.friend ? 'friends' : 'stats') : view.name === 'theater' || view.name === 'festival' || view.name === 'progFilm' || view.name === 'nowFilm' ? 'map' : view.name === 'edit' ? 'log' : view.name === 'film' ? (view.friendId || view.from?.name === 'friend' ? 'friends' : view.from?.name === 'stats' || view.from?.name === 'statFilms' ? 'stats' : view.from?.name === 'data' ? 'data' : 'map') : view.name

  /** where a film lives in the app: its cinema's page, its festival's, or the films still to place */
  const homeOf = (s: Pick<Screening, 'theaterId' | 'festival'>): View => (s.festival ? { name: 'festival', id: s.festival } : s.theaterId ? { name: 'theater', id: s.theaterId } : { name: 'data', focus: 'pile' })
  const viewed = view.name === 'film' ? data.screenings.find((x) => x.id === view.id) : undefined
  const viewedPlace = viewed ? placeKey(viewed) : null

  // cinema card under the pointer in the list, echoed on its map pin
  const [hoverId, setHoverId] = useState<string | null>(null)

  const seen = useSeen(shared, view.name === 'progFilm' || view.name === 'nowFilm' ? [view.title] : [])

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
          showtimes={showtimes}
          nowFilms={nowFilms}
          home={homeCinema}
          onOpenNow={(title) => go({ name: 'nowFilm', title })}
          onOpenTheater={(id) => { setHoverId(null); go({ name: 'theater', id }) }}
          onOpenFestival={(id) => { setHoverId(null); go({ name: 'festival', id }) }}
          onHover={setHoverId}
          onGoImport={() => go({ name: 'data', focus: 'import' })}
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
          // to where it was opened from: the film whose cinemas you were looking at, the map with its card open
          onBack={() => (entry()?.prev ? stepBack() : go({ name: 'map' }))}
          fromList={!entry()?.prev || (JSON.parse(entry()!.prev) as View | '' || { name: 'map' }).name === 'map'}
          onUpdate={(patch) => dispatch({ type: 'updateTheater', id: th.id, patch })}
          onEdit={(id) => go({ name: 'film', id, from: { name: 'theater', id: th.id } })}
          onLogHere={() => go({ name: 'log', theaterId: th.id })}
          showtimes={showtimes}
          onSeen={(p) => go({ name: 'log', theaterId: th.id, prefill: { title: p.title, date: p.date, poster: p.poster, ...formatFromVersion(p.version) } })}
          onOpenProgFilm={(title, day) => go({ name: 'progFilm', theaterId: th.id, title, day })}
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
          customFestivals={festivalNames}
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
          customFestivals={festivalNames}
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
    case 'progFilm': {
      const v = view
      const f = showtimes?.cinemas[v.theaterId]?.films.find((x) => x.title === v.title)
      const everywhere = findNow(nowFilms, v.title)
      const title = niceTitle(v.title)
      const mine = seen(v.title)
      screen = (
        <FilmPage
          key={`${v.theaterId}-${v.title}`}
          film={{ title: mine[0]?.title ?? title, year: mine[0]?.year, poster: mine[0]?.poster ?? f?.poster }}
          others={mine}
          theaters={data.theaters}
          friends={friends.friends}
          onOpenFriend={(id, username) => go({ name: 'friend', id, username })}
          onBack={() => goBack({ name: 'theater', id: v.theaterId })}
          onOpenTheater={(id) => go({ name: 'theater', id })}
          onOpenFestival={(id) => go({ name: 'festival', id })}
          onOpenVisit={(id) => go({ name: 'film', id, from: v })}
        >
          {everywhere && showtimes && <WhereOn film={everywhere} showtimes={showtimes} theaters={data.theaters} home={homeCinema} onOpenTheater={(id) => go({ name: 'theater', id })} />}
        </FilmPage>
      )
      break
    }
    case 'nowFilm': {
      const v = view
      const f = findNow(nowFilms, v.title)
      const mine = seen(v.title)
      const poster = mine[0]?.poster ?? f?.poster
      screen = (
        <FilmPage
          key={v.title}
          film={{ title: mine[0]?.title ?? v.title, year: mine[0]?.year, poster }}
          others={mine}
          theaters={data.theaters}
          friends={friends.friends}
          onOpenFriend={(id, username) => go({ name: 'friend', id, username })}
          onBack={() => (entry()?.prev ? stepBack() : go({ name: 'map' }))}
          onOpenTheater={(id) => go({ name: 'theater', id })}
          onOpenFestival={(id) => go({ name: 'festival', id })}
          onOpenVisit={(id) => go({ name: 'film', id, from: v })}
        >
          {f && showtimes ? <WhereOn film={f} showtimes={showtimes} theaters={data.theaters} home={homeCinema} onOpenTheater={(id) => go({ name: 'theater', id })} /> : showtimes && <p className="sub">{t.where.over}</p>}
          {!mine.length && <button type="button" className="btn ghost" onClick={() => go({ name: 'log', prefill: { title: v.title, date: todayISO(), poster } })}>{t.where.logIt}</button>}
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
      const fromFilm = (before?.name === 'film' && !before.friendId) || before?.name === 'progFilm'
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
  const viewKey = view.name === 'theater' ? `theater-${view.id}` : view.name === 'festival' ? `festival-${view.id}` : view.name === 'edit' || view.name === 'film' ? `${view.name}-${view.id}` : view.name === 'progFilm' ? `prog-${view.theaterId}-${view.title}` : view.name === 'data' ? `data-${view.focus ?? ''}` : view.name === 'friend' ? `friend-${view.id}` : view.name === 'statFilms' ? `stat-${JSON.stringify(view.pick)}-${view.year}` : view.name

  return (
    <div className={`app${mapOnPhone ? ' with-map' : ''}${mapBig ? ' map-big' : ''}`}>
      <header className="top">
        <div className="brand"><span className="logo">Platea</span></div>
        <TabBar tabs={TABS.map((tab) => ({ ...tab, label: t.tabs[tab.name] }))} active={activeTab} label={t.aria.sections} onPick={(name) => go({ name })} />
        {sync.userId && (
          <button type="button" className={`bell${view.name === 'bell' ? ' on' : ''}`} aria-label={t.bell.open(bell.unseen)} onClick={() => go({ name: 'bell' })}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2.2 2.2 0 0 0 4 0" /></svg>
            {bell.unseen > 0 && <span key={bell.unseen} className="bell-count" aria-hidden="true">{bell.unseen > 9 ? '9+' : bell.unseen}</span>}
          </button>
        )}
      </header>
      <div className="body">
        <section className="map-pane" aria-label={t.aria.map}>
          <CinemaMap
            theaters={view.name === 'friend' ? friendMap?.theaters ?? mapPlaces : mapPlaces}
            counts={view.name === 'friend' ? friendMap?.counts ?? EMPTY_COUNTS : counts}
            selectedId={mapPick ?? (view.name === 'friend' ? view.theaterId ?? null : view.name === 'theater' ? view.id : view.name === 'festival' ? festivalKey(view.id) : view.name === 'progFilm' ? view.theaterId : view.name === 'film' && !view.friendId ? viewedPlace : null)}
            hoverId={view.name === 'map' ? hoverId : null}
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
          <button type="button" className="map-toggle" onClick={() => (mapBig ? closeMap() : openOver(true, null))} aria-expanded={mapBig}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={mapBig ? 'M6 6l12 12M18 6L6 18' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
            </svg>
            <span>{mapBig ? t.map.close : t.map.expand}</span>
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
