// The parts below the overview. They change over at the next phrase, or set the
// start while nothing plays.
import type { Transport } from '../../shared/engine/core';
import { PARTS, partsOf, type Stretch } from '../../shared/music/journey';
import type { Part } from '../../shared/music/types';
import { element, make } from './dom';
import { startAt } from './player';
import { withSound } from './sound';
import { current, view } from './state';

type PartButton = Stretch & {
  readonly button: HTMLButtonElement;
  // What the engine calls this one of several parts of a kind
  readonly place: number;
};

let buttons: ReadonlyArray<PartButton> = [];

// Asks for the next part of a kind.
export const choosePartOf = (id: Part) =>
  withSound(({ engine }) => {
    const { parts } = partsOf(current());
    if (engine.st.playing && parts.some((part) => part.id === id)) {
      engine.choosePart(id, null, view.deck);
    }
  });

const makePart = (part: Stretch, n: number, total: number): PartButton => {
  const { id, from, to } = part;
  const { name } = PARTS[id];
  const place = view.deck === null ? n : from;
  const button = make('button', make('b', name));
  if ((to - from) / total > 0.09) {
    button.append(make('span', `${to - from} Takte`));
  }
  button.style.left = `${(100 * from) / total}%`;
  button.style.width = `${(100 * (to - from)) / total}%`;
  button.title = `${name}, ${to - from} Takte. Wechselt, sobald vier Takte voll sind. Noch einmal klicken nimmt es zurück.`;
  button.addEventListener('pointerdown', () =>
    withSound(({ engine }) => {
      if (engine.st.playing) {
        engine.choosePart(id, place, view.deck);
      } else {
        startAt(from);
      }
    }),
  );
  return { ...part, button, place };
};

export const buildParts = () => {
  const { total, parts } = partsOf(current());
  buttons = parts.map((part, n) => makePart(part, n, total));
  element('parts').replaceChildren(...buttons.map(({ button }) => button));
};

// With only a kind of part asked for, it is the next one of it.
const askedFor = (st: Transport | undefined, bar: number) => {
  if (!st?.queueSection) {
    return;
  }
  if (st.queuePart !== null) {
    return buttons.find(({ place }) => place === st.queuePart);
  }
  const alike = buttons.filter(({ id }) => id === st.queueSection);
  return alike.find(({ from }) => from > bar) ?? alike.at(0);
};

export const showParts = (st: Transport | undefined) => {
  const bar = Math.floor(view.at);
  const next = askedFor(st, bar);
  for (const part of buttons) {
    const { classList } = part.button;
    classList.toggle('on', bar >= part.from && bar < part.to);
    classList.toggle('ask', part === next);
  }
};
