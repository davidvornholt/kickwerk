import { drawOverview, drawSpectrum, drawWave, lanesOf, partsOf, RULER, remember, seconds } from './display.js';
import { createEngine, LEADS } from './engine.js';
import { drawStage } from './stage.js';
import { SECTIONS, TRACKS, waveFile } from './tracks.js';

/** @type {(id: string) => any} */
const $ = (id) => document.getElementById(id);
const LOOKAHEAD = 0.18;
const NEW_YEAR = TRACKS.length - 1;

let ctx = null;
let engine = null;
let bend = null;
let midi = { in: null, out: null };
let deck = null; // plays the prepared recordings
let recordings = []; // what there is of them on this computer
const peaks = new Map(); // the waveforms of the tracks
let target = null; // wall-clock time of the drop, in ms
let rehearsal = false; // a test run hands back to the real countdown
let clockRunning = false;
let clockStartAsked = false;
const queue = []; // things to show once they are heard
const view = { track: 0, section: null, bar: 0, s: 0, bars: 8, at: 0, long: 2, t: 0, journey: 0, deck: null, bpm: TRACKS[0].bpm, kick: 0, count: null, party: 0, playing: false };
const held = new Map();
const sustained = new Set();
let sustain = false;

const nextMidnight = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

// Converts between the audio clock and performance.now(), including the output's delay.
const heard = () => {
  const o = ctx.getOutputTimestamp();
  return o.performanceTime > 0 ? o : { contextTime: ctx.currentTime, performanceTime: performance.now() };
};
const toPerf = (t) => {
  const o = heard();
  return o.performanceTime + (t - o.contextTime) * 1000;
};
const toCtx = (p) => {
  const o = heard();
  return o.contextTime + (p - o.performanceTime) / 1000;
};

const send = (bytes, when) => {
  try {
    midi.out?.send(bytes, when);
  } catch {
    midi.out = null;
  }
};

const onStep = (t, s) => {
  queue.push({ t, kind: 'step', s });
  if (!$('clockout').checked || !midi.out) return;
  if (toPerf(t) < performance.now() - 30) {
    // The page was blocked: instead of a burst of late ticks, the keyboard starts again at the next bar.
    if (clockRunning) send([0xfc]);
    clockRunning = false;
    clockStartAsked = true;
    return;
  }
  const at = toPerf(t) - Number($('offset').value);
  const tick = 60000 / s.bpm / 24;
  if (clockStartAsked && s.s === 0) {
    clockStartAsked = false;
    clockRunning = true;
    send([0xfa], at - 1);
  }
  for (let i = 0; i < 6; i++) send([0xf8], at + i * tick);
};
const onHit = (t, kind, value) => queue.push({ t, kind, value });

let booting = null;
const boot = () => {
  if (ctx && ctx.state !== 'running') ctx.resume();
  return (booting ??= firstBoot());
};
const firstBoot = async () => {
  const began = performance.now();
  ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
  // When the sound device goes away for a moment, go on as soon as there is one again.
  ctx.addEventListener('statechange', () => {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  });
  engine = createEngine(ctx, { onStep, onHit });
  bend = ctx.createConstantSource();
  bend.offset.value = 0;
  bend.start();
  if (recordings.length) {
    deck = engine.attachSet(recordings);
    deck.load(engine.st.resume).catch(() => {});
  }
  for (const f of FADERS) f.apply(Number(f.el.value));
  Object.assign(window, { kickwerk: { ctx, engine, view, bootMs: performance.now() - began } });
  new Worker('timer.js').onmessage = pump;
  await ctx.resume();
};

const current = () => (view.deck === null ? TRACKS[view.track] : recordings[view.deck]);

let starts = 0;
/** @param {number | 'set'} track */
const start = async (track = view.track) => {
  starts += 1;
  const mine = starts;
  if (track !== 'set') {
    engine.st.track = track;
    view.deck = null;
  }
  engine.st.section = 'intro';
  engine.st.journey = 0;
  if (track === 'set') {
    const i = engine.st.resume;
    await deck.load(i);
    if (mine !== starts) return; // something else was chosen while it loaded
    engine.startDeck(i, ctx.currentTime + 0.08);
  } else engine.start(ctx.currentTime + 0.08);
  if (pendingBar) {
    engine.seek(pendingBar);
    pendingBar = 0;
  }
  view.playing = true;
  clockStartAsked = $('clockout').checked;
  navigator.wakeLock?.request('screen').catch(() => {});
};

const ended = () => {
  view.playing = false;
  view.count = null;
  queue.length = 0;
  if (clockRunning) send([0xfc]);
  clockRunning = false;
};

const pump = () => {
  if (target !== null) {
    if (Date.now() > target + 1000) {
      // The sound stood still over midnight: the drop comes now, or not at all.
      if (engine.st.phase) engine.armMidnight(ctx.currentTime);
      else engine.disarm();
      target = rehearsal && $('arm').checked ? nextMidnight() : null;
      if (!rehearsal) $('arm').checked = false;
      rehearsal = false;
    } else {
      const when = toCtx(performance.now() + (target - Date.now()));
      // Once the drop is scheduled, its time must not be armed a second time.
      if (engine.st.phase || when - ctx.currentTime > 1) engine.armMidnight(when);
      if (!engine.st.playing && when - ctx.currentTime < 92 && when - ctx.currentTime > 33) {
        pendingBar = 0;
        start(NEW_YEAR);
      }
    }
  }
  if (!engine.st.playing) return;
  engine.tick(ctx.currentTime + LOOKAHEAD);
};

