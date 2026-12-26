import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useI18n } from '../i18n'
import { setAsker, type Question } from '../lib/ask'
import { Stub } from './Stub'
import '../ask.css'

/** A second quick tap on what opened the question must not answer it. */
const DOUBLE_TAP = 350

/** The app's own yes/no window (lib/ask.ts), in one place over every page. */
export function AskHost() {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  const no = useRef<HTMLButtonElement>(null)
  const pending = useRef<((yes: boolean) => void) | null>(null)
  const openedAt = useRef(0)
  // stays after the answer, so the window isn't empty while it slides away
  const [q, setQ] = useState<Question | null>(null)

  const answer = (yes: boolean) => {
    const done = pending.current
    pending.current = null
    ref.current?.close()
    done?.(yes)
  }
  const tap = (yes: boolean) => { if (performance.now() - openedAt.current > DOUBLE_TAP) answer(yes) }

  useEffect(() => {
    const leave = () => answer(false)
    setAsker((next) => new Promise((resolve) => {
      answer(false)
      flushSync(() => setQ(next))
      pending.current = resolve
      openedAt.current = performance.now()
      ref.current?.showModal()
      no.current?.focus()
    }))
    // the phone's back gesture leaves the page the question was about
    window.addEventListener('popstate', leave)
    return () => { setAsker(null); window.removeEventListener('popstate', leave); leave() }
  }, [])

  return (
    <dialog
      ref={ref}
      className="log-sheet ask"
      role="alertdialog"
      aria-labelledby="ask-title"
      aria-describedby={q?.text ? 'ask-text' : undefined}
      // Esc; a question opened right after this one is not answered by it
      onClose={() => { if (!ref.current?.open) answer(false) }}
      onClick={(e) => { if (e.target === e.currentTarget) tap(false) }}
    >
      {q && (
        <>
          <h2 id="ask-title">{q.title}</h2>
          {q.text && <p id="ask-text">{q.text}</p>}
          {q.film && <Stub key={q.film.id} screening={q.film} theaterName={q.cinema} />}
          <div className="ask-actions">
            <button ref={no} type="button" className="btn ghost" onClick={() => tap(false)}>{q.no ?? t.ask.cancel}</button>
            <button type="button" className={`btn${q.danger ? ' danger' : ''}`} onClick={() => tap(true)}>{q.yes}</button>
          </div>
        </>
      )}
    </dialog>
  )
}
