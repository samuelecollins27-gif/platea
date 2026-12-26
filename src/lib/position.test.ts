import { beforeEach, describe, expect, it, vi } from 'vitest'

type Ok = (p: { coords: { latitude: number; longitude: number } }) => void
type No = (e: { code: number; PERMISSION_DENIED: number }) => void
let box: Map<string, string>
let read: ReturnType<typeof vi.fn>

const load = async () => { vi.resetModules(); return import('./position') }
const here: (ok: Ok) => void = (ok) => ok({ coords: { latitude: 45.5391, longitude: 10.2202 } })
const denied = (_: Ok, no: No) => no({ code: 1, PERMISSION_DENIED: 1 })
const timeout = (_: Ok, no: No) => no({ code: 3, PERMISSION_DENIED: 1 })

beforeEach(() => {
  box = new Map()
  read = vi.fn()
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: read } })
})

describe('the position is asked once', () => {
  it('is still to ask on a new device, and after a yes never again', async () => {
    read.mockImplementation(here)
    const p = await load()
    expect(p.neverAsked()).toBe(true)
    p.locate()
    expect(p.neverAsked()).toBe(false)
    expect(JSON.parse(box.get('platea:near')!)).toEqual({ lat: 45.54, lon: 10.22 })
    expect((await load()).neverAsked()).toBe(false)
  })
  it('remembers «Non ora»', async () => {
    (await load()).refusePosition()
    expect((await load()).neverAsked()).toBe(false)
    expect(read).not.toHaveBeenCalled()
  })
  it('does not ask who had it on before', async () => {
    box.set('platea:near', '{"lat":45.5,"lon":10.2}')
    expect((await load()).neverAsked()).toBe(false)
  })
  it('goes off when the phone says no, but not when a reading just fails', async () => {
    const p = await load()
    read.mockImplementation(timeout)
    p.locate()
    expect(box.get('platea:nearOn')).toBe('1')
    read.mockImplementation(denied)
    p.locate(true)
    expect(box.get('platea:nearOn')).toBe('0')
    expect(p.neverAsked()).toBe(false)
  })
  it('ignores a reading that comes after it was turned off', async () => {
    let late: Ok = () => {}
    read.mockImplementation((ok: Ok) => { late = ok })
    const p = await load()
    p.locate()
    p.forgetPosition()
    here(late)
    expect(box.has('platea:near')).toBe(false)
  })
})
