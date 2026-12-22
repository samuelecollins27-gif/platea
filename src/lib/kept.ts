import { useState } from 'react'

/**
 * State that belongs to a screen you can come back to (the year picked in the statistics, a search):
 * it is remembered in the browser's history entry, so going back finds it as you left it,
 * while opening the screen afresh starts from the beginning.
 */
export function useKept<T>(key: string, initial: () => T) {
  const [value, setValue] = useState<T>(() => {
    const kept = history.state?.kept
    return kept && key in kept ? kept[key] : initial()
  })
  const set = (v: T) => {
    setValue(v)
    history.replaceState({ ...history.state, kept: { ...history.state?.kept, [key]: v } }, '')
  }
  return [value, set] as const
}
