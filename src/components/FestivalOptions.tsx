import { FESTIVALS } from '../lib/festivals'

/** <option>s for the festivals: the known ones, then those written by hand. `keyed` wraps the id for pickers that also hold cinemas. */
export function FestivalOptions({ custom, keyed = (id) => id }: { custom: string[]; keyed?: (id: string) => string }) {
  return (
    <>
      {FESTIVALS.map((f) => <option key={f.id} value={keyed(f.id)}>{f.fullName}</option>)}
      {custom.map((name) => <option key={name} value={keyed(name)}>{name}</option>)}
    </>
  )
}
