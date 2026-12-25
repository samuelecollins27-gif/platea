// Fetches the real seating plans of the screens sold through Webtic and writes one file per cinema,
// src/data/seatmaps/<cinema id>.json, which the app loads only when that cinema's plan is needed.
// Plans rarely change, so this is run by hand (`npm run seatmaps`, or `npm run seatmaps -- it-torino`
// for some cinemas only) and the result is committed. Read-only: it asks for the plan of each screen,
// the same public request the booking page makes.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const API = 'https://secure.webtic.it/api/wtjsonservices.ashx'

/** Screens numbered in order: Webtic ids from `first`, one every `step` → Sala 1, Sala 2… */
const numbered = (first, n, step = 1) => halls(...Array.from({ length: n }, (_, i) => first + step * i))
/** The Webtic ids of Sala 1, Sala 2… */
const halls = (...ids) => Object.fromEntries(ids.map((id, i) => [id, `Sala ${i + 1}`]))

/** Webtic venue id and screens (Webtic screen id → name used in the app) for each cinema. */
export const VENUES = {
  moretto: { local: 5431, screens: { 113: 'Astra', 114: 'Centrale', 115: 'Adria', 116: 'Super' } },
  oz: { local: 5059, screens: numbered(22, 10, 2) },
  sociale: { local: 5174, screens: { 73: '' } },
  eden: { local: 5209, screens: { 73: 'Sala 1', 293: 'Sala 2' } },
  // Arcadia Melzo: five named screens (Webtic also lists an unused plan, 51, left out)
  arcadia: { local: 5085, screens: { 11: 'Acqua', 13: 'Aria', 15: 'Energia', 17: 'Fuoco', 19: 'Terra' } },
  portoastra: { local: 5082, screens: numbered(73, 8) },
  // closed since 2023, its plans are still there
  wiz: { local: 5060, screens: numbered(11, 6, 2) },
  // The main cinema of each province. Webtic lists unused plans too: these are the screens in its programme, or
  // the ones whose seats match the cinema's own figures. Halls with unnumbered seats have no plan (Bauffremont
  // in Caltanissetta, Ritz and Roof in Sanremo).
  'it-torino': { local: 5123, screens: numbered(11, 11, 2) },
  'it-vercelli': { local: 5169, screens: numbered(73, 7) },
  'it-novara': { local: 5215, screens: { 73: '' } },
  'it-cuneo': { local: 5316, screens: numbered(73, 10) },
  'it-asti': { local: 5300, screens: numbered(73, 7) },
  'it-alessandria': { local: 5121, screens: numbered(73, 7) },
  'it-biella': { local: 5475, screens: numbered(73, 3) },
  'it-verbania': { local: 5303, screens: numbered(73, 3) },
  'it-aosta': { local: 5309, screens: numbered(73, 5) },
  'it-genova': { local: 5107, screens: halls(2, 4, 6, 8, 10, 12, 14, 22, 24, 26) },
  'it-imperia': { local: 5074, screens: { 293: 'Ariston' } },
  'it-la-spezia': { local: 5083, screens: numbered(73, 10) },
  'it-bolzano': { local: 5098, screens: numbered(11, 7, 2) },
  'it-trento': { local: 5153, screens: numbered(73, 3) },
  'it-venezia': { local: 5100, screens: numbered(51, 12, 2) },
  'it-rovigo': { local: 5484, screens: numbered(73, 8) },
  'it-udine': { local: 5380, screens: numbered(73, 11) },
  'it-gorizia': { local: 5226, screens: numbered(73, 7) },
  'it-pordenone': { local: 5117, screens: numbered(11, 9, 2) },
  'it-piacenza': { local: 6201, screens: numbered(233, 10) },
  'it-modena': { local: 5103, screens: halls(73, 74, 75, 76, 77, 78, 79, 80, 81, 93) },
  'it-reggio-emilia': { local: 5096, screens: numbered(11, 11, 2) },
  'it-ferrara': { local: 5848, screens: numbered(233, 10) },
  'it-ravenna': { local: 5172, screens: numbered(73, 12) },
  'it-rimini': { local: 5077, screens: halls(73, 74, 75, 76, 77, 78, 85, 86, 87, 88, 89, 90) },
  'it-lucca': { local: 5276, screens: { 73: '' } },
  'it-massa': { local: 5129, screens: numbered(73, 7) },
  'it-pistoia': { local: 5234, screens: { 73: 'Sole', 74: 'Luna', 75: 'Saturno', 93: 'Plutone' } },
  'it-firenze': { local: 5135, screens: numbered(11, 11, 2) },
  'it-pisa': { local: 5293, screens: { 73: 'Venezia', 74: 'Amalfi', 75: 'Pisa', 76: 'Genova', 93: 'Kinzica' } },
  'it-siena': { local: 5256, screens: { 73: '' } },
  'it-arezzo': { local: 5125, screens: numbered(73, 8) },
  'it-prato': { local: 5078, screens: numbered(11, 14, 2) },
  'it-perugia': { local: 5111, screens: numbered(73, 10) },
  'it-pesaro': { local: 5586, screens: numbered(73, 6) },
  'it-ancona': { local: 5583, screens: halls(73, 74, 75, 76, 77, 93, 94, 95, 96) },
  'it-macerata': { local: 5364, screens: { 73: 'Sala 1', 74: 'Sala 2', 75: 'Sala 3', 76: 'Sala 4', 77: 'Sala 5', 79: 'Sala A', 80: 'Sala B', 81: 'Sala C' } },
  'it-fermo': { local: 5222, screens: numbered(11, 8, 2) },
  'it-ascoli-piceno': { local: 5332, screens: halls(73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 94, 113) },
  'it-teramo': { local: 5625, screens: numbered(233, 6) },
  'it-chieti': { local: 5664, screens: numbered(233, 9) },
  'it-isernia': { local: 5787, screens: { 1013: '' } },
  'it-caserta': { local: 5286, screens: numbered(73, 11) },
  'it-bari': { local: 5326, screens: numbered(73, 8) },
  'it-potenza': { local: 5428, screens: numbered(73, 7) },
  'it-matera': { local: 5344, screens: numbered(73, 8) },
  'it-reggio-calabria': { local: 5384, screens: numbered(73, 6) },
  'it-palermo': { local: 5087, screens: halls(13, 53, 55, 57, 59, 61, 63) },
  'it-messina': { local: 5623, screens: numbered(233, 11) },
  'it-agrigento': { local: 5822, screens: { 233: 'Blu', 234: 'Rossa' } },
  'it-caltanissetta': { local: 5756, screens: { 253: 'Blu', 254: 'Rossa', 255: 'Verde' } },
  'it-catania': { local: 5187, screens: numbered(73, 7) },
  'it-ragusa': { local: 5537, screens: halls(73, 93, 94, 95, 96, 97, 98, 99, 100) },
  'it-siracusa': { local: 5637, screens: numbered(233, 5) },
  'it-cagliari': { local: 5631, screens: numbered(233, 8) },
  'it-oristano': { local: 5335, screens: numbered(73, 4) },
  'it-olbia': { local: 5430, screens: { 73: 'Rossa', 74: 'Blu' } },
  'it-tortoli': { local: 5268, screens: numbered(73, 2) },
  'it-iglesias': { local: 5152, screens: halls(73, 74, 75, 76, 77, 78, 93, 94) },
  'it-enna': { local: 5488, screens: numbered(73, 2, 40) },
  'lo-uci-cinemas-azzano-san-paolo-azzano-san-paolo': { local: 5363, screens: numbered(73, 14) },
  'lo-cinelandia-como-como': { local: 5343, screens: numbered(73, 9) },
  'lo-cinelandia-pieve-fissiraga-pieve-fissiraga': { local: 5302, screens: numbered(73, 6) },
  'lo-movie-planet-pavia-san-martino-siccomario': { local: 5170, screens: numbered(73, 5) },
  'lo-multisala-starplex-sondrio-sondrio': { local: 5443, screens: numbered(93, 4) },
  'lo-cinecity-mantova-mantova': { local: 5161, screens: { 11: 'Sala 1', 13: 'Sala 2', 15: 'Sala 3', 17: 'Sala 4', 19: 'Sala 5', 21: 'Sala 6', 23: 'Sala Bios' } },
  'lo-cinema-beltrade-milano': { local: 5269, screens: { 73: '' } },
}

