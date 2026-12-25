import type { Theater } from '../types'

/**
 * Screens and seats of the cinemas, collected on 2026-12-25 and shown on top of each cinema's page.
 * Only published figures: where none was found the seats are left out, never estimated.
 */
type Info = Pick<Theater, 'halls' | 'seats' | 'screens'>

/** "192 125 -" → Sala 1 (192), Sala 2 (125), Sala 3 (seats unknown). */
const numbered = (list: string): Info => named(Object.fromEntries(list.split(' ').map((n, i) => [`Sala ${i + 1}`, Number(n) || 0])))
/** Halls with their own names; 0 = seats unknown. */
function named(seats: Record<string, number>): Info {
  const halls = Object.entries(seats).map(([name, n]) => (n ? { name, seats: n } : { name }))
  return { halls, screens: halls.length }
}
/** Only the cinema's total is known (or it has a single screen). */
const total = (screens: number, seats?: number): Info => ({ screens, ...(seats ? { seats } : {}) })

/** Counted on the seating plans of Webtic, which sells these cinemas' tickets (wheelchair spaces included). */
const BOOKING: Record<string, string> = {
  'it-torino': '140 140 137 140 270 702 270 140 131 140 132',
  'it-vercelli': '110 110 167 332 167 129 129',
  'it-cuneo': '40 79 80 80 95 95 109 227 273 139',
  'it-asti': '215 69 90 47 87 70 36',
  'it-biella': '218 356 237',
  'it-verbania': '89 88 167',
  'it-aosta': '104 101 39 107 196',
  'it-genova': '61 61 61 90 90 188 90 90 130 130',
  'it-la-spezia': '306 200 200 300 236 244 148 100 200 124',
  'it-bolzano': '141 193 275 197 182 273 142',
  'it-venezia': '70 112 150 190 58 68 58 70 58 190 81 58',
  'it-rovigo': '146 121 121 245 245 121 121 146',
  'it-udine': '132 167 137 132 132 108 101 173 418 173 148',
  'it-gorizia': '144 144 144 144 144 136 371',
  'it-piacenza': '150 167 276 163 314 165 284 124 134 150',
  'it-reggio-emilia': '165 127 109 204 204 109 127 165 145 145 295',
  'it-modena': '378 129 205 205 129 378 129 205 205 129',
  'it-ferrara': '203 94 86 86 94 94 199 303 303 195',
  'it-ravenna': '417 413 233 233 233 233 123 123 105 105 105 105',
  'it-massa': '273 106 117 117 104 247 247',
  'it-firenze': '144 128 160 248 326 416 326 248 159 127 143',
  'it-arezzo': '157 123 123 157 245 337 377 231',
  'it-prato': '238 317 140 140 238 317 260 238 200 289 238 200 140 140',
  'it-perugia': '200 200 200 200 79 79 79 200 200 200',
  'it-pesaro': '119 195 195 140 195 195',
  'it-ancona': '130 207 207 207 207 207 207 205 205',
  'it-ascoli-piceno': '376 236 234 150 150 150 139 120 273 247 71 67',
  'it-fermo': '148 148 344 148 146 146 220 146',
  'it-teramo': '163 94 42 146 138 136',
  'it-chieti': '58 116 154 116 58 96 82 82 96',
  'it-caserta': '188 189 188 188 188 213 213 213 379 233 146',
  'it-bari': '179 674 179 117 152 214 152 117',
  'it-potenza': '287 194 194 194 207 175 48',
  'it-palermo': '375 152 152 152 146 146 146',
  'it-messina': '189 225 316 225 189 189 126 129 104 126 191',
  'it-catania': '157 157 213 213 239 395 317',
  'it-ragusa': '126 126 133 133 133 118 133 126 126',
  'it-siracusa': '580 109 109 150 150',
  'it-cagliari': '72 66 66 165 62 56 56 56',
  'it-oristano': '314 148 290 80',
  'it-tortoli': '173 59',
  'it-iglesias': '115 115 167 167 196 196 260 260',
  'lo-uci-cinemas-azzano-san-paolo-azzano-san-paolo': '425 120 120 120 120 120 120 174 174 174 120 120 290 290',
  'lo-cinelandia-como-como': '85 125 154 73 232 88 94 111 97',
  'lo-cinelandia-pieve-fissiraga-pieve-fissiraga': '86 66 34 35 40 23',
  'lo-movie-planet-pavia-san-martino-siccomario': '148 148 251 251 483',
  'lo-multisala-starplex-sondrio-sondrio': '133 173 238 134',
  'it-rimini': '238 238 238 236 147 147 147 147 236 236 236 236',
  'it-alessandria': '360 162 138 138 138 162 162',
  'it-trento': '89 129 224',
  'it-pordenone': '406 350 233 169 233 350 233 169 233',
  'it-matera': '89 124 158 148 89 76 133 168',
  'it-reggio-calabria': '372 309 86 54 148 102',
}

