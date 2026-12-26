import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { useKept } from '../lib/kept'
import { EASE, stillness, useMouseDrag } from '../lib/motion'
import type { NearCinema, NowFilm } from '../lib/nowShowing'
import type { OnNow } from '../lib/onNow'
import { usePosition } from '../lib/position'
import { NearButton } from './NearButton'
import { Poster } from './Poster'

interface Props {
  /** every film once, under the nearest cinema that has it */
  cinemas: OnNow
  onOpen: (title: string) => void
  onOpenAll: () => void
  onOpenTheater: (id: string) => void
}

/** A cinema's name over its films, with how far it is once the position is known: a tap opens its page. */
export function NowPlace({ cinema: { theater: x, far }, onOpen }: { cinema: NearCinema; onOpen: () => void }) {
  const { t } = useI18n()
  const { from } = usePosition()
  return (
    <button type="button" className="now-place" onClick={onOpen}>
      <b>{x.name}</b>
      <span>{from ? `${t.where.km(far)}, ${x.city}` : x.city}</span>
    </button>
  )
}

export function NowFilmButton({ film: f, onOpen }: { film: NowFilm; onOpen: () => void }) {
  return (
    <button type="button" className="now-film" data-film={f.key} onClick={onOpen}>
      <Poster title={f.title} src={f.poster} />
      <span className="now-title">{f.title}</span>
    </button>
  )
}

/** The films showing now, a row of posters to slide, cinema by cinema from the nearest: a tap says where and when. */
export function NowStrip({ cinemas, onOpen, onOpenAll, onOpenTheater }: Props) {
  const { t } = useI18n()
  const { status } = usePosition()
  const row = useRef<HTMLDivElement>(null)
  // coming back from a film finds the row where it was
  const [slid, setSlid] = useKept('nowSlid', () => 0)
  const leave = (open: () => void) => { setSlid(row.current?.scrollLeft ?? 0); open() }
  const order = cinemas.map((c) => `${c.theater.id}:${c.films.map((f) => f.key).join()}`).join('|')
  const before = useRef<{ order: string; left: Map<string, number> } | null>(null)
  // a new order starts from its first cinema, and the posters in sight glide to their new place
  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const last = before.current
    const was = el.scrollLeft
    if (!last) el.scrollLeft = slid
    else if (last.order !== order) el.scrollLeft = 0
    const posters = [...el.querySelectorAll<HTMLElement>('[data-film]')]
    const left = new Map(posters.map((x) => [x.dataset.film!, x.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft]))
    before.current = { order, left }
    if (!last || last.order === order || stillness()) return
    const wide = el.clientWidth
    for (const x of posters) {
      const to = left.get(x.dataset.film!)!
      if (to > wide) break
      const old = (last.left.get(x.dataset.film!) ?? Infinity) - was
      const seen = old > -96 && old < wide
      if (seen && old === to) continue
      x.animate(seen ? [{ transform: `translateX(${old - to}px)` }, { transform: 'none' }] : [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: EASE })
    }
  }, [order]) // eslint-disable-line react-hooks/exhaustive-deps

  // with a mouse the row is dragged, or turned a page at a time with the arrows
  const drag = useMouseDrag(row)
  const [ends, setEnds] = useState({ first: true, last: false })
  const measure = () => {
    const el = row.current
    if (!el) return
    const now = { first: el.scrollLeft < 2, last: el.scrollLeft > el.scrollWidth - el.clientWidth - 2 }
    setEnds((e) => (e.first === now.first && e.last === now.last ? e : now))
  }
  useLayoutEffect(measure, [order])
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
      <div className="now-head">
        <h2 className="label">{t.where.now}</h2>
        <NearButton />
      </div>
      {status === 'failed' && <p className="sub small" role="status">{t.where.noPosition}</p>}
      <div className="now-slide">
      {arrow(-1, ends.first)}
      <div className="now-films" ref={row} onScroll={measure} {...drag}>
        {cinemas.map(({ theater: x, far, films }) => (
          <div key={x.id} className="now-cinema">
            <NowPlace cinema={{ theater: x, far }} onOpen={() => leave(() => onOpenTheater(x.id))} />
            <div className="now-row">
              {films.map((f) => <NowFilmButton key={f.key} film={f} onOpen={() => leave(() => onOpen(f.title))} />)}
            </div>
          </div>
        ))}
      </div>
      {arrow(1, ends.last)}
      </div>
      <button type="button" className="btn ghost now-more" onClick={() => leave(onOpenAll)}>{t.where.allFilms(cinemas.reduce((n, c) => n + c.films.length, 0))}</button>
    </section>
  )
}
