# Platea · cinema passport

A personal film diary for the films you watch **at the cinema**, pinned to the theater where you watched them.
Starts with the cinemas of Brescia; you can add any other cinema from the map.

## What it does

- **Map** of your cinemas (OpenStreetMap tiles), with a pin per cinema showing how many films you've seen there.
- **Cinema pages** with your ticket stubs, average rating, first visit and your own venue notes. "Move pin" fixes a cinema's position.
- **Letterboxd import**: pick the export ZIP (or `diary.csv` from inside it). Only diary entries tagged `📽️` (also 🎬, 🎟️), `cinema`
  or `cinema-<id>` are imported. `cinema-<id>` (e.g. `cinema-eden`) places the film at that cinema automatically;
  `imax`, `70mm`, `35mm`, `vo`, `open-air` set the format. Everything else lands in an "unplaced" pile.
  Re-importing a newer export only adds new entries.
- **Log a screening**: film, date, cinema, seat, format, half-star rating, note.
- **Stats** per year: films, cinemas, months, formats, home screen, neighbourhoods.
- **Data**: everything is saved in the browser on your device (localStorage). Download a JSON backup and restore it on another device.

### Cinema tags

| Tag | Cinema |
| --- | --- |
| `cinema-eden` | Nuovo Eden, Via Nino Bixio 9 |
| `cinema-moretto` | Cinema Moretto, Via Moretto 71 |
| `cinema-sociale` | Cinema Sociale, Via Felice Cavallotti 20 |
| `cinema-oz` | Multisala Oz, Via Sorbanella 12 |
| `cinema-santagiulia` | Cinema Santa Giulia, Villaggio Prealpino |
| `cinema-sereno` | Cinema Sereno, Villaggio Sereno |
| `cinema-arena` | Arena Castello (summer) |
| `cinema-moretto-stelle` | Moretto sotto le stelle (summer) |

Pin positions are approximate; use "Move pin" on a cinema's page to correct them.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (CSV parsing, Letterboxd import)
npm run build   # static site in dist/
```

Stack: Vite, React, TypeScript, Leaflet (react-leaflet), JSZip. No backend.
