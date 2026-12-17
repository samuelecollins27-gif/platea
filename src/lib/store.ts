import { useEffect, useReducer } from 'react'
import type { AppData, Screening, Theater } from '../types'
import { BRESCIA_THEATERS } from '../data/theaters'

const KEY = 'platea:data:v1'

export type Action =
  | { type: 'addScreenings'; screenings: Screening[] }
  | { type: 'updateScreening'; id: string; patch: Partial<Screening> }
  | { type: 'deleteScreening'; id: string }
  | { type: 'addTheater'; theater: Theater }
  | { type: 'updateTheater'; id: string; patch: Partial<Theater> }
  | { type: 'replaceAll'; data: AppData }

export function emptyData(): AppData {
  return { version: 1, theaters: BRESCIA_THEATERS.map((t) => ({ ...t })), screenings: [] }
}

/** Merges newly shipped default theaters into saved data without touching the user's edits. */
function withDefaults(data: AppData): AppData {
  const have = new Set(data.theaters.map((t) => t.id))
  const missing = BRESCIA_THEATERS.filter((t) => !have.has(t.id))
  return missing.length ? { ...data, theaters: [...data.theaters, ...missing] } : data
}

export function validate(raw: unknown): AppData {
  const d = raw as AppData
  if (!d || d.version !== 1 || !Array.isArray(d.theaters) || !Array.isArray(d.screenings)) {
    throw new Error('Not a Platea backup file.')
  }
  return d
}

export function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? withDefaults(validate(JSON.parse(raw))) : emptyData()
  } catch {
    return emptyData()
  }
}

export function reducer(state: AppData, a: Action): AppData {
  switch (a.type) {
    case 'addScreenings':
      return { ...state, screenings: [...state.screenings, ...a.screenings] }
    case 'updateScreening':
      return { ...state, screenings: state.screenings.map((s) => (s.id === a.id ? { ...s, ...a.patch } : s)) }
    case 'deleteScreening':
      return { ...state, screenings: state.screenings.filter((s) => s.id !== a.id) }
    case 'addTheater':
      return { ...state, theaters: [...state.theaters, a.theater] }
    case 'updateTheater':
      return { ...state, theaters: state.theaters.map((t) => (t.id === a.id ? { ...t, ...a.patch } : t)) }
    case 'replaceAll':
      return withDefaults(a.data)
  }
}

export function useStore() {
  const [data, dispatch] = useReducer(reducer, undefined, load)
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data))
  }, [data])
  return { data, dispatch }
}
