import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { usePosition } from '../lib/position'
import { areaOf, isAbroad } from '../lib/abroad'
import { cinemaGroups, matches } from '../lib/cinemaSearch'
import { FESTIVALS, festivalById, festivalFullName, festivalKey, searchFestivals } from '../lib/festivals'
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
  /** the festivals in the diary, when a film can also be placed at one: the others follow them */
  festivals?: string[]
  onPick: (id: string) => void
}

/** Choosing a cinema: a list with a search on top, by name or town. */
export function CinemaSheet({ ref, title, theaters, diary, value, none, festivals, onPick }: Props) {
  const { t, lang } = useI18n()
  const [query, setQuery] = useState('')
  const q = query.trim()
  const { from } = usePosition()
  const groups = cinemaGroups(theaters, diary, query, from)
  const elsewhere = q ? 0 : theaters.length - groups.reduce((sum, g) => sum + g.cinemas.length, 0)
  const fests = !festivals ? [] : [...new Set(q
    ? [...festivals.filter((id) => matches(q, festivalFullName(id))), ...searchFestivals(q).map((f) => f.id).slice(0, 40)]
    : [...festivals, ...FESTIVALS.map((f) => f.id)])]
  const first = groups[0]?.cinemas[0]?.id ?? (fests.length ? festivalKey(fests[0]) : undefined)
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
            {!q && <h3>{g.city === null ? t.log.yourCinemas : isAbroad(g.cinemas[0]) ? areaOf(g.cinemas[0], lang) : g.city}</h3>}
            {g.cinemas.map((x) => row(x.id, x.name, g.city === null && !x.custom ? (isAbroad(x) ? areaOf(x, lang) : x.city) : undefined))}
          </section>
        ))}
        {elsewhere > 0 && <p className="sub">{t.home.elsewhere(elsewhere)}</p>}
        {fests.length > 0 && (
          <section>
            <h3>{t.festival.label}</h3>
            {fests.map((id) => row(festivalKey(id), festivalFullName(id), festivalById(id)?.city))}
          </section>
        )}
        {first === undefined && <p className="sub" role="status">{t.log.noCinema}</p>}
      </div>
    </Sheet>
  )
}
