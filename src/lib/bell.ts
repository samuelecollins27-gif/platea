import { useCallback, useEffect, useRef, useState } from 'react'
import { client } from './sync'
import { BELL_KEY, safeSet } from './storage'
import { readable } from './store'
import type { Screening } from '../types'

/** A friend tagged you on a film of theirs. */
export interface BellTag { key: string; friendId: string; film: Screening }

interface Row { user_id: string; films: Screening[] | null }

/** The films in friends' diaries that carry your tag, latest first. */
export function tagsOf(me: string, rows: Row[]): BellTag[] {
  return rows
    .filter((r) => r.user_id !== me)
    .flatMap((r) => readable(r.films ?? []).filter((s) => s.with?.some((c) => c.id === me)).map((film) => ({ key: `${r.user_id}:${film.id}`, friendId: r.user_id, film })))
    .sort((a, b) => (b.film.updatedAt ?? 0) - (a.film.updatedAt ?? 0) || b.film.date.localeCompare(a.film.date))
}

/** A friend request waiting for an answer, as the bell remembers it. */
export const requestKey = (friendId: string) => `req:${friendId}`

/** What was already seen, without the tags or requests that are gone: if they come back, they ring again. */
export const stillThere = (seen: string[], now: { tags?: string[]; requests?: string[] }) =>
  seen.filter((k) => { const list = k.startsWith('req:') ? now.requests : now.tags; return !list || list.includes(k) })

function readSeen(me: string | null): string[] {
  try {
    const s = JSON.parse(localStorage.getItem(BELL_KEY) ?? 'null') as { me: string; seen: string[] } | null
    return me && s?.me === me && Array.isArray(s.seen) ? s.seen : []
  } catch { return [] }
}

const saveSeen = (me: string, seen: string[]) => { safeSet(BELL_KEY, JSON.stringify({ me, seen })) }

/**
 * The bell: friend requests, and tags. Tags are read straight from the diaries friends already let you see, so nothing is ever
 * written to yours. Looked at when the app opens or comes back to the front. What you have already
 * seen is remembered on this device.
 */
export function useBell(userId: string | null, /** who asks to be your friend; null until known */ asking: string[] | null) {
  const [tags, setTags] = useState<BellTag[]>([])
  const [seen, setSeen] = useState<string[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const current = useRef(userId)
  current.current = userId

  const refresh = useCallback(async () => {
    if (!client || !userId) return
    // only the diaries with a film that carries your tag, and only their films
    const { data, error } = await client.from('diaries').select('user_id, films:data->screenings')
      .neq('user_id', userId).contains('data', { screenings: [{ with: [{ id: userId }] }] })
    if (current.current !== userId) return
    if (error) { setState((s) => (s === 'ready' ? s : 'error')); return }
    const found = tagsOf(userId, (data ?? []) as unknown as Row[])
    setTags(found)
    // a tag taken off is forgotten, so putting it back rings again
    const kept = stillThere(readSeen(userId), { tags: found.map((x) => x.key) })
    setSeen(kept)
    saveSeen(userId, kept)
    setState('ready')
  }, [userId])

  useEffect(() => {
    setTags([])
    setSeen(readSeen(userId))
    setState('loading')
    refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, refresh])

  const requests = asking?.map(requestKey)
  const sig = requests?.join()
  useEffect(() => {
    if (!userId || !requests) return
    const before = readSeen(userId), kept = stillThere(before, { requests })
    if (kept.length === before.length) return
    setSeen(kept)
    saveSeen(userId, kept)
  }, [userId, sig]) // eslint-disable-line react-hooks/exhaustive-deps

  const keys = [...(requests ?? []), ...tags.map((x) => x.key)]
  const isNew = (key: string) => !seen.includes(key)
  const markSeen = () => {
    if (!userId || !keys.some(isNew)) return
    // whatever hasn't loaded yet keeps its place
    const all = [...new Set([...seen, ...keys])]
    setSeen(all)
    saveSeen(userId, all)
  }
  return { tags, keys, state, refresh, isNew, markSeen, unseen: keys.filter(isNew).length }
}
export type Bell = ReturnType<typeof useBell>
