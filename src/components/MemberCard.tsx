import type { Sync } from '../lib/sync'
import { useI18n } from '../i18n'

/** Your membership card: who you are, how much you've seen, and whether it is all saved. */
export function MemberCard({ sync, username, films, cinemas, onJoin }: { sync: Sync; username: string | null; films: number; cinemas: number; onJoin: () => void }) {
  const { t } = useI18n()
  const m = t.member
  const when = sync.lastSync ? new Date(sync.lastSync).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null
  const failed = sync.status === 'error'
  const problem = sync.error === 'noTable' ? t.sync.noTable : sync.error === 'storageFull' ? t.sync.storageFull : ''
  return (
    <>
      <div className={`member${sync.userId ? '' : ' guest'}`}>
        <div className="member-who">
          <b>{sync.userId ? (username ? `@${username}` : sync.email) : m.guest}</b>
          {sync.userId ? username && <span>{sync.email}</span> : <span>{m.guestText}</span>}
        </div>
        <div className="member-foot">
          <span>{m.films(films)}</span>
          <span>{m.cinemas(cinemas)}</span>
          {sync.userId && (failed
            ? <button type="button" className="member-state error" onClick={() => sync.syncNow()}>{m.retry}</button>
            : <span className="member-state" title={when ? t.sync.last(when) : undefined}>{sync.status === 'syncing' ? m.saving : m.saved}</span>)}
        </div>
      </div>
      {!sync.userId && sync.enabled && <button type="button" className="btn" onClick={onJoin}>{m.join}</button>}
      {problem && <div className="banner error">{problem}</div>}
    </>
  )
}