const arm = (time) => {
  target = time;
  if (!engine || (time !== null && !engine.st.phase)) return;
  engine.disarm(); // also before another countdown replaces a running one
  view.count = null;
  for (const e of queue) if (e.kind === 'count') e.kind = 'gone';
};

// Controls
// A level fader's gain is the square of its position, so every centimetre sounds alike.
const signed = (x, digits = 1) => `${x < 0 ? '−' : ''}${Math.abs(x).toFixed(digits).replace('.', ',')}`;
const decibels = (x) => (x > 0.005 ? `${signed(40 * Math.log10(x))} dB` : 'aus');
const percent = (x) => `${Math.round(x * 100)} %`;
const hertz = (f) => (f < 1000 ? `${Math.round(f / 10) * 10}` : `${signed(f / 1000)}k`);
const DB = [0, -3, -6, -12, -24].map((d) => [10 ** (d / 40), signed(d, 0)]).concat([[0, '∞']]);
const PERCENT = [1, 0.75, 0.5, 0.25, 0].map((x) => [x, String(x * 100)]);
const FADERS = [
  { id: 'drums', name: 'Schlagzeug', value: 1, key: 'Q', apply: (x) => engine.level('drums', x * x) },
  { id: 'bass', name: 'Bass', value: 1, key: 'W', apply: (x) => engine.level('bass', x * x) },
  { id: 'melody', name: 'Melodie', value: 1, key: 'E', apply: (x) => engine.level('melody', x * x) },
  { id: 'live', name: 'Tasten', value: 0.4, apply: (x) => engine.liveVolume(x) },
  {
    id: 'filter',
    name: 'Filter',
    value: 0,
    min: -1,
    first: true,
    ticks: [
      [1, '4,5k'],
      [0.5, '300'],
      [0, 'offen'],
      [-0.5, '1,8k'],
      [-1, '160'],
    ],
    apply: (x) => engine.filter(Math.abs(x) < 0.05 ? 0 : x),
    text: (x) => (Math.abs(x) < 0.05 ? 'offen' : x > 0 ? `über ${hertz(20 * 225 ** x)}` : `unter ${hertz(20000 * 0.008 ** -x)}`),
  },
  { id: 'space', name: 'Echo', value: 0, ticks: PERCENT, text: percent, apply: (x) => engine.space(x) },
  { id: 'hardness', name: 'Härte', value: 0.6, ticks: PERCENT, text: percent, apply: (x) => engine.hardness(x) },
  { id: 'volume', name: 'Gesamt', value: 0.9, first: true, apply: (x) => engine.volume(x) },
];
const fader = Object.fromEntries(FADERS.map((f) => [f.id, f]));
const turned = (f) => {
  f.out.value = (f.text ?? decibels)(Number(f.el.value));
};
const setFader = (id, x) => {
  fader[id].el.value = x;
  fader[id].apply(x);
  turned(fader[id]);
};
for (const f of FADERS) {
  const ch = document.createElement('div');
  ch.className = f.first ? 'ch first' : 'ch';
  const low = Number(f.min ?? 0);
  const ticks = /** @type {any[]} */ (f.ticks ?? DB).map(([x, text]) => `<i style="top:${(100 * (1 - x)) / (1 - low)}%"><b>${text}</b></i>`).join('');
  ch.innerHTML = `<span>${f.name}</span><div class="slot"><div class="ticks">${ticks}</div><input type="range" aria-label="${f.name}" min="${low}" max="1" step="0.01" value="${f.value}">${f.ticks ? '' : '<canvas width="7" height="1"></canvas>'}</div><output></output>`;
  f.el = ch.querySelector('input');
  f.out = ch.querySelector('output');
  turned(f);
  f.meter = ch.querySelector('canvas');
  f.el.addEventListener('input', () => {
    turned(f);
    if (engine) f.apply(Number(f.el.value));
  });
  f.el.addEventListener('dblclick', () => {
    f.el.value = f.value;
    turned(f);
    if (engine) f.apply(f.value);
  });
  // Arrow keys jump in the track, so a fader must not keep the focus.
  f.el.addEventListener('pointerup', () => f.el.blur());
  const b = document.createElement('button');
  if (f.key) {
    b.textContent = f.key;
    b.title = `${f.name} an und aus`;
    b.addEventListener('pointerdown', () => cutChannel(f.id));
  } else {
    b.textContent = f.min ? '0' : '';
    b.style.visibility = f.min ? '' : 'hidden';
    b.title = 'Filter aus';
    b.addEventListener('pointerdown', () => {
      f.el.value = 0;
      turned(f);
      if (engine) f.apply(0);
    });
  }
  f.button = b;
  ch.append(b);
  $('mixer').append(ch);
}
const cutChannel = async (id) => {
  await boot();
  const f = fader[id];
  const x = Number(f.el.value);
  if (x > 0) f.before = x;
  setFader(id, x > 0 ? 0 : (f.before ?? 1));
};

const keymap = new Map();
const keyup = new Map();
for (const f of FADERS) if (f.key) keymap.set(f.key.toLowerCase(), () => cutChannel(f.id));

