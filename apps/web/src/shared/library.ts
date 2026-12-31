// What the server has besides the app: the recordings, which are private, and
// the waveforms. Both are missing from a fresh checkout.
import { isRecording, type Playable, waveFile } from './music/journey';
import type { Recording } from './music/types';

const fetchIfThere = async (path: string) => {
  try {
    const response = await fetch(path);
    return response.ok ? response : null;
  } catch {
    return null;
  }
};

export const fetchRecordings = async (): Promise<ReadonlyArray<Recording>> => {
  const response = await fetchIfThere('/set/index.json');
  if (!response) {
    return [];
  }
  const { tracks }: { readonly tracks: ReadonlyArray<Recording> } =
    await response.json();
  return tracks;
};

export const fetchPeaks = async (track: Playable) => {
  const response = await fetchIfThere(
    isRecording(track)
      ? `/set/${track.file}.peaks`
      : `/waves/${waveFile(track)}`,
  );
  return response && new Uint8Array(await response.arrayBuffer());
};

// Hands a result to the server, which stores it when RENDER_DIR is set.
export const postResult = async (name: string, body: BodyInit) => {
  const response = await fetch(`/results/${name}`, { method: 'POST', body });
  if (!response.ok) {
    throw new Error(`${name} was not stored: ${response.status}`);
  }
};
