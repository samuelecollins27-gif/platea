import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Format } from './types'

export type Lang = 'it' | 'en'
const LANG_KEY = 'platea:lang'


const it = {
  locale: 'it-IT',
  months: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
  monthLetters: ['G', 'F', 'M', 'A', 'M', 'G', 'L', 'A', 'S', 'O', 'N', 'D'],
  weekdays: ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'],
  prog: {
    title: 'In programmazione',
    source: 'Orari dal sito del cinema',
    today: 'oggi',
    tomorrow: 'domani',
    standard: 'Versione normale',
    seen: 'Già visto',
    markSeen: 'L’ho visto: registralo',
    nowOn: (n: number) => (n === 1 ? '1 film in sala' : `${n} film in sala`),
  },
  decimal: ',',
  tagline: 'passaporto del cinema',
  tabs: { map: 'Cinema', import: 'Importa', log: 'Registra', stats: 'Statistiche', data: 'Dati' },
  formats: { Digital: 'Digitale', VO: 'Versione originale', IMAX: 'IMAX', '35mm': '35mm', '70mm': '70mm', 'Open air': 'All’aperto' } as Record<Format, string>,
  noRating: 'senza voto',
  filmTitle: 'Titolo del film',
  seat: 'POSTO',
  summerOnly: 'solo d’estate',
  home: {
    welcomeTitle: 'Ogni film visto sul grande schermo, appuntato dove l’hai visto.',
    welcomeText: 'Parti dal tuo diario di Letterboxd: Platea prende i film che hai taggato 📽️ e ti fa collocare ognuno nel suo cinema.',
    importCta: 'Importa da Letterboxd',
    logCta: 'Registra una visione a mano',
    summary: (films: number, visited: number, total: number): [string, string, string, string] => [String(films), 'film in', String(visited), `cinema su ${total}`],
    waiting: (n: number): string => (n === 1 ? '1 film importato aspetta un cinema.' : `${n} film importati aspettano un cinema.`),
    placeThem: (n: number): string => (n === 1 ? 'Collocalo' : 'Collocali'),
    yours: 'I tuoi cinema',
    notYet: 'Ancora da visitare',
    allCinemas: 'Cinema a Brescia',
    lastVisit: (area: string, date: string) => `${area}, ultima visita ${date}`,
    addMissing: 'Aggiungi un cinema che manca',
    pickAdd: 'Tocca la mappa dove si trova il nuovo cinema.',
    pickMove: 'Tocca la mappa nel punto esatto del cinema.',
    hintAdd: 'Tocca dove si trova il nuovo cinema',
    hintMove: 'Tocca il punto esatto del cinema',
    cancel: 'Annulla',
  },
  map: {
    pinAria: (name: string, n: number) => `${name}, ${n} film`,
    groupLabel: (n: number) => `${n} cinema`,
    groupAria: (n: number, names: string) => `${n} cinema vicini: ${names}. Ingrandisci`,
  },
  theater: {
    back: '‹ Tutti i cinema',
    filmsHere: 'film visti qui',
    avg: 'voto medio',
    first: 'prima visita',
    notes: 'Le tue note sul cinema',
    notesPlaceholder: 'Posti migliori, il bar, quale sala ha l’audio buono…',
    logHere: 'Registra un film qui',
    movePin: 'Sposta il punto',
    stubs: 'Biglietti',
    empty: 'Ancora nessun film qui.',
    addPhoto: 'Aggiungi la tua foto',
    changePhoto: 'Cambia foto',
    removePhoto: 'Togli la mia foto',
    photoBy: (caption: string, credit: string, license: string) => `${caption}. Foto: ${credit}, ${license}`,
    photoError: 'Non riesco a leggere questa foto.',
    screens: (n: number) => (n === 1 ? '1 sala' : `${n} sale`),
  },
  import: {
    title: 'Porta qui il tuo diario di Letterboxd',
    howTo: 'Su letterboxd.com apri Settings, poi Data, poi Export your data (il sito è in inglese). Scegli qui lo ZIP che scarichi, oppure il file diary.csv che contiene.',
    rule: 'Entrano solo i film taggati 📽️ o cinema. Se tagghi un film cinema-eden, finisce da solo al Nuovo Eden.',
    choose: 'Scegli lo ZIP o diary.csv',
    reading: 'Lettura in corso…',
    local: 'Il file viene letto su questo dispositivo, non viene caricato da nessuna parte',
    read: (n: number) => `${n} voci del diario lette`,
    added: (n: number) => `${n} viste al cinema, aggiunte`,
    auto: (n: number) => `${n} collocate in automatico dai tag`,
    skipped: (a: number, b: number) => `${a} senza tag del cinema, ${b} già presenti`,
    noTag: (tags: string) => `Nessun tag del cinema trovato. Tag presenti nel file: ${tags}. Dicci quale usi per il cinema.`,
    tagsTitle: 'Tag dei cinema che puoi usare su Letterboxd',
    formatTags: 'Tag del formato: imax, 70mm, 35mm, vo, open-air',
    pile: (n: number) => `Da collocare (${n})`,
    pileEmpty: 'Niente in attesa: ogni film ha la sua sala.',
    where: 'Dove l’hai visto?',
    pick: 'Scegli un cinema',
    missing: 'Il cinema non è nella lista? Aggiungilo sulla mappa',
    errors: {
      empty: 'Il file è vuoto.',
      noColumns: 'In questo file mancano le colonne Name o Tags. Scegli diary.csv dall’export di Letterboxd (watched.csv non ha i tag).',
      noDiary: 'In questo ZIP non c’è diary.csv. È l’export di Letterboxd?',
      unreadable: 'Impossibile leggere questo file.',
    },
  },
  log: {
    titleNew: 'Registra una visione',
    titleEdit: 'Modifica la visione',
    back: '‹ Indietro',
    film: 'Film',
    filmPlaceholder: 'es. Sentimental Value',
    date: 'Data',
    year: 'Anno del film',
    cinema: 'Cinema',
    notPlaced: 'Non ancora collocato',
    seat: 'Posto',
    screen: 'Sala',
    screenName: (n: number) => `Sala ${n}`,
    otherScreen: 'Altra sala',
    format: 'Formato',
    rating: 'Voto',
    ratingHint: '(tocca di nuovo per mezza stella)',
    starAria: (n: number) => (n === 1 ? '1 stella' : `${n} stelle`),
    note: 'Nota',
    notePlaceholder: 'Con chi eri, il pubblico, la proiezione…',
    needTitle: 'Prima scrivi il titolo del film.',
    save: 'Strappa il biglietto e salva',
    saveEdit: 'Salva le modifiche',
    delete: 'Elimina questa visione',
  },
  stats: {
    title: 'Il tuo anno al buio',
    films: 'film al cinema',
    cinemas: 'cinema timbrati',
    hours: 'ore in sala (stima)',
    avg: 'voto medio',
    home: 'Il tuo cinema di casa',
    homeLine: (n: number, year: number) => `${n} film nel ${year}`,
    perMonth: (year: number) => `Film al mese, ${year}`,
    how: 'Come li hai visti',
    areas: 'Quartieri timbrati',
    wall: (year: number) => `I tuoi film del ${year}`,
  },
  data: {
    title: 'I tuoi dati',
    intro: 'Tutto resta su questo dispositivo, in questo browser. Ogni tanto scarica una copia di sicurezza: serve anche per spostare il diario su un altro telefono o computer.',
    screenings: (n: number) => (n === 1 ? '1 visione' : `${n} visioni`),
    cinemas: (n: number, mine: number) => `${n} cinema (${mine} aggiunti da te)`,
    download: 'Scarica una copia di sicurezza',
    restore: 'Ripristina da una copia',
    restoreConfirm: (n: number) => `Sostituire tutto con questa copia (${n} visioni)?`,
    restored: 'Copia ripristinata.',
    notBackup: 'Questo non è un file di copia di Platea.',
    erase: 'Cancella tutto da questo dispositivo',
    eraseConfirm: 'Cancellare tutte le visioni e le note sui cinema da questo dispositivo?',
    language: 'Lingua',
  },
  toast: {
    placed: (title: string, cinema: string) => `${cinema}: aggiunto ${title}.`,
    saved: (title: string, cinema: string | null) => (cinema ? `${cinema}: biglietto di ${title} salvato.` : `Biglietto di ${title} salvato.`),
    edited: 'Modifiche salvate.',
    pinMoved: 'Posizione aggiornata.',
    cinemaAdded: (name: string, id: string) => `${name} aggiunto. Il suo tag su Letterboxd è cinema-${id}.`,
    deleteConfirm: (title: string) => `Eliminare ${title}?`,
    askName: 'Come si chiama il cinema?',
    askArea: 'Quartiere o città (facoltativo)',
  },
}

