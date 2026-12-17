import { useState } from 'react'
import type { AppData } from '../types'
import { validate } from '../lib/store'
import { todayISO } from '../lib/format'

export function BackupView({ data, onRestore, onErase }: { data: AppData; onRestore: (d: AppData) => void; onErase: () => void }) {
  const [msg, setMsg] = useState('')

  function download() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `platea-backup-${todayISO()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function restore(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const d = validate(JSON.parse(await f.text()))
      if (!confirm(`Replace everything with this backup (${d.screenings.length} screenings)?`)) return
      onRestore(d)
      setMsg('Backup restored.')
    } catch {
      setMsg('That is not a Platea backup file.')
    }
  }

  return (
    <div className="stack">
      <h1>Your data</h1>
      <p className="sub">
        Everything lives on this device, in this browser. Download a backup now and then, and use it to move your diary to another
        phone or computer.
      </p>
      <div className="card mono">
        <div>{data.screenings.length} screenings</div>
        <div>{data.theaters.length} cinemas ({data.theaters.filter((t) => t.custom).length} added by you)</div>
      </div>
      <button className="btn" onClick={download}>Download backup</button>
      <label className="btn ghost">Restore from backup<input className="vh" type="file" accept="application/json,.json" onChange={restore} /></label>
      {msg && <div className="banner">{msg}</div>}
      <button className="link danger" onClick={() => confirm('Erase all screenings and cinema notes on this device?') && onErase()}>
        Erase everything on this device
      </button>
    </div>
  )
}
