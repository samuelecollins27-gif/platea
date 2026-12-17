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
  return title
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => NUMBERS[w] ?? WORDS[w] ?? w)
    .join(' ')
}
