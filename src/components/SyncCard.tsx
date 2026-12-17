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
      ) : sync.status !== 'codeSent' ? (
        <form className="stack tight" onSubmit={(e) => { e.preventDefault(); if (addr.includes('@')) run(() => sync.sendCode(addr.trim())) }}>
          <span className="sub">{t.sync.intro}</span>
          <input className="fld" type="email" autoComplete="email" inputMode="email" value={addr} onChange={(e) => setAddr(e.target.value)} placeholder={t.sync.emailPlaceholder} aria-label={t.sync.emailPlaceholder} required />
          <button className="btn" disabled={busy}>{t.sync.sendCode}</button>
        </form>
      ) : (
        <form className="stack tight" onSubmit={(e) => { e.preventDefault(); run(() => sync.verifyCode(addr.trim(), code)) }}>
          <span className="sub">{t.sync.codeSent(addr)}</span>
          <input className="fld code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="123456" aria-label={t.sync.codeLabel} required />
          <button className="btn" disabled={busy || code.length < 6}>{t.sync.verify}</button>
          <button type="button" className="link" onClick={() => run(() => sync.sendCode(addr.trim()))}>{t.sync.resend}</button>
        </form>
      )}
      {sync.error && <div className="banner error">{sync.error}</div>}
    </div>
  )
}
