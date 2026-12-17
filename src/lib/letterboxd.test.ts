import { describe, expect, it } from 'vitest'
import { parseCSV } from './csv'
import { importDiary, ImportError } from './letterboxd'
import { BRESCIA_THEATERS } from '../data/theaters'

const CSV = `\ufeffDate,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date
2026-11-02,Bugonia,2025,https://boxd.it/a1,4,,"cinema, sala-grande",2026-11-01
2026-11-05,Columbus,2017,https://boxd.it/a2,4.5,,home,2026-11-05
2026-11-09,Sentimental Value,2025,https://boxd.it/a3,5,,"cinema, cinema-eden",2026-11-08
2026-11-14,"Paris, Texas",1984,https://boxd.it/a4,5,Yes,"cinema, 35mm",2026-11-14
2026-11-20,Aftersun,2022,https://boxd.it/a5,4.5,,,2026-11-20
2026-12-06,Hamnet,2025,https://boxd.it/a7,,,"Cinema-Sociale",2026-12-05
2026-12-07,Cinematic Thing,2025,https://boxd.it/a8,3,,cinematic,2026-12-07
2026-12-08,Emoji One,2025,https://boxd.it/a9,4,,"📽️, friends",2026-12-08
2026-12-09,Emoji Two,2025,https://boxd.it/a10,4,,📽,2026-12-09
`

let n = 0
const id = () => `id${n++}`

describe('parseCSV', () => {
  it('handles quoted commas, escaped quotes and CRLF', () => {
    expect(parseCSV('a,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'he said "hi"']])
  })
})

describe('importDiary', () => {
  const r = importDiary(CSV, 'diary.csv', BRESCIA_THEATERS, [], id)

  it('keeps only entries tagged cinema, 📽️ (with or without variation selector) or cinema-<id>', () => {
    expect(r.kept.map((s) => s.title)).toEqual(['Bugonia', 'Sentimental Value', 'Paris, Texas', 'Hamnet', 'Emoji One', 'Emoji Two'])
    expect(r.total).toBe(9)
    expect(r.notCinema).toBe(3)
  })

  it('places films from cinema-<id> tags, case-insensitively', () => {
    expect(r.kept.find((s) => s.title === 'Sentimental Value')?.theaterId).toBe('eden')
    expect(r.kept.find((s) => s.title === 'Hamnet')?.theaterId).toBe('sociale')
    expect(r.kept.find((s) => s.title === 'Bugonia')?.theaterId).toBeNull()
    expect(r.autoPlaced).toBe(2)
  })

  it('uses the watched date, rating, rewatch and format tags', () => {
    const paris = r.kept.find((s) => s.title === 'Paris, Texas')!
    expect(paris).toMatchObject({ date: '2026-11-14', rating: 5, rewatch: true, format: '35mm', year: 1984 })
    expect(r.kept[0].date).toBe('2026-11-01')
    expect(r.kept.find((s) => s.title === 'Hamnet')?.rating).toBeUndefined()
  })

  it('skips entries already imported', () => {
    const again = importDiary(CSV, 'diary.csv', BRESCIA_THEATERS, r.kept, id)
    expect(again.kept).toHaveLength(0)
    expect(again.duplicates).toBe(6)
  })

  it('rejects files without a Tags column', () => {
    expect(() => importDiary('Date,Name,Year\n2026-01-01,X,2020', 'watched.csv', [], [], id)).toThrow(ImportError)
  })
})
