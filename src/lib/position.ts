import { useSyncExternalStore } from 'react'
import type { Theater } from '../types'
import { km, type Point } from './distance'
import { safeSet } from './storage'

/**
 * Where the phone is. Platea asks once, on opening (or when «Vicino a me» is tapped before that); from then on it is on, and
 * read again by itself at every opening, until it is turned off. Cinemas are then listed from the nearest everywhere.
 * It stays on this device, rounded to about a kilometre, and never goes in the diary or the cloud.
 */
const KEY = 'platea:near'
/** '1' on, '0' off or refused; missing = never asked */
const CHOICE = 'platea:nearOn'
/** how old a position may get before it is read again */
const OLD = 10 * 60000

export interface Position { /** the person wants it, even while no reading has come yet */ on: boolean; from: Point | null; /** as read by the phone since the app opened, for the dot on the map: never saved */ exact: Point | null; /** read since the app opened, not only remembered */ fresh: boolean; status: '' | 'asking' | 'failed' }

const saved = (): Point | null => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? { lat: p.lat, lon: p.lon } : null
  } catch { return null }
}

let now: Position | null = null
let readAt = 0
const listeners = new Set<() => void>()
/** whoever turned it on before the choice was kept has a position saved */
const wanted = () => { const c = localStorage.getItem(CHOICE); return c ? c === '1' : !!saved() }
const get = () => (now ??= { on: wanted(), from: wanted() ? saved() : null, exact: null, fresh: false, status: '' })
const set = (next: Partial<Position>) => { now = { ...get(), ...next }; for (const l of listeners) l() }

/** Still to be asked, on a device that can tell. */
export const neverAsked = () => 'geolocation' in navigator && !localStorage.getItem(CHOICE) && !saved()

/** Reads the position; `quiet` for the readings at opening: a failure then keeps the last one and says nothing. */
export function locate(quiet = false) {
  if (!('geolocation' in navigator)) { if (!quiet) set({ status: 'failed' }); return }
  if (get().status === 'asking') return
  if (!quiet) { safeSet(CHOICE, '1'); set({ on: true, status: 'asking' }) }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      // turned off meanwhile
      if (!get().on) return
      readAt = Date.now()
      const here = { lat: coords.latitude, lon: coords.longitude }
      // hardly moved: nothing changes place on the screen
      const last = get().from
      const from = last && km(last, here) < 1 ? last : here
      safeSet(KEY, JSON.stringify({ lat: Math.round(from.lat * 100) / 100, lon: Math.round(from.lon * 100) / 100 }))
      set({ from, exact: here, fresh: true, status: '' })
    },
    (e) => {
      if (!get().on) return
      // the answer was no, to us or to the phone: it goes off and is not asked again until it is turned on by hand
      if (e.code === e.PERMISSION_DENIED) forgetPosition()
      if (!quiet) set({ status: 'failed' })
    },
    { timeout: 10000, maximumAge: OLD },
  )
}

/** «Non ora»: remembered, so it is not asked at every opening. */
export const refusePosition = () => forgetPosition()

export function forgetPosition() {
  localStorage.removeItem(KEY)
  safeSet(CHOICE, '0')
  readAt = 0
  set({ on: false, from: null, exact: null, fresh: false, status: '' })
}

/**
 * On opening the app or coming back to it, the position is brought up to date. Safari answers "prompt" until the page has
 * read the position once, even when it is allowed (WebKit bug 293089), so at opening only a plain "denied" stops it: where
 * the phone has forgotten the permission, it asks again by itself, and no page can prevent that.
 */
async function refresh() {
  if (document.visibilityState !== 'visible' || !get().on || Date.now() - readAt < OLD) return
  const allowed = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null)
  if (allowed?.state === 'granted' || (!readAt && allowed?.state !== 'denied')) locate(true)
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
