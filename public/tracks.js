// Patterns: 16 steps per bar, digits are loudness (1–9), dots are rests.
// The autopilot skips tracks marked `hard`.
// "roll" is the number of snare-roll bars at the end of the build, by default all eight.
// "chordal" rows count chord notes instead of semitones.
// Note rows: semitones above the root, "!" accents a note, "~" slides into it.
export const LAYERS = [
  { id: 'kick', name: 'Kick' },
  { id: 'bass', name: 'Bass' },
  { id: 'hats', name: 'Hi-Hats' },
  { id: 'perc', name: 'Percussion' },
  { id: 'brk', name: 'Breakbeat' },
  { id: 'seq', name: 'Synth-Linie' },
  { id: 'stab', name: 'Akkorde' },
  { id: 'pad', name: 'Flächen' },
];

export const MINOR = [0, 2, 3, 5, 7, 8, 10];
export const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
export const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const m9 = [0, 7, 10, 14, 15];
const min = (r) => [r, r + 7, r + 12, r + 15];
const maj = (r) => [r, r + 7, r + 12, r + 16];

export const TRACKS = [
  {
    name: 'Nebel', mood: 'Dunkel und hypnotisch', color: '#7fb3c8', bpm: 138, root: 29, scale: MINOR, key: 'f-Moll', swing: 0.08,
    kick: { f: 43.65, top: 190, drive: 4.5, decay: 0.24, click: 0.4, tone: 2200 }, rumble: 0.75,
    hats: { c: ['2.4.2.4.2.4.2.43'], o: ['..7...7...7...7.'], r: ['5...5...5...5...'] },
    clap: ['....6.......6...'], perc: [['rim', '...5..4....5....', -0.4], ['clangLow', '..........4.....', 0.5], ['tom', '......4........5', 0.2]],
    brk: null,
    bass: { sound: 'sub', oct: 0, rows: ['. . 0 0 . . 0 . . . 0 0 . . 0 3'] },
    seq: { sound: 'pluck', oct: 36, len: 12, rows: ['0! . 0 3 . 0 . 10 . 7 . .', '0! . 0 3 . 0 . 14 . 12 . 7'] },
    stab: { sound: 'dub', oct: 24, chords: [m9, m9, m9, [-4, 3, 8, 12, 15]], rows: ['...8..6.........', '...8..6.......5.'] },
    pad: { oct: 24, bars: 4, chords: [m9, [-4, 3, 8, 12, 19]] }, lead: 'pluck',
  },
  {
    name: 'Säure', mood: 'Blubbernde Acid-Linie', color: '#d6e04a', bpm: 140, root: 33, scale: MINOR, key: 'a-Moll', swing: 0.04,
    kick: { f: 55, top: 200, drive: 2.8, decay: 0.2, click: 0.55, tone: 2800 }, rumble: 0.6,
    hats: { c: ['3.3.3.3.3.3.3.35'], o: ['..8...8...8...8.'], r: ['6.3.6.3.6.3.6.3.'] },
    clap: ['....8.......8...', '....8.......8..4'], perc: [['rim', '..5..5....5..5..', 0.4], ['tom', '..........5.4...', -0.3]],
    brk: null,
    bass: { sound: 'sub', oct: 0, rows: ['. . 0 . . . 0 . . . 0 . . . 0 .'] },
    seq: { sound: 'acid', oct: 12, len: 16, rows: [
      '0! 0 12~ 0 . 3 0! 15~ 0 . 10 12~ 0! 0 3 1', '0! 0 12~ 0 . 3 0! 15~ 0 . 10 12~ 24!~ 22 12~ 10',
      '0! . 0 12~ 7 0! . 3~ 0 0 10! 12~ . 0 5 6~', '0! 0 12~ 0 . 3 0! 15~ 0 . 10 12~ 0! 13~ 12 7'] },
    stab: { sound: 'rave', oct: 24, chords: [min(0)], rows: ['................', '..............8.', '................', '......8..8......'] },
    pad: { oct: 24, bars: 4, chords: [min(0), maj(-4), maj(-2), min(0)] }, lead: 'acid',
  },
  {
    name: 'Stahl', hard: true, mood: 'Hart und industriell', color: '#e0523a', bpm: 145, root: 28, scale: PHRYGIAN, key: 'e-Phrygisch', swing: 0,
    kick: { f: 46, top: 260, sweep: 0.04, drive: 7, decay: 0.34, click: 0.8, tone: 4200 }, rumble: 0.9, roll: 2,
    hats: { c: ['4.4.4.4.4.4.4.4.', '4.4.4.4.4.4.4544'], o: ['..9...9...9...9.'], r: ['7...7...7...7...'] },
    clap: ['....9.......9...', '....9..5....9...'], perc: [['clang', '6..6..6...6..6..', -0.5], ['clangLow', '..5.....5..5....', 0.5], ['rim', '.4..4..4.4..4..4', 0.2]],
    brk: null,
    bass: { sound: 'grit', oct: 12, rows: ['. . 0! 0 . . 0! 0 . . 0! 0 . . 1! 0', '. . 0! 0 . . 0! 0 . . 0! 0 . . 3! 1'] },
    seq: { sound: 'hoover', oct: 24, len: 16, rows: ['0! . . 0 . . 1! . . 0 . . 3 . 1 .', '0! . . 0 . . 1! . . 0 . . 8! . 7 .'] },
    stab: { sound: 'rave', oct: 24, chords: [[0, 7, 12, 13]], rows: ['................', '..........9..9..'] },
    pad: { oct: 24, bars: 4, chords: [[0, 7, 12, 13], [1, 8, 13, 17]] }, lead: 'hoover',
  },
  {
    name: 'Strom', mood: 'Rollender Bass', color: '#e89a3c', bpm: 142, root: 36, scale: MINOR, key: 'c-Moll', swing: 0,
    kick: { f: 49, top: 210, drive: 3.4, decay: 0.22, click: 0.6, tone: 3000 }, rumble: 0.35, roll: 1,
    hats: { c: ['3.5.3.5.3.5.3.54'], o: ['..8...8...8...8.'], r: ['7.4.7.4.7.4.7.4.'] },
    clap: ['....7.......7...'], perc: [['tom', '...4..4....4..45', 0.3], ['rim', '.....4.......4..', -0.5]],
    brk: null,
    bass: { sound: 'roll', oct: 0, rows: ['. 0 0! 0 . 0 0! 0 . 0 0! 0 . 0 12! 0', '. 0 0! 0 . 0 0! 0 . 0 3! 0 . 0 10! 0', '. 0 0! 0 . 0 0! 0 . 0 0! 0 . 0 12! 0', '. 0 0! 0 . 3 3! 3 . 5 5! 5 . 3 -2! -2'] },
    seq: { sound: 'organ', oct: 24, len: 16, rows: ['. . 0 . . 0 . . . . 3 . . 0 . .', '. . 0 . . 0 . . . . -2 . . 0 . .'] },
    stab: { sound: 'dub', oct: 24, chords: [min(0), min(0), maj(-4), maj(-2)], rows: ['8...............', '8......5........'] },
    pad: { oct: 12, bars: 4, chords: [min(0), maj(-4)] }, lead: 'organ',
  },
  {
    name: 'Bruch', hard: true, mood: 'Verzerrter Breakbeat', color: '#b58be0', bpm: 140, root: 31, scale: MINOR, key: 'g-Moll', swing: 0.1,
    kick: { f: 49, top: 220, drive: 4, decay: 0.2, click: 0.7, tone: 3400 }, rumble: 0.3, roll: 2, brokenGroove: '9.........97....',
    hats: { c: ['5.4.5.4.5.4.5.4.'], o: ['......6.......6.'], r: ['6...6...6...6...'] },
    clap: ['....8.......8...'], perc: [['clangLow', '.......4......4.', 0.5]],
    brk: ['K.h.S.hsh.K.S.hs', 'K.h.S.hsh.KhS.hs', 'K.h.S.hsh.K.S.hs', 'KhKhS.hs.KhSSshS'],
    bass: { sound: 'grit', oct: 12, rows: ['0! . . 0 . . 3! . 0 . . 0 -2! . 0 .', '0! . . 0 . . 3! . 5! . 3 . -2! . -5 .'] },
    seq: { sound: 'acid', oct: 24, len: 16, rows: ['. . . . 0! . 0 . . . . . 12~ . 10 .', '. . . . 0! . 0 . . 3 . 0 . 15~ 12 .'] },
    stab: { sound: 'rave', oct: 24, chords: [min(0), min(0), maj(3), maj(-2)], rows: ['8..8..8.........', '8..8..8...7..7..'] },
    pad: { oct: 24, bars: 2, chords: [min(0), maj(-4)] }, lead: 'hoover',
  },
  {
    name: 'Hymne', mood: 'Große Trance-Akkorde', color: '#5a8cf0', bpm: 142, root: 38, scale: MINOR, key: 'd-Moll', swing: 0,
    kick: { f: 55, top: 210, drive: 3, decay: 0.2, click: 0.6, tone: 3200 }, rumble: 0.25,
    hats: { c: ['3.4.3.4.3.4.3.44'], o: ['..9...9...9...9.'], r: ['6...6...6...6...'] },
    clap: ['....8.......8...'], perc: [['rim', '...4..4...4..4..', 0.4]],
    brk: null,
    bass: { sound: 'roll', oct: 0, follow: true, rows: ['. 0 0! 0 . 0 0! 0 . 0 0! 0 . 0 0! 12'] },
    seq: { sound: 'arp', oct: 24, len: 16, chordal: true, rows: ['0! 1 2 3 2 1 3 2 0! 1 2 3 5 3 2 1'] },
    stab: { sound: 'saw', oct: 12, bars: 2, chords: [min(0), maj(-4), maj(3), maj(-2)], rows: ['9..8..8.8..8..8.', '9..8..8.8..8..88'] },
    pad: { oct: 12, bars: 2, chords: [min(0), maj(-4), maj(3), maj(-2)] }, lead: 'saw',
  },
  {
    name: 'Zucker', hard: true, mood: 'Schnell, bunt und albern', color: '#f07ab4', bpm: 160, root: 36, scale: MAJOR, key: 'C-Dur', swing: 0,
    kick: { f: 52, top: 260, drive: 5, decay: 0.2, click: 0.7, tone: 4000 }, rumble: 0,
    hats: { c: ['3.3.3.3.3.3.3.3.'], o: ['..9...9...9...9.'], r: ['5...5...5...5...'] },
    clap: ['....8.......8...', '....8.......8.66'], perc: [['rim', '..4..4....4..4..', 0.4]],
    brk: ['K.h.S.h.h.K.S.hs'],
    bass: { sound: 'donk', oct: 12, follow: true, rows: ['. . 0! . . . 0! . . . 0! . . . 0! 0'] },
    seq: { sound: 'candy', oct: 36, len: 64, rows: ['4! . 4 7 . 7 . 9 . 7 . 4 . 2 . 0 2! . 2 7 . 7 . 11 . 7 . 2 . 4 . 2 0! . 0 4 . 4 . 9 . 12 . 9 . 7 . 4 5! . 5 9 . 9 . 12 . 14 . 12 11 . 7 .'] },
    stab: { sound: 'saw', oct: 12, bars: 1, chords: [maj(0), maj(-5), [-3, 4, 9, 12], maj(-7)], rows: ['..8...8...8...8.'] },
    pad: { oct: 24, bars: 1, chords: [maj(0), maj(-5), [-3, 4, 9, 12], maj(-7)] }, lead: 'candy',
  },
  {
    name: 'Neujahr', mood: 'Auld Lang Syne', color: '#f4d35e', bpm: 126, root: 29, scale: MAJOR, key: 'F-Dur', swing: 0,
    kick: { f: 43.65, top: 190, drive: 2.2, decay: 0.22, click: 0.4, tone: 2400 }, rumble: 0.1,
    hats: { c: ['3.4.3.4.3.4.3.44'], o: ['..9...9...9...9.'], r: ['6...6...6...6...'] },
    clap: ['....8.......8...'], perc: [['rim', '...4..4...4..4..', 0.4]],
    brk: null,
    bass: { sound: 'roll', oct: 12, follow: true, rows: ['. 0 0! 0 . 0 0! 0 . 0 0! 0 . 0 0! 0'] },
    // Notes are [semitones above C4, length in beats]; the last beat of the 16 bars is the pickup.
    melody: [
      [5, 1.5], [5, 0.5], [5, 1], [9, 1], [7, 1.5], [5, 0.5], [7, 1], [9, 1], [5, 1.5], [5, 0.5], [9, 1], [12, 1], [14, 3], [14, 1],
      [12, 1.5], [9, 0.5], [9, 1], [5, 1], [7, 1.5], [5, 0.5], [7, 1], [9, 1], [5, 1.5], [2, 0.5], [2, 1], [0, 1], [5, 3], [14, 1],
      [12, 1.5], [9, 0.5], [9, 1], [5, 1], [7, 1.5], [5, 0.5], [7, 1], [14, 1], [12, 1.5], [9, 0.5], [9, 1], [12, 1], [14, 3], [14, 1],
      [12, 1.5], [9, 0.5], [9, 1], [5, 1], [7, 1.5], [5, 0.5], [7, 1], [9, 1], [5, 1.5], [2, 0.5], [2, 1], [0, 1], [5, 3], [0, 1],
    ],
    seq: null,
    stab: { sound: 'saw', oct: 24, bars: 1, chords: [maj(0), maj(-5), maj(0), maj(5), maj(0), maj(-5), min(-3), maj(0)], rows: ['..5..5..5..5..5.'] },
    pad: { oct: 24, bars: 1, chords: [maj(0), maj(-5), maj(0), maj(5), maj(0), maj(-5), min(-3), maj(0)] }, lead: 'saw',
  },
];
export const SECTIONS = {
  intro: { name: 'Intro', bars: 8, layers: ['kick', 'bass', 'hats', 'perc'] },
  groove: { name: 'Groove', bars: 16, layers: ['kick', 'bass', 'hats', 'perc', 'brk', 'seq', 'stab'] },
  break: { name: 'Pause', bars: 8, layers: ['seq', 'stab', 'pad'] },
  build: { name: 'Aufbau', bars: 8, layers: ['seq', 'stab', 'pad'] },
  drop: { name: 'Drop', bars: 32, layers: ['kick', 'bass', 'hats', 'perc', 'brk', 'seq', 'stab', 'pad'] },
  outro: { name: 'Ausklang', bars: 8, layers: ['kick', 'bass', 'hats', 'perc'] },
};

export const JOURNEY = ['intro', 'groove', 'break', 'build', 'drop', 'break', 'build', 'drop', 'outro'];
