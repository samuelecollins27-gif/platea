import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Sync } from '../lib/sync'

/** Sign in with email and password to keep the diary the same on phone and computer. */
export function SyncCard({ sync, onSignOut }: { sync: Sync; onSignOut: () => Promise<unknown> }) {
  const { t } = useI18n()
  const [addr, setAddr] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  if (!sync.enabled) return null
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setMsg(''); try { await f() } finally { setBusy(false) } }
  const when = sync.lastSync ? new Date(sync.lastSync).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null
  const known: Record<string, string> = { wrongPassword: t.sync.wrongPassword, noTable: t.sync.noTable, samePassword: t.sync.samePassword, tooManyEmails: t.sync.tooManyEmails, badLink: t.sync.badLink, storageFull: t.sync.storageFull }

  function forgot() {
    if (!addr.includes('@')) { setMsg(t.sync.forgotNeedsEmail); return }
    run(() => sync.resetPassword(addr.trim()))
  }

  return (
    <div className="card sync">
      <span className="label">{t.sync.title}</span>
      {sync.email && sync.recovering ? (
        <form className="stack tight" onSubmit={(e) => { e.preventDefault(); if (code.length >= 6) run(async () => { if (await sync.setNewPassword(code)) { setCode(''); setMsg(t.sync.passwordSaved) } }) }}>
          <span className="sub">{t.sync.newPasswordIntro}</span>
          <input type="email" autoComplete="username" value={sync.email} readOnly hidden />
          <input className="fld" type="password" autoComplete="new-password" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.sync.newPassword} aria-label={t.sync.newPassword} minLength={6} required />
          <button className="btn" disabled={busy}>{t.sync.savePassword}</button>
        </form>
      ) : sync.email ? (
        <>
          <div className="sync-line"><span className={`sync-dot ${sync.status}`} />{t.sync.signedIn(sync.email)}</div>
          <span className="sub small">{sync.status === 'syncing' ? t.sync.syncing : sync.status === 'error' ? t.sync.failed : when ? t.sync.last(when) : ''}</span>
          <div className="actions">
            <button className="btn ghost" disabled={sync.status === 'syncing'} onClick={() => sync.syncNow()}>{t.sync.now}</button>
            <button className="btn ghost" disabled={busy} onClick={() => run(onSignOut)}>{t.sync.signOut}</button>
          </div>
          <span className="sub small">{t.sync.signOutHint}</span>
        </>
      ) : (
        <form className="stack tight" onSubmit={(e) => { e.preventDefault(); if (addr.includes('@') && code.length >= 6) run(async () => { if (await sync.signIn(addr.trim(), code)) setCode('') }) }}>
          <span className="sub">{sync.status === 'confirm' ? t.sync.confirm(addr) : sync.status === 'resetSent' ? t.sync.resetSent(addr) : t.sync.intro}</span>
          <input className="fld" type="email" autoComplete="email" inputMode="email" value={addr} onChange={(e) => setAddr(e.target.value)} placeholder={t.sync.emailPlaceholder} aria-label={t.sync.emailPlaceholder} required />
          <input className="fld" type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.sync.password} aria-label={t.sync.password} minLength={6} required />
          <button className="btn" disabled={busy}>{t.sync.signIn}</button>
          <button type="button" className="link" disabled={busy} onClick={forgot}>{t.sync.forgot}</button>
        </form>
      )}
      {msg && <div className="banner">{msg}</div>}
      {sync.error && <div className="banner error">{known[sync.error] ?? sync.error}</div>}
    </div>
  )
}
