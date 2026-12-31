export const FONT =
  "'TeX Gyre Heros', 'Helvetica Neue', 'Liberation Sans', Arial, sans-serif";

const NAMES = [
  'kick',
  'rumble',
  'bass',
  'hats',
  'perc',
  'brk',
  'seq',
  'hook',
  'stab',
  'pad',
  'fx',
  'melody',
  'signal',
  'glass',
  'glass-text',
  'glass-dim',
] as const;
export type Paint = (typeof NAMES)[number];

let paints: Record<Paint, string> | null = null;

// The colours of the stylesheet
export const paint = (name: Paint) => {
  if (!paints) {
    const css = getComputedStyle(document.documentElement);
    paints = Object.fromEntries(
      NAMES.map((id) => [id, css.getPropertyValue(`--${id}`)]),
    ) as Record<Paint, string>;
  }
  return paints[name];
};

export type Surface = {
  readonly c: CanvasRenderingContext2D;
  readonly w: number;
  readonly h: number;
  // Device pixels per CSS pixel
  readonly dpr: number;
};

export const contextOf = (canvas: HTMLCanvasElement | OffscreenCanvas) => {
  const c = canvas.getContext('2d') as CanvasRenderingContext2D | null;
  if (!c) {
    throw new Error('The browser offers no 2D canvas.');
  }
  return c;
};

// An empty surface with as many pixels as the canvas has on the screen
export const surfaceOf = (
  canvas: HTMLCanvasElement,
  finest = Number.POSITIVE_INFINITY,
): Surface => {
  const dpr = Math.min(finest, devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    Object.assign(canvas, { width: w, height: h });
  }
  const c = contextOf(canvas);
  c.clearRect(0, 0, w, h);
  return { c, w, h, dpr };
};
