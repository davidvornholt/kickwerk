# Kickwerk

A techno groovebox in the browser, made for playing live on New Year's Eve: the countdown runs into a drop that lands exactly at midnight.

![The console halfway from one track to the next, with a waveform for each instrument, faders, pads and the keys of the Yamaha](docs/console.png)

Its 16 tracks contain no samples. The browser computes every kick, bassline and chord itself, for a good hour of music.

My Yamaha PSR-E473 is the controller. The lower keys jump to the next drop, take the kick away or make the beat stutter, and the upper ones play along in the key of the track. Every effect waits for the right place in the bar, so it sounds as if I had meant it.

Between two tracks, Kickwerk mixes like a DJ. New cymbals come in, the kicks swap, the old melody and bass leave, and the tempo glides over. The picture shows it in the middle of that.

To try it, run `./start` with [Bun](https://bun.sh) and [Helium](https://helium.computer) installed. It works without the Yamaha too. The labels are in German.

## License

[MIT](LICENSE) © David Vornholt
