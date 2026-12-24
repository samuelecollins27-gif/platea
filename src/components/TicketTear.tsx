import { useEffect, useRef, type CSSProperties } from 'react'
import { Stub } from './Stub'
import type { Screening } from '../types'

/** the ticket being torn, and where it sat on the form (viewport pixels) */
export interface Tearing { screening: Omit<Screening, 'id' | 'source'>; venue?: string; from: { left: number; top: number; width: number; height: number } }

/** ms from the start: the dark backdrop has closed, everything has faded (keep in step with index.css) */
const COVERED = 300
const DONE = 1750

/** The ragged line along the perforation: how far each point strays from it, in px, top to bottom. */
const RAGGED = [0, 2, -1, 1.5, -2, 0.5, -1.5, 2.5, 0, -2, 1, -0.5, 2, -1.5, 1, -2.5, 0.5, 2, -1, 0]
/** the perforation runs this far from the ticket's right edge (see .stub-seat) */
const PERF = 83
const line = (shift = 0) => RAGGED.map((x, i) => `calc(100% - ${PERF - x - shift}px) ${((i / (RAGGED.length - 1)) * 100).toFixed(1)}%`)
const KEPT = `polygon(0 0, ${line().join(', ')}, 0 100%)`
const FIBRE = `polygon(0 0, ${line(2).join(', ')}, 0 100%)`
const TORN = `polygon(${line().join(', ')}, 100% 100%, 100% 0)`

/** False when the device asks for less motion: the film is then saved without the ticket being torn. */
export const canTear = () => !matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A film was logged: its ticket rises from the form to the middle of the screen and the seat stub is torn off.
 * Only transforms and opacity move, so it stays smooth while the next screen is built behind it.
 */
export function TicketTear({ ticket, onCovered, onDone }: { ticket: Tearing; /** the form is hidden: time to change screen */ onCovered: () => void; onDone: () => void }) {
  const calls = useRef({ onCovered, onDone })
  useEffect(() => { calls.current = { onCovered, onDone } })
  const covered = useRef(false)
  const cover = () => {
    if (covered.current) return
    covered.current = true
    calls.current.onCovered()
  }
  useEffect(() => {
    const a = setTimeout(cover, COVERED)
    const b = setTimeout(() => calls.current.onDone(), DONE)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const { left, top, width, height } = ticket.from
  const style = {
    width,
    '--from-x': `${left + width / 2 - innerWidth / 2}px`,
    // a ticket below the fold comes in from just under the screen
    '--from-y': `${Math.min(top + height / 2, innerHeight + height / 2) - innerHeight / 2}px`,
  } as CSSProperties
  const stub = <Stub screening={ticket.screening} theaterName={ticket.venue} lookup={false} eager />
  return (
    <div className="tear" aria-hidden="true" onClick={() => { cover(); onDone() }}>
      <div className="tear-ticket" style={style}>
        <div className="tear-kept">
          <div className="tear-fibre" style={{ clipPath: FIBRE }} />
          <div style={{ clipPath: KEPT }}>{stub}</div>
        </div>
        <div className="tear-torn"><div style={{ clipPath: TORN }}>{stub}</div></div>
      </div>
    </div>
  )
}
