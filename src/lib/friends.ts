import { useCallback, useEffect, useRef, useState } from 'react'
import { client } from './sync'
import { validate, withDefaults } from './store'
import type { AppData } from '../types'
import { FRIENDS_KEY, safeSet } from './storage'

/**
 * Friends (Supabase tables profiles + friendships, see supabase/friends.sql).
 * You add a friend by username; once they accept, each of you can read the other's diary.
 */
export interface Friend {
  id: string
  username: string
  /** true once both sides are friends; false = a request still waiting */
  accepted: boolean
  /** true when they sent the request to you */
  incoming: boolean
}

export type FriendsError = '' | 'noTable' | 'taken' | 'badName' | 'notFound' | 'self' | 'already' | 'offline' | string

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/
export const cleanUsername = (s: string) => s.trim().replace(/^@/, '').toLowerCase()

function explain(e: { message?: string; code?: string } | null): FriendsError {
  if (!e) return ''
  const m = e.message ?? String(e)
  if (e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|does not exist/i.test(m)) return 'noTable'
  if (e.code === '23505') return 'taken'
  if (e.code === '23514') return 'badName'
  if (/failed to fetch|load failed|networkerror/i.test(m)) return 'offline'
  return m
}

interface Saved { me: string; username: string | null; friends: Friend[] }
function readSaved(me: string | null): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(FRIENDS_KEY) ?? 'null') as Saved | null
    return me && s?.me === me && Array.isArray(s.friends) ? s : null
  } catch { return null }
}

export function useFriends(userId: string | null) {
  const [username, setUsernameState] = useState<string | null>(null)
  const [friends, setFriends] = useState<Friend[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<FriendsError>('')
  /** whose friends these are: null until the list is known, from the last visit or from the cloud */
  const [readyFor, setReadyFor] = useState<string | null>(null)
  const current = useRef(userId)
  current.current = userId

  const refresh = useCallback(async () => {
    if (!client || !userId) return
    setLoading(true)
    try {
      const [{ data: me, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
        client.from('profiles').select('username').eq('user_id', userId).maybeSingle(),
        client.from('friendships').select('requester, addressee, accepted'),
      ])
      if (current.current !== userId) return
      if (e1 || e2) { setError(explain(e1 ?? e2)); return }
      setUsernameState(me?.username ?? null)
      const list = (rows ?? []) as { requester: string; addressee: string; accepted: boolean }[]
      const ids = list.map((r) => (r.requester === userId ? r.addressee : r.requester))
      const names = new Map<string, string>()
      if (ids.length) {
        const { data: ps, error: e3 } = await client.from('profiles').select('user_id, username').in('user_id', ids)
        if (current.current !== userId) return
        if (e3) { setError(explain(e3)); return }
        for (const p of ps ?? []) names.set(p.user_id, p.username)
      }
      // two requests crossing each other count once
      const seen = new Map<string, Friend>()
      for (const r of list) {
        const id = r.requester === userId ? r.addressee : r.requester
        const f: Friend = { id, username: names.get(id) ?? '?', accepted: r.accepted, incoming: r.addressee === userId }
        const prev = seen.get(id)
        if (!prev || (f.accepted && !prev.accepted)) seen.set(id, f)
      }
      setFriends([...seen.values()].sort((a, b) => a.username.localeCompare(b.username)))
      setReadyFor(userId)
      setError('')
    } finally {
      setLoading(false)
    }
  }, [userId])

  // last time's list shows at once, then the cloud's takes over
  useEffect(() => {
    const saved = readSaved(userId)
    setUsernameState(saved?.username ?? null)
    setFriends(saved?.friends ?? [])
    setReadyFor(saved ? userId : null)
    setError('')
    refresh()
  }, [userId, refresh])
  // a request sent meanwhile shows when the app comes back to the front
  useEffect(() => {
    if (!userId) return
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, refresh])
  useEffect(() => {
    if (userId && readyFor === userId) safeSet(FRIENDS_KEY, JSON.stringify({ me: userId, username, friends } satisfies Saved))
  }, [userId, readyFor, username, friends])

  async function setUsername(raw: string) {
    if (!client || !userId) return false
    const name = cleanUsername(raw)
    if (!USERNAME_RE.test(name)) { setError('badName'); return false }
    const { error: e } = await client.from('profiles').upsert({ user_id: userId, username: name })
    if (e) { setError(explain(e)); return false }
    setUsernameState(name)
    setError('')
    return true
  }

  /** 'accepted' when they had already asked you */
  async function addFriend(raw: string): Promise<false | 'sent' | 'accepted'> {
    if (!client || !userId) return false
    const name = cleanUsername(raw)
    const { data: p, error: e1 } = await client.from('profiles').select('user_id').eq('username', name).maybeSingle()
    if (e1) { setError(explain(e1)); return false }
    if (!p) { setError('notFound'); return false }
    if (p.user_id === userId) { setError('self'); return false }
    const existing = friends.find((f) => f.id === p.user_id)
    if (existing?.incoming && !existing.accepted) return (await accept(existing.id)) && 'accepted'
    if (existing) { setError('already'); return false }
    const { error: e2 } = await client.from('friendships').insert({ requester: userId, addressee: p.user_id })
    if (e2) { setError(e2.code === '23505' ? 'already' : explain(e2)); return false }
    await refresh()
    return 'sent'
  }

  async function accept(id: string) {
    if (!client || !userId) return false
    const { error: e } = await client.from('friendships').update({ accepted: true }).eq('requester', id).eq('addressee', userId)
    if (e) { setError(explain(e)); return false }
    setFriends((fs) => fs.map((f) => (f.id === id ? { ...f, accepted: true } : f)))
    await refresh()
    return true
  }

  /** declines a request, cancels yours, or ends a friendship */
  async function remove(id: string) {
    if (!client || !userId) return
    const { error: e } = await client.from('friendships').delete()
      .or(`and(requester.eq.${userId},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${userId})`)
    if (e) { setError(explain(e)); return }
    setFriends((fs) => fs.filter((f) => f.id !== id))
    await refresh()
  }

  return { ready: !!userId && readyFor === userId, username, friends, loading, error, setError, refresh, setUsername, addFriend, accept, remove }
}
export type Friends = ReturnType<typeof useFriends>

/** A friend's diary, read-only. null = they haven't synced yet (or you're no longer friends). */
export async function loadFriendDiary(friendId: string): Promise<AppData | null> {
  if (!client) return null
  const { data, error } = await client.from('diaries').select('data').eq('user_id', friendId).maybeSingle()
  if (error) throw error
  return data?.data ? withDefaults(validate(data.data)) : null
}
