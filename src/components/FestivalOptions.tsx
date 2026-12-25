import { FESTIVALS } from '../lib/festivals'

/** <option>s for the festivals: the known ones, then those written by hand. */
export function FestivalOptions({ custom }: { custom: string[] }) {
  return (
    <>
      {FESTIVALS.map((f) => <option key={f.id} value={f.id}>{f.fullName}</option>)}
      {custom.map((name) => <option key={name} value={name}>{name}</option>)}
    </>
  )
}
