import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../config'
import type { AppData } from '../types'
import { emptyData, mergeData, slim, stable, validate, type Action } from './store'
import { archiveNotes, eraseDeviceKeys, forgetOwner, isJoining, joined, safeSet, takeOver } from './storage'

// opened from the "forgot password" email: read before Supabase takes the tokens out of the address
const RECOVERY = 'platea:recovery'
const hash = typeof location === 'undefined' ? '' : location.hash
if (/type=recovery/.test(hash) && /access_token=/.test(hash)) { try { sessionStorage.setItem(RECOVERY, '1') } catch { /* private mode */ } }
const badLink = /error_code=|error=access_denied/.test(hash)
const inRecovery = () => { try { return sessionStorage.getItem(RECOVERY) === '1' } catch { return false } }
/** opened from an email link: the address carries the session, which Supabase reads in a moment */
const fromLink = /access_token=/.test(hash)
const AUTH = 'platea:auth'
/** a session saved on this device; also true offline, when it can't be renewed yet */
const hasSession = () => { try { return !!localStorage.getItem(AUTH) } catch { return false } }
/** the app was opened from a link in one of our emails: start on the page where you sign in */
export const fromEmailLink = () => badLink || inRecovery() || !!codeSentTo()

// a code to choose a new password was sent here: remembered for as long as it is good, because
// the phone may close the app while you read the email
const CODE_SENT = 'platea:codeSentTo'
const CODE_LASTS = 60 * 60 * 1000
function codeSentTo(): string {
  try {
    const { email, at } = JSON.parse(localStorage.getItem(CODE_SENT) ?? '{}')
    return email && Date.now() - at < CODE_LASTS ? email : ''
  } catch { return '' }
}

/**
 * Keeps the diary the same on every device where you sign in with the same email.
 * One row per person in the "diaries" table; each sync pulls the cloud copy, merges it with
 * this device's copy (newest version of each film wins), saves the result on both sides.
 */
export const client: SupabaseClient | null = SUPABASE_URL && SUPABASE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: AUTH } })
  : null

export type SyncStatus = 'off' | 'signedOut' | 'confirm' | 'resetSent' | 'syncing' | 'synced' | 'error'

const NOTHING: AppData = { version: 1, theaters: [], screenings: [] }

