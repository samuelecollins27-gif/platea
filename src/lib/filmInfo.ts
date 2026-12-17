import { useEffect, useState } from 'react'

/**
 * Film facts for the film page, from Wikipedia and Wikidata: plot summary (Italian when the
 * film has an Italian article), director, running time, countries, poster. Cached on the device.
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

const KEY = 'platea:filminfo:v1'
const cacheGet = (k: string): FilmInfo | null | undefined => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}')[k] } catch { return undefined } }
const cacheSet = (k: string, v: FilmInfo | null) => {
  try { const all = JSON.parse(localStorage.getItem(KEY) ?? '{}'); all[k] = v; localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* storage full */ }
}

const W = (lang: string, params: Record<string, string>) =>
  fetch(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`).then((r) => r.json())
const WD = (params: Record<string, string>) =>
  fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`).then((r) => r.json())

const BAD = /^(list of|lista di)|\((soundtrack|novel|album|romanzo|colonna sonora|franchise|serie)/i

type Claim = { mainsnak?: { datavalue?: { value: unknown } } }
const ids = (claims: Claim[] | undefined) => (claims ?? []).map((c) => (c.mainsnak?.datavalue?.value as { id?: string })?.id).filter((x): x is string => !!x)

async function lookup(title: string, year?: number): Promise<FilmInfo | null> {
  // 1. find the film's article on English Wikipedia (best coverage), and its Wikidata item
  const q = await W('en', { action: 'query', generator: 'search', gsrlimit: '3', gsrsearch: `${title} ${year ?? ''} film`, prop: 'pageimages|pageprops', ppprop: 'wikibase_item', pilicense: 'any', piprop: 'thumbnail', pithumbsize: '500' })
  const pages = Object.values(q.query?.pages ?? {}) as { index: number; title: string; thumbnail?: { source: string }; pageprops?: { wikibase_item?: string } }[]
  const page = pages.sort((a, b) => a.index - b.index).find((p) => !BAD.test(p.title))
  if (!page?.pageprops?.wikibase_item) return null
  const qid = page.pageprops.wikibase_item
  // 2. facts from Wikidata
  const e = (await WD({ action: 'wbgetentities', ids: qid, props: 'claims|sitelinks', sitefilter: 'itwiki|enwiki' })).entities?.[qid]
  const claims = e?.claims ?? {}
  const directorIds = ids(claims.P57).slice(0, 3)
  const countryIds = ids(claims.P495).slice(0, 3)
  const durations = (claims.P2047 ?? []).map((c: Claim) => Number((c.mainsnak?.datavalue?.value as { amount?: string })?.amount)).filter((n: number) => n > 0)
  let directors: string[] = [], countries: string[] = []
  if (directorIds.length || countryIds.length) {
    const labels = (await WD({ action: 'wbgetentities', ids: [...directorIds, ...countryIds].join('|'), props: 'labels', languages: 'it|en' })).entities ?? {}
    const label = (id: string) => labels[id]?.labels?.it?.value ?? labels[id]?.labels?.en?.value
    directors = directorIds.map(label).filter(Boolean)
    countries = countryIds.map(label).filter(Boolean)
  }
  // 3. summary: Italian article if there is one, else English
  const it = e?.sitelinks?.itwiki?.title as string | undefined
  const lang = it ? 'it' : 'en'
  const art = it ?? page.title
  const ex = await W(lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '4', titles: art, redirects: '1' })
  const summary = (Object.values(ex.query?.pages ?? {})[0] as { extract?: string } | undefined)?.extract?.trim()
  return {
    title: art,
    summary: summary || undefined,
    directors,
    runtime: durations[0] ? Math.round(durations[0]) : undefined,
    countries,
    poster: page.thumbnail?.source,
    wikiUrl: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(art.replace(/ /g, '_'))}`,
  }
}

export function useFilmInfo(title: string, year?: number): { info: FilmInfo | null; loading: boolean } {
  const k = `${title.toLowerCase()}|${year ?? ''}`
  const cached = cacheGet(k)
  const [state, setState] = useState<{ k: string; info: FilmInfo | null } | null>(null)
  useEffect(() => {
    if (cached !== undefined) return
    let alive = true
    lookup(title, year)
      .then((info) => { cacheSet(k, info); if (alive) setState({ k, info }) })
      .catch(() => { if (alive) setState({ k, info: null }) })
    return () => { alive = false }
  }, [k, title, year, cached])
  if (cached !== undefined) return { info: cached, loading: false }
  return state?.k === k ? { info: state.info, loading: false } : { info: null, loading: true }
}
