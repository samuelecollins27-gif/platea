import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { ImportError, importDiary, readDiaryFile, type ImportReport } from '../lib/letterboxd'
import { fmtDate, stars, useI18n } from '../i18n'

interface Props {
  theaters: Theater[]
  screenings: Screening[]
  onImported: (s: Screening[]) => void
  onPlace: (id: string, theaterId: string) => void
  onAddCinema: () => void
}

export function ImportView({ theaters, screenings, onImported, onPlace, onAddCinema }: Props) {
  const { t } = useI18n()
  const [report, setReport] = useState<(Omit<ImportReport, 'kept'> & { kept: number }) | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const unplaced = screenings.filter((s) => !s.theaterId).sort((a, b) => b.date.localeCompare(a.date))
  const sorted = [...theaters].sort((a, b) => a.name.localeCompare(b.name))

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true); setError('')
    try {
      const { csv, name } = await readDiaryFile(file)
      const r = importDiary(csv, name, theaters, screenings)
      onImported(r.kept)
      setReport({ ...r, kept: r.kept.length })
    } catch (err) {
      setReport(null)
      setError(err instanceof ImportError ? t.import.errors[err.code] : t.import.errors.unreadable)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div>
        <h1>{t.import.title}</h1>
        <p className="sub">{t.import.howTo}</p>
        <p className="sub">{t.import.rule}</p>
      </div>
      <label className="drop">
        <span className="drop-title">{busy ? t.import.reading : t.import.choose}</span>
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
          <div>{t.import.skipped(report.notCinema, report.duplicates)}</div>
          {report.kept === 0 && report.duplicates === 0 && report.topTags.length > 0 && (
            <div className="hi">{t.import.noTag(report.topTags.join(', '))}</div>
          )}
        </div>
      )}
      <details className="card">
        <summary>{t.import.tagsTitle}</summary>
        <div className="mono taglist">
          {sorted.map((x) => <div key={x.id}><span className="amber">cinema-{x.id}</span> · {x.name}</div>)}
          <div>{t.import.formatTags}</div>
        </div>
      </details>
      <h2 className="label">{t.import.pile(unplaced.length)}</h2>
      {unplaced.length === 0 && <p className="sub">{t.import.pileEmpty}</p>}
      {unplaced.map((s) => (
        <div key={s.id} className="paper">
          <div>
            <div className="stub-title">{s.title} <span className="year">{s.year}</span></div>
            <div className="stub-mono">{fmtDate(s.date, t)} · <span className="stub-stars">{stars(s.rating, t)}</span></div>
          </div>
          <label className="paper-label">{t.import.where}
            <select defaultValue="" onChange={(e) => e.target.value && onPlace(s.id, e.target.value)}>
              <option value="">{t.import.pick}</option>
              {sorted.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        </div>
      ))}
      {unplaced.length > 0 && <button className="link" onClick={onAddCinema}>{t.import.missing}</button>}
    </div>
  )
}