/** Webtic seat type → one letter: S standard, D wheelchair space, A companion, R reserved. */
const KIND = { STANDARD: 'S', DISABILE: 'D', ACCOMPAGNATORE: 'A', RISERVATO: 'R' }

/**
 * Reads a seat's name into the row's label and the seat number (0 = a wheelchair space, "P.D.", which has none).
 * Rows are mostly letters ("B/3", "FILA B POSTO 3") but also numbers ("12/3") or two letters ("AA/3"); the
 * Ariston in Sanremo has G1, G2… for the balcony rows and P1, P2… for the boxes. null = unnumbered seat.
 */
export function seatLabel(alias) {
  const a = alias.replace(/\s+/g, ' ').trim().toUpperCase()
  if (/^P\. ?D\.$/.test(a)) return ['', 0]
  const m = a.match(/^(?:POSTO )?([A-Z]{1,2}|\d{1,2}) ?\/ ?(\d+)[A-Z]?[./]?$/) ?? a.match(/^(?:(?:POLTRONISSIMA|POLTRONA) )?FILA (\w{1,2}) POSTO (\d+)$/) ?? a.match(/^([A-Z])(\d+)\/$/)
  if (m) return [m[1], Number(m[2])]
  const up = a.match(/^(GALLERIA FILA|PALCO) (\d+) POSTO (\d+)$/)
  return up && [up[1][0] + up[2], Number(up[3])]
}

