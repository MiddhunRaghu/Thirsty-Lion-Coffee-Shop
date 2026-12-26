// Puts a canvas inside `parent` and lets santaWorker.js draw a 3D model in it.
// onReady runs once, after the first drawing. Returns null in very old browsers.
export const drawInWorker = ({ kind, parent, view, scale, firstPose, onReady, onFail }) => {
  const canvas = document.createElement('canvas');
  if (!canvas.transferControlToOffscreen) return null;
  Object.assign(canvas.style, {
    width: `${view.width}px`,
    height: `${view.height}px`,
    left: `${-view.x}px`,
    top: `${-view.y}px`,
  });
  parent.prepend(canvas);
  const worker = new Worker(new URL('./santaWorker.js', import.meta.url), { type: 'module' });

  let ready = false;
  let busy = true;
  let skipped = 0;
  const size = () => ({ scale: scale(), pixelRatio: window.devicePixelRatio || 1 });
  const resize = () => worker.postMessage({ size: size() });
  const stop = () => {
    window.removeEventListener('resize', resize);
    worker.terminate();
    canvas.remove();
  };

  worker.onmessage = () => {
    busy = false;
    if (!ready) onReady();
    ready = true;
  };
  worker.onerror = () => {
    stop();
    onFail();
  };
  const offscreen = canvas.transferControlToOffscreen();
  // The first drawing includes all the slow setup.
  worker.postMessage({ kind, canvas: offscreen, view, size: size(), pose: firstPose }, [offscreen]);
  window.addEventListener('resize', resize);

  return {
    stop,
    pose(next) {
      // Never queue up drawings on a slow device; catch up with the next one.
      const dt = next.dt + skipped;
      skipped = busy ? dt : 0;
      if (busy) return;
      busy = true;
      worker.postMessage({ pose: { ...next, dt } });
    },
  };
};
