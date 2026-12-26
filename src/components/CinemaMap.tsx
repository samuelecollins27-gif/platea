import { useEffect, useRef, useState } from 'react'
import { Map as MlMap, Marker, NavigationControl, AttributionControl, LngLatBounds, setWorkerUrl, type GeoJSONSource, type RasterDEMSourceSpecification } from 'maplibre-gl'
// MapLibre 6 ships its tile worker as a separate module; let Vite bundle it and hand MapLibre the URL.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection, Position } from 'geojson'
import type { Theater } from '../types'
import { isMinorPlace, keyFestival } from '../lib/festivals'
import { groupPins, toPins, worldPx, type Pin } from '../lib/mapGroups'
import { cityOf } from '../lib/abroad'
import type { MapStart } from '../lib/mapStart'
import { usePosition } from '../lib/position'
import { useI18n } from '../i18n'
import { openSheet, Sheet } from './Sheet'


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

/** Pins closer than this on screen are grouped into one bubble that zooms in when tapped. */
const GROUP_PX = 44
/** As far in as a tap on a bubble goes: what is still one on top of the other there opens as a list. */
const CLOSEST = 15.5
/** The many festivals placed only on their town show from this close. */
const MINOR_ZOOM = 9

/** Something drawn on the map: a pin, or a bubble holding more. */
interface Drawn { marker: Marker; pins: Pin[] }

