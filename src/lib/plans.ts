import { useEffect, useSyncExternalStore } from 'react'
import { HAND_PLANS } from '../data/handPlans'
import type { Plan } from './seats'

/** The plans of one cinema, by screen name in lower case ('' = the only screen). */
export type CinemaPlans = Record<string, Plan>

/**
 * One file per cinema (scripts/fetch-seatmaps.mjs), downloaded only when that cinema's plan is needed: all
 * together they would weigh more than the rest of the app. Here we only have their addresses.
 */
const FILES = Object.fromEntries(Object.entries(import.meta.glob<string>('../data/seatmaps/*.json', { query: '?url', import: 'default', eager: true }))
  .map(([path, url]) => [path.replace(/^.*\/|\.json$/g, ''), url]))

const loaded: Record<string, CinemaPlans> = { ...HAND_PLANS }
const loading = new Set<string>()
const failed = new Set<string>()
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

/** The cinemas that have real plans. */
export const PLANNED = [...Object.keys(HAND_PLANS), ...Object.keys(FILES)]

export const plansOf = (id: string | null | undefined): CinemaPlans | undefined => (id && Object.hasOwn(loaded, id) ? loaded[id] : undefined)

export function addPlans(id: string, plans: CinemaPlans) {
  loaded[id] = plans
  changed()
}

export async function loadPlans(id: string) {
  if (plansOf(id) || loading.has(id) || !Object.hasOwn(FILES, id)) return
  loading.add(id)
  failed.delete(id)
  changed()
  try {
    const res = await fetch(FILES[id])
    if (!res.ok) throw new Error(String(res.status))
    loaded[id] = await res.json()
  } catch {
    failed.add(id)
  }
  loading.delete(id)
  changed()
}

/** none: the cinema has no real plans; ready: planFor and planScreens answer for it. */
export type PlansState = 'none' | 'loading' | 'ready' | 'failed'
export function plansState(id: string | null | undefined): PlansState {
  if (plansOf(id)) return 'ready'
  if (!id || !Object.hasOwn(FILES, id)) return 'none'
  return failed.has(id) ? 'failed' : 'loading'
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

/** Loads a cinema's plans and draws the component again when they arrive. */
export function usePlans(id: string | null | undefined): PlansState {
  const state = useSyncExternalStore(subscribe, () => plansState(id))
  useEffect(() => { if (id) void loadPlans(id) }, [id])
  return state
}
