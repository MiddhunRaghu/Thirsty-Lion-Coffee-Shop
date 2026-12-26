import { useEffect, useRef } from 'react';
import { drawInWorker } from './drawInWorker';

// Feel of the rope and swing. Distances are in px, times in seconds.
const GRAVITY = 1400;
const STRETCH = 60; // higher = stiffer rope, snaps back harder
const BOUNCE_DAMPING = 10; // higher = settles sooner after a stretch
const AIR_DRAG = 0.5; // higher = stops swinging sooner
const MAX_SPEED = 2200;
const STEP = 1 / 240;
const SEGMENTS = 14; // rope detail
// Size of Santa's canvas, and the spot in it where his fist holds the rope.
const VIEW = { width: 290, height: 320, x: 178, y: 34, unit: 74 };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Where the rope is tied (bottom edge of the nav bar) and how big Santa is.
const measure = () => {
  const nav = document.querySelector('.nav-bar')?.getBoundingClientRect();
  const small = window.innerWidth < 600;
  return {
    x: (nav ? nav.right : window.innerWidth) - (small ? 24 : 80),
    y: nav ? nav.bottom : 0,
    length: small ? 3 : 18,
    scale: small ? 0.38 : 0.8,
  };
};

// Runs the rope and the dragging. Returns a function that stops it all.
// pose() asks for a new drawing of Santa.
const startRope = (layer, santa, pose) => {
  const ropePaths = layer.querySelectorAll('.santa-rope-line');
  const ropeTwist = layer.querySelector('.santa-rope-twist');
  const knot = layer.querySelector('.santa-knot');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let anchor = measure();
  const look = { x: 0, y: 0 };
  const cursor = { x: null, y: 0 };
  // Santa's hand, which is also the end of the rope
  const hand = { x: anchor.x, y: anchor.y + anchor.length, vx: 0, vy: 0 };
  // He drops in from above, then settles.
  if (!calm) hand.y -= 260 * anchor.scale;
  const rope = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
    const y = anchor.y + (anchor.length * i) / SEGMENTS;
    return { x: anchor.x, y, px: anchor.x, py: y };
  });
  let angle = 0;
  let spin = 0;
  let drag = null;
  let clock = 0;
  let spare = 0;
  let last = performance.now();
  let frame;

  const moveHand = () => {
    if (drag) {
      // Follow the cursor closely, remembering the speed for the throw.
      const ease = 1 - Math.exp(-STEP * 45);
      const dx = (drag.x - hand.x) * ease;
      const dy = (drag.y - hand.y) * ease;
      hand.x += dx;
      hand.y += dy;
      hand.vx += (dx / STEP - hand.vx) * 0.08;
      hand.vy += (dy / STEP - hand.vy) * 0.08;
      return;
    }
    let ax = calm ? 0 : Math.sin(clock * 1.1) * 45; // light breeze
    let ay = GRAVITY;
    const dx = hand.x - anchor.x;
    const dy = hand.y - anchor.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > anchor.length) {
      // The rope only pulls, and only once it is stretched.
      const nx = dx / distance;
      const ny = dy / distance;
      const pull =
        STRETCH * (distance - anchor.length) +
        BOUNCE_DAMPING * (hand.vx * nx + hand.vy * ny);
      ax -= Math.max(0, pull) * nx;
      ay -= Math.max(0, pull) * ny;
    }
    const slow = 1 - (calm ? 4 : AIR_DRAG) * STEP;
    hand.vx = (hand.vx + ax * STEP) * slow;
    hand.vy = (hand.vy + ay * STEP) * slow;
    const speed = Math.hypot(hand.vx, hand.vy);
    if (speed > MAX_SPEED) {
      hand.vx *= MAX_SPEED / speed;
      hand.vy *= MAX_SPEED / speed;
    }
    hand.x += hand.vx * STEP;
    hand.y += hand.vy * STEP;
  };

  const moveRope = () => {
    const distance = Math.hypot(hand.x - anchor.x, hand.y - anchor.y);
    const segment = Math.max(anchor.length, distance) / SEGMENTS;
    for (let i = 1; i < SEGMENTS; i++) {
      const p = rope[i];
      const vx = (p.x - p.px) * 0.985;
      const vy = (p.y - p.py) * 0.985;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * STEP * STEP;
    }
    const end = rope[SEGMENTS];
    for (let pass = 0; pass < 12; pass++) {
      rope[0].x = anchor.x;
      rope[0].y = anchor.y;
      end.x = hand.x;
      end.y = hand.y;
      for (let i = 0; i < SEGMENTS; i++) {
        const a = rope[i];
        const b = rope[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 0.001;
        const fix = (gap - segment) / gap / 2;
        a.x += dx * fix;
        a.y += dy * fix;
        b.x -= dx * fix;
        b.y -= dy * fix;
      }
    }
    rope[0].x = anchor.x;
    rope[0].y = anchor.y;
    end.x = hand.x;
    end.y = hand.y;
  };

  const turnSanta = () => {
    const dx = hand.x - anchor.x;
    const dy = hand.y - anchor.y;
    const taut = Math.hypot(dx, dy) > anchor.length * 0.9;
    // Line up with a tight rope, and trail behind quick movements.
    let target = taut && dy > 0 ? (-Math.atan2(dx, dy) * 180) / Math.PI : 0;
    if (drag) target = target * 0.5 + hand.vx * 0.03;
    target = clamp(target, -65, 65);
    spin += ((target - angle) * 90 - spin * 9) * STEP;
    angle += spin * STEP;
  };

  const draw = () => {
    let d = `M${rope[0].x.toFixed(1)} ${rope[0].y.toFixed(1)}`;
    for (let i = 1; i < SEGMENTS; i++) {
      const a = rope[i];
      const b = rope[i + 1];
      d += `Q${a.x.toFixed(1)} ${a.y.toFixed(1)} ${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2).toFixed(1)}`;
    }
    d += `L${hand.x.toFixed(1)} ${hand.y.toFixed(1)}`;
    // A stretched rope gets thinner.
    const distance = Math.hypot(hand.x - anchor.x, hand.y - anchor.y);
    const thin = clamp(Math.sqrt((anchor.length + 30) / Math.max(distance, 1)), 0.5, 1);
    layer.style.setProperty('--rope', (7 * thin * (0.4 + anchor.scale * 0.6)).toFixed(2));
    ropePaths.forEach((path) => path.setAttribute('d', d));
    // The twisted strands: short slanted strokes all the way down.
    const width = 7 * thin * (0.4 + anchor.scale * 0.6);
    const gap = width * 0.75;
    let twist = '';
    let next = gap / 2;
    for (let i = 0; i < SEGMENTS; i++) {
      const a = rope[i];
      const b = rope[i + 1];
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
      const ux = (b.x - a.x) / length;
      const uy = (b.y - a.y) / length;
      for (; next < length; next += gap) {
        const x = a.x + ux * next;
        const y = a.y + uy * next;
        const w = width * 0.4;
        twist += `M${(x - uy * w - ux * w).toFixed(1)} ${(y + ux * w - uy * w).toFixed(1)}L${(x + uy * w + ux * w).toFixed(1)} ${(y - ux * w + uy * w).toFixed(1)}`;
      }
      next -= length;
    }
    ropeTwist.setAttribute('d', twist);
    knot.setAttribute('transform', `translate(${anchor.x} ${anchor.y}) scale(${anchor.scale})`);
    santa.style.transform = `translate(${hand.x.toFixed(2)}px, ${hand.y.toFixed(2)}px) rotate(${angle.toFixed(2)}deg) scale(${anchor.scale})`;
  };

  // When the page scrolls or resizes, carry everything along with the nav
  // bar but leave a little behind, so Santa bobs.
  const followPage = () => {
    const next = measure();
    const dx = next.x - anchor.x;
    const dy = next.y - anchor.y;
    anchor = next;
    if (!dx && !dy) return;
    const carryY = dy - clamp(dy * 0.15, -12, 12);
    rope.forEach((p) => {
      p.x += dx;
      p.px += dx;
      p.y += carryY;
      p.py += carryY;
    });
    if (!drag) {
      hand.x += dx;
      hand.y += carryY;
    }
  };

  const animate = (dt) => {
    // Skip the 3D work while he is scrolled out of sight.
    if (hand.y < -VIEW.height * anchor.scale) return;
    if (cursor.x !== null) {
      look.x = clamp((cursor.x - hand.x + 45 * anchor.scale) / 420, -1, 1);
      look.y = clamp((cursor.y - hand.y - 60 * anchor.scale) / 320, -1, 1);
    }
    pose({ dt, time: clock, vx: hand.vx, vy: hand.vy, dragging: Boolean(drag), look, calm });
  };

  const watchCursor = (event) => {
    cursor.x = event.clientX;
    cursor.y = event.clientY;
  };

  const tick = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05); // the first frame can start "before" last
    spare += dt;
    last = now;
    followPage();
    while (spare >= STEP) {
      spare -= STEP;
      clock += STEP;
      moveHand();
      moveRope();
      turnSanta();
    }
    draw();
    animate(dt);
    frame = requestAnimationFrame(tick);
  };

  const grab = (event) => {
    if (drag || event.button !== 0) return;
    event.preventDefault();
    santa.setPointerCapture(event.pointerId);
    // Keep hold of the spot that was grabbed instead of jumping to the cursor.
    const offsetX = hand.x - event.clientX;
    const offsetY = hand.y - event.clientY;
    drag = { id: event.pointerId, offsetX, offsetY, x: hand.x, y: hand.y };
    layer.classList.add('is-dragging');
  };
  const pull = (event) => {
    if (event.pointerId !== drag?.id) return;
    drag.x = event.clientX + drag.offsetX;
    drag.y = event.clientY + drag.offsetY;
  };
  const release = (event) => {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    layer.classList.remove('is-dragging');
  };

  santa.addEventListener('pointerdown', grab);
  santa.addEventListener('pointermove', pull);
  santa.addEventListener('pointerup', release);
  santa.addEventListener('pointercancel', release);
  santa.addEventListener('lostpointercapture', release);
  window.addEventListener('pointermove', watchCursor);
  frame = requestAnimationFrame(tick);
  layer.classList.add('is-ready');

  return () => {
    cancelAnimationFrame(frame);
    layer.classList.remove('is-ready', 'is-dragging');
    santa.removeEventListener('pointerdown', grab);
    santa.removeEventListener('pointermove', pull);
    santa.removeEventListener('pointerup', release);
    santa.removeEventListener('pointercancel', release);
    santa.removeEventListener('lostpointercapture', release);
    window.removeEventListener('pointermove', watchCursor);
  };
};

