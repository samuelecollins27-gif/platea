import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'

/** The plot in three lines; a button opens the rest, only when there is more to read. */
export function FilmPlot({ text }: { text: string }) {
  const { t } = useI18n()
  const ref = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || open) return
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 1)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [text, open])
  return (
    <section className="film-about">
      <h2 className="vh">{t.film.plot}</h2>
      <p ref={ref} className={`film-plot${open ? '' : ' short'}`}>{text}</p>
      {(cut || open) && <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.film.less : t.film.more}</button>}
    </section>
  )
}
