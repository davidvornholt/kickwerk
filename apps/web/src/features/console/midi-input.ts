import { element, put } from './dom';
import { setFader } from './faders';
import { connectOutput } from './midi-output';
import { bendTo, pressKey, releaseAll, releaseKey, setPedal } from './piano';
import { soundNow } from './sound';
import { view } from './state';

const NOTE_OFF = 0x8;
const NOTE_ON = 0x9;
const CONTROLLER = 0xb;
const PITCH_WHEEL = 0xe;

const PEDAL = 64;
// The two live knobs of the Yamaha
const RESONANCE = 71;
const CUTOFF = 74;

const turnController = (id: number, value: number) => {
  if (id === PEDAL) {
    setPedal(value >= 64);
  } else if (soundNow() && id === CUTOFF) {
    setFader('filter', Math.abs(value - 64) < 4 ? 0 : (value - 64) / 63);
  } else if (soundNow() && id === RESONANCE) {
    setFader('space', Math.max(0, (value - 68) / 59));
  }
};

const onMessage = ({ data }: MIDIMessageEvent) => {
  const [status = 0, first = 0, second = 0] = data ?? [];
  const kind = Math.floor(status / 16);
  if (status % 16 !== 0) {
    // Only the main voice counts.
    return;
  }
  if (kind === NOTE_ON && second > 0) {
    pressKey(first, second / 127);
  } else if (kind === NOTE_ON || kind === NOTE_OFF) {
    releaseKey(first);
  } else if (kind === PITCH_WHEEL) {
    bendTo((second * 128 + first - 8192) / 8192);
  } else if (kind === CONTROLLER) {
    turnController(first, second);
  }
};

const LOOPBACK = /through/iu;
const KEYBOARD = /yamaha|digital keyboard|psr/iu;

const pick = <Port extends MIDIPort>(
  ports: ReadonlyMap<string, Port>,
): Port | null => {
  const live = [...ports.values()].filter(
    ({ name, state }) => state === 'connected' && !LOOPBACK.test(name ?? ''),
  );
  const yamaha = live.find(({ name, manufacturer }) =>
    KEYBOARD.test(`${name} ${manufacturer}`),
  );
  return yamaha ?? live.at(0) ?? null;
};

let connected: MIDIInput | null = null;

const connect = ({ inputs, outputs }: MIDIAccess) => {
  const input = pick(inputs);
  if (connected && connected !== input) {
    connected.onmidimessage = null;
    releaseAll();
  }
  connected = input;
  if (input) {
    input.onmidimessage = onMessage;
  }
  connectOutput(pick(outputs), view.playing);
  put(
    'midi',
    input ? `${input.name} verbunden` : 'Kein Yamaha per USB gefunden',
  );
  element('midi').className = input ? 'ok' : '';
};

export const connectMidi = async () => {
  if (!('requestMIDIAccess' in navigator)) {
    put('midi', 'Dieser Browser kann kein MIDI');
    return;
  }
  try {
    const access = await navigator.requestMIDIAccess();
    access.onstatechange = () => connect(access);
    connect(access);
  } catch {
    put('midi', 'MIDI ist im Browser nicht erlaubt');
  }
};
