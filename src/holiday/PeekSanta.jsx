import { useEffect, useRef } from 'react';
import { drawInWorker } from './drawInWorker';

// Size of the canvas, and the spot in it that sits on the top edge of the box.
const VIEW = { width: 360, height: 230, x: 180, y: 180, unit: 82 };
const HEAD = 90; // px from the edge of the box up to his eyes

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Santa standing behind the login box. Place it inside the box.
const PeekSanta = () => {
  const spotRef = useRef(null);

  useEffect(() => {
    const spot = spotRef.current;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cursor = { x: 0, y: 0, moved: false };
    let frame;
    let last = 0;
    let clock = 0;

    const watchCursor = (event) => {
      cursor.x = event.clientX;
      cursor.y = event.clientY;
      cursor.moved = true;
    };

    const tick = (now) => {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      clock += dt;
      frame = requestAnimationFrame(tick);
      const { left, top } = spot.getBoundingClientRect();
      if (top + VIEW.height - VIEW.y < 0) return; // scrolled out of sight

      const field = document.activeElement;
      const typing = field?.tagName === 'INPUT' && spot.parentElement.contains(field);
      const look = { x: 0, y: 0 };
      if (typing) {
        // Follow the text as it gets longer.
        const box = field.getBoundingClientRect();
        const along = box.left + Math.min(20 + field.value.length * 9, box.width - 20);
        look.x = clamp((along - left) / 260, -1, 1);
        look.y = 0.95;
      } else if (cursor.moved) {
        look.x = clamp((cursor.x - left) / 420, -1, 1);
        look.y = clamp((cursor.y - top + HEAD) / 320, -1, 1);
      }
      model.pose({ dt, time: clock, look, typing, secret: typing && field.type === 'password', calm });
    };

    const model = drawInWorker({
      kind: 'peek',
      parent: spot,
      view: VIEW,
      scale: () => 1,
      firstPose: { dt: 0, time: 0, look: { x: 0, y: 0 }, typing: false, secret: false, calm },
      onReady: () => {
        spot.classList.add('is-ready');
        last = performance.now();
        frame = requestAnimationFrame(tick);
      },
      onFail: () => cancelAnimationFrame(frame),
    });
    window.addEventListener('pointermove', watchCursor);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', watchCursor);
      spot.classList.remove('is-ready');
      model?.stop();
    };
  }, []);

  return <div ref={spotRef} className="peek-santa" aria-hidden="true" />;
};

export default PeekSanta;
