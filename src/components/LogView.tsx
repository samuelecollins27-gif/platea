import { taggable, toggleCompanion } from '../lib/together'
import type { Friend } from '../lib/friends'
import { nextRating } from '../lib/rating'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { CinemaOptions } from './CinemaOptions'
import { PROJECTIONS, type Format, type Screening, type Theater } from '../types'
import { PROJECTION_ORDER, formatParts, isPremiere, isReRelease, isYearOnly, looksReRelease, returnLabel, seenBefore, todayISO } from '../lib/format'
import { fmtDate, useI18n } from '../i18n'
import { FestivalOptions } from './FestivalOptions'
import { festivalById, festivalLabel, resolveFestival } from '../lib/festivals'
import { Poster } from './Poster'
import { usePoster } from '../lib/posters'
import { SCREEN_PHOTO } from '../lib/backdrops'
import { SeatMap } from './SeatMap'
import { Fold } from './Fold'
import { FilmSearch } from './FilmSearch'
import { clearDraft, readDraft, saveDraft } from '../lib/draft'
import { layoutFor, layoutKey, planFor, planScreens, type Layout } from '../lib/seats'

interface Props {
  theaters: Theater[]
  /** screens already used at each cinema, offered as quick picks */
  usedScreens: Map<string, string[]>
  existing?: Screening
  /** the whole diary, to notice a film already seen */
  diary: Screening[]
  /** your friends, to tag who you saw it with */
  friends: Friend[]
  defaultTheaterId?: string
  /** the festival this form was opened from */
  openedFestival?: string
  /** festivals written by hand before, offered again */
  customFestivals: string[]
  /** the cinema this form was opened from: it wins over the one in an unfinished log */
  openedAt?: string
  /** fields filled in advance, e.g. from the cinema's programme */
  prefill?: Partial<Pick<Screening, 'title' | 'date' | 'format' | 'vo' | 'poster'>>
  onSave: (s: Omit<Screening, 'id' | 'source'>) => void
  onDelete?: () => void
  onCancel?: () => void
  /** save a screen's seat layout on its cinema */
  onLayout: (theaterId: string, screen: string, l: Layout) => void
}

type SheetRef = RefObject<HTMLDialogElement | null>
/** The heading takes the focus, so no field opens the keyboard by itself. */
const openSheet = (ref: SheetRef) => { ref.current?.showModal(); ref.current?.querySelector('h2')?.focus() }

