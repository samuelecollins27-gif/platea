import type { Lang } from '../i18n'
import { niceTitle } from './showtimes'

/** Genres as the cinemas' sites write them, for the English app. */
const GENRES: Record<string, string> = {
  animazione: 'Animation', avventura: 'Adventure', azione: 'Action', biografico: 'Biography', commedia: 'Comedy', 'commedia romantica': 'Romantic comedy',
  concerto: 'Concert', crime: 'Crime', documentario: 'Documentary', dramma: 'Drama', drammatico: 'Drama', famiglia: 'Family', fantascienza: 'Sci-fi',
  fantasy: 'Fantasy', giallo: 'Mystery', guerra: 'War', horror: 'Horror', mistero: 'Mystery', musica: 'Music', musicale: 'Musical', noir: 'Noir',
  poliziesco: 'Crime', romanzo: 'Romance', romantico: 'Romance', sentimentale: 'Romance', sportivo: 'Sport', storia: 'History', storico: 'History',
  'televisione film': 'TV film', thriller: 'Thriller', western: 'Western',
}

/** The other way round, for the Irish cinema's English genres in the Italian app. */
const GENRES_IT: Record<string, string> = {
  action: 'Azione', adventure: 'Avventura', animation: 'Animazione', biography: 'Biografico', comedy: 'Commedia', concert: 'Concerto', 'music concert': 'Concerto', crime: 'Crime',
  documentary: 'Documentario', drama: 'Drammatico', family: 'Famiglia', history: 'Storico', music: 'Musica', musical: 'Musicale', mystery: 'Giallo', romance: 'Romantico',
  'science fiction': 'Fantascienza', 'sci-fi': 'Fantascienza', sport: 'Sportivo', theatre: 'Teatro', war: 'Guerra',
}

/** The film's first genre, in the app's language. */
export function genreLabel(genre: string | undefined, lang: Lang): string {
  const first = (genre ?? '').split(',')[0].trim()
  return (lang === 'en' ? GENRES : GENRES_IT)[first.toLowerCase()] ?? first
}

/** The cinema's version label ("O.V. sub ita", "OSPITE IN SALA"), in the app's language. */
export function versionLabel(v: string, lang: Lang): string {
  if (lang === 'it') return niceTitle(v)
  if (/ospite in sala/i.test(v)) return 'Guest in attendance'
  if (/film in inglese/i.test(v)) return 'In English'
  const en = v.replace(/o\.\s?v\.\s*sub\.?\s*ita\w*/i, 'original version, Italian subtitles').replace(/o\.\s?v\./i, 'original version').replace(/versione originale/i, 'original version')
  return en === v ? niceTitle(v) : en.replace(/^o/, 'O')
}
