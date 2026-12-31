import { createEngine, LEADS } from './engine.js';
import { drawStage } from './stage.js';
import { STEMS } from './set.js';
import { LAYERS, SECTIONS, TRACKS } from './tracks.js';

const $ = (id) => document.getElementById(id);
const LOOKAHEAD = 0.18;
const NEW_YEAR = TRACKS.length - 1;

let ctx = null;
let engine = null;
let bend = null;
let midi = { in: null, out: null };
let deck = null; // the prepared recordings, if there are any on this computer
let target = null; // wall-clock time of the drop, in ms
let rehearsal = false; // a test run hands back to the real countdown
let clockRunning = false;
let clockStartAsked = false;
const queue = []; // things to show once they are heard
const view = { track: 0, section: null, bar: 0, s: 0, bars: 8, deck: null, bpm: TRACKS[0].bpm, kick: 0, count: null, party: 0, playing: false };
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
  engine.volume(Number($('volume').value));
  engine.liveVolume(Number($('live').value));
  engine.filter(Number($('filter').value));
  engine.space(Number($('space').value));
  engine.hardness(Number($('hardness').value));
  const manifest = await fetch('set/index.json').catch(() => null);
  if (manifest?.ok) {
    deck = engine.attachSet((await manifest.json()).tracks);
    deck.load(0).catch(() => {});
    buildDeck();
    engine.hardness(Number($('hardness').value));
  }
  window.kickwerk = { ctx, engine, view, bootMs: performance.now() - began };
  new Worker('timer.js').onmessage = pump;
  await ctx.resume();
  for (const name of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 'year']) {
    fetch(`voice/${name}.wav`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((b) => { engine.words[name] = b; });
  }
};

const current = () => (view.deck === null || !deck ? TRACKS[view.track] : deck.tracks[view.deck]);

const start = async (track = view.track) => {
  if (track !== 'set') {
    engine.st.track = track;
    view.deck = null;
  }
  engine.st.section = 'intro';
  engine.st.journey = 0;
  if (deck && track === 'set') {
    await deck.load(engine.st.resume);
    engine.startDeck(engine.st.resume, ctx.currentTime + 0.08);
  } else engine.start(ctx.currentTime + 0.08);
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
      if (!engine.st.playing && when - ctx.currentTime < 92 && when - ctx.currentTime > 33) start(NEW_YEAR);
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
const button = (parent, label, hint, key, fn, up) => {
  const b = document.createElement('button');
  b.innerHTML = `${key ? `<kbd>${key}</kbd>` : ''}${label}${hint === null ? '' : `<small>${hint}</small>`}`;
  b.addEventListener('pointerdown', async (e) => {
    if (e.button) return;
    await boot();
    fn();
  });
  if (up) for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => engine && up());
  b.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) boot().then(fn); });
  $(parent).append(b);
  return b;
};

const keymap = new Map();
const keyup = new Map();

const chooseTrack = (i) => (engine.st.playing ? engine.track(i) : ((startedSynth = true), (view.track = i), start(i)));
const trackButtons = TRACKS.map((t, i) => {
  const b = button('tracks', t.name, t.mood, i + 1, () => chooseTrack(i));
  b.style.setProperty('--t', t.color);
  keymap.set(String(i + 1), () => chooseTrack(i));
  return b;
});

const chooseSection = (id) => {
  if (engine.st.playing) engine.section(id);
};
const SECTION_KEYS = { intro: 'Y', groove: 'X', break: 'C', build: 'V', drop: 'N', outro: 'M' };
const sectionButtons = Object.fromEntries(Object.entries(SECTIONS).map(([id, s]) => {
  const hint = { intro: 'Nur Kick und Bass', groove: 'Es läuft', break: 'Kick weg, Luft holen', build: 'Danach kommt der Drop', drop: 'Alles', outro: 'Wird leerer' }[id];
  keymap.set(SECTION_KEYS[id].toLowerCase(), () => chooseSection(id));
  return [id, button('sections', s.name, hint, SECTION_KEYS[id], () => chooseSection(id))];
}));
const autoButton = button('sections', 'Autopilot', 'Spielt allein weiter', 'A', () => toggleAuto());
const toggleAuto = () => { engine.st.auto = !engine.st.auto; };
keymap.set('a', toggleAuto);

