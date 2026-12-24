import { useEffect, useState } from 'react'
import { fmtDate, useI18n } from '../i18n'
import type { Theater } from '../types'
import type { Friend } from '../lib/friends'
import type { Bell, BellTag } from '../lib/bell'
import { festivalLabel } from '../lib/festivals'
import { Poster } from './Poster'

interface Props {
  bell: Bell
  friends: Friend[]
  theaters: Theater[]
  onBack: () => void
  onOpen: (tag: BellTag) => void
}

/** What the bell rings for: friends who tagged you on a film. Opening it counts as having seen them. */
export function BellView({ bell, friends, theaters, onBack, onOpen }: Props) {
  const { t } = useI18n()
  // the new ones stay marked while this page is open
  const [fresh, setFresh] = useState<string[]>([])
  useEffect(() => {
    const now = bell.tags.filter(bell.isNew).map((x) => x.key)
    if (!now.length) return
    setFresh((f) => [...f, ...now])
    bell.markSeen()
  }, [bell.tags]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack">
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <h1>{t.bell.title}</h1>
      {bell.tags.length === 0 && <p className="sub">{bell.state === 'loading' ? t.bell.loading : bell.state === 'error' ? t.bell.error : t.bell.none}</p>}
      {bell.tags.map((x) => {
        const s = x.film
        const place = festivalLabel(s) || theaters.find((th) => th.id === s.theaterId)?.name
        return (
          <button key={x.key} className="row bell-row" onClick={() => onOpen(x)}>
            <Poster title={s.title} year={s.year} src={s.poster} className="bell-poster" />
            <span className="row-text">
              <span className="row-sub">{t.bell.tagged(friends.find((f) => f.id === x.friendId)?.username ?? '?')}</span>
              <span className="row-title">{s.title}</span>
              <span className="row-sub">{[place, fmtDate(s.date, t)].filter(Boolean).join(', ')}</span>
            </span>
            {fresh.includes(x.key) && <span className="bell-new">{t.bell.fresh}</span>}
          </button>
        )
      })}
    </div>
  )
}
