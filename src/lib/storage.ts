import type { AppData } from '../types'
import { emptyData, mergeData, slim } from './store'

export const DATA_KEY = 'platea:data:v1'
/** a diary that could not be read, set aside instead of being overwritten */
export const BROKEN_KEY = 'platea:data:broken'
const OWNER = 'platea:owner'
const JOINING = 'platea:joining'
const STASH = 'platea:stash:'
/** your friends' usernames, so the list shows at once (see lib/friends) */
export const FRIENDS_KEY = 'platea:friends'
/** tags already seen in the bell (see lib/bell) */
export const BELL_KEY = 'platea:bell'
const NOTES = 'platea:notes-archive'
/** looked up again when missing: the first thing to go when the device is full */
const CACHES = ['platea:posters:v3', 'platea:posters:v2', 'platea:posters:v1', 'platea:filminfo:v3', 'platea:filminfo:v2', 'platea:plot:v1', 'platea:runtime:v1', 'platea:filmids:v1', 'platea:titles:v1']

/** Saves a value; when the browser's storage is full, drops the caches and tries again. false = not saved. */
export function safeSet(key: string, value: string): boolean {
  try { localStorage.setItem(key, value); return true } catch { /* full: make room below */ }
  try {
    for (const c of CACHES) localStorage.removeItem(c)
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

/**
 * Notes were removed from the app in 2026-12. Their text is taken out of the diary (and so out of
 * the cloud); a copy stays in this browser only, never shown or synced.
 */
export function archiveNotes(d: AppData) {
  const found: Record<string, { title: string; date?: string; note: string }> = {}
  for (const s of d.screenings as (AppData['screenings'][number] & { note?: string })[]) if (s.note) found[s.id] = { title: s.title, date: s.date, note: s.note }
  for (const th of d.theaters as (AppData['theaters'][number] & { note?: string })[]) if (th.note) found[th.id] = { title: th.name, note: th.note }
  if (!Object.keys(found).length) return
  let kept = {}
  try { kept = JSON.parse(localStorage.getItem(NOTES) ?? '{}') } catch { /* unreadable: start again */ }
  safeSet(NOTES, JSON.stringify({ ...kept, ...found }))
}

/**
 * Called when an account syncs on this device. If the diary here belongs to another account, sets it
 * aside and returns the one to use instead; null = carry on with the diary that is here.
 */
export function takeOver(userId: string, current: AppData): AppData | null {
  const owner = localStorage.getItem(OWNER)
  if (owner === userId) return null
  if (owner && !safeSet(STASH + owner, JSON.stringify(slim(current)))) throw new Error('storageFull')
  // films of this account set aside here earlier, not yet in the cloud
  const raw = localStorage.getItem(STASH + userId)
  let mine: AppData | null = null
  try { if (raw) mine = JSON.parse(raw) } catch { /* unreadable: the cloud has the rest */ }
  safeSet(OWNER, userId)
  localStorage.removeItem(STASH + userId)
  if (!owner) safeSet(JOINING, userId)
  // a diary started without an account joins the first one that signs in
  if (!owner) return mine && mergeData(mine, current, true)
  return mine ?? emptyData()
}

/** An account has been used on this device and its diary is still here. */
export const hasOwner = () => !!localStorage.getItem(OWNER)

/** The diary here is entering this account for the first time, and hasn't yet been saved there. */
export const isJoining = (userId: string) => localStorage.getItem(JOINING) === userId
export const joined = () => localStorage.removeItem(JOINING)

/** After signing out with everything saved in the account: the next diary here starts from nobody's. */
export function forgetOwner() {
  localStorage.removeItem(OWNER)
  joined()
  localStorage.removeItem('platea:lastSync')
  localStorage.removeItem(FRIENDS_KEY)
}

/** Everything about a diary goes, on this device only; the language and other settings stay. */
export function eraseDeviceKeys() {
  const all = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)
  for (const k of all) if (k.startsWith(STASH) || [OWNER, JOINING, NOTES, BROKEN_KEY, FRIENDS_KEY, BELL_KEY, 'platea:lastSync', 'platea:lastBackup'].includes(k)) localStorage.removeItem(k)
}
