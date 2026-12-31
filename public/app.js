import { drawOverview, drawWave, partsOf, remember } from './display.js';
import { createEngine, LEADS } from './engine.js';
import { drawStage } from './stage.js';
import { SECTIONS, TRACKS } from './tracks.js';

const $ = (id) => document.getElementById(id);
const LOOKAHEAD = 0.18;
const NEW_YEAR = TRACKS.length - 1;

let ctx = null;
let engine = null;
let bend = null;
let midi = { in: null, out: null };
let deck = null; // plays the prepared recordings
let recordings = []; // what there is of them on this computer
const peaks = []; // their waveforms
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
const toPerf = (t) => { const o = heard(); return o.performanceTime + (t - o.contextTime) * 1000; };
const toCtx = (p) => { const o = heard(); return o.contextTime + (p - o.performanceTime) / 1000; };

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
  if (ctx?.state === 'suspended') ctx.resume();
  return (booting ??= firstBoot());
};
const firstBoot = async () => {
  const began = performance.now();
  ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
  engine = createEngine(ctx, { onStep, onHit });
  bend = ctx.createConstantSource();
  bend.offset.value = 0;
  bend.start();
  if (recordings.length) {
    deck = engine.attachSet(recordings);
    deck.load(engine.st.resume).catch(() => {});
  }
  for (const f of FADERS) f.apply(Number(f.el.value));
  window.kickwerk = { ctx, engine, view, bootMs: performance.now() - began };
  new Worker('timer.js').onmessage = pump;
  await ctx.resume();
};

const current = () => (view.deck === null ? TRACKS[view.track] : recordings[view.deck]);

const start = async (track = view.track) => {
  if (track !== 'set') {
    engine.st.track = track;
    view.deck = null;
  }
  engine.st.section = 'intro';
  engine.st.journey = 0;
  if (track === 'set') {
    await deck.load(engine.st.resume);
    engine.startDeck(engine.st.resume, ctx.currentTime + 0.08);
  } else engine.start(ctx.currentTime + 0.08);
  if (pendingBar) { engine.seek(pendingBar); pendingBar = 0; }
  view.playing = true;
  navigator.wakeLock?.request('screen').catch(() => {});
};

const stop = () => {
  engine.stop();
  view.playing = false;
  view.count = null;
  queue.length = 0;
  if (clockRunning) send([0xfc]);
  clockRunning = false;
};

const pump = () => {
  if (target !== null) {
    if (Date.now() > target + 1000) {
      target = rehearsal && $('arm').checked ? nextMidnight() : null;
      if (!rehearsal) $('arm').checked = false;
      rehearsal = false;
    } else {
      const when = toCtx(performance.now() + (target - Date.now()));
      // Once the drop is scheduled, its time must not be armed a second time.
      if (!engine.st.phase && when - ctx.currentTime > 1) engine.armMidnight(when);
      if (!engine.st.playing && when - ctx.currentTime < 92 && when - ctx.currentTime > 33) { pendingBar = 0; start(NEW_YEAR); }
    }
  }
  if (!engine.st.playing) return;
  // After the computer was asleep or very busy, carry on from now instead of catching up.
  if (engine.st.next < ctx.currentTime - 0.3 && !engine.st.phase) engine.st.next = ctx.currentTime + 0.05;
  engine.tick(ctx.currentTime + LOOKAHEAD);
};

const arm = (time) => {
  target = time;
  if (engine && time === null) engine.disarm();
};

