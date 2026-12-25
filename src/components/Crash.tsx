import { Component, type ReactNode } from 'react'
import { useI18n } from '../i18n'

function CrashPage() {
  const { t } = useI18n()
  // the page that broke is remembered in the history entry: without it the app opens on the map
  const reopen = () => { history.replaceState(null, ''); location.reload() }
  return (
    <main className="gate">
      <div className="gate-body" role="alert">
        <h1>{t.crash.title}</h1>
        <p className="gate-text">{t.crash.text}</p>
        <button type="button" className="btn big" onClick={reopen}>{t.crash.reopen}</button>
      </div>
    </main>
  )
}

/** Whatever breaks while a page is drawn ends here, with a way back in, instead of on an empty black screen. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() { return this.state.broken ? <CrashPage /> : this.props.children }
}