const SantaRope = () => {
  const layerRef = useRef(null);
  const santaRef = useRef(null);

  useEffect(() => {
    let stop;
    const model = drawInWorker({
      kind: 'santa',
      parent: santaRef.current,
      view: VIEW,
      scale: () => measure().scale,
      firstPose: { dt: 0, time: 0, vx: 0, vy: 0, dragging: false, look: { x: 0, y: 0 }, calm: false },
      onReady: () => (stop = startRope(layerRef.current, santaRef.current, model.pose)),
      onFail: () => stop?.(),
    });

    return () => {
      stop?.();
      model?.stop();
    };
  }, []);

  return (
    <div ref={layerRef} className="santa-layer" aria-hidden="true">
      <svg className="santa-rope">
        <path className="santa-rope-line santa-rope-edge" />
        <path className="santa-rope-line santa-rope-core" />
        <path className="santa-rope-line santa-rope-light" />
        <path className="santa-rope-twist" />
        <g className="santa-knot">
          <circle r="8" fill="#d9a441" stroke="#8a5f1c" strokeWidth="1.5" />
          <circle cx="-2" cy="-2" r="2.4" fill="#f8dc95" />
        </g>
      </svg>
      {/* This box has no size: it is the point where his fist holds the rope */}
      <div ref={santaRef} className="santa">
        <div className="santa-grab-area" />
      </div>
    </div>
  );
};

export default SantaRope;
