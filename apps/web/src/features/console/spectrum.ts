import { FONT, paint, type Surface, surfaceOf } from './canvas';
import { RULER } from './wave';

const BANDS = 30;
const LOW = 32;
const HIGH = 16_000;
const LABELS: ReadonlyArray<readonly [hertz: number, text: string]> = [
  [50, '50'],
  [200, '200'],
  [1000, '1k'],
  [5000, '5k'],
  [12_000, '12k'],
];

let bins = new Float32Array(0);
// The bars fall slowly.
const shown = new Float32Array(BANDS);

const edge = (band: number) => LOW * (HIGH / LOW) ** (band / BANDS);

// From 0 to 1
const levelOf = (band: number, hertzPerBin: number) => {
  const from = Math.round(edge(band) / hertzPerBin);
  const to = Math.max(from, Math.floor(edge(band + 1) / hertzPerBin));
  let top = -120;
  for (let bin = Math.max(1, from); bin <= to; bin += 1) {
    top = Math.max(top, bins[bin]);
  }
  // Music loses about 4 dB an octave towards the top, so the display is tilted
  // to stay level.
  const level = (top + 74 + 3 * Math.log2(edge(band) / 60)) / 60;
  return Math.max(0, Math.min(1, level));
};

const colorOf = (row: number, rows: number, lit: number) => {
  if (row >= lit) {
    return '#201f1a';
  }
  return paint(row > rows * 0.88 ? 'signal' : 'glass-text');
};

const drawLabels = ({ c, h, dpr }: Surface, left: number, width: number) => {
  c.font = `${10 * dpr}px ${FONT}`;
  c.textBaseline = 'alphabetic';
  c.fillStyle = paint('glass-dim');
  for (const [hertz, text] of LABELS) {
    const band = (Math.log(hertz / LOW) / Math.log(HIGH / LOW)) * BANDS;
    c.fillText(text, left + band * width, h - 6 * dpr);
  }
  c.fillText('Frequenzen in Hz', left, 12 * dpr);
};

export const drawSpectrum = (
  canvas: HTMLCanvasElement,
  analyser: AnalyserNode | null,
) => {
  const surface = surfaceOf(canvas);
  const { c, w, h, dpr } = surface;
  const left = 14 * dpr;
  const foot = 20 * dpr;
  const width = (w - 2 * left) / BANDS;
  const size = 5.4 * dpr;
  const rows = Math.floor((h - foot - RULER * dpr) / size);
  if (analyser) {
    if (bins.length !== analyser.frequencyBinCount) {
      bins = new Float32Array(analyser.frequencyBinCount);
    }
    analyser.getFloatFrequencyData(bins);
  }
  for (let band = 0; band < BANDS; band += 1) {
    const level = analyser
      ? levelOf(band, analyser.context.sampleRate / analyser.fftSize)
      : 0;
    shown[band] = Math.max(level, shown[band] - 0.025);
    const lit = Math.round(shown[band] * rows);
    for (let row = 0; row < rows; row += 1) {
      c.fillStyle = colorOf(row, rows, lit);
      c.fillRect(
        left + band * width,
        h - foot - (row + 1) * size,
        width - 2 * dpr,
        size - 1.8 * dpr,
      );
    }
  }
  drawLabels(surface, left, width);
};