// Starting a track, now or at the next bar
let pendingBar = 0; // where to start in a track chosen while stopped
const choose = async ({ set, i }) => {
  await boot();
  if (engine.st.playing) {
    if (set) await engine.deck(i);
    else engine.track(i);
    return;
  }
  pendingBar = 0;
  if (set) engine.st.resume = i;
  Object.assign(view, set ? { deck: i } : { deck: null, track: i });
  await start(set ? 'set' : i);
};
let rows = [];
const buildList = () => {
  const length = (s) => `${Math.floor(s / 60)}:${two(Math.round(s % 60))}`;
  const entry = (set) => (t, i) => {
    const bpm = set ? 240 / ((t.bars.at(-1) - t.bars[0]) / (t.bars.length - 1)) : t.bpm;
    const time = set ? t.bars.at(-1) : (partsOf(t).total * 240) / t.bpm;
    return { set, i, bpm, cells: [t.name, set ? t.artist : t.mood, signed(bpm), '', t.key, length(time)] };
  };
  rows = [...recordings.map(entry(true)), ...TRACKS.map(entry(false))];
  const head = document.createElement('tr'); // the own tracks have a style where the others have an artist
  head.innerHTML = $('list').previousElementSibling.rows[0].innerHTML.replace('Von', 'Stil');
  $('list').replaceChildren(
    ...rows.flatMap((r, n) => {
      const tr = document.createElement('tr');
      for (const text of [n + 1, ...r.cells]) tr.insertCell().textContent = text;
      tr.addEventListener('click', () => choose(r));
      const about = tr.cells[2];
      about.addEventListener('pointerenter', () => {
        if (about.scrollWidth <= about.clientWidth) return;
        const { left, top, height } = about.getBoundingClientRect();
        Object.assign($('tip').style, { left: `${left}px`, top: `${top}px`, height: `${height}px` });
        $('tip').textContent = about.textContent;
        $('tip').hidden = false;
      });
      about.addEventListener('pointerleave', () => {
        $('tip').hidden = true;
      });
      r.el = tr;
      return n && r.i === 0 ? [head, tr] : [tr];
    }),
  );
};
const chosen = () => rows.findIndex((r) => (r.set ? view.deck === r.i : view.deck === null && view.track === r.i));
// The New Year track waits for midnight. After the last one the recordings go on where they were left.
const nextRow = () => {
  const n = chosen() + 1;
  const over = n >= rows.length || (!rows[n].set && rows[n].i === NEW_YEAR);
  return rows[over ? (engine?.st.resume ?? 0) : n];
};
const chooseNext = () => choose(nextRow());

const chooseSection = (id) => {
  if (engine.st.playing && partsOf(current()).parts.some((p) => p.id === id)) engine.section(id, null, view.deck);
};
// The parts below the overview: they change over at the next phrase, or set the start while stopped.
let partButtons = [];
const buildParts = () => {
  const recorded = view.deck !== null;
  const { total, parts } = partsOf(current());
  partButtons = parts.map((p, n) => {
    const b = document.createElement('button');
    b.style.left = `${(100 * p.from) / total}%`;
    b.style.width = `${(100 * (p.to - p.from)) / total}%`;
    const name = SECTIONS[p.id].name;
    const wide = (p.to - p.from) / total;
    b.innerHTML = `<b>${name}</b>${wide > 0.09 ? `<span>${p.to - p.from} Takte</span>` : ''}`;
    b.title = `${name}, ${p.to - p.from} Takte. Wechselt, sobald vier Takte voll sind. Noch einmal klicken nimmt es zurück.`;
    b.addEventListener('pointerdown', async () => {
      await boot();
      if (engine.st.playing) engine.section(p.id, recorded ? p.from : n, view.deck);
      else {
        view.at = p.from;
        pendingBar = p.from;
      }
    });
    return { b, p, n };
  });
  $('parts').replaceChildren(...partButtons.map((x) => x.b));
};
const jump = async (bars) => {
  await boot();
  if (engine.st.playing) engine.seek(bars);
  else {
    const { total } = partsOf(current());
    view.at = Math.max(0, Math.min(total - 1, view.at + bars));
    pendingBar = view.at;
  }
};
const toggleAuto = () => {
  engine.st.auto = !engine.st.auto;
};
const toggleChain = () => {
  engine.st.chain = !engine.st.chain;
};
keymap.set('a', toggleAuto);
keymap.set('i', toggleChain);
keymap.set('escape', () => takeBack());
keymap.set('arrowleft', () => jump(-4));
keymap.set('arrowright', () => jump(4));

