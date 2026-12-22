import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../config'
import type { AppData } from '../types'
import { emptyData, mergeData, stable, validate, type Action } from './store'
import { archiveNotes, eraseDeviceKeys, forgetOwner, safeSet, takeOver } from './storage'

// opened from the "forgot password" email: read before Supabase takes the tokens out of the address
const RECOVERY = 'platea:recovery'
const hash = typeof location === 'undefined' ? '' : location.hash
if (/type=recovery/.test(hash) && /access_token=/.test(hash)) { try { sessionStorage.setItem(RECOVERY, '1') } catch { /* private mode */ } }
const badLink = /error_code=|error=access_denied/.test(hash)
const inRecovery = () => { try { return sessionStorage.getItem(RECOVERY) === '1' } catch { return false } }
/** the app was opened from a link in one of our emails: start on the page where you sign in */
export const fromEmailLink = () => badLink || inRecovery()

/**
 * Keeps the diary the same on every device where you sign in with the same email.
 * One row per person in the "diaries" table; each sync pulls the cloud copy, merges it with
 * this device's copy (newest version of each film wins), saves the result on both sides.
 */
export const client: SupabaseClient | null = SUPABASE_URL && SUPABASE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'platea:auth' } })
  : null

export type SyncStatus = 'off' | 'signedOut' | 'confirm' | 'resetSent' | 'syncing' | 'synced' | 'error'

const NOTHING: AppData = { version: 1, theaters: [], screenings: [] }