/** Choices that open over the form, so the form itself always fits the screen. */
function Sheet({ ref, title, done, children }: { ref: SheetRef; title: string; done: string; children: ReactNode }) {
  const close = () => ref.current?.close()
  return (
    <dialog
      ref={ref}
      className="log-sheet"
      aria-label={title}
      // a tap on the dark around it closes it
      onClick={(e) => { if (e.target === e.currentTarget) close() }}
      // Enter in a field here closes the sheet, it must not save the film
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); close() } }}
    >
      <div className="stack">
        <div className="log-sheet-head">
          <h2 tabIndex={-1}>{title}</h2>
          <button type="button" className="btn" onClick={close}>{done}</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function LogView({ theaters, usedScreens, existing, diary, friends, defaultTheaterId, openedFestival, customFestivals, openedAt, prefill, onSave, onLayout, onDelete, onCancel }: Props) {
  const { t } = useI18n()
  const sorted = [...theaters].sort((a, b) => a.name.localeCompare(b.name))
  const fp = formatParts(existing ?? { format: prefill?.format ?? 'Digital', vo: prefill?.vo })
  const firstTheater = defaultTheaterId ?? (sorted.find((x) => x.city === 'Brescia') ?? sorted[0])?.id ?? ''
  const [blank, setBlank] = useState(() => ({
    title: existing?.title ?? prefill?.title ?? '',
    year: existing?.year ? String(existing.year) : '',
    date: existing?.date ?? prefill?.date ?? todayISO(),
    theaterId: existing ? existing.theaterId ?? '' : openedFestival ? '' : firstTheater,
    festival: existing?.festival || openedFestival || '',
    projections: fp.projections,
    vo: fp.vo,
    openAir: fp.openAir,
    // null on a new film: worked out from the dates until it is set by hand
    reRelease: existing ? isReRelease(existing) : null as boolean | null,
    premiere: existing ? isPremiere(existing) : false,
    // null on a new film: on when the diary already has it, until it is set by hand
    rewatch: existing ? !!existing.rewatch : null as boolean | null,
    seat: existing?.seat ?? '',
    screen: existing?.screen ?? '',
    rating: existing?.rating ?? 0,
    with: existing?.with ?? [],
  }))
  // a new log left halfway (another tab, the back button, a reload) comes back as it was
  const from = prefill ? `${prefill.title}|${prefill.date}` : ''
  type Draft = { d: typeof blank; picked: { title: string; poster?: string; year?: string; released?: string } | null }
  const [draft] = useState(() => (existing ? null : readDraft<Draft>(from)))
  const [d, setD] = useState({ ...blank, ...draft?.d, ...(draft && openedAt && openedAt !== draft.d.theaterId ? { theaterId: openedAt, festival: '', screen: '', seat: '' } : {}), ...(draft && openedFestival && openedFestival !== draft.d.festival ? { festival: openedFestival, theaterId: '', screen: '', seat: '' } : {}) })
  const [typing, setTyping] = useState(false)
  const poster = existing?.poster ?? prefill?.poster
  // film chosen from the search: its poster is kept while the title stays the same
  const [picked, setPicked] = useState<{ title: string; poster?: string; year?: string; released?: string } | null>(draft?.picked ?? null)
  const started = !existing && JSON.stringify({ ...d, theaterId: '' }) !== JSON.stringify({ ...blank, theaterId: '' })
  const saved = useRef(false)
  // left open and empty since yesterday: "today" moves on with the calendar
  useEffect(() => {
    if (existing || prefill?.date || started) return
    const onFront = () => {
      const now = todayISO()
      if (document.visibilityState !== 'visible' || blank.date === now) return
      setBlank((b) => ({ ...b, date: now }))
      setD((x) => ({ ...x, date: now }))
      setLastDay(now)
    }
    document.addEventListener('visibilitychange', onFront)
    return () => document.removeEventListener('visibilitychange', onFront)
  }, [existing, prefill?.date, started, blank.date])
  useEffect(() => {
    if (existing || saved.current) return
    if (started) saveDraft(from, { d, picked: picked ?? (prefill?.poster ? { title: prefill.title ?? '', poster: prefill.poster } : null) })
    else if (from === '') clearDraft()
  }, [d, picked]) // eslint-disable-line react-hooks/exhaustive-deps
  const [error, setError] = useState<{ at: 'film' | 'date'; text: string } | null>(null)
  const whenSheet = useRef<HTMLDialogElement>(null)
  const withSheet = useRef<HTMLDialogElement>(null)
  const moreSheet = useRef<HTMLDialogElement>(null)
  /** the title is being written: the poster gives way to the search field */
  const [searching, setSearching] = useState(false)
  // "Ricordo solo l'anno": the date is then just "2009", or '' until a year is chosen
  const [yearOnly, setYearOnly] = useState(d.date === '' || isYearOnly(d.date))
  const [lastDay, setLastDay] = useState(yearOnly ? (existing ? '' : todayISO()) : d.date)
  /** the seat map left open, as a mapKey: choosing another hall or cinema closes it by itself */
  const [openMap, setOpenMap] = useState('')
  const [editing, setEditing] = useState(false)
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD({ ...d, [k]: v })
  const reRelease = d.reRelease ?? (!d.premiere && looksReRelease(d.date, Number(d.year) || undefined, picked?.title === d.title.trim() ? picked.released : undefined))
  const rewatch = d.rewatch ?? seenBefore({ title: d.title, year: Number(d.year) || undefined, date: d.date }, diary)
  const again = returnLabel({ reRelease, rewatch })
  const theater = theaters.find((x) => x.id === d.theaterId)
  const realScreens = planScreens(theater?.id)
  const plan = theater ? planFor(theater.id, d.screen) : null
  const mapKey = (screen: string) => `${d.theaterId}|${planFor(d.theaterId, screen)?.name ?? 'grid'}`
  const mapOpen = openMap === mapKey(d.screen)
  const screenOptions = [...new Set([
    ...realScreens,
    ...(theater?.halls?.map((h) => h.name) ?? []),
    ...(realScreens.length || theater?.halls ? [] : Array.from({ length: theater?.screens && theater.screens > 1 ? theater.screens : 0 }, (_, i) => t.log.screenName(i + 1))),
    ...(usedScreens.get(d.theaterId) ?? []),
    ...(d.festival && !d.theaterId ? Object.values(festivalById(d.festival)?.halls ?? {}) : []),
  ])]

  /** Switches between the exact day and just the year; the day comes back if it was there. */
  function toggleYearOnly() {
    setError(null)
    if (!yearOnly) setLastDay(d.date)
    // the year of a day already saved is kept; on a new film today's year would only be a guess
    set('date', yearOnly ? lastDay : existing ? d.date.slice(0, 4) : '')
    setYearOnly(!yearOnly)
  }

  /** Tap a hall to choose it, again to clear it. Its real plan opens with it; the made-up grid doesn't. */
  function pickScreen(name: string) {
    const screen = d.screen === name ? '' : name
    set('screen', screen)
    if (screen && planFor(d.theaterId, screen)) setOpenMap(mapKey(screen))
  }

  function rate(n: number) {
    set('rating', nextRating(d.rating, n))
  }

  /** At a festival the film leaves the preselected cinema, unless that is in the festival's town. */
  function pickFestival(id: string) {
    const city = festivalById(id)?.city
    const stays = !!theater && (!!existing || (!!city && theater.city === city))
    const theaterId = id ? (stays ? d.theaterId : '') : d.theaterId || (existing ? '' : firstTheater)
    setD({ ...d, festival: id, theaterId, ...(theaterId === d.theaterId && id ? {} : { screen: '', seat: '' }) })
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!d.title.trim()) {
      setError({ at: 'film', text: t.log.needTitle })
      ;(e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('.film-search input')?.focus()
      return
    }
    if (!d.date) {
      setError({ at: 'date', text: yearOnly ? t.log.needYear : t.log.needDate })
      openSheet(whenSheet)
      return
    }
    const year = Number(d.year)
    if (!existing) { saved.current = true; clearDraft() }
    onSave({
      title: d.title.trim(),
      year: Number.isFinite(year) && year > 1800 ? year : undefined,
      date: d.date,
      // '' remembers that the cinema was taken off by hand, so the saved tags don't put it back
      theaterId: d.theaterId || (existing && existing.theaterId !== null ? '' : null),
      // '' remembers that it was taken off by hand, so the saved tags don't put it back
      festival: resolveFestival(d.festival, customFestivals) || (existing?.festival !== undefined ? '' : undefined),
      format: d.projections[0] ?? 'Digital',
      projections: d.projections,
      vo: d.vo,
      openAir: d.openAir,
      reRelease,
      premiere: d.premiere,
      seat: d.seat.trim() || undefined,
      screen: d.screen.trim() || undefined,
      rating: d.rating || undefined,
      with: d.with.length ? d.with : undefined,
      // left out unless on or switched off by hand, so an unasked "no" never overrides Letterboxd's "yes"
      rewatch: rewatch || (existing ? existing.rewatch !== undefined : d.rewatch !== null) ? rewatch : undefined,
      letterboxdUri: existing?.letterboxdUri,
      poster: picked?.poster && d.title.trim() === picked.title ? picked.poster : d.title.trim() === (existing?.title ?? prefill?.title) ? poster : undefined,
    })
  }

  const stubPoster = picked?.poster && d.title.trim() === picked.title ? picked.poster : d.title.trim() === (existing?.title ?? prefill?.title) ? poster : undefined
  const today = todayISO()
  const yesterday = todayISO(1)
  const otherDay = d.date !== '' && d.date !== today && d.date !== yesterday
  const thisYear = Number(today.slice(0, 4))
  // what the details hold, summed up on their tile
  const extras = [d.screen, d.seat, d.festival ? festivalLabel(d) : '', ...d.projections.map((f) => t.formats[f]), d.vo ? 'VO' : '', d.openAir ? t.formats['Open air'] : '', d.premiere ? t.log.premiere : '', again ? t.log[again] : ''].filter(Boolean)
  const company = taggable([...(existing?.with ?? []), ...d.with.filter((c) => !existing?.with?.some((x) => x.id === c.id))], friends)
  // projections combine (IMAX + 3D); Digitale means none of them
  const on = (f: Format) => (f === 'Digital' ? d.projections.length === 0 : d.projections.includes(f))
  const toggleProjection = (f: Format) => set('projections', f === 'Digital' ? [] : on(f) ? d.projections.filter((x) => x !== f) : PROJECTION_ORDER.filter((x) => x === f || d.projections.includes(x)))

  const asking = searching || !d.title.trim()
  // looked up only once the title is settled, not at every letter
  const cover = usePoster(d.title.trim(), Number(d.year) || undefined, stubPoster, !asking)
  const when = d.date === today ? t.log.today : d.date === yesterday ? t.log.yesterday : d.date ? fmtDate(d.date, t) : t.log.pickYearShort

  return (
    <form className={`log-form${existing ? ' editing' : ''}`} aria-label={existing ? t.log.titleEdit : t.tabs.log} onSubmit={submit}>
      {/* an empty cinema until the film is chosen, then the poster's own colours */}
      <div className="log-bg" aria-hidden="true">
        {asking || !cover ? <div className="log-room" style={{ backgroundImage: `url(${SCREEN_PHOTO.src})` }} /> : <img key={cover} src={cover} alt="" referrerPolicy="no-referrer" />}
      </div>

      {existing && (
        <div className="log-head">
          {onCancel && <button type="button" className="back" onClick={onCancel}>{t.log.back}</button>}
          {onDelete && <button type="button" className="link danger" onClick={onDelete}>{t.log.delete}</button>}
        </div>
      )}

      {asking ? (
        <div className="log-stage asking">
          <h1>{error?.at === 'film' ? <span role="alert">{error.text}</span> : t.log.titleNew}</h1>
          <div
            className="log-search"
            onFocus={() => setSearching(true)}
            // leaving the field, or Enter, settles the title as written
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSearching(false) }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.defaultPrevented) { e.preventDefault(); if (d.title.trim()) setSearching(false) } }}
          >
            <FilmSearch
              value={d.title}
              label={t.log.film}
              autoFocus={searching}
              placeholder={t.log.filmPlaceholder}
              // another title: the year that came with the chosen film goes too; none at all, and the stars go
              onChange={(v) => { setError(null); setD({ ...d, title: v, ...(!existing && !v.trim() ? { rating: 0 } : {}), year: picked?.year && picked.year === d.year && v.trim() !== picked.title ? '' : d.year }) }}
              onPick={(f) => { setSearching(false); setError(null); setD({ ...d, title: f.title, year: f.year ? String(f.year) : d.year, ...(!existing && picked && picked.title !== f.title ? { reRelease: null, rewatch: null, rating: 0 } : {}) }); setPicked({ title: f.title, poster: f.poster, year: f.year ? String(f.year) : undefined, released: f.released }) }}
            />
          </div>
        </div>
      ) : (
        <div className="log-stage">
          <button type="button" className="log-film" aria-label={t.log.changeFilm(d.title.trim())} onClick={() => setSearching(true)}>
            <Poster title={d.title.trim()} year={Number(d.year) || undefined} src={cover || undefined} className="log-poster" lookup={false} eager />
            <span className="log-title">{d.title.trim()}</span>
            {d.year && <span className="log-year">{d.year}</span>}
          </button>
        </div>
      )}

      {/* only once there is a film to rate */}
      {!asking && (
        <div className="log-rate" role="group" aria-label={t.log.rating}>
          <div className="stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} aria-label={t.log.starAria(n)} className={d.rating >= n ? 'on' : d.rating === n - 0.5 ? 'half' : ''} onClick={() => rate(n)}>★</button>
            ))}
          </div>
          {/* its line is always there, so nothing moves when it appears */}
          <p className={d.rating && Number.isInteger(d.rating) ? 'on' : undefined}>{t.log.ratingHint}</p>
        </div>
      )}

      <div className="log-tiles">
        <label className="log-tile pick">
          <small>{t.log.cinema}</small>
          <b>{theater?.name ?? (d.festival ? t.festival.noCinema : t.log.notPlaced)}</b>
          <select aria-label={t.log.cinema} value={d.theaterId} onChange={(e) => setD({ ...d, theaterId: e.target.value, screen: '', seat: '' })}>
            {(existing || d.festival) && <option value="">{d.festival ? t.festival.noCinema : t.log.notPlaced}</option>}
            <CinemaOptions theaters={sorted} />
          </select>
        </label>
        <button type="button" className="log-tile" aria-haspopup="dialog" onClick={() => openSheet(whenSheet)}>
          <small>{t.log.when}</small>
          <b className={d.date ? undefined : 'todo'}>{when}</b>
        </button>
        {company.length > 0 && (
          <button type="button" className="log-tile" aria-haspopup="dialog" onClick={() => openSheet(withSheet)}>
            <small>{t.log.withShort}</small>
            <b className={d.with.length ? undefined : 'hint'}>{d.with.map((c) => `@${c.name}`).join(', ') || t.log.add}</b>
          </button>
        )}
        <button type="button" className={`log-tile${company.length ? '' : ' wide'}`} aria-haspopup="dialog" onClick={() => openSheet(moreSheet)}>
          <small>{t.log.more}</small>
          <b className={extras.length ? undefined : 'hint'}>{extras.join(', ') || t.log.moreHint}</b>
        </button>
      </div>

      <button type="submit" className={`btn big save-bar${d.title.trim() ? '' : ' wait'}`}>{existing ? t.log.saveEdit : t.log.save}</button>

      <Sheet ref={whenSheet} title={t.log.whenSeen} done={t.log.done}>
          {error?.at === 'date' && <p className="log-error" role="alert">{error.text}</p>}
          {yearOnly ? (
            <select className="fld when-fld" aria-label={t.log.yearSeen} value={d.date} onChange={(e) => { setError(null); set('date', e.target.value) }}>
              <option value="" disabled>{t.log.pickYear}</option>
              {Array.from({ length: thisYear - 1929 }, (_, i) => String(thisYear - i)).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          ) : <div className="pills tight date-row">
            <button type="button" className={`pill${d.date === today ? ' on' : ''}`} aria-pressed={d.date === today} onClick={() => { set('date', today); whenSheet.current?.close() }}>{t.log.today}</button>
            <button type="button" className={`pill${d.date === yesterday ? ' on' : ''}`} aria-pressed={d.date === yesterday} onClick={() => { set('date', yesterday); whenSheet.current?.close() }}>{t.log.yesterday}</button>
            <span className={`date-fld pill-date${otherDay ? ' on' : ''}`}>
              <span className="fld date-show" aria-hidden="true">{otherDay ? fmtDate(d.date, t) : t.log.otherDay}</span>
              <input className="fld when-fld" type="date" aria-label={t.log.date} value={d.date} onChange={(e) => e.target.value && set('date', e.target.value)} onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* not supported */ } }} />
            </span>
          </div>}
          <button type="button" className="link" onClick={toggleYearOnly}>{yearOnly ? t.log.knowDay : t.log.onlyYear}</button>
      </Sheet>

      <Sheet ref={withSheet} title={t.log.with} done={t.log.done}>
          <div className="pills">
            {company.map((c) => {
              const on = d.with.some((x) => x.id === c.id)
              return <button type="button" key={c.id} className={`pill${on ? ' on' : ''}`} aria-pressed={on} onClick={() => set('with', toggleCompanion(d.with, c))}>@{c.name}</button>
            })}
          </div>
      </Sheet>

      <Sheet ref={moreSheet} title={t.log.more} done={t.log.done}>
          <label className="field">{t.festival.label}
            <select className="fld" value={typing ? '+' : d.festival} onChange={(e) => { setTyping(e.target.value === '+'); pickFestival(e.target.value === '+' ? '' : e.target.value) }}>
              <option value="">{t.festival.none}</option>
              <FestivalOptions custom={[...new Set([...customFestivals, ...(d.festival && !typing && !festivalById(d.festival) ? [d.festival] : [])])]} />
              <option value="+">{t.festival.other}</option>
            </select>
          </label>
          {typing && <input className="fld" autoFocus value={d.festival} placeholder={t.festival.otherName} aria-label={t.festival.otherName} onChange={(e) => { if (!d.festival && e.target.value) setD({ ...d, festival: e.target.value, theaterId: existing ? d.theaterId : '', ...(existing ? {} : { screen: '', seat: '' }) }); else set('festival', e.target.value) }} />}
          {(screenOptions.length > 0 || theater?.screens !== 1) && (
            <fieldset className="field">
              <legend>{t.log.screen}</legend>
              <div className="pills tight scroll">
                {screenOptions.map((name) => (
                  <button type="button" key={name} className={`pill${d.screen === name ? ' on' : ''}`} aria-pressed={d.screen === name} onClick={() => pickScreen(name)}>{name}</button>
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
              <button type="button" className="chip-btn" aria-expanded={mapOpen} onClick={() => setOpenMap(mapOpen ? '' : mapKey(d.screen))}>{mapOpen ? t.seats.hide : t.seats.pick}</button>
              <Fold open={mapOpen}>{() => (
                <div className="seat-block">
                  <SeatMap
                    layout={layoutFor(theater, d.screen)}
                    plan={plan}
                    seat={d.seat}
                    onPick={editing && !plan ? undefined : (s) => set('seat', s)}
                    onLayout={editing && !plan ? (l) => onLayout(theater.id, theater.screens === 1 ? '' : layoutKey(d.screen), l) : undefined}
                  />
                  {!plan && editing && <p className="sub small">{t.seats.layoutHint}</p>}
                  {!plan && <button type="button" className="link" onClick={() => setEditing(!editing)}>{editing ? t.seats.doneLayout : t.seats.editLayout}</button>}
                </div>
              )}</Fold>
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
              <button type="button" className={`pill${d.premiere ? ' on' : ''}`} aria-pressed={d.premiere} onClick={() => set('premiere', !d.premiere)}>{t.log.premiere}</button>
              <button type="button" className={`pill${reRelease ? ' on' : ''}`} aria-pressed={reRelease} onClick={() => set('reRelease', !reRelease)}>{t.log.reRelease}</button>
              <button type="button" className={`pill${rewatch ? ' on' : ''}`} aria-pressed={rewatch} onClick={() => set('rewatch', !rewatch)}>{t.log.rewatch}</button>
            </div>
          </fieldset>
      </Sheet>
    </form>
  )
}
