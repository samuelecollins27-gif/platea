import { stars, useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { useFilmFacts } from '../lib/filmInfo'
import { pickedFilms, yearStats, type StatPick } from '../lib/stats'
import { fmtHours } from '../lib/format'
import type { Friend } from '../lib/friends'
import { companionsOf } from '../lib/together'
import { Stub } from './Stub'

interface Props {
  pick: StatPick
  year: number | 'all'
  screenings: Screening[]
  theaters: Theater[]
  onBack: () => void
  onOpenFilm: (id: string) => void
  /** absent for a friend's statistics */
  onOpenTheater?: (id: string) => void
  /** absent for a friend's statistics */
  friends?: Friend[]
  onOpenFriend?: (id: string, username: string) => void
}

/** The films behind a number tapped in the statistics. */
export function StatFilms({ pick, year, screenings, theaters, onBack, onOpenFilm, onOpenTheater, friends = [], onOpenFriend }: Props) {
  const { t, lang } = useI18n()
  const tp = t.stats.picked
  const st = yearStats(year, screenings, theaters)
  const facts = useFilmFacts(st.list)
  const info = (s: Screening) => facts.get(`${s.title.toLowerCase()}|${s.year ?? ''}`)
  const groups = pickedFilms(pick, st, info)
  const n = groups.reduce((a, g) => a + g.films.length, 0)
  const cinema = (id: string | null) => theaters.find((x) => x.id === id)?.name
  const minutes = (films: Screening[]) => films.reduce((a, s) => a + (info(s)?.runtime ?? 0), 0)

  const company = (s: Screening) => companionsOf(s, friends)
  const friend = pick.kind === 'friend' ? st.list.flatMap(company).find((c) => c.id === pick.value) : undefined

  const title = () => {
    switch (pick.kind) {
      case 'rating': return <span className="amber" aria-label={tp.rating((pick.value + 1) / 2)}>{stars((pick.value + 1) / 2, t)}</span>
      // 2 January 2023 was a Monday
      case 'weekday': return new Date(2023, 0, 2 + pick.value).toLocaleDateString(lang, { weekday: 'long' })
      case 'month': return new Date(2023, pick.value, 1).toLocaleDateString(lang, { month: 'long' })
      case 'theater': return cinema(pick.value) ?? ''
      case 'format': return t.formats[pick.value as keyof typeof t.formats] ?? pick.value
      case 'director': return pick.value
      case 'friend': return friend ? `${t.film.with} @${friend.name}` : tp.together
      default: return tp[pick.kind]
    }
  }
  const heading = (key: string, films: Screening[]) => {
    if (pick.kind === 'cinemas') return `${cinema(key)} · ${t.stats.nFilms(films.length)}`
    if (pick.kind === 'rated') return `${stars((Number(key) + 1) / 2, t)} · ${t.stats.nFilms(films.length)}`
    if (pick.kind === 'hours') return key === 'known' ? tp.longest(fmtHours(minutes(films))) : `${tp.noRuntime} · ${t.stats.nFilms(films.length)}`
    return null
  }

  return (
    <div className="stack stat-films">
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <div>
        <h1>{title()}</h1>
        <p className="sub">{year === 'all' ? t.stats.allTime : year} · {t.stats.nFilms(n)}</p>
      </div>
      {pick.kind === 'theater' && onOpenTheater && <button type="button" className="link" onClick={() => onOpenTheater(pick.value)}>{t.mapSheet.open} ›</button>}
      {friend?.friend && onOpenFriend && <button type="button" className="link" onClick={() => onOpenFriend(friend.id, friend.name)}>{t.friends.openPage(friend.name)} ›</button>}
      {n === 0 && <p className="sub">{tp.none}</p>}
      {groups.map(({ key, films }) => {
        const h = heading(key, films)
        return (
          <section key={key} className="stack">
            {h && <h2 className="label">{h}</h2>}
            {films.map((s) => {
              const min = pick.kind === 'hours' ? info(s)?.runtime : undefined
              return <Stub key={s.id} screening={s} note={min ? fmtHours(min) : pick.kind === 'together' ? company(s).map((c) => `@${c.name}`).join(', ') : undefined} theaterName={cinema(s.theaterId)} onClick={() => onOpenFilm(s.id)} />
            })}
          </section>
        )
      })}
    </div>
  )
}
