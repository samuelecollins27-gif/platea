import { useState } from 'react'
import { useI18n } from '../i18n'
import type { Friends } from '../lib/friends'

interface Props {
  friends: Friends
  signedIn: boolean
  onGoSignIn: () => void
  onOpenFriend: (id: string, username: string) => void
}

/** the «Amici» tab: your username, add a friend, requests, and the list of friends whose map you can open */
export function FriendsView({ friends: f, signedIn, onGoSignIn, onOpenFriend }: Props) {
  const { t } = useI18n()
  const tf = t.friends
  const [name, setName] = useState('')
  const [editName, setEditName] = useState(false)
  const [who, setWho] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { return await fn() } finally { setBusy(false) } }

  if (!signedIn || !f.enabled) {
    return (
      <div className="stack flow">
        <h1>{tf.title}</h1>
        <p className="sub">{tf.intro}</p>
        <div className="card">
          <span className="sub">{tf.signInFirst}</span>
          <button className="btn" onClick={onGoSignIn}>{tf.goSignIn}</button>
        </div>
      </div>
    )
  }

  const err = f.error ? tf.errors[f.error] ?? f.error : ''
  const incoming = f.friends.filter((x) => x.incoming && !x.accepted)
  const accepted = f.friends.filter((x) => x.accepted)
  const outgoing = f.friends.filter((x) => !x.incoming && !x.accepted)
  const needsName = !f.username || editName

  return (
    <div className="stack flow">
      <section className="stack">
        <h1>{tf.title}</h1>
        <p className="sub">{tf.intro}</p>
      </section>

      {err && <div className="banner error">{err}</div>}

      {needsName ? (
        <form className="card" onSubmit={(e) => { e.preventDefault(); run(async () => { if (await f.setUsername(name)) setEditName(false) }) }}>
          <span className="label">{tf.yourName}</span>
          <span className="sub small">{tf.pickName}</span>
          <input className="fld" value={name} onChange={(e) => setName(e.target.value)} placeholder={tf.namePlaceholder} aria-label={tf.yourName}
            autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={21} required />
          <button className="btn" disabled={busy}>{tf.save}</button>
        </form>
      ) : (
        <div className="card">
          <span className="label">{tf.yourName}</span>
          <div className="friend-me"><b>@{f.username}</b><button className="link" onClick={() => { setName(f.username ?? ''); setEditName(true) }}>{tf.change}</button></div>
          <span className="sub small">{tf.shareHint(f.username!)}</span>
        </div>
      )}

      {f.username && (
        <form className="card" onSubmit={(e) => { e.preventDefault(); setSent(false); run(async () => { if (await f.addFriend(who)) { setWho(''); setSent(true) } }) }}>
          <span className="label">{tf.add}</span>
          <input className="fld" value={who} onChange={(e) => { setWho(e.target.value); setSent(false); if (f.error) f.setError('') }} placeholder={tf.addPlaceholder} aria-label={tf.addPlaceholder}
            autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          <button className="btn" disabled={busy || !who.trim()}>{tf.send}</button>
          {sent && <span className="sub small">{tf.sent}</span>}
        </form>
      )}

      {incoming.length > 0 && (
        <section className="stack">
          <h2 className="label">{tf.requests}</h2>
          {incoming.map((x) => (
            <div key={x.id} className="card friend-row">
              <b>@{x.username}</b>
              <div className="actions">
                <button className="btn" disabled={busy} onClick={() => run(() => f.accept(x.id))}>{tf.accept}</button>
                <button className="btn ghost" disabled={busy} onClick={() => run(() => f.remove(x.id))}>{tf.decline}</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="stack">
        <h2 className="label">{tf.list}</h2>
        {accepted.length === 0 && <p className="sub">{tf.none}</p>}
        {accepted.map((x) => (
          <button key={x.id} className="row" onClick={() => onOpenFriend(x.id, x.username)}>
            <span className="friend-avatar" aria-hidden="true">{x.username.slice(0, 1).toUpperCase()}</span>
            <span className="row-text"><span className="row-title">@{x.username}</span></span>
            <span className="row-sub">{tf.openMap}</span>
          </button>
        ))}
        {outgoing.map((x) => (
          <div key={x.id} className="card friend-row">
            <div className="row-text"><b>@{x.username}</b><span className="row-sub">{tf.waiting}</span></div>
            <button className="link" disabled={busy} onClick={() => run(() => f.remove(x.id))}>{tf.cancel}</button>
          </div>
        ))}
      </section>
    </div>
  )
}
