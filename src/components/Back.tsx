import { useI18n } from '../i18n'

/** Back to where you were: a round arrow at the top of the phone's screen, an arrow with its name on the computer. First thing of a page, outside its content (see pages.css). */
export function Back({ onClick, label }: { onClick: () => void; label?: string }) {
  const { t } = useI18n()
  return (
    <button type="button" className="back" onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
      <span>{label ?? t.film.back}</span>
    </button>
  )
}
