import { useState } from 'react'
import { fmtDate, useI18n } from '../i18n'
import { genreLabel } from '../lib/programmeText'
import { niceTitle, type ProgrammeFilm } from '../lib/showtimes'
import { todayISO } from '../lib/format'
import { Poster } from './Poster'
import { Fold } from './Fold'

export interface SeenPick { title: string; date: string; poster?: string; version?: string }

interface Props {
  films: ProgrammeFilm[]
  url: string
  /** whether you've logged this film, anywhere */
  isSeen: (title: string) => boolean
  onSeen: (p: SeenPick) => void
  /** tapping the poster opens the film's page */
  onOpenFilm: (title: string, day: string) => void
  /** a film you've already logged: open your log of it */
  onOpenLog: (title: string) => void
}

/** What's on at this cinema in the next seven days, with a button to log a film you've just seen. The times are on its site. */
export function Programme({ films, url, isSeen, onSeen, onOpenFilm, onOpenLog }: Props) {
  const { t, lang } = useI18n()
  const today = todayISO()
  // more than one can stay open: closing the one above would move the film you just tapped
  const [open, setOpen] = useState<string[]>([])
  // the films on today first, then those about to start
  const list = films.flatMap((f) => { const next = f.shows.find((s) => s.d >= today); return next && next.d <= todayISO(-6) ? [{ f, next }] : [] })
    .sort((a, b) => a.next.d.localeCompare(b.next.d))
  if (!list.length) return null

  return (
    <section className="programme">
      <div className="prog-head">
        <h2 className="label">{t.prog.title}</h2>
        <a className="sub small" href={url} target="_blank" rel="noreferrer">{t.prog.source} ↗</a>
      </div>
      <div className="prog-list">
        {list.map(({ f, next }) => {
          const title = niceTitle(f.title)
          const isOpen = open.includes(f.title)
          const seen = isSeen(f.title)
          return (
            <article key={f.title} className={`prog-film${isOpen ? ' open' : ''}`}>
              <div className="prog-row">
              <button type="button" className="prog-poster" onClick={() => onOpenFilm(f.title, today)} aria-label={t.prog.openFilm(title)}>
                <Poster title={title} src={f.poster} className="sm" />
              </button>
              <button className="prog-main" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? open.filter((x) => x !== f.title) : [...open, f.title])}>
                <span className="prog-info">
                  <span className="prog-title">{title}{seen && <span className="seen-dot" title={t.prog.seen}>✓</span>}</span>
                  <span className="prog-meta">{[genreLabel(f.genre, lang), f.runtime ? `${f.runtime}′` : null, f.director].filter(Boolean).join(' · ')}</span>
                  {next.d > today && <span className="prog-meta">{t.prog.since(fmtDate(next.d, t))}</span>}
                </span>
              </button>
              </div>
              <Fold open={isOpen}>{() => (
                <div className="prog-more">
                  {seen && <button className="btn ghost" onClick={() => onOpenLog(f.title)}>{t.prog.openLog}</button>}
                  <button className="btn" onClick={() => onSeen({ title, date: today, poster: f.poster, version: next.d === today ? next.v : undefined })}>
                    {t.prog.markSeen}
                  </button>
                </div>
              )}</Fold>
            </article>
          )
        })}
      </div>
    </section>
  )
}
