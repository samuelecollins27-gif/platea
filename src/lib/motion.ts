import { useLayoutEffect, useRef, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

export const stillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const EASE = 'cubic-bezier(0.25, 0.8, 0.25, 1)'

/** Grows or shrinks an element between two heights, clipping what doesn't fit yet. */
export function animateHeight(el: HTMLElement, from: number, to: number, extra: { from?: Keyframe; to?: Keyframe } = {}) {
  el.style.overflow = 'hidden'
  // far to go, a little longer: a wall of posters must not snap shut
  const a = el.animate([{ height: `${from}px`, ...extra.from }, { height: `${to}px`, ...extra.to }], { duration: Math.abs(to - from) > 600 ? 340 : 240, easing: EASE })
  const free = () => { el.style.overflow = '' }
  a.addEventListener('finish', free)
  a.addEventListener('cancel', free)
  return a
}

/** Rows that change place because one above them left or arrived slide there instead of jumping. */
export function useSlidingRows(box: RefObject<HTMLElement | null>) {
  const before = useRef(new Map<Element, number>())
  useLayoutEffect(() => {
    if (!box.current) return
    // measured inside the list: what moves above it doesn't count
    const now = new Map<Element, number>()
    for (const row of box.current.children) now.set(row, (row as HTMLElement).offsetTop - box.current.offsetTop)
    if (!stillness()) {
      for (const [row, top] of now) {
        const was = before.current.get(row)
        if (was !== undefined && was !== top) row.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], { duration: 240, easing: EASE })
      }
    }
    before.current = now
  })
}

/** <details> open and close by growing and shrinking. Listens once for the whole page (main.tsx). */
export function smoothDetails(e: MouseEvent) {
  const summary = (e.target as Element | null)?.closest?.('summary')
  const box = summary?.parentElement
  if (!summary || !(box instanceof HTMLDetailsElement) || stillness()) return
  e.preventDefault()
  // a second tap while it closes changes its mind
  const opening = !box.open || box.dataset.closing === '1'
  const from = box.offsetHeight
  for (const a of box.getAnimations()) a.cancel()
  delete box.dataset.closing
  if (opening) {
    box.open = true
    animateHeight(box, from, box.offsetHeight)
  } else {
    box.dataset.closing = '1'
    const closed = box.offsetHeight - [...box.children].filter((c) => c !== summary).reduce((h, c) => h + (c as HTMLElement).offsetHeight + margins(c), 0)
    animateHeight(box, from, closed).addEventListener('finish', () => { box.open = false; delete box.dataset.closing })
  }
}
const margins = (el: Element) => { const s = getComputedStyle(el); return parseFloat(s.marginTop) + parseFloat(s.marginBottom) }

/** A row that slides sideways can also be dragged with the mouse; a drag doesn't count as a click on what is under it. */
export function useMouseDrag(row: RefObject<HTMLElement | null>) {
  const at = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  return {
    onPointerDown: (e: ReactPointerEvent) => {
      dragged.current = false
      if (e.pointerType === 'mouse' && e.button === 0 && row.current) at.current = { x: e.clientX, left: row.current.scrollLeft, moved: false }
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const d = at.current
      if (!d || !row.current) return
      // the button was let go outside the window
      if (!(e.buttons & 1)) { at.current = null; return }
      if (!d.moved) {
        if (Math.abs(e.clientX - d.x) < 6) return
        d.moved = dragged.current = true
        row.current.setPointerCapture(e.pointerId)
      }
      row.current.scrollLeft = d.left - (e.clientX - d.x)
    },
    onPointerUp: () => { at.current = null },
    onPointerCancel: () => { at.current = null },
    onClickCapture: (e: ReactMouseEvent) => { if (dragged.current) { dragged.current = false; e.preventDefault(); e.stopPropagation() } },
    // the browser would pick up the poster instead
    onDragStart: (e: ReactDragEvent) => e.preventDefault(),
  }
}
