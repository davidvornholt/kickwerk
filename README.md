# Kickwerk

A techno groovebox in the browser. It synthesises every sound itself with Web Audio, has eight tracks, an autopilot, and a countdown whose drop lands exactly at midnight. A Yamaha PSR-E473 connected over USB plays along and controls it.

Run `./start`. It needs Bun and a Chromium browser, and no internet.

- `public/dsp.js` computes the drum sounds, `public/tracks.js` holds the patterns, `public/engine.js` plays and mixes them, and `public/app.js` is the interface and the MIDI connection.
- The engine also runs in an `OfflineAudioContext`. Start `PORT=4799 RENDER_DIR=/tmp/out bun server.js` and open `/render.html?id=test&track=0&dur=60` to get raw stereo 32-bit float samples in `/tmp/out/test-pcm`. Measure levels there after changing a sound, since agents can't hear it.
- The spoken numbers in `public/voice` come from espeak-ng.