/** @type {Record<string, [string, () => any, (() => any)?]>} What the Yamaha's keys do */
const DO = {
  ...Object.fromEntries(['groove', 'break', 'build', 'drop'].map((id) => [id, [SECTIONS[id].name, () => chooseSection(id)]])),
  kick: ['Kick weg', () => engine.kick(true), () => engine.kick(false)],
  stutter: ['Stottern', () => engine.stutter(true), () => engine.stutter(false)],
  rattle: ['Rattern', () => engine.stutter(true, 16), () => engine.stutter(false)],
  gate: ['Gate', () => engine.gate(true), () => engine.gate(false)],
  crash: ['Crash', () => engine.hit('crash')],
  impact: ['Einschlag', () => engine.hit('impact')],
  clap: ['Clap', () => engine.hit('clap')],
  roll: ['Wirbel', () => engine.hit('roll')],
  riser: ['Anlauf', () => engine.hit('riser')],
  stab: ['Akkord', () => engine.hit('stab')],
  next: ['Nächster', chooseNext],
  back: ['Zurück', () => jump(-4)],
  fwd: ['Vor', () => jump(4)],
  auto: ['Song', toggleAuto],
  now: ['Sofort', () => hurry()],
  cancel: ['Abbrechen', () => takeBack()],
  drums: ['Schlag\u00adzeug', () => cutChannel('drums')],
  bass: ['Bass', () => cutChannel('bass')],
  melody: ['Melodie', () => cutChannel('melody')],
};
for (const [id, key] of Object.entries({ groove: 'x', break: 'c', build: 'v', drop: 'n', next: 'u' })) keymap.set(key, DO[id][1]);
const PADS = { hold: { kick: 'S', stutter: 'D', rattle: 'R', gate: 'T' }, tap: { crash: 'F', impact: 'G', clap: 'H', roll: 'J', riser: 'K', stab: 'L' } };
const pads = Object.fromEntries(
  Object.entries(PADS).flatMap(([row, list]) =>
    Object.entries(list).map(([id, key]) => {
      const [name, down, up] = DO[id];
      const b = document.createElement('button');
      b.innerHTML = `<span>${name}</span><em></em><kbd>${key}</kbd>`;
      const press = async () => {
        await boot();
        b.classList.add('down');
        down();
        if (id !== 'roll' && id !== 'riser') return;
        // Both end on a bar line that is at least half a bar away.
        const left = view.playing ? 1 - (position() % 1) : 1;
        b.style.setProperty('--d', `${(left < 0.5 ? left + 1 : left) * view.long}s`);
        b.classList.remove('run');
        void b.offsetWidth;
        b.classList.add('run');
      };
      const release = () => {
        if (!b.classList.contains('down')) return;
        b.classList.remove('down');
        up?.();
      };
      b.addEventListener('pointerdown', (e) => {
        if (!e.button) press();
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, release);
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.repeat) press();
      });
      b.addEventListener('keyup', (e) => {
        if (e.key === 'Enter') release();
      });
      keymap.set(key.toLowerCase(), press);
      keyup.set(key.toLowerCase(), release);
      b.addEventListener('animationend', () => b.classList.remove('run'));
      $(row).append(b);
      return [id, b];
    }),
  ),
);

// Stopping lets the track end by itself. In the countdown it takes a second word, "Sofort".
let asked = 0;
const takeBack = () => {
  asked = 0;
  engine.cancel();
};
const hurry = () => {
  if (!asked) return engine.hurry();
  asked = 0;
  engine.stop();
  ended();
  // Otherwise the countdown would start the music again at once.
  if (!rehearsal) $('arm').checked = false;
  rehearsal = false;
  arm($('arm').checked ? nextMidnight() : null);
};
const toggle = async () => {
  await boot();
  if (engine.st.playing) {
    if (!engine.st.phase) return engine.finish();
    asked = asked ? 0 : performance.now();
    return;
  }
  if (view.deck !== null) engine.st.resume = view.deck;
  pendingBar = Math.floor(view.at);
  await start(view.deck === null ? view.track : 'set');
};
$('play').addEventListener('click', toggle);
$('back').addEventListener('click', () => jump(-4));
$('fwd').addEventListener('click', () => jump(4));
$('auto').addEventListener('click', async () => {
  await boot();
  toggleAuto();
});
$('chain').addEventListener('click', async () => {
  await boot();
  toggleChain();
});
$('now').addEventListener('click', hurry);
$('cancel').addEventListener('click', () => takeBack());
$('skip').addEventListener('click', async () => {
  await boot();
  chooseNext();
});

// The overview jumps to where it is clicked.
let hover = null;
const overAt = (e) => Math.min(0.999, Math.max(0, e.offsetX / $('overview').clientWidth));
$('overview').addEventListener('pointermove', (e) => {
  hover = overAt(e);
});
$('overview').addEventListener('pointerleave', () => {
  hover = null;
});
$('overview').addEventListener('pointerdown', (e) => jump(Math.floor(overAt(e) * partsOf(current()).total) - Math.floor(position())));

$('offset').addEventListener('input', (e) => {
  $('offset-out').textContent = `${e.target.value} ms`;
});
$('open').addEventListener('click', () => $('settings').showModal());
$('close').addEventListener('click', () => $('settings').close());
$('arm').addEventListener('change', async (e) => {
  await boot();
  rehearsal = false;
  arm(e.target.checked ? nextMidnight() : null);
});
$('rehearse').addEventListener('click', async () => {
  $('settings').close();
  await boot();
  rehearsal = true;
  arm(Date.now() + 50000);
});
$('clockout').addEventListener('change', (e) => {
  $('ahead').hidden = !e.target.checked;
  if (e.target.checked) clockStartAsked = true;
  else if (clockRunning) {
    send([0xfc]);
    clockRunning = false;
  }
});
$('local').addEventListener('change', (e) => send([0xb0, 122, e.target.checked ? 0 : 127]));
addEventListener('pagehide', () => {
  if ($('local').checked) send([0xb0, 122, 127]);
  if (clockRunning) send([0xfc]);
});

$('lead').innerHTML = `${Object.entries(LEADS)
  .map(([k, v]) => `<option value="${k}">${v}</option>`)
  .join('')}`;

const show = () => {
  const on = document.body.classList.toggle('show');
  $('stage').hidden = !on;
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
};
$('full').addEventListener('click', show);
$('stage').addEventListener('click', show);
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) {
    document.body.classList.remove('show');
    $('stage').hidden = true;
  }
});

