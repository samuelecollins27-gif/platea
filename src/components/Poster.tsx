import { useEffect, useRef, useState } from 'react'
import { usePoster } from '../lib/posters'

/** A film poster, looked up when it scrolls into view. Shows a plain frame until then or if none is found. */
export function Poster({ title, year, src, className = '', lookup = true }: { title: string; year?: number; src?: string; className?: string; lookup?: boolean }) {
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
      {url && !failed ? <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} /> : <span className="poster-blank">{title.slice(0, 1)}</span>}
    </span>
  )
}
