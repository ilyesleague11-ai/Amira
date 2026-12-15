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

Echoes of Silence, House of Balloons, and Thursday use local artwork in `assets/`. Other albums use local files listed in `covers/manifest.json` when available, then try the iTunes Search API and fall back to a placeholder. Run `python get_covers.py` to download album artwork into `covers/` and update its manifest; this requires internet access. Google Fonts are also loaded remotely; audio playback itself uses local files.

The hero uses `assets/weeknd-xo-cinematic-4k.webp`.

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
