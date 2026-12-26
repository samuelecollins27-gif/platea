import { describe, expect, it, vi } from 'vitest'
import { pickTitled, titleIn } from './filmTitle'

const hit = (id: number, title: string, original_title: string, year: number) => ({ id, title, original_title, release_date: `${year}-05-01` })
/** TMDb answering each language's search with these results. */
const tmdb = (it: object[], en: object[], movie: object = {}) =>
  vi.fn(async (path: string, p: Record<string, string>) => (path === 'search/movie' ? { results: p.language === 'it-IT' ? it : en } : movie)) as never

describe('titleIn', () => {
  it('finds the Italian title of an English film', async () => {
    const get = tmdb([hit(1, 'Le ali della libertà', 'The Shawshank Redemption', 1994)], [])
    expect(await titleIn('it', { title: 'The Shawshank Redemption', year: 1994 }, get)).toBe('Le ali della libertà')
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('finds it for a film logged under its English title but shot in another language', async () => {
    const heron = [7, '君たちはどう生きるか', 2023] as const
    const get = tmdb([hit(8, 'Un altro film', 'Another', 2023), hit(heron[0], 'Il ragazzo e l’airone', heron[1], heron[2])], [hit(heron[0], 'The Boy and the Heron', heron[1], heron[2])])
    expect(await titleIn('it', { title: 'The Boy and the Heron', year: 2023 }, get)).toBe('Il ragazzo e l’airone')
  })
  it('asks for the film itself when the Italian search misses it', async () => {
    const get = tmdb([], [hit(7, 'The Great Beauty', 'La grande bellezza', 2013)], hit(7, 'La grande bellezza', 'La grande bellezza', 2013))
    expect(await titleIn('it', { title: 'The Great Beauty', year: 2013 }, get)).toBe('La grande bellezza')
  })
  it('gives the English title of a film logged in Italian', async () => {
    const film = ['Le ali della libertà', 'The Shawshank Redemption', 1994] as const
    const get = tmdb([hit(1, ...film)], [hit(1, film[1], film[1], film[2])])
    expect(await titleIn('en', { title: film[0], year: film[2] }, get)).toBe(film[1])
  })
  it('leaves the title alone when it is not certain which film it is', async () => {
    const other = [hit(2, 'Un film qualunque', 'Some Film', 2024)]
    expect(await titleIn('it', { title: 'Home Movie', year: 2024 }, tmdb(other, other))).toBeUndefined()
  })
  it('never shows a title in another script', async () => {
    const get = tmdb([hit(3, '霸王别姬', '霸王别姬', 1993)], [hit(3, 'Farewell My Concubine', '霸王别姬', 1993)])
    expect(await titleIn('it', { title: 'Farewell My Concubine', year: 1993 }, get)).toBeUndefined()
  })
})

it('pickTitled: the remake of the right year, the exact year first', () => {
  const hits = [hit(1, 'È nata una stella', 'A Star Is Born', 1976), hit(2, 'A Star Is Born', 'A Star Is Born', 2017), hit(3, 'A Star Is Born', 'A Star Is Born', 2018)]
  expect(pickTitled(hits, 'A Star Is Born', 2018)?.id).toBe(3)
  expect(pickTitled(hits, 'A Star Is Born', 1954)).toBeUndefined()
})