window.addEventListener('keydown', async (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /** @type {any} */ (e.target).tagName === 'SELECT' || $('settings').open) return;
  if (e.key === ' ') {
    e.preventDefault();
    if (document.activeElement?.tagName === 'BUTTON') /** @type {any} */ (document.activeElement).blur();
    return toggle();
  }
  if (e.key === 'b') return show();
  if (e.key === 'Enter' && (engine?.pending || asked)) {
    e.preventDefault();
    return hurry();
  }
  const fn = keymap.get(e.key.toLowerCase());
  if (!fn) return;
  await boot();
  fn();
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') e.preventDefault();
  if (engine) keyup.get(e.key.toLowerCase())?.();
});
addEventListener('blur', () => {
  if (engine) for (const fn of keyup.values()) fn();
});

// The Yamaha: three octaves control the app, the two above them play along.
const PLAY_FROM = 72;
const CONTROL = {
  36: DO.break,
  38: DO.build,
  40: DO.drop,
  41: DO.groove,
  43: DO.next,
  45: DO.kick,
  47: DO.stutter,
  37: DO.crash,
  39: DO.impact,
  42: DO.clap,
  44: DO.roll,
  46: DO.riser,
  48: DO.back,
  50: DO.fwd,
  51: DO.cancel,
  52: DO.auto,
  53: DO.drums,
  55: DO.bass,
  57: DO.melody,
  59: DO.now,
  49: DO.stab,
  54: DO.rattle,
  56: DO.gate,
};
const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'H'];
const noteName = (m) => `${NOTES[m % 12]}${Math.floor(m / 12) - 1}`;
for (const [m, act] of Object.entries(CONTROL)) for (const [id, b] of Object.entries(pads)) if (DO[id] === act) b.querySelector('em').textContent = noteName(Number(m));
// The third octave starts the first tracks of the list.
for (let m = 60; m < PLAY_FROM; m++) CONTROL[m] = [null, () => rows[m - 60] && choose(rows[m - 60])];
const controls = (m) => $('control').checked && m < PLAY_FROM;

const snap = (m) => {
  if (!$('snap').checked) return m;
  const T = current();
  for (const d of [0, -1, 1, -2, 2]) if (T.scale.includes((((m + d - T.root) % 12) + 12) % 12)) return m + d;
  return m;
};

const pressed = new Set();
// Letting go does what fits the key as it was pressed, even when its role has changed since.
const letGo = (m) => {
  sustained.delete(m);
  held.get(m)?.stop(ctx.currentTime);
  held.delete(m);
};
const noteOn = async (m, vel) => {
  pressed.add(m);
  keyEls.get(m)?.classList.add('down');
  put('touched', `Letzte Taste ${noteName(m)}, Anschlag ${Math.round(vel * 127)}`);
  if (!engine) await boot();
  letGo(m);
  if (controls(m)) {
    const [, down, up] = CONTROL[m] ?? [];
    if (up) held.set(m, { stop: up, controls: true });
    down?.();
  } else {
    // Hard and gentle touches end up close together, so nothing jumps out.
    held.set(m, engine.note($('lead').value, snap(m), 0.5 + 0.35 * vel, bend));
  }
  if (!pressed.has(m)) noteOff(m); // released while the sound started up
};
const noteOff = (m) => {
  pressed.delete(m);
  keyEls.get(m)?.classList.remove('down');
  if (sustain && held.has(m) && !held.get(m).controls) sustained.add(m);
  else letGo(m);
};
// The keyboard is gone: nothing may stay pressed.
const letAllGo = () => {
  sustain = false;
  for (const m of new Set([...pressed, ...held.keys()])) noteOff(m);
  bend?.offset.setTargetAtTime(0, ctx.currentTime, 0.005);
};

const onMidi = ({ data: [status, a, b] }) => {
  if (status >= 0xf0 || (status & 15) !== 0) return; // only the main voice
  const kind = status & 0xf0;
  if (kind === 0x90 && b > 0) noteOn(a, b / 127);
  else if (kind === 0x80 || kind === 0x90) noteOff(a);
  else if (kind === 0xe0 && bend) bend.offset.setTargetAtTime((((b << 7) + a - 8192) / 8192) * 200, ctx.currentTime, 0.005);
  else if (kind === 0xb0 && a === 64) {
    sustain = b >= 64;
    if (!sustain) {
      for (const m of sustained) letGo(m);
    }
  } else if (kind === 0xb0 && a === 74 && engine) {
    const x = Math.abs(b - 64) < 4 ? 0 : (b - 64) / 63;
    setFader('filter', x);
  } else if (kind === 0xb0 && a === 71 && engine) {
    const x = Math.max(0, (b - 68) / 59);
    setFader('space', x);
  }
};

const connectMidi = async () => {
  if (!navigator.requestMIDIAccess) {
    $('midi').textContent = 'Dieser Browser kann kein MIDI';
    return;
  }
  let access;
  try {
    access = await navigator.requestMIDIAccess();
  } catch {
    $('midi').textContent = 'MIDI ist im Browser nicht erlaubt';
    return;
  }
  const scan = () => {
    const pick = (ports) => {
      const live = [...ports.values()].filter((p) => p.state === 'connected' && !/through/i.test(p.name));
      return live.find((p) => /yamaha|digital keyboard|psr/i.test(`${p.name} ${p.manufacturer}`)) ?? live[0] ?? null;
    };
    const input = pick(access.inputs);
    const output = pick(access.outputs);
    if (midi.in && midi.in !== input) {
      midi.in.onmidimessage = null;
      letAllGo();
    }
    if (input) input.onmidimessage = onMidi;
    const fresh = output && output !== midi.out;
    midi = { in: input, out: output };
    if (fresh && $('local').checked) send([0xb0, 122, 0]);
    if (fresh && view.playing) clockStartAsked = $('clockout').checked;
    $('midi').textContent = input ? `${input.name} verbunden` : 'Kein Yamaha per USB gefunden';
    $('midi').className = input ? 'ok' : '';
  };
  access.onstatechange = scan;
  scan();
};

