import { useEffect, useRef } from 'react'
import { Map as MlMap, Marker, NavigationControl, AttributionControl, LngLatBounds, setWorkerUrl, type GeoJSONSource, type RasterDEMSourceSpecification } from 'maplibre-gl'
// MapLibre 6 ships its tile worker as a separate module; let Vite bundle it and hand MapLibre the URL.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection, Position } from 'geojson'
import type { Theater } from '../types'
import { keyFestival } from '../lib/festivals'
import type { MapStart } from '../lib/mapStart'
import { usePosition } from '../lib/position'
import { useI18n } from '../i18n'


interface Props {
  theaters: Theater[]
  counts: Map<string, number>
  selectedId: string | null
  /** cinema hovered in the list: its pin (or the bubble holding it) lights up */
  hoverId?: string | null
  onOpen: (id: string) => void
  /** what to show until the map is moved */
  start: MapStart
  /** goes up when the arrow is tapped: back to where you are */
  toYou: number
}

setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'

/** Ground heights from the AWS open terrain tiles (no key): they draw the relief of hills and mountains. */
const RELIEF: RasterDEMSourceSpecification = {
  type: 'raster-dem',
  tiles: ['https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'],
  encoding: 'terrarium',
  tileSize: 256,
  maxzoom: 13,
  attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Tilezen Joerd</a>',
}
const NO_SHAPES: FeatureCollection = { type: 'FeatureCollection', features: [] }

/** Repaint OpenFreeMap's dark style in Platea's colours: warm ground with its relief, few roads far out, the blocks of the city close in. */
function applyPalette(map: MlMap) {
  const paint = (id: string, prop: string, value: unknown) => {
    try { map.setPaintProperty(id, prop as Parameters<MlMap['setPaintProperty']>[1], value as string) } catch { /* layer or property not in this style */ }
  }
  const layout = (id: string, prop: string, value: unknown) => {
    try { map.setLayoutProperty(id, prop as Parameters<MlMap['setLayoutProperty']>[1], value as string) } catch { /* as above */ }
  }
  const width = (...stops: number[]) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops]
  const layers = map.getStyle().layers ?? []
  for (const layer of layers) {
    const id = layer.id
    if (layer.type === 'background') paint(id, 'background-color', '#1e1813')
    else if (id === 'water') paint(id, 'fill-color', '#294751')
    else if (id === 'waterway') { paint(id, 'line-color', '#41656f'); paint(id, 'line-width', width(9, 0.6, 12, 1.4, 16, 2.5)) }
    else if (id.startsWith('landcover_wood') || id === 'landuse_park' || id === 'park') { paint(id, 'fill-pattern', undefined); paint(id, 'fill-color', '#2e3d26'); paint(id, 'fill-opacity', 0.75) }
    else if (id === 'landuse_residential') { map.setLayerZoomRange(id, 0, 24); paint(id, 'fill-color', '#32271e'); paint(id, 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 12.5, 1, 14.5, 0]) }
    else if (id === 'building') { paint(id, 'fill-color', '#3d2f24'); paint(id, 'fill-outline-color', '#3d2f24'); paint(id, 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1]) }
    else if (layer.type === 'line' && id.startsWith('highway')) {
      if (id === 'highway_path') { paint(id, 'line-color', '#46372b'); paint(id, 'line-width', width(14, 0.4, 17, 1.5)); map.setLayerZoomRange(id, 14.5, 24); continue }
      if (id.includes('casing')) { paint(id, 'line-opacity', 0); continue }
      const motorway = id.includes('motorway'), major = id.includes('major')
      paint(id, 'line-color', motorway ? '#8f6c45' : major ? '#6b533c' : '#46372b')
      paint(id, 'line-width', motorway ? width(6, 0.7, 11, 1.8, 16, 10) : major ? width(10, 0.6, 12, 1.2, 16, 9) : width(13, 0.4, 16, 5))
      // side streets would only be noise with the whole city in view
      if (!motorway && !major) paint(id, 'line-opacity', ['interpolate', ['linear'], ['zoom'], 12.6, 0, 14, 1])
    } else if (layer.type === 'line' && id.startsWith('railway')) { paint(id, 'line-color', '#4a3d33'); paint(id, 'line-width', width(10, 0.6, 16, 2)) }
    else if (layer.type === 'symbol') {
      paint(id, 'text-color', id.startsWith('place') ? '#c0afa0' : '#9c8b7c')
      paint(id, 'text-halo-color', '#1e1813')
      layout(id, 'text-transform', 'none')
      if (id.startsWith('place')) {
        layout(id, 'text-field', ['coalesce', ['get', 'name:latin'], ['get', 'name']])
        layout(id, 'text-size', id.startsWith('place_city') ? 16 : id === 'place_town' ? 13 : 12)
      } else layout(id, 'text-size', 12)
    }
  }
  // street names only once you're zoomed into a neighbourhood; one-way arrows never
  for (const id of ['highway_name_other', 'highway_name_motorway']) if (map.getLayer(id)) map.setLayerZoomRange(id, 15, 24)
  for (const id of ['road_oneway', 'road_oneway_opposite']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')

  // the names of the quarters would crowd out the cinemas with the whole city in view
  for (const id of ['place_suburb', 'place_other']) if (map.getLayer(id)) map.setLayerZoomRange(id, 13.4, id === 'place_other' ? 14 : 15)
  // with all of Italy in view, the regions would only sit under the tickets
  if (map.getLayer('place_state')) map.setLayerZoomRange('place_state', 7, 12)
  const firstLine = layers.find((l) => l.type === 'line')?.id
  if (map.getSource('openmaptiles')) map.addLayer({
    id: 'gardens', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover',
    filter: ['in', ['get', 'subclass'], ['literal', ['park', 'garden', 'recreation_ground']]],
    paint: { 'fill-color': '#2e3d26', 'fill-opacity': 0.75 },
  }, firstLine)
  map.addSource('relief', RELIEF)
  map.addLayer({
    id: 'relief', type: 'hillshade', source: 'relief',
    paint: {
      'hillshade-highlight-color': '#94765a', 'hillshade-shadow-color': '#080605', 'hillshade-accent-color': '#2a2019',
      'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.35, 11, 0.55, 14, 0.25, 15.5, 0],
    },
  }, firstLine)
  // the cinemas' own buildings, lit
  map.addSource('lit', { type: 'geojson', data: NO_SHAPES })
  // above the buildings and streets, below the names
  const names = layers.slice(layers.findIndex((l) => l.id === 'building') + 1).find((l) => l.type === 'symbol')?.id
  map.addLayer({ id: 'lit', type: 'fill', source: 'lit', minzoom: 13.5, paint: { 'fill-color': '#b5762a' } }, names)
  map.addLayer({ id: 'lit-edge', type: 'line', source: 'lit', minzoom: 13.5, paint: { 'line-color': '#f4a940', 'line-width': 2 } }, names)
}

