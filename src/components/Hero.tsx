import { useState } from 'react'
import type { Theater } from '../types'
import { useI18n } from '../i18n'

/** The cinema's picture: your own photo, else a freely licensed one, else a marquee-style cover with its name. */
export function Hero({ theater: th, posters = [], children }: { theater: Theater; posters?: string[]; children?: React.ReactNode }) {
  const { t } = useI18n()
  const [broken, setBroken] = useState('')
  const photo = th.userPhoto ?? th.photo?.url
  // a photo that fails to load falls back to the cover, never a broken image
  const src = photo && photo !== broken ? photo : undefined
  const collage = !src && posters.length >= 3
  return (
    <figure className={`hero${src ? '' : collage ? ' collage' : ' marquee'}`}>
      {src ? (
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(src)} />
      ) : collage ? (
        <div className="collage-art" aria-hidden="true">
          {posters.slice(0, 8).map((p) => <img key={p} src={p} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />)}
        </div>
      ) : (
        <div className="marquee-art" aria-hidden="true">
          <span>{th.name}</span>
        </div>
      )}
      <div className="hero-shade" />
      <div className="hero-text">{children}</div>
      {!th.userPhoto && th.photo && src && (
        <figcaption>
          <a href={th.photo.page} target="_blank" rel="noreferrer">{t.theater.photoBy(th.photo.caption ?? th.name, th.photo.credit, th.photo.license)}</a>
        </figcaption>
      )}
    </figure>
  )
}

export function Thumb({ theater: th, fallback }: { theater: Theater; fallback?: string }) {
  const [broken, setBroken] = useState<string[]>([])
  const src = [th.userPhoto, th.photo?.url, fallback].find((u) => u && !broken.includes(u))
  return (
    <span className={`thumb${src ? '' : ' marquee'}`} aria-hidden="true">
      {src ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken((b) => [...b, src])} /> : <span className="thumb-initial">{th.name.replace(/^(Cinema|Multisala|Arena)\s+/i, '').slice(0, 1)}</span>}
    </span>
  )
}
