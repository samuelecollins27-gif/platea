import { useState } from 'react'
import type { Theater } from '../types'
import { CinemaStamp } from './CinemaStamp'

/**
 * The cinema page header: your own photo when you've added one (with a dark fade for the text),
 * otherwise a warm dark panel with the cinema's passport stamp as a watermark.
 */
export function Hero({ theater: th, children }: { theater: Theater; children?: React.ReactNode }) {
  const [broken, setBroken] = useState('')
  const src = th.userPhoto && th.userPhoto !== broken ? th.userPhoto : undefined
  return (
    <figure className={`hero${src ? ' photo' : ' plain'}`}>
      {src ? (
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(src)} />
      ) : (
        <div className="hero-mark" aria-hidden="true"><CinemaStamp theater={th} visited /></div>
      )}
      <div className="hero-shade" />
      <div className="hero-text">{children}</div>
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
