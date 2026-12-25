import type { Plan } from '../lib/seats'

/**
 * Real plans copied by hand from the cinemas' own maps (Sam's screenshots, 2026-12-24), for halls
 * whose booking system can't be read by scripts/fetch-seatmaps.mjs, which writes only the files in seatmaps/.
 */
type Row = Plan['rows'][number]

/** A row with nothing in it: the cross aisle, or the start of the balcony when named. */
const AISLE: Row = ['', []]
const GALLERY: Row = ['galleria', []]

/** Rows of `n` seats, with an aisle after the first `half` from the left (0 = none), starting at column `from`. */
function rows(letters: string, n: number, half: number, { from = 1, rightToLeft = false } = {}): Row[] {
  return [...letters].map((l) => [l, Array.from({ length: n }, (_, i) => [from + i + (half && i >= half ? 1 : 0), rightToLeft ? n - i : i + 1])])
}

const technicolor = [...rows('ABCDEF', 24, 12, { rightToLeft: true }), AISLE, ...rows('GHILMNOP', 24, 12, { rightToLeft: true })]
  // the last two rows have no seat 1
  .map(([l, seats]): Row => [l, l === 'O' || l === 'P' ? seats.filter(([, num]) => num !== 1) : seats])

const rex = [...rows('ABCDEFGHI', 16, 8), AISLE, ...rows('LMNOPQRSTU', 16, 8), GALLERY, ...rows('JKWXY', 12, 6, { from: 3 })]
  // T16 and U16 stand apart, past the end of their rows
  .map(([l, seats]): Row => [l, l === 'T' || l === 'U' ? seats.map(([col, num]) => (num === 16 ? [18, num] : [col, num])) : seats])

export const HAND_PLANS: Record<string, Record<string, Plan>> = {
  multiastra: {
    technicolor: { name: 'Technicolor', cols: 25, rows: technicolor },
    astra: { name: 'Astra', cols: 15, rows: rows('ABCDEFGH', 15, 0, { rightToLeft: true }) },
    "d'essai": { name: "D'Essai", cols: 11, rows: rows('ABCDEFG', 11, 0, { rightToLeft: true }) },
  },
  rex: { '': { name: '', cols: 18, rows: rex } },
}
