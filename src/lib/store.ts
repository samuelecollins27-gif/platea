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

/**
 * Brings saved data up to date with the built-in cinema list: adds cinemas shipped later and
 * refreshes built-in names, addresses and positions, keeping the user's notes and moved pins.
 */
export function withDefaults(data: AppData): AppData {
  const builtIn = new Map(BRESCIA_THEATERS.map((t) => [t.id, t]))
  const theaters = data.theaters.map((t) => {
    const d = builtIn.get(t.id)
    if (!d || t.custom) return t
    return { ...t, name: d.name, area: d.area, address: d.address, city: d.city, seasonal: d.seasonal, photo: d.photo, screens: d.screens, ...(t.moved ? {} : { lat: d.lat, lon: d.lon }) }
  })
  const have = new Set(theaters.map((t) => t.id))
  return { ...data, theaters: [...theaters, ...BRESCIA_THEATERS.filter((t) => !have.has(t.id))] }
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
