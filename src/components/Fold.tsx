import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { animateHeight, stillness } from '../lib/motion'

/** Something that opens and closes under a button: it unfolds, and folds away before leaving, so what is below glides. */
export function Fold({ open, children }: { open: boolean; children: () => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(open)
  const was = useRef(open)
  /** how tall it was when the last movement was cut short */
  const cut = useRef<number | null>(null)
  if (open && !shown) setShown(true)
  useLayoutEffect(() => {
    const el = box.current
    if (!el || was.current === open) return
    was.current = open
    if (stillness()) { if (!open) setShown(false); return }
    // the space the list leaves around it comes and goes too
    const gap = `${-(parseFloat(getComputedStyle(el.parentElement!).rowGap) || 0)}px`
    const full = el.offsetHeight
    const gone = { opacity: 0, marginTop: gap }, here = { opacity: 1, marginTop: '0px' }
    const from = cut.current ?? (open ? 0 : full)
    cut.current = null
    const a = animateHeight(el, from, open ? full : 0, { from: open ? gone : here, to: open ? here : gone })
    const end = () => { if (!open) setShown(false) }
    a.addEventListener('finish', end)
    return () => {
      a.removeEventListener('finish', end)
      if (a.playState === 'running') cut.current = el.offsetHeight
      a.cancel()
    }
  }, [open])
  return shown || open ? <div ref={box} className="fold">{children()}</div> : null
}
