import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { chase, dropTransform, fingerAt, nearestTab, settle, type Drop } from '../lib/glide'

interface Tab<N extends string> { name: N; icon: string; label: string }
interface Props<N extends string> { tabs: readonly Tab<N>[]; active: string; label: string; onPick: (name: N) => void }

/** a finger held this long picks up the drop even without moving */
const HOLD_MS = 130
/** a finger moved this far is sliding, not tapping */
const SLIDE_PX = 5

/**
 * The sections of the app. On the phone the open one is marked by a drop of glass: tap a section, or
 * hold the bar and slide the drop with the finger; the section opens when you let go (see glass.css).
 */
export function TabBar<N extends string>({ tabs, active, label, onPick }: Props<N>) {
  const nav = useRef<HTMLElement>(null)
  const lens = useRef<HTMLSpanElement>(null)
  const index = tabs.findIndex((t) => t.name === active)
  /** the tab lit up: the one under the drop, ahead of the page that is about to open */
  const [lit, setLit] = useState(index)
  const [held, setHeld] = useState(false)

  const drop = useRef<Drop>({ at: Math.max(0, index), speed: 0, lift: 0 })
  /** the tab the drop rests on, or is on its way to */
  const goal = useRef(Math.max(0, index))
  const playing = useRef<Animation | null>(null)
  const touch = useRef<{ id: number; x0: number; x: number; left: number; width: number; sliding: boolean; hold: number; frame: number } | null>(null)
  /** the browser sends a click after a slide too */
  const slid = useRef(false)

  /** stops a drop in mid-flight and says where it is */
  const catchDrop = () => {
    const el = lens.current
    if (!el || !playing.current) return
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    playing.current.cancel()
    playing.current = null
    if (el.offsetWidth) drop.current = { at: m.e / el.offsetWidth, speed: 0, lift: Math.max(0, Math.min(1, (m.d - 1) / 0.16)) }
  }
  const sendTo = (to: number) => {
    const el = lens.current
    if (!el) return
    catchDrop()
    const from = drop.current
    goal.current = to
    drop.current = { at: to, speed: 0, lift: 0 }
    el.style.transform = dropTransform(drop.current)
    if (!el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const { frames, ms } = settle(from, to)
    const a = el.animate(frames.map((transform) => ({ transform })), { duration: ms, easing: 'linear' })
    playing.current = a
    a.onfinish = () => { if (playing.current === a) playing.current = null }
  }

  // the first time in place; then wherever the app goes by itself (back, a link in a page)
  useLayoutEffect(() => { lens.current!.style.transform = dropTransform(drop.current) }, [])
  useEffect(() => {
    if (touch.current?.sliding) return
    // a page outside the sections: none is lit, and the drop waits out of sight where it was
    if (index < 0) { setLit(-1); return }
    setLit(index)
    if (goal.current !== index) sendTo(index)
  }, [index])
  useEffect(() => () => { if (touch.current) { clearTimeout(touch.current.hold); cancelAnimationFrame(touch.current.frame) } }, [])

  /** opens a tab: the drop leaves first, and the page is drawn while it travels */
  const pick = (i: number) => {
    setLit(i)
    if (goal.current !== i || drop.current.at !== i || drop.current.lift) sendTo(i)
    requestAnimationFrame(() => setTimeout(() => onPick(tabs[i].name)))
  }

  const slide = () => {
    const f = touch.current
    if (!f || f.sliding) return
    f.sliding = true
    clearTimeout(f.hold)
    catchDrop()
    setHeld(true)
    let last = performance.now()
    const step = (now: number) => {
      if (touch.current !== f) return
      const dt = Math.min(0.04, Math.max(0.004, (now - last) / 1000))
      last = now
      const to = fingerAt(f.x, f.left, f.width, tabs.length)
      drop.current = chase(drop.current, to, dt)
      lens.current!.style.transform = dropTransform(drop.current)
      setLit(nearestTab(drop.current.at, tabs.length))
      f.frame = requestAnimationFrame(step)
    }
    f.frame = requestAnimationFrame(step)
  }

  const onDown = (e: React.PointerEvent) => {
    slid.current = false
    if (touch.current || !e.isPrimary || e.button !== 0 || !lens.current?.offsetWidth) return
    const box = nav.current!.getBoundingClientRect()
    // the drop's track: the bar without its rim
    const width = lens.current.offsetWidth * tabs.length
    touch.current = { id: e.pointerId, x0: e.clientX, x: e.clientX, left: box.left + (box.width - width) / 2, width, sliding: false, frame: 0, hold: window.setTimeout(slide, HOLD_MS) }
  }
  const onMove = (e: React.PointerEvent) => {
    const f = touch.current
    if (!f || e.pointerId !== f.id) return
    f.x = e.clientX
    if (!f.sliding && Math.abs(f.x - f.x0) > SLIDE_PX) slide()
    // the finger may wander off the bar
    if (f.sliding && !nav.current!.hasPointerCapture(f.id)) nav.current!.setPointerCapture(f.id)
  }
  const letGo = (e: React.PointerEvent, cancelled: boolean) => {
    const f = touch.current
    if (!f || e.pointerId !== f.id) return
    clearTimeout(f.hold)
    cancelAnimationFrame(f.frame)
    touch.current = null
    if (!f.sliding) return
    slid.current = true
    setHeld(false)
    if (cancelled) { setLit(index); sendTo(Math.max(0, index)) } else pick(nearestTab(fingerAt(f.x, f.left, f.width, tabs.length), tabs.length))
  }

  return (
    <nav
      ref={nav}
      className={`tabs${held ? ' held' : ''}${lit < 0 ? ' none' : ''}`}
      aria-label={label}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={(e) => letGo(e, false)}
      onPointerCancel={(e) => letGo(e, true)}
      onClickCapture={(e) => { if (slid.current && e.detail) { slid.current = false; e.stopPropagation(); e.preventDefault() } }}
      onContextMenu={(e) => { if (touch.current) e.preventDefault() }}
    >
      <span ref={lens} className="tabs-drop" aria-hidden="true" />
      {tabs.map((tab, i) => (
        <button key={tab.name} className={`tab-${tab.name}${lit === i ? ' on' : ''}`} aria-current={active === tab.name ? 'page' : undefined} onClick={() => pick(i)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={tab.icon} /></svg>
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  )
}
