# Set List Tool

A derivative of `RC-505/index.html`, built in this parent folder as the RC-505 companion's setlist-focused successor. The original `RC-505/` folder is untouched.

## Start it

Double-click **`start.cmd`**, or run `node server.js` in this folder and open **http://localhost:3000**.

`RC-505/` is connected automatically — there is no folder picker and no manual manifest step. `server.js` scans `RC-505/` live on every catalog request and streams the WAVs; hit **Refresh** in the header after adding new dumps. Tone.js 14.7.77 is vendored in `vendor/Tone.js`, so it works completely offline.

## GitHub Pages

Published at **https://vicdrose.github.io/setlist-tool/** from the `main` branch (root directory). Because GitHub Pages has a 1 GB published-site limit, the selected audio folders committed in this repo are published: **`RC-505/faves combined/`** (5-stem RC-505 dumps), top-level **`beats/`** and **`singles/`** for single-track audio, and **`set lists/`** for saved set list JSONs. The rest of the local collection stays out via `.gitignore` and is still available locally with `start.cmd`.

`catalog.json` is generated automatically by `.github/workflows/update-catalog.yml` (via `node generate-catalog.js`) whenever `RC-505/**`, `beats/**`, `singles/**`, or `set lists/**` changes. The page prefers the live `api/catalog` from `server.js` locally and falls back to `catalog.json` on Pages. GitHub Pages caches `index.html` for about 10 minutes; the page auto-bypasses a stale copy once per browser session, and **Reload App** in the header forces a fresh load (the header also shows the current version tag).

## Features

- **Collapsible panels:** every panel (Set List, DJ 2-Deck / 5-Track Mixer player, Beat Browser) has a ▶ caret to collapse or expand it; the state is remembered in this browser. The active player sits **above** the Beat Browser so you can collapse the browser while performing.
- **Master MUTE / SOLO:** master-bus parent controls (in the transport bar, and in the Master block of the 5-Track Mixer). MUTE cuts all output and SOLO passes the full mix through without changing any individual deck/stem/track mute or solo flags. They affect both the DJ 2-Deck player and the 5-Track / 1-track player.
- **Beat browser:** folder-based (no "All dates"). Pick a folder like `faves combined`, `beats`, or `singles`, filter by text, click a beat to audition it, ↑/↓ and Random navigation.
- **Set list:** collapsible ▶/▼ section above the Beat Browser; `+ Set` appends beats in order; drag rows or use ↑/↓ to reorder; click a row to load it; **Play Set** plays through the list with automatic advance when each beat ends; **Loop set**, Import/Export JSON, and automatic browser-local persistence. Type a name in the **Set list name** field to rename the current set list (saved in the exported JSON and its filename). **Saved Sets…** loads any JSON from the repo's `set lists/` folder directly into the active set list (both locally and on Pages). To archive a set list in the repo, click **Export**, copy the downloaded JSON into `set lists/`, and commit/push.
- **Per-beat volume (0–800%):** every set list row has its own VOL slider (0–800%, `1×` resets to 100%) so quiet beats can be boosted up to 8× and loud ones turned down (e.g. 80%). Saved automatically in browser storage and written to each item as `volume` (linear multiplier, e.g. `4` for 400%) in exported/imported set list JSON; older JSON without `volume` defaults to `1` (100%). Applies in both Stem Mixer mode and DJ 2-Deck mode (Chrome/Edge use per-deck Web Audio gain with `AudioContext.setSinkId()` so boosts above 100% keep per-deck output routing).
- **Repo-backed single-track folders:** drop audio files (WAV/MP3/OGG/M4A/AAC/FLAC/WebM/AIFF) into top-level `beats/` or `singles/`, hit **Refresh** (or regenerate `catalog.json`), and they show up as 1-track beats you can add to the set list like any other beat. Commit/push those files to grow the library on GitHub over time.
- **+ Local Import:** (or drag-and-drop audio files anywhere on the page) imports a file as a 1-track beat saved only in this browser's IndexedDB (not added to the repo). Useful for quick tryouts; delete with `×`.
- **DJ 2-Deck mode (Pioneer DDJ-SB2):** switch to **DJ 2-Deck** to get two independent deck players (A/B). Load tracks directly from the set list (click a row to load the armed deck, or use A/B buttons). Each deck has play/pause, cue, seek, volume, tempo, and loop. Each deck can be routed to a different audio output device via the browser’s output selector (e.g. Deck A → speakers, Deck B → DDJ-SB2 headphones) so you can cue in headphones and play to master. When a 5-track RC-505 beat is loaded, the deck shows all 5 tracks with per-track **Mute / Solo / Volume** controls (1-track beats stay simple). (Per-deck output selection requires Chrome/Edge on a secure context; allow audio-device permission when prompted.)
- **Loop Region:** waveform editor with draggable START/END handles (or exact second inputs) to trim the looping section of any beat — especially useful for imported/single-track beats that aren't clean loops. Loop points are applied live to all loaded stems, saved per beat, and used for auto-advance and progress.
- **Carried over from the RC-505 tool:** 5-stem synced Tone.js playback, per-track volume/mute/solo/filter/delay/reverb + master volume/FX, tempo slider, seekable progress bar, and Novation Launch Control XL (factory Template 1) Web MIDI mapping. Full-width Master (with MIDI Controller underneath) sits above the five full-width track strips; a one-track beat switches the mixer to a single full-width track player.

## Folder layout expected

```
<this folder>/
  index.html
  server.js
  start.cmd
  vendor/Tone.js
  RC-505/
    faves combined/                 (5-stem RC-505 dump)
      WAVE/
        001_1/001_1.WAV             (or loose 001_1.WAV)
        001_2/001_2.WAV
        ...
  beats/                          (single-track beats; grows over time)
    my loop.wav
  singles/                        (single-track DJ singles; grows over time)
    some song.mp3
  set lists/                      (saved set list JSONs, loadable via "Saved Sets…")
    my set.json
```

- **RC-505 stem folders:** Beat/stem folders or files named `<beat>_<stem>` (or `<beat>-<stem>`) are grouped into beats of up to 5 stems. Dumps that hold `<beat>_<stem>` folders directly (like `WAVE - favs 2 bkup`) are also recognized.
- **Single-track folders:** Audio files placed directly inside `beats/` or `singles/` are listed as 1-track beats. This is the easy way to grow a library in the repo.

## Uploading large beats (over 25 MB)

GitHub's **25 MiB limit applies only to dragging files into the github.com web uploader**. Pushing with Git (`git add`, `git commit`, `git push`, or GitHub Desktop) accepts regular files up to **100 MiB** each (with a warning above 50 MiB); LFS is only needed above 100 MiB. The current beat library is well under GitHub Pages' 1 GB site limit. Workflow for new material:

1. Copy 5-stem RC-505 dumps into `RC-505/faves combined/`, single-track beats into `beats/`, DJ singles into `singles/`, and exported set list JSONs into `set lists/`.
2. Run `node generate-catalog.js` to refresh `catalog.json` (or let GitHub Actions regenerate it on push).
3. Commit and push to `main` from this computer.

## Shortcuts

| Key | Action |
| --- | --- |
| Space | Play set / Stop |
| ↑ / ↓ | Previous / next beat in browser |
| R | Random beat |
| N / P | Next / previous setlist item (while playing a set) |
