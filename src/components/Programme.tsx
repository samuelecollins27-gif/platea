import { useMemo, useState } from 'react'
import { useI18n } from '../i18n'
import { genreLabel, versionLabel } from '../lib/programmeText'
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

/** What's on at this cinema, day by day, with a button to log a film you've just seen. */
export function Programme({ films, url, isSeen, onSeen, onOpenFilm, onOpenLog }: Props) {
  const { t, lang } = useI18n()
  const today = todayISO()
  const now = new Date().toTimeString().slice(0, 5)
  const past = (s: { d: string; t: string }) => s.d === today && s.t < now
  const days = useMemo(() => [...new Set(films.flatMap((f) => f.shows.map((s) => s.d)))].filter((d) => d >= today).sort().slice(0, 7), [films, today])
  const [day, setDay] = useState(days[0] ?? today)
  // more than one can stay open: closing the one above would move the film you just tapped
  const [open, setOpen] = useState<string[]>([])
  const list = films
    .map((f) => ({ f, shows: f.shows.filter((s) => s.d === day) }))
    .filter((x) => x.shows.length)
  if (!days.length) return null

  return (
    <section className="programme">
      <div className="prog-head">
        <h2 className="label">{t.prog.title}</h2>
        <a className="sub small" href={url} target="_blank" rel="noreferrer">{t.prog.source}</a>
      </div>
      <div className="day-strip" role="tablist">
        {days.map((d) => (
          <button key={d} role="tab" aria-selected={d === day} className={`day${d === day ? ' on' : ''}`} onClick={() => { setDay(d); setOpen([]) }}>
            <span>{dayLabel(d, today, t)}</span>
            <b>{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>
      <div key={day} className="prog-list screen-enter">
        {list.map(({ f, shows }) => {
          const title = niceTitle(f.title)
          const isOpen = open.includes(f.title)
          const seen = isSeen(f.title)
          const versions = [...new Set(shows.map((s) => s.v ?? ''))]
          return (
            <article key={f.title} className={`prog-film${isOpen ? ' open' : ''}`}>
              <div className="prog-row">
              <button type="button" className="prog-poster" onClick={() => onOpenFilm(f.title, day)} aria-label={t.prog.openFilm(title)}>
                <Poster title={title} src={f.poster} className="sm" />
              </button>
              <button className="prog-main" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? open.filter((x) => x !== f.title) : [...open, f.title])}>
                <span className="prog-info">
                  <span className="prog-title">{title}{seen && <span className="seen-dot" title={t.prog.seen}>✓</span>}</span>
                  <span className="prog-meta">{[genreLabel(f.genre, lang), f.runtime ? `${f.runtime}′` : null, f.director].filter(Boolean).join(' · ')}</span>
                  <span className="prog-times">
                    {shows.slice(0, 6).map((s, i) => <span key={i} className={`time${s.v ? ' alt' : ''}${past(s) ? ' past' : ''}`}>{s.t}</span>)}
                    {shows.length > 6 && <span className="time more">+{shows.length - 6}</span>}
                  </span>
                </span>
              </button>
              </div>
              <Fold open={isOpen}>{() => (
                <div className="prog-more">
                  {(versions.length > 1 || versions[0]) && versions.map((v) => (
                    <div key={v} className="prog-version">
                      <span className="sub small">{v ? versionLabel(v, lang) : t.prog.standard}</span>
                      <span className="prog-times">{shows.filter((s) => (s.v ?? '') === v).map((s, i) => <span key={i} className={`time${past(s) ? ' past' : ''}`}>{s.t}</span>)}</span>
                    </div>
                  ))}
                  {seen && <button className="btn ghost" onClick={() => onOpenLog(f.title)}>{t.prog.openLog}</button>}
                  <button className="btn" onClick={() => onSeen({ title, date: day <= today ? day : today, poster: f.poster, version: versions.length === 1 ? versions[0] || undefined : undefined })}>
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

export function dayLabel(d: string, today: string, t: ReturnType<typeof useI18n>['t']): string {
  const date = new Date(`${d}T12:00:00`)
  const diff = Math.round((date.getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000)
  if (diff === 0) return t.prog.today
  if (diff === 1) return t.prog.tomorrow
  return t.weekdays[date.getDay()]
}