export type Dict = typeof it

const en: Dict = {
  locale: 'en-GB',
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  monthLetters: ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'],
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  prog: {
    title: 'Now showing',
    source: 'Times from the cinema’s website',
    today: 'today',
    tomorrow: 'tmrw',
    standard: 'Standard',
    seen: 'Seen',
    markSeen: 'I saw it: log it',
    nowOn: (n) => (n === 1 ? '1 film showing' : `${n} films showing`),
  },
  decimal: '.',
  tagline: 'cinema passport',
  tabs: { map: 'Cinemas', import: 'Import', log: 'Log', stats: 'Stats', data: 'Data' },
  formats: { Digital: 'Digital', VO: 'Original language', IMAX: 'IMAX', '35mm': '35mm', '70mm': '70mm', 'Open air': 'Open air' },
  noRating: 'no rating',
  filmTitle: 'Film title',
  seat: 'SEAT',
  summerOnly: 'summer only',
  home: {
    welcomeTitle: 'Every film you’ve seen on a big screen, pinned where you saw it.',
    welcomeText: 'Start with your Letterboxd diary: Platea keeps the films you tagged 📽️ and lets you place each one in its cinema.',
    importCta: 'Import from Letterboxd',
    logCta: 'Log a screening by hand',
    summary: (films, visited, total) => [String(films), films === 1 ? 'film in' : 'films in', String(visited), `of ${total} cinemas`],
    waiting: (n) => (n === 1 ? '1 imported film is waiting for a cinema.' : `${n} imported films are waiting for a cinema.`),
    placeThem: (n) => (n === 1 ? 'Place it' : 'Place them'),
    yours: 'Your cinemas',
    notYet: 'Not yet visited',
    allCinemas: 'Cinemas in Brescia',
    lastVisit: (area, date) => `${area}, last visit ${date}`,
    addMissing: 'Add a cinema that’s missing',
    pickAdd: 'Tap the map where the new cinema is.',
    pickMove: 'Tap the map at the cinema’s exact spot.',
    hintAdd: 'Tap where the new cinema is',
    hintMove: 'Tap the cinema’s exact spot',
    cancel: 'Cancel',
  },
  map: {
    pinAria: (name, n) => `${name}, ${n} ${n === 1 ? 'film' : 'films'}`,
    groupLabel: (n) => `${n} cinemas`,
    groupAria: (n, names) => `${n} cinemas close together: ${names}. Zoom in`,
  },
  theater: {
    back: '‹ All cinemas',
    filmsHere: 'films here',
    avg: 'avg rating',
    first: 'first visit',
    notes: 'Your venue notes',
    notesPlaceholder: 'Best seats, the bar, which screen has the good sound…',
    logHere: 'Log a film here',
    movePin: 'Move pin',
    stubs: 'Ticket stubs',
    empty: 'No films here yet.',
    addPhoto: 'Add your photo',
    changePhoto: 'Change photo',
    removePhoto: 'Remove my photo',
    photoBy: (caption, credit, license) => `${caption}. Photo: ${credit}, ${license}`,
    photoError: 'Couldn’t read that photo.',
    screens: (n) => (n === 1 ? '1 screen' : `${n} screens`),
  },
  import: {
    title: 'Bring your Letterboxd diary',
    howTo: 'On letterboxd.com go to Settings, Data, Export your data. Pick the ZIP you get, or diary.csv from inside it.',
    rule: 'Only entries tagged 📽️ or cinema come in. Tag a film cinema-eden and it lands at Nuovo Eden by itself.',
    choose: 'Choose export ZIP or diary.csv',
    reading: 'Reading…',
    local: 'Read on this device, nothing is uploaded',
    read: (n) => `${n} diary entries read`,
    added: (n) => `${n} seen at the cinema, added`,
    auto: (n) => `${n} placed automatically from tags`,
    skipped: (a, b) => `${a} without a cinema tag, ${b} already here`,
    noTag: (tags) => `No cinema tag found. Tags in this file: ${tags}. Tell us which one you use for the cinema.`,
    tagsTitle: 'Cinema tags you can use on Letterboxd',
    formatTags: 'Format tags: imax, 70mm, 35mm, vo, open-air',
    pile: (n) => `Unplaced (${n})`,
    pileEmpty: 'Nothing waiting. Every film has a home.',
    where: 'Where did you see it?',
    pick: 'Pick a cinema',
    missing: 'Cinema not in the list? Add it on the map',
    errors: {
      empty: 'That file is empty.',
      noColumns: 'This file has no Name or Tags column. Pick diary.csv from the Letterboxd export (watched.csv has no tags).',
      noDiary: 'No diary.csv found inside that ZIP. Is it the Letterboxd export?',
      unreadable: 'Could not read that file.',
    },
  },
  log: {
    titleNew: 'Log a screening',
    titleEdit: 'Edit screening',
    back: '‹ Back',
    film: 'Film',
    filmPlaceholder: 'e.g. Sentimental Value',
    date: 'Date',
    year: 'Year of film',
    cinema: 'Cinema',
    notPlaced: 'Not placed yet',
    seat: 'Seat',
    screen: 'Screen',
    screenName: (n) => `Screen ${n}`,
    otherScreen: 'Other screen',
    format: 'Format',
    rating: 'Rating',
    ratingHint: '(tap again for a half star)',
    starAria: (n) => (n === 1 ? '1 star' : `${n} stars`),
    note: 'Note',
    notePlaceholder: 'Who you went with, the crowd, the projection…',
    needTitle: 'Give the film a title first.',
    save: 'Tear the stub, save it',
    saveEdit: 'Save changes',
    delete: 'Delete this screening',
  },
  stats: {
    title: 'Your year in the dark',
    films: 'films at the cinema',
    cinemas: 'cinemas stamped',
    hours: 'hours in the seat (est.)',
    avg: 'average rating',
    home: 'Your home screen',
    homeLine: (n, year) => `${n} ${n === 1 ? 'film' : 'films'} in ${year}`,
    perMonth: (year) => `Films per month, ${year}`,
    how: 'How you watched',
    areas: 'Neighbourhoods stamped',
    wall: (year) => `Your ${year} films`,
  },
  data: {
    title: 'Your data',
    intro: 'Everything lives on this device, in this browser. Download a backup now and then, and use it to move your diary to another phone or computer.',
    screenings: (n) => `${n} ${n === 1 ? 'screening' : 'screenings'}`,
    cinemas: (n, mine) => `${n} cinemas (${mine} added by you)`,
    download: 'Download backup',
    restore: 'Restore from backup',
    restoreConfirm: (n) => `Replace everything with this backup (${n} screenings)?`,
    restored: 'Backup restored.',
    notBackup: 'That is not a Platea backup file.',
    erase: 'Erase everything on this device',
    eraseConfirm: 'Erase all screenings and cinema notes on this device?',
    language: 'Language',
  },
  toast: {
    placed: (title, cinema) => `${title} pinned to ${cinema}.`,
    saved: (title, cinema) => (cinema ? `Stub saved. ${title} is now part of ${cinema}.` : `Stub saved: ${title}.`),
    edited: 'Saved.',
    pinMoved: 'Pin moved.',
    cinemaAdded: (name, id) => `${name} added. Its Letterboxd tag is cinema-${id}.`,
    deleteConfirm: (title) => `Delete ${title}?`,
    askName: 'Name of the cinema?',
    askArea: 'Neighbourhood or town (optional)',
  },
}

