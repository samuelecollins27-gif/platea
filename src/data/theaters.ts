import type { Theater } from '../types'

const commons = (file: string, credit: string, license: string, caption?: string): Theater['photo'] => ({
  url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=1000`,
  page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
  credit,
  license,
  caption,
})

/**
 * Cinemas in Brescia. Addresses come from the cinemas' own listings; coordinates were
 * checked against OpenStreetMap (Nominatim) on 2026-12-17. Users can still "Move pin".
 */
export const BRESCIA_THEATERS: Theater[] = [
  { id: 'eden', name: 'Nuovo Eden', city: 'Brescia', area: 'Centro storico', address: 'Via Nino Bixio 9', lat: 45.5444, lon: 10.21739, screens: 2,
    photo: commons('Piazzetta_tra_via_Nino_Bixio_e_via_delle_Battaglie_in_Carmine.jpg', 'Lazzastoria99', 'CC BY-SA 4.0', 'Il Carmine, a due passi dal cinema') },
  { id: 'moretto', name: 'Cinema Moretto', city: 'Brescia', area: 'Centro storico', address: 'Via Moretto 71', lat: 45.53564, lon: 10.21792, screens: 4,
    photo: commons('Via_Moretto_Brescia.jpg', 'Wolfgang Moroder', 'CC BY-SA 3.0', 'Via Moretto') },
  { id: 'sociale', name: 'Cinema Sociale', city: 'Brescia', area: 'Centro storico', address: 'Via Felice Cavallotti 20', lat: 45.53614, lon: 10.22021, screens: 1,
    photo: commons('Sociale_Brescia.jpg', 'BresciaCity', 'CC BY-SA 3.0', 'Teatro Sociale') },
  { id: 'oz', name: 'Multisala Oz', city: 'Brescia', area: 'Chiesanuova', address: 'Via Sorbanella 12', lat: 45.5235, lon: 10.1781 },
  { id: 'santagiulia', name: 'Cinema Santa Giulia', city: 'Brescia', area: 'Villaggio Prealpino', address: 'Via Quinta 4', lat: 45.5823, lon: 10.2349, screens: 1,
    photo: commons('Chiesa_Santa_Giulia_Villaggio_Prealpino_Brescia.jpg', 'Wolfgang Moroder', 'CC BY-SA 3.0', 'Chiesa di Santa Giulia, accanto al cinema') },
  { id: 'sereno', name: 'Cinema Sereno', city: 'Brescia', area: 'Villaggio Sereno', address: 'Traversa XII 158', lat: 45.51058, lon: 10.18694, screens: 1,
    photo: commons('Church_of_San_Giulio_Prete_in_Villaggio_Sereno.jpg', 'CosyCobra', 'CC BY-SA 4.0', 'San Giulio Prete, Villaggio Sereno') },
  { id: 'arena', name: 'Arena Castello', city: 'Brescia', area: 'Castello', address: 'Castello di Brescia', lat: 45.54269, lon: 10.22505, seasonal: true, screens: 1,
    photo: commons('Brescia_Castello_fortificazioni_ingresso_500esco.jpg', 'Wolfgang Moroder', 'CC BY-SA 3.0', 'Castello di Brescia') },
  { id: 'moretto-stelle', name: 'Moretto sotto le stelle', city: 'Brescia', area: 'Centro storico', address: 'Via Moretto 78', lat: 45.53513, lon: 10.22307, seasonal: true, screens: 1,
    photo: commons('Palazzo_Martinengo_Colleoni_di_Malpaga_facciata_notte_Brescia.jpg', 'Wolfgang Moroder', 'CC BY-SA 3.0', 'Palazzo Martinengo Colleoni, sede del MO.CA') },
]
