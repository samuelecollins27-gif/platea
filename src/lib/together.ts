import { useEffect, useMemo, useState } from 'react'
import type { Companion, Screening } from '../types'
import { filmId, knownSame } from './filmId'
import { sameFilm } from './titleKey'

type Known = { id: string; username: string; accepted: boolean }

/** The friends a film was seen with, under the username they have now; one no longer a friend keeps the name saved with the film. */
export function companionsOf(s: Pick<Screening, 'with'>, friends: Known[]): (Companion & { friend: boolean })[] {
  return (s.with ?? []).map((c) => {
    const f = friends.find((x) => x.id === c.id && x.accepted)
    return { id: c.id, name: f?.username ?? c.name, friend: !!f }
  })
}

/** Who can be tagged on a film: your friends, plus whoever is already on it (even if the list hasn't loaded). */
export function taggable(tagged: Companion[], friends: Known[]): Companion[] {
  const list = friends.filter((f) => f.accepted).map((f) => ({ id: f.id, name: f.username }))
  return [...list, ...tagged.filter((c) => !list.some((f) => f.id === c.id))]
}

export function toggleCompanion(tagged: Companion[], c: Companion): Companion[] {
  return tagged.some((x) => x.id === c.id) ? tagged.filter((x) => x.id !== c.id) : [...tagged, c]
}

/** A film in a friend's diary that carries your tag. */
export interface TheirTag { friendId: string; film: Screening }
type Same = (a: Screening, b: Screening) => boolean

const same: Same = (a, b) => (sameFilm(a.title, b.title) && (!a.year || !b.year || Math.abs(a.year - b.year) <= 1)) || knownSame(a, b)
/** The same day, or the same year when one of the two only remembers that. */
const sameDay = (a: string, b: string) => !!a && !!b && (a.startsWith(b) || b.startsWith(a))

/** Your own screening of the film a friend tagged you on: the one already marked with them, else the exact day, else the year. */
function mineOf(mine: Screening[], { friendId, film }: TheirTag, alike: Same): Screening | undefined {
  const hits = mine.filter((s) => sameDay(s.date, film.date) && alike(s, film))
  return hits.find((s) => s.with?.some((c) => c.id === friendId)) ?? hits.find((s) => s.date === film.date) ?? hits[0]
}

/**
 * Your screenings, also marked with the friends who tagged you on the same one in their diary, so
 * that one tag is enough for both. Only for showing: these marks are never saved in your diary.
 */
export function withTheirTags(mine: Screening[], tags: TheirTag[], friends: Known[], alike: Same = same): Screening[] {
  const add = new Map<string, Companion[]>()
  for (const tag of tags) {
    const f = friends.find((x) => x.id === tag.friendId && x.accepted)
    const s = f && mineOf(mine, tag, alike)
    if (!s) continue
    const now = [...(s.with ?? []), ...(add.get(s.id) ?? [])]
    if (!now.some((c) => c.id === f.id)) add.set(s.id, [...(add.get(s.id) ?? []), { id: f.id, name: f.username }])
  }
  return add.size ? mine.map((s) => (add.has(s.id) ? { ...s, with: [...(s.with ?? []), ...add.get(s.id)!] } : s)) : mine
}

/** Every film seen with a friend, latest first: yours, plus those only in their diary (`theirs`). `mine` comes from withTheirTags. */
export function filmsWith(friendId: string, mine: Screening[], tags: TheirTag[], alike: Same = same): { film: Screening; theirs: boolean }[] {
  return [
    ...mine.filter((s) => s.with?.some((c) => c.id === friendId)).map((film) => ({ film, theirs: false })),
    ...tags.filter((x) => x.friendId === friendId && !mineOf(mine, x, alike)).map(({ film }) => ({ film, theirs: true })),
  ].sort((a, b) => b.film.date.localeCompare(a.film.date))
}

/** withTheirTags, asking TMDb about films of the same day whose titles differ (one of you may have it in English). */
export function useShared(mine: Screening[], tags: TheirTag[], friends: Known[]): Screening[] {
  const [found, setFound] = useState(0)
  useEffect(() => {
    const open = tags.filter((x) => !mineOf(mine, x, same))
      .flatMap((x) => { const day = mine.filter((s) => s.date.length > 4 && s.date === x.film.date); return day.length ? [x.film, ...day] : [] })
    if (!open.length) return
    let alive = true
    Promise.all(open.map((s) => filmId(s.title, s.year))).then(() => alive && setFound((n) => n + 1))
    return () => { alive = false }
  }, [mine, tags])
  return useMemo(() => withTheirTags(mine, tags, friends), [mine, tags, friends, found]) // eslint-disable-line react-hooks/exhaustive-deps
}
