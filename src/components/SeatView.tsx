import { useI18n } from '../i18n'
import { placeSeat, type Layout, type Plan } from '../lib/seats'

/** Where you sat, in words: "Posto H11 · a metà sala, al centro". */
export function SeatView({ seat, layout, plan, title }: { seat: string; layout: Layout; plan?: Plan | null; title: string }) {
  const { t } = useI18n()
  const p = placeSeat(seat, layout, plan ?? null)
  if (!p) return null
  const back = layout.rows > 1 ? p.row / (layout.rows - 1) : 0
  const across = (p.x - (layout.seats + 1) / 2) / ((layout.seats - 1) / 2 || 1)
  const where = back < 0.25 ? t.seats.front : back > 0.7 ? t.seats.back : t.seats.middle
  const side = Math.abs(across) <= 0.3 ? t.seats.centre : across < 0 ? t.seats.left : t.seats.right
  return (
    <p className="seatview">
      <span><b>{t.seats.seat(seat)}</b> · {where}, {side}</span>
      <span className="sub small">{title}</span>
    </p>
  )
}
