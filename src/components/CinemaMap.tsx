import { useEffect, useRef } from 'react'
import { Map as MlMap, Marker, NavigationControl, AttributionControl, LngLatBounds, setWorkerUrl } from 'maplibre-gl'
// MapLibre 6 ships its tile worker as a separate module; let Vite bundle it and hand MapLibre the URL.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Theater } from '../types'
import { keyFestival } from '../lib/festivals'
import { useI18n } from '../i18n'


interface Props {
  theaters: Theater[]
  counts: Map<string, number>
  selectedId: string | null
  /** cinema hovered in the list: its pin (or the bubble holding it) lights up */
  hoverId?: string | null
  onOpen: (id: string) => void
}

setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'

/** Repaint OpenFreeMap's dark style in Platea's colours: warm near-black ground, quiet roads, muted labels. */
function applyPalette(map: MlMap) {
  const paint = (id: string, prop: string, value: string) => {
    try { map.setPaintProperty(id, prop as Parameters<MlMap['setPaintProperty']>[1], value) } catch { /* layer or property not in this style */ }
  }
  for (const layer of map.getStyle().layers ?? []) {
    const id = layer.id
    if (layer.type === 'background') paint(id, 'background-color', '#15110e')
    else if (id === 'water') paint(id, 'fill-color', '#1d2b31')
    else if (id === 'waterway') paint(id, 'line-color', '#2b4049')
    else if (id.startsWith('landcover_wood') || id === 'landuse_park' || id === 'park') paint(id, 'fill-color', '#18201a')
    else if (id === 'landuse_residential') paint(id, 'fill-color', '#1a1512')
    else if (id === 'building') { paint(id, 'fill-color', '#1d1814'); paint(id, 'fill-outline-color', '#221c17') }
    else if (layer.type === 'line' && id.startsWith('highway')) {
      const major = /major|motorway/.test(id)
      paint(id, 'line-color', id.includes('casing') ? '#15110e' : major ? '#3d3129' : '#261f1a')
    } else if (layer.type === 'line' && id.startsWith('railway')) paint(id, 'line-color', '#3b322b')
    else if (layer.type === 'symbol') {
      paint(id, 'text-color', id.startsWith('place') ? '#8c7d70' : '#6f6258')
      paint(id, 'text-halo-color', '#15110e')
    }
  }
  // street names only once you're zoomed into a neighbourhood; one-way arrows never
  for (const id of ['highway_name_other', 'highway_name_motorway']) if (map.getLayer(id)) map.setLayerZoomRange(id, 15, 24)
  for (const id of ['road_oneway', 'road_oneway_opposite']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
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

export function CinemaMap({ theaters, counts, selectedId, hoverId = null, onOpen }: Props) {
  const { t: tr } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const markers = useRef<{ marker: Marker; theater: Theater; n: number }[]>([])
  const clusters = useRef<{ marker: Marker; ids: string[] }[]>([])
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
    m.on('load', () => {
      applyPalette(m)
      // keep the credit folded to its (i) button, as on desktop; it opens on tap
      box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
    })
    const zoomClass = () => box.current?.classList.toggle('zoomed-out', m.getZoom() < 12.6)
    m.on('zoom', zoomClass)
    zoomClass()
    const b = new LngLatBounds()
    // open on Brescia; cinemas further away (Melzo) are a tap or a pan away
    const home = theaters.filter((t) => t.city === 'Brescia')
    ;(home.length ? home : theaters).forEach((t) => b.extend([t.lon, t.lat]))
    if (!b.isEmpty()) {
      // on the phone the map runs up behind the header: keep the pins below it
      const head = matchMedia('(max-width: 860px)').matches ? document.querySelector<HTMLElement>('.top')?.offsetHeight ?? 0 : 0
      m.fitBounds(b, { padding: { top: 48 + head, right: 48, bottom: 48, left: 48 }, duration: 0, maxZoom: 14 })
    }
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
      return { marker: new Marker({ element: el, anchor: 'left', offset: [-16, 0] }).setLngLat([t.lon, t.lat]).addTo(m), theater: t, n }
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
        const bounds = new LngLatBounds()
        group.forEach((g) => bounds.extend([g.theater.lon, g.theater.lat]))
        const el = pinElement(`pin cluster${films ? ' visited' : ''}`, String(films || group.length), (group.some((g) => keyFestival(g.theater.id)) ? tr.map.groupMixed : tr.map.groupLabel)(group.length),
          tr.map.groupAria(group.length, group.map((g) => g.theater.name).join(', ')))
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          m.fitBounds(bounds, { padding: 90, maxZoom: 15.5, duration: 600 })
        })
        clusters.current.push({ marker: new Marker({ element: el, anchor: 'left', offset: [-16, 0] }).setLngLat(bounds.getCenter()).addTo(m), ids: group.map((g) => g.theater.id) })
      }
      highlight(hoverRef.current)
    }
    regroup()
    m.on('zoomend', regroup)
    return () => { m.off('zoomend', regroup) }
  }, [theaters, counts, selectedId, tr])

  useEffect(() => { highlight(hoverId) }, [hoverId])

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
    m.easeTo({ center: [t.lon, t.lat], offset: [0, -card / 2], zoom: Math.max(m.getZoom(), 14.5), duration: 900, essential: true })
  }, [selectedId, theaters])

  /** Lights up the pin of the hovered cinema, or the bubble it is grouped in. */
  function highlight(id: string | null) {
    markers.current.forEach(({ marker, theater }) => marker.getElement().classList.toggle('hover', theater.id === id))
    clusters.current.forEach(({ marker, ids }) => marker.getElement().classList.toggle('hover', !!id && ids.includes(id)))
  }

  return <div ref={box} className="cinema-map" />
}
