import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { useKept } from '../lib/kept'
import { stillness, useMouseDrag } from '../lib/motion'
import type { NowFilm } from '../lib/inCinemas'
import { Poster } from './Poster'

/** The films in Italian cinemas, a row of posters to slide: a tap opens the film. */
export function NowStrip({ films, onOpen }: { films: NowFilm[]; onOpen: (film: NowFilm) => void }) {
  const { t } = useI18n()
  const row = useRef<HTMLDivElement>(null)
  // coming back from a film finds the row where it was
  const [slid, setSlid] = useKept('nowSlid', () => 0)
  useLayoutEffect(() => { if (row.current) row.current.scrollLeft = slid }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // with a mouse the row is dragged, or turned a page at a time with the arrows
  const drag = useMouseDrag(row)
  const [ends, setEnds] = useState({ first: true, last: false })
  const measure = () => {
    const el = row.current
    if (!el) return
    const now = { first: el.scrollLeft < 2, last: el.scrollLeft > el.scrollWidth - el.clientWidth - 2 }
    setEnds((e) => (e.first === now.first && e.last === now.last ? e : now))
  }
  useLayoutEffect(measure, [films])
  /** a page on starts from the first film cut off or hidden, a page back ends with it: none is skipped */
  const turn = (way: 1 | -1) => {
    const el = row.current!
    const box = el.getBoundingClientRect()
    const pad = parseFloat(getComputedStyle(el).paddingLeft)
    const [from, to] = [box.left + pad, box.right - pad]
    const films = [...el.querySelectorAll('[data-film]')].map((x) => x.getBoundingClientRect())
    const next = way > 0 ? films.find((r) => r.right > to + 1 && r.left > from + 1) : films.findLast((r) => r.left < from - 1)
    if (next) el.scrollBy({ left: way > 0 ? next.left - from : next.right - to, behavior: stillness() ? 'auto' : 'smooth' })
  }
  const arrow = (way: 1 | -1, off: boolean) => (
    <button type="button" className={`now-arrow ${way > 0 ? 'next' : 'prev'}`} aria-label={way > 0 ? t.where.next : t.where.prev} disabled={off} onClick={() => turn(way)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={way > 0 ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7'} /></svg>
    </button>
  )
  return (
    <section className="now-strip" aria-label={t.where.now}>
      <h2 className="label">{t.where.now}</h2>
      <div className="now-slide">
      {arrow(-1, ends.first)}
      <div className="now-films" ref={row} onScroll={measure} {...drag}>
        {films.map((f) => (
          <button key={f.id} type="button" className="now-film" data-film={f.id} onClick={() => { setSlid(row.current?.scrollLeft ?? 0); onOpen(f) }}>
            <Poster title={f.title} year={f.year} src={f.poster} />
            <span className="now-title">{f.title}</span>
          </button>
        ))}
      </div>
      {arrow(1, ends.last)}
      </div>
    </section>
  )
}
