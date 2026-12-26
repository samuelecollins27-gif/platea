import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { SIGN_IN } from '../lib/moved'
import type { Sync } from '../lib/sync'
import { AccountForm } from './AccountForm'
import { GatePosters } from './Welcome'

interface Props {
  /** the new address */
  to: string
  sync: Sync
  /** films in the diary on this device */
  films: number
  onLater: () => void
}

/**
 * The old address, after the move. The new one can't read what is saved on this device, so the films
 * go through the account: the way there shows only once they are safe in it.
 */
export function Moved({ to, sync, films, onLater }: Props) {
  const { t } = useI18n()
  const m = t.moved
  const [mode, setMode] = useState<'create' | 'login'>(sync.session ? 'login' : 'create')
  const [state, setState] = useState<'saving' | 'safe' | 'failed'>('saving')
  const { userId, syncNow } = sync
  const save = useCallback(async () => {
    setState('saving')
    setState((await syncNow()) ? 'safe' : 'failed')
  }, [syncNow])
  useEffect(() => { if (userId) save() }, [userId, save])

  const name = new URL(to).host
  const waiting = sync.status === 'resetSent'
  // signed in here before, the session being read or renewed
  const signingIn = !userId && sync.session
  const ready = userId ? state === 'safe' : films === 0 && !signingIn
  const text = waiting ? t.gate.codeText(sync.resetEmail)
    : ready ? (userId ? m.safe(films) : m.empty)
      : userId || signingIn ? (userId && state === 'failed' ? m.failed : m.saving)
        : m.join(films)
  return (
    <div className="gate">
      <div className="gate-top"><span className="logo">Platea</span></div>
      <GatePosters />
      <main className="gate-body">
        <h1>{waiting ? t.gate.codeTitle : m.title}</h1>
        <p className="gate-text" role="status">{text}</p>
        {ready && (
          <>
            <a className="btn big" href={to + (userId ? SIGN_IN : '')} target="_blank" rel="noreferrer">{m.open(name)}</a>
            <p className="gate-text">{m.home(name)}</p>
          </>
        )}
        {!ready && userId && state === 'failed' && <button type="button" className="btn big" onClick={save}>{m.retry}</button>}
        {!ready && !userId && !signingIn && <AccountForm sync={sync} mode={mode} onMode={setMode} />}
        <button type="button" className="gate-quiet" onClick={onLater}>{m.later}</button>
      </main>
    </div>
  )
}
