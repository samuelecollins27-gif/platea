import type { Theater } from '../types'
import { keyFestival } from './festivals'
import { km, type Point } from './nowShowing'

/** What the map shows before it is touched: you and the cinemas around, the ones you go to most, or all of Italy. */
export interface MapStart { kind: 'near' | 'yours' | 'italy'; /** the map is fitted around these */ points: Point[] }

const ITALY: Point[] = [{ lat: 36.6, lon: 6.7 }, { lat: 47.1, lon: 18.5 }]
/** cinemas this close belong to the same outing, in km */
const AROUND = 20

export function mapStart(theaters: Theater[], counts: Map<string, number>, from: Point | null): MapStart {
  if (from) {
    const near = theaters.filter((x) => !x.closed && !keyFestival(x.id)).map((x) => ({ x, far: km(from, x) })).sort((a, b) => a.far - b.far)
    if (near.length) {
      const first = near[0].far
      const shown = near.slice(0, 3).filter((c) => c.far <= Math.max(first * 2, 5)).map(({ x }) => ({ lat: x.lat, lon: x.lon }))
      // you in the middle, unless the nearest cinema is so far that half the map would be wasted
      const mirrored = first > 40 ? [] : shown.map((p) => ({ lat: 2 * from.lat - p.lat, lon: 2 * from.lon - p.lon }))
      return { kind: 'near', points: [from, ...shown, ...mirrored] }
    }
    return { kind: 'near', points: [from] }
  }
  // the places with the most films around them: one trip to a far cinema doesn't pull the map away
  const been = theaters.filter((x) => counts.get(x.id))
  let best: Theater[] = [], most = 0
  for (const x of been) {
    const group = been.filter((o) => km(x, o) <= AROUND)
    const films = group.reduce((sum, o) => sum + counts.get(o.id)!, 0)
    if (films > most) { best = group; most = films }
  }
  return best.length ? { kind: 'yours', points: best.map(({ lat, lon }) => ({ lat, lon })) } : { kind: 'italy', points: ITALY }
}
