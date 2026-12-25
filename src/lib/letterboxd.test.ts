import { describe, expect, it } from 'vitest'
import { parseCSV } from './csv'
import { adoptTranslated, importDiary, ImportError, pickDiary, placeFromTags, resolveCinema } from './letterboxd'
import { ALL_THEATERS } from '../data/theaters'
import { BRESCIA_THEATERS } from '../data/theaters'
import type { Screening } from '../types'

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

describe('emoji + cinema name tags (📽️ oz)', () => {
  const SAM = `Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date
2026-01-02,One,2025,https://boxd.it/b1,4,,"📽️ oz, with friends",2026-01-02
2026-01-03,Two,2025,https://boxd.it/b2,4,,"📽️ moretto, o.v.",2026-01-03
2026-01-04,Three,2025,https://boxd.it/b3,4,,"📽️ mo.ca",2026-01-04
2026-01-05,Four,2025,https://boxd.it/b4,4,,"📽️ eden",2026-01-05
2026-01-06,Five,2025,https://boxd.it/b5,4,,"📽️ arcadia",2026-01-06
2026-01-07,Six,2025,https://boxd.it/b6,4,,"📽️, 📽️ sociale",2026-01-07
`
  const r = importDiary(SAM, 'diary.csv', BRESCIA_THEATERS, [], id)
  it('keeps them and places each in its cinema', () => {
    expect(r.kept.map((s) => s.theaterId)).toEqual(['oz', 'moretto', 'moca', 'eden', 'arcadia', 'sociale'])
    expect(r.kept[1].vo).toBe(true)
    expect(r.kept[0].vo).toBeUndefined()
    expect(r.unknownCinemas).toEqual([])
  })
  it('places films imported earlier without a cinema', () => {
    const before = r.kept.map((s) => ({ ...s, theaterId: null }))
    const again = importDiary(SAM, 'diary.csv', BRESCIA_THEATERS, before, id)
    expect(again.kept).toHaveLength(0)
    expect(again.placements.map((p) => p.theaterId)).toEqual(['oz', 'moretto', 'moca', 'eden', 'arcadia', 'sociale'])
  })
  it('marks VO on films imported before o.v. was read, and keeps IMAX with it', () => {
    const before = r.kept.map((s) => ({ ...s, vo: undefined, tags: undefined }))
    const again = importDiary(SAM, 'diary.csv', BRESCIA_THEATERS, before, id)
    const two = again.updates.find((u) => u.id === before[1].id)
    expect(two?.patch).toMatchObject({ vo: true, tags: ['📽 moretto', 'o.v.'] })
    expect(again.updates.filter((u) => u.patch.vo)).toHaveLength(1)
    const imax = importDiary('Name,Year,Tags,Watched Date\nX,2025,"📽️ oz, imax, o.v.",2026-01-02', 'd.csv', BRESCIA_THEATERS, [], id)
    expect(imax.kept[0]).toMatchObject({ format: 'IMAX', vo: true })
  })
})

describe('correct cinema and only logged screenings', () => {
  const HEAD = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n'
  it('reads the real diary, not deleted/ or orphaned/', () => {
    expect(pickDiary(['deleted/diary.csv', 'orphaned/diary.csv', 'diary.csv', 'watched.csv'])).toBe('diary.csv')
    expect(pickDiary(['deleted/diary.csv'])).toBeUndefined()
  })
  it('skips rows without a watched date', () => {
    const r = importDiary(HEAD + '2026-12-01,No Date,2025,https://boxd.it/n1,,,📽️,\n', 'diary.csv', BRESCIA_THEATERS, [], id)
    expect(r.kept).toHaveLength(0)
    expect(r.notLogged).toBe(1)
  })
  it('moves a film to the cinema its tag names and drops imports no longer in the diary', () => {
    const first = importDiary(HEAD + '2026-12-01,A,2025,https://boxd.it/m1,,,📽️ oz,2026-12-01\n2026-12-02,B,2025,https://boxd.it/m2,,,📽️,2026-12-02\n', 'diary.csv', BRESCIA_THEATERS, [], id)
    // tagged moretto at the first import, retagged oz since
    const wrong = first.kept.map((s) => (s.title === 'A' ? { ...s, theaterId: 'moretto', tags: ['📽 moretto'] } : s))
    const again = importDiary(HEAD + '2026-12-01,A,2025,https://boxd.it/m1,,,📽️ oz,2026-12-01\n', 'diary.csv', BRESCIA_THEATERS, wrong, id)
    expect(again.updates.find((u) => u.id === wrong[0].id)?.patch.theaterId).toBe('oz')
    expect(again.stale).toEqual([wrong[1].id])
    expect(importDiary(HEAD + '2026-12-01,A,2025,https://boxd.it/m1,,,📽️ oz,2026-12-01\n', 'part.csv', BRESCIA_THEATERS, wrong, id, false).stale).toEqual([])
  })
  it('places the Castlebar cinema by its town or its name', () => {
    for (const tag of ['castlebar', 'mayo movie world', '📽️ castlebar', '📽️ mayo'])
      expect(importDiary(HEAD + `2026-12-01,A,2025,https://boxd.it/m1,,,${tag},2026-12-01\n`, 'diary.csv', BRESCIA_THEATERS, [], id).kept[0]?.theaterId).toBe('mayomovieworld')
  })
  it('prefers the Brescia cinemas over same-named ones elsewhere', () => {
    for (const [tag, want] of [['eden', 'eden'], ['nuovo eden', 'eden'], ['cinema moretto', 'moretto'], ['sociale', 'sociale'], ['santa giulia', 'santagiulia'], ['sereno', 'sereno'], ['oz', 'oz'], ['wiz', 'wiz'], ['multisala wiz', 'wiz']]) {
      expect(resolveCinema(tag, ALL_THEATERS)).toBe(want)
    }
  })
})

