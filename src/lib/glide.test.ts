import { describe, expect, it } from 'vitest'
import { chase, dropTransform, fingerAt, nearestTab, settle } from './glide'

const at = (frame: string) => Number(/translateX\((-?[\d.]+)%/.exec(frame)![1]) / 100

describe('the drop in the tab bar', () => {
  it('sits on the tab under the finger', () => {
    expect(fingerAt(50, 0, 500, 5)).toBe(0)
    expect(fingerAt(250, 0, 500, 5)).toBe(2)
  })
  it('gives only a little past the ends', () => {
    expect(fingerAt(-400, 0, 500, 5)).toBeGreaterThan(-0.13)
    expect(fingerAt(900, 0, 500, 5)).toBeLessThan(4.13)
    expect(nearestTab(fingerAt(900, 0, 500, 5), 5)).toBe(4)
    expect(nearestTab(fingerAt(-400, 0, 500, 5), 5)).toBe(0)
  })
  it('catches up with the finger without a jump', () => {
    let d = { at: 0, speed: 0, lift: 0 }
    const first = chase(d, 3, 1 / 60)
    expect(first.at).toBeLessThan(1.2)
    for (let i = 0; i < 40; i++) d = chase(d, 3, 1 / 60)
    expect(d.at).toBeCloseTo(3, 2)
  })
  it('starts where it was and comes to rest on the tab, within a second', () => {
    const { frames, ms } = settle({ at: 0.4, speed: 6, lift: 1 }, 3)
    expect(at(frames[0])).toBeCloseTo(0.4)
    expect(frames.at(-1)).toBe(dropTransform({ at: 3, speed: 0, lift: 0 }))
    expect(at(frames.at(-2)!)).toBeCloseTo(3, 1)
    expect(ms).toBeLessThan(1000)
    expect(Math.max(...frames.map(at))).toBeLessThan(3.2)
  })
})
