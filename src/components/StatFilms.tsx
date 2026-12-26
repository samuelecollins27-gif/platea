import { stars, useI18n } from '../i18n'
import type { Screening, Theater } from '../types'
import { useFilmFacts } from '../lib/filmInfo'
import { pickedFilms, yearStats, type StatPick } from '../lib/stats'
import type { Friend } from '../lib/friends'
import { companionsOf } from '../lib/together'
import { festivalLabel } from '../lib/festivals'
import { Back } from './Back'
import { FilmGrid } from './FilmGrid'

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
  const { t } = useI18n()
  const tp = t.stats.picked
  const st = yearStats(year, screenings, theaters)
  const facts = useFilmFacts(st.list)
  const info = (s: Screening) => facts.get(`${s.title.toLowerCase()}|${s.year ?? ''}`)
  const films = pickedFilms(pick, st, info)
  const cinema = (id: string | null) => theaters.find((x) => x.id === id)?.name

  const company = (s: Screening) => companionsOf(s, friends)
  const friend = pick.kind === 'friend' ? st.list.flatMap(company).find((c) => c.id === pick.value) : undefined

  const title = () => {
    switch (pick.kind) {
      case 'rating': return <span aria-label={tp.rating((pick.value + 1) / 2)}>{stars((pick.value + 1) / 2, t)}</span>
      case 'theater': return cinema(pick.value) ?? ''
      case 'format': return t.formats[pick.value as keyof typeof t.formats] ?? pick.value
      case 'director': return pick.value
      case 'friend': return friend ? `${t.film.with} @${friend.name}` : t.stats.together
      default: return tp[pick.kind]
    }
  }

  return (
    <>
      <Back onClick={onBack} />
      <div className="stat-films">
        <h1>{title()}</h1>
        <p className="sub">{year === 'all' ? t.stats.allTime : year}, {t.stats.nFilms(films.length)}</p>
        {pick.kind === 'theater' && onOpenTheater && <button type="button" className="link" onClick={() => onOpenTheater(pick.value)}>{t.mapSheet.open}</button>}
        {friend?.friend && onOpenFriend && <button type="button" className="link" onClick={() => onOpenFriend(friend.id, friend.name)}>{t.friends.openPage(friend.name)}</button>}
        {films.length === 0 && <p className="sub">{tp.none}</p>}
        <FilmGrid films={films} short={year !== 'all'} onOpen={onOpenFilm} place={pick.kind === 'theater' ? undefined : (s) => cinema(s.theaterId) ?? festivalLabel(s) ?? ''} />
      </div>
    </>
  )
}
