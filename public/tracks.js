// Patterns: 16 steps per bar, digits are loudness (1–9), dots are rests.
// The autopilot skips tracks marked `hard`.
// "roll" counts bars without a kick at the end of the build. A bridge replaces the snare roll.
// Note rows: semitones above the root, "!" accents a note, "~" slides into it.
// ":3" holds a note for three steps. Each digit in order selects a row for one bar, "." rests.
// The second drop uses reprise where given. A pad drop mask counts chord changes.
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
    name: 'Säure', mood: 'Gedämpfte Acid-Linie', color: '#d6e04a', bpm: 140, root: 33, scale: MINOR, key: 'a-Moll', swing: 0.04,
    level: { groove: 0.73, build: 0.71, drop: 0.71 }, roll: 3,
    bridge: { sound: 'tom', rows: ['......4.......4.', '4..4..5...4..5..', '5..5..5.5.5.5.5.', '656.656.6.......'], order: { intro: '..00....', break: '.....0.0', build: '..001123' } },
    fills: [['tom', '.........4..6.5.'], ['rim', '...........5..63'], ['shaker', '........654.756.']],
    kick: { f: 55, top: 200, drive: 2.8, decay: 0.2, click: 0.55, tone: 2800 }, rumble: 0.6,
    hats: { c: ['3.3.3.3.3.3.3.35'], o: ['..8...8...8...8.'], r: ['6.3.6.3.6.3.6.3.'] },
    clap: ['....7.......7...', '....7.......7..3'],
    perc: [['rim', ['..5..5....5..5..', '..5..5....5....4'], 0.4], ['tom', '..........5.4...', -0.3], ['ghost', ['.......3........', '.......3......4.'], -0.24]],
    brk: null,
    bass: { sound: 'sub', oct: 0, rows: ['. . 0 . . . 0 . . . 0 . . . 0 .'] },
    seq: { sound: 'acid', oct: 12, len: 16, vel: 0.66, rows: [
      '0! 0 3~ 0 . 3 0! -2~ 0 . 3 5~ 0! 0 . -2', '0! 0 3~ 0 . 3 0! -2~ 0 . 3 5~ 3!:2 . 0 .',
      '0! . 0 3~ 5 0! . 3 0 0 -2! 0~ . 0 3 5~', '0! 0 3~ 0 . 3 0! -2~ 0 . 3 5~ 3! 0~ -2 .'] },
    stab: { sound: 'dub', oct: 12, chords: [min(0)], rows: ['................', '..............7.', '................', '......7..6......'] },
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
    name: 'Schacht', mood: 'Metallklang und tiefer Bass', color: '#62d1b3', bpm: 139, root: 30, scale: PHRYGIAN, key: 'fis-Phrygisch', swing: 0.045,
    level: { groove: 0.77, build: 0.74, drop: 0.78 },
    bridge: { sound: 'clangLow', rows: ['...5.........3..', '...6..4......5..', '6..5..6..5..6.5.', '7.4.7.5.8.......'], order: { intro: '00.1....', break: '....0.01', build: '00111223' } },
    kick: { f: 46.25, top: 210, drive: 3.8, decay: 0.21, click: 0.49, tone: 2400 }, rumble: 0.65, roll: 2,
    hats: { c: ['3..52..4..3..5.2', '3..42..4..3.3.45'], o: ['..6...5...6...6.', '..6...5...7.....'], r: ['4..3..4...4..3..'] },
    clap: ['............4...', '....4.......5...'],
    perc: [['clangLow', ['...6........5...', '...6.....4.....5'], -0.5], ['tom', '......5.......4.', 0.3], ['shaker', '.3...4.2.3...5..', 0.45]],
    fills: [['clangLow', '........6..45..6'], ['tom', '..........6.4.7.'], ['rim', '.........4..6...']],
    brk: null,
    bass: { sound: 'pulse', swing: true, oct: 0, rows: [
      '. . 0!:2 . . . 0 . . 0 0!:2 . . . 0 .', '. . 0!:2 . . . 0 . . . 0! . . 1:2 . 0',
      '. . 0! . . 0 0 . . . 0!:2 . . . 7 .', '. . 0!:2 . . . 0 . . 0 1!:2 . . . . .',
    ] },
    seq: { sound: 'tube', oct: 24, len: 16, pan: 0.32, rows: [
      '. . . 0! . . 1 . . . . . . 0 . .', '. . . 0! . . 1 . . . -5!:2 . . . . .',
      '. . . 12! . . 1 . . 0 . . . -5 . .', '. . . . . . 1:3 . . . . . . . . .',
      '. . . 0! . . 1 . . 0 . . 1 . 0 .',
    ], order: { groove: '..03.00100010024', break: '3..3..01', build: '3301004.', drop: '00010024..03000122.100240001003.', reprise: '22010024.3010004....003100012224' } },
    stab: { sound: 'dub', oct: 12, steps: 2, bars: 2, chords: [[0, 7, 10, 15], [0, 7, 12, 15], [1, 8, 12, 17], [0, 7, 10, 15]], rows: ['......7..4......', '8...............', '..........7..5..'],
      order: { groove: '....1..2.0.21..2', break: '1..21.0.', build: '1..2012.', drop: '1..2.0.210021..2.0.21..210020.2.' } },
    pad: { oct: 12, bars: 4, vol: 0.05, chords: [[0, 7, 15, 22], [1, 8, 12, 19]], drop: '..xx..x.' }, lead: 'glass',
  },
  {
    name: 'Glut', mood: 'Handtrommeln im Wechsel', color: '#ff8669', bpm: 144, root: 38, scale: [0, 1, 4, 5, 7, 8, 10], key: 'D-Hijaz', swing: 0.095,
    level: { groove: 0.81, build: 0.74, drop: 0.79 },
    bridge: { sound: 'tek', rows: ['..5...4.....6...', '..7..36..34.6..4', '6.437.546.537654', '8..78.658.......'], order: { intro: '0101....', break: '..01.101', build: '01011123' } },
    kick: { f: 49, top: 177, drive: 2.6, decay: 0.15, click: 0.52, tone: 2700 }, rumble: 0.18, roll: 3,
    kicks: { rows: ['9.......9..6....', '9.....7.9.....7.', '9...8...9...8...', '9..6....9.......'],
      order: { intro: '00030101', groove: '0103011322222223', drop: '22222223010101132222212301012223', reprise: '01010113222222230103011322222223' } },
    hats: { c: ['..3..2.4..3..2.4', '..3..2.4..3..234'], o: ['......6.......6.', '..4.......6.....'], r: ['5.....4.5.....4.'] },
    clap: ['....3.......4...', '....3.......4.2.'],
    perc: [
      ['doum', ['8.......7..4....', '8....4..7.......', '8......37..4....', '8.......7.....5.'], -0.12],
      ['tek', ['..7..37.....8..3', '..7...8..33.7.4.', '..7..47.....7..4', '..7...8..45.7465'], 0.32],
      ['shaker', '.45..4.5.45..4.5', -0.48], ['rim', ['.............3..', '...4......5.....'], 0.52],
    ],
    fills: [['tek', '.........365..76'], ['doum', '..........5..7..'], ['tek', '........4.5.468.']],
    brk: null,
    bass: { sound: 'pulse', swing: true, oct: -12, rows: [
      '. . 0!:3 . . . 0 . . . 0!:2 . . 7:2 . .', '. . 0!:2 . . 1! . . . . 0!:3 . . . 7 .',
      '. . 0!:3 . . . 0 . . . 0!:2 . . 7:2 . .', '. . 0!:2 . . . 1 . . 0 0!:2 . . 5 4 1',
    ] },
    seq: { sound: 'reed', oct: 24, len: 16, vel: 0.78, rows: [
      '. . . 0!:2 . . 1 4~:2 . . 1! 0~:2 . . . .', '. . . -5!:3 . . . . . . . . . . . .',
      '. . . 0!:2 . . 1 4~ . 5!:2 . 4 1~:2 . . .', '. 1 0~:3 . . . . . . . -5 . . . . .',
      '. . . . . . . . . . 1! 0~:2 . . . .',
    ], order: { groove: '....014...430123', break: '1.430.4.', build: '0103024.', drop: '01030243....014.01230143..44012.', reprise: '014.0123..4301234.4.01030123014.' } },
    stab: { sound: 'dub', oct: 12, bars: 2, chords: [[0, 7, 12, 17], [-5, 1, 5, 12], [0, 7, 12, 16], [1, 8, 12, 17]], rows: ['7...............', '......6......5..'],
      order: { groove: '..0...010..1..0.', break: '0.010.01', build: '0.010.1.', drop: '0...0..101010..10..10..10101..0.' } },
    pad: { oct: 12, bars: 4, vol: 0.045, chords: [[0, 7, 12, 17], [0, 8, 13, 17]], drop: '.x...x..' }, lead: 'soft',
  },
  {
    name: 'Sog', mood: 'Versetzte Akzente', color: '#99c4ff', bpm: 147, root: 33, scale: MINOR, key: 'a-Moll', swing: 0.02,
    level: { groove: 0.71, build: 0.75, drop: 0.71 },
    bridge: { sound: 'shaker', rows: ['.3.5.3.5.3.5.3.5', '..6..5..6..5..6.', '6756875667568756', '87568756875.....'], order: { intro: '..01....', break: '.....101', build: '01010123' } },
    kick: { f: 55, top: 204, drive: 3.1, decay: 0.19, click: 0.55, tone: 2800 }, rumble: 0.32, roll: 1,
    hats: { c: ['2.4.2.4.2.4.2.54', '2.43..5.2.43..52'], o: ['..7...7...7...7.'], r: ['5.2.5...5.2.5...'] },
    clap: ['....5.......6...', '....5.......6..3'],
    perc: [['shaker', '.4.7.4.7.4.7.4.7', -0.4], ['rim', ['...6.....5.....4', '...6.....5...4..'], 0.4], ['doum', ['......5.......4.', '......5....4..4.'], -0.2]],
    fills: [['snare', '..........4.456.'], ['rim', '........5..5..5.'], ['tom', '.........5..6...']],
    brk: null,
    bass: { sound: 'pulse', swing: true, oct: 0, rows: [
      '. 0 0!:2 . . 0 0! 0 . . 0!:2 . . 0 0! .', '. 0 0!:2 . . 0 0! . . 0 0!:2 . . . -2! 0',
      '. 0 0!:2 . . 0 0! 0 . . 0!:2 . . 0 0! .', '. 0 0!:2 . . 0 0! . . 3 3! . . . -2! .',
    ] },
    seq: { sound: 'drift', oct: 24, len: 16, vel: 0.79, sweep: 0.2, rows: [
      '0! . 0 3 . 0 7! . 0 3 . 0 0! . . -2', '0! . 0 3 . 0 7! . . 3 0~ . . 5! 3 .',
      '0! 0 . 3! 5 . 7! . 0 3 . 0 0! . -2 0', '0! . 0 3 . 0 7! . 0 3 . 0 5! 3 0 .',
      '0! . . 3 . . 7! . . 3 . . 0! . . .', '. . 0 3 . 0 . . 0 3 . 0 . . 0 -2',
    ], order: { groove: '..44000105010023', break: '4.4.55.1', build: '45450023', drop: '00010023050102234455000102030223', reprise: '0203022305010001..44000322230223' } },
    stab: { sound: 'haze', oct: 12, steps: 4, bars: 2, chords: [[0, 7, 15, 22], [0, 7, 14, 22], [-4, 3, 10, 19], [-2, 5, 12, 19]], rows: ['......7.........', '7.........5.....', '...6.....6...5..'],
      order: { groove: '....1.0.1.0.1.02', break: '101.1010', build: '1010102.', drop: '1...1.0.1.0.102010101.021.021.2.' } },
    pad: { oct: 12, bars: 2, chords: [[0, 7, 15, 22], [0, 7, 14, 22], [-4, 3, 10, 19], [-2, 5, 12, 19]], drop: '...x..xx.xx...xx' }, lead: 'organ',
  },
  {
    name: 'Versatz', mood: 'Gebrochener Beat und langer Bass', color: '#ee90c4', bpm: 151, root: 31, scale: MINOR, key: 'g-Moll', swing: 0.14,
    level: { groove: 0.79, build: 0.72, drop: 0.78 },
    bridge: { sound: 'ghost', rows: ['....5.......6...', '....7..4.3..7..4', '..4.8..6..678.45', '7..48..58.67....'], order: { intro: '0112....', break: '...0.101', build: '01011223' } },
    kick: { f: 49, top: 190, drive: 2.8, decay: 0.14, click: 0.58, tone: 2800 }, rumble: 0.12, roll: 4,
    kicks: { rows: ['9.....7...9.....', '9..6.....8....6.', '9......8..9.....', '9.....7..8......', '9...8...9...8...'],
      order: { intro: '00030123', groove: '0102010301020323', drop: '01020103010203234444444301020123', reprise: '44444443010201030203032301020123' } },
    hats: { c: ['3.43..5.3..4..5.', '3..4..5.3.4...54'], o: ['......6.......6.', '..5.......5...6.'], r: ['4...3.4...4.3...'] },
    clap: ['............4...', '....4.......4...'],
    perc: [['shaker', '..3..4.3..3..4.3', -0.5], ['rim', ['...3.......4....', '.....3.........4'], 0.45]],
    fills: [['ghost', '.........4..6.45'], ['snare', '..........6..5..'], ['ghost', '........3.4..456']],
    brk: ['..h.S.hsh..hS.hs', 'h..hS..s..h.S..h', '..h.S.h..sh.S.hs', 'h..sS.hsh..hS.ss'],
    bass: { sound: 'reese', swing: true, oct: 0, rows: [
      '0!:5 . . . . . . 0:3 . . . 3!:3 . . . .', '. 0!:5 . . . . . . . . -2:3 . . . -5:2 .',
      '0!:5 . . . . . . 0:3 . . . 3!:3 . . . .', '. 5~!:4 . . . . . 3:2 . . -2!:3 . . . . .',
    ] },
    seq: { sound: 'tine', oct: 24, len: 16, vel: 0.76, pan: 0.46, rows: [
      '. . . 7!:2 . . . . . . 14 15~:2 . . . .', '. . 10!:3 . . . . 7:2 . . . . . . . .',
      '. . . 7!:2 . . 19 . . . 14 15~:2 . . 14 .', '. . 10!:2 . . . . . . 5:2 . . . . . .',
      '. . . . . . . . . . 14 15~:2 . . . .',
    ], order: { groove: '..4.0103..430123', break: '01.3.4.3', build: '0103244.', drop: '010301234.430103.4.301232123014.', reprise: '21230123.4.301030103.4.32123012.' } },
    stab: { sound: 'haze', oct: 12, steps: 5, bars: 2, chords: [[0, 7, 10, 14], [-2, 5, 10, 15], [-4, 3, 7, 14], [-5, 2, 10, 17]], rows: ['7...............', '......7.......4.', '.........6......'],
      order: { groove: '0.2...1.0.2.0102', break: '01020102', build: '0.02012.', drop: '0...0.2.010201020.2.0.1.0102012.' } },
    pad: { oct: 12, bars: 2, vol: 0.052, chords: [[0, 7, 10, 14], [-2, 5, 10, 15], [-4, 3, 7, 14], [-5, 2, 10, 17]], drop: '..xx..xx..xx..xx' }, lead: 'glass',
  },
  {
    name: 'Weite', mood: 'Offene Akkorde über einem Puls', color: '#ffd57b', bpm: 136, root: 29, scale: MINOR, key: 'f-Moll', swing: 0.025,
    level: { groove: 0.80, build: 0.74, drop: 0.74 },
    bridge: { sound: 'snare', rows: ['....3.......4...', '4...4...4...5.3.', '5.3.5.3.5.4.5.4.', '635463546.......'], order: { intro: '..00....', break: '......0.', build: '..001223' } },
    kick: { f: 43.65, top: 188, drive: 2.8, decay: 0.2, click: 0.47, tone: 2500 }, rumble: 0.22, roll: 3,
    hats: { c: ['2.4.3.4.2.4.3.42', '2.43..4.2.4.3.45'], o: ['..7...7...7...7.'], r: ['5..3..5.5..3..5.'] },
    clap: ['....6.......7...', '....6.......7..3'],
    perc: [['shaker', ['.3.4.3.5.3.4.3.5', '.3.4.3.5.3.4.567'], -0.45], ['tom', ['.......5......4.', '...4.......5....'], 0.3], ['tek', ['.....4.......4..', '.....4........53'], 0.5]],
    fills: [['tom', '.........5..6...'], ['snare', '..........4.456.'], ['shaker', '........5.456.7.']],
    brk: null,
    bass: { sound: 'pulse', swing: true, oct: 0, follow: true, rows: [
      '. . 0!:2 . . 0 0! . . 0 0!:2 . . . 0! 7', '. . 0!:2 . . 0 0! . . . 0! 0 . 7 0!:2 .',
      '. 0 0! 0 . . 0!:2 . . 0 0! 0 . . 0!:2 .', '. . 0!:2 . . . 0!:2 . . 0 0! 7 . . 0 .',
    ] },
    seq: { sound: 'haze', oct: 36, len: 16, vel: 0.85, pan: 0.36, rows: [
      '. . . 7!:3 . . . . . . 3:2 . . 2:2 . .', '. . 0!:4 . . . . . . . . . . . . .',
      '. . . 7!:3 . . . . . . 10:2 . . 7:2 . .', '. . 5!:4 . . . . . . . . . . 3 2 .',
      '. . . . . . . . . . 3:2 . . 2:2 . .', '. . 0!:3 . . . . 7 . . 12!:3 . . . . .',
    ], order: { groove: '....414.0103..41', break: '414.010.', build: '41.4014.', drop: '010302414.030325010302450503024.', reprise: '0103024501030325..43024105030325' } },
    countdown: { oct: 12, bars: 2, vol: 0.059, chords: [
      [0, 7, 12, 15], [0, 7, 10, 17], [0, 8, 12, 19], [0, 7, 15, 22],
      [-5, 2, 10, 15], [-5, 3, 10, 19], [-5, 2, 10, 20], [-5, 2, 8, 17, 22],
    ] },
    // A held C ties the changing chords together.
    stab: { sound: 'swell', oct: 12, steps: 4.2, bars: 2, chords: [[0, 7, 15, 19, 22], [0, 10, 17, 19, 26], [-4, 8, 15, 19, 24], [-2, 10, 17, 19, 26]],
      rows: ['8.....6...6.....', '...6..6......6..', '7.........5.....', '8.....6..5...6..', '7...............'],
      order: { groove: '..4.4.2.21202101', break: '4.4.422.', build: '4242013.', drop: '01012103010131034.21210301313103', reprise: '01012103013131034.01010301313103' } },
    pad: { oct: 12, bars: 2, chords: [[0, 7, 15, 22], [0, 10, 17, 26], [-4, 8, 15, 24], [-2, 10, 17, 26]], drop: 'xx..xxxx..xxxxxx' }, lead: 'air',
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