/** From the cinemas' pages on comingsoon.it: "-" is a hall whose seats aren't given there. */
const LISTINGS: Record<string, string> = {
  'it-savona': '440 183 185 - - -',
  'it-treviso': '500 124 214 228 124 306 228 124 214 228 124 362',
  'it-trieste': '264 214 169 188 169 142 142',
  'it-parma': '516 106 150 106 278 444 150 106 206 106 206 142',
  'it-forli': '346 144 144 80',
  'it-livorno': '412 140 256 308 282 216 140 236 216',
  'it-grosseto': '308 240 240 114 114 114 114',
  'it-terni': '257 257 179 159 409 159 179 257 257',
  'it-napoli': '706 109 361 430 109 109 164 164 190 193 203',
  'it-salerno': '416 258 - - - - 258 333 158 158 333',
  'it-lecce': '446 238 258 322 190 190 322 258 238',
  'lo-the-space-cinema-vimercate-vimercate': '308 144 134 134 274 234 274 528 274 234 274 134 134 144 310 469',
  'it-avellino': '356 189 133 125 - - - 108 237',
  'it-foggia': '410 - - 149 139 139 282 282 139 139 - - 149',
  'it-rieti': '750 220 - 110 50',
  'it-roma': '- 158 380 482 - 244 - 92 92 58 28',
  'it-campobasso': '- - - 214 - 111 - 149',
  'it-brindisi': '135 120 140 140 270 336 145 - - -',
  'it-cosenza': '180 180 180 - 70',
  'lo-anteo-spaziocinema-cremonapo-cremona': '284 258 196 258 160 258 - - - -',
}

const OTHERS: Record<string, Info> = {
  // Brescia: the plans in seatmaps/
  moretto: named({ Astra: 91, Centrale: 26, Adria: 26, Super: 72 }),
  oz: numbered('219 257 259 125 362 125 139 285 139 219'),
  sociale: total(1, 210),
  // Brescia: the comune's list of theatres and halls (Santa Giulia: 272 stalls + 132 balcony)
  santagiulia: { ...total(1, 404), halls: [{ name: 'Sala unica', seats: 404 }] },
  sereno: total(1, 210),
  // the plan in handPlans.ts
  rex: total(1, 364),
  // Webtic plans, halls with their own names
  'it-novara': total(1, 197),
  'it-lucca': total(1, 496),
  'it-siena': total(1, 200),
  'it-isernia': total(1, 318),
  'it-imperia': named({ Ariston: 1937, Ritz: 396, 'Roof 1': 352, 'Roof 2': 129, 'Roof 3': 130, 'Roof 4': 34 }),
  'it-enna': numbered('436 130'),
  'it-pistoia': named({ Sole: 254, Luna: 120, Saturno: 119, Plutone: 97 }),
  'it-pisa': named({ Venezia: 278, Amalfi: 143, Pisa: 303, Genova: 146, Kinzica: 40 }),
  'it-agrigento': named({ Blu: 202, Rossa: 101 }),
  'it-caltanissetta': named({ Bauffremont: 559, Blu: 90, Rossa: 109, Verde: 75 }),
  'it-macerata': named({ 'Sala 1': 247, 'Sala 2': 223, 'Sala 3': 382, 'Sala 4': 223, 'Sala 5': 75, 'Sala A': 229, 'Sala B': 310, 'Sala C': 229 }),
  'lo-cinecity-mantova-mantova': named({ 'Sala 1': 264, 'Sala 2': 263, 'Sala 3': 331, 'Sala 4': 73, 'Sala 5': 153, 'Sala 6': 151, 'Sala Bios': 70 }),
  // Webtic plans, hall names from ComingSoon
  'it-olbia': named({ Rossa: 376, Blu: 90 }),
  // ComingSoon
  'lo-citylife-anteo-milano': named({ Maestoso: 346, Ariston: 147, Aurora: 147, Zenit: 147, Mignon: 147, Capitol: 147, Corallo: 96 }),
  'lo-cinema-beltrade-milano': total(1, 200),
  'it-belluno': total(1, 334),
  'it-trapani': total(1, 700),
  'it-sassari': numbered('- - - -'),
  'it-andria': total(9),
  'lo-multiplex-impero-varese-varese': total(9),
  // the city of Milan's accessibility guide
  'lo-anteo-palazzo-del-cinema-milano': named({ Excelsior: 339, President: 177, Rubino: 85, 'De Amicis': 50, Obraz: 64, Nobel: 18, Ciack: 20, Astra: 185, Abanella: 55, Abadan: 53, Astoria: 80 }),
  // The Space's own company profile, which gives totals; ComingSoon's per-hall figures are missing or far from them
  'it-verona': total(8, 1114),
  'it-vicenza': total(9, 760),
  'it-bologna': total(9, 1777),
  'it-catanzaro': total(7, 1222),
  // number of screens only, from the Ministry of Culture's list
  'it-l-aquila': total(6),
  'it-pescara': total(12),
}

const fromLists = (lists: Record<string, string>) => Object.fromEntries(Object.entries(lists).map(([id, list]) => [id, numbered(list)]))

export const HALLS: Record<string, Info> = { ...fromLists(BOOKING), ...fromLists(LISTINGS), ...OTHERS }
