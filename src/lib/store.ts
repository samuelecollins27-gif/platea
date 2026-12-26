import { useEffect, useReducer, useState } from 'react'
import type { AppData, Screening, Theater } from '../types'
import { ALL_THEATERS } from '../data/theaters'
import { BROKEN_KEY, DATA_KEY as KEY, archiveNotes, safeSet } from './storage'
import { screeningKey, titleKey } from './titleKey'
import { isYearOnly } from './format'

export type Action =
  | { type: 'addScreenings'; screenings: Screening[] }
  | { type: 'updateScreening'; id: string; patch: Partial<Screening> }
  /** running times just found, by screening id */
  | { type: 'runtimes'; found: Record<string, number> }
  /** byHand: the person took it out (not an import that no longer has it) */
  | { type: 'deleteScreening'; id: string; byHand?: boolean }
  /** films just deleted, put back as they were */
  | { type: 'restoreScreenings'; screenings: Screening[] }
  | { type: 'addTheater'; theater: Theater }
  | { type: 'updateTheater'; id: string; patch: Partial<Theater> }
  | { type: 'replaceAll'; data: AppData }
  /** data merged with another device: taken as is */
  | { type: 'synced'; data: AppData }

export function emptyData(): AppData {
  return { version: 1, theaters: ALL_THEATERS.map((t) => ({ ...t })), screenings: [] }
}

/** Notes no longer exist in the app: whatever an older version or copy still carries is dropped. */
const noNote = <T extends object>(x: T): T => {
  if (!('note' in x)) return x
  const { note: _, ...rest } = x as T & { note?: string }
  return rest as T
}

/**
 * Brings saved data up to date with the built-in cinema list: adds cinemas shipped later and
 * refreshes built-in names, addresses and positions, keeping the user's own photo and moved pins.
 */
export function withDefaults(data: AppData): AppData {
  const builtIn = new Map(ALL_THEATERS.map((t) => [t.id, t]))
  const theaters = data.theaters.map(noNote).map((t) => {
    const d = builtIn.get(t.id)
    if (!d || t.custom) return t
    return { ...t, name: d.name, area: d.area, address: d.address, city: d.city, seasonal: d.seasonal, closed: d.closed, event: d.event, hidden: d.hidden, listed: d.listed, main: d.main, halls: d.halls, seats: d.seats, photo: d.photo, screens: d.screens, programmeUrl: d.programmeUrl, ...(t.moved ? {} : { lat: d.lat, lon: d.lon }) }
  })
  const have = new Set(theaters.map((t) => t.id))
  return { ...data, theaters: [...theaters, ...ALL_THEATERS.filter((t) => !have.has(t.id))], screenings: data.screenings.map(noNote) }
}

const BUILT_IN = new Set(ALL_THEATERS.map((t) => t.id))

/**
 * What is worth saving and sending to the account: the cinemas you added, changed or have films at. The others
 * (well over a thousand) come with the app, and withDefaults puts them back.
 */
export function slim(data: AppData): AppData {
  const used = new Set(data.screenings.map((s) => s.theaterId))
  return { ...data, theaters: data.theaters.filter((t) => !BUILT_IN.has(t.id) || t.custom || t.updatedAt || t.moved || t.userPhoto || t.layouts || used.has(t.id)) }
}

/** Only entries that are films, each with a title and a date: one damaged entry must not take the whole app down. */
export const readable = (list: unknown[]): Screening[] =>
  (list as (Screening | null)[]).filter((s): s is Screening => !!s && typeof s === 'object' && typeof s.id === 'string')
    .map((s) => (typeof s.title === 'string' && typeof s.date === 'string' ? s : { ...s, title: String(s.title ?? ''), date: String(s.date ?? '') }))

export function validate(raw: unknown): AppData {
  const d = raw as AppData
  if (!d || d.version !== 1 || !Array.isArray(d.theaters) || !Array.isArray(d.screenings)) {
    throw new Error('Not a Platea backup file.')
  }
  return { ...d, screenings: readable(d.screenings) }
}

/**
 * One-off fixes to saved data. 2026-12: the "📽️ mo.ca" tag briefly pointed at Moretto sotto le
 * stelle; those films were seen at MO.CA (Brixia Film Festival), so they move there.
 */
