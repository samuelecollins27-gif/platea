import { useEffect, useState } from 'react'

/**
 * Film posters looked up on Wikipedia (the lead image of the film's article),
 * cached on the device so each title is only asked once. Lookups run one or two
 * at a time so a big Letterboxd import doesn't flood Wikipedia.
 */
const KEY = 'platea:posters:v1'
type Cache = Record<string, string | ''>
let mem: Cache | null = null
const read = (): Cache => (mem ??= (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } })())
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(read())) } catch { /* storage full: keep in memory */ } }

const inflight = new Map<string, Promise<string>>()
let running = 0
const queue: (() => void)[] = []
const slot = () => new Promise<void>((res) => { if (running < 2) { running++; res() } else queue.push(() => { running++; res() }) })
const release = () => { running--; queue.shift()?.() }

const BAD = /^(list of|lista di)|\((soundtrack|novel|album|romanzo|colonna sonora|franchise|serie)/i

async function search(lang: 'en' | 'it', q: string): Promise<string> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=3&gsrsearch=${encodeURIComponent(q)}&prop=pageimages&pilicense=any&piprop=thumbnail&pithumbsize=342`
  const r = await fetch(url)
  if (!r.ok) throw new Error(String(r.status))
  const j = await r.json()
  const pages = Object.values(j.query?.pages ?? {}) as { index: number; title: string; thumbnail?: { source: string } }[]
  const best = pages.sort((a, b) => a.index - b.index).find((p) => !BAD.test(p.title))
  return best?.thumbnail?.source ?? ''
}

export const posterKey = (title: string, year?: number) => `${title.trim().toLowerCase()}|${year ?? ''}`

export function findPoster(title: string, year?: number): Promise<string> {
  const k = posterKey(title, year)
  const c = read()[k]
  if (c !== undefined) return Promise.resolve(c)
  let p = inflight.get(k)
  if (!p) {
    p = (async () => {
      await slot()
      try {
        let src = await search('en', `${title} ${year ?? ''} film`)
        if (!src) src = await search('it', `${title} film ${year ?? ''}`)
        read()[k] = src
        save()
        return src
      } catch {
        return '' // offline or blocked: try again next time
      } finally {
        release()
        inflight.delete(k)
      }
    })()
    inflight.set(k, p)
  }
  return p
}

/** The poster to show: the one saved on the screening, else a Wikipedia lookup once `visible`. */
export function usePoster(title: string, year: number | undefined, explicit: string | undefined, visible: boolean): string {
  const key = posterKey(title, year)
  const [found, setFound] = useState<{ key: string; src: string } | null>(null)
  useEffect(() => {
    if (explicit || !visible || !title.trim()) return
    let alive = true
    findPoster(title, year).then((src) => alive && setFound({ key, src }))
    return () => { alive = false }
  }, [key, title, year, explicit, visible])
  if (explicit) return explicit
  return found?.key === key ? found.src : read()[key] ?? ''
}
