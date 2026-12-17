import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../config'
import type { AppData } from '../types'
import { mergeData, validate, type Action } from './store'

/**
 * Keeps the diary the same on every device where you sign in with the same email.
 * One row per person in the "diaries" table; each sync pulls the cloud copy, merges it with
 * this device's copy (newest version of each film wins), saves the result on both sides.
 */
const client: SupabaseClient | null = SUPABASE_URL && SUPABASE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'platea:auth' } })
  : null

export type SyncStatus = 'off' | 'signedOut' | 'codeSent' | 'syncing' | 'synced' | 'error'

const canon = (d: AppData) => JSON.stringify(mergeData(d, { version: 1, theaters: [], screenings: [] }))

export function useSync(data: AppData, dispatch: (a: Action) => void) {
  const [email, setEmail] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [status, setStatus] = useState<SyncStatus>(client ? 'signedOut' : 'off')
  const [lastSync, setLastSync] = useState<number | null>(() => Number(localStorage.getItem('platea:lastSync')) || null)
  const [error, setError] = useState('')
  const dataRef = useRef(data)
  dataRef.current = data
  const busy = useRef(false)
  const again = useRef(false)

  useEffect(() => {
    if (!client) return
    client.auth.getSession().then(({ data: { session } }) => {
      setEmail(session?.user.email ?? null)
      setUserId(session?.user.id ?? null)
      if (session) setStatus('synced')
    })
    const { data: sub } = client.auth.onAuthStateChange((_e, session) => {
      setEmail(session?.user.email ?? null)
      setUserId(session?.user.id ?? null)
      if (!session) setStatus('signedOut')
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const syncNow = useCallback(async () => {
    if (!client || !userId) return
    if (busy.current) { again.current = true; return }
    busy.current = true
    setStatus('syncing')
    try {
      do {
        again.current = false
        const { data: row, error: e1 } = await client.from('diaries').select('data').eq('user_id', userId).maybeSingle()
        if (e1) throw e1
        const local = dataRef.current
        const remote = row?.data ? validate(row.data) : null
        const merged = remote ? mergeData(local, remote) : mergeData(local, { version: 1, theaters: [], screenings: [] })
        if (canon(local) !== JSON.stringify(merged)) dispatch({ type: 'synced', data: merged })
        if (!remote || JSON.stringify(mergeData(remote, { version: 1, theaters: [], screenings: [] })) !== JSON.stringify(merged)) {
          const { error: e2 } = await client.from('diaries').upsert({ user_id: userId, data: merged, updated_at: new Date().toISOString() })
          if (e2) throw e2
        }
      } while (again.current)
      const now = Date.now()
      localStorage.setItem('platea:lastSync', String(now))
      setLastSync(now)
      setStatus('synced')
      setError('')
    } catch (e) {
      setStatus('error')
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      busy.current = false
    }
  }, [userId, dispatch])

  // sync on sign-in, when the app comes back to the foreground, and a moment after each change
  useEffect(() => { if (userId) syncNow() }, [userId, syncNow])
  useEffect(() => {
    if (!userId) return
    const onVisible = () => document.visibilityState === 'visible' && syncNow()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', syncNow)
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', syncNow) }
  }, [userId, syncNow])
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (!userId) return
    const t = setTimeout(syncNow, 1500)
    return () => clearTimeout(t)
  }, [data, userId, syncNow])

  async function sendCode(addr: string) {
    if (!client) return
    setError('')
    const { error: e } = await client.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } })
    if (e) { setError(e.message); return false }
    setStatus('codeSent')
    return true
  }
  async function verifyCode(addr: string, code: string) {
    if (!client) return
    setError('')
    const { error: e } = await client.auth.verifyOtp({ email: addr, token: code.trim(), type: 'email' })
    if (e) { setError(e.message); return false }
    return true
  }
  async function signOut() {
    await client?.auth.signOut()
    setStatus('signedOut')
  }
  return { enabled: !!client, email, status, lastSync, error, sendCode, verifyCode, signOut, syncNow }
}
export type Sync = ReturnType<typeof useSync>
