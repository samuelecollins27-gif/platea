import { useState } from 'react'
import type { Theater } from '../types'
import { useI18n } from '../i18n'
import { backdropFor, LICENSE_URL } from '../lib/backdrops'
import { CinemaStamp } from './CinemaStamp'

/**
 * The cinema page header: your own photo when you've added one, otherwise a stock photo of a cinema,
 * with its credit and said to be generic. If neither loads (offline), a warm dark panel with the
 * cinema's passport stamp as a watermark.
 */
export function Hero({ theater: th, children }: { theater: Theater; children?: React.ReactNode }) {
  const { t } = useI18n()
  const [broken, setBroken] = useState<string[]>([])
  const own = th.userPhoto && !broken.includes(th.userPhoto) ? th.userPhoto : undefined
  const backdrop = backdropFor(th)
  const stock = !own && !broken.includes(backdrop.src) ? backdrop : undefined
  const src = own ?? stock?.src
  return (
    <figure className={`hero${src ? ' photo' : ' plain'}${stock ? ' stock' : ''}`}>
      {src ? (
        <img key={src} src={src} alt="" decoding="async" onError={() => setBroken((b) => [...b, src])} />
      ) : (
        <div className="hero-mark" aria-hidden="true"><CinemaStamp theater={th} visited /></div>
      )}
      <div className="hero-shade" />
      <div className="hero-text">{children}</div>
      {stock && (
        <figcaption>
          {t.theater.stockPhoto} · <a href={stock.page} target="_blank" rel="noreferrer">{stock.credit}</a>, <a href={LICENSE_URL} target="_blank" rel="noreferrer">CC BY 2.0</a>, {t.theater.stockEdited}
        </figcaption>
      )}
    </figure>
  )
}
