import { isPlaced } from '../lib/festivals'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AppData } from '../types'
import { validate } from '../lib/store'
import { safeSet } from '../lib/storage'
import { todayISO } from '../lib/format'
import { fmtDate, useI18n, type Lang } from '../i18n'
import { SyncCard } from './SyncCard'
import type { Sync } from '../lib/sync'

/** the single "Dati" tab: summary, Letterboxd import + films to place (children), backup and preferences, danger zone */
export function BackupView({ data, sync, onRestore, onErase, onEraseAccount, onSignOut, children, focus }: { data: AppData; sync: Sync; onRestore: (d: AppData) => void; onErase: () => void; onEraseAccount: () => void; onSignOut: () => Promise<unknown>; children?: ReactNode; focus?: 'pile' }) {
  const { t, lang, setLang } = useI18n()
  const [msg, setMsg] = useState('')
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem('platea:lastBackup'))
  const placed = data.screenings.filter((s) => isPlaced(s)).length
  const root = useRef<HTMLDivElement>(null)
  // opened from "Collocali": jump straight to the films waiting for a cinema (coming back, App returns to where you were)
  useEffect(() => {
    if (focus === 'pile' && !history.state?.y) root.current?.querySelector('#pile')?.scrollIntoView({ block: 'start' })
  }, [focus])

  function download() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    const url = URL.createObjectURL(blob)
    a.href = url
    a.download = `platea-backup-${todayISO()}.json`
    a.click()
    // iOS Safari still reads the file after click(): free it a moment later
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    safeSet('platea:lastBackup', todayISO())
    setLastBackup(todayISO())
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
    <div className="stack flow" ref={root}>
      <section className="stack">
        <h1>{t.data.title}</h1>
        <div className="card mono">
          <div className="hi">{t.data.summary(data.screenings.length, placed, data.screenings.length - placed)}</div>
          <div>{t.data.cinemas(data.theaters.length, data.theaters.filter((x) => x.custom).length)}</div>
        </div>
      </section>
      {children}
      <section className="stack">
        <h2 className="section-title">{t.data.backupTitle}</h2>
        <p className="sub">{sync.userId ? t.data.introSynced : t.data.intro}</p>
        <SyncCard sync={sync} onSignOut={onSignOut} />
        <div className="stack tight">
          <button className="btn" onClick={download}>{t.data.download}</button>
          <span className="sub small center">{t.data.lastBackup(lastBackup ? fmtDate(lastBackup, t) : null)}</span>
        </div>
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
      </section>
      <section className="stack danger-zone">
        <h2 className="section-title">{t.data.dangerTitle}</h2>
        <button className="link danger" onClick={() => confirm(sync.userId ? t.data.eraseConfirmSynced : t.data.eraseConfirm) && onErase()}>{t.data.erase}</button>
        {sync.userId && <button className="link danger" onClick={() => confirm(t.data.eraseAccountConfirm) && onEraseAccount()}>{t.data.eraseAccount}</button>}
        <p className="sub build">{t.data.version} {__BUILD__}</p>
      </section>
    </div>
  )
}
