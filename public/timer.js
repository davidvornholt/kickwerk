// A worker keeps time even while the window is hidden.
setInterval(() => postMessage(0), 25);
