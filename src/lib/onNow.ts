import { useMemo } from 'react'
import type { Theater } from '../types'
import { todayISO } from './format'
import { filmsByCinema, km, type NearCinema, type NowFilm } from './nowShowing'
import { usePosition } from './position'

export type OnNow = (NearCinema & { films: NowFilm[] })[]

/**
 * The films on now, cinema by cinema from the nearest to the phone or, until its position is known, to `home`.
 * On now: with a show in the next seven days, not the opera on sale for spring (the search finds that too).
 * And in Italy: Castlebar only for who is over there.
 */
export function useOnNow(films: NowFilm[], theaters: Theater[], home: Theater): OnNow {
  const { from } = usePosition()
  return useMemo(() => {
    const here = from ?? home
    return filmsByCinema(films, theaters.filter((x) => !x.area.endsWith('Irlanda') || km(here, x) < 300), here, todayISO(-6))
  }, [films, theaters, home, from])
}