export function useSync(data: AppData, dispatch: (a: Action) => void) {
  const [email, setEmail] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [status, setStatus] = useState<SyncStatus>(client ? 'signedOut' : 'off')
  const [recovering, setRecovering] = useState(inRecovery)
  const [lastSync, setLastSync] = useState<number | null>(() => Number(localStorage.getItem('platea:lastSync')) || null)
  const [error, setError] = useState(badLink ? 'badLink' : '')
  const dataRef = useRef(data)
  dataRef.current = data
  // who is signed in right now: a sync that finds it changed stops before touching the diary
  const user = useRef<string | null>(null)
  // counts sign-outs: a slow sync from before one is over, even if the same person is back
  const visit = useRef(0)
  const running = useRef<{ visit: number; done: Promise<boolean> } | null>(null)
  const again = useRef(false)

  useEffect(() => {
    if (!client) return
    const set = (session: { user: { id: string; email?: string } } | null) => {
      user.current = session?.user.id ?? null
      setEmail(session?.user.email ?? null)
      setUserId(user.current)
    }
    client.auth.getSession().then(({ data: { session } }) => {
      set(session)
      if (session) setStatus('synced')
    })
    const { data: sub } = client.auth.onAuthStateChange((e, session) => {
      set(session)
      if (e === 'PASSWORD_RECOVERY') setRecovering(true)
      if (!session) setStatus((s) => (s === 'confirm' || s === 'resetSent' ? s : 'signedOut'))
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  /** true when the diary here and in the account are the same at the end */
  const syncNow = useCallback(async (): Promise<boolean> => {
    const uid = user.current
    if (!client || !uid) return false
    const db = client
    const now = visit.current
    if (running.current?.visit === now) { again.current = true; return running.current.done }
    const left = () => visit.current !== now || user.current !== uid
    const run = async () => {
      setStatus('syncing')
      try {
        // never mix the diaries of two people who sign in on the same device
        const own = takeOver(uid, dataRef.current)
        if (own) { dataRef.current = own; dispatch({ type: 'synced', data: own }) }
        do {
          again.current = false
          const { data: row, error: e1 } = await db.from('diaries').select('data').eq('user_id', uid).maybeSingle()
          if (left()) return false
          if (e1) throw e1
          const local = dataRef.current
          const remote = row?.data ? validate(row.data) : null
          if (remote) archiveNotes(remote)
          const merged = mergeData(local, remote ?? NOTHING)
          if (stable(local) !== stable(merged)) dispatch({ type: 'synced', data: merged })
          if (!remote || stable(remote) !== stable(merged)) {
            const { error: e2 } = await db.from('diaries').upsert({ user_id: uid, data: merged, updated_at: new Date().toISOString() })
            if (left()) return false
            if (e2) throw e2
          }
        } while (again.current)
        const at = Date.now()
        safeSet('platea:lastSync', String(at))
        setLastSync(at)
        setStatus('synced')
        setError('')
        return true
      } catch (e) {
        if (left()) return false
        setStatus('error')
        const m = (e as { message?: string; code?: string })?.message ?? String(e)
        const code = (e as { code?: string })?.code
        setError(code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(m) ? 'noTable' : /failed to fetch|load failed|networkerror/i.test(m) ? '' : m)
        return false
      } finally {
        if (running.current?.visit === now) running.current = null
      }
    }
    // started a tick later, so that `running` is set before the first line of it runs
    const done = Promise.resolve().then(run)
    running.current = { visit: now, done }
    return done
  }, [dispatch])

  // sync on sign-in, when the app comes back to the foreground, and a moment after each change
  useEffect(() => { if (userId) syncNow() }, [userId, syncNow])
  useEffect(() => {
    if (!userId) return
    const onVisible = () => { if (document.visibilityState === 'visible') syncNow() }
    const onOnline = () => { syncNow() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onOnline) }
  }, [userId, syncNow])
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (!userId) return
    const t = setTimeout(syncNow, 1500)
    return () => clearTimeout(t)
  }, [data, userId, syncNow])

  const here = () => location.origin + location.pathname

  /** Signs in; if there is no account for this email yet, creates it. */
  async function signIn(addr: string, password: string) {
    if (!client) return
    setError('')
    const r = await client.auth.signInWithPassword({ email: addr, password })
    if (!r.error) return true
    if (!/invalid login credentials/i.test(r.error.message)) { setError(r.error.message); return false }
    const up = await client.auth.signUp({ email: addr, password, options: { emailRedirectTo: here() } })
    // for an email that already has an account Supabase answers either with an error or with a user that has no identities
    const taken = up.error ? /already registered/i.test(up.error.message) : up.data.user?.identities?.length === 0
    if (taken) { setError('wrongPassword'); return false }
    if (up.error) { setError(up.error.message); return false }
    if (!up.data.session) setStatus('confirm')
    return true
  }

  /** Sends the email with the link to choose a new password. */
  async function resetPassword(addr: string) {
    if (!client) return
    setError('')
    const { error: e } = await client.auth.resetPasswordForEmail(addr, { redirectTo: here() })
    if (e) setError(/rate limit|security purposes/i.test(e.message) ? 'tooManyEmails' : e.message)
    else setStatus('resetSent')
  }

  /** Saves the new password, after opening the link in the email. */
  async function setNewPassword(password: string) {
    if (!client) return false
    setError('')
    const { error: e } = await client.auth.updateUser({ password })
    if (e) { setError(/different from the old/i.test(e.message) ? 'samePassword' : e.message); return false }
    endRecovery()
    return true
  }
  function endRecovery() {
    try { sessionStorage.removeItem(RECOVERY) } catch { /* private mode */ }
    setRecovering(false)
  }

  async function leave() {
    user.current = null
    visit.current++
    endRecovery()
    // only this device: the others stay signed in
    await client?.auth.signOut({ scope: 'local' })
    setEmail(null)
    setUserId(null)
    setLastSync(null)
    setStatus(client ? 'signedOut' : 'off')
    setError('')
  }

  /**
   * Signs out. The diary leaves this device once it is safe in the account; if it can't be saved
   * there now (offline) it stays here, waiting for the same account.
   */
  async function signOut(): Promise<boolean> {
    // with no answer in a few seconds the diary counts as not saved, and stays
    const late = new Promise<boolean>((done) => setTimeout(() => done(false), 8000))
    const safe = navigator.onLine && (await Promise.race([syncNow(), late]))
    await leave()
    if (!safe) return false
    forgetOwner()
    dispatch({ type: 'synced', data: emptyData() })
    return true
  }

  /** Clears this device and signs out; what is in the account and on other devices stays. */
  async function eraseDevice() {
    await leave()
    eraseDeviceKeys()
    dispatch({ type: 'synced', data: emptyData() })
  }

  return { enabled: !!client, email, userId, status, recovering, lastSync, error, signIn, signOut, eraseDevice, resetPassword, setNewPassword, syncNow }
}
export type Sync = ReturnType<typeof useSync>