const muteButtons = LAYERS.map((l, i) => {
  const key = 'QWERTZUI'[i];
  keymap.set(key.toLowerCase(), () => engine.mute(l.id));
  return button('mutes', l.name, null, key, () => engine.mute(l.id));
});
let deckButtons = [];
let stemButtons = [];
const chooseDeck = async (i) => {
  if (engine.st.playing) await engine.deck(i);
  else {
    engine.st.resume = i;
    await start('set');
  }
};
const buildDeck = () => {
  deckButtons = deck.tracks.map((t, i) => {
    const b = button('set', t.name, t.mood, null, () => chooseDeck(i));
    b.style.setProperty('--t', t.color);
    return b;
  });
  stemButtons = STEMS.map((s, i) => button('stems', s.name, null, 'QWER'[i], () => deck.mute(s.id)));
  STEMS.forEach((s, i) => {
    const key = 'qwer'[i];
    const synth = keymap.get(key);
    keymap.set(key, () => (view.deck === null ? synth() : deck.mute(s.id)));
  });
  $('set-row').hidden = false;
  $('tracks-title').textContent = 'Eigene Tracks';
};

const HITS = [
  ['Kick weg', 'Halten', 'S', () => engine.holdKick(true), () => engine.holdKick(false)],
  ['Stottern', 'Halten', 'D', () => engine.stutter(true), () => engine.stutter(false)],
  ['Crash', '', 'F', () => engine.hit('crash')],
  ['Einschlag', '', 'G', () => engine.hit('impact')],
  ['Clap', '', 'H', () => engine.hit('clap')],
  ['Sirene', '', 'J', () => engine.hit('siren')],
  ['Glocke', '', 'K', () => engine.hit('bell')],
  ['Feuerwerk', '', 'L', () => engine.hit('firework')],
];
for (const [name, hint, key, down, up] of HITS) {
  button('hits', name, hint, key, down, up);
  keymap.set(key.toLowerCase(), down);
  if (up) keyup.set(key.toLowerCase(), up);
}

const toggle = async () => {
  await boot();
  if (engine.st.playing) stop();
  else await start(deck && !startedSynth ? 'set' : view.track);
};
let startedSynth = false;
$('play').addEventListener('click', toggle);
$('filter').addEventListener('input', (e) => engine?.filter(Math.abs(e.target.value) < 0.05 ? 0 : Number(e.target.value)));
$('filter').addEventListener('dblclick', (e) => { e.target.value = 0; engine?.filter(0); });
$('space').addEventListener('input', (e) => engine?.space(Number(e.target.value)));
$('volume').addEventListener('input', (e) => engine?.volume(Number(e.target.value)));
$('hardness').addEventListener('input', (e) => engine?.hardness(Number(e.target.value)));
$('live').addEventListener('input', (e) => engine?.liveVolume(Number(e.target.value)));
$('offset').addEventListener('input', (e) => { $('offset-out').textContent = `${e.target.value} ms`; });
$('arm').addEventListener('change', async (e) => { await boot(); rehearsal = false; arm(e.target.checked ? nextMidnight() : null); });
$('rehearse').addEventListener('click', async () => { await boot(); rehearsal = true; arm(Date.now() + 50000); });
$('clockout').addEventListener('change', (e) => {
  if (e.target.checked) clockStartAsked = true;
  else if (clockRunning) { send([0xfc]); clockRunning = false; }
});
$('local').addEventListener('change', (e) => send([0xb0, 122, e.target.checked ? 0 : 127]));
addEventListener('pagehide', () => { if ($('local').checked) send([0xb0, 122, 127]); if (clockRunning) send([0xfc]); });

$('lead').innerHTML = `<option value="">Passend zum Track</option>${Object.entries(LEADS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}`;

const show = () => {
  const on = document.body.classList.toggle('show');
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
};
$('full').addEventListener('click', show);
$('stage').addEventListener('click', () => { if (document.body.classList.contains('show')) show(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('show'); });

addEventListener('keydown', async (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT') return;
  if (e.key === ' ') { e.preventDefault(); if (e.target.tagName === 'BUTTON') e.target.blur(); return toggle(); }
  if (e.key === 'b') return show();
  const fn = keymap.get(e.key.toLowerCase());
  if (!fn) return;
  await boot();
  fn();
});
addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); if (engine) keyup.get(e.key.toLowerCase())?.(); });
addEventListener('blur', () => { if (engine) for (const fn of keyup.values()) fn(); });

// Playing along
const CONTROL = {
  36: ['Pause', () => chooseSection('break')], 38: ['Aufbau', () => chooseSection('build')], 40: ['Drop', () => chooseSection('drop')],
  41: ['Groove', () => chooseSection('groove')], 43: ['Nächster', () => chooseTrack((view.track + 1) % NEW_YEAR)],
  45: ['Kick weg', () => engine.holdKick(true), () => engine.holdKick(false)], 47: ['Stottern', () => engine.stutter(true), () => engine.stutter(false)],
  37: ['Crash', () => engine.hit('crash')], 39: ['Einschlag', () => engine.hit('impact')], 42: ['Clap', () => engine.hit('clap')],
  44: ['Sirene', () => engine.hit('siren')], 46: ['Feuerwerk', () => engine.hit('firework')],
};

const snap = (m) => {
  if (!$('snap').checked) return m;
  const T = current();
  for (const d of [0, -1, 1, -2, 2]) if (T.scale.includes((((m + d - T.root) % 12) + 12) % 12)) return m + d;
  return m;
};

