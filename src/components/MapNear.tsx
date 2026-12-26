import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n'
import { locate, usePosition } from '../lib/position'

/** The arrow on the map: finds you and takes the map there. With an empty diary it says so in words. */
export function MapNear({ wide, onGo, onFail }: { wide: boolean; /** the position is already known: go back to it */ onGo: () => void; onFail: () => void }) {
  const { t } = useI18n()
  const { from, fresh, status } = usePosition()
  const asked = useRef(false)
  useEffect(() => {
    if (!asked.current || status === 'asking') return
    asked.current = false
    if (status === 'failed') onFail()
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button type="button" className={`map-near${wide ? ' wide' : ''}${from ? ' on' : ''}${status === 'asking' ? ' asking' : ''}`} aria-label={wide ? undefined : t.map.toYou} aria-busy={status === 'asking'}
      onClick={() => { if (from && fresh) onGo(); else { asked.current = true; locate() } }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5 3.8 10.4l7 2.8 2.8 7z" /></svg>
      {wide && <span>{t.map.findNear}</span>}
    </button>
  )
}