// Controls
const FADERS = [
  { id: 'drums', name: 'Schlagzeug', value: 1, key: 'Q', apply: (x) => engine.level('drums', x) },
  { id: 'bass', name: 'Bass', value: 1, key: 'W', apply: (x) => engine.level('bass', x) },
  { id: 'melody', name: 'Melodie', value: 1, key: 'E', apply: (x) => engine.level('melody', x) },
  { id: 'live', name: 'Tasten', value: 0.4, apply: (x) => engine.liveVolume(x) },
  { id: 'filter', name: 'Filter', value: 0, min: -1, first: true, apply: (x) => engine.filter(Math.abs(x) < 0.05 ? 0 : x) },
  { id: 'space', name: 'Echo', value: 0, apply: (x) => engine.space(x) },
  { id: 'hardness', name: 'Härte', value: 0.6, apply: (x) => engine.hardness(x) },
  { id: 'volume', name: 'Gesamt', value: 0.9, apply: (x) => engine.volume(x) },
];
const fader = Object.fromEntries(FADERS.map((f) => [f.id, f]));
const setFader = (id, x) => { fader[id].el.value = x; fader[id].apply(x); };
for (const f of FADERS) {
  const ch = document.createElement('div');
  ch.className = f.first ? 'ch first' : 'ch';
  ch.innerHTML = `<span>${f.name}</span><div class="slot">${f.min || f.id === 'space' || f.id === 'hardness' ? '' : '<canvas width="1" height="60"></canvas>'}<input type="range" aria-label="${f.name}" min="${f.min ?? 0}" max="1" step="0.01" value="${f.value}"></div>`;
  f.el = ch.querySelector('input');
  f.meter = ch.querySelector('canvas');
  f.el.addEventListener('input', () => engine && f.apply(Number(f.el.value)));
  f.el.addEventListener('dblclick', () => { f.el.value = f.value; if (engine) f.apply(f.value); });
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
    b.addEventListener('pointerdown', () => { f.el.value = 0; if (engine) f.apply(0); });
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
    return { set, i, cells: [t.name, set ? t.artist : t.mood, Math.round(bpm), length(time)] };
  };
  rows = [...recordings.map(entry(true)), ...TRACKS.map(entry(false))];
  $('list').replaceChildren(...rows.map((r, n) => {
    const tr = document.createElement('tr');
    if (n && r.i === 0) tr.className = 'gap';
    for (const text of [n + 1, ...r.cells]) tr.insertCell().textContent = text;
    tr.addEventListener('click', () => choose(r));
    r.el = tr;
    return tr;
  }));
};
const chosen = () => rows.findIndex((r) => (r.set ? view.deck === r.i : view.deck === null && view.track === r.i));
const chooseNext = () => {
  let n = (chosen() + 1) % rows.length;
  if (!rows[n].set && rows[n].i === NEW_YEAR) n = 0; // waits for midnight
  choose(rows[n]);
};

const chooseSection = (id) => {
  if (engine.st.playing) engine.section(id);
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
const toggleAuto = () => { engine.st.auto = !engine.st.auto; };
keymap.set('a', toggleAuto);
keymap.set('escape', () => engine.cancel());
keymap.set('arrowleft', () => jump(-4));
keymap.set('arrowright', () => jump(4));

const hold = (id, x) => [() => engine[id](x), () => engine[id](Number(fader[id].el.value))];
const DO = {
  groove: ['Groove', () => chooseSection('groove')], break: ['Pause', () => chooseSection('break')],
  build: ['Aufbau', () => chooseSection('build')], drop: ['Drop', () => chooseSection('drop')],
  kick: ['Kick weg', () => engine.holdKick(true), () => engine.holdKick(false)],
  stutter: ['Stottern', () => engine.stutter(true), () => engine.stutter(false)],
  low: ['Dumpf', ...hold('filter', -0.55)], high: ['Dünn', ...hold('filter', 0.6)], echo: ['Echo', ...hold('space', 0.75)],
  crash: ['Crash', () => engine.hit('crash')], impact: ['Einschlag', () => engine.hit('impact')], clap: ['Clap', () => engine.hit('clap')],
  siren: ['Sirene', () => engine.hit('siren')], bell: ['Glocke', () => engine.hit('bell')], firework: ['Feuerwerk', () => engine.hit('firework')],
  next: ['Nächster', chooseNext], back: ['Zurück', () => jump(-4)], fwd: ['Vor', () => jump(4)], auto: ['Autopilot', toggleAuto], cancel: ['Abbrechen', () => engine.cancel()],
  drums: ['Schlagzeug', () => cutChannel('drums')], bass: ['Bass', () => cutChannel('bass')], melody: ['Melodie', () => cutChannel('melody')],
};
const PADS = { groove: 'X', break: 'C', build: 'V', drop: 'N', kick: 'S', stutter: 'D', low: 'R', high: 'T', echo: 'Z', next: 'U', crash: 'F', impact: 'G', clap: 'H', siren: 'J', bell: 'K', firework: 'L' };
const pads = Object.fromEntries(Object.entries(PADS).map(([id, key]) => {
  const [name, down, up] = DO[id];
  const b = document.createElement('button');
  b.innerHTML = `<span>${name}</span><kbd>${key}</kbd>`;
  const press = async () => { await boot(); b.classList.add('down'); down(); };
  const release = () => { if (!b.classList.contains('down')) return; b.classList.remove('down'); up?.(); };
  b.addEventListener('pointerdown', (e) => { if (!e.button) press(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, release);
  b.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) press(); });
  b.addEventListener('keyup', (e) => { if (e.key === 'Enter') release(); });
  keymap.set(key.toLowerCase(), press);
  keyup.set(key.toLowerCase(), release);
  $('pads').append(b);
  return [id, b];
}));

