import { safeSet } from '../lib/storage'
import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import type { Screening, Theater } from '../types'
import type { Friend } from '../lib/friends'
import { companionsOf } from '../lib/together'
import { type StatPick, isCounted, overLastYear, topRated, undatedMoments, yearStats } from '../lib/stats'
import { fmtHours } from '../lib/format'
import { lookingUp, useFilmFacts } from '../lib/filmInfo'
import { fmtDate, fmtDecimal, stars, useI18n } from '../i18n'
import { festivalFullName, isPlaced } from '../lib/festivals'
import { Poster } from './Poster'
import { Fold } from './Fold'

const WALL_KEY = 'platea:stats:wall'

interface Props {
  screenings: Screening[]
  theaters: Theater[]
  onOpenFilm: (id: string) => void
  onOpenFestival: (id: string) => void
  /** a number was tapped: show the films behind it */
  onPick: (pick: StatPick, year: number | 'all') => void
  /** your friends, for the films seen together; absent on a friend's statistics, where who they went with stays private */
  friends?: Friend[]
  /** running times found for films that had none, by screening id, to be kept in the diary; absent for a friend's */
  onRuntimes?: (found: Record<string, number>) => void
  /** a friend's statistics, inside their page: worded about them, without a title or their films still to place */
  theirs?: boolean
}

