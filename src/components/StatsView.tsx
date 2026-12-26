import { safeSet } from '../lib/storage'
import { useEffect, useState, type ReactNode } from 'react'
import { useKept } from '../lib/kept'
import type { Screening, Theater } from '../types'
import type { Friend } from '../lib/friends'
import { companionsOf } from '../lib/together'
import { type StatPick, isCounted, longestFilm, overLastYear, topRated, undatedMoments, yearStats } from '../lib/stats'
import { lookingUp, useFilmFacts } from '../lib/filmInfo'
import { fmtDate, fmtDecimal, fmtLong, stars, useI18n } from '../i18n'
import { festivalFullName, isPlaced } from '../lib/festivals'
import { useFilmName } from '../lib/filmTitle'
import { Poster } from './Poster'
import { bold } from './bold'
import { Fold } from './Fold'
import { MonthPosters } from './MonthPosters'
import { Shelf } from './Shelf'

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
  const name = useFilmName()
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

  const [allCinemas, setAllCinemas] = useKept('statCinemas', () => false)

  const asc = [...years].sort((a, b) => a - b)
  const perYear = asc.map((y) => counted.filter((s) => s.date.startsWith(String(y))).length)
  const maxY = Math.max(1, ...perYear)
  const busiest = Math.max(...(all ? perYear : st.months))
  const busiestAt = (all ? perYear : st.months).indexOf(busiest)
  const maxW = Math.max(1, ...st.weekdays)
  const maxR = Math.max(1, ...st.ratings)
  const weekdayLabels = [...t.weekdays.slice(1), t.weekdays[0]]
  const tops = topRated(st.list)
  const { first, last } = st
  const longest = longestFilm(st.list, info)
  const moments: { film: Screening; what: string; note?: string }[] = [
    ...(first ? [{ film: first, what: ts.first, note: fmtDate(first.date, t) }] : []),
    ...(last && last !== first ? [{ film: last, what: ts.last, note: fmtDate(last.date, t) }] : []),
    ...(longest ? [{ film: longest.film, what: ts.longest, note: fmtLong(longest.minutes, t) }] : []),
  ]
  for (const film of undatedMoments(st, [first, last, longest?.film, ...tops]).slice(0, Math.max(0, 3 - moments.length))) moments.push({ film, what: ts.seenIn(film.date) })
  const undated = st.films - st.dated
  const wall = [...st.list].reverse()
  const open = (s: Screening) => () => onOpenFilm(s.id)
  const pick = (p: StatPick) => () => onPick(p, year)

  const label = (y: number | 'all') => (y === 'all' ? ts.allTime : String(y))
  const choices: (number | 'all')[] = years.length > 1 ? [...years, 'all'] : years
  // on the phone the year is the page's title, and a tap on it opens the phone's own picker; on the computer the years are in a row
  const Title = theirs ? 'div' : 'h1'
  const picker = (
    <div className={theirs ? 'year-head' : 'year-head page-head'}>
      <Title className="year-now">
        {label(year)}
        {choices.length > 1 && (
          <>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
            <select aria-label={ts.year} value={year} onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
              {choices.map((y) => <option key={y} value={y}>{label(y)}</option>)}
            </select>
          </>
        )}
      </Title>
    </div>
  )
  const pills = !theirs && choices.length > 1 && (
    <div className="year-pills wide-only" role="group" aria-label={ts.year}>
      {choices.map((y) => <button key={y} type="button" aria-pressed={year === y} className={year === y ? 'on' : ''} onClick={() => setYear(y)}>{label(y)}</button>)}
    </div>
  )

  if (!st.films) {
    return (
      <>
        {picker}
        <div className="stats">
          {pills}
          <p className="stats-empty">{years.length && !all ? ts.emptyYear(year as number) : ts.empty}</p>
          {waiting > 0 && <p className="sub">{ts.waiting(waiting)}</p>}
        </div>
      </>
    )
  }

  const FEW = 8
  const cinemas = allCinemas || st.theaters.length <= FEW + 1 ? st.theaters : st.theaters.slice(0, FEW)
  const notes = [
    more !== null && ts.vsLast(more, (year as number) - 1),
    st.avgRating !== null && ts.avg(fmtDecimal(st.avgRating, t), st.rated === st.films ? 0 : st.rated),
    unknown > 0 && ts.noRuntime(unknown),
    waiting > 0 && ts.waiting(waiting),
  ].filter(Boolean)
  const line = (key: string, text: ReactNode, n: number, p: StatPick, sign = false) => (
    <button key={key} type="button" className="line" onClick={pick(p)}><span className={sign ? 'sign' : undefined}>{text}</span><b>{n}</b></button>
  )

  return (
    <>
      {picker}
      <div className="stats">
        {pills}
        <div className="stats-cols">
          <div className="stats-side">
            <section className="stats-said">
              <p className="said">{bold(ts.said(st.films, st.cinemas, minutes ? fmtLong(minutes, t) : ''))}</p>
              {notes.length > 0 && <p className="sub">{notes.join(' ')}</p>}
            </section>

            {st.theaters.length > 0 && (
              <section className="stats-cinemas">
                <h2>{ts.cinemasTitle}</h2>
                {cinemas.map((x) => line(x.theater.id, x.theater.name, x.n, { kind: 'theater', value: x.theater.id }, true))}
                {cinemas.length < st.theaters.length && <button type="button" className="link more" onClick={() => setAllCinemas(true)}>{t.home.moreCinemas(st.theaters.length - cinemas.length)}</button>}
              </section>
            )}

            {st.festivals.length > 0 && (
              <section>
                <h2>{theirs ? t.friends.festivals : t.festival.yours}</h2>
                {st.festivals.map((f) => <button key={f.id} type="button" className="line" onClick={() => onOpenFestival(f.id)}><span>{festivalFullName(f.id)}<small>{f.years.join(', ')}</small></span><b>{f.n}</b></button>)}
              </section>
            )}

            {friends && !theirs && st.together.length > 0 && (
              <section>
                <h2>{ts.together}</h2>
                {st.together.map((x) => line(x.id, `@${companionsOf({ with: [x] }, friends)[0].name}`, x.n, { kind: 'friend', value: x.id }))}
                {st.together.length > 1 && <p className="sub">{ts.accompanied(st.accompanied, st.films)}</p>}
              </section>
            )}

            {(st.formats.length > 0 || st.premieres > 0 || st.reReleases > 0 || st.rewatches > 0) && (
              <section>
                <h2>{ts.how}</h2>
                {st.formats.map((f) => line(f.label, t.formats[f.label as keyof typeof t.formats] ?? f.label, f.n, { kind: 'format', value: f.label }))}
                {st.premieres > 0 && line('premieres', ts.picked.premieres, st.premieres, { kind: 'premieres' })}
                {st.reReleases > 0 && line('reReleases', ts.picked.reReleases, st.reReleases, { kind: 'reReleases' })}
                {st.rewatches > 0 && line('rewatches', ts.picked.rewatches, st.rewatches, { kind: 'rewatches' })}
              </section>
            )}

            {topDirectors.length > 0 && <section><h2>{ts.directors}</h2>{topDirectors.map(([d, n]) => line(d, d, n, { kind: 'director', value: d }))}</section>}
          </div>

          <div className="stats-main">
            {/* a year with no film whose day is known has nothing to show month by month */}
            {(all || st.dated > 0) && (
              <section className="stats-months">
                {all ? (
                  <div className="columns years">
                    {perYear.map((n, i) => <div key={asc[i]}><span>{n || ''}</span><i style={{ height: Math.max(2, Math.round((n / maxY) * 120)) }} /><small>{asc.length > 8 ? `’${String(asc[i]).slice(2)}` : asc[i]}</small></div>)}
                  </div>
                ) : <MonthPosters films={st.list} />}
                {(all ? asc.length > 1 : st.dated > 1) && <p className="sub">{all ? ts.busiestYear(String(asc[busiestAt]), busiest) : ts.busiest(t.monthNames[busiestAt], busiest)}{!all && undated > 0 && ` ${ts.yearOnly(undated)}`}</p>}
              </section>
            )}

            {tops.length > 0 && (
              <section className="stats-tops">
                <h2>{tops.length === 1 ? ts.best : ts.bests} <small className="st">{stars(tops[0].rating, t)}</small></h2>
                <Shelf key={year} id={`tops-${year}`} films={tops} big onOpen={onOpenFilm} />
              </section>
            )}

            {moments.length > 0 && (
              <section className="stats-moments">
                <h2>{ts.moments}</h2>
                <div className="moments">
                  {moments.map((m) => (
                    <button key={m.what + m.film.id} type="button" className="moment" onClick={open(m.film)}>
                      <Poster title={m.film.title} year={m.film.year} src={m.film.poster} />
                      <span><small>{m.what}</small><b>{name(m.film)}</b>{m.note && <small>{m.note}</small>}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {st.rated > 0 && (
              <section>
                <h2>{ts.ratingsTitle}</h2>
                <div className="columns ratings">
                  {st.ratings.map((n, i) => (
                    <button key={i} type="button" disabled={!n} onClick={pick({ kind: 'rating', value: i })} aria-label={`${ts.picked.rating((i + 1) / 2)}: ${ts.nFilms(n)}`}>
                      <span>{n || ''}</span><i style={{ height: Math.max(2, Math.round((n / maxR) * 72)) }} /><small>{i % 2 ? `${(i + 1) / 2}★` : '½'}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {st.dated > 0 && (
              <section>
                <h2>{ts.perWeekday}</h2>
                <div className="columns days">
                  {st.weekdays.map((n, i) => <div key={i} className={n === maxW ? 'most' : ''}><span>{n || ''}</span><i style={{ height: Math.max(2, Math.round((n / maxW) * 56)) }} /><small>{weekdayLabels[i]}</small></div>)}
                </div>
                {all && undated > 0 && <p className="sub">{ts.yearOnly(undated)}</p>}
              </section>
            )}
          </div>
        </div>

        <section className="stats-wall">
          <button type="button" className="wall-head" onClick={toggleWall} aria-expanded={wallOpen}>
            <h2>{all ? ts.wallAll : ts.wall(year)} <small>{wall.length}</small></h2>
            <span className="wall-toggle">{wallOpen ? ts.hide : ts.show}</span>
          </button>
          <Fold open={wallOpen}>{() => (
            <div className="poster-wall">
              {wall.map((s) => <button key={s.id} type="button" className="poster-btn" onClick={open(s)} aria-label={name(s)}><Poster title={s.title} year={s.year} src={s.poster} /></button>)}
            </div>
          )}</Fold>
        </section>
      </div>
    </>
  )
}