export function CinemaMap({ theaters, counts, selectedId, hoverId = null, onOpen, start, toYou }: Props) {
  const { t: tr, lang } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const { from, exact, status } = usePosition()
  const startRef = useRef(start)
  startRef.current = start
  /** moved by hand: from then on the map stays where you put it */
  const moved = useRef(false)
  /** only what is in sight, or just outside it: with thousands of places the phone could not move them all */
  const drawn = useRef(new Map<string, Drawn>())
  const regroup = useRef(() => {})
  const pile = useRef<HTMLDialogElement>(null)
  /** places on the very same spot, to choose from */
  const [piled, setPiled] = useState<Pin[]>([])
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
    const all = toPins(theaters, counts)
    let groups: Pin[][] = []
    let groupedAt = 0
    let seenFrom = { x: 0, y: 0 }

    const draw = (pins: Pin[]) => {
      const [top] = pins, one = pins.length === 1
      const { theater: t, n } = top
      if (one) {
        const el = pinElement(`pin${keyFestival(t.id) ? ' festival' : ''}${n ? ' visited' : ''}${n && outlines.current[t.id] ? ' lit' : ''}`, n ? String(n) : '', t.name, tr.map.pinAria(t.name, n))
        el.addEventListener('click', (e) => { e.stopPropagation(); handlers.current.onOpen(t.id) })
        return new Marker({ element: el, anchor: 'center' }).setLngLat([t.lon, t.lat]).addTo(m)
      }
      const films = pins.reduce((sum, p) => sum + p.n, 0)
      const fests = pins.filter((p) => keyFestival(p.theater.id)).length
      const label = fests === pins.length ? tr.map.groupFestivals : fests ? tr.map.groupMixed : tr.map.groupLabel
      const bounds = new LngLatBounds()
      pins.forEach((p) => bounds.extend([p.theater.lon, p.theater.lat]))
      const el = pinElement(`pin cluster${films ? ' visited' : ''}`, String(films || pins.length), films ? tr.map.groupNamed(t.name, pins.length - 1) : label(pins.length),
        tr.map.groupAria(label(pins.length), pins.slice(0, 5).map((p) => p.theater.name).join(', ') + (pins.length > 5 ? '…' : '')))
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        const px = worldPx(Math.max(CLOSEST, m.getZoom()))
        if (pins.every((p) => Math.hypot(p.x - top.x, p.y - top.y) * px < GROUP_PX)) { setPiled(pins); openSheet(pile); return }
        moved.current = true
        m.fitBounds(bounds, { padding: 90, maxZoom: CLOSEST, duration: 600 })
      })
      return new Marker({ element: el, anchor: 'center' }).setLngLat(bounds.getCenter()).addTo(m)
    }
    /** Draws what is in sight, with half a screen more on each side, and takes away the rest. */
    const place = () => {
      const { clientWidth: w, clientHeight: h } = m.getContainer()
      const px = worldPx(m.getZoom())
      const [{ x, y }] = toPins([{ lat: m.getCenter().lat, lon: m.getCenter().lng } as Theater], new Map())
      seenFrom = { x, y }
      const now = new Set<string>()
      for (const pins of groups) {
        const [top] = pins
        if (Math.abs(top.x - x) * px > w || Math.abs(top.y - y) * px > h) continue
        const key = top.theater.id, before = drawn.current.get(key)
        now.add(key)
        if (before?.pins.length === pins.length && pins.every((p, i) => p === before.pins[i])) continue
        before?.marker.remove()
        drawn.current.set(key, { marker: draw(pins), pins })
      }
      for (const [key, { marker }] of drawn.current) if (!now.has(key)) { marker.remove(); drawn.current.delete(key) }
      drawn.current.forEach(({ marker, pins }) => marker.getElement().classList.toggle('selected', pins.length === 1 && pins[0].theater.id === pick.current))
      highlight(hoverRef.current)
      sides()
    }
    const group = () => {
      const zoom = groupedAt = m.getZoom()
      // the open one always has its own pin, never hidden in a bubble nor under one
      const open = all.find((p) => p.theater.id === pick.current)
      const px = worldPx(zoom)
      const rest = all.filter((p) => p !== open && (zoom >= MINOR_ZOOM || p.n > 0 || !isMinorPlace(p.theater.id)))
      groups = groupPins(rest, zoom, GROUP_PX)
      if (open) groups = [[open], ...groups.filter(([p]) => Math.hypot(p.x - open.x, p.y - open.y) * px > GROUP_PX / 2)]
      place()
    }
    /** Names near the right edge go to the left of their pin, so none is cut off. */
    const sides = () => {
      const w = m.getContainer().clientWidth
      const need = [...drawn.current.values()].map(({ marker }) => ({ el: marker.getElement(), x: m.project(marker.getLngLat()).x, need: 24 + (marker.getElement().querySelector<HTMLElement>('.pin-label')?.offsetWidth ?? 0) }))
      for (const { el, x, need: n } of need) el.classList.toggle('flip', x + n > w && x - n > 0)
    }
    /** Lights the building of every cinema you've been to, and of the one that is open. Only whole, recognised buildings: no outline, no light. */
    const light = () => {
      const on = all.filter(({ theater: t, n }) => outlines.current[t.id] && (n || t.id === pick.current))
      m.getSource<GeoJSONSource>('lit')?.setData({ type: 'FeatureCollection', features: on.map(({ theater: t }) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: outlines.current[t.id] } })) })
      drawn.current.forEach(({ marker, pins: [p, more] }) => marker.getElement().classList.toggle('lit', !more && !!p.n && !!outlines.current[p.theater.id]))
    }
    /** On the way: new pins come in before the edge of what is drawn is reached. */
    const moving = () => {
      if (Math.abs(m.getZoom() - groupedAt) >= 1) { group(); return }
      const px = worldPx(m.getZoom()), c = m.getCenter()
      const [{ x, y }] = toPins([{ lat: c.lat, lon: c.lng } as Theater], new Map())
      const { clientWidth: w, clientHeight: h } = m.getContainer()
      if (Math.abs(x - seenFrom.x) * px > w / 4 || Math.abs(y - seenFrom.y) * px > h / 4) place()
    }
    relight.current = light
    regroup.current = () => { group(); light() }
    const pins = drawn.current
    regroup.current()
    m.on('zoomend', group)
    m.on('move', moving)
    m.on('moveend', place)
    return () => {
      m.off('zoomend', group); m.off('move', moving); m.off('moveend', place)
      pins.forEach(({ marker }) => marker.remove())
      pins.clear()
    }
  }, [theaters, counts, tr])

  // opening a place only moves its own pin out of its bubble: nothing else is drawn again
  useEffect(() => { regroup.current() }, [selectedId])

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
    m.easeTo({ center: [t.lon, t.lat], offset: [0, -card / 2], zoom: Math.max(m.getZoom(), isMinorPlace(t.id) ? 12.5 : 15.6), duration: 900, essential: true })
  }, [selectedId, theaters])

  /** Lights up the pin of the hovered cinema, or the bubble it is grouped in. */
  function highlight(id: string | null) {
    drawn.current.forEach(({ marker, pins }) => marker.getElement().classList.toggle('hover', !!id && pins.some((p) => p.theater.id === id)))
  }

  return (
    <>
      <div ref={box} className="cinema-map" />
      <Sheet ref={pile} title={(piled[0] && cityOf(piled[0].theater, lang)) || tr.aria.map} done={tr.log.close} className="cinema-sheet">
        <div className="cinema-list">
          {piled.map(({ theater: t, n }) => (
            <button type="button" key={t.id} className="cinema-pick" onClick={() => { pile.current?.close(); onOpen(t.id) }}>
              <span>{t.name}</span>
              {n > 0 && <span>{n}</span>}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
