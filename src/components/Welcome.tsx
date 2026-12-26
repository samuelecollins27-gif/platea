import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Sync } from '../lib/sync'
import { useInCinemas } from '../lib/inCinemas'
import { AccountForm } from './AccountForm'
import { Poster } from './Poster'

/** The films in cinemas today, fading into the page; without a connection only the name of the app is left. */
export function GatePosters() {
  const { lang } = useI18n()
  const films = useInCinemas(lang).filter((f) => f.poster).slice(0, 10)
  return <div className="gate-posters" aria-hidden="true">{films.length > 5 && films.map((f) => <Poster key={f.id} title={f.title} src={f.poster} lookup={false} />)}</div>
}

interface Props {
  sync: Sync
  /** films already logged here without an account: they join the new one */
  films: number
  /** someone with an account was here before: start from signing in */
  returning: boolean
  /** a message from just before, such as having signed out */
  note?: string
  /** no account for now: the diary stays on this device */
  onSkip: () => void
  /** opened from inside the app rather than on first launch: this closes it */
  onClose?: () => void
}

/** What Platea opens on until you have an account: create it, or sign in. */
export function Welcome({ sync, films, returning, note, onSkip, onClose }: Props) {
  const { t, lang, setLang } = useI18n()
  const [mode, setMode] = useState<'create' | 'login'>(returning || sync.error || sync.resetEmail ? 'login' : 'create')
  const g = t.gate
  const choosing = !!sync.email && sync.recovering
  const waiting = !choosing && sync.status === 'resetSent'
  const title = choosing ? g.newPasswordTitle : waiting ? g.codeTitle : mode === 'create' ? g.createTitle : g.loginTitle
  const text = choosing ? t.sync.newPasswordIntro : waiting ? g.codeText(sync.resetEmail) : mode === 'create' ? (films ? g.createTextFilms(films) : g.createText) : films ? g.loginTextFilms(films) : g.loginText
  return (
    <div className="gate">
      <div className="gate-top">
        <span className="logo">Platea</span>
        <button type="button" className="gate-quiet" lang={lang === 'it' ? 'en' : 'it'} onClick={() => setLang(lang === 'it' ? 'en' : 'it')}>{lang === 'it' ? 'English' : 'Italiano'}</button>
      </div>
      <GatePosters />
      <main className="gate-body">
        {!sync.ready ? <p className="sub" role="status">{g.opening}</p> : (
          <>
            <h1>{title}</h1>
            <p className="gate-text">{text}</p>
            {note && !waiting && <div className="banner" role="status">{note}</div>}
            <AccountForm sync={sync} mode={mode} onMode={setMode} />
            {onClose
              ? <button type="button" className="gate-quiet" onClick={onClose}>{g.close}</button>
              : !choosing && <button type="button" className="gate-quiet" onClick={onSkip}>{g.skip}</button>}
          </>
        )}
      </main>
    </div>
  )
}