export function StatsView({ screenings, theaters, onOpenFilm, onOpenFestival, onPick, friends, onRuntimes, theirs }: Props) {
  const { t } = useI18n()
  const ts = theirs ? { ...t.stats, ...t.friends.stats } : t.stats
  const ids = new Set(theaters.map((t) => t.id))
  const counted = screenings.filter((s) => isCounted(s, ids))
  const years = [...new Set(counted.map((s) => Number(s.date.slice(0, 4))))].filter(Boolean).sort((a, b) => b - a)
  const [year, setYear] = useKept<number | 'all'>('year', () => years[0] ?? new Date().getFullYear())
  const [wallOpen, setWallOpen] = useState(() => localStorage.getItem(WALL_KEY) !== '0')
  const toggleWall = () => setWallOpen((o) => { safeSet(WALL_KEY, o ? '0' : '1'); return !o })
  const all = year === 'all'
  const inPeriod = (s: Screening) => all || s.date.startsWith(String(year))
  const waiting = theirs ? 0 : screenings.filter((s) => !isPlaced(s) && inPeriod(s)).length
  const st = yearStats(year, screenings, theaters)
  const perYearN = new Map<number, number>()
  for (const s of counted) { const y = Number(s.date.slice(0, 4)); perYearN.set(y, (perYearN.get(y) ?? 0) + 1) }
  const more = all ? null : overLastYear(year, perYearN)

  // real running times (kept in the diary once found) and directors, filled in the background:
  // this period's films first, then the rest of your own, so the other years are ready too
  const facts = useFilmFacts(theirs ? st.list : [...st.list, ...counted])
  const info = (s: Screening) => facts.get(`${s.title.toLowerCase()}|${s.year ?? ''}`)
  const found = onRuntimes ? counted.flatMap((s): [string, number][] => { const min = s.runtime ? undefined : info(s)?.runtime; return min ? [[s.id, min]] : [] }) : []
  // a few at a time: each save also goes to the account
  const toKeep = found.length >= 10 || !lookingUp() ? found.map(([id]) => id).join() : ''
  useEffect(() => {
    if (toKeep) onRuntimes?.(Object.fromEntries(found))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toKeep])
  let minutes = 0, unknown = 0
  const directors = new Map<string, number>()
  for (const s of st.list) {
    const f = info(s)
    if (f?.runtime) minutes += f.runtime
    else unknown++
    for (const d of f?.directors ?? []) directors.set(d, (directors.get(d) ?? 0) + 1)
  }
  const topDirectors = [...directors].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)

  const asc = [...years].sort((a, b) => a - b)
  const perYear = asc.map((y) => counted.filter((s) => s.date.startsWith(String(y))).length)
  const bars = all ? perYear : st.months
  const barLabels = all ? asc.map((y) => `’${String(y).slice(2)}`) : t.months
  const maxM = Math.max(1, ...bars)
  const busiestI = bars.indexOf(Math.max(...bars))
  const thisMonth = !all && year === new Date().getFullYear() ? new Date().getMonth() : 12
  const maxF = Math.max(1, ...st.formats.map((f) => f.n))
  const maxT = Math.max(1, ...st.theaters.map((x) => x.n))
  const maxW = Math.max(1, ...st.weekdays)
  const maxR = Math.max(1, ...st.ratings)
  const weekdayLabels = [...t.weekdays.slice(1), t.weekdays[0]]
  const tops = topRated(st.list)
  // one favourite sits with the first and last film; more than one get their own rows, all of them
  const best = tops.length === 1 ? tops[0] : undefined
  const { first, last } = st
  const others = undatedMoments(st, [first, last, ...tops])
  const undated = st.films - st.dated
  const wall = [...st.list].reverse()
  const open = (s: Screening) => () => onOpenFilm(s.id)
  const pick = (p: StatPick, y: number | 'all' = year) => () => onPick(p, y)
  /** one column of a chart: tappable when there are films in it */
  const col = (key: number, n: number, onClick: () => void, label: string, bar: React.ReactNode, cls = '') => (
    <button key={key} type="button" className={`bar-col${cls}`} disabled={!n} onClick={onClick} aria-label={`${label}: ${ts.nFilms(n)}`}>{bar}</button>
  )

  const picker = years.length > 0 && (
    <div className="year-pills" role="tablist" aria-label={ts.year}>
      {years.map((y) => <button key={y} type="button" role="tab" aria-selected={year === y} className={year === y ? 'on' : ''} onClick={() => setYear(y)}>{y}</button>)}
      {years.length > 1 && <button type="button" role="tab" aria-selected={all} className={all ? 'on' : ''} onClick={() => setYear('all')}>{ts.allTime}</button>}
    </div>
  )

  if (!st.films) {
    return (
      <div className="stack stats">
        {!theirs && <h1>{all ? ts.titleAll : ts.title}</h1>}
        {picker}
        <div className="card"><p className="muted stats-empty">{years.length && !all ? ts.emptyYear(year as number) : ts.empty}</p>{waiting > 0 && <span className="tile-note">{ts.waiting(waiting)}</span>}</div>
      </div>
    )
  }

  return (
    <div className="stack stats">
      {!theirs && <h1>{all ? ts.titleAll : ts.title}</h1>}
      {picker}

      <div className="tiles">
        <button type="button" className="tile" onClick={pick({ kind: 'films' })}>
          <b className="amber big">{st.films}</b><span>{ts.films}</span>
          {more !== null && <span className="tile-note">{ts.vsLast(more, (year as number) - 1)}</span>}
          {waiting > 0 && <span className="tile-note">{ts.waiting(waiting)}</span>}
        </button>
        <button type="button" className="tile" disabled={!st.cinemas} onClick={pick({ kind: 'cinemas' })}><b className="big">{st.cinemas}</b><span>{ts.cinemas}</span></button>
        <button type="button" className="tile" onClick={pick({ kind: 'hours' })}>
          <b className="big">{fmtHours(minutes)}</b><span>{ts.hoursReal}</span>
          {unknown > 0 && <span className="tile-note">{ts.noRuntime(unknown)}</span>}
        </button>
        <button type="button" className="tile" disabled={!st.rated} onClick={pick({ kind: 'rated' })}>
          <b className="big">{st.avgRating ? fmtDecimal(st.avgRating, t) : <span className="none">{ts.noRating}</span>}</b><span>{ts.avg}</span>
          {st.avgRating !== null && <span className="tile-note">{ts.ratedOf(st.rated, st.films)}</span>}
        </button>
      </div>

      <div className="card">
        <span className="label">{ts.moments}</span>
        {(first || last || best || others.length > 0) && <div className="moments">
          {first && <button type="button" className="moment" onClick={open(first)}><Poster title={first.title} year={first.year} src={first.poster} /><span><i>{ts.first}</i><b>{first.title}</b><small>{fmtDate(first.date, t)}</small></span></button>}
          {last && last !== first && <button type="button" className="moment" onClick={open(last)}><Poster title={last.title} year={last.year} src={last.poster} /><span><i>{ts.last}</i><b>{last.title}</b><small>{fmtDate(last.date, t)}</small></span></button>}
          {best && <button type="button" className="moment" onClick={open(best)}><Poster title={best.title} year={best.year} src={best.poster} /><span><i>{ts.best}</i><b>{best.title}</b><small className="amber">{stars(best.rating, t)}</small></span></button>}
          {others.map((s) => <button key={s.id} type="button" className="moment" onClick={open(s)}><Poster title={s.title} year={s.year} src={s.poster} /><span><i>{ts.seenIn(s.date)}</i><b>{s.title}</b>{s.rating ? <small className="amber">{stars(s.rating, t)}</small> : null}</span></button>)}
        </div>}
        {tops.length > 1 && <>
          <span className="moments-top">{ts.bests} <span className="amber">{stars(tops[0].rating, t)}</span></span>
          <div className="moments">
            {tops.map((s) => <button key={s.id} type="button" className="moment" onClick={open(s)}><Poster title={s.title} year={s.year} src={s.poster} /><span><b>{s.title}</b><small>{fmtDate(s.date, t)}</small></span></button>)}
          </div>
        </>}
        {(st.premieres > 0 || st.reReleases > 0 || st.rewatches > 0) && (
          <div className="chips">
            {st.premieres > 0 && <button type="button" className="chip" onClick={pick({ kind: 'premieres' })}>{ts.premieres(st.premieres)} ›</button>}
            {st.reReleases > 0 && <button type="button" className="chip" onClick={pick({ kind: 'reReleases' })}>{ts.reReleases(st.reReleases)} ›</button>}
            {st.rewatches > 0 && <button type="button" className="chip" onClick={pick({ kind: 'rewatches' })}>{ts.rewatches(st.rewatches)} ›</button>}
          </div>
        )}
      </div>

      {st.festivals.length > 0 && (
        <div className="card">
          <span className="label">{theirs ? t.friends.festivals : t.festival.yours}</span>
          {st.festivals.map((f) => (
            <button key={f.id} type="button" className="fest-row" onClick={() => onOpenFestival(f.id)}>
              <span><b>{festivalFullName(f.id)}</b><small>{f.years.length > 1 ? `${f.years.length} ${t.festival.editions(f.years.length)}: ` : ''}{f.years.join(', ')}</small></span>
              <span className="mono">{ts.nFilms(f.n)}</span>
            </button>
          ))}
        </div>
      )}

      {st.theaters.length > 0 && <div className="card">
        <span className="label">{ts.cinemasTitle}</span>
        {st.theaters.map((x, i) => (
          <button key={x.theater.id} type="button" className="trow" onClick={pick({ kind: 'theater', value: x.theater.id })}>
            <div><span>{x.theater.name}{i === 0 && st.theaters.length > 1 && <em className="badge">{ts.homeBadge}</em>}</span><span className="mono">{ts.nFilms(x.n)} ›</span></div>
            <div className="track"><i style={{ width: `${Math.round((x.n / maxT) * 100)}%` }} /></div>
          </button>
        ))}
      </div>}

      {friends && !theirs && st.together.length > 0 && <div className="card">
        <span className="label">{ts.together}</span>
        {st.together.map((x) => (
          <button key={x.id} type="button" className="trow" onClick={pick({ kind: 'friend', value: x.id })}>
            <div><span>@{companionsOf({ with: [x] }, friends)[0].name}</span><span className="mono">{ts.nFilms(x.n)} ›</span></div>
            <div className="track"><i style={{ width: `${Math.round((x.n / st.together[0].n) * 100)}%` }} /></div>
          </button>
        ))}
        {st.together.length > 1 && <div className="chips"><button type="button" className="chip" onClick={pick({ kind: 'together' })}>{ts.accompanied(st.accompanied, st.films)} ›</button></div>}
      </div>}

      {/* a year with no film whose day is known has nothing to show month by month */}
      {(all || st.dated > 0) && <div className="card">
        <span className="label">{all ? ts.perYear : ts.perMonth(year)}</span>
        <div className="bars">
          {bars.map((n, i) => col(i, n, all ? pick({ kind: 'films' }, asc[i]) : pick({ kind: 'month', value: i }), all ? String(asc[i]) : barLabels[i],
            <>
              <span>{n || ''}</span>
              <div className={`bar${n ? ' on' : ''}`} style={{ height: Math.max(3, Math.round((n / maxM) * 70)) }} />
              <span className={i === busiestI && bars.length > 1 ? 'hi' : ''}>{barLabels[i]}</span>
            </>, i > thisMonth ? ' future' : ''))}
        </div>
        {!all && undated > 0 && <span className="sub">{ts.yearOnly(undated)}</span>}
        {bars.length > 1 && bars[busiestI] > 0 && <span className="sub">{all ? ts.busiestYear : ts.busiest}: <b>{all ? asc[busiestI] : t.months[busiestI]}</b> · {ts.nFilms(bars[busiestI])}</span>}
      </div>}

      {st.dated > 0 && <div className="card">
        <span className="label">{ts.perWeekday}</span>
        <div className="bars short">
          {st.weekdays.map((n, i) => col(i, n, pick({ kind: 'weekday', value: i }), weekdayLabels[i],
            <>
              <span>{n || ''}</span>
              <div className={`bar${n === maxW && n ? ' on' : n ? ' mid' : ''}`} style={{ height: Math.max(3, Math.round((n / maxW) * 44)) }} />
              <span>{weekdayLabels[i]}</span>
            </>))}
        </div>
        {all && undated > 0 && <span className="sub">{ts.yearOnly(undated)}</span>}
      </div>}

      {st.formats.length > 0 && (
        <div className="card">
          <span className="label">{ts.how}</span>
          {st.formats.map((f) => (
            <button key={f.label} type="button" className="hbar wide" onClick={pick({ kind: 'format', value: f.label })}>
              <span>{t.formats[f.label as keyof typeof t.formats] ?? f.label}</span>
              <div><i style={{ width: `${Math.round((f.n / maxF) * 100)}%` }} /></div>
              <span className="mono">{f.n} ›</span>
            </button>
          ))}
        </div>
      )}

      {st.rated > 0 && (
        <div className="card">
          <span className="label">{ts.ratingsTitle}</span>
          <div className="rating-dist">
            {st.ratings.map((n, i) => col(i, n, pick({ kind: 'rating', value: i }), stars((i + 1) / 2, t), <><span>{n || ''}</span><div className={`bar${n ? ' on' : ''}`} style={{ height: Math.max(3, Math.round((n / maxR) * 44)) }} /></>))}
          </div>
          <div className="rating-axis"><span className="amber">★</span><span className="amber">★★★★★</span></div>
        </div>
      )}

      {topDirectors.length > 0 && (
        <div className="card">
          <span className="label">{ts.directors}</span>
          {topDirectors.map(([d, n]) => <button key={d} type="button" className="row-line" onClick={pick({ kind: 'director', value: d })}><span>{d}</span><span className="mono">{n} ›</span></button>)}
        </div>
      )}

      <div className="card">
        <button type="button" className="wall-head" onClick={toggleWall} aria-expanded={wallOpen}>
          <span className="label">{all ? ts.wallAll : ts.wall(year)} <span className="mono">{wall.length}</span></span>
          <span className="wall-toggle">{wallOpen ? ts.hide : ts.show}</span>
        </button>
        <Fold open={wallOpen}>{() => (
          <div className="poster-wall">
            {wall.map((s) => <button key={s.id} type="button" className="poster-btn" onClick={open(s)} aria-label={s.title}><Poster title={s.title} year={s.year} src={s.poster} /></button>)}
          </div>
        )}</Fold>
      </div>
    </div>
  )
}
