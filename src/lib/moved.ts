import { useEffect, useState } from 'react'

const EVENT = 'platea:moved'
let address: string | null = null

/**
 * version.json answered from another site: Platea has a new address, and this is the old one, opened
 * from the copy kept on the device (see scripts/sw-template.js). null = it is still here.
 */
export function newAddress(answered: string, asked: string): string | null {
  const [there, here] = [new URL('./', answered), new URL('./', asked)]
  return there.protocol === 'https:' && there.origin !== here.origin ? there.href : null
}

export function setMoved(to: string) {
  address = to
  window.dispatchEvent(new Event(EVENT))
}

/** The new address, once known. */
export function useMoved() {
  const [to, setTo] = useState(address)
  useEffect(() => {
    const on = () => setTo(address)
    on()
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  return to
}

/** Links to the new address open it on signing in, not on creating an account. */
export const SIGN_IN = '#accedi'
