import type { Theater } from '../types'

/**
 * Cinemas in Brescia. Addresses come from the cinemas' own listings;
 * coordinates are approximate and can be corrected in the app ("Move pin").
 */
export const BRESCIA_THEATERS: Theater[] = [
  { id: 'eden', name: 'Nuovo Eden', city: 'Brescia', area: 'Centro storico', address: 'Via Nino Bixio 9', lat: 45.5404, lon: 10.2128 },
  { id: 'moretto', name: 'Cinema Moretto', city: 'Brescia', area: 'Centro', address: 'Via Moretto 71', lat: 45.5352, lon: 10.219 },
  { id: 'sociale', name: 'Cinema Sociale', city: 'Brescia', area: 'Centro', address: 'Via Felice Cavallotti 20', lat: 45.5385, lon: 10.225 },
  { id: 'oz', name: 'Multisala Oz', city: 'Brescia', area: 'Brescia nord', address: 'Via Sorbanella 12', lat: 45.57, lon: 10.2135 },
  { id: 'santagiulia', name: 'Cinema Santa Giulia', city: 'Brescia', area: 'Villaggio Prealpino', address: 'Via Quinta 4', lat: 45.576, lon: 10.232 },
  { id: 'sereno', name: 'Cinema Sereno', city: 'Brescia', area: 'Villaggio Sereno', address: 'Traversa XII 158', lat: 45.508, lon: 10.201 },
  { id: 'arena', name: 'Arena Castello', city: 'Brescia', area: 'Castello', address: 'Castello di Brescia', lat: 45.5445, lon: 10.2265, seasonal: true },
  { id: 'moretto-stelle', name: 'Moretto sotto le stelle', city: 'Brescia', area: 'Centro', address: 'Via Moretto 78', lat: 45.5348, lon: 10.2197, seasonal: true },
]