const NOTE_NAMES = ['C', '', 'D', '', 'E', 'F', '', 'G', '', 'A', '', 'H'];
const GROUPS = [36, 43, 45, 48, 53, 59, 60, PLAY_FROM]; // the white keys where another kind of control begins
const keyEls = new Map();
const buildKeys = () => {
  for (let m = 36; m <= 96; m++) {
    const el = document.createElement('div');
    el.className = NOTE_NAMES[m % 12] ? 'w' : 'k';
    el.addEventListener('pointerdown', (e) => {
      el.releasePointerCapture?.(e.pointerId);
      noteOn(m, 0.75);
    });
    el.addEventListener('pointerenter', (e) => {
      if (e.buttons && !controls(m)) noteOn(m, 0.75);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => el.classList.contains('down') && noteOff(m));
    keyEls.set(m, el);
    $('keys').append(el);
  }
};
// Keys that control something are drawn wider than those that only play, to make room for their names.
const labelKeys = () => {
  const T = current();
  const width = (m) => (controls(m) ? 2.3 : 1);
  const whites = [...keyEls.keys()].filter((m) => NOTE_NAMES[m % 12]);
  const unit = 100 / whites.reduce((n, m) => n + width(m), 0);
  let left = 0;
  for (const [m, el] of keyEls) {
    const c = controls(m);
    const white = NOTE_NAMES[m % 12] !== '';
    const wide = width(m) * unit * (white ? 1 : 0.5);
    el.style.width = `${wide}%`;
    el.style.left = `${white ? left : left - wide / 2}%`;
    if (white) left += wide;
    const name = CONTROL[m]?.[0] ?? (m >= 60 && rows[m - 60] ? String(m - 59) : '');
    el.classList.toggle('ctl', c);
    el.classList.toggle('group', c && GROUPS.includes(m));
    el.classList.toggle('number', c && m >= 60);
    el.classList.toggle('fit', !c && T.scale.includes((m - T.root + 120) % 12));
    el.innerHTML = c ? `<span>${name}</span>${m % 12 ? '' : `<small>${noteName(m)}</small>`}` : NOTE_NAMES[m % 12];
  }
};
$('control').addEventListener('change', labelKeys);

// Display
const set = (el, cls, on) => el.classList.toggle(cls, on);
const put = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
let shownTrack = null;
const two = (x) => String(x).padStart(2, '0');
let heardNow = 0;
// The bar now heard, with its fraction
const position = () => {
  if (!view.playing) return view.at;
  return view.at + Math.min(1, view.s / 16 + Math.max(0, Math.min(1 / 16, (heardNow - view.t) / view.long)));
};
const samples = new Float32Array(1024);
const loudness = (analyser) => {
  analyser.getFloatTimeDomainData(samples);
  let top = 0;
  for (const x of samples) top = Math.max(top, Math.abs(x));
  return top;
};
const drawMeter = (f, x) => {
  f.shown = Math.max(x, (f.shown ?? 0) * 0.9);
  const c = f.meter.getContext('2d');
  const h = f.meter.clientHeight;
  if (f.meter.height !== h) f.meter.height = h;
  c.clearRect(0, 0, 7, h);
  // Drawn on the scale of the fader next to it
  const rows = Math.floor((h - 18) / 9);
  const lit = Math.round(Math.sqrt(Math.min(1, f.shown)) * rows);
  for (let k = 0; k < rows; k++) {
    c.fillStyle = k >= lit ? '#b7b3a6' : k > rows * 0.94 ? '#e8501e' : '#1c1b18';
    c.fillRect(0, h - 9 - (k + 1) * 9 + 1, 7, 8);
  }
};

let held10 = 0; // the peak level, falling slowly
let told = 0; // when the numbers were last written
let laneTexts = [];
// The names of the lanes; a click silences a layer of the synths.
const buildLanes = (T) => {
  const lanes = lanesOf(T);
  laneTexts = lanes.map(({ id, name }, n) => {
    const el = document.createElement(T.bars || id === 'fx' ? 'div' : 'button');
    el.style.top = `calc(${RULER}px + (100% - ${RULER}px) * ${(n + 0.5) / lanes.length})`;
    el.innerHTML = `<b>${name}</b><span></span>`;
    if (el.tagName === 'BUTTON') {
      el.title = `${name} stumm schalten`;
      el.addEventListener('pointerdown', async () => {
        await boot();
        engine.mute(id);
      });
    }
    return { id, el, out: el.lastChild };
  });
  $('lanes').replaceChildren(...laneTexts.map((x) => x.el));
};
const tellLanes = (wave, T, at, levels, shown) => {
  lanesOf(T).forEach(({ id, at: place, channel }, n) => {
    let x = levels[id] ?? 0;
    if (T.bars) {
      const from = Math.floor(seconds(T, at) * 150);
      const row = lanesOf(T).length;
      x = 0;
      if (wave) for (let i = Math.max(0, from - 30); i < from; i++) x = Math.max(x, wave[i * row + place] / 255);
      x *= shown[channel];
    }
    const text = view.playing && x > 0.003 ? signed(20 * Math.log10(x)) : '−∞';
    if (laneTexts[n].out.textContent !== text) laneTexts[n].out.textContent = text;
    set(laneTexts[n].el, 'off', !T.bars && engine?.mutes[id]);
  });
};
const showParts = (st) => {
  const bar = Math.floor(view.at);
  // With one kind of part asked for, the next one of it is marked.
  const asked = st?.queueSection ? partButtons.filter((x) => x.p.id === st.queueSection) : [];
  const next =
    st?.queuePart !== null && st?.queuePart !== undefined ? partButtons.find((x) => (view.deck === null ? x.n : x.p.from) === st.queuePart) : (asked.find((x) => x.p.from > bar) ?? asked[0]);
  for (const x of partButtons) {
    set(x.b, 'on', bar >= x.p.from && bar < x.p.to);
    set(x.b, 'ask', x === next && Boolean(st?.queueSection));
  }
};
const steps = Array.from({ length: 8 }, () => $('steps').appendChild(document.createElement('div')));
const showPlan = (st, T) => {
  const mix = st?.mix;
  const over = mix?.over ?? 8;
  steps.forEach((el, k) => {
    const text = k < 2 ? 'Neue Becken kommen' : k === 2 ? 'Kicks tauschen' : k >= over ? 'Tempo gleitet' : k === over - 2 ? 'Melodie geht' : k === over - 1 ? 'Bass geht' : 'Beide laufen';
    if (el.textContent !== text) el.textContent = text;
    set(el, 'now', mix?.n === k);
    set(el, 'done', mix ? k < mix.n : false);
  });
  set($('steps'), 'on', Boolean(mix));
  for (const id of ['cancel', 'now']) $(id).disabled = !engine?.pending && !asked;
  // What comes next, chosen or by itself
  const at = Math.floor(view.at) + 1;
  const queued = rows.find((r) => r.i === (r.set ? st?.queueDeck : st?.queueTrack));
  const mixed = mix && rows.find((r) => r.i === (r.set ? mix.deck : mix.track));
  const row = queued ?? mixed;
  const count = (n) => `${n} ${n === 1 ? 'Takt' : 'Takten'}`;
  const say = (label, name, artist, when) => {
    put('next-label', label);
    put('next-name', name);
    put('next-artist', artist);
    put('next-when', when);
  };
  const end = engine?.ending ?? null;
  if (asked) return say('Countdown abbrechen?', 'Stopp', '', 'Sofort beendet alles');
  if (end !== null) return say('Gewählt', 'Schluss', '', end > 8 ? 'beginnt an der nächsten Phrase' : `in ${count(end)}`);
  if (row) {
    const t = row.set ? recordings[row.i] : TRACKS[row.i];
    if (queued && mixed) return say('Danach gewählt', t.name, row.set ? t.artist : '', `nach ${mixed.cells[0]}`);
    return say(mix ? 'Übergang zu' : 'Gewählt', t.name, row.set ? t.artist : '', `${mix ? `in ${count(8 - mix.n)}` : 'beginnt am nächsten Takt'}, ${T.key} zu ${t.key}`);
  }
  // Parts change over at a phrase of four bars or where the playing one ends.
  const wait = Math.min(4 - (view.bar % 4), view.bars - view.bar);
  if (st?.queueSection) return say('Gewählt', SECTIONS[st.queueSection].name, '', st.now ? 'am nächsten Takt' : wait === 1 ? 'im nächsten Takt' : `in ${wait} Takten`);
  if (!view.playing) return say('Als Nächstes', '', '', '');
  if (view.section === 'wait') return say('Danach', 'Countdown', '', `in ${count(Math.max(1, view.bars - view.bar))}`);
  if (view.section === 'countdown') return say('Danach', 'Drop', '', `in ${count(16 - view.bar)}`);
  if (!st.auto) return say('Schleife', SECTIONS[view.section]?.name ?? '', '', 'Wiederholt sich, bis du wechselst');
  const { total, parts } = partsOf(T);
  const part = parts.find((p) => p.from >= at);
  if (part) return say('Danach', SECTIONS[part.id].name, '', `in ${count(part.from + 1 - at)}`);
  const left = total + 1 - at;
  if (st.chain) return say('Danach', nextRow().cells[0], '', `Track endet in ${count(left)}`);
  return say('Danach', 'Von vorn', '', `Track endet in ${count(left)}`);
};

const frame = () => {
  requestAnimationFrame(frame);
  const now = performance.now();
  heardNow = ctx ? heard().contextTime + (now - heard().performanceTime) / 1000 : 0;
  while (queue.length && queue[0].t <= heardNow) {
    const e = queue.shift();
    if (e.kind === 'step') {
      const { s } = e;
      Object.assign(view, { track: s.track, section: s.section, deck: s.deck, bar: s.bar, s: s.s, bars: s.bars, bpm: s.bpm, long: s.long, t: e.t });
      if (s.deck !== null || s.section === 'mix') view.at = s.at;
      else {
        const { parts } = partsOf(TRACKS[s.track]);
        const part = parts[s.journey];
        // The countdown runs towards the last drop.
        const drop = parts.findLast((p) => p.id === 'drop').from;
        view.at = part?.id === s.section ? part.from + Math.min(s.bar, part.to - part.from - 1) : drop - (s.section === 'countdown' ? 16 - s.bar : 16);
      }
    }
    if (e.kind === 'kick') view.kick = now;
    if (e.kind === 'end' && e.value === engine.st.run) {
      ended();
      view.at = 0;
      break;
    }
    if (e.kind === 'count') view.count = e.value;
    if (e.kind === 'midnight') {
      view.count = null;
      view.party = now;
    }
  }
  queue.sort((a, b) => a.t - b.t);
  const T = current();
  if (shownTrack !== T) {
    shownTrack = T;
    labelKeys();
    buildParts();
    buildLanes(T);
    const row = rows[chosen()];
    row?.el.scrollIntoView({ block: 'nearest' });
  }
  const st = engine?.st;
  if (asked && (!st.phase || now - asked > 6000)) asked = 0;
  set($('play'), 'ask', asked || (engine?.ending ?? null) !== null);
  put('play', view.playing ? 'Stopp' : 'Start');
  put('now-track', T.name);
  put('now-artist', view.deck === null ? '' : T.artist);
  put('now-section', view.playing ? (view.section === 'mix' ? 'Übergang' : view.section === 'wait' ? 'Vorlauf' : (SECTIONS[view.section]?.name ?? 'Countdown')) : 'Bereit');
  put('now-bar', view.playing ? `${view.bar + 1}/${view.bars}` : '');
  put('pos', String(Math.max(1, Math.floor(view.at) + 1)));
  put('of', `/${partsOf(T).total}`);
  const tempo = view.playing ? view.bpm : view.deck === null ? T.bpm : 240 / (T.bars[1] - T.bars[0]);
  put('bpm', signed(tempo));
  put('key', T.key);
  const left = Math.max(0, Math.ceil(((target ?? nextMidnight()) - Date.now()) / 1000));
  put('clock', `${Math.floor(left / 3600)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`);
  put('clock-label', rehearsal ? 'Probe' : $('arm').checked ? 'Bis Mitternacht' : 'Mitternacht, Countdown aus');
  rows.forEach((r) => {
    const far = 100 * (r.bpm / tempo - 1);
    const text = Math.abs(far) < 0.3 ? '0 %' : `${far > 0 ? '+' : ''}${signed(far)} %`;
    if (r.el.cells[4].textContent !== text) r.el.cells[4].textContent = text;
    set(r.el, 'on', r.set ? view.deck === r.i : view.deck === null && view.track === r.i);
    set(r.el, 'next', r.set ? st?.queueDeck === r.i || (st?.mix?.deck === r.i && view.section !== 'mix') : st?.queueTrack === r.i || (st?.mix?.track === r.i && view.section !== 'mix'));
  });
  showParts(st);
  showPlan(st, T);
  set($('auto'), 'lit', st?.auto ?? true);
  set($('chain'), 'lit', st?.chain ?? false);
  for (const [id, name] of [['kick', 'kick'], ['stutter', 'stutter'], ['rattle', 'stutter'], ['gate', 'gate'], ...Object.keys(PADS.tap).map((x) => [x, x])]) {
    set(pads[id], 'wait', Boolean(engine?.waiting.has(name)) && ((id !== 'rattle' && id !== 'stutter') || pads[id].classList.contains('down')));
  }
  const levels = {};
  if (engine) {
    for (const [id, m] of Object.entries(engine.meters)) drawMeter(fader[id], loudness(m));
    for (const [id, m] of Object.entries(engine.lanes)) levels[id] = loudness(m);
    const top = loudness(engine.analyser);
    drawMeter(fader.volume, top);
    held10 = Math.max(top, held10 * 0.985);
  }
  for (const f of FADERS) if (f.key) set(f.button, 'lit', Number(f.el.value) > 0);
  if (document.body.classList.contains('show')) drawStage($('stage'), view, engine?.analyser, true, target, T);
  else {
    if (view.playing) remember(now, levels);
    const at = position();
    const wave = peaks.get(T) ?? null;
    const square = (id) => Number(fader[id].el.value) ** 2;
    const shown = { drums: square('drums'), bass: square('bass'), melody: square('melody'), off: view.deck === null ? engine?.mutes : null };
    drawWave($('wave'), T, at, wave, shown, view.playing, now, view.long * 1000);
    drawOverview($('overview'), T, at, wave, hover);
    drawSpectrum($('spectrum'), engine?.analyser);
    if (now - told > 200) {
      told = now;
      put('peak', view.playing && held10 > 0.001 ? signed(20 * Math.log10(held10)) : '−∞');
      tellLanes(wave, T, at, levels, shown);
      if (ctx) {
        put('audio', `${signed(ctx.sampleRate / 1000, 0)} kHz, Verzögerung ${Math.round(1000 * (ctx.baseLatency + (ctx.outputLatency || 0)))} ms`);
        const n = ctx.playbackStats?.underrunEvents;
        put('dropouts', n === undefined ? '' : `Aussetzer ${n}`);
      }
    }
  }
};

const manifest = await fetch('set/index.json').catch(() => null);
if (manifest?.ok) {
  recordings = (await manifest.json()).tracks;
  view.deck = 0;
}
const loadPeaks = async (t, url) => {
  const r = await fetch(url).catch(() => null);
  if (r?.ok) peaks.set(t, new Uint8Array(await r.arrayBuffer()));
};
for (const t of recordings) loadPeaks(t, `set/${t.file}.peaks`);
for (const t of TRACKS) loadPeaks(t, `waves/${waveFile(t)}`);
buildList();
buildKeys();
labelKeys();
connectMidi();
frame();
// On New Year's Eve the countdown is on from the first Start.
const today = new Date();
if (today.getMonth() === 11 && today.getDate() === 31) {
  $('arm').checked = true;
  target = null;
  const first = async () => {
    removeEventListener('pointerdown', first);
    removeEventListener('keydown', first);
    await boot();
    if ($('arm').checked && target === null) arm(nextMidnight());
  };
  addEventListener('pointerdown', first);
  addEventListener('keydown', first);
}