const noteOn = async (m, vel) => {
  if (!engine) await boot();
  keyEls.get(m)?.classList.add('down');
  if ($('control').checked && m < 48) return CONTROL[m]?.[1]();
  held.get(m)?.stop(ctx.currentTime);
  const sound = $('lead').value || current().lead;
  held.set(m, engine.note(sound, snap(m), 0.35 + 0.65 * vel, bend));
};
const noteOff = (m) => {
  keyEls.get(m)?.classList.remove('down');
  if ($('control').checked && m < 48) return engine && CONTROL[m]?.[2]?.();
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
    $('filter').value = x;
    engine.filter(x);
  } else if (kind === 0xb0 && a === 71 && engine) {
    const x = Math.max(0, (b - 68) / 59);
    $('space').value = x;
    engine.space(x);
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
    $('midi').textContent = input ? `Verbunden: ${input.name}` : 'Nicht verbunden. Bitte per USB anstecken und einschalten.';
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
    el.addEventListener('pointerenter', (e) => { if (e.buttons && !($('control').checked && m < 48)) noteOn(m, 0.75); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => el.classList.contains('down') && noteOff(m));
    keyEls.set(m, el);
    $('keys').append(el);
  }
};
const labelKeys = () => {
  const T = current();
  const ctl = $('control').checked;
  for (const [m, el] of keyEls) {
    const c = ctl && m < 48;
    el.classList.toggle('ctl', c);
    el.classList.toggle('fit', !c && T.scale.includes((m - T.root + 120) % 12));
    el.innerHTML = c ? `<span class="label">${CONTROL[m][0]}</span>` : NOTE_NAMES[m % 12];
  }
};
$('control').addEventListener('change', labelKeys);

// Display
const set = (el, cls, on) => el.classList.toggle(cls, on);
let shownTrack = null;
const two = (x) => String(x).padStart(2, '0');

const frame = () => {
  requestAnimationFrame(frame);
  const now = ctx ? heard().contextTime + (performance.now() - heard().performanceTime) / 1000 : 0;
  while (queue.length && queue[0].t <= now) {
    const e = queue.shift();
    if (e.kind === 'step') Object.assign(view, { track: e.s.track, section: e.s.section, deck: e.s.deck, bar: e.s.bar, s: e.s.s, bars: e.s.bars, bpm: e.s.bpm });
    if (e.kind === 'kick') view.kick = performance.now();
    if (e.kind === 'count') view.count = e.value;
    if (e.kind === 'midnight') { view.count = null; view.party = performance.now(); }
  }
  queue.sort((a, b) => a.t - b.t);
  const T = current();
  if (shownTrack !== T) {
    shownTrack = T;
    document.documentElement.style.setProperty('--c', T.color);
    labelKeys();
  }
  const st = engine?.st;
  $('play').textContent = view.playing ? 'Stopp' : 'Start';
  $('now-track').textContent = T.name;
  $('now-section').textContent = view.playing ? `${SECTIONS[view.section]?.name ?? 'Countdown'}, Takt ${view.bar + 1} von ${view.bars}` : 'Bereit';
  $('bpm').textContent = Math.round(view.bpm);
  $('key').textContent = T.key;
  $('progress').style.width = view.playing ? `${Math.min(100, ((view.bar + view.s / 16) / view.bars) * 100)}%` : '0';
  const left = Math.max(0, Math.ceil(((target ?? nextMidnight()) - Date.now()) / 1000));
  $('clock').textContent = `${Math.floor(left / 3600)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`;
  $('clock-label').textContent = rehearsal ? 'Probelauf' : $('arm').checked ? 'bis Mitternacht, Countdown an' : 'bis Mitternacht, Countdown aus';
  trackButtons.forEach((b, i) => { set(b, 'on', view.playing && view.deck === null && view.track === i); set(b, 'next', st?.queueTrack === i); });
  deckButtons.forEach((b, i) => { set(b, 'on', view.playing && view.deck === i); set(b, 'next', st?.queueDeck === i); });
  STEMS.forEach((x, i) => stemButtons[i] && set(stemButtons[i], 'off', deck.mutes[x.id]));
  $('stems').hidden = view.deck === null;
  $('mutes').hidden = view.deck !== null;
  for (const [id, b] of Object.entries(sectionButtons)) { set(b, 'on', view.playing && view.section === id); set(b, 'next', st?.queueSection === id); b.disabled = view.deck !== null && !T.parts.some(([p]) => p === id); }
  set(autoButton, 'on', st ? st.auto : true);
  LAYERS.forEach((l, i) => set(muteButtons[i], 'off', Boolean(engine?.mutes[l.id])));
  drawStage($('stage'), view, engine?.analyser, document.body.classList.contains('show'), target, T);
};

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
