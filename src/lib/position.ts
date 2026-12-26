import { useSyncExternalStore } from 'react'
import type { Theater } from '../types'
import { km, type Point } from './nowShowing'
import { safeSet } from './storage'

/**
 * Where the phone is, once «Vicino a me» was tapped: cinemas are then listed from the nearest everywhere, also the
 * next time the app opens. It stays on this device, rounded to about a kilometre, and never goes in the diary or the cloud.
 */
const KEY = 'platea:near'
/** how old a position may get before it is read again */
const OLD = 10 * 60000

export interface Position { from: Point | null; /** as read by the phone since the app opened, for the dot on the map: never saved */ exact: Point | null; /** read since the app opened, not only remembered */ fresh: boolean; status: '' | 'asking' | 'failed' }

const saved = (): Point | null => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? { lat: p.lat, lon: p.lon } : null
  } catch { return null }
}

let now: Position | null = null
let readAt = 0
const listeners = new Set<() => void>()
const get = () => (now ??= { from: saved(), exact: null, fresh: false, status: '' })
const set = (next: Partial<Position>) => { now = { ...get(), ...next }; for (const l of listeners) l() }

/** Reads the position; `quiet` for the readings nobody asked for: a failure then keeps the last one and says nothing. */
export function locate(quiet = false) {
  if (!('geolocation' in navigator)) { if (!quiet) set({ status: 'failed' }); return }
  if (get().status === 'asking') return
  if (!quiet) set({ status: 'asking' })
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      // turned off meanwhile
      if (quiet && !get().from) return
      readAt = Date.now()
      const here = { lat: coords.latitude, lon: coords.longitude }
      // hardly moved: nothing changes place on the screen
      const last = get().from
      const from = last && km(last, here) < 1 ? last : here
      safeSet(KEY, JSON.stringify({ lat: Math.round(from.lat * 100) / 100, lon: Math.round(from.lon * 100) / 100 }))
      set({ from, exact: here, fresh: true, status: '' })
    },
    (e) => {
      if (quiet) return
      // the phone said no: the last position goes too, so the button is not left on
      if (e.code === e.PERMISSION_DENIED) forgetPosition()
      set({ status: 'failed' })
    },
    { timeout: 10000, maximumAge: OLD },
  )
}

export function forgetPosition() {
  localStorage.removeItem(KEY)
  readAt = 0
  set({ from: null, exact: null, fresh: false, status: '' })
}

/** On opening the app or coming back to it: the position is brought up to date only where that needs no question. */
async function refresh() {
  if (document.visibilityState !== 'visible' || !get().from || Date.now() - readAt < OLD) return
  const allowed = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null)
  if (allowed?.state === 'granted') locate(true)
}

let watching = false
function subscribe(l: () => void) {
  listeners.add(l)
  if (!watching) {
    watching = true
    document.addEventListener('visibilitychange', refresh)
    refresh()
  }
  return () => { listeners.delete(l) }
}

export const usePosition = (): Position => useSyncExternalStore(subscribe, get)

/** Nearest first; without a position the order stays as it was. */
export function byDistance(from: Point | null): (a: Theater, b: Theater) => number {
  return from ? (a, b) => km(from, a) - km(from, b) : () => 0
}
