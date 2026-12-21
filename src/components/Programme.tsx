import { useMemo, useState } from 'react'
import { sameFilm } from '../lib/titleKey'
import { useI18n } from '../i18n'
import { niceTitle, type ProgrammeFilm } from '../lib/showtimes'
import { todayISO } from '../lib/format'
import { Poster } from './Poster'

export interface SeenPick { title: string; date: string; poster?: string; version?: string }

interface Props {
  films: ProgrammeFilm[]
  url: string
  /** titles of every film you've logged, anywhere */
  seenTitles: string[]
  /** tapping a film opens its page (plot, your screenings, all its times here) */
  onOpenFilm: (title: string, day: string) => void
}

/** What's on at this cinema, day by day; tap a film for its page. */
export function Programme({ films, url, seenTitles, onOpenFilm }: Props) {
  const { t } = useI18n()
  const today = todayISO()
  const now = new Date().toTimeString().slice(0, 5)
  const past = (s: { d: string; t: string }) => s.d === today && s.t < now
  const days = useMemo(() => [...new Set(films.flatMap((f) => f.shows.map((s) => s.d)))].filter((d) => d >= today).sort().slice(0, 7), [films, today])
  const [day, setDay] = useState(days[0] ?? today)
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
          <button key={d} role="tab" aria-selected={d === day} className={`day${d === day ? ' on' : ''}`} onClick={() => setDay(d)}>
            <span>{dayLabel(d, today, t)}</span>
            <b>{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>
      <div key={day} className="prog-list screen-enter">
        {list.map(({ f, shows }) => {
          const title = niceTitle(f.title)
          const seen = seenTitles.some((s) => sameFilm(s, f.title))
          return (
            <article key={f.title} className="prog-film">
              <button className="prog-main" onClick={() => onOpenFilm(f.title, day)}>
                <Poster title={title} src={f.poster} className="sm" />
                <span className="prog-info">
                  <span className="prog-title">{title}{seen && <span className="seen-dot" title={t.prog.seen}>✓</span>}</span>
                  <span className="prog-meta">{[f.genre?.split(',')[0], f.runtime ? `${f.runtime}′` : null, f.director].filter(Boolean).join(' · ')}</span>
                  <span className="prog-times">
                    {shows.slice(0, 6).map((s, i) => <span key={i} className={`time${s.v ? ' alt' : ''}${past(s) ? ' past' : ''}`}>{s.t}</span>)}
                    {shows.length > 6 && <span className="time more">+{shows.length - 6}</span>}
                  </span>
                </span>
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

/** A programme film's times at this cinema, day by day, with the button to log it (on the film's page). */
export function FilmShowtimes({ film: f, day: picked, onSeen }: { film: ProgrammeFilm; day: string; onSeen: (p: SeenPick) => void }) {
  const { t } = useI18n()
  const today = todayISO()
  const now = new Date().toTimeString().slice(0, 5)
  const days = [...new Set(f.shows.map((s) => s.d))].filter((d) => d >= today).sort().slice(0, 7)
  const title = niceTitle(f.title)
  const dayShows = f.shows.filter((s) => s.d === picked)
  const versions = [...new Set(dayShows.map((s) => s.v ?? ''))]
  return (
    <div className="card prog-card">
      <span className="label">{t.prog.title}</span>
      {days.map((d) => {
        const shows = f.shows.filter((s) => s.d === d)
        return (
          <div key={d} className={`prog-day${d === picked ? ' on' : ''}`}>
            <span className="prog-day-name">{dayLabel(d, today, t)} {Number(d.slice(8))}</span>
            <span className="prog-times">{shows.map((s, i) => <span key={i} className={`time${s.v ? ' alt' : ''}${d === today && s.t < now ? ' past' : ''}`} title={s.v ? niceTitle(s.v) : undefined}>{s.t}{s.v ? ` · ${niceTitle(s.v)}` : ''}</span>)}</span>
          </div>
        )
      })}
      <button className="btn" onClick={() => onSeen({ title, date: picked <= today ? picked : today, poster: f.poster, version: versions.length === 1 ? versions[0] || undefined : undefined })}>
        {t.prog.markSeen}
      </button>
    </div>
  )
}

function dayLabel(d: string, today: string, t: ReturnType<typeof useI18n>['t']): string {
  const date = new Date(`${d}T12:00:00`)
  const diff = Math.round((date.getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000)
  if (diff === 0) return t.prog.today
  if (diff === 1) return t.prog.tomorrow
  return t.weekdays[date.getDay()]
}