function migrate(d: AppData): AppData {
  const flag = 'platea:migr:moca'
  if (localStorage.getItem(flag)) return d
  safeSet(flag, '1')
  const now = Date.now()
  return { ...d, screenings: d.screenings.map((s) => (s.theaterId === 'moretto-stelle' && s.source === 'letterboxd' ? { ...s, theaterId: 'moca', updatedAt: now } : s)) }
}

export function load(): AppData {
  const raw = localStorage.getItem(KEY)
  try {
    if (!raw) return emptyData()
    const saved = validate(JSON.parse(raw))
    archiveNotes(saved)
    return migrate(withDefaults(saved))
  } catch {
    // unreadable: the app starts empty, but what was there is not overwritten for good
    if (raw) safeSet(BROKEN_KEY, raw)
    return emptyData()
  }
}

type Removed = NonNullable<AppData['removed']>

/** Letterboxd films taken out by hand and not wanted back: an import leaves them out. */
export const removedKeys = (d: Pick<AppData, 'removed'>) => new Set(Object.entries(d.removed ?? {}).filter(([, r]) => !r.back).map(([k]) => k))

/** The list of films taken out, without those that are in the diary again. */
function wantedBack(removed: Removed | undefined, keys: string[], now: number): { removed?: Removed } {
  const back = keys.filter((k) => removed?.[k] && !removed[k].back)
  return back.length ? { removed: { ...removed, ...Object.fromEntries(back.map((k) => [k, { at: Math.max(now, removed![k].at + 1), back: true }])) } } : {}
}

/** A film whose title or year changes is another film: the running time found for the old one goes. */
function forFilm(s: Screening, patch: Partial<Screening>): Screening {
  const same = (k: 'title' | 'year') => !(k in patch) || patch[k] === s[k]
  if (!s.runtime || (same('title') && same('year'))) return s
  const { runtime: _, ...rest } = s
  return rest
}

export function reducer(state: AppData, a: Action): AppData {
  const now = Date.now()
  switch (a.type) {
    case 'addScreenings':
      return { ...state, ...wantedBack(state.removed, a.screenings.map(screeningKey), now), screenings: [...state.screenings, ...a.screenings.map((s) => ({ ...s, updatedAt: now }))] }
    case 'updateScreening':
      return { ...state, screenings: state.screenings.map((s) => (s.id === a.id ? { ...forFilm(s, a.patch), ...a.patch, updatedAt: now } : s)) }
    case 'runtimes': {
      if (!state.screenings.some((s) => a.found[s.id] && !s.runtime)) return state
      // one step newer, not "now": it reaches the account, but never wins over an edit made on another device
      return { ...state, screenings: state.screenings.map((s) => (a.found[s.id] && !s.runtime ? { ...s, runtime: a.found[s.id], updatedAt: (s.updatedAt ?? 0) + 1 } : s)) }
    }
    case 'deleteScreening': {
      const s = state.screenings.find((x) => x.id === a.id)
      const removed = a.byHand && s && (s.letterboxdUri || s.source === 'letterboxd') ? { removed: { ...state.removed, [screeningKey(s)]: { at: now } } } : {}
      return { ...state, ...removed, screenings: state.screenings.filter((x) => x.id !== a.id), deleted: { ...state.deleted, [a.id]: now } }
    }
    case 'restoreScreenings': {
      const here = new Set(state.screenings.map((s) => s.id))
      const films = a.screenings.filter((s) => !here.has(s.id))
      // newer than its deletion, which other devices may already have
      const back = films.map((s) => ({ ...s, updatedAt: Math.max(now, (state.deleted?.[s.id] ?? 0) + 1) }))
      return { ...state, ...wantedBack(state.removed, films.map(screeningKey), now), screenings: [...state.screenings, ...back] }
    }
    case 'addTheater':
      return { ...state, theaters: [...state.theaters, { ...a.theater, updatedAt: now }] }
    case 'updateTheater':
      return { ...state, theaters: state.theaters.map((t) => (t.id === a.id ? { ...t, ...a.patch, updatedAt: now } : t)) }
    case 'replaceAll': {
      // restore or erase: screenings that disappear count as deleted, so other devices follow
      const keep = new Set(a.data.screenings.map((s) => s.id))
      const deleted = { ...state.deleted, ...a.data.deleted }
      for (const s of state.screenings) if (!keep.has(s.id)) deleted[s.id] = now
      // the same for cinemas with a photo, a seat plan or a moved pin: the account must not give them back
      const touched = new Set([...state.theaters, ...a.data.theaters].filter((t) => t.updatedAt).map((t) => t.id))
      const theaters = a.data.theaters.map((t) => (touched.has(t.id) ? { ...t, updatedAt: now } : t))
      const all = { ...state.removed, ...a.data.removed }
      const kept = removedKeys(a.data)
      const removed = { ...all, ...wantedBack(all, Object.keys(all).filter((k) => !kept.has(k)), now).removed }
      return withDefaults({ ...a.data, ...(Object.keys(removed).length ? { removed } : {}), theaters, screenings: a.data.screenings.map((s) => ({ ...s, updatedAt: now })), deleted })
    }
    case 'synced':
      return withDefaults(a.data)
  }
}

