import { useI18n } from '../i18n'
import { forgetPosition, locate, usePosition } from '../lib/position'

/** «Vicino a me»: turns on and off the order by distance, for the whole app. It never changes size, whatever it is doing. */
export function NearButton() {
  const { t } = useI18n()
  const { from, fresh, status } = usePosition()
  return (
    <button type="button" className={`chip-btn near${from ? ' on' : ''}${status === 'asking' ? ' asking' : ''}`} aria-pressed={!!from} aria-busy={status === 'asking'}
      // on from last time, but the phone wants to be asked again: the first tap brings it up to date
      onClick={() => (from && fresh ? forgetPosition() : locate())}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5 3.8 10.4l7 2.8 2.8 7z" /></svg>
      {t.where.nearMe}
    </button>
  )
}