/**
 * Turns Webtic's seat list into rows ordered from the screen backwards. Each row is
 * [label, [[column, seat number, kind?, label?]…]] with columns counted from the left as you face
 * the screen. Wheelchair spaces have no number (0). A seat has its own label when it isn't its row's.
 */
export function toPlan(posti) {
  const seen = new Set()
  const seats = []
  for (const p of posti) {
    const key = `${p.fila}/${p.colonna}`
    if (seen.has(key) || !p.web_visible) continue
    seen.add(key)
    const label = seatLabel(p.alias)
    // places without a number can't be told apart: not a plan to pick a seat on
    if (!label) return null
    seats.push({ fila: p.fila, col: p.colonna, row: label[0], num: label[1], kind: label[1] ? KIND[p.tipologia] ?? 'S' : 'D' })
  }
  if (!seats.length) return null
  // Webtic draws every plan with the screen at the top: its first grid line is the front row,
  // whatever letter it carries (some halls letter from the back), and left is your left.
  const filas = [...new Set(seats.map((s) => s.fila))].sort((a, b) => a - b)
  const minCol = Math.min(...seats.map((s) => s.col)), maxCol = Math.max(...seats.map((s) => s.col))
  const rows = filas.map((f) => {
    const line = seats.filter((s) => s.fila === f).sort((a, b) => a.col - b.col)
    // each grid line takes the label most of its seats carry (wheelchair spaces have none)
    const count = new Map()
    for (const s of line) if (s.row) count.set(s.row, (count.get(s.row) ?? 0) + 1)
    const label = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
    return [label, line.map((s) => {
      const c = s.col - minCol + 1
      if (s.row && s.row !== label) return [c, s.num, s.kind, s.row]
      return s.kind === 'S' ? [c, s.num] : [c, s.num, s.kind]
    })]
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
  const only = process.argv.slice(2)
  const dir = new URL('../src/data/seatmaps/', import.meta.url)
  await mkdir(dir, { recursive: true })
  for (const [id, v] of Object.entries(VENUES)) {
    if (only.length && !only.includes(id)) continue
    // screens with a numeric id come out in id order: the plans keep it
    const plans = await Promise.all(Object.entries(v.screens).map(async ([screen, name]) => {
      const plan = toPlan(await mapSeats(v.local, screen))
      if (!plan) throw new Error(`${id} ${name}: seats without a number`)
      return [name.toLowerCase(), { name, ...plan }]
    }))
    console.log(`${id}: ${plans.map(([, p]) => `${p.name || 'sala unica'} ${p.rows.reduce((a, [, s]) => a + s.length, 0)}`).join(', ')}`)
    await writeFile(new URL(`${id}.json`, dir), JSON.stringify(Object.fromEntries(plans)) + '\n')
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
