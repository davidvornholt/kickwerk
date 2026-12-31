import { LEADS } from '../../shared/engine/synths';
import { dialogOf, element, inputOf, make, put, selectOf } from './dom';
import { labelKeys } from './key-strip';
import { askClockStart, setLocalSound, stopClock } from './midi-output';
import { armAsChosen, rehearse } from './midnight';
import { withSound } from './sound';

export const wireSettings = () => {
  const dialog = dialogOf('settings');
  element('open').addEventListener('click', () => dialog.showModal());
  element('close').addEventListener('click', () => dialog.close());

  for (const [id, name] of Object.entries(LEADS)) {
    const option = make('option', name);
    option.value = id;
    selectOf('lead').append(option);
  }

  const local = inputOf('local');
  local.addEventListener('change', () => setLocalSound(!local.checked));
  inputOf('control').addEventListener('change', labelKeys);

  const clock = inputOf('clockout');
  clock.addEventListener('change', () => {
    element('ahead').hidden = !clock.checked;
    if (clock.checked) {
      askClockStart();
    } else {
      stopClock();
    }
  });
  const offset = inputOf('offset');
  offset.addEventListener('input', () =>
    put('offset-out', `${offset.value} ms`),
  );

  inputOf('arm').addEventListener('change', () => withSound(armAsChosen));
  element('rehearse').addEventListener('click', () => {
    dialog.close();
    withSound(rehearse);
  });

  // The Yamaha keeps its own sound once the app is gone.
  addEventListener('pagehide', () => {
    if (local.checked) {
      setLocalSound(true);
    }
    stopClock();
  });
};
