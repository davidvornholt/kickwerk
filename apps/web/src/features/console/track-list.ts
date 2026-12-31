import type { Transport } from '../../shared/engine/core';
import {
  BAR,
  isRecording,
  NEW_YEAR,
  type Playable,
  partsOf,
} from '../../shared/music/journey';
import { TRACKS } from '../../shared/music/tracks';
import { element, make, write } from './dom';
import { minutes, signed } from './format';
import { choose } from './player';
import { soundNow } from './sound';
import { type Choice, isShown, library, view } from './state';

type Row = Choice & {
  readonly track: Playable;
  readonly bpm: number;
  readonly line: HTMLTableRowElement;
  // How far the tempo would jump
  readonly leap: HTMLTableCellElement;
};

let rows: ReadonlyArray<Row> = [];

const tempoOf = (track: Playable) => {
  if (!isRecording(track)) {
    return track.bpm;
  }
  const { bars } = track;
  return (BAR * (bars.length - 1)) / ((bars.at(-1) ?? 0) - bars[0]);
};

const secondsOf = (track: Playable) =>
  isRecording(track)
    ? (track.bars.at(-1) ?? 0)
    : (partsOf(track).total * BAR) / track.bpm;

// Shows a name that the column cuts off in full.
const showInFull = (cell: HTMLTableCellElement) => {
  const tip = element('tip');
  cell.addEventListener('pointerenter', () => {
    if (cell.scrollWidth <= cell.clientWidth) {
      return;
    }
    const { left, top, height } = cell.getBoundingClientRect();
    Object.assign(tip.style, {
      left: `${left}px`,
      top: `${top}px`,
      height: `${height}px`,
    });
    tip.textContent = cell.textContent;
    tip.hidden = false;
  });
  cell.addEventListener('pointerleave', () => {
    tip.hidden = true;
  });
};

const makeRow = (choice: Choice, track: Playable, number: number): Row => {
  const bpm = tempoOf(track);
  const about = make('td', isRecording(track) ? track.artist : track.mood);
  const leap = make('td');
  const line = make(
    'tr',
    make('td', String(number)),
    make('td', track.name),
    about,
    make('td', signed(bpm)),
    leap,
    make('td', track.key),
    make('td', minutes(secondsOf(track))),
  );
  line.addEventListener('click', () => choose(choice));
  showInFull(about);
  return { ...choice, track, bpm, line, leap };
};

// The own tracks have a style where the recordings have an artist.
const makeOwnHead = () => {
  const head = element('list-head').cloneNode(true) as HTMLElement;
  head.removeAttribute('id');
  for (const cell of head.querySelectorAll<HTMLElement>('[data-own]')) {
    cell.textContent = cell.dataset.own ?? '';
  }
  return head;
};

export const buildList = () => {
  const { recordings } = library;
  rows = [
    ...recordings.map((track, i) =>
      makeRow({ recorded: true, i }, track, i + 1),
    ),
    ...TRACKS.map((track, i) =>
      makeRow({ recorded: false, i }, track, recordings.length + i + 1),
    ),
  ];
  const lines = rows.map(({ line }) => line);
  element('list').replaceChildren(
    ...lines.slice(0, recordings.length),
    ...(recordings.length > 0 ? [makeOwnHead()] : []),
    ...lines.slice(recordings.length),
  );
};

export const findRow = (matches: (row: Row) => boolean) => rows.find(matches);

// The nth track of the list, if there is one
export const chooseNumber = (n: number) => {
  const row = rows.at(n);
  if (row) {
    choose(row);
  }
};
export const hasNumber = (n: number) => n < rows.length;

// The New Year track waits for midnight. After the last one the recordings go
// on where they were left.
export const nextRow = () => {
  const next = rows.at(rows.findIndex(isShown) + 1);
  const isOver = !next || (!next.recorded && next.i === NEW_YEAR);
  return isOver ? rows[soundNow()?.engine.st.resume ?? 0] : next;
};
export const chooseNext = () => choose(nextRow());

export const scrollToShown = () =>
  rows.find(isShown)?.line.scrollIntoView({ block: 'nearest' });

const isNext = ({ recorded, i }: Choice, st: Transport | undefined) => {
  if (!st) {
    return false;
  }
  const mix = view.section === 'mix' ? null : st.mix;
  return recorded
    ? st.queueDeck === i || mix?.deck === i
    : st.queueTrack === i || mix?.track === i;
};

export const showList = (st: Transport | undefined, tempo: number) => {
  for (const row of rows) {
    const far = 100 * (row.bpm / tempo - 1);
    const sign = far > 0 ? '+' : '';
    write(row.leap, Math.abs(far) < 0.3 ? '0 %' : `${sign}${signed(far)} %`);
    row.line.classList.toggle('on', isShown(row));
    row.line.classList.toggle('next', isNext(row, st));
  }
};
