# Kickwerk

A techno groovebox in the browser, which I built to play live on New Year's Eve. It synthesises 16 tracks of its own with Web Audio, more than an hour of music, and counts down to a drop that lands exactly at midnight. My Yamaha PSR-E473 connected over USB controls it and plays along.

![The console while it changes over from one track to the next, with a waveform for each instrument, the parts of the track, faders, pads and the keys of the Yamaha](docs/console.png)

It carries over from one track to the next by itself: the new one brings its cymbals and then its kick, the old one loses its melody and its bass, and the tempo glides to the new one. I can jump to any part, take a change back, and hold or tap effects that wait for the right place in the bar. The labels are in German.

Run `./start`. It needs Bun and Helium, but no installed packages, no build and no internet. An update is there after reloading the page.

## Where things are

Everything is in `apps/web`, in TypeScript without a framework.

- `src/shared/music` holds the tracks as patterns (`tracks.ts`) and their course (`journey.ts`).
- `src/shared/engine` computes the sounds, plays and mixes them, and carries over from one track to the next. `engine.ts` is its interface.
- `src/features/console` is the page I play on, with the connection to the Yamaha in `midi-input.ts` and `midi-output.ts`, and what each key does in `key-map.ts`.
- `src/features/render` plays the engine in an `OfflineAudioContext` and `src/features/fuzz` presses random controls on it.
- `src/app` holds the pages and the local server.

## Checks

`bun install` and `bun run check` run the linter, the type checker, the unit tests and the browser tests, which play scenes on the engine and press random controls. `bun run --filter @kickwerk/web test:browser` runs only the browser tests.

To measure levels after changing a sound, start `PORT=4799 RENDER_DIR=/tmp/out bun apps/web/src/app/server.ts` and open `/render.html?id=test&track=0&dur=60`. The raw stereo 32-bit float samples are then in `/tmp/out/test-pcm`. `render.ts` lists what else the address can say.

## Waveforms

`apps/web/public/waves/` holds the waveforms of the tracks and stays out of Git. `/render.html?id=test&track=0&waves=1` writes `/tmp/out/<name>-peaks`, which belongs in `apps/web/public/waves/<name>.peaks` after a change to the track. Without them the app draws only what has already sounded.
