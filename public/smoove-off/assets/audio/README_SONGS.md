# Rhythm Audio & Drop-In Suno Tracks (`assets/audio/`)

The rhythm engine loads real Suno audio from [`tracks.json`](tracks.json) and locks the scope pulse + shot-timing window (`±115ms`) directly to the track's `bpm` and `beatOffset`.

## Active Cut Suno Bluegrass Assets
- `bed_bluegrass_120_loop.wav` — **120.00 BPM** seamless `16.000s` (8-bar) gapless stereo PCM WAV loop (trimmed Bar 2–10 + 15ms wrap crossfade, `-14.0 LUFS`).
- `sting_smoove_shout.mp3` — Standalone band-stop **`"SMOOVE OFF!"`** gang shout (`1.32s`, fires on single on-beat hat knockouts).
- `sting_smoove_chorus.mp3` — Explosive 4x **`"SMOOVE OFF!"`** chorus cut (`3.97s`, fires on Booty → Hat 2-beat combos).
- `sting_sour_banjo.mp3` — Tightened zero-latency **`Sour Banjo`** miss stinger (`2.05s`, `-13.3 LUFS`, fires on off-beat shots or whiffs).
- `song_bluegrass_full.mp3` — Full `121.29 BPM` song (selectable from the Track Switcher).

## Adding Upcoming Blues / Gospel Tracks
1. Drop an **80 BPM** blues loop as `song_blues_80_loop.wav` (or `.mp3`), set `"enabled": true` and tune `"bpm"` / `"beatOffset"` under `tracks.blues_80` in [`tracks.json`](tracks.json). *(Until enabled, `blues_80` automatically runs the sample-locked built-in `80.0 BPM` Web Audio stomp-blues synth.)*
2. Drop the gospel **`"Smoove off! (he got him!)"`** clip as `sting_gospel_smoove.mp3` and set `"enabled": true` under `stingers.gospel_combo` — it automatically takes priority on Booty → Hat combos!
