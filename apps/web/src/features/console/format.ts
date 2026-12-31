export const signed = (x: number, digits = 1) =>
  `${x < 0 ? '−' : ''}${Math.abs(x).toFixed(digits).replace('.', ',')}`;

export const two = (x: number) => String(x).padStart(2, '0');

export const percent = (x: number) => `${Math.round(x * 100)} %`;

export const hertz = (f: number) =>
  f < 1000 ? `${Math.round(f / 10) * 10}` : `${signed(f / 1000)}k`;

// A level of the sound itself, from 0 to 1
export const loudnessIn = (x: number, least = 0.001) =>
  x > least ? signed(20 * Math.log10(x)) : '−∞';

export const minutes = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${two(Math.round(seconds % 60))}`;
