# GameShelf

The physical games I own, on my phone: do I already have it, have I played it, who borrowed it.
Sibling of [FilamentTracker](https://github.com/paulandrei-123/FilamentTracker), same idea: React + Vite on GitHub Pages,
no server, data on the device, manual backup to Google Drive.

## Run

```
npm install
npm run dev      # local
npm test         # title matching and genre rules
npm run build    # also writes sw.js, so the app opens without signal
```

Pushing to `main` deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions, once).

## Where things are

| File | What it does |
| --- | --- |
| `src/catalog.ts` | Platforms, statuses and genres. Add a platform here and it appears everywhere. |
| `src/text.ts` | Title matching: accents, hyphens, roman numerals, small typos. Covered by tests. |
| `src/lookup.ts` | Descriptions from Wikipedia, genres and platforms from Wikidata, covers from Wikipedia, or from Steam where Wikipedia has no upright box art. No key needed. |
| `src/scan.ts` | Reads the titles in a photo with Gemini. |
| `src/backup.ts` | Export file and Google Drive backup (`gameshelf_backup.json`). |
| `src/db.ts` | IndexedDB: games and covers in separate stores. |

## Good to know

- All GitHub Pages projects of an account share one origin. Database, settings, cache and Drive file names are
  therefore different from FilamentTracker's. The Gemini key and the OAuth client ID saved there are reused.
- Restoring a backup replaces the library on the phone; it does not merge.