describe('bare cinema name tags', () => {
  const HEAD = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n'
  it('imports and places films tagged with just the cinema name', () => {
    const r = importDiary(HEAD + '2026-12-01,A,2025,https://boxd.it/p1,,,"eden, o.v.",2026-12-01\n2026-12-02,B,2025,https://boxd.it/p2,,,Nuovo Eden,2026-12-02\n2026-12-03,C,2025,https://boxd.it/p3,,,"home, arena",2026-12-03\n', 'diary.csv', ALL_THEATERS, [], id)
    expect(r.kept.map((s) => [s.title, s.theaterId])).toEqual([['A', 'eden'], ['B', 'eden']])
    expect(r.notCinema).toBe(1)
  })
})

describe('tags added on Letterboxd after the import', () => {
  it('keeps new tags and adds new projections without a second copy', () => {
    const first = importDiary('Name,Year,Tags,Watched Date\nY,2025,"📽️ oz, imax",2026-01-02', 'd.csv', BRESCIA_THEATERS, [], id).kept
    const again = importDiary('Name,Year,Tags,Watched Date\nY,2025,"📽️ oz, imax, 3d",2026-01-02', 'd.csv', BRESCIA_THEATERS, first, id)
    expect(again.kept).toHaveLength(0)
    expect(again.updates[0].patch.tags).toContain('3d')
    const edited = [{ ...first[0], projections: ['IMAX' as const] }]
    const third = importDiary('Name,Year,Tags,Watched Date\nY,2025,"📽️ oz, imax, 3d",2026-01-02', 'd.csv', BRESCIA_THEATERS, edited, id)
    expect(third.updates[0].patch).toMatchObject({ projections: ['IMAX', '3D'], format: 'IMAX' })
  })
})

