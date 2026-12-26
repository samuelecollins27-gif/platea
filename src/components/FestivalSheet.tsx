import { useState } from 'react'
import { useI18n } from '../i18n'
import { FESTIVALS, festivalById, festivalFullName, HOW_MANY_MORE, resolveFestival, searchFestivals } from '../lib/festivals'
import { matches } from '../lib/cinemaSearch'
import { Sheet, type SheetRef } from './Sheet'

interface Props {
  ref: SheetRef
  /** the one chosen now */
  value: string
  /** the festivals already in the diary come first */
  used: string[]
  onPick: (id: string) => void
}

/** a search for "film festival" finds them all: more than this can't be read anyway */
const MOST = 60

/** Choosing a festival: yours and the main ones, all the others by name or town, or one written by hand. */
export function FestivalSheet({ ref, value, used, onPick }: Props) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const q = query.trim()
  const mine = [...new Set(value ? [value, ...used] : used)]
  const found = q ? [...new Set([...mine.filter((id) => !festivalById(id) && matches(q, id)), ...searchFestivals(q).map((f) => f.id)])] : []
  // what was typed, unless it is the name of one we know
  const own = q && resolveFestival(q, mine) === q && !found.includes(q) ? q : null
  const pick = (id: string) => { ref.current?.close(); onPick(id) }
  const row = (id: string, name = festivalFullName(id), city = festivalById(id)?.city) => (
    <button type="button" key={id} className="cinema-pick" aria-pressed={value === id} onClick={() => pick(id)}>
      <span>{name}{city && <small>{city}</small>}</span>
      {value === id && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
    </button>
  )
  return (
    <Sheet
      ref={ref}
      title={t.festival.label}
      done={t.log.close}
      className="cinema-sheet"
      onClose={() => setQuery('')}
      top={(
        <input
          className="fld"
          type="search"
          value={query}
          placeholder={t.log.searchCinema}
          aria-label={t.festival.searchAria}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => { setQuery(e.target.value); if (ref.current) ref.current.scrollTop = 0 }}
          // Enter takes the first one found
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (q) pick(found[0] ?? q) } }}
        />
      )}
    >
      <div className="cinema-list">
        {q ? (
          <section>
            {found.slice(0, MOST).map((id) => row(id))}
            {own && row(own, t.festival.write(own))}
          </section>
        ) : (
          <>
            {row('', t.festival.none)}
            {mine.length > 0 && <section><h3>{t.festival.yours}</h3>{mine.map((id) => row(id))}</section>}
            <section>
              <h3>{t.festival.notYet}</h3>
              {FESTIVALS.filter((f) => !mine.includes(f.id)).map((f) => row(f.id))}
            </section>
            <p className="sub">{t.festival.more(HOW_MANY_MORE)}</p>
          </>
        )}
      </div>
    </Sheet>
  )
}
