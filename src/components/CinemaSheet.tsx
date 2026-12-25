import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { usePosition } from '../lib/position'
import { cinemaGroups, matches } from '../lib/cinemaSearch'
import { Sheet, type SheetRef } from './Sheet'

interface Props {
  ref: SheetRef
  title: string
  theaters: Theater[]
  /** your diary: the cinemas you go to come first */
  diary: Pick<Screening, 'theaterId'>[]
  /** the one chosen now */
  value?: string
  /** a choice before the cinemas, such as "not placed yet" (its id is '') */
  none?: string
  /** festivals, where a film can also be placed */
  festivals?: { id: string; name: string }[]
  onPick: (id: string) => void
}

/** Choosing a cinema: a list with a search on top, by name or town. */
export function CinemaSheet({ ref, title, theaters, diary, value, none, festivals = [], onPick }: Props) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const q = query.trim()
  const { from } = usePosition()
  const groups = cinemaGroups(theaters, diary, query, from)
  const fests = q ? festivals.filter((f) => matches(q, f.name)) : festivals
  const first = groups[0]?.cinemas[0]?.id ?? fests[0]?.id
  const pick = (id: string) => { ref.current?.close(); onPick(id) }
  const row = (id: string, name: string, city?: string) => (
    <button type="button" key={id} className="cinema-pick" aria-pressed={value === id} onClick={() => pick(id)}>
      <span>{name}{city && <small>{city}</small>}</span>
      {value === id && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
    </button>
  )
  return (
    <Sheet
      ref={ref}
      title={title}
      done={t.log.close}
      className="cinema-sheet"
      onClose={() => setQuery('')}
      top={(
        <input
          className="fld"
          type="search"
          value={query}
          placeholder={t.log.searchCinema}
          aria-label={t.home.searchAria}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => { setQuery(e.target.value); if (ref.current) ref.current.scrollTop = 0 }}
          // Enter takes the first one found
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (q && first !== undefined) pick(first) } }}
        />
      )}
    >
      <div className="cinema-list">
        {!q && none && row('', none)}
        {groups.map((g) => (
          <section key={g.city ?? ''}>
            {!q && <h3>{g.city ?? t.log.yourCinemas}</h3>}
            {g.cinemas.map((x) => row(x.id, x.name, g.city === null && !x.custom ? x.city : undefined))}
          </section>
        ))}
        {fests.length > 0 && (
          <section>
            <h3>{t.festival.label}</h3>
            {fests.map((f) => row(f.id, f.name))}
          </section>
        )}
        {first === undefined && <p className="sub" role="status">{t.log.noCinema}</p>}
      </div>
    </Sheet>
  )
}
