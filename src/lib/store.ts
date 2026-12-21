import { useEffect, useReducer } from 'react'
import type { AppData, Screening, Theater } from '../types'
import { ALL_THEATERS } from '../data/theaters'

const KEY = 'platea:data:v1'

export type Action =
  | { type: 'addScreenings'; screenings: Screening[] }
  | { type: 'updateScreening'; id: string; patch: Partial<Screening> }
  | { type: 'deleteScreening'; id: string }
  | { type: 'addTheater'; theater: Theater }
  | { type: 'updateTheater'; id: string; patch: Partial<Theater> }
  | { type: 'replaceAll'; data: AppData }
  /** data merged with another device: taken as is */
  | { type: 'synced'; data: AppData }

export function emptyData(): AppData {
  return { version: 1, theaters: ALL_THEATERS.map((t) => ({ ...t })), screenings: [] }
}

/**
 * Brings saved data up to date with the built-in cinema list: adds cinemas shipped later and
 * refreshes built-in names, addresses and positions, keeping the user's own photo and moved pins.
 */
export function withDefaults(data: AppData): AppData {
  const builtIn = new Map(ALL_THEATERS.map((t) => [t.id, t]))
  const theaters = data.theaters.map((t) => {
    const d = builtIn.get(t.id)
    if (!d || t.custom) return t
    return { ...t, name: d.name, area: d.area, address: d.address, city: d.city, seasonal: d.seasonal, event: d.event, hidden: d.hidden, listed: d.listed, halls: d.halls, photo: d.photo, screens: d.screens, programmeUrl: d.programmeUrl, ...(t.moved ? {} : { lat: d.lat, lon: d.lon }) }
  })
  const have = new Set(theaters.map((t) => t.id))
  return { ...data, theaters: [...theaters, ...ALL_THEATERS.filter((t) => !have.has(t.id))] }
}

export function validate(raw: unknown): AppData {
  const d = raw as AppData
  if (!d || d.version !== 1 || !Array.isArray(d.theaters) || !Array.isArray(d.screenings)) {
    throw new Error('Not a Platea backup file.')
  }
  return d
}

/**
 * One-off fixes to saved data. 2026-12: the "📽️ mo.ca" tag briefly pointed at Moretto sotto le
 * stelle; those films were seen at MO.CA (Brixia Film Festival), so they move there.
 */
function migrate(d: AppData): AppData {
  const flag = 'platea:migr:moca'
  if (localStorage.getItem(flag)) return d
  localStorage.setItem(flag, '1')
  const now = Date.now()
  return { ...d, screenings: d.screenings.map((s) => (s.theaterId === 'moretto-stelle' && s.source === 'letterboxd' ? { ...s, theaterId: 'moca', updatedAt: now } : s)) }
}

export function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? migrate(withDefaults(validate(JSON.parse(raw)))) : emptyData()
  } catch {
    return emptyData()
  }
}

export function reducer(state: AppData, a: Action): AppData {
  const now = Date.now()
  switch (a.type) {
    case 'addScreenings':
      return { ...state, screenings: [...state.screenings, ...a.screenings.map((s) => ({ ...s, updatedAt: now }))] }
    case 'updateScreening':
      return { ...state, screenings: state.screenings.map((s) => (s.id === a.id ? { ...s, ...a.patch, updatedAt: now } : s)) }
    case 'deleteScreening':
      return { ...state, screenings: state.screenings.filter((s) => s.id !== a.id), deleted: { ...state.deleted, [a.id]: now } }
    case 'addTheater':
      return { ...state, theaters: [...state.theaters, { ...a.theater, updatedAt: now }] }
    case 'updateTheater':
      return { ...state, theaters: state.theaters.map((t) => (t.id === a.id ? { ...t, ...a.patch, updatedAt: now } : t)) }
    case 'replaceAll': {
      // restore or erase: screenings that disappear count as deleted, so other devices follow
      const keep = new Set(a.data.screenings.map((s) => s.id))
      const deleted = { ...state.deleted, ...a.data.deleted }
      for (const s of state.screenings) if (!keep.has(s.id)) deleted[s.id] = now
      return withDefaults({ ...a.data, screenings: a.data.screenings.map((s) => ({ ...s, updatedAt: now })), deleted })
    }
    case 'synced':
      return withDefaults(a.data)
  }
}

/**
 * Joins two copies of the diary (this device and the cloud). Each screening and cinema keeps
 * its most recent version; deletions win over older edits. The result is sorted so two
 * equal diaries serialize the same way.
 */
export function mergeData(a: AppData, b: AppData): AppData {
  const deleted: Record<string, number> = { ...a.deleted }
  for (const [id, at] of Object.entries(b.deleted ?? {})) deleted[id] = Math.max(at, deleted[id] ?? 0)
  const newest = <T extends { id: string; updatedAt?: number }>(xs: T[], ys: T[]) => {
    const m = new Map<string, T>()
    for (const x of [...xs, ...ys]) {
      const prev = m.get(x.id)
      if (!prev || (x.updatedAt ?? 0) > (prev.updatedAt ?? 0)) m.set(x.id, x)
    }
    return [...m.values()].sort((p, q) => p.id.localeCompare(q.id))
  }
  const live = newest(a.screenings, b.screenings).filter((s) => !(deleted[s.id] && deleted[s.id] >= (s.updatedAt ?? 0)))
  const screenings = dedupe(live, deleted)
  return { version: 1, theaters: newest(a.theaters, b.theaters), screenings, deleted }
}

/**
 * The same viewing added on two devices (typically the same Letterboxd diary imported on both)
 * arrives with two ids. Keep one per Letterboxd entry, or per title + year + date for entries
 * logged by hand, and record the copies as deleted so every
 * device drops them. Same result on every device, whatever order the data comes in.
 */
function dedupe(list: Screening[], deleted: Record<string, number>): Screening[] {
  const key = (s: Screening) => s.letterboxdUri ? `lb:${s.letterboxdUri}` : `t:${s.title.trim().toLowerCase()}|${s.year ?? ''}|${s.date}`
  const groups = new Map<string, Screening[]>()
  for (const s of list) groups.set(key(s), [...(groups.get(key(s)) ?? []), s])
  const out: Screening[] = []
  for (const g of groups.values()) {
    if (g.length === 1) { out.push(g[0]); continue }
    // keep the copy placed in a cinema, then the most recently edited, then the smallest id
    g.sort((p, q) => Number(!!q.theaterId) - Number(!!p.theaterId) || (q.updatedAt ?? 0) - (p.updatedAt ?? 0) || p.id.localeCompare(q.id))
    for (const other of g.slice(1)) deleted[other.id] = Math.max(deleted[other.id] ?? 0, other.updatedAt ?? 1)
    out.push(g[0])
  }
  return out.sort((p, q) => p.id.localeCompare(q.id))
}

export function useStore() {
  const [data, dispatch] = useReducer(reducer, undefined, load)
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data))
  }, [data])
  return { data, dispatch }
}
