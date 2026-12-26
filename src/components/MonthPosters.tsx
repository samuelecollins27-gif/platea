import { useI18n } from '../i18n'
import { isYearOnly } from '../lib/format'
import type { Screening } from '../types'
import { Poster } from './Poster'

/** posters a column holds one under the other; past that they overlap, like a stack seen from the top */
const FULL = 5

/** A year at a glance: each month a column of the posters seen in it. */
export function MonthPosters({ films }: { films: Screening[] }) {
  const { t } = useI18n()
  const months = Array.from({ length: 12 }, (_, m) => films.filter((s) => !isYearOnly(s.date) && Number(s.date.slice(5, 7)) === m + 1))
  const most = Math.max(...months.map((m) => m.length))
  // every column is squeezed as much as the fullest one, so that their heights compare
  const step = most > FULL ? (FULL - 1) / (most - 1) : 1
  return (
    <ol className={`months${step < 1 ? ' tight' : ''}`} style={{ '--step': step } as React.CSSProperties}>
      {months.map((list, m) => (
        <li key={m} aria-label={`${t.monthNames[m]}: ${t.stats.nFilms(list.length)}`}>
          <div>
            {step < 1 && list.length > 0 && <span>{list.length}</span>}
            {list.map((s) => <Poster key={s.id} title={s.title} year={s.year} src={s.poster} />)}
            {!list.length && <i />}
          </div>
          <small aria-hidden="true">{t.monthLetters[m]}</small>
        </li>
      ))}
    </ol>
  )
}
