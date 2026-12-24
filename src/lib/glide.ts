/** The movement of the drop of glass in the tab bar. Positions are counted in tabs: 0 is the first, 1.5 is halfway between the second and the third. */
export interface Drop { at: number; /** tabs per second */ speed: number; /** how much it is lifted off the bar: 0 at rest, 1 under the finger */ lift: number }

const STIFFNESS = 300
const DAMPING = 27
const LONGEST = 0.9
const FRAME = 1 / 60

/** Under the finger the drop swells; moving, it stretches along the way and thins, like a liquid. */
export function dropTransform({ at, speed, lift }: Drop) {
  const stretch = Math.min(0.22, Math.abs(speed) * 0.016)
  return `translateX(${(at * 100).toFixed(2)}%) scale(${(1 + lift * 0.14 + stretch).toFixed(4)}, ${(1 + lift * 0.16 - stretch * 0.5).toFixed(4)})`
}

/** Where the finger is along the bar; past either end the drop resists and gives only a little. */
export function fingerAt(x: number, left: number, width: number, tabs: number) {
  const at = ((x - left) / width) * tabs - 0.5
  const last = tabs - 1
  if (at < 0) return -0.12 * (1 - Math.exp(at))
  if (at > last) return last + 0.12 * (1 - Math.exp(last - at))
  return at
}

export const nearestTab = (at: number, tabs: number) => Math.max(0, Math.min(tabs - 1, Math.round(at)))

/** One step of the drop running after the finger: quick, but never a jump. */
export function chase(d: Drop, to: number, dt: number): Drop {
  const at = d.at + (to - d.at) * (1 - Math.exp(-dt * 26))
  const speed = d.speed + ((at - d.at) / dt - d.speed) * (1 - Math.exp(-dt * 18))
  return { at, speed, lift: d.lift + (1 - d.lift) * (1 - Math.exp(-dt * 16)) }
}

/**
 * The spring that carries the drop to a tab, worked out beforehand frame by frame: the browser then
 * plays it by itself, so it stays smooth while the new page is being drawn.
 */
export function settle(from: Drop, to: number): { frames: string[]; ms: number } {
  const swell = Math.min(0.6, Math.abs(to - from.at) * 0.5)
  let { at, speed } = from
  const frames = [dropTransform(from)]
  let t = 0
  while (t < LONGEST && (Math.abs(at - to) > 0.002 || Math.abs(speed) > 0.03 || t < 0.25)) {
    for (let i = 0; i < 4; i++) {
      speed += (STIFFNESS * (to - at) - DAMPING * speed) * (FRAME / 4)
      at += speed * (FRAME / 4)
    }
    t += FRAME
    // lifts off on the way, and is laid down on arrival
    const lift = from.lift * Math.exp(-t * 9) + swell * Math.sin(Math.PI * Math.min(1, t / 0.34))
    frames.push(dropTransform({ at, speed, lift }))
  }
  frames.push(dropTransform({ at: to, speed: 0, lift: 0 }))
  return { frames, ms: Math.round((frames.length - 1) * FRAME * 1000) }
}
