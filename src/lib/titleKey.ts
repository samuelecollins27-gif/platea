/** Number words in Italian and English, so "Parte tre", "Part Three" and "Part 3" agree. */
const NUMBERS: Record<string, string> = {
  uno: '1', one: '1', i: '1', due: '2', two: '2', ii: '2', tre: '3', three: '3', iii: '3', quattro: '4', four: '4', iv: '4',
  cinque: '5', five: '5', v: '5', sei: '6', six: '6', vi: '6', sette: '7', seven: '7', vii: '7', otto: '8', eight: '8', viii: '8',
}
const WORDS: Record<string, string> = { parte: 'part', capitolo: 'chapter', episodio: 'episode', il: 'the', la: 'the', lo: 'the', e: 'and' }

/**
 * A loose key for matching a film title across sources: the cinema's "DUNE PARTE TRE" and
 * Letterboxd's "Dune: Part Three" both become "dune part 3".
 */
export function titleKey(title: string): string {
  let key = keys.get(title)
  if (key === undefined) keys.set(title, (key = makeKey(title)))
  return key
}
/** a search compares every film found with the whole diary, at every letter typed */
const keys = new Map<string, string>()

function makeKey(title: string): string {
  const key = title
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => NUMBERS[w] ?? WORDS[w] ?? w)
    .join(' ')
  // nothing left of a title in another script (千と千尋…): it stands as written, or all of them would be one film
  return key || title.trim().toLowerCase()
}

/**
 * True when two titles name the same film: same key, or one title's words all appear in the
 * other ("Dune Parte Tre" ~ "Dune: Part Three – Messiah") with the same numbers, so Part Two ≠ Part Three.
 */
export function sameFilm(a: string, b: string): boolean {
  const ka = titleKey(a), kb = titleKey(b)
  if (ka === kb) return true
  const wa = ka.split(' ').filter((w) => w !== 'the'), wb = kb.split(' ').filter((w) => w !== 'the')
  const nums = (w: string[]) => w.filter((x) => /^\d+$/.test(x)).sort().join(',')
  if (nums(wa) !== nums(wb)) return false
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa]
  return short.length >= 2 && short.every((w) => long.includes(w))
}

/** True when a Wikipedia article's title is this film's title, whatever "(2023 film)" follows it. */
export const sameTitle = (article: string, title: string) => titleKey(article.replace(/\s*\([^)]*\)\s*$/, '')) === titleKey(title)

/** What a film is recognised by from one import to the next: its Letterboxd entry, else title and day. */
export function screeningKey(s: { title: string; date: string; letterboxdUri?: string }): string {
  return s.letterboxdUri ? s.letterboxdUri : `${s.title.toLowerCase()}|${s.date}`
}
