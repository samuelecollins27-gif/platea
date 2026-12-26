import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Sync } from '../lib/sync'

/** Email and password: a new account, signing in, or, when it's forgotten, the code from the email and then the new password. */
export function AccountForm({ sync, mode, onMode }: { sync: Sync; mode: 'create' | 'login'; onMode: (m: 'create' | 'login') => void }) {
  const { t, lang } = useI18n()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const s = t.sync
  const choosing = !!sync.email && sync.recovering
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setMsg(''); try { await f() } finally { setBusy(false) } }
  const known: Record<string, string> = {
    wrongPassword: s.wrongPassword, taken: s.taken, samePassword: s.samePassword, tooManyEmails: s.tooManyEmails,
    badLink: s.badLink, unconfirmed: s.unconfirmed, noEmail: s.noEmail, badCode: s.badCode, weakPassword: s.weakPassword, offline: s.offline,
  }

  function switchTo(m: 'create' | 'login') { setMsg(''); setPassword(''); sync.clearError(); onMode(m) }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    run(async () => {
      if (choosing) { await sync.setNewPassword(password); return }
      const addr = email.trim()
      if (mode === 'login') { await sync.signIn(addr, password); return }
      const r = await sync.signUp(addr, password)
      // the email already has an account, or must be confirmed first: next comes signing in
      if (r === 'taken' || r === 'confirm') onMode('login')
    })
  }
  function forgot() {
    if (!email.includes('@')) { setMsg(s.forgotNeedsEmail); return }
    run(() => sync.resetPassword(email.trim()))
  }

  const told = msg || (sync.status === 'confirm' ? s.confirm(email) : '')
  const passwordName = choosing ? s.newPassword : mode === 'create' ? s.choosePassword : s.password

  if (!choosing && sync.status === 'resetSent') {
    return (
      <form className="gate-form" onSubmit={(e) => { e.preventDefault(); run(() => sync.enterCode(code)) }}>
        <input className="fld gate-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder={s.code} aria-label={s.code} required />
        {sync.error && <div className="banner error" role="alert">{known[sync.error] ?? sync.error}</div>}
        {msg && <div className="banner" role="status">{msg}</div>}
        <button className="btn big" disabled={busy}>{busy ? s.wait : s.useCode}</button>
        <div className="gate-links">
          <button type="button" className="link" onClick={() => { setCode(''); setMsg(''); sync.clearError(); sync.endReset() }}>{s.backToSignIn}</button>
          <button type="button" className="link" disabled={busy} onClick={() => run(async () => { setCode(''); if (await sync.resetPassword(sync.resetEmail)) setMsg(s.codeAgain) })}>{s.sendAgain}</button>
        </div>
      </form>
    )
  }
  return (
    <form className="gate-form" onSubmit={submit}>
      {choosing
        ? <input type="email" autoComplete="username" value={sync.email!} readOnly hidden />
        : <input className="fld" type="email" name="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder={s.emailPlaceholder} aria-label={s.emailPlaceholder} required />}
      <div className="gate-pass">
        <input className="fld" type={show ? 'text' : 'password'} name="password" autoComplete={mode === 'create' || choosing ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder={passwordName} aria-label={passwordName} minLength={6} required />
        <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>{show ? s.hidePassword : s.showPassword}</button>
      </div>
      {sync.error && sync.error !== 'noTable' && <div className="banner error" role="alert">{known[sync.error] ?? sync.error}</div>}
      {told && <div className="banner" role="status">{told}</div>}
      <button className="btn big" disabled={busy}>{busy ? s.wait : choosing ? s.savePassword : mode === 'create' ? s.create : s.signIn}</button>
      {!choosing && mode === 'create' && (
        <p className="gate-legal">{t.gate.legal[0]}<a href={`./privacy.html${lang === 'en' ? '#en' : ''}`}>{t.gate.legal[1]}</a>{t.gate.legal[2]}</p>
      )}
      {!choosing && (
        <div className="gate-links">
          <button type="button" className="link" onClick={() => switchTo(mode === 'create' ? 'login' : 'create')}>{mode === 'create' ? s.haveAccount : s.noAccount}</button>
          {mode === 'login' && <button type="button" className="link" disabled={busy} onClick={forgot}>{s.forgot}</button>}
        </div>
      )}
      {choosing && <button type="button" className="link" onClick={sync.endRecovery}>{s.keepPassword}</button>}
    </form>
  )
}
