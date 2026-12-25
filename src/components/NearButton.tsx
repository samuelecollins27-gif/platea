import { useI18n } from '../i18n'
import { forgetPosition, locate, usePosition } from '../lib/position'

/** «Vicino a me»: turns on and off the order by distance, for the whole app. */
export function NearButton() {
  const { t } = useI18n()
  const { from, fresh, status } = usePosition()
  // remembered from last time but not read again, as the phone wants to be asked: a tap brings it up to date
  const stale = !!from && !fresh
  return (
    <button type="button" className={`chip-btn near${from && !stale ? ' on' : ''}`} aria-pressed={!!from} onClick={() => (from && !stale ? forgetPosition() : locate())}>
      {status === 'asking' ? t.where.locating : stale ? t.where.refresh : t.where.nearMe}
    </button>
  )
}