const toggle = async () => {
  await boot();
  if (engine.st.playing) return stop();
  if (view.deck !== null) engine.st.resume = view.deck;
  pendingBar = Math.floor(view.at);
  await start(view.deck === null ? view.track : 'set');
};
$('play').addEventListener('click', toggle);
$('back').addEventListener('click', () => jump(-4));
$('fwd').addEventListener('click', () => jump(4));
$('auto').addEventListener('click', async () => { await boot(); toggleAuto(); });
$('cancel').addEventListener('click', () => engine.cancel());

// The overview jumps to where it is clicked.
let hover = null;
const overAt = (e) => Math.min(0.999, Math.max(0, e.offsetX / $('overview').clientWidth));
$('overview').addEventListener('pointermove', (e) => { hover = overAt(e); });
$('overview').addEventListener('pointerleave', () => { hover = null; });
$('overview').addEventListener('pointerdown', (e) => jump(Math.floor(overAt(e) * partsOf(current()).total) - Math.floor(position())));

$('offset').addEventListener('input', (e) => { $('offset-out').textContent = `${e.target.value} ms`; });
$('open').addEventListener('click', () => $('settings').showModal());
$('close').addEventListener('click', () => $('settings').close());
$('arm').addEventListener('change', async (e) => { await boot(); rehearsal = false; arm(e.target.checked ? nextMidnight() : null); });
$('rehearse').addEventListener('click', async () => { $('settings').close(); await boot(); rehearsal = true; arm(Date.now() + 50000); });
$('clockout').addEventListener('change', (e) => {
  $('ahead').hidden = !e.target.checked;
  if (e.target.checked) clockStartAsked = true;
  else if (clockRunning) { send([0xfc]); clockRunning = false; }
});
$('local').addEventListener('change', (e) => send([0xb0, 122, e.target.checked ? 0 : 127]));
addEventListener('pagehide', () => { if ($('local').checked) send([0xb0, 122, 127]); if (clockRunning) send([0xfc]); });

$('lead').innerHTML = `${Object.entries(LEADS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}`;

const show = () => {
  const on = document.body.classList.toggle('show');
  $('stage').hidden = !on;
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
};
$('full').addEventListener('click', show);
$('stage').addEventListener('click', show);
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { document.body.classList.remove('show'); $('stage').hidden = true; } });

addEventListener('keydown', async (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT' || $('settings').open) return;
  if (e.key === ' ') { e.preventDefault(); if (e.target.tagName === 'BUTTON') e.target.blur(); return toggle(); }
  if (e.key === 'b') return show();
  const fn = keymap.get(e.key.toLowerCase());
  if (!fn) return;
  await boot();
  fn();
});
addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); if (engine) keyup.get(e.key.toLowerCase())?.(); });
addEventListener('blur', () => { if (engine) for (const fn of keyup.values()) fn(); });

// The Yamaha: three octaves control the app, the two above them play along.
const PLAY_FROM = 72;
const CONTROL = {
  36: DO.break, 38: DO.build, 40: DO.drop, 41: DO.groove, 43: DO.next, 45: DO.kick, 47: DO.stutter,
  37: DO.crash, 39: DO.impact, 42: DO.clap, 44: DO.siren, 46: DO.firework,
  48: DO.back, 50: DO.fwd, 51: DO.cancel, 52: DO.auto, 53: DO.drums, 55: DO.bass, 57: DO.melody, 59: DO.echo,
  49: DO.bell, 54: DO.low, 56: DO.high,
};
// The third octave starts the first tracks of the list.
for (let m = 60; m < PLAY_FROM; m++) CONTROL[m] = [null, () => rows[m - 60] && choose(rows[m - 60])];
const controls = (m) => $('control').checked && m < PLAY_FROM;