/** MapLibre opens the map's credit by itself while the map loads: keep it folded to its (i) button until that is tapped. */
function keepFolded(credit: HTMLElement) {
  const SHOWN = 'maplibregl-compact-show'
  let asked = false
  // before MapLibre's own listener, which opens or closes it
  credit.addEventListener('click', (e) => {
    if ((e.target as Element).closest('summary')) asked = !credit.classList.contains(SHOWN)
  }, true)
  const fold = () => {
    if (!credit.classList.contains(SHOWN)) asked = false
    else if (!asked) credit.classList.remove(SHOWN)
  }
  fold()
  new MutationObserver(fold).observe(credit, { attributes: true, attributeFilter: ['class'] })
}

function pinElement(className: string, count: string, label: string, aria: string) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = className
  el.setAttribute('aria-label', aria)
  const dot = document.createElement('span')
  dot.className = 'pin-dot'
  dot.textContent = count
  const text = document.createElement('span')
  text.className = 'pin-label'
  text.textContent = label
  el.append(dot, text)
  return el
}

export function CinemaMap({ theaters, counts, selectedId, hoverId = null, onOpen, start, toYou }: Props) {
  const { t: tr } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const { from, exact, status } = usePosition()
  const startRef = useRef(start)
  startRef.current = start
  /** moved by hand: from then on the map stays where you put it */
  const moved = useRef(false)
  const markers = useRef<{ marker: Marker; theater: Theater; n: number }[]>([])
  const clusters = useRef<{ marker: Marker; ids: string[] }[]>([])
  const pick = useRef(selectedId)
  pick.current = selectedId
  const outlines = useRef<Record<string, Position[][]>>({})
  const relight = useRef(() => {})
  const hoverRef = useRef(hoverId)
  hoverRef.current = hoverId
  const handlers = useRef({ onOpen })
  handlers.current = { onOpen }

  useEffect(() => {
    const m = new MlMap({
      container: box.current!,
      style: STYLE_URL,
      center: [10.215, 45.54],
      zoom: 12.4,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    })
    m.touchZoomRotate.disableRotation()
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    m.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    const credit = box.current!.querySelector<HTMLElement>('.maplibregl-ctrl-attrib')
    if (credit) keepFolded(credit)
    m.on('load', async () => {
      applyPalette(m)
      relight.current()
      import('../data/outlines.json').then((o) => { outlines.current = o.default as unknown as Record<string, Position[][]>; if (map.current === m) relight.current() }).catch(() => { /* offline: nothing lit */ })
      // place names in the app's own typeface, drawn on the device instead of downloaded
      const own = await document.fonts.load('600 16px "Bricolage Grotesque Variable"').catch(() => [])
      if (own.length && map.current === m) {
        m.setGlyphs(null)
        for (const l of m.getStyle().layers) if (l.type === 'symbol') m.setLayoutProperty(l.id, 'text-font', ['Bricolage Grotesque Variable'])
      }
    })
    const zoomClass = () => {
      box.current?.classList.toggle('zoomed-out', m.getZoom() < 12.6)
      box.current?.classList.toggle('far-out', m.getZoom() < 7.5)
      box.current?.classList.toggle('close-up', m.getZoom() >= 14.5)
    }
    m.on('zoom', zoomClass)
    zoomClass()
    showStart(m, 0)
    // opened full screen, the map uses the extra room to spread the cinemas out, unless you had already moved it
    let height = m.getContainer().clientHeight
    m.on('movestart', (e) => { if (e.originalEvent) moved.current = true })
    m.on('resize', () => {
      const h = m.getContainer().clientHeight, grown = h > height * 1.4
      height = h
      if (grown && !moved.current && !pick.current) showStart(m, 700)
    })
    map.current = m
    return () => { m.remove(); map.current = null }
    // the map is created once; theaters are drawn by the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach(({ marker }) => marker.remove())
    markers.current = theaters.map((t) => {
      const n = counts.get(t.id) ?? 0
      const el = pinElement(`pin${keyFestival(t.id) ? ' festival' : ''}${n ? ' visited' : ''}${t.id === selectedId ? ' selected' : ''}`, n ? String(n) : '', t.name,
        tr.map.pinAria(t.name, n))
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        handlers.current.onOpen(t.id)
      })
      return { marker: new Marker({ element: el, anchor: 'center' }).setLngLat([t.lon, t.lat]).addTo(m), theater: t, n }
    })

    /** Pins closer than this on screen are grouped into one bubble that zooms in when tapped. */
    const GROUP_PX = 44
    const regroup = () => {
      clusters.current.forEach((c) => c.marker.remove())
      clusters.current = []
      const items = markers.current.map((it) => ({ ...it, p: m.project([it.theater.lon, it.theater.lat]) }))
        .sort((a, b) => b.n - a.n)
      const used = new Set<string>()
      for (const it of items) {
        if (used.has(it.theater.id)) continue
        const group = items.filter((o) => !used.has(o.theater.id) && Math.hypot(o.p.x - it.p.x, o.p.y - it.p.y) < GROUP_PX)
        group.forEach((g) => used.add(g.theater.id))
        const solo = group.length === 1 || group.some((g) => g.theater.id === selectedId)
        group.forEach((g) => { g.marker.getElement().style.visibility = solo ? '' : 'hidden' })
        if (solo) continue
        const films = group.reduce((sum, g) => sum + g.n, 0)
        const top = group[0]
        const bounds = new LngLatBounds()
        group.forEach((g) => bounds.extend([g.theater.lon, g.theater.lat]))
        const el = pinElement(`pin cluster${films ? ' visited' : ''}`, String(films || group.length), films ? tr.map.groupNamed(top.theater.name, group.length - 1) : (group.some((g) => keyFestival(g.theater.id)) ? tr.map.groupMixed : tr.map.groupLabel)(group.length),
          tr.map.groupAria(group.length, group.map((g) => g.theater.name).join(', ')))
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          moved.current = true
          m.fitBounds(bounds, { padding: 90, maxZoom: 15.5, duration: 600 })
        })
        clusters.current.push({ marker: new Marker({ element: el, anchor: 'center' }).setLngLat(bounds.getCenter()).addTo(m), ids: group.map((g) => g.theater.id) })
      }
      highlight(hoverRef.current)
      sides()
    }
    /** Names near the right edge go to the left of their pin, so none is cut off. */
    const sides = () => {
      const w = m.getContainer().clientWidth
      for (const { marker } of [...markers.current, ...clusters.current]) {
        const el = marker.getElement()
        const x = m.project(marker.getLngLat()).x
        const need = 24 + (el.querySelector<HTMLElement>('.pin-label')?.offsetWidth ?? 0)
        el.classList.toggle('flip', x + need > w && x - need > 0)
      }
    }
    /** Lights the building of every cinema you've been to, and of the one that is open. Only whole, recognised buildings: no outline, no light. */
    const light = () => {
      const on = markers.current.filter(({ theater: t, n }) => outlines.current[t.id] && (n || t.id === selectedId))
      m.getSource<GeoJSONSource>('lit')?.setData({ type: 'FeatureCollection', features: on.map(({ theater: t }) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: outlines.current[t.id] } })) })
      markers.current.forEach(({ marker, theater: t, n }) => marker.getElement().classList.toggle('lit', !!n && !!outlines.current[t.id]))
    }
    relight.current = light
    regroup()
    light()
    m.on('zoomend', regroup)
    m.on('moveend', sides)
    return () => { m.off('zoomend', regroup); m.off('moveend', sides) }
  }, [theaters, counts, selectedId, tr])

  useEffect(() => { highlight(hoverId) }, [hoverId])

  function showStart(m: MlMap, duration: number) {
    const b = new LngLatBounds()
    startRef.current.points.forEach((p) => b.extend([p.lon, p.lat]))
    const big = !!box.current?.closest('.map-big')
    // on the phone the small map runs up behind the header: keep the pins below it
    const head = !big && matchMedia('(max-width: 860px)').matches ? document.querySelector<HTMLElement>('.top')?.offsetHeight ?? 0 : 0
    const side = startRef.current.kind === 'italy' ? 16 : 52
    m.fitBounds(b, { padding: big ? { top: 110, right: side, bottom: 90, left: side } : { top: (side === 16 ? 8 : 66) + head, right: side, bottom: side === 16 ? 16 : 64, left: side }, duration, maxZoom: 13.5 })
  }

  // the first films, a position found or brought up to date: the map follows only while it hasn't been moved
  const startKey = `${start.kind}${from ? `${from.lat},${from.lon}` : ''}`
  const shownStart = useRef(startKey)
  useEffect(() => {
    if (shownStart.current === startKey) return
    const off = shownStart.current.startsWith('near') && start.kind !== 'near'
    shownStart.current = startKey
    // position turned off: nothing to go to, the map stays
    if (map.current && !off && !moved.current && !pick.current) showStart(map.current, 900)
  }, [startKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // asked for: the map goes to you even if it had been moved
  const wasAsking = useRef(false)
  useEffect(() => {
    const found = wasAsking.current && status === '' && !!from
    wasAsking.current = status === 'asking'
    if (found && map.current && !pick.current) { moved.current = false; showStart(map.current, 900) }
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (toYou && map.current) { moved.current = false; showStart(map.current, 900) }
  }, [toYou]) // eslint-disable-line react-hooks/exhaustive-deps

  // you: a dot where the phone says, a wider haze while only last time's rounded position is known
  const here = exact ?? from
  useEffect(() => {
    if (!map.current || !here) return
    const el = document.createElement('div')
    el.className = `you${exact ? '' : ' rough'}`
    el.setAttribute('role', 'img')
    el.setAttribute('aria-label', tr.map.you)
    const dot = new Marker({ element: el, anchor: 'center' }).setLngLat([here.lon, here.lat]).addTo(map.current)
    return () => { dot.remove() }
  }, [here?.lat, here?.lon, !!exact, tr]) // eslint-disable-line react-hooks/exhaustive-deps

  // glides to a cinema once, when it is chosen: not again each time the diary changes or syncs
  const shown = useRef<string | null>(null)
  useEffect(() => {
    const t = theaters.find((x) => x.id === selectedId)
    if (!t) { shown.current = null; return }
    const m = map.current
    if (!m || shown.current === selectedId) return
    shown.current = selectedId
    // the map may have just opened full screen; the card at the bottom must not cover the pin
    m.resize()
    const card = box.current?.parentElement?.querySelector<HTMLElement>('.map-sheet')?.offsetHeight ?? 0
    m.easeTo({ center: [t.lon, t.lat], offset: [0, -card / 2], zoom: Math.max(m.getZoom(), 15.6), duration: 900, essential: true })
  }, [selectedId, theaters])

  /** Lights up the pin of the hovered cinema, or the bubble it is grouped in. */
  function highlight(id: string | null) {
    markers.current.forEach(({ marker, theater }) => marker.getElement().classList.toggle('hover', theater.id === id))
    clusters.current.forEach(({ marker, ids }) => marker.getElement().classList.toggle('hover', !!id && ids.includes(id)))
  }

  return <div ref={box} className="cinema-map" />
}
