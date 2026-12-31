# Kickwerk

A techno groovebox in the browser. It synthesises its own tracks with Web Audio, can also play prepared excerpts of a recording, and has a countdown whose drop lands exactly at midnight. My Yamaha PSR-E473 connected over USB plays along and controls it.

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

To measure levels after changing a sound, start `PORT=4799 RENDER_DIR=/tmp/out bun apps/web/src/app/server.ts` and open `/render.html?id=test&track=0&dur=60`. The raw stereo 32-bit float samples are then in `/tmp/out/test-pcm`. `/render.html?id=test&deck=0&n=2&dur=120` renders the recordings 0 and 1. `render.ts` lists what else the address can say.

## Files that stay out of Git

- `apps/web/public/set/` holds excerpts of a recording, split into drums, bass and melody, which the app plays bar by bar. They are private copies, so I copy them to another computer by hand. `apps/web/tools/prepare-set.py` creates them and says what it needs. Without them the app shows only its own tracks.
- `apps/web/public/waves/` holds the waveforms of the own tracks. `/render.html?id=test&track=0&waves=1` writes `/tmp/out/<name>-peaks`, which belongs in `apps/web/public/waves/<name>.peaks` after a change to the track. Without them the app draws only what has already sounded.
