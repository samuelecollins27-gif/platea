import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AppData } from '../types'
import { isPlaced, placeKey } from '../lib/festivals'
import { ask } from '../lib/ask'
import { forgetPosition, locate, usePosition } from '../lib/position'
import { slim, validate } from '../lib/store'
import { safeSet } from '../lib/storage'
import { todayISO } from '../lib/format'
import { fmtDate, useI18n, type Lang } from '../i18n'
import type { Sync } from '../lib/sync'
import { MemberCard } from './MemberCard'

interface Props {
  data: AppData
  sync: Sync
  username: string | null
  onRestore: (d: AppData) => void
  onErase: () => void
  onDeleteAccount: () => Promise<unknown>
  onSignOut: () => Promise<unknown>
  onJoin: () => void
  importer: ReactNode
  /** the films still waiting for a cinema */
  pile: ReactNode
  focus?: 'pile' | 'import'
}

/** One line of the list that opens on its content. */
function Fold({ title, value, open, children }: { title: string; value?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="set" open={open}>
      <summary><span>{title}</span>{value && <small>{value}</small>}</summary>
      <div className="set-body">{children}</div>
    </details>
  )
}

/** Your profile: who you are, the settings one per line, then the films to place. */
export function DataView({ data, sync, username, onRestore, onErase, onDeleteAccount, onSignOut, onJoin, importer, pile, focus }: Props) {
  const { t, lang, setLang } = useI18n()
  const place = usePosition()
  const [msg, setMsg] = useState('')
  const [leaving, setLeaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem('platea:lastBackup'))
  const cinemas = new Set(data.screenings.filter((s) => isPlaced(s) && s.theaterId).map(placeKey)).size
  const root = useRef<HTMLDivElement>(null)
  // opened from "Collocali": jump straight to the films waiting for a cinema (coming back, App returns to where you were)
  useEffect(() => {
    if (focus === 'pile' && !history.state?.y) root.current?.querySelector('#pile')?.scrollIntoView({ block: 'start' })
  }, [focus])

  function download() {
    const blob = new Blob([JSON.stringify(slim(data), null, 2)], { type: 'application/json' })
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
      if (!await ask({ ...t.data.restoreConfirm(d.screenings.length), danger: true })) return
      onRestore(d)
      setMsg(t.data.restored)
    } catch {
      setMsg(t.data.notBackup)
    }
  }

  const langs: [Lang, string][] = [['it', 'Italiano'], ['en', 'English']]

  return (
    <>
      <div className="page-head"><h1>{t.data.title}</h1></div>
      <div className="stack data" ref={root}>
      <MemberCard sync={sync} username={username} films={data.screenings.length} cinemas={cinemas} onJoin={onJoin} />

      <div className="sets">
        <Fold title={t.import.title} open={focus === 'import'}>{importer}</Fold>
        {/* with an account the diary is already kept there */}
        {!sync.session && (
          <Fold title={t.data.backupTitle} value={lastBackup ? fmtDate(lastBackup, t) : undefined}>
            <p className="sub">{t.data.intro}</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={download}>{t.data.download}</button>
              <label className="btn ghost">{t.data.restore}<input className="vh" type="file" accept="application/json,.json" onChange={restore} /></label>
            </div>
            {msg && <div className="banner" role="status">{msg}</div>}
          </Fold>
        )}
        <div className="set set-line" role="group" aria-label={t.data.language}>
          <span>{t.data.language}</span>
          <div className="seg">
            {langs.map(([code, name]) => (
              <button key={code} type="button" lang={code} className={lang === code ? 'on' : ''} aria-pressed={lang === code} onClick={() => setLang(code)}>{name}</button>
            ))}
          </div>
        </div>
        <div className="set set-line" role="group" aria-label={t.place.title}>
          <span>{t.place.title}{place.status === 'failed' && <small role="status">{t.where.noPosition}</small>}</span>
          <div className="seg">
            <button type="button" className={place.on ? 'on' : ''} aria-pressed={place.on} aria-busy={place.status === 'asking'} onClick={() => { if (!place.on || place.status === 'failed') locate() }}>{t.place.on}</button>
            <button type="button" className={place.on ? '' : 'on'} aria-pressed={!place.on} onClick={forgetPosition}>{t.place.off}</button>
          </div>
        </div>
        <Fold title={sync.userId ? t.data.leaveTitle : t.data.eraseTitle}>
          {sync.userId && (
            <>
              <p className="sub">{t.sync.signOutHint}</p>
              <button type="button" className="btn ghost" disabled={leaving} onClick={async () => { setLeaving(true); try { await onSignOut() } finally { setLeaving(false) } }}>{leaving ? t.sync.wait : t.sync.signOut}</button>
            </>
          )}
          <button type="button" className="link danger" onClick={async () => { if (await ask({ ...(sync.userId ? t.data.eraseConfirmSynced : t.data.eraseConfirm), danger: true })) onErase() }}>{t.data.erase}</button>
          {sync.userId && <button type="button" className="link danger" disabled={deleting} onClick={async () => { if (!await ask({ ...t.data.deleteAccountConfirm, danger: true })) return; setDeleting(true); try { await onDeleteAccount() } finally { setDeleting(false) } }}>{deleting ? t.sync.wait : t.data.deleteAccount}</button>}
        </Fold>
      </div>

      {pile}
      <p className="sub build"><a href={`./privacy.html${lang === 'en' ? '#en' : ''}`}>{t.data.privacy}</a><br />{t.data.version} {__BUILD__}</p>
      </div>
    </>
  )
}
