# Amira — The Next Chapter / MIDNIGHT RADIO

A static, offline-first birthday music experience. Run it from this directory:

```powershell
python -m http.server 8000
```

Open http://localhost:8000. The site itself needs no internet connection to play music.

## Adding your music

Copy your audio files into the `audio` folder as they are — **no renaming needed**. The player reads the folder when the page opens and matches each file to a song by its title, so a song can never play the wrong track.

Expected filename pattern (the pattern in your folder already): `Title - Artist(s).m4a`, e.g.

- `Blinding Lights - The Weeknd.m4a`
- `Starboy - The Weeknd, Daft Punk.m4a`
- `House Of Balloons _ Glass Table Girls - The Weeknd.m4a` (`_` stands for `/` or `?`)
- `Final Lullaby - Bonus Track - The Weeknd.m4a`

`.m4a`, `.mp3`, `.mp4`, `.aac`, `.wav`, `.ogg` and `.flac` all work, and mixed formats are fine. Capitals, apostrophes, `feat.` credits, `Pt.`/`Part` and `Bonus Track` suffixes are ignored when matching. Remixes/live versions have their own entries under **After Hours (Remixes)** and **My Dear Melancholy,** (After Hours – The Blaze Remix, Blinding Lights – Chromatics Remix, Call Out My Name – A Cappella, Heartless – Remix, Heartless – Vapor Wave Remix, Save Your Tears – OPN Remix, Scared to Live – SNL Live).

- A song with no file shows **Missing** and tells you which title isn't in the folder instead of playing something else.
- A file that doesn't match any song (or a second copy of one) appears at the bottom under **Other files in the audio folder**, still playable.
- Open the browser console (F12) to see a report: how many files were found, matched, missing, or unmatched (`window.audioReport`).

## Run it

```
python serve.py
```

Open http://localhost:8000. Use `serve.py` rather than `python -m http.server`: it supports seeking inside long songs, which the plain server does not. If you host the site elsewhere where folder listings are disabled, add an `audio/manifest.json` containing a JSON list of the filenames and the player will use that instead.

## Catalogue and order

Songs are grouped by album, newest first. After Hours is split into the standard, Deluxe and Remixes sections.

## Song covers

Run `python serve.py`. Each song shows the picture embedded in its own file (`.m4a`, `.mp4`, `.mp3`). Songs without one use `covers/<album-name>.jpg`; `python get_covers.py` downloads those once (needs internet).

## Favorites

Tap the heart beside a track or in the player. Favorites are saved in browser `localStorage` and persist after refresh in the same browser.

## Favicon

Both `favicon.svg` and `favicon.ico` are included.

## Quick import from your computer

**Choose music folder** lets you pick a folder in the browser without copying files into the project; it uses the same title matching. It lasts until the page is refreshed.

The project does not include any commercial recordings. Add audio files you own or are licensed to use.


Hero artwork: `assets/weeknd-amira-8k.webp` is the 8K-upscaled Weeknd portrait used as the hero background. The CSS keeps the portrait on the right with a dark gradient behind the birthday copy.
