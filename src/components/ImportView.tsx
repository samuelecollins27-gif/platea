import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { ImportError, importDiary, readDiaryFile, type ImportReport } from '../lib/letterboxd'
import { fmtDate, stars } from '../lib/format'

interface Props {
  theaters: Theater[]
  screenings: Screening[]
  onImported: (s: Screening[]) => void
  onPlace: (id: string, theaterId: string) => void
  onAddCinema: () => void
}

export function ImportView({ theaters, screenings, onImported, onPlace, onAddCinema }: Props) {
  const [report, setReport] = useState<Omit<ImportReport, 'kept'> & { kept: number } | null>(null)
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
      setError(err instanceof ImportError ? err.message : 'Could not read that file.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div>
        <h1>Bring your Letterboxd diary</h1>
        <p className="sub">
          On letterboxd.com go to Settings, Data, Export your data. Pick the ZIP you get, or <code>diary.csv</code> from inside it.
          Only entries tagged <code className="amber">📽️</code> or <code className="amber">cinema</code> come in. Tag a film <code className="amber">cinema-eden</code> and
          it lands at Nuovo Eden by itself.
        </p>
      </div>
      <label className="drop">
        <span className="drop-title">{busy ? 'Reading…' : 'Choose export ZIP or diary.csv'}</span>
        <span className="sub">Read on this device, nothing is uploaded</span>
        <input className="vh" type="file" accept=".csv,.zip,text/csv,application/zip" onChange={onFile} />
      </label>
      {error && <div className="banner error">{error}</div>}
      {report && (
        <div className="card mono">
          <div className="hi">{report.fileName}</div>
          <div>{report.total} diary entries read</div>
          <div className="amber">{report.kept} tagged cinema, added</div>
          <div>{report.autoPlaced} placed automatically from tags</div>
          <div>{report.notCinema} not tagged cinema · {report.duplicates} already here</div>
          {report.kept === 0 && report.duplicates === 0 && report.topTags.length > 0 && (
            <div className="hi">No cinema tag found. Tags in this file: {report.topTags.join(', ')}. Tell us which one you use for the cinema.</div>
          )}
        </div>
      )}
      <details className="card">
        <summary>Cinema tags you can use on Letterboxd</summary>
        <div className="mono taglist">
          {sorted.map((t) => <div key={t.id}><span className="amber">cinema-{t.id}</span> · {t.name}</div>)}
          <div>Format tags: imax, 70mm, 35mm, vo, open-air</div>
        </div>
      </details>
      <h2 className="label">Unplaced pile · {unplaced.length}</h2>
      {unplaced.length === 0 && <p className="sub">Nothing waiting. Every film has a home.</p>}
      {unplaced.map((s) => (
        <div key={s.id} className="paper">
          <div>
            <div className="stub-title">{s.title} <span className="year">{s.year}</span></div>
            <div className="stub-mono">{fmtDate(s.date)} · <span className="stub-stars">{stars(s.rating)}</span></div>
          </div>
          <label className="paper-label">Where did you see it?
            <select defaultValue="" onChange={(e) => e.target.value && onPlace(s.id, e.target.value)}>
              <option value="">Pick a cinema</option>
              {sorted.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        </div>
      ))}
      {unplaced.length > 0 && <button className="link" onClick={onAddCinema}>Cinema not in the list? Add it on the map</button>}
    </div>
  )
}
