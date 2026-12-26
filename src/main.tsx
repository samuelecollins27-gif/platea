import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts.css'
import './index.css'
import './glass.css'
import './log.css'
import './pages.css'
import App from './App'
import { AskHost } from './components/AskHost'
import { Crash } from './components/Crash'
import { LangProvider } from './i18n'
import { takeScroll } from './lib/scrollKeep'
import { newAddress, setMoved } from './lib/moved'
import { smoothDetails } from './lib/motion'

takeScroll()
document.addEventListener('click', smoothDetails)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LangProvider>
      <Crash>
        <App />
        <AskHost />
      </Crash>
    </LangProvider>
  </StrictMode>,
)

/**
 * Phones keep the home-screen app open for days and may serve a cached page: when the app comes
 * back to the front, check for a newer deploy and reload once to pick it up.
 */
async function checkForUpdate() {
  if (__BUILD__.startsWith('dev')) return
  // not in the middle of writing a log or signing up: the next time will do
  if (document.querySelector('.log-form, .gate-form')) return
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' })
    const { build } = await r.json()
    const moved = build && newAddress(r.url, location.href)
    if (moved) { setMoved(moved); return }
    if (build && build !== __BUILD__ && sessionStorage.getItem('platea:reloadedFor') !== build) {
      sessionStorage.setItem('platea:reloadedFor', build)
      location.reload()
    }
  } catch { /* offline: try again next time */ }
}
checkForUpdate()
// keeps a copy of the app on the device, so it opens without a connection too (sw.js, see vite.config.ts)
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { /* not available: online only */ })
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate() })
