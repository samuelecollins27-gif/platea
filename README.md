# Platea · cinema passport

A personal film diary for the films you watch **at the cinema**, pinned to the theater where you watched them.
Starts with the cinemas of Brescia; you can add any other cinema from the map.

## What it does

- **Map** of your cinemas (MapLibre, OpenFreeMap tiles), with a pin per cinema showing how many films you've seen there.
- **Cinema pages** with your ticket stubs, average rating, first visit, and your own photo.
- **Letterboxd import**: pick the export ZIP (or `diary.csv` from inside it). Only diary entries tagged `📽️` (also 🎬, 🎟️), `cinema`
  or `cinema-<id>` are imported. `cinema-<id>` (e.g. `cinema-eden`) places the film at that cinema automatically;
  `imax`, `70mm`, `35mm`, `vo`, `open-air` set the format. Everything else lands in an "unplaced" pile.
  Re-importing a newer export adds new entries, links films you had logged by hand, and follows what changed on Letterboxd
  (rating, date, tags) without undoing what you changed here.
- **Log a screening**: film, date (or just the year, when that is all you remember), cinema, seat, format, half-star rating.
- **Stats** per year: films, cinemas, months, formats, home screen, neighbourhoods.
- **Friends**: add friends by username and see each other's cinema map and statistics (`supabase/friends.sql`).
- **Privacy**: `privacy.html` says what is kept and why; people delete their own account from Dati (`supabase/delete-account.sql`).
- **Data**: everything is saved in the browser on your device (localStorage). The first launch asks you to create an account, which keeps phone and computer in sync by itself; you can also carry on without one
  through Supabase (`supabase/setup.sql`, keys in `src/config.ts`), or, without an account, download a JSON backup.
- **Offline**: a service worker (`scripts/sw-template.js`, written by `vite.config.ts`) keeps the app
  on the device. Map tiles, posters and plots need a connection.

"Forgot password" emails are sent by Supabase: the app's address must be in Authentication → URL Configuration, and the
built-in mailer is heavily limited, so real use needs a custom SMTP server there.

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

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (import, merge, storage, labels)
npm run build   # static site in dist/
```

Stack: Vite, React, TypeScript, MapLibre GL, JSZip, Supabase (sync and friends).

Cinemas without a photo show a stock one (src/lib/backdrops.ts): Flickr photos under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), cropped and toned, credited on the page.

The cinemas of Italy (`src/data/italia.json`, `province.json`, `lombardia.json`) and the building outlines (`outlines.json`) are built from open data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), and [Overture Maps](https://overturemaps.org/) places. These files stay available under the ODbL.

The main cinemas of the world (`src/data/world.json`) were chosen by hand; their positions come from OpenStreetMap (© OpenStreetMap contributors, ODbL), checked against Overture Maps and Wikidata.
