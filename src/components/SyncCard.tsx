import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Sync } from '../lib/sync'

/** Sign in with an email code to keep the diary the same on phone and computer. */
export function SyncCard({ sync }: { sync: Sync }) {
  const { t } = useI18n()
  const [addr, setAddr] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  if (!sync.enabled) return null
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } finally { setBusy(false) } }
  const when = sync.lastSync ? new Date(sync.lastSync).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null

  return (
    <div className="card sync">
      <span className="label">{t.sync.title}</span>
      {sync.email ? (
        <>
          <div className="sync-line"><span className={`sync-dot ${sync.status}`} />{t.sync.signedIn(sync.email)}</div>
          <span className="sub small">{sync.status === 'syncing' ? t.sync.syncing : sync.status === 'error' ? t.sync.failed : when ? t.sync.last(when) : ''}</span>
          <div className="actions">
            <button className="btn ghost" disabled={sync.status === 'syncing'} onClick={() => sync.syncNow()}>{t.sync.now}</button>
            <button className="btn ghost" onClick={() => sync.signOut()}>{t.sync.signOut}</button>
          </div>
        </>
      ) : (
        <form className="stack tight" onSubmit={(e) => { e.preventDefault(); if (addr.includes('@') && code.length >= 6) run(() => sync.signIn(addr.trim(), code)) }}>
          <span className="sub">{sync.status === 'confirm' ? t.sync.confirm(addr) : t.sync.intro}</span>
          <input className="fld" type="email" autoComplete="email" inputMode="email" value={addr} onChange={(e) => setAddr(e.target.value)} placeholder={t.sync.emailPlaceholder} aria-label={t.sync.emailPlaceholder} required />
          <input className="fld" type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.sync.password} aria-label={t.sync.password} minLength={6} required />
          <button className="btn" disabled={busy}>{t.sync.signIn}</button>
        </form>
      )}
      {sync.error && <div className="banner error">{sync.error === 'wrongPassword' ? t.sync.wrongPassword : sync.error === 'noTable' ? t.sync.noTable : sync.error}</div>}
    </div>
  )
}
