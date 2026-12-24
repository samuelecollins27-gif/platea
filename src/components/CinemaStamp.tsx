import type { Theater } from '../types'
import { keyFestival } from '../lib/festivals'

/** Two-letter marks for the Brescia cinemas; others are worked out from the name. */
const SIGLE: Record<string, string> = {
  oz: 'OZ', moretto: 'MR', eden: 'NE', sociale: 'CS', moca: 'MO', santagiulia: 'SG', sereno: 'SR', arena: 'AC', 'moretto-stelle': 'MS', arcadia: 'AM', portoastra: 'PA', multiastra: 'MA', rex: 'RX', wiz: 'WZ', mayomovieworld: 'MW',
}
const FILLER = /^(cinema|cine|teatro|cineteatro|multisala|multiplex|sala|festival|film|mostra|festa|della|delle|del|di|la|il|lo|the|nuovo|spazio|-)$/i

export function sigla(th: Theater): string {
  if (SIGLE[th.id]) return SIGLE[th.id]
  const words = th.name.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean)
  const keep = words.filter((w) => !FILLER.test(w))
  const w = keep.length ? keep : words
  return (w.length >= 2 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase()
}

type Kind = 'festival' | 'multisala' | 'storico' | 'arena'

/** Summer arenas get an arch, multiplexes a circle, everything else (historic, d'essai, cultural) an oval, festivals a rounded square. */
export function stampKind(th: Theater): Kind {
  if (keyFestival(th.id)) return 'festival'
  if (th.seasonal || /\barena\b|sotto le stelle/i.test(th.name)) return 'arena'
  if ((th.screens ?? 0) >= 3 || /multisala|multiplex|uci|the space|arcadia|notorious|cinelandia|starplex|movie planet|cinecity|cinestar/i.test(th.name)) return 'multisala'
  return 'storico'
}

/** A passport stamp for a cinema: amber and slightly turned once visited, dashed and grey until then. */
export function CinemaStamp({ theater: th, visited }: { theater: Theater; visited: boolean }) {
  const kind = stampKind(th)
  return (
    <svg className={`cstamp ${kind}${visited ? ' visited' : ''}`} viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <g className="cstamp-ink">
        {kind === 'multisala' && <><circle cx="24" cy="24" r="21.5" /><circle cx="24" cy="24" r="18.5" className="thin" /></>}
        {kind === 'storico' && <><ellipse cx="24" cy="24" rx="22" ry="17" /><ellipse cx="24" cy="24" rx="19" ry="14" className="thin" /></>}
        {kind === 'festival' && <><rect x="5" y="5" width="38" height="38" rx="9" /><rect x="8" y="8" width="32" height="32" rx="6.5" className="thin" /></>}
        {kind === 'arena' && <><path d="M4 43V22a20 20 0 0 1 40 0v21z" /><path d="M7.5 40V22.5a16.5 16.5 0 0 1 33 0V40z" className="thin" /></>}
        {visited && <><line x1="15" y1={kind === 'arena' ? 21 : 15.5} x2="33" y2={kind === 'arena' ? 21 : 15.5} className="thin" /><line x1="15" y1={kind === 'arena' ? 37 : 32.5} x2="33" y2={kind === 'arena' ? 37 : 32.5} className="thin" /></>}
        <text x="24" y={kind === 'arena' ? 29.5 : 24} dy="0.35em" textAnchor="middle">{sigla(th)}</text>
      </g>
    </svg>
  )
}
