import { useState } from 'react'
import { CinemaOptions } from './CinemaOptions'
import type { Screening, Theater } from '../types'
import { ImportError, importDiary, readDiaryFile, type ImportReport } from '../lib/letterboxd'
import { fmtDate, stars, useI18n } from '../i18n'

interface Props {
  theaters: Theater[]
  /** every cinema, hidden ones included, so tags like "📽️ arcadia" still find theirs */
  allTheaters: Theater[]
  screenings: Screening[]
  onImported: (s: Screening[]) => void
  onPlace: (id: string, theaterId: string) => void
  onPatch: (id: string, patch: Partial<Screening>) => void
  onPlaceMany: (ids: string[], theaterId: string) => void
  onIgnore: (id: string) => void
}

export function ImportView({ theaters, allTheaters, screenings, onImported, onPlace, onPatch, onPlaceMany, onIgnore }: Props) {
  const { t } = useI18n()
  const [report, setReport] = useState<(Omit<ImportReport, 'kept'> & { kept: number }) | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [dragging, setDragging] = useState(false)
  const [copied, setCopied] = useState('')
  const allUnplaced = screenings.filter((s) => !s.theaterId).sort((a, b) => b.date.localeCompare(a.date))
  const q = query.trim().toLowerCase()
  const unplaced = q ? allUnplaced.filter((s) => s.title.toLowerCase().includes(q) || String(s.year ?? '').includes(q)) : allUnplaced
  const selected = [...sel].filter((id) => allUnplaced.some((s) => s.id === id))
  const toggle = (id: string) => setSel((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const sorted = [...theaters].sort((a, b) => a.name.localeCompare(b.name))

  function copy(tag: string) {
    navigator.clipboard?.writeText(tag).then(() => {
      setCopied(tag)
      window.setTimeout(() => setCopied((c) => (c === tag ? '' : c)), 1200)
    }, () => {})
  }
  const Tag = ({ tag }: { tag: string }) => (
    <button type="button" className={`tag-badge${copied === tag ? ' copied' : ''}`} onClick={() => copy(tag)} title={t.import.copyHint}>
      {copied === tag ? t.import.copiedShort : tag}
    </button>
  )

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) await readFile(file)
  }

  async function readFile(file: File) {
    setBusy(true); setError('')
    try {
      const { csv, name, full } = await readDiaryFile(file)
      const r = importDiary(csv, name, allTheaters, screenings, undefined, full)
      onImported(r.kept)
      for (const p of r.placements) onPatch(p.id, p.theaterId ? { theaterId: p.theaterId, tags: p.tags } : { tags: p.tags })
      for (const u of r.updates) onPatch(u.id, u.patch)
      for (const id of r.stale) onIgnore(id)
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
    <section className="stack">
      <div>
        <h2 className="section-title">{t.import.title}</h2>
        <p className="sub">{t.import.howTo}</p>
        <p className="sub">{t.import.ruleKeep}</p>
        <div className="tag-pair"><Tag tag="📽️" /><Tag tag="cinema" /></div>
        <p className="sub">{t.import.rulePlace}</p>
        <div className="tag-pair"><Tag tag="eden" /><Tag tag="📽️ eden" /><Tag tag="cinema-eden" /></div>
        <p className="copy-hint" aria-live="polite">{copied ? t.import.copied(copied) : t.import.copyHint}</p>
      </div>
      <label
        className={`drop${dragging ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) readFile(f) }}
      >
        <span className="drop-title">{busy ? t.import.reading : dragging ? t.import.dropNow : t.import.choose}</span>
        <span className="sub">{t.import.local}</span>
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
          {report.updates.some((u) => u.patch.vo || u.patch.reRelease) && <div className="amber">{t.import.updated(report.updates.filter((u) => u.patch.vo || u.patch.reRelease).length)}</div>}
          {report.updates.some((u) => u.patch.theaterId) && <div className="amber">{t.import.moved(report.updates.filter((u) => u.patch.theaterId).length)}</div>}
          {report.stale.length > 0 && <div className="hi">{t.import.stale(report.stale.length)}</div>}
          {report.notLogged > 0 && <div>{t.import.notLogged(report.notLogged)}</div>}
          {report.unknownCinemas.length > 0 && <div className="hi">{t.import.unknownCinemas(report.unknownCinemas.join(', '))}</div>}
          <div>{t.import.skipped(report.notCinema, report.duplicates)}</div>
          {report.kept === 0 && report.duplicates === 0 && report.topTags.length > 0 && (
            <div className="hi">{t.import.noTag(report.topTags.join(', '))}</div>
          )}
        </div>
      )}
      <details className="card">
        <summary>{t.import.tagsTitle}</summary>
        <div className="mono taglist">
          {sorted.filter((x) => !x.id.startsWith('lo-')).map((x) => <div key={x.id} className="tag-line"><Tag tag={`📽️ ${x.id}`} /> <span>{x.name}</span></div>)}
          <div>{t.import.formatTags}</div>
        </div>
      </details>
    </section>
    <section className={`stack${allUnplaced.length ? '' : ' quiet'}`} id="pile">
      {allUnplaced.length === 0 ? <p className="sub small">{t.import.pileEmpty}</p> : <h2 className="section-title">{t.import.pile(allUnplaced.length)}</h2>}
      {allUnplaced.length > 3 && (
        <input className="fld search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.import.search} aria-label={t.import.search} />
      )}
      {selected.length > 0 && (
        <div className="bulk-bar">
          <span>{t.import.assignTo(selected.length)}</span>
          <select className="fld" defaultValue="" onChange={(e) => { if (e.target.value) { onPlaceMany(selected, e.target.value); setSel(new Set()) } }}>
            <option value="">{t.import.pick}</option>
            <CinemaOptions theaters={sorted} />
          </select>
          <button type="button" className="link" onClick={() => setSel(new Set())}>{t.import.clearSel}</button>
        </div>
      )}
      <div className="pile">
        {unplaced.map((s) => (
          <div key={s.id} className={`pile-row${sel.has(s.id) ? ' on' : ''}`}>
            <input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} aria-label={t.import.selectAria(s.title)} />
            <span className="pile-text">
              <span className="pile-title">{s.title} <span className="year">{s.year}</span></span>
              <span className="pile-meta">{fmtDate(s.date, t)}{s.rating ? ` · ${stars(s.rating, t)}` : ''}</span>
            </span>
            <select className="pile-select" defaultValue="" aria-label={t.import.where} onChange={(e) => e.target.value && onPlace(s.id, e.target.value)}>
              <option value="">{t.log.cinema}</option>
              <CinemaOptions theaters={sorted} />
            </select>
            <button type="button" className="pile-ignore" onClick={() => onIgnore(s.id)} aria-label={t.import.ignoreAria(s.title)} title={t.import.ignore}>✕</button>
          </div>
        ))}
      </div>
    </section>
    </>
  )
}
