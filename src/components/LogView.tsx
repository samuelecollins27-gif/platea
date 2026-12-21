import { useState } from 'react'
import { CinemaOptions } from './CinemaOptions'
import { PROJECTIONS, type Format, type Screening, type Theater } from '../types'
import { PROJECTION_ORDER, formatParts, isReRelease, todayISO } from '../lib/format'
import { fmtDate, useI18n } from '../i18n'
import { Stub } from './Stub'
import { SeatMap } from './SeatMap'
import { FilmSearch } from './FilmSearch'
import { layoutFor, layoutKey, planFor, planScreens, type Layout } from '../lib/seats'

interface Props {
  theaters: Theater[]
  /** screens already used at each cinema, offered as quick picks */
  usedScreens: Map<string, string[]>
  existing?: Screening
  defaultTheaterId?: string
  /** fields filled in advance, e.g. from the cinema's programme */
  prefill?: Partial<Pick<Screening, 'title' | 'date' | 'format' | 'poster'>>
  onSave: (s: Omit<Screening, 'id' | 'source'>) => void
  onDelete?: () => void
  onCancel?: () => void
  /** save a screen's seat layout on its cinema */
  onLayout: (theaterId: string, screen: string, l: Layout) => void
}

export function LogView({ theaters, usedScreens, existing, defaultTheaterId, prefill, onSave, onLayout, onDelete, onCancel }: Props) {
  const { t } = useI18n()
  const sorted = [...theaters].sort((a, b) => a.name.localeCompare(b.name))
  const fp = formatParts(existing ?? { format: prefill?.format ?? 'Digital' })
  const [d, setD] = useState({
    title: existing?.title ?? prefill?.title ?? '',
    year: existing?.year ? String(existing.year) : '',
    date: existing?.date ?? prefill?.date ?? todayISO(),
    theaterId: existing?.theaterId ?? defaultTheaterId ?? (sorted.find((x) => x.city === 'Brescia') ?? sorted[0])?.id ?? '',
    projections: fp.projections,
    vo: fp.vo,
    openAir: fp.openAir,
    reRelease: isReRelease(existing ?? {}),
    seat: existing?.seat ?? '',
    screen: existing?.screen ?? '',
    rating: existing?.rating ?? 0,
    note: existing?.note ?? '',
  })
  const poster = existing?.poster ?? prefill?.poster
  // film chosen from the search: its poster is kept while the title stays the same
  const [picked, setPicked] = useState<{ title: string; poster?: string } | null>(null)
  const [error, setError] = useState('')
  const [mapOpen, setMapOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD({ ...d, [k]: v })
  const theater = theaters.find((x) => x.id === d.theaterId)
  const realScreens = planScreens(theater?.id)
  const plan = theater ? planFor(theater.id, d.screen) : null
  const screenOptions = [...new Set([
    ...realScreens,
    ...(theater?.halls?.map((h) => h.name) ?? []),
    ...(realScreens.length || theater?.halls ? [] : Array.from({ length: theater?.screens && theater.screens > 1 ? theater.screens : 0 }, (_, i) => t.log.screenName(i + 1))),
    ...(usedScreens.get(d.theaterId) ?? []),
  ])]

  function rate(n: number) {
    // tap a star to set it; tap the same star again for a half star; again to clear
    set('rating', d.rating === n ? n - 0.5 : d.rating === n - 0.5 ? 0 : n)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!d.title.trim()) {
      setError(t.log.needTitle)
      ;(e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('.film-search input')?.focus()
      return
    }
    const year = Number(d.year)
    onSave({
      title: d.title.trim(),
      year: Number.isFinite(year) && year > 1800 ? year : undefined,
      date: d.date,
      theaterId: d.theaterId || null,
      format: d.projections[0] ?? 'Digital',
      projections: d.projections,
      vo: d.vo,
      openAir: d.openAir || undefined,
      reRelease: d.reRelease || undefined,
      seat: d.seat.trim() || undefined,
      screen: d.screen.trim() || undefined,
      rating: d.rating || undefined,
      note: d.note.trim() || undefined,
      rewatch: existing?.rewatch,
      letterboxdUri: existing?.letterboxdUri,
      poster: picked?.poster && d.title.trim() === picked.title ? picked.poster : d.title.trim() === (existing?.title ?? prefill?.title) ? poster : undefined,
    })
  }

  const stubPoster = picked?.poster && d.title.trim() === picked.title ? picked.poster : d.title.trim() === (existing?.title ?? prefill?.title) ? poster : undefined
  const today = todayISO()
  const yesterday = todayISO(1)
  // what the extra details hold, shown on the closed "Altri dettagli" button
  const extras = [d.screen, d.seat, ...d.projections.map((f) => t.formats[f]), d.vo ? 'VO' : '', d.openAir ? t.formats['Open air'] : '', d.reRelease ? t.log.reRelease : '', d.note ? t.log.note : ''].filter(Boolean)
  const [more, setMore] = useState(extras.length > 0)
  // projections combine (IMAX + 3D); Digitale means none of them
  const on = (f: Format) => (f === 'Digital' ? d.projections.length === 0 : d.projections.includes(f))
  const toggleProjection = (f: Format) => set('projections', f === 'Digital' ? [] : on(f) ? d.projections.filter((x) => x !== f) : PROJECTION_ORDER.filter((x) => x === f || d.projections.includes(x)))

  return (
    <form className="stack log-form" onSubmit={submit}>
      {onCancel && <button type="button" className="back" onClick={onCancel}>{t.log.back}</button>}
      <h1>{existing ? t.log.titleEdit : t.log.titleNew}</h1>
      <label className="field">{t.log.film}
        <FilmSearch
          value={d.title}
          placeholder={t.log.filmPlaceholder}
          onChange={(v) => set('title', v)}
          onPick={(f) => { setD({ ...d, title: f.title, year: f.year ? String(f.year) : d.year }); setPicked({ title: f.title, poster: f.poster }) }}
        />
      </label>
      <label className="field">{t.log.cinema}
        <select className="fld" value={d.theaterId} onChange={(e) => setD({ ...d, theaterId: e.target.value, screen: '' })}>
          {existing && <option value="">{t.log.notPlaced}</option>}
          <CinemaOptions theaters={sorted} />
        </select>
      </label>
      <fieldset className="field">
        <legend>{t.log.date}</legend>
        <div className="pills tight date-row">
          <button type="button" className={`pill${d.date === today ? ' on' : ''}`} aria-pressed={d.date === today} onClick={() => set('date', today)}>{t.log.today}</button>
          <button type="button" className={`pill${d.date === yesterday ? ' on' : ''}`} aria-pressed={d.date === yesterday} onClick={() => set('date', yesterday)}>{t.log.yesterday}</button>
          <span className={`date-fld pill-date${d.date !== today && d.date !== yesterday ? ' on' : ''}`}>
            <span className="fld date-show" aria-hidden="true">{d.date !== today && d.date !== yesterday ? fmtDate(d.date, t) : t.log.otherDay}</span>
            <input className="fld" type="date" aria-label={t.log.date} value={d.date} onChange={(e) => e.target.value && set('date', e.target.value)} onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* not supported */ } }} required />
          </span>
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>{t.log.rating} <span className="hint">{t.log.ratingHint}</span></legend>
        <div className="stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} aria-label={t.log.starAria(n)} className={d.rating >= n ? 'on' : d.rating === n - 0.5 ? 'half' : ''} onClick={() => rate(n)}>★</button>
          ))}
        </div>
      </fieldset>

      <button type="button" className="more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>
        <span>{t.log.more}</span>
        <span className="more-sum">{!more && extras.length ? extras.join(' · ') : !more ? t.log.moreHint : ''}</span>
        <span className="more-chev" aria-hidden="true">{more ? '−' : '+'}</span>
      </button>
      {more && (
        <div className="stack more-box">
          {(screenOptions.length > 0 || theater?.screens !== 1) && (
            <fieldset className="field">
              <legend>{t.log.screen}</legend>
              <div className="pills tight scroll">
                {screenOptions.map((name) => (
                  <button type="button" key={name} className={`pill${d.screen === name ? ' on' : ''}`} aria-pressed={d.screen === name} onClick={() => set('screen', d.screen === name ? '' : name)}>{name}</button>
                ))}
                <input className="fld pill-input" value={screenOptions.includes(d.screen) ? '' : d.screen} onChange={(e) => set('screen', e.target.value)} placeholder={t.log.otherScreen} aria-label={t.log.otherScreen} />
              </div>
            </fieldset>
          )}
          <div className="grid2">
            <label className="field">{t.log.seat}
              <input className="fld" value={d.seat} onChange={(e) => set('seat', e.target.value)} placeholder="F7" />
            </label>
            <label className="field">{t.log.year}
              <input className="fld" inputMode="numeric" value={d.year} onChange={(e) => set('year', e.target.value)} placeholder="2025" />
            </label>
          </div>
          {theater && (
            <div className="seat-block">
              <button type="button" className="chip-btn" onClick={() => setMapOpen(!mapOpen)}>{mapOpen ? t.seats.hide : t.seats.pick}</button>
              {mapOpen && (
                <>
                  <SeatMap
                    layout={layoutFor(theater, d.screen)}
                    plan={plan}
                    seat={d.seat}
                    onPick={editing && !plan ? undefined : (s) => set('seat', s)}
                    onLayout={editing && !plan ? (l) => onLayout(theater.id, theater.screens === 1 ? '' : layoutKey(d.screen), l) : undefined}
                  />
                  {!plan && editing && <p className="sub small">{t.seats.layoutHint}</p>}
                  {!plan && <button type="button" className="link" onClick={() => setEditing(!editing)}>{editing ? t.seats.doneLayout : t.seats.editLayout}</button>}
                </>
              )}
            </div>
          )}
          <fieldset className="field">
            <legend>{t.log.format}</legend>
            <div className="pills tight">
              {PROJECTIONS.map((f) => (
                <button type="button" key={f} className={`pill${on(f) ? ' on' : ''}`} aria-pressed={on(f)} onClick={() => toggleProjection(f)}>{t.formats[f]}</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="field">
            <legend>{t.log.where}</legend>
            <div className="pills tight">
              <button type="button" className={`pill${d.vo ? ' on' : ''}`} aria-pressed={d.vo} onClick={() => set('vo', !d.vo)}>{t.log.vo}</button>
              <button type="button" className={`pill${d.openAir ? ' on' : ''}`} aria-pressed={d.openAir} onClick={() => set('openAir', !d.openAir)}>{t.formats['Open air']}</button>
              <button type="button" className={`pill${d.reRelease ? ' on' : ''}`} aria-pressed={d.reRelease} onClick={() => set('reRelease', !d.reRelease)}>{t.log.reRelease}</button>
            </div>
          </fieldset>
          <label className="field">{t.log.note}
            <textarea className="fld" rows={2} value={d.note} onChange={(e) => set('note', e.target.value)} placeholder={t.log.notePlaceholder} />
          </label>
        </div>
      )}

      <Stub screening={{ ...d, format: d.projections[0] ?? 'Digital', screen: d.screen || undefined, year: Number(d.year) || undefined, poster: stubPoster }} theaterName={theater?.name.toUpperCase()} lookup={!!existing && d.title === existing.title} />
      {error && <div className="banner error">{error}</div>}
      <button type="submit" className="btn big save-bar">{existing ? t.log.saveEdit : t.log.save}</button>
      {onDelete && <button type="button" className="link danger" onClick={onDelete}>{t.log.delete}</button>}
    </form>
  )
}
