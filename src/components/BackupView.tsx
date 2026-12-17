import { useState } from 'react'
import type { AppData } from '../types'
import { validate } from '../lib/store'
import { todayISO } from '../lib/format'
import { useI18n, type Lang } from '../i18n'

export function BackupView({ data, onRestore, onErase }: { data: AppData; onRestore: (d: AppData) => void; onErase: () => void }) {
  const { t, lang, setLang } = useI18n()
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
      if (!confirm(t.data.restoreConfirm(d.screenings.length))) return
      onRestore(d)
      setMsg(t.data.restored)
    } catch {
      setMsg(t.data.notBackup)
    }
  }

  const langs: [Lang, string][] = [['it', 'Italiano'], ['en', 'English']]

  return (
    <div className="stack">
      <h1>{t.data.title}</h1>
      <p className="sub">{t.data.intro}</p>
      <div className="card mono">
        <div>{t.data.screenings(data.screenings.length)}</div>
        <div>{t.data.cinemas(data.theaters.length, data.theaters.filter((x) => x.custom).length)}</div>
      </div>
      <button className="btn" onClick={download}>{t.data.download}</button>
      <label className="btn ghost">{t.data.restore}<input className="vh" type="file" accept="application/json,.json" onChange={restore} /></label>
      {msg && <div className="banner">{msg}</div>}
      <fieldset className="field">
        <legend>{t.data.language}</legend>
        <div className="pills">
          {langs.map(([code, name]) => (
            <button key={code} lang={code} className={`pill${lang === code ? ' on' : ''}`} aria-pressed={lang === code} onClick={() => setLang(code)}>{name}</button>
          ))}
        </div>
      </fieldset>
      <button className="link danger" onClick={() => confirm(t.data.eraseConfirm) && onErase()}>{t.data.erase}</button>
    </div>
  )
}