const snap = (m) => {
  if (!$('snap').checked) return m;
  const T = current();
  for (const d of [0, -1, 1, -2, 2]) if (T.scale.includes((((m + d - T.root) % 12) + 12) % 12)) return m + d;
  return m;
};

const noteOn = async (m, vel) => {
  if (!engine) await boot();
  keyEls.get(m)?.classList.add('down');
  if (controls(m)) return CONTROL[m]?.[1]();
  held.get(m)?.stop(ctx.currentTime);
  // Hard and gentle touches end up close together, so nothing jumps out.
  held.set(m, engine.note($('lead').value, snap(m), 0.5 + 0.35 * vel, bend));
};
const noteOff = (m) => {
  keyEls.get(m)?.classList.remove('down');
  if (controls(m)) return engine && CONTROL[m]?.[2]?.();
  if (sustain) return sustained.add(m);
  held.get(m)?.stop(ctx.currentTime);
  held.delete(m);
};

const onMidi = ({ data: [status, a, b] }) => {
  if (status >= 0xf0 || (status & 15) !== 0) return; // only the main voice
  const kind = status & 0xf0;
  if (kind === 0x90 && b > 0) noteOn(a, b / 127);
  else if (kind === 0x80 || kind === 0x90) noteOff(a);
  else if (kind === 0xe0 && bend) bend.offset.setTargetAtTime((((b << 7) + a - 8192) / 8192) * 200, ctx.currentTime, 0.005);
  else if (kind === 0xb0 && a === 64) {
    sustain = b >= 64;
    if (!sustain) { for (const m of sustained) noteOff(m); sustained.clear(); }
  } else if (kind === 0xb0 && a === 74 && engine) {
    const x = Math.abs(b - 64) < 4 ? 0 : (b - 64) / 63;
    setFader('filter', x);
  } else if (kind === 0xb0 && a === 71 && engine) {
    const x = Math.max(0, (b - 68) / 59);
    setFader('space', x);
  }
};

const connectMidi = async () => {
  if (!navigator.requestMIDIAccess) { $('midi').textContent = 'Dieser Browser kann kein MIDI'; return; }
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
    if (midi.in && midi.in !== input) midi.in.onmidimessage = null;
    if (input) input.onmidimessage = onMidi;
    const fresh = output && output !== midi.out;
    midi = { in: input, out: output };
    if (fresh && $('local').checked) send([0xb0, 122, 0]);
    $('midi').textContent = input ? `${input.name} verbunden` : 'Kein Yamaha per USB gefunden';
    $('midi').className = input ? 'ok' : '';
  };
  access.onstatechange = scan;
  scan();
};

