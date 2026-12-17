import type { Theater } from '../types'

/** <option>s for a cinema picker, grouped by town: Brescia first, then the rest of Lombardy A–Z. */
export function CinemaOptions({ theaters }: { theaters: Theater[] }) {
  const byCity = new Map<string, Theater[]>()
  for (const t of theaters) {
    const city = t.custom || !t.city ? '—' : t.city
    byCity.set(city, [...(byCity.get(city) ?? []), t])
  }
  const cities = [...byCity.keys()].sort((a, b) => (a === 'Brescia' ? -1 : b === 'Brescia' ? 1 : a.localeCompare(b, 'it')))
  return (
    <>
      {cities.map((c) => (
        <optgroup key={c} label={c}>
          {byCity.get(c)!.sort((a, b) => a.name.localeCompare(b.name, 'it')).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </optgroup>
      ))}
    </>
  )
}
