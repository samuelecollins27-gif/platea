import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Sync } from '../lib/sync'
import { AccountForm } from './AccountForm'

/** The stalls ("platea") seen from the back: rows curving towards the lit screen, wider the nearer they are. */
const ROWS = Array.from({ length: 6 }, (_, r) => {
  const n = 9 + r * 2
  const size = 11 + r * 3.4
  const gap = size * 1.32
  return Array.from({ length: n }, (_, i) => {
    const off = i - (n - 1) / 2
    return { x: 195 + off * gap, y: 90 + r * 21 + r * r * 1.6 - off * off * (0.35 + r * 0.05), size, turn: -off * 1.6, mine: r === 2 && off === 0 }
  })
})

export function Stalls() {
  return (
    <svg className="gate-stalls" viewBox="0 0 390 270" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <linearGradient id="gate-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6dcae" stopOpacity="0.34" />
          <stop offset="1" stopColor="#f6dcae" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M92 58 H298 L390 250 H0 Z" fill="url(#gate-beam)" />
      <path d="M92 12 Q195 20 298 12 V58 Q195 66 92 58 Z" fill="#f6dcae" />
      {ROWS.map((row, r) => (
        <g key={r} opacity={0.5 + r * 0.1}>
          {row.map((s) => (
            <path key={s.x} className={s.mine ? 'mine' : undefined} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.turn.toFixed(1)}) scale(${(s.size / 10).toFixed(2)})`}
              d="M-5 5V-2.5Q-5 -5 -2.5 -5H2.5Q5 -5 5 -2.5V5Q5 6 4 6H-4Q-5 6 -5 5Z" />
          ))}
        </g>
      ))}
    </svg>
  )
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
      <Stalls />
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
