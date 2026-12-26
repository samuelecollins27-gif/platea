import { useEffect, useState } from 'react'
import { useI18n, type Lang } from '../i18n'
import { tmdbPlot, tmdbRuntime, type Plot } from './tmdb'
import { sameTitle } from './titleKey'

/**
 * Film facts for the film page, from Wikipedia and Wikidata: plot summary (in the app's language when
 * Wikipedia has it), director, running time, countries, poster. Cached on the device.
 */
export interface FilmInfo {
  title: string
  summary?: string
  directors: string[]
  runtime?: number
  countries: string[]
  poster?: string
  wikiUrl?: string
}

// v3: v2 could hold a sequel's facts (e.g. Beyond the Spider-Verse for Across)
const KEY = 'platea:filminfo:v3'
try { localStorage.removeItem('platea:filminfo:v2') } catch { /* no storage */ }
// what was found since the app opened: still there when the device has no room to cache it
const memInfo: Record<string, FilmInfo | null> = {}
const infoAll = (): Record<string, FilmInfo | null> => { try { return { ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), ...memInfo } } catch { return memInfo } }
const cacheGet = (k: string): FilmInfo | null | undefined => infoAll()[k]
const cacheSet = (k: string, v: FilmInfo | null) => {
  memInfo[k] = v
  try { const all = JSON.parse(localStorage.getItem(KEY) ?? '{}'); all[k] = v; localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* storage full */ }
}

const W = (lang: string, params: Record<string, string>) =>
  fetch(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`).then((r) => r.json())
const WD = (params: Record<string, string>) =>
  fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`).then((r) => r.json())