describe('importing over films already in the diary', () => {
  const HEAD = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n'
  const row = (o: { title?: string; rating?: string; tags?: string; date?: string } = {}) =>
    `${HEAD}2026-12-01,${o.title ?? 'Dune: Part Three'},2026,https://boxd.it/r1,${o.rating ?? '4'},,"${o.tags ?? '📽️ oz, o.v.'}",${o.date ?? '2026-12-18'}\n`
  const run = (csv: string, have: Screening[]) => importDiary(csv, 'diary.csv', BRESCIA_THEATERS, have, id)
  const imported = run(row(), []).kept[0]
  const patchOf = (csv: string, s: Screening) => run(csv, [s]).updates.find((u) => u.id === s.id)?.patch ?? {}
  const manual: Screening = { id: 'hand', title: 'Dune - Parte Tre', date: '2026-12-18', theaterId: 'moretto', rating: 5, format: 'Digital', projections: [], vo: false, source: 'manual' }

  it('links a film logged by hand instead of adding a second one', () => {
    const r = run(row(), [manual])
    expect(r.kept).toHaveLength(0)
    expect(r.stale).toEqual([])
    const after = { ...manual, ...r.updates[0].patch }
    expect(after).toMatchObject({ letterboxdUri: 'https://boxd.it/r1', theaterId: 'moretto', rating: 5, vo: false, source: 'manual' })
    const again = run(row(), [after])
    expect([again.kept.length, again.updates.length, again.stale.length]).toEqual([0, 0, 0])
  })
  it('fills in what the hand-logged film was missing', () => {
    const patch = run(row(), [{ ...manual, theaterId: null, rating: undefined }]).updates[0].patch
    expect(patch).toMatchObject({ theaterId: 'oz', rating: 4, year: 2026 })
  })
  it('takes a première from its tag, also when added later', () => {
    const csv = row({ tags: '📽️ oz, o.v., Première' })
    expect(run(csv, []).kept[0].premiere).toBe(true)
    expect(patchOf(csv, imported).premiere).toBe(true)
    expect(patchOf(row(), { ...imported, premiere: true }).premiere).toBeUndefined()
  })
  it('takes a rewatch from Letterboxd unless it was switched off by hand', () => {
    const csv = row().replace(',4,,', ',4,Yes,')
    expect(run(csv, [manual]).updates[0].patch.rewatch).toBe(true)
    expect(run(csv, [{ ...manual, rewatch: false }]).updates[0].patch.rewatch).toBeUndefined()
  })
  it('gives the exact day to a film logged with only the year', () => {
    const r = run(row(), [{ ...manual, date: '2026', theaterId: 'oz' }])
    expect(r.kept).toHaveLength(0)
    expect(r.updates[0]).toMatchObject({ id: 'hand', patch: { date: '2026-12-18' } })
  })
  it('does not link a film with only the year to another year, another cinema, or in place of the exact day', () => {
    expect(run(row(), [{ ...manual, date: '2025', theaterId: 'oz' }]).kept).toHaveLength(1)
    expect(run(row(), [{ ...manual, date: '2026' }]).kept).toHaveLength(1)
    expect(run(row(), [{ ...manual, id: 'y', date: '2026', theaterId: 'oz' }, manual]).updates.map((u) => u.id)).toEqual(['hand'])
  })
  it('keeps two different films seen on the same day', () => {
    expect(run(row(), [{ ...manual, title: 'Bugonia' }]).kept).toHaveLength(1)
  })
  it('links a film logged by hand with its Italian title once the two are known to be the same', async () => {
    const mine = { ...manual, title: 'Storie Parallele' }
    const r = run(row({ title: 'Parallel Tales' }), [mine])
    const linked = await adoptTranslated(r, [mine], async () => true)
    expect(linked.kept).toHaveLength(0)
    expect(linked.updates[0]).toMatchObject({ id: 'hand', patch: { letterboxdUri: 'https://boxd.it/r1' } })
    expect((await adoptTranslated(r, [mine], async () => false)).kept).toHaveLength(1)
  })
  it('does not undo a cinema or a VO changed by hand', () => {
    const patch = patchOf(row(), { ...imported, theaterId: 'eden', vo: false, projections: [] })
    expect(patch).not.toHaveProperty('theaterId')
    expect(patch).not.toHaveProperty('vo')
  })
  it('follows a rating or date changed on Letterboxd', () => {
    expect(patchOf(row({ rating: '4.5', date: '2026-12-19' }), imported)).toMatchObject({ rating: 4.5, date: '2026-12-19' })
  })
  it('keeps a rating changed by hand while Letterboxd stays the same', () => {
    expect(patchOf(row(), { ...imported, rating: 2 })).toEqual({})
  })
  it('for films imported before ratings were remembered, follows the file unless edited by hand', () => {
    const old = { ...imported, lb: undefined }
    expect(patchOf(row({ rating: '3' }), old).rating).toBe(3)
    expect(patchOf(row({ rating: '3' }), { ...old, projections: [] })).not.toHaveProperty('rating')
  })
  it('follows a VO tag removed on Letterboxd', () => {
    expect(patchOf(row({ tags: '📽️ oz' }), imported).vo).toBe(false)
  })
  it('counts only films that really changed', () => {
    expect(run(row(), [{ ...imported, lb: undefined }]).changed).toBe(0)
    expect(run(row({ rating: '3' }), [imported]).changed).toBe(1)
  })
})

describe('a cinema taken off by hand', () => {
  const csv = (tags: string) => `Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-01-02,Dune,2021,https://boxd.it/x,4,No,"${tags}",2026-01-01\n`
  const film: Screening = { id: 'a', title: 'Dune', year: 2021, date: '2026-01-01', theaterId: '', format: 'Digital', source: 'letterboxd', letterboxdUri: 'https://boxd.it/x', tags: ['📽 oz'] }
  it('is not put back by the saved tags, nor by importing the same tags again', () => {
    expect(placeFromTags([film], ALL_THEATERS)).toEqual([])
    expect(placeFromTags([{ ...film, theaterId: null }], ALL_THEATERS)).toEqual([{ id: 'a', theaterId: 'oz' }])
    expect(importDiary(csv('📽️ oz'), 'diary.csv', ALL_THEATERS, [film]).placements).toEqual([])
  })
  it('follows a new cinema tag', () => {
    expect(importDiary(csv('📽️ moretto'), 'diary.csv', ALL_THEATERS, [film]).placements[0].theaterId).toBe('moretto')
  })
})

it('leaves out the films taken out by hand, and says which', () => {
  const csv = `Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-01-02,Dune,2021,https://boxd.it/x,4,No,"📽️ oz",2026-01-01\n2026-01-03,Anora,2024,https://boxd.it/y,4,No,"📽️ oz",2026-01-02\n`
  const r = importDiary(csv, 'diary.csv', ALL_THEATERS, [], undefined, true, new Set(['https://boxd.it/x']))
  expect(r.kept.map((s) => s.title)).toEqual(['Anora'])
  expect(r.removed.map((s) => s.title)).toEqual(['Dune'])
  expect(r.autoPlaced).toBe(1)
})
