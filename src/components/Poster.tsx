import { useEffect, useRef, useState } from 'react'
import { useFilmName } from '../lib/filmTitle'
import { usePoster } from '../lib/posters'

/** A film poster, looked up when it scrolls into view. Until then, or if none is found, shows a typeset card with the title. */
export function Poster({ title, year, src, className = '', lookup = true, eager = false }: { title: string; year?: number; src?: string; className?: string; lookup?: boolean; /** already loaded elsewhere: show it without waiting */ eager?: boolean }) {
  const name = useFilmName()
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  const [failed, setFailed] = useState<string[]>([])
  const [loaded, setLoaded] = useState('')
  useEffect(() => {
    const el = ref.current
    if (!el || visible) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect() } }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [visible])
  const url = usePoster(title, year, src && failed.includes(src) ? undefined : src, visible && lookup)
  const show = !!url && !failed.includes(url)
  // an image known from the start: the typeset card only appears if it is slow to arrive
  const [known] = useState(show)
  return (
    <span ref={ref} className={`poster ${className}${show ? ' has' : ''}${known ? ' known' : ''}`} aria-hidden="true">
      <span className="poster-blank"><b>{visible && lookup ? name({ title, year }) : title}</b>{year ? <i>{year}</i> : null}</span>
      {/* already in the browser's memory: shown at once, without fading in again */}
      {show && <img key={url} ref={(el) => { if (el?.complete && el.naturalWidth) setLoaded(url) }} className={loaded === url ? 'in' : ''} src={url} alt="" loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'sync' : 'async'} referrerPolicy="no-referrer" onLoad={() => setLoaded(url)} onError={() => setFailed((f) => [...f, url])} />}
    </span>
  )
}