/**
 * Joins two copies of the diary (this device and the cloud). Each screening and cinema keeps
 * its most recent version; deletions win over older edits. The result is sorted so two
 * equal diaries serialize the same way.
 * `joining`: the two were kept apart until now (a diary from before accounts entering one), so a
 * photo or seat plan missing from one side was never there, rather than removed: both sides' are kept.
 */
export function mergeData(a: AppData, b: AppData, joining = false): AppData {
  const deleted: Record<string, number> = { ...a.deleted }
  for (const [id, at] of Object.entries(b.deleted ?? {})) deleted[id] = Math.max(at, deleted[id] ?? 0)
  const removed: Removed = { ...a.removed }
  for (const [k, r] of Object.entries(b.removed ?? {})) if (!removed[k] || r.at > removed[k].at) removed[k] = r
  const newest = <T extends { id: string; updatedAt?: number }>(xs: T[], ys: T[]) => {
    const m = new Map<string, T>()
    for (const x of [...xs, ...ys]) {
      const prev = m.get(x.id)
      if (!prev || (x.updatedAt ?? 0) > (prev.updatedAt ?? 0)) m.set(x.id, x)
    }
    return [...m.values()].sort((p, q) => p.id.localeCompare(q.id))
  }
  const live = keepRuntimes(newest(a.screenings, b.screenings), a.screenings, b.screenings).filter((s) => !(deleted[s.id] && deleted[s.id] >= (s.updatedAt ?? 0)))
  const screenings = joinHandLogged(dedupe(live, deleted), deleted)
  let theaters = newest(a.theaters, b.theaters)
  if (joining) {
    const [ofA, ofB] = [a, b].map((d) => new Map(d.theaters.map((t) => [t.id, t])))
    theaters = theaters.map((t) => [ofA.get(t.id), ofB.get(t.id)].reduce<Theater>((kept, o) => (o ? withOwnTouches(kept, o) : kept), t))
  }
  return { version: 1, theaters: theaters.map(noNote), screenings: screenings.map(noNote), deleted, ...(Object.keys(removed).length ? { removed } : {}) }
}

/** The version kept may come from a device that didn't know the running time yet: it takes it from the other. */
function keepRuntimes(kept: Screening[], ...copies: Screening[][]): Screening[] {
  const key = (s: Screening) => `${s.id}|${s.title}|${s.year ?? ''}`
  const known = new Map<string, number>()
  // two different times for one film: the shorter, so that every device picks the same
  for (const s of copies.flat()) if (s.runtime) known.set(key(s), Math.min(s.runtime, known.get(key(s)) ?? Infinity))
  return kept.map((s) => { const runtime = known.get(key(s)); return runtime && runtime !== s.runtime ? { ...s, runtime } : s })
}

/** A cinema with whatever the person added to it on another device: photo, seat plans, moved pin. */
function withOwnTouches(t: Theater, other: Theater): Theater {
  const out = { ...t }
  if (!t.userPhoto && other.userPhoto) out.userPhoto = other.userPhoto
  if (Object.keys(other.layouts ?? {}).some((k) => !t.layouts?.[k])) out.layouts = { ...other.layouts, ...t.layouts }
  if (!t.moved && other.moved) Object.assign(out, { moved: true, lat: other.lat, lon: other.lon })
  if (out.userPhoto === t.userPhoto && out.layouts === t.layouts && out.moved === t.moved) return t
  return { ...out, updatedAt: Math.max(t.updatedAt ?? 0, other.updatedAt ?? 0) + 1 }
}

