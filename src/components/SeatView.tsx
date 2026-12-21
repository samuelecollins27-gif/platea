import type { CSSProperties } from 'react'
import { useI18n } from '../i18n'
import { placeSeat, viewFromSeat, type Layout, type Plan } from '../lib/seats'

/** Small deterministic hash, so the same seat always shows the same people in front. */
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }

/** The screen as you saw it from your seat, with the rows in front of you. */
export function SeatView({ seat, layout, plan, poster, title }: { seat: string; layout: Layout; plan?: Plan | null; poster?: string; title: string }) {
  const { t } = useI18n()
  const p = placeSeat(seat, layout, plan ?? null)
  if (!p) return null
  const { width, yaw, across, back } = viewFromSeat(p.row, p.x, layout)
  const where = back < 0.25 ? t.seats.front : back > 0.7 ? t.seats.back : t.seats.middle
  const side = Math.abs(across) <= 0.3 ? t.seats.centre : across < 0 ? t.seats.left : t.seats.right
  const ahead = Math.min(p.row, 3)
  const seed = hash(seat + title)
  const stage = { '--sv-w': `${width}%`, '--sv-yaw': `${-yaw}deg`, '--sv-shift': `${-across * 6}%` } as CSSProperties
  return (
    <figure className="seatview">
      <div className="sv-stage" style={stage} role="img" aria-label={t.seats.viewAria(seat)}>
        <div className="sv-screen-box">
          <div className="sv-screen">
            {poster ? (
              <>
                <div className="sv-fill" style={{ backgroundImage: `url("${poster}")` }} />
                <img src={poster} alt="" loading="lazy" />
              </>
            ) : <div className="sv-blank" />}
          </div>
        </div>
        <svg className="sv-rows" viewBox="0 0 200 60" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <defs>
            <linearGradient id="sv-back" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2b221c" />
              <stop offset="0.35" stopColor="#140f0c" />
              <stop offset="1" stopColor="#070505" />
            </linearGradient>
          </defs>
          {Array.from({ length: ahead }, (_, i) => {
            const k = ahead - i // 1 = the row just in front of you; draw the far ones first
            const s = 1 / (1 + 0.45 * (k - 1))
            const w = 26 * s, h = 30 * s, gap = 2.2 * s
            const top = 36 - (k - 1) * 6.5
            const off = ((k % 2) * 0.5 + across * 0.35) * (w + gap)
            const n = Math.ceil(200 / (w + gap)) + 2
            const fade = 1 - (k - 1) * 0.18
            return (
              <g key={k} opacity={fade}>
                {Array.from({ length: n }, (_, j) => {
                  const x = 100 + (j - n / 2) * (w + gap) + off
                  const someone = ((seed >> ((j + k * 7) % 29)) & 3) !== 0
                  const r = w * 0.24
                  return (
                    <g key={j}>
                      {someone && (
                        <>
                          <path d={`M${x + w * 0.14} ${top + h * 0.12} Q${x + w * 0.5} ${top - h * 0.16} ${x + w * 0.86} ${top + h * 0.12} Z`} fill="#0b0807" />
                          <ellipse cx={x + w / 2} cy={top - r * 0.9} rx={r * 0.86} ry={r} fill="#0b0807" />
                          <path d={`M${x + w / 2 - r * 0.7} ${top - r * 1.6} Q${x + w / 2} ${top - r * 2.05} ${x + w / 2 + r * 0.7} ${top - r * 1.6}`} fill="none" stroke="#f3e6cf" strokeOpacity="0.14" strokeWidth={0.5 * s} />
                        </>
                      )}
                      <rect x={x} y={top} width={w} height={h} rx={w * 0.22} fill="url(#sv-back)" />
                      <path d={`M${x + w * 0.2} ${top + 0.4 * s} H${x + w * 0.8}`} stroke="#f3e6cf" strokeOpacity="0.16" strokeWidth={0.6 * s} strokeLinecap="round" />
                    </g>
                  )
                })}
              </g>
            )
          })}
        </svg>
      </div>
      <figcaption>
        <span><b>{t.seats.seat(seat)}</b> · {where}, {side}</span>
        <span className="sub small">{title}</span>
      </figcaption>
    </figure>
  )
}
