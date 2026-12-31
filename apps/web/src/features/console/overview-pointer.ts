// A click on the overview jumps there.
import { partsOf } from '../../shared/music/journey';
import { canvasOf } from './dom';
import { jump } from './player';
import { current, position } from './state';

let hover: number | null = null;
export const hoverPlace = () => hover;

export const wireOverview = () => {
  const overview = canvasOf('overview');
  const placeOf = ({ offsetX }: PointerEvent) =>
    Math.min(0.999, Math.max(0, offsetX / overview.clientWidth));
  overview.addEventListener('pointermove', (event) => {
    hover = placeOf(event);
  });
  overview.addEventListener('pointerleave', () => {
    hover = null;
  });
  overview.addEventListener('pointerdown', (event) => {
    const { total } = partsOf(current());
    jump(Math.floor(placeOf(event) * total) - Math.floor(position()));
  });
};
