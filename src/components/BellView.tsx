import { useEffect, useState } from 'react'
import { fmtDate, useI18n } from '../i18n'
import type { Theater } from '../types'
import type { Friends } from '../lib/friends'
import { requestKey, type Bell, type BellTag } from '../lib/bell'
import { festivalLabel } from '../lib/festivals'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'

interface Props {
  bell: Bell
  friends: Friends
  theaters: Theater[]
  onBack: () => void
  onOpen: (tag: BellTag) => void
  /** a short message floating over the page */
  onSay: (message: string) => void
}

/** What the bell rings for: friends who tagged you on a film, and people who ask to be your friend. Opening it counts as having seen them. */
export function BellView({ bell, friends, theaters, onBack, onOpen, onSay }: Props) {
  const { t } = useI18n()
  const name = useFilmName()
  const [busy, setBusy] = useState(false)
  const answer = async (fn: () => Promise<unknown>) => { setBusy(true); try { return await fn() } finally { setBusy(false) } }
  const asking = friends.friends.filter((f) => f.incoming && !f.accepted)
  // the new ones stay marked while this page is open
  const [fresh, setFresh] = useState<string[]>([])
  useEffect(() => {
    const now = bell.keys.filter(bell.isNew)
    if (!now.length) return
    setFresh((f) => [...f, ...now])
    bell.markSeen()
  }, [bell.keys.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack">
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <h1>{t.bell.title}</h1>
      {friends.error && <div className="banner error" role="alert">{t.friends.errors[friends.error] ?? friends.error}</div>}
      {asking.map((x) => (
        <div key={x.id} className="card friend-row">
          <span className="row-text"><span><b>@{x.username}</b>{fresh.includes(requestKey(x.id)) && <> <span className="bell-new">{t.bell.fresh}</span></>}</span><span className="row-sub">{t.friends.wants}</span></span>
          <div className="actions">
            <button type="button" className="btn" disabled={busy} onClick={async () => { if (await answer(() => friends.accept(x.id))) onSay(t.friends.nowFriends) }}>{t.friends.accept}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => answer(() => friends.remove(x.id))}>{t.friends.decline}</button>
          </div>
        </div>
      ))}
      {bell.tags.length === 0 && asking.length === 0 && <p className="sub">{bell.state === 'loading' ? t.bell.loading : bell.state === 'error' ? t.bell.error : t.bell.none}</p>}
      {bell.tags.map((x) => {
        const s = x.film
        const place = festivalLabel(s) || theaters.find((th) => th.id === s.theaterId)?.name
        return (
          <button key={x.key} className="row bell-row" onClick={() => onOpen(x)}>
            <Poster title={s.title} year={s.year} src={s.poster} className="bell-poster" />
            <span className="row-text">
              <span className="row-sub">{t.bell.tagged(friends.friends.find((f) => f.id === x.friendId)?.username ?? '?')}</span>
              <span className="row-title">{name(s)}</span>
              <span className="row-sub">{[place, fmtDate(s.date, t)].filter(Boolean).join(', ')}</span>
            </span>
            {fresh.includes(x.key) && <span className="bell-new">{t.bell.fresh}</span>}
          </button>
        )
      })}
    </div>
  )
}