/** The copy of a viewing that is kept, with the details only the other copy has. */
function withDetailsOf(s: Screening, other: Screening): Screening {
  const extra: Partial<Screening> = {}
  const take = <K extends keyof Screening>(k: K) => { if (s[k] === undefined && other[k] !== undefined) extra[k] = other[k] }
  for (const k of ['rating', 'year', 'poster', 'rewatch', 'reRelease', 'premiere', 'vo', 'openAir', 'projections', 'tags', 'lb', 'runtime'] as const) take(k)
  if (!s.theaterId && !s.festival) take('festival')
  // the seat belongs to a room: only from the same cinema, and not into another screen
  if (s.theaterId === other.theaterId && (!s.screen || !other.screen || s.screen === other.screen)) { take('screen'); take('seat') }
  if (!Object.keys(extra).length) return s
  return { ...s, ...extra, updatedAt: Math.max(s.updatedAt ?? 0, other.updatedAt ?? 0) + 1 }
}

/**
 * The same viewing added on two devices (typically the same Letterboxd diary imported on both)
 * arrives with two ids. Keep one per Letterboxd entry, or per title + year + date for entries
 * logged by hand (not those with only a year: they may be two visits), and record the copies as deleted so every
 * device drops them. Same result on every device, whatever order the data comes in.
 */
function dedupe(list: Screening[], deleted: Record<string, number>): Screening[] {
  const key = (s: Screening) => s.letterboxdUri ? `lb:${s.letterboxdUri}` : isYearOnly(s.date) ? `id:${s.id}` : `t:${s.title.trim().toLowerCase()}|${s.year ?? ''}|${s.date}`
  const groups = new Map<string, Screening[]>()
  for (const s of list) groups.set(key(s), [...(groups.get(key(s)) ?? []), s])
  const out: Screening[] = []
  for (const g of groups.values()) {
    if (g.length === 1) { out.push(g[0]); continue }
    // keep the copy placed in a cinema, then the most recently edited, then the smallest id
    g.sort((p, q) => Number(!!q.theaterId) - Number(!!p.theaterId) || (q.updatedAt ?? 0) - (p.updatedAt ?? 0) || p.id.localeCompare(q.id))
    for (const other of g.slice(1)) deleted[other.id] = Math.max(deleted[other.id] ?? 0, other.updatedAt ?? 1)
    out.push(g.slice(1).reduce(withDetailsOf, g[0]))
  }
  return out.sort((p, q) => p.id.localeCompare(q.id))
}

/**
 * A film logged by hand and the same one imported from Letterboxd (same title and day) become one:
 * the imported entry, with everything written by hand. Same result on every device.
 */
function joinHandLogged(list: Screening[], deleted: Record<string, number>): Screening[] {
  const key = (s: Screening) => `${titleKey(s.title)}|${s.date}`
  const byHand = new Map(list.filter((s) => !s.letterboxdUri && !isYearOnly(s.date)).map((s) => [key(s), s]))
  const gone = new Set<string>()
  const joined = list.map((s) => {
    const m = s.letterboxdUri ? byHand.get(key(s)) : undefined
    if (!m || gone.has(m.id) || (m.year && s.year && Math.abs(m.year - s.year) > 1)) return s
    gone.add(m.id)
    deleted[m.id] = Math.max(deleted[m.id] ?? 0, m.updatedAt ?? 1)
    const { id: _, source: __, ...hand } = m
    const written = Object.fromEntries(Object.entries(hand).filter(([, v]) => v !== undefined && v !== null))
    return { ...s, ...written, title: s.title, year: s.year ?? m.year, updatedAt: Math.max(s.updatedAt ?? 0, m.updatedAt ?? 0) + 1 }
  })
  return joined.filter((s) => !gone.has(s.id))
}

/** A diary as text that depends only on its content, not on the order of films or fields (the cloud reorders fields), nor on the cinemas that come with the app. */
export function stable(diary: AppData): string {
  const d = slim(diary)
  const byId = <T extends { id: string }>(xs: T[]) => [...xs].sort((p, q) => p.id.localeCompare(q.id))
  return JSON.stringify({ theaters: byId(d.theaters), screenings: byId(d.screenings), deleted: d.deleted ?? {}, removed: d.removed ?? {} }, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => (p < q ? -1 : 1))) : v)
}

export function useStore() {
  const [data, dispatch] = useReducer(reducer, undefined, load)
  // false when the browser has no room left: the app keeps working and says so
  const [saved, setSaved] = useState(true)
  useEffect(() => { setSaved(safeSet(KEY, JSON.stringify(slim(data)))) }, [data])
  return { data, dispatch, saved }
}
