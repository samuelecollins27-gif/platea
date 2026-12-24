import type { Companion, Screening } from '../types'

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
