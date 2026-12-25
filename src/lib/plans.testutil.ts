import { readFileSync, readdirSync } from 'node:fs'
import { addPlans } from './plans'

/** The app downloads the seating plans one cinema at a time; the tests read them all from the folder. */
export function readAllPlans() {
  const dir = 'src/data/seatmaps/'
  for (const f of readdirSync(dir)) addPlans(f.replace('.json', ''), JSON.parse(readFileSync(dir + f, 'utf8')))
}
