import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { searchFilms, tmdbEnabled, type FilmHit } from '../lib/tmdb'

interface Props {
  value: string
  placeholder?: string
  /** its name for screen readers, where no visible label says it */
  label?: string
  autoFocus?: boolean
  onChange: (title: string) => void
  onPick: (film: FilmHit) => void
}

/** The «Film» field: free text, with TMDb suggestions (poster, title, year) when configured. */
export function FilmSearch({ value, placeholder, label, autoFocus, onChange, onPick }: Props) {
  const { t, lang } = useI18n()
  const [hits, setHits] = useState<FilmHit[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [query, setQuery] = useState('')
  const box = useRef<HTMLDivElement>(null)

  // search 280 ms after the last keystroke, from 2 characters
  useEffect(() => {
    const q = query.trim()
    if (!tmdbEnabled() || q.length < 2) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      searchFilms(q, lang, ctrl.signal)
        .then((r) => { setHits(r); setActive(-1); setOpen(r.length > 0) })
        .catch(() => { /* offline or not found: the field stays plain text */ })
    }, 280)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [query, lang])

  // close on a tap outside
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setQuery('') } }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  function pick(f: FilmHit) {
    onPick(f)
    setOpen(false)
    setHits([])
    // drops a search still on its way, which would open the list again
    setQuery('')
  }

  function key(e: React.KeyboardEvent) {
    if (!open || !hits.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % hits.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? hits.length - 1 : a - 1)) }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(hits[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
  }

  return (
    <div className="film-search" ref={box}>
      <input
        className="fld"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        autoFocus={autoFocus}
        enterKeyHint="done"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls="film-hits"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `film-hit-${active}` : undefined}
        onChange={(e) => {
          onChange(e.target.value)
          setQuery(e.target.value)
          if (e.target.value.trim().length < 2) { setOpen(false); setHits([]) }
        }}
        onFocus={() => hits.length > 0 && setOpen(true)}
        onKeyDown={key}
      />
      {open && (
        <ul className="film-hits" id="film-hits" role="listbox">
          {hits.map((f, i) => (
            <li
              key={f.id}
              id={`film-hit-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'on' : undefined}
              // on click, not on touch: a finger that scrolls the list must not choose a film
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => { e.preventDefault(); pick(f) }}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActive(i) }}
            >
              {f.small ? <img src={f.small} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden" }} /> : <span className="film-hit-noposter" />}
              <span className="film-hit-title">{f.title}</span>
              {f.year && <span className="film-hit-year">{f.year}</span>}
            </li>
          ))}
          <li className="film-hits-credit" aria-hidden="true">{t.prog.credit}</li>
        </ul>
      )}
    </div>
  )
}
