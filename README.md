# Amira — The Next Chapter / MIDNIGHT RADIO

A static birthday music site with local audio. Start it from the project directory:

```powershell
python serve.py
```

Open http://localhost:8000. The server binds to loopback only and disables directory listings.

## Audio files

Put original audio files directly in `audio/`. After adding or changing files, run:

```powershell
python prepare_mp3.py
```

The script requires FFmpeg on `PATH`. It creates browser-compatible MP3 copies and a manifest in `audio/mp3/`; it does not change or remove source files. The site plays those copies, so playback does not depend on the browser's M4A/AAC codec support.

Supported input extensions are `.mp3`, `.m4a`, `.mp4`, `.aac`, `.wav`, `.ogg`, and `.flac` (subject to the installed FFmpeg codecs). Filenames should follow `Title - Artist(s).extension`; titles are matched to the catalog, including remix/live entries. Open the browser console to inspect `window.audioReport`.

The static site uses `audio/mp3/manifest.json` and does not require directory listings. When deploying, include the complete `audio/mp3/` folder.

## Catalogue and artwork

Songs are grouped by album, newest first. After Hours is split into the standard, Deluxe, and Remixes sections.

Echoes of Silence, House of Balloons, and Thursday use locally optimized WebP artwork variants in `assets/`; their original artwork is retained. Other albums use local files listed in `covers/manifest.json` when available, then request iTunes artwork only as each album approaches the viewport. Artwork metadata is cached in browser storage for 30 days, requests are limited to two at a time, and failed/slow requests leave the placeholder in place. Small track thumbnails use 100px artwork and larger cards use up to 300px artwork. The exact Latin font files are self-hosted as WOFF2 in `assets/fonts/` with their SIL Open Font License. Audio playback uses local files and does not depend on either artwork or fonts.

The hero uses responsive 1200px and 1920px WebP images on mobile and desktop, with the original 4K WebP retained for high-density displays and social previews.

## Caching

The homepage is revalidated on every visit. Versioned CSS and JavaScript URLs are immutable for one year; bump their `?v=` values in `index.html` when changing them. Images and fonts cache for 30 days, and audio for 7 days. Vercel deployments use `vercel.json`; `serve.py` applies the same policy locally.

## Favorites

Favorites are saved in browser `localStorage` and persist after refresh in the same browser.

## Favicon

Both `favicon.svg` and `favicon.ico` are included.

The project does not include commercial recordings. Use only audio files you own or are licensed to use.

## Tests

Run the dependency-free regression tests with:

```powershell
python -m unittest discover -s tests
node --test tests/match.test.js
```
