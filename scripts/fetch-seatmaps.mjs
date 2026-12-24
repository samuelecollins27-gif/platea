// Fetches the real seating plans of the Brescia screens sold through Webtic
// (Il Regno del Cinema: Moretto, Multisala Oz, Sociale; Nuovo Eden; Arcadia Melzo; Porto Astra) and writes
// src/data/seatmaps.json. Plans rarely change, so this is run by hand
// (`npm run seatmaps`) and the result is committed. Read-only: it asks for the
// plan of each screen, the same public request the booking page makes.
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const API = 'https://secure.webtic.it/api/wtjsonservices.ashx'

/** Webtic venue id and screens (Webtic screen id → name used in the app) for each cinema. */
export const VENUES = {
  moretto: { local: 5431, screens: { 113: 'Astra', 114: 'Centrale', 115: 'Adria', 116: 'Super' } },
  oz: { local: 5059, screens: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [22 + 2 * i, `Sala ${i + 1}`])) },
  sociale: { local: 5174, screens: { 73: '' } },
  eden: { local: 5209, screens: { 73: 'Sala 1', 293: 'Sala 2' } },
  // Arcadia Melzo: five named screens (Webtic also lists an unused plan, 51, left out)
  arcadia: { local: 5085, screens: { 11: 'Acqua', 13: 'Aria', 15: 'Energia', 17: 'Fuoco', 19: 'Terra' } },
  portoastra: { local: 5082, screens: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [73 + i, `Sala ${i + 1}`])) },
}

/** Webtic seat type → one letter: S standard, D wheelchair space, A companion, R reserved. */
const KIND = { STANDARD: 'S', DISABILE: 'D', ACCOMPAGNATORE: 'A', RISERVATO: 'R' }

/**
 * Turns Webtic's seat list into rows ordered from the screen backwards. Each row is
 * [letter, [[column, seat number, kind?]…]] with columns counted from the left as you face
 * the screen. Wheelchair spaces have no number (0).
 */
export function toPlan(posti) {
  const seen = new Set()
  const seats = []
  for (const p of posti) {
    const key = `${p.fila}/${p.colonna}`
    if (seen.has(key) || !p.web_visible) continue
    seen.add(key)
    // seats are named "FILA B POSTO 3" or "B/3"; wheelchair spaces "P.D."
    const m = p.alias.replace(/\s+/g, ' ').match(/FILA\s*([A-Z])\s*POSTO\s*(\d+)/i) ?? p.alias.trim().match(/^([A-Z])\s*\/\s*(\d+)$/i)
    seats.push({ fila: p.fila, col: p.colonna, row: m?.[1].toUpperCase(), num: m ? Number(m[2]) : 0, kind: KIND[p.tipologia] ?? 'S' })
  }
  if (!seats.length) return null
  // each grid line takes the letter most of its seats carry (wheelchair spaces have none)
  const letterOf = new Map()
  for (const s of seats) if (s.row) letterOf.set(s.fila, letterOf.get(s.fila) ?? s.row)
  // Webtic draws every plan with the screen at the top: its first grid line is the front row,
  // whatever letter it carries (some halls letter from the back), and left is your left.
  const filas = [...new Set(seats.map((s) => s.fila))].sort((a, b) => a - b)
  const minCol = Math.min(...seats.map((s) => s.col)), maxCol = Math.max(...seats.map((s) => s.col))
  const rows = filas.map((f) => {
    const line = seats.filter((s) => s.fila === f).map((s) => { const c = s.col - minCol + 1; return s.kind === 'S' ? [c, s.num] : [c, s.num, s.kind] })
    line.sort((a, b) => a[0] - b[0])
    return [letterOf.get(f) ?? '', line]
  })
  return { cols: maxCol - minCol + 1, rows }
}

async function mapSeats(local, screen) {
  const res = await fetch(`${API}?wtid=getMapSeats`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: { LanguageId: 'it', TrackId: '1', LocalId: String(local), ScreenId: String(screen), ScreenModeId: '1' } }),
  })
  const json = await res.json()
  const m = json?.DS?.MapSeats
  if (!m) throw new Error(`no plan for ${local}/${screen}`)
  return [...m.posti, ...m.gruppi.flatMap((g) => g.posti)]
}

async function main() {
  const out = {}
  for (const [id, v] of Object.entries(VENUES)) {
    out[id] = {}
    for (const [screen, name] of Object.entries(v.screens)) {
      const plan = toPlan(await mapSeats(v.local, screen))
      if (plan) out[id][name.toLowerCase()] = { name, ...plan }
      const n = plan ? plan.rows.reduce((a, [, s]) => a + s.length, 0) : 0
      console.log(`${id} ${name || '(sala unica)'}: ${plan?.rows.length ?? 0} file, ${n} posti`)
    }
  }
  const file = fileURLToPath(new URL('../src/data/seatmaps.json', import.meta.url))
  await writeFile(file, JSON.stringify(out) + '\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
