import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useKept } from '../lib/kept'
import { useMouseDrag } from '../lib/motion'
import { useFilmName } from '../lib/filmTitle'
import type { Screening } from '../types'
import { Poster } from './Poster'

/** a shelf is a glance: the rest is on the cinema's own page */
const MOST = 24

interface Props {
  /** tells this shelf from the others, to find it where it was on the way back */
  id: string
  films: Screening[]
  onOpen: (id: string) => void
  /** where the films past the first ones are; absent: they are all here */
  onAll?: () => void
  allLabel?: string
  /** under each poster */
  note?: (s: Screening) => ReactNode
  big?: boolean
}

/** A row of posters to slide sideways: a tap opens the film. */
export function Shelf({ id, films, onOpen, onAll, allLabel, note, big }: Props) {
  const name = useFilmName()
  const row = useRef<HTMLDivElement>(null)
  const [slid, setSlid] = useKept(`shelf-${id}`, () => 0)
  useLayoutEffect(() => { if (row.current) row.current.scrollLeft = slid }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useMouseDrag(row)
  const shown = onAll ? films.slice(0, MOST) : films
  return (
    <div className={`shelf${big ? ' big' : ''}`} ref={row} {...drag}>
      {shown.map((s) => (
        <button key={s.id} type="button" aria-label={name(s)} onClick={() => { setSlid(row.current?.scrollLeft ?? 0); onOpen(s.id) }}>
          <Poster title={s.title} year={s.year} src={s.poster} />
          {note && <small>{note(s)}</small>}
        </button>
      ))}
      {shown.length < films.length && <button type="button" className="shelf-all" onClick={onAll} aria-label={allLabel}>+{films.length - shown.length}</button>}
    </div>
  )
}
