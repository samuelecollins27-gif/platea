import { useState, type ReactNode } from 'react'
import type { Theater } from '../types'
import { useI18n } from '../i18n'
import { backdropFor, LICENSE_URL } from '../lib/backdrops'

/**
 * The picture at the top of a cinema's page, fading into it: your own photo when you've added one, otherwise
 * a stock photo of a cinema, with its credit and said to be generic. If neither loads (offline), just the name.
 */
export function Hero({ theater: th, action, children }: { theater: Theater; /** a control on the picture */ action?: ReactNode; children?: ReactNode }) {
  const { t } = useI18n()
  const [broken, setBroken] = useState<string[]>([])
  const own = th.userPhoto && !broken.includes(th.userPhoto) ? th.userPhoto : undefined
  const backdrop = backdropFor(th)
  const stock = !own && !broken.includes(backdrop.src) ? backdrop : undefined
  const src = own ?? stock?.src
  return (
    <figure className={`hero${src ? '' : ' plain'}`}>
      {src && <img key={src} src={src} alt="" decoding="async" onError={() => setBroken((b) => [...b, src])} />}
      <div className="hero-shade" />
      {stock && (
        <figcaption>
          {t.theater.stockPhoto}, <a href={stock.page} target="_blank" rel="noreferrer">{stock.credit}</a>, <a href={LICENSE_URL} target="_blank" rel="noreferrer">CC BY 2.0</a>, {t.theater.stockEdited}
        </figcaption>
      )}
      {action}
      <div className="hero-text">{children}</div>
    </figure>
  )
}