const NOTE_NAMES = ['C', '', 'D', '', 'E', 'F', '', 'G', '', 'A', '', 'H'];
const keyEls = new Map();
const buildKeys = () => {
  const white = 36;
  let n = 0;
  for (let m = 36; m <= 96; m++) {
    const isW = NOTE_NAMES[m % 12] !== '';
    const el = document.createElement('div');
    el.className = isW ? 'w' : 'k';
    if (isW) n += 1;
    else {
      el.style.width = `${(100 / white) * 0.62}%`;
      el.style.left = `${(100 / white) * (n - 0.31)}%`;
    }
    el.addEventListener('pointerdown', (e) => { el.releasePointerCapture?.(e.pointerId); noteOn(m, 0.75); });
    el.addEventListener('pointerenter', (e) => { if (e.buttons && !controls(m)) noteOn(m, 0.75); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => el.classList.contains('down') && noteOff(m));
    keyEls.set(m, el);
    $('keys').append(el);
  }
};
const labelKeys = () => {
  const T = current();
  for (const [m, el] of keyEls) {
    const c = controls(m);
    const name = CONTROL[m]?.[0] ?? (m >= 60 && rows[m - 60] ? String(m - 59) : '');
    el.classList.toggle('ctl', c);
    el.classList.toggle('fit', !c && T.scale.includes((m - T.root + 120) % 12));
    el.innerHTML = !c ? NOTE_NAMES[m % 12] : /^\d*$/.test(name) ? name : `<span class="label">${name}</span>`;
  }
};
$('control').addEventListener('change', labelKeys);

// Display
const set = (el, cls, on) => el.classList.toggle(cls, on);
const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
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
  const h = f.meter.height;
  c.clearRect(0, 0, 1, h);
  const lit = Math.round(Math.min(1, f.shown) * h);
  c.fillStyle = '#a19d90';
  c.fillRect(0, 0, 1, h);
  c.fillStyle = '#1c1b18';
  c.fillRect(0, h - lit, 1, lit);
  if (lit > h * 0.9) { c.fillStyle = '#e8501e'; c.fillRect(0, h - lit, 1, lit - h * 0.9); }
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
      if (s.deck !== null) view.at = s.at;
      else {
        const { parts } = partsOf(TRACKS[s.track]);
        const part = parts[s.journey];
        view.at = part?.id === s.section ? part.from + Math.min(s.bar, part.to - part.from - 1) : 0;
      }
    }
    if (e.kind === 'kick') view.kick = now;
    if (e.kind === 'count') view.count = e.value;
    if (e.kind === 'midnight') { view.count = null; view.party = now; }
  }
  queue.sort((a, b) => a.t - b.t);
  const T = current();
  if (shownTrack !== T) {
    shownTrack = T;
    labelKeys();
    const row = rows[chosen()];
    row?.el.scrollIntoView({ block: 'nearest' });
  }
  const st = engine?.st;
  put('play', view.playing ? 'Stopp' : 'Start');
  put('now-track', T.name);
  put('now-artist', view.deck === null ? '' : T.artist);
  put('now-section', view.playing ? (view.section === 'mix' ? 'Übergang' : (SECTIONS[view.section]?.name ?? 'Countdown')) : 'Bereit');
  put('now-bar', view.playing ? `${view.bar + 1}/${view.bars}` : '');
  put('bpm', String(Math.round(view.playing || view.deck === null ? (view.playing ? view.bpm : T.bpm) : 240 / (T.bars[1] - T.bars[0]))));
  put('key', T.key);
  const left = Math.max(0, Math.ceil(((target ?? nextMidnight()) - Date.now()) / 1000));
  put('clock', `${Math.floor(left / 3600)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`);
  put('clock-label', rehearsal ? 'Probe' : $('arm').checked ? 'bis Mitternacht' : 'Countdown aus');
  rows.forEach((r) => {
    set(r.el, 'on', r.set ? view.deck === r.i : view.deck === null && view.track === r.i);
    set(r.el, 'next', r.set ? st?.queueDeck === r.i || (st?.mix?.deck === r.i && view.section !== 'mix') : st?.queueTrack === r.i || (st?.mix?.track === r.i && view.section !== 'mix'));
  });
  for (const id of ['groove', 'break', 'build', 'drop']) {
    set(pads[id], 'lit', view.playing && view.section === id);
    set(pads[id], 'ask', st?.queueSection === id);
    pads[id].disabled = view.deck !== null && !T.parts.some(([p]) => p === id);
  }
  set($('auto'), 'lit', st?.auto ?? true);
  $('cancel').disabled = !engine?.pending;
  const levels = {};
  if (engine) {
    for (const [id, m] of Object.entries(engine.meters)) drawMeter(fader[id], (levels[id] = loudness(m)));
    drawMeter(fader.volume, loudness(engine.analyser));
  }
  for (const f of FADERS) if (f.key) set(f.button, 'lit', Number(f.el.value) > 0);
  if (document.body.classList.contains('show')) drawStage($('stage'), view, engine?.analyser, true, target, T);
  else {
    if (view.playing) remember(now, levels);
    const at = position();
    const wave = view.deck === null ? null : peaks[view.deck];
    const shown = { drums: Number(fader.drums.el.value), bass: Number(fader.bass.el.value), melody: Number(fader.melody.el.value) };
    drawWave($('wave'), T, at, wave, shown, view.playing, now, view.long * 1000);
    drawOverview($('overview'), T, at, wave, hover);
  }
};

const manifest = await fetch('set/index.json').catch(() => null);
if (manifest?.ok) {
  recordings = (await manifest.json()).tracks;
  view.deck = 0;
  recordings.forEach(async (t, i) => { peaks[i] = new Uint8Array(await (await fetch(`set/${t.file}.peaks`)).arrayBuffer()); });
}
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
  const first = async () => { removeEventListener('pointerdown', first); removeEventListener('keydown', first); await boot(); if ($('arm').checked && target === null) arm(nextMidnight()); };
  addEventListener('pointerdown', first);
  addEventListener('keydown', first);
}
