import { useI18n } from '../i18n'
import { ROWS, parseSeat, seatName, type Layout } from '../lib/seats'

interface Props {
  layout: Layout
  seat?: string
  /** pick mode: tap a seat to choose it */
  onPick?: (seat: string) => void
  /** edit mode: change rows and seats per row */
  onLayout?: (l: Layout) => void
}

/** The screen's seating plan, screen at the top, row A nearest. */
export function SeatMap({ layout, seat, onPick, onLayout }: Props) {
  const { t } = useI18n()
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
