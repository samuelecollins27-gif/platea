import type { CSSProperties } from 'react'
import { useI18n } from '../i18n'
import { ROWS, findSeat, parseSeat, planSeats, seatName, type Layout, type Plan } from '../lib/seats'

interface Props {
  layout: Layout
  /** the screen's real plan, when we have it: drawn as is, and not editable */
  plan?: Plan | null
  seat?: string
  /** pick mode: tap a seat to choose it */
  onPick?: (seat: string) => void
  /** edit mode: change rows and seats per row */
  onLayout?: (l: Layout) => void
}

/** The screen's seating plan, screen at the top, row A nearest. */
export function SeatMap({ layout, plan, seat, onPick, onLayout }: Props) {
  const { t } = useI18n()
  if (plan) return <RealMap plan={plan} seat={findSeat(plan, seat)?.name} onPick={onPick} />
  const sel = parseSeat(seat)
  const aisle = layout.seats >= 12 ? Math.ceil(layout.seats / 2) : 0
  const step = (k: keyof Layout, d: number, min: number, max: number) => onLayout?.({ ...layout, [k]: Math.min(max, Math.max(min, layout[k] + d)) })
  return (
    <div className="seatmap">
      <div className="seat-screen">{t.seats.screen}</div>
      <div className="seat-rows">
        {Array.from({ length: layout.rows }, (_, r) => (
          <div key={r} className="seat-row">
            <span className="seat-label">{ROWS[r]}</span>
            <div className="seat-line" style={{ gridTemplateColumns: `repeat(${layout.seats + (aisle ? 1 : 0)}, 1fr)` }}>
              {Array.from({ length: layout.seats }, (_, i) => {
                const n = i + 1
                const on = sel?.row === r && sel.seat === n
                const el = onPick ? (
                  <button key={n} type="button" className={`seat${on ? ' on' : ''}`} aria-label={seatName(r, n)} aria-pressed={on} onClick={() => onPick(seatName(r, n))} />
                ) : (
                  <span key={n} className={`seat${on ? ' on' : ''}`} />
                )
                return aisle && n === aisle ? [el, <span key={`a${r}`} className="seat-aisle" />] : el
              })}
            </div>
            <span className="seat-label">{ROWS[r]}</span>
          </div>
        ))}
      </div>
      {onLayout && (
        <div className="seat-edit">
          <span>{t.seats.rows}</span>
          <button type="button" className="chip-btn" onClick={() => step('rows', -1, 3, 26)}>−</button>
          <b>{layout.rows}</b>
          <button type="button" className="chip-btn" onClick={() => step('rows', 1, 3, 26)}>+</button>
          <span>{t.seats.perRow}</span>
          <button type="button" className="chip-btn" onClick={() => step('seats', -1, 4, 40)}>−</button>
          <b>{layout.seats}</b>
          <button type="button" className="chip-btn" onClick={() => step('seats', 1, 4, 40)}>+</button>
        </div>
      )}
    </div>
  )
}

/** Opens a plan wider than the screen on its middle, or on the seat already chosen. */
function centre(el: HTMLDivElement | null) {
  const on = el?.querySelector<HTMLElement>('.seat.on')
  if (el) el.scrollLeft = on ? on.offsetLeft - el.clientWidth / 2 : (el.scrollWidth - el.clientWidth) / 2
}

/** A real plan: every seat where it actually is, gaps for the aisles, wheelchair spaces marked. */
function RealMap({ plan, seat, onPick }: { plan: Plan; seat?: string; onPick?: (seat: string) => void }) {
  const { t } = useI18n()
  const label = Math.max(...plan.rows.map(([l, seats]) => (seats.length ? l.length : 0)))
  // on a phone the seats of a big hall would be too small to tap: they keep a minimum size and the plan scrolls sideways
  const wide = !!onPick && plan.cols > 24
  return (
    <div className={`seatmap real${wide ? ' wide' : ''}`} style={{ '--cols': plan.cols, ...(label > 2 ? { '--seat-label': '20px' } : {}) } as CSSProperties}>
      <div className="seat-screen">{t.seats.screen}</div>
      <div className="seat-rows" ref={wide ? centre : undefined}>
        {plan.rows.map((row, r) => !row[1].length ? (
          // no seats: a cross aisle, named when the balcony starts there
          <div key={r} className="seat-gap">{row[0] === 'galleria' && t.seats.gallery}</div>
        ) : (
          <div key={r} className="seat-row">
            <span className="seat-label">{row[0]}</span>
            <div className="seat-line" style={{ gridTemplateColumns: `repeat(${plan.cols}, 1fr)` }}>
              {planSeats(row).map(({ col, kind, wheel, name }) => {
                const style = { gridColumn: col }
                const on = seat === name
                const cls = `seat${wheel ? ' wheel' : ''}${on ? ' on' : ''}${kind && !wheel ? ' k' + kind : ''}`
                const label = wheel ? `${t.seats.wheelchair} (${name})` : name
                return onPick
                  ? <button key={col} type="button" className={cls} style={style} aria-label={label} aria-pressed={on} title={label} onClick={() => onPick(name)} />
                  : <span key={col} className={cls} style={style} title={label} />
              })}
            </div>
            <span className="seat-label">{row[0]}</span>
          </div>
        ))}
      </div>
      <p className="sub small seat-source">{t.seats.realPlan}{wide && ` ${t.seats.slide}`}</p>
    </div>
  )
}
