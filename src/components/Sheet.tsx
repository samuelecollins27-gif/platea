import type { ReactNode, RefObject } from 'react'

export type SheetRef = RefObject<HTMLDialogElement | null>
/** The heading takes the focus, so no field opens the keyboard by itself. */
export const openSheet = (ref: SheetRef) => { ref.current?.showModal(); ref.current?.querySelector('h2')?.focus() }

interface Props {
  ref: SheetRef
  title: string
  done: string
  className?: string
  /** stays in sight under the title while the rest scrolls */
  top?: ReactNode
  onClose?: () => void
  children: ReactNode
}

/** Choices that open over the page, so the page itself doesn't grow. */
export function Sheet({ ref, title, done, className, top, onClose, children }: Props) {
  const close = () => ref.current?.close()
  return (
    <dialog
      ref={ref}
      className={`log-sheet${className ? ` ${className}` : ''}`}
      aria-label={title}
      onClose={onClose}
      // a tap on the dark around it closes it
      onClick={(e) => { if (e.target === e.currentTarget) close() }}
      // Enter in a field here closes the sheet, it must not save the film
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.defaultPrevented && e.target instanceof HTMLInputElement) { e.preventDefault(); close() } }}
    >
      <div className="stack">
        <div className="log-sheet-head">
          <h2 tabIndex={-1}>{title}</h2>
          <button type="button" className="btn" onClick={close}>{done}</button>
          {top}
        </div>
        {children}
      </div>
    </dialog>
  )
}
