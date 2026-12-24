import { animateHeight, stillness } from '../lib/motion'
import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'

/** The plot in three lines; a button opens the rest, only when there is more to read. */
export function FilmPlot({ text }: { text: string }) {
  const { t } = useI18n()
  const ref = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  // the text grows and shrinks, and what follows glides along
  const before = useRef(0)
  useLayoutEffect(() => {
    const el = ref.current, from = before.current
    before.current = 0
    if (!el || !from || stillness()) return
    const a = animateHeight(el, from, el.offsetHeight)
    return () => a.cancel()
  }, [open])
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
      {(cut || open) && <button className="link" aria-expanded={open} onClick={() => { before.current = ref.current?.offsetHeight ?? 0; setOpen(!open) }}>{open ? t.film.less : t.film.more}</button>}
    </section>
  )
}
