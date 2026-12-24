import { useEffect, useRef, useState } from 'react'
import { usePoster } from '../lib/posters'

/** A film poster, looked up when it scrolls into view. Until then, or if none is found, shows a typeset card with the title. */
export function Poster({ title, year, src, className = '', lookup = true, eager = false }: { title: string; year?: number; src?: string; className?: string; lookup?: boolean; /** already loaded elsewhere: show it without waiting */ eager?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  const [failedUrl, setFailedUrl] = useState('')
  useEffect(() => {
    const el = ref.current
    if (!el || visible) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect() } }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [visible])
  const url = usePoster(title, year, src, visible && lookup)
  const failed = !!url && failedUrl === url
  return (
    <span ref={ref} className={`poster ${className}${url && !failed ? ' has' : ''}`} aria-hidden="true">
      {url && !failed ? <img src={url} alt="" loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'sync' : 'async'} referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} /> : <span className="poster-blank"><b>{title}</b>{year ? <i>{year}</i> : null}</span>}
    </span>
  )
}
