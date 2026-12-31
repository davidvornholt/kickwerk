# Kickwerk

A techno groovebox in the browser. It synthesises every sound itself with Web Audio, has a list of tracks, and a countdown whose drop lands exactly at midnight. My Yamaha PSR-E473 connected over USB plays along and controls it.

Run `./start`. It needs Bun and a Chromium browser, and no internet.

- `public/dsp.js` computes the drum sounds, `public/tracks.js` holds the patterns, `public/engine.js` plays and mixes them, `public/app.js` is the interface and the MIDI connection, and `public/display.js` draws the waveforms.
- The engine also runs in an `OfflineAudioContext`. Start `PORT=4799 RENDER_DIR=/tmp/out bun server.js` and open `/render.html?id=test&track=0&dur=60` to get raw stereo 32-bit float samples in `/tmp/out/test-pcm`. Measure levels there after changing a sound.
- `public/set.js` plays excerpts of a recording bar by bar, split into drums, bass and melody. They are private copies, so `public/set/` stays out of Git and has to be copied to another computer by hand. `tools/prepare-set.py` creates it and says what it needs. Without that folder the app shows only its own tracks. `/render.html?id=test&deck=0&n=2&dur=60` renders excerpts 0 and 1.
- The waveforms of the own tracks come from `/render.html?id=test&track=0&waves=1`, which writes `/tmp/out/<name>-peaks`. Save it as `public/waves/<name>.peaks` after changing a track. That folder stays out of Git too; without it the app draws only what has already sounded.
- `bun run fuzz` presses random controls on the engine in a headless browser and reports whether it ever hung. Run it after changing how tracks and parts change over.
- `bun run check` runs the linter, the type checker, and the tests.
