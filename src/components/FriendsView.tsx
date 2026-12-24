import { useState } from 'react'
import { useI18n } from '../i18n'
import { Fold } from './Fold'
import type { Friends } from '../lib/friends'

interface Props {
  friends: Friends
  signedIn: boolean
  onGoSignIn: () => void
  onOpenFriend: (id: string, username: string) => void
  /** a short message floating over the page */
  onSay: (message: string) => void
}

/** the «Amici» tab: just your friends; requests show when there are any, adding one is behind the + */
export function FriendsView({ friends: f, signedIn, onGoSignIn, onOpenFriend, onSay }: Props) {
  const { t } = useI18n()
  const tf = t.friends
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [editName, setEditName] = useState(false)
  const [who, setWho] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { return await fn() } finally { setBusy(false) } }

  if (!signedIn) {
    return (
      <div className="stack">
        <h1>{tf.title}</h1>
        <p className="sub">{tf.signInFirst}</p>
        <button className="btn" onClick={onGoSignIn}>{tf.goSignIn}</button>
      </div>
    )
  }

  const err = f.error ? tf.errors[f.error] ?? f.error : ''
  const error = err && <div className="banner error" role="alert">{err}</div>

  // nothing known yet: neither "no friends" nor "pick a username" would be true
  if (!f.ready) {
    return (
      <div className="stack">
        <h1>{tf.title}</h1>
        {error || <p className="sub">{tf.loadingList}</p>}
        {error && <button className="btn ghost" onClick={() => f.refresh()}>{tf.retry}</button>}
      </div>
    )
  }

  const nameForm = (
    <form className="card" onSubmit={(e) => { e.preventDefault(); run(async () => { if (await f.setUsername(name)) setEditName(false) }) }}>
      <label className="field">{f.username ? tf.yourName : tf.pickName}
        <input className="fld" value={name} onChange={(e) => { setName(e.target.value); if (f.error) f.setError('') }} placeholder={tf.namePlaceholder}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={21} required />
      </label>
      {error}
      <button className="btn" disabled={busy}>{tf.save}</button>
    </form>
  )
  if (!f.username) return <div className="stack"><h1>{tf.title}</h1>{nameForm}</div>

  const incoming = f.friends.filter((x) => x.incoming && !x.accepted)
  const accepted = f.friends.filter((x) => x.accepted)
  const outgoing = f.friends.filter((x) => !x.incoming && !x.accepted)
  const open = (yes: boolean) => { setAdding(yes); setEditName(false); setWho(''); f.setError('') }

  return (
    <div className="stack">
      <div className="friends-head">
        <h1>{tf.title}</h1>
        <button type="button" className={`round-btn${adding ? ' open' : ''}`} aria-expanded={adding} aria-label={adding ? tf.closeAdd : tf.add} onClick={() => open(!adding)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>

      <Fold open={adding}>{() => (editName ? nameForm : (
        <form className="card friend-add" onSubmit={(e) => {
          e.preventDefault()
          run(async () => {
            const done = await f.addFriend(who)
            if (done) { open(false); onSay(done === 'accepted' ? tf.nowFriends : tf.sent) }
          })
        }}>
          <label className="field">{tf.addPlaceholder}
            <input className="fld" autoFocus value={who} onChange={(e) => { setWho(e.target.value); if (f.error) f.setError('') }} enterKeyHint="send"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          </label>
          {error}
          <button className="btn" disabled={busy || !who.trim()}>{tf.send}</button>
          <p className="sub small">{tf.youAre} <b>@{f.username}</b> <button type="button" className="link inline" onClick={() => { setName(f.username ?? ''); f.setError(''); setEditName(true) }}>{tf.change}</button></p>
        </form>
      ))}</Fold>
      {!adding && error}

      {incoming.map((x) => (
        <div key={x.id} className="card friend-row">
          <span className="row-text"><b>@{x.username}</b><span className="row-sub">{tf.wants}</span></span>
          <div className="actions">
            <button className="btn" disabled={busy} onClick={() => run(() => f.accept(x.id))}>{tf.accept}</button>
            <button className="btn ghost" disabled={busy} onClick={() => run(() => f.remove(x.id))}>{tf.decline}</button>
          </div>
        </div>
      ))}

      {f.friends.length === 0 && !adding && <p className="sub">{tf.none}</p>}
      {accepted.map((x) => (
        <button key={x.id} className="row" onClick={() => onOpenFriend(x.id, x.username)}>
          <span className="friend-avatar" aria-hidden="true">{x.username.slice(0, 1).toUpperCase()}</span>
          <span className="row-text"><span className="row-title">@{x.username}</span></span>
          <span className="friend-go" aria-hidden="true">›</span>
        </button>
      ))}
      {outgoing.map((x) => (
        <div key={x.id} className="friend-wait">
          <span className="friend-avatar" aria-hidden="true">{x.username.slice(0, 1).toUpperCase()}</span>
          <span className="row-text"><span className="row-title">@{x.username}</span><span className="row-sub">{tf.waiting}</span></span>
          <button className="link" disabled={busy} onClick={() => run(() => f.remove(x.id))}>{tf.cancel}</button>
        </div>
      ))}
    </div>
  )
}
