import { useRef, useState } from 'react'
import { useSlidingRows } from '../lib/motion'
import { useKept } from '../lib/kept'
import { FESTIVALS, customFestivals, festivalKey, isPlaced } from '../lib/festivals'
import { CinemaSheet } from './CinemaSheet'
import { openSheet } from './Sheet'
import type { Screening, Theater } from '../types'
import { ImportError, adoptTranslated, importDiary, readDiaryFile, tagsAreRead, type ImportReport } from '../lib/letterboxd'
import { sameOnTmdb } from '../lib/filmId'
import { fmtDate, stars, useI18n } from '../i18n'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'

interface ImportProps {
  /** signed in: the films imported also go to the account */
  synced: boolean
  /** every cinema, hidden ones included, so tags like "📽️ arcadia" still find theirs */
  allTheaters: Theater[]
  screenings: Screening[]
  /** films taken out by hand, which the file must not bring back */
  takenOut: Set<string>
  onImported: (s: Screening[]) => void
  onPatch: (id: string, patch: Partial<Screening>) => void
  onIgnore: (id: string) => void
}

/** Reading the Letterboxd export, and what came out of it. */
export function ImportView({ synced, allTheaters, screenings, takenOut, onImported, onPatch, onIgnore }: ImportProps) {
  const { t } = useI18n()
  const [report, setReport] = useState<(Omit<ImportReport, 'kept'> & { kept: number }) | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) await readFile(file)
  }

  async function readFile(file: File) {
    setBusy(true); setError('')
    try {
      const { csv, name, full } = await readDiaryFile(file)
      const r = await adoptTranslated(importDiary(csv, name, allTheaters, screenings, undefined, full, takenOut), screenings, sameOnTmdb)
      onImported(r.kept)
      for (const p of r.placements) onPatch(p.id, p.theaterId ? { theaterId: p.theaterId, tags: p.tags } : { tags: p.tags })
      for (const u of r.updates) onPatch(u.id, u.patch)
      for (const id of r.stale) onIgnore(id)
      if (full) tagsAreRead()
      setReport({ ...r, kept: r.kept.length })
    } catch (err) {
      setReport(null)
      setError(err instanceof ImportError ? t.import.errors[err.code] : t.import.errors.unreadable)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <p className="sub">{t.import.howTo}</p>
      <label
        className={`drop${dragging ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) readFile(f) }}
      >
        <span className="drop-title">{busy ? t.import.reading : dragging ? t.import.dropNow : t.import.choose}</span>
        <span className="sub">{synced ? t.import.localSynced : t.import.local}</span>
        <input className="vh" type="file" accept=".csv,.zip,text/csv,application/zip" onChange={onFile} />
      </label>
      {error && <div className="banner error">{error}</div>}
      {report && (
        <div className="card mono">
          <div className="hi">{report.fileName}</div>
          <div>{t.import.read(report.total)}</div>
          <div className="amber">{t.import.added(report.kept)}</div>
          <div>{t.import.auto(report.autoPlaced)}</div>
          {report.placements.some((p) => p.theaterId) && <div className="amber">{t.import.nowPlaced(report.placements.filter((p) => p.theaterId).length)}</div>}
          {report.changed > 0 && <div className="amber">{t.import.updated(report.changed)}</div>}
          {report.updates.some((u) => u.patch.theaterId) && <div className="amber">{t.import.moved(report.updates.filter((u) => u.patch.theaterId).length)}</div>}
          {report.stale.length > 0 && <div className="hi">{t.import.stale(report.stale.length)}</div>}
          {report.removed.length > 0 && <div>{t.import.takenOut(report.removed.length)} <button type="button" className="link inline" onClick={() => { onImported(report.removed); setReport({ ...report, removed: [], kept: report.kept + report.removed.length }) }}>{t.import.takeBack}</button></div>}
          {report.atFestival > 0 && <div className="amber">{t.import.atFestival(report.atFestival)}</div>}
          {report.offFestival > 0 && <div>{t.import.offFestival(report.offFestival)}</div>}
          {report.notLogged > 0 && <div>{t.import.notLogged(report.notLogged)}</div>}
          {report.unknownCinemas.length > 0 && <div className="hi">{t.import.unknownCinemas(report.unknownCinemas.join(', '))}</div>}
          <div>{t.import.skipped(report.notCinema, report.duplicates)}</div>
          {report.kept === 0 && report.duplicates === 0 && report.removed.length === 0 && report.topTags.length > 0 && (
            <div className="hi">{t.import.noTag(report.topTags.join(', '))}</div>
          )}
        </div>
      )}
    </>
  )
}

interface PileProps {
  theaters: Theater[]
  screenings: Screening[]
  onPlace: (id: string, theaterId: string) => void
  onPlaceMany: (ids: string[], theaterId: string) => void
  onIgnore: (id: string) => void
  onOpenFilm: (id: string) => void
}

/** The films still waiting for a cinema; nothing at all when there are none. */
export function PileView({ theaters, screenings, onPlace, onPlaceMany, onIgnore, onOpenFilm }: PileProps) {
  const rows = useRef<HTMLDivElement>(null)
  useSlidingRows(rows)
  const { t } = useI18n()
  const name = useFilmName()
  const [query, setQuery] = useKept('query', () => '')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const allUnplaced = screenings.filter((s) => !isPlaced(s)).sort((a, b) => b.date.localeCompare(a.date))
  const q = query.trim().toLowerCase()
  const unplaced = q ? allUnplaced.filter((s) => [s.title, name(s)].some((x) => x.toLowerCase().includes(q)) || String(s.year ?? '').includes(q)) : allUnplaced
  const selected = [...sel].filter((id) => allUnplaced.some((s) => s.id === id))
  const toggle = (id: string) => setSel((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const custom = customFestivals(screenings)
  const festivals = [...FESTIVALS.map((f) => ({ id: festivalKey(f.id), name: f.fullName })), ...custom.map((name) => ({ id: festivalKey(name), name }))]
  const sheet = useRef<HTMLDialogElement>(null)
  /** the films waiting for the choice: one, or all those selected */
  const [placing, setPlacing] = useState<string[] | 'selected'>([])
  const choose = (what: typeof placing) => { setPlacing(what); openSheet(sheet) }
  function place(where: string) {
    if (placing === 'selected') { onPlaceMany(selected, where); setSel(new Set()) } else for (const id of placing) onPlace(id, where)
  }

  if (!allUnplaced.length) return null
  return (
    <section className="stack" id="pile">
      <h2 className="section-title">{t.import.pile(allUnplaced.length)}</h2>
      {allUnplaced.length > 3 && (
        <input className="fld search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.import.search} aria-label={t.import.search} />
      )}
      <div className="pile" ref={rows}>
        {unplaced.map((s) => (
          <div key={s.id} className={`pile-row${sel.has(s.id) ? ' on' : ''}`}>
            <input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} aria-label={t.import.selectAria(name(s))} />
            <button type="button" className="pile-text" onClick={() => onOpenFilm(s.id)}>
              <Poster title={s.title} year={s.year} src={s.poster} className="pile-poster" />
              <span className="pile-words">
                <span className="pile-title">{name(s)} <span className="year">{s.year}</span></span>
                <span className="pile-meta">{fmtDate(s.date, t)}{s.rating ? ` · ${stars(s.rating, t)}` : ''}</span>
              </span>
            </button>
            <button type="button" className="pile-select" aria-haspopup="dialog" aria-label={`${name(s)}: ${t.import.where}`} onClick={() => choose([s.id])}>{t.log.cinema}</button>
            <button type="button" className="pile-ignore" onClick={() => onIgnore(s.id)} aria-label={t.import.ignoreAria(name(s))} title={t.import.ignore}>✕</button>
          </div>
        ))}
      </div>
      {/* after the list, stuck to the bottom of the screen: above it, it would push the rows away from the finger */}
      {selected.length > 0 && (
        <div className="bulk-bar">
          <span>{t.import.assignTo(selected.length)}</span>
          <button type="button" className="fld" aria-haspopup="dialog" onClick={() => choose('selected')}>{t.import.pick}</button>
          <button type="button" className="link" onClick={() => setSel(new Set())}>{t.import.clearSel}</button>
        </div>
      )}
      <CinemaSheet ref={sheet} title={t.import.where} theaters={theaters} diary={screenings} festivals={festivals} onPick={place} />
    </section>
  )
}