const BAD = /^(list of|lista di)|\((soundtrack|novel|album|romanzo|colonna sonora|franchise|serie)/i

type Claim = { rank?: string; mainsnak?: { datavalue?: { value: unknown } } }
type Entity = { claims?: Record<string, Claim[]>; sitelinks?: Record<string, { title: string }> }
/** Wikidata keeps wrong or outdated values marked "deprecated" (a sequel's old release date): never use them. */
const valid = (claims: Claim[] | undefined) => (claims ?? []).filter((c) => c.rank !== 'deprecated')
const ids = (claims: Claim[] | undefined) => valid(claims).map((c) => (c.mainsnak?.datavalue?.value as { id?: string })?.id).filter((x): x is string => !!x)

/** Wikidata classes that mean "this item is a film" (film, feature, animated, TV, short, documentary, 3D…). */
const FILM_CLASSES = new Set(['Q11424', 'Q24869', 'Q202866', 'Q506240', 'Q24862', 'Q93204', 'Q226730', 'Q229390', 'Q20650540', 'Q17517379', 'Q130232', 'Q1054574', 'Q7510990'])
const years = (e: Entity) => valid(e.claims?.P577).map((c) => Number(String((c.mainsnak?.datavalue?.value as { time?: string })?.time ?? '').slice(1, 5))).filter((n) => n > 1800)

/** Only accept an item that is really a film, and (when we know it) from about the right year. */
export function isFilm(e: Entity | undefined, year?: number): boolean {
  if (!e?.claims) return false
  const film = ids(e.claims.P31).some((c) => FILM_CLASSES.has(c)) || ids(e.claims.P57).length > 0
  if (!film) return false
  const ys = years(e)
  return !year || !ys.length || ys.some((y) => Math.abs(y - year) <= 1)
}

/**
 * The candidate that is this film: a film from about the right year, preferring the one with this very
 * title, then this very year, then the search's order. A search for a film often lists its sequel first.
 */
export function pickEntity(order: string[], ents: Record<string, Entity>, title: string, year?: number): string | undefined {
  const score = (e: Entity) =>
    (Object.values(e.sitelinks ?? {}).some((l) => sameTitle(l.title, title)) ? 2 : 0) + (year && years(e).includes(year) ? 1 : 0)
  return order.filter((q) => isFilm(ents[q], year)).sort((a, b) => score(ents[b]) - score(ents[a]))[0]
}

type Hit = { qid: string; thumb?: string }
async function search(lang: string, q: string): Promise<Hit[]> {
  const r = await W(lang, { action: 'query', generator: 'search', gsrlimit: '5', gsrsearch: q, prop: 'pageimages|pageprops', ppprop: 'wikibase_item', pilicense: 'any', piprop: 'thumbnail', pithumbsize: '500' })
  const pages = Object.values(r.query?.pages ?? {}) as { index: number; title: string; thumbnail?: { source: string }; pageprops?: { wikibase_item?: string } }[]
  return pages.sort((a, b) => a.index - b.index).filter((p) => !BAD.test(p.title) && p.pageprops?.wikibase_item).map((p) => ({ qid: p.pageprops!.wikibase_item!, thumb: p.thumbnail?.source }))
}

async function lookup(title: string, year: number | undefined, uiLang: Lang): Promise<FilmInfo | null> {
  // 1. candidate articles: English and Italian Wikipedia, full title and the part before a subtitle
  const short = title.split(/\s[-–:]\s|:\s/)[0].trim()
  const queries = [...new Set([title, short])].map((x) => `${x} ${year ?? ''} film`.replace(/\s+/g, ' '))
  const lists = await Promise.all(queries.flatMap((q) => [search('en', q), search('it', q)]).map((p) => p.catch(() => null)))
  if (lists.every((l) => !l)) throw new Error('offline') // no answer at all: don't remember it as "not found"
  const hits = new Map<string, Hit>()
  for (const h of lists.flatMap((l) => l ?? [])) hits.set(h.qid, { qid: h.qid, thumb: hits.get(h.qid)?.thumb ?? h.thumb })
  if (!hits.size) return null
  // 2. keep the best candidate that Wikidata says is a film from that year (never a random article)
  const order = [...hits.keys()].slice(0, 20)
  const ents = ((await WD({ action: 'wbgetentities', ids: order.join('|'), props: 'claims|sitelinks', sitefilter: 'itwiki|enwiki' })).entities ?? {}) as Record<string, Entity>
  const qid = pickEntity(order, ents, title, year)
  if (!qid) return null
  const e = ents[qid]
  const claims = e.claims ?? {}
  const directorIds = ids(claims.P57).slice(0, 3)
  const countryIds = ids(claims.P495).slice(0, 3)
  const durations = valid(claims.P2047).map((c) => Number((c.mainsnak?.datavalue?.value as { amount?: string })?.amount)).filter((n: number) => n > 0)
  const other: Lang = uiLang === 'it' ? 'en' : 'it'
  let directors: string[] = [], countries: string[] = []
  if (directorIds.length || countryIds.length) {
    const labels = (await WD({ action: 'wbgetentities', ids: [...directorIds, ...countryIds].join('|'), props: 'labels', languages: `${uiLang}|${other}` })).entities ?? {}
    const label = (id: string) => labels[id]?.labels?.[uiLang]?.value ?? labels[id]?.labels?.[other]?.value
    directors = directorIds.map(label).filter(Boolean)
    countries = countryIds.map(label).filter(Boolean)
  }
  // 3. summary in the app's language, else the other one
  const mine = e.sitelinks?.[`${uiLang}wiki`]?.title
  const lang = mine ? uiLang : other
  const art = mine ?? e.sitelinks?.[`${other}wiki`]?.title
  let summary: string | undefined
  if (art) {
    const ex = await W(lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '4', titles: art, redirects: '1' })
    summary = (Object.values(ex.query?.pages ?? {})[0] as { extract?: string } | undefined)?.extract?.trim()
  }
  return {
    title: art ?? title,
    summary: summary || undefined,
    directors,
    runtime: durations[0] ? Math.round(durations[0]) : undefined,
    countries,
    poster: hits.get(qid)?.thumb,
    wikiUrl: art ? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(art.replace(/ /g, '_'))}` : undefined,
  }
}

export function useFilmInfo(title: string, year?: number): { info: FilmInfo | null; loading: boolean } {
  const { lang } = useI18n()
  const k = `${lang}|${title.toLowerCase()}|${year ?? ''}`
  const cached = cacheGet(k)
  const [state, setState] = useState<{ k: string; info: FilmInfo | null } | null>(null)
  useEffect(() => {
    if (cached !== undefined || !title) return
    let alive = true
    lookup(title, year, lang)
      .then((info) => { cacheSet(k, info); if (alive) setState({ k, info }) })
      .catch(() => { if (alive) setState({ k, info: null }) })
    return () => { alive = false }
  }, [k, title, year, lang, cached])
  if (cached !== undefined) return { info: cached, loading: false }
  return state?.k === k ? { info: state.info, loading: false } : { info: null, loading: true }
}

const PLOT_KEY = 'platea:plot:v1'
const plots = (): Record<string, Plot | null> => { try { return JSON.parse(localStorage.getItem(PLOT_KEY) ?? '{}') } catch { return {} } }

/** The film's plot from TMDb; null when it has none (or can't be reached), undefined while asking. */
export function useFilmPlot(title: string, year?: number): Plot | null | undefined {
  const { lang } = useI18n()
  const k = `${lang}|${title.toLowerCase()}|${year ?? ''}`
  const [found, setFound] = useState<{ k: string; plot: Plot | null } | null>(null)
  const cached = found?.k === k ? found.plot : plots()[k]
  const asked = cached !== undefined
  useEffect(() => {
    if (asked) return
    let alive = true
    tmdbPlot(title, year, lang)
      .then((plot) => {
        try { localStorage.setItem(PLOT_KEY, JSON.stringify({ ...plots(), [k]: plot })) } catch { /* storage full */ }
        if (alive) setFound({ k, plot })
      })
      .catch(() => { if (alive) setFound({ k, plot: null }) }) // offline: asked again next time
    return () => { alive = false }
  }, [k, title, year, lang, asked])
  return cached
}

/* ---------- facts for many films at once (stats: real running times, directors) ---------- */

const RT_KEY = 'platea:runtime:v1'
const memRt: Record<string, number | null> = {}
const rtAll = (): Record<string, number | null> => { try { return { ...JSON.parse(localStorage.getItem(RT_KEY) ?? '{}'), ...memRt } } catch { return memRt } }
const rtSet = (k: string, v: number | null) => { memRt[k] = v; try { const all = rtAll(); all[k] = v; localStorage.setItem(RT_KEY, JSON.stringify(all)) } catch { /* storage full */ } }
const filmKey = (f: { title: string; year?: number }) => `${f.title.toLowerCase()}|${f.year ?? ''}`

type Job = { kind: 'info'; k: string; title: string; year?: number; lang: Lang; timed: boolean } | { kind: 'runtime'; k: string; title: string; year?: number }
const queue: Job[] = []
const queued = new Set<string>()
const listeners = new Set<() => void>()
let running = false

async function drain() {
  if (running) return
  running = true
  while (queue.length) {
    const job = queue.shift()!
    try {
      if (job.kind === 'info') {
        // Wikipedia can't be reached (it limits many requests in a row): the running time can still come from TMDb
        const info = await lookup(job.title, job.year, job.lang).catch(() => undefined)
        if (info !== undefined) cacheSet(job.k, info)
        // Wikidata has no running time: ask TMDb right away
        if (!info?.runtime && !job.timed && rtAll()[filmKey(job)] === undefined) rtSet(filmKey(job), await tmdbRuntime(job.title, job.year))
      } else rtSet(job.k, await tmdbRuntime(job.title, job.year))
    } catch { /* offline: try again next visit */ }
    listeners.forEach((f) => f())
    await new Promise((r) => setTimeout(r, 250))
  }
  running = false
  listeners.forEach((f) => f())
}

/** Films are still being looked up. */
export const lookingUp = () => running

/**
 * Cached film facts for a list of films; looks up the missing ones in the background, one at a time.
 * Running times come from the diary when it has them, else Wikidata, else TMDb; a film neither knows has no runtime (never a guess).
 */
export function useFilmFacts(films: { title: string; year?: number; runtime?: number }[]): Map<string, FilmInfo | null> {
  const { lang } = useI18n()
  const [, bump] = useState(0)
  useEffect(() => {
    const f = () => bump((n) => n + 1)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [])
  const keyOf = (f: { title: string; year?: number }) => `${lang}|${filmKey(f)}`
  const sig = films.map(keyOf).join('\n')
  useEffect(() => {
    const rts = rtAll(), infos = infoAll()
    for (const f of films) {
      const k = keyOf(f), info = infos[k]
      if (info === undefined) { if (!queued.has(k)) { queued.add(k); queue.push({ kind: 'info', k, title: f.title, year: f.year, lang, timed: !!f.runtime }) } }
      else if (!info?.runtime && !f.runtime && rts[filmKey(f)] === undefined && !queued.has(`rt|${filmKey(f)}`)) {
        queued.add(`rt|${filmKey(f)}`)
        queue.push({ kind: 'runtime', k: filmKey(f), title: f.title, year: f.year })
      }
    }
    drain()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  const all = infoAll()
  const rts = rtAll()
  const out = new Map<string, FilmInfo | null>()
  for (const f of films) {
    const k = keyOf(f), fk = filmKey(f)
    const info = k in all ? all[k] : undefined
    // the diary's own first: the total must not change from one visit to the next
    const rt = f.runtime ?? out.get(fk)?.runtime ?? info?.runtime ?? rts[fk]
    if (rt) out.set(fk, { ...(info ?? { title: f.title, directors: [], countries: [] }), runtime: rt })
    else if (info !== undefined) out.set(fk, info)
  }
  return out
}
