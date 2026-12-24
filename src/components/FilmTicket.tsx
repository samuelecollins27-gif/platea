import { useState } from 'react'
import type { Screening, Theater } from '../types'
import { fmtDate, stars, useI18n } from '../i18n'
import { formatLabels, isPremiere, isYearOnly, returnLabel } from '../lib/format'
import { festivalFullName, festivalLabel } from '../lib/festivals'
import { companionsOf } from '../lib/together'
import type { Friend } from '../lib/friends'
import { nextRating } from '../lib/rating'

interface Props {
  screening: Screening
  theater?: Theater
  /** the one this page opened from, when there are several */
  current?: boolean
  /** your friends, to name who you saw it with; absent on a friend's ticket */
  friends?: Friend[]
  /** on a friend's ticket: your account, to say it was seen with you */
  me?: string | null
  onOpenFriend?: (id: string, username: string) => void
  onOpen?: (id: string) => void
  onEdit?: (id: string) => void
  onRate?: (id: string, rating: number | undefined) => void
  onOpenTheater: (id: string) => void
  onOpenFestival: (id: string) => void
}

/** One screening as a big ticket: where, when and your rating; the seat (or the day) on the stub. */
export function FilmTicket({ screening: o, theater, current, friends, me, onOpenFriend, onOpen, onEdit, onRate, onOpenTheater, onOpenFestival }: Props) {
  const { t } = useI18n()
  // a film already rated can't be re-rated by a stray tap (that's in the edit form), but a rating given here can be corrected
  const [rating, setRating] = useState(false)
  const canRate = !!onRate && (rating || !o.rating)
  const r = o.rating ?? 0
  const yearOnly = isYearOnly(o.date)
  const day = fmtDate(o.date, t)
  const [stubLabel, stubMain, stubSub] = o.seat ? [t.log.seat, o.seat, ''] : yearOnly ? [t.film.seenIn, o.date, ''] : [t.film.seenOn, day.replace(/ \d{4}$/, ''), o.date.slice(0, 4)]
  const again = returnLabel(o)
  const meta = [o.seat ? day : null, o.screen, ...formatLabels(o).map((f) => t.formats[f]), isPremiere(o) && t.log.premiere, again && t.log[again]].filter(Boolean).join(', ')
  const company = friends ? companionsOf(o, friends) : []
  return (
    <div className={`fticket${current ? ' on' : ''}${onOpen ? ' tappable' : ''}`} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen ? (e) => { if (!(e.target as HTMLElement).closest('button')) onOpen(o.id) } : undefined}
      onKeyDown={onOpen ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(o.id) } : undefined}>
      <div className="fticket-main">
        {o.festival && <button className="fticket-place" title={festivalFullName(o.festival)} onClick={() => onOpenFestival(o.festival!)}>{festivalLabel(o)}</button>}
        {theater ? <button className={`fticket-place${o.festival ? ' second' : ''}`} onClick={() => onOpenTheater(theater.id)}>{theater.name}</button> : o.festival ? null : <span className="fticket-place">{t.log.notPlaced}</span>}
        {meta && <span className="fticket-meta">{meta}</span>}
        {company.length > 0 && (
          <span className="fticket-meta fticket-with">{t.film.with}{' '}
            {company.map((c, i) => (
              <span key={c.id}>{c.friend && onOpenFriend ? <button type="button" onClick={() => onOpenFriend(c.id, c.name)}>@{c.name}</button> : `@${c.name}`}{i < company.length - 1 ? ', ' : ''}</span>
            ))}
          </span>
        )}
        {!friends && !!me && o.with?.some((c) => c.id === me) && <span className="fticket-meta"><b>{t.film.withYou}</b></span>}
        {canRate ? (
          <div className="fticket-rate" role="group" aria-label={t.film.rate}>
            <span className="fticket-meta">{r ? t.film.rateHalf : t.film.rate}</span>
            <div>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={t.log.starAria(n)} aria-pressed={r >= n - 0.5} className={r >= n ? 'on' : r === n - 0.5 ? 'half' : ''}
                  onClick={() => { setRating(true); onRate!(o.id, nextRating(r, n) || undefined) }}><span>★</span></button>
              ))}
            </div>
          </div>
        ) : <span className={r ? 'fticket-stars' : 'fticket-meta'}>{stars(o.rating, t)}</span>}
        {onEdit && <button className="fticket-edit" aria-label={t.film.editOne(day)} onClick={() => onEdit(o.id)}>{t.film.editShort}</button>}
      </div>
      <div className="fticket-stub"><span>{stubLabel}</span><strong className={stubMain.length > 5 ? 'long' : ''}>{stubMain}</strong>{stubSub && <span>{stubSub}</span>}</div>
    </div>
  )
}
