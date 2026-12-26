import { useLayoutEffect, useRef } from 'react'
import { useI18n } from '../i18n'
import { useKept } from '../lib/kept'
import { EASE, stillness } from '../lib/motion'
import type { NearCinema, NowFilm } from '../lib/nowShowing'
import { usePosition } from '../lib/position'
import { NearButton } from './NearButton'
import { Poster } from './Poster'

interface Props {
  /** every film once, under the nearest cinema that has it */
  cinemas: (NearCinema & { films: NowFilm[] })[]
  onOpen: (title: string) => void
  onOpenTheater: (id: string) => void
}

/** The films showing now, a row of posters to slide, cinema by cinema from the nearest: a tap says where and when. */
export function NowStrip({ cinemas, onOpen, onOpenTheater }: Props) {
  const { t } = useI18n()
  const { from, status } = usePosition()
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
  return (
    <section className="now-strip" aria-label={t.where.now}>
      <div className="now-head">
        <h2 className="label">{t.where.now}</h2>
        <NearButton />
      </div>
      {status === 'failed' && <p className="sub small" role="status">{t.where.noPosition}</p>}
      <div className="now-films" ref={row}>
        {cinemas.map(({ theater: x, far, films }) => (
          <div key={x.id} className="now-cinema">
            <button type="button" className="now-place" onClick={() => leave(() => onOpenTheater(x.id))}>
              <b>{x.name}</b>
              <span>{from ? `${t.where.km(far)}, ${x.city}` : x.city}</span>
            </button>
            <div className="now-row">
              {films.map((f) => (
                <button key={f.key} type="button" className="now-film" data-film={f.key} onClick={() => leave(() => onOpen(f.title))}>
                  <Poster title={f.title} src={f.poster} />
                  <span className="now-title">{f.title}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
