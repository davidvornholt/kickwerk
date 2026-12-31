// What comes next, chosen or by itself, and the steps of a transition
import type { Mix, Transport } from '../../shared/engine/core';
import { ENDING_BARS } from '../../shared/engine/ending';
import type { Engine } from '../../shared/engine/engine';
import { MIX_BARS, SWAP } from '../../shared/engine/transition';
import { isPart, PARTS, partsOf } from '../../shared/music/journey';
import { buttonOf, element, make, put, write } from './dom';
import { isStopAsked } from './player';
import { artistOf, current, view } from './state';
import { findRow, nextRow } from './track-list';

const PHRASE = 4;
const COUNTDOWN_BARS = 16;

type Next = {
  readonly label: string;
  readonly name?: string;
  readonly artist?: string;
  readonly when?: string;
};

const barsLeft = (n: number) => `in ${n} ${n === 1 ? 'Takt' : 'Takten'}`;

const chosenTrack = ({
  mix,
  queueDeck,
  queueTrack,
}: Transport): Next | null => {
  const queued = findRow(({ recorded, i }) =>
    recorded ? i === queueDeck : i === queueTrack,
  );
  const mixed =
    mix &&
    findRow(({ recorded, i }) => i === (recorded ? mix.deck : mix.track));
  const track = (queued ?? mixed)?.track;
  if (!track) {
    return null;
  }
  const { name } = track;
  const artist = artistOf(track);
  if (queued && mix && mixed) {
    const how = mix.n < SWAP ? 'statt' : 'nach';
    return {
      label: 'Danach gewählt',
      name,
      artist,
      when: `${how} ${mixed.track.name}`,
    };
  }
  const when = mix ? barsLeft(MIX_BARS - mix.n) : 'beginnt am nächsten Takt';
  return {
    label: mix ? 'Übergang zu' : 'Gewählt',
    name,
    artist,
    when: `${when}, ${current().key} zu ${track.key}`,
  };
};

const chosenPart = ({ now, queueSection }: Transport): Next | null => {
  if (!queueSection) {
    return null;
  }
  // Parts change over at a phrase of four bars or where the playing one ends.
  const wait = Math.min(PHRASE - (view.bar % PHRASE), view.bars - view.bar);
  const soon = wait === 1 ? 'im nächsten Takt' : barsLeft(wait);
  return {
    label: 'Gewählt',
    name: PARTS[queueSection].name,
    when: now ? 'am nächsten Takt' : soon,
  };
};

// What happens without a choice
const followingPart = ({ auto, chain }: Transport): Next => {
  const { bar, bars, section } = view;
  if (section === 'wait') {
    return {
      label: 'Danach',
      name: 'Countdown',
      when: barsLeft(Math.max(1, bars - bar)),
    };
  }
  if (section === 'countdown') {
    return {
      label: 'Danach',
      name: PARTS.drop.name,
      when: barsLeft(COUNTDOWN_BARS - bar),
    };
  }
  if (!auto) {
    return {
      label: 'Schleife',
      name: section && isPart(section) ? PARTS[section].name : '',
      when: 'Wiederholt sich, bis du wechselst',
    };
  }
  const { total, parts } = partsOf(current());
  const at = Math.floor(view.at) + 1;
  const part = parts.find(({ from }) => from >= at);
  if (part) {
    return {
      label: 'Danach',
      name: PARTS[part.id].name,
      when: barsLeft(part.from + 1 - at),
    };
  }
  return {
    label: 'Danach',
    name: chain ? nextRow().track.name : 'Von vorn',
    when: `Track endet ${barsLeft(total + 1 - at)}`,
  };
};

const nextOf = (engine: Engine | undefined): Next => {
  if (isStopAsked()) {
    return {
      label: 'Countdown abbrechen?',
      name: 'Stopp',
      when: 'Sofort beendet alles',
    };
  }
  const ending = engine?.barsLeft() ?? null;
  if (ending !== null) {
    return {
      label: 'Gewählt',
      name: 'Schluss',
      when:
        ending > ENDING_BARS
          ? 'beginnt an der nächsten Phrase'
          : barsLeft(ending),
    };
  }
  const st = engine?.st;
  const chosen = st && (chosenTrack(st) ?? chosenPart(st));
  if (chosen) {
    return chosen;
  }
  return st && view.playing ? followingPart(st) : { label: 'Als Nächstes' };
};

const steps: Array<HTMLElement> = [];
export const buildSteps = () => {
  steps.push(...Array.from({ length: MIX_BARS }, () => make('div')));
  element('steps').append(...steps);
};

// What leaves in the last bars of the old track, the last one first
const LEAVING = ['Bass geht', 'Melodie geht'];
const stepText = (n: number, over: number) => {
  if (n < SWAP) {
    return 'Neue Becken kommen';
  }
  if (n === SWAP) {
    return 'Kicks tauschen';
  }
  if (n >= over) {
    return 'Tempo gleitet';
  }
  return LEAVING[over - 1 - n] ?? 'Beide laufen';
};

const showSteps = (mix: Mix | null) => {
  for (const [n, step] of steps.entries()) {
    write(step, stepText(n, mix?.over ?? MIX_BARS));
    step.classList.toggle('now', mix?.n === n);
    step.classList.toggle('done', mix !== null && n < mix.n);
  }
  element('steps').classList.toggle('on', mix !== null);
};

// Whether "Sofort" has something to do
export const canHurry = (engine: Engine | undefined) =>
  Boolean(engine?.isPending() || engine?.st.mix) || isStopAsked();

export const showPlan = (engine: Engine | undefined) => {
  const mix = engine?.st.mix ?? null;
  showSteps(mix);
  buttonOf('cancel').disabled = !(engine?.isPending() || isStopAsked());
  buttonOf('now').disabled = !canHurry(engine);
  const { label, name = '', artist = '', when = '' } = nextOf(engine);
  put('next-label', label);
  put('next-name', name);
  put('next-artist', artist);
  put('next-when', when);
};
