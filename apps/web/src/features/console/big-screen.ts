// Shows the picture for the guests on the whole screen.
import { canvasOf, element } from './dom';

export const isBigScreen = () => document.body.classList.contains('show');

const setShown = (isOn: boolean) => {
  document.body.classList.toggle('show', isOn);
  canvasOf('stage').hidden = !isOn;
};

export const toggleBigScreen = () => {
  const isOn = !isBigScreen();
  setShown(isOn);
  if (isOn) {
    // The picture fills the window when the browser refuses the full screen.
    document.documentElement.requestFullscreen().catch(() => undefined);
  } else if (document.fullscreenElement) {
    document.exitFullscreen().catch(reportError);
  }
};

export const wireBigScreen = () => {
  element('full').addEventListener('click', toggleBigScreen);
  element('stage').addEventListener('click', toggleBigScreen);
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) {
      setShown(false);
    }
  });
};