export const DICTS: Record<Lang, Dict> = { it, en }

function initialLang(): Lang {
  const saved = localStorage.getItem(LANG_KEY)
  return saved === 'en' || saved === 'it' ? saved : 'it'
}

const Ctx = createContext<{ lang: Lang; t: Dict; setLang: (l: Lang) => void }>({ lang: 'it', t: it, setLang: () => {} })

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initialLang)
  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang)
    document.documentElement.lang = lang
    document.title = lang === 'it' ? 'Platea · passaporto del cinema' : 'Platea · cinema passport'
  }, [lang])
  return <Ctx.Provider value={{ lang, t: DICTS[lang], setLang }}>{children}</Ctx.Provider>
}

export const useI18n = () => useContext(Ctx)

export function fmtDate(iso: string, t: Dict): string {
  const [y, m, d] = iso.split('-')
  if (!y || !m || !d) return iso
  return `${Number(d)} ${t.months[Number(m) - 1]} ${y}`
}

export function fmtDecimal(n: number, t: Dict): string {
  return n.toFixed(1).replace('.', t.decimal)
}

export function stars(rating: number | undefined, t: Dict): string {
  if (!rating) return t.noRating
  return '★'.repeat(Math.floor(rating)) + (rating % 1 >= 0.5 ? '½' : '')
}