export function useSync(data: AppData, dispatch: (a: Action) => void) {
  const [email, setEmail] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [status, setStatus] = useState<SyncStatus>(!client ? 'off' : codeSentTo() ? 'resetSent' : 'signedOut')
  /** the email the code was sent to */
  const [resetEmail, setResetEmail] = useState(codeSentTo)
  // false only while the session in an email link is being read
  const [ready, setReady] = useState(!client || !fromLink)
  // kept in state: when Supabase drops an expired session, the app must notice and ask to sign in again
  const [session, setSession] = useState(hasSession)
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
    const set = (now: { user: { id: string; email?: string } } | null) => {
      user.current = now?.user.id ?? null
      setEmail(now?.user.email ?? null)
      setUserId(user.current)
      setSession(hasSession())
    }
    client.auth.getSession().then(({ data: { session } }) => {
      set(session)
      if (session) setStatus('synced')
    }).finally(() => setReady(true))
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
          const merged = mergeData(local, remote ?? NOTHING, isJoining(uid))
          if (stable(local) !== stable(merged)) dispatch({ type: 'synced', data: merged })
          if (!remote || stable(remote) !== stable(merged)) {
            const { error: e2 } = await db.from('diaries').upsert({ user_id: uid, data: slim(merged), updated_at: new Date().toISOString() })
            if (left()) return false
            if (e2) throw e2
          }
          joined()
        } while (again.current)
        const at = Date.now()
        safeSet('platea:lastSync', String(at))
        setLastSync(at)
        setStatus('synced')
        setError('')
        return true
      } catch (e) {
        if (left()) return false
        // the account was deleted from another device: its diary goes from this one too
        if ((e as { code?: string })?.code === '23503') { await accountGone(); return false }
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
  }, [dispatch]) // eslint-disable-line react-hooks/exhaustive-deps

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

  /** Supabase's message as one of the texts in i18n (t.sync); an unknown one is shown as it is. */
  const why = (e: { message: string; code?: string }) =>
    e.code === 'invalid_credentials' || /invalid login credentials/i.test(e.message) ? 'wrongPassword'
      : e.code === 'user_already_exists' || /already registered/i.test(e.message) ? 'taken'
        : e.code === 'email_not_confirmed' || /not confirmed/i.test(e.message) ? 'unconfirmed'
          : e.code === 'email_address_not_authorized' || /not authorized/i.test(e.message) ? 'noEmail'
            : /error sending/i.test(e.message) ? 'noEmail'
            : e.code === 'weak_password' ? 'weakPassword'
              : /rate limit|security purposes/i.test(e.message) ? 'tooManyEmails'
                : /failed to fetch|load failed|networkerror/i.test(e.message) ? 'offline' : e.message
  const clearError = useCallback(() => setError(''), [])
  /** the code is used, or no longer wanted */
  const endReset = useCallback(() => {
    localStorage.removeItem(CODE_SENT)
    setResetEmail('')
    setStatus((s) => (s === 'resetSent' ? 'signedOut' : s))
  }, [])

  async function signIn(addr: string, password: string) {
    if (!client) return false
    setError('')
    const { error: e } = await client.auth.signInWithPassword({ email: addr, password })
    if (e) setError(why(e))
    return !e
  }

  /** Creates the account. 'in' = signed in at once; 'confirm' = Supabase wants the email confirmed first. */
  async function signUp(addr: string, password: string): Promise<'in' | 'confirm' | 'taken' | 'failed'> {
    if (!client) return 'failed'
    setError('')
    const { data: d, error: e } = await client.auth.signUp({ email: addr, password, options: { emailRedirectTo: here() } })
    // for an email that already has an account Supabase answers either with an error or with a user that has no identities
    const reason = e ? why(e) : d.user?.identities?.length === 0 ? 'taken' : ''
    if (reason === 'taken') {
      // the same password: they simply meant to sign in
      const again = await client.auth.signInWithPassword({ email: addr, password })
      if (!again.error) return 'in'
      setError('taken')
      return 'taken'
    }
    if (reason) { setError(reason); return 'failed' }
    if (d.session) return 'in'
    setStatus('confirm')
    return 'confirm'
  }

  /** Sends the email with the code to choose a new password. */
  async function resetPassword(addr: string) {
    if (!client) return
    setError('')
    const { error: e } = await client.auth.resetPasswordForEmail(addr, { redirectTo: here() })
    if (e) setError(why(e))
    else {
      safeSet(CODE_SENT, JSON.stringify({ email: addr, at: Date.now() }))
      setResetEmail(addr)
      setStatus('resetSent')
    }
    return !e
  }

  /** The code from that email signs you in; what comes next is choosing the new password. */
  async function enterCode(code: string) {
    if (!client) return false
    setError('')
    // before the answer: the app must not show between the code and the new password
    try { sessionStorage.setItem(RECOVERY, '1') } catch { /* private mode */ }
    setRecovering(true)
    const { error: e } = await client.auth.verifyOtp({ email: resetEmail, token: code, type: 'recovery' })
    if (e) { endRecovery(); setError(e.code === 'otp_expired' || /expired|invalid/i.test(e.message) ? 'badCode' : why(e)); return false }
    endReset()
    return true
  }

  /** Saves the new password, after opening the link in the email. */
  async function setNewPassword(password: string) {
    if (!client) return false
    setError('')
    const { error: e } = await client.auth.updateUser({ password })
    if (e) { setError(/different from the old/i.test(e.message) ? 'samePassword' : why(e)); return false }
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
    setSession(hasSession())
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

  /** The account no longer exists. The device forgets it before the first screen shows, which would otherwise ask to sign in to it. */
  async function accountGone() {
    const erased = eraseDevice()
    eraseDeviceKeys()
    await erased
  }

  /** Deletes the account with its diary, username and friendships (supabase/delete-account.sql), then clears this device. false = nothing was deleted. */
  async function deleteAccount(): Promise<boolean> {
    if (!client || !user.current) return false
    const { error: e } = await client.rpc('delete_my_account')
    if (e) return false
    endReset()
    await accountGone()
    return true
  }

  return { enabled: !!client, email, userId, status, ready, session, recovering, lastSync, error, clearError, endRecovery, signIn, signUp, resetEmail, endReset, enterCode, signOut, eraseDevice, deleteAccount, resetPassword, setNewPassword, syncNow }
}
export type Sync = ReturnType<typeof useSync>
