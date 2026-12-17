import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { LangProvider } from './i18n'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LangProvider>
      <App />
    </LangProvider>
  </StrictMode>,
)

/**
 * Phones keep the home-screen app open for days and may serve a cached page: when the app comes
 * back to the front, check for a newer deploy and reload once to pick it up.
 */
async function checkForUpdate() {
  if (__BUILD__.startsWith('dev')) return
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' })
    const { build } = await r.json()
    if (build && build !== __BUILD__ && sessionStorage.getItem('platea:reloadedFor') !== build) {
      sessionStorage.setItem('platea:reloadedFor', build)
      location.reload()
    }
  } catch { /* offline: try again next time */ }
}
checkForUpdate()
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate() })
