import { useI18n } from '../i18n'
import { placeSeat, viewFromSeat, type Layout, type Plan } from '../lib/seats'

/** The screen as you saw it from your seat, with the rows in front of you. */
export function SeatView({ seat, layout, plan, poster, title }: { seat: string; layout: Layout; plan?: Plan | null; poster?: string; title: string }) {
  const { t } = useI18n()
  const p = placeSeat(seat, layout, plan ?? null)
  if (!p) return null
  const { row } = p
  const { corners, back } = viewFromSeat(row, p.x, layout)
  const pts = corners.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const ahead = Math.min(row, 4)
  const id = `clip-${seat.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const where = back < 0.25 ? t.seats.front : back > 0.7 ? t.seats.back : t.seats.middle
  const side = (() => { const c = (layout.seats + 1) / 2, d = p.x - c; return Math.abs(d) <= layout.seats * 0.15 ? t.seats.centre : d < 0 ? t.seats.left : t.seats.right })()
  return (
    <figure className="seatview">
      <svg viewBox="0 0 100 60" role="img" aria-label={t.seats.viewAria(seat)}>
        <defs>
          <radialGradient id="glow" cx="50%" cy="20%" r="80%"><stop offset="0" stopColor="#3a2c1c" /><stop offset="1" stopColor="#0c0a08" /></radialGradient>
          <clipPath id={id}><polygon points={pts} /></clipPath>
        </defs>
        <rect width="100" height="60" fill="url(#glow)" />
        <polygon points={pts} fill="#f3e6cf" opacity="0.12" transform="translate(0 1.2)" filter="blur(2px)" />
        <polygon points={pts} fill="#e9dcc6" />
        {poster && <image href={poster} x="0" y="0" width="100" height="60" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} opacity="0.92" />}
        <polygon points={pts} fill="none" stroke="#0c0a08" strokeWidth="0.4" />
        {Array.from({ length: ahead }, (_, i) => {
          const k = ahead - i // rows closer to you are bigger and lower
          const y = 60 - k * 3.2, r = 2.2 + (ahead - k) * 0.5
          return Array.from({ length: 9 }, (_, j) => (
            <ellipse key={`${i}-${j}`} cx={6 + j * 11 + (i % 2) * 5.5} cy={y + r * 0.2} rx={r * 1.05} ry={r * 1.25} fill="#050403" opacity={0.85} />
          ))
        })}
      </svg>
      <figcaption>
        <span><b>{t.seats.seat(seat)}</b> · {where}, {side}</span>
        <span className="sub small">{title}</span>
      </figcaption>
    </figure>
  )
}
