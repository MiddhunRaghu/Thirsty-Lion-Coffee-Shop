import { useEffect, useRef } from 'react';
import { drawInWorker } from './drawInWorker';
import { createSnowbank } from './snowbank';

// Size of the sleigh's canvas, and the spot in it where it touches the ground.
const VIEW = { width: 560, height: 262, x: 280, y: 236, unit: 74 };
const TROT = 150; // sleigh speed in px per second
const REST = 9; // seconds it stands still before driving on

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isSmall = () => window.innerWidth < 600;
const sleighScale = () => (isSmall() ? 0.62 : 1);

// Santa's sleigh driving through the snow that piles up below the footer.
const FooterScene = () => {
  const sceneRef = useRef(null);
  const sleighRef = useRef(null);
  const backRef = useRef(null);
  const frontRef = useRef(null);

  useEffect(() => {
    const scene = sceneRef.current;
    const sleigh = sleighRef.current;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bank = createSnowbank(backRef.current, frontRef.current);
    const fit = () => bank.resize(scene.clientWidth, scene.clientHeight, isSmall() ? 44 : 64);
    fit();
    const sizeWatcher = new ResizeObserver(fit);
    sizeWatcher.observe(scene);

    let model;
    let failed = false;
    let hasSleigh = false;
    let visible = false;
    let frame;
    let last = 0;
    let clock = 0;
    let nextLanding = 0;
    let swipe = null;
    // The sleigh drives in, rests in the middle, drives out and comes back.
    let x = -VIEW.width / 2;
    let rest = 0;
    let rested = false;
    let speed = 0;
    let ground = null;
    let tilt = 0;
    const look = { x: 0, y: 0 };
    const flakeHeights = new WeakMap();

    // Real flakes from HolidayDecor.jsx that reach the surface pile up there.
    const landFlakes = (box) => {
      document.querySelectorAll('.snowfall .flake-shape').forEach((flake) => {
        const r = flake.getBoundingClientRect();
        const fx = r.left + r.width / 2 - box.left;
        const fy = r.top + r.height / 2;
        const surface = box.bottom - bank.depthAt(fx);
        const before = flakeHeights.get(flake);
        if (before < surface && fy >= surface) bank.land(fx, r.width);
        flakeHeights.set(flake, fy);
      });
    };

    const drive = (dt, box) => {
      const scale = sleighScale();
      const half = (VIEW.width / 2) * scale;
      const stop = box.width / 2;
      if (calm) {
        x = stop;
      } else {
        const toStop = stop - x;
        let goal = TROT * scale;
        if (!rested) {
          if (toStop < 110) goal *= clamp(toStop / 110, 0.07, 1); // slow down
          if (toStop <= 1) {
            goal = 0;
            rest += dt;
            if (rest > REST) rested = true;
          }
        }
        speed += (goal - speed) * (1 - Math.exp(-dt * (goal ? 2.6 : 12)));
        if (goal || speed > 1) x += speed * dt;
        if (x > box.width + half + 30) {
          x = -half - 30;
          rest = 0;
          rested = false;
        }
      }
      // Ride on the snow, a little sunk into it.
      const rear = bank.depthAt(x - half * 0.5);
      const nose = bank.depthAt(x + half * 0.5);
      const middle = Math.max((rear + nose) / 2, bank.depthAt(x)) - 7 * scale;
      const ease = 1 - Math.exp(-dt * 5);
      ground = ground === null ? middle : ground + (Math.max(middle, 0) - ground) * ease;
      tilt += (clamp(Math.atan2(rear - nose, half), -0.09, 0.09) - tilt) * ease;
      sleigh.style.transform = `translate(${x.toFixed(2)}px, ${(box.height - ground).toFixed(2)}px) rotate(${tilt.toFixed(4)}rad) scale(${scale})`;
      const pace = clamp(speed / (TROT * scale), 0, 1);
      if (pace > 0.3) {
        bank.dust(x - half * 0.75, pace * 0.5);
        bank.dust(x + half * 0.55, pace * 0.35);
      }
      model.pose({ dt, time: clock, pace, look, calm });
    };

    const tick = (now) => {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      clock += dt;
      const box = scene.getBoundingClientRect();
      if (now > nextLanding) {
        nextLanding = now + 120;
        landFlakes(box);
      }
      if (hasSleigh) drive(dt, box);
      bank.step(dt);
      bank.draw();
      frame = requestAnimationFrame(tick);
    };

    // Only work while this part of the page is on screen. The 3D sleigh loads
    // after a few seconds, or sooner if the visitor gets close to it.
    const onScreen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === visible) return;
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      last = performance.now();
      if (visible) frame = requestAnimationFrame(tick);
    });
    onScreen.observe(scene);
    const loadSleigh = () => {
      if (model || failed) return;
      model = drawInWorker({
        kind: 'sleigh',
        parent: sleigh,
        view: VIEW,
        scale: sleighScale,
        firstPose: { dt: 0, time: 0, pace: 0, look: { x: 0, y: 0 }, calm },
        onReady: () => (hasSleigh = true),
        onFail: () => {
          hasSleigh = false;
          failed = true;
        },
      });
      failed = !model;
    };
    const nearby = new IntersectionObserver(([entry]) => entry.isIntersecting && loadSleigh(), { rootMargin: '900px' });
    nearby.observe(scene);
    const early = setTimeout(loadSleigh, 5000);

    /* sweeping the snow */
    const grab = (event) => {
      if (swipe || event.button !== 0) return;
      event.preventDefault();
      scene.setPointerCapture(event.pointerId);
      swipe = { id: event.pointerId, x: event.clientX, time: event.timeStamp };
      scene.classList.add('is-sweeping', 'was-swept');
    };
    const move = (event) => {
      const box = scene.getBoundingClientRect();
      look.x = clamp((event.clientX - box.left - x) / 420, -1, 1);
      look.y = clamp((event.clientY - box.top - box.height * 0.4) / 300, -1, 1);
      if (event.pointerId !== swipe?.id) return;
      const seconds = Math.max((event.timeStamp - swipe.time) / 1000, 0.004);
      const speedNow = Math.min(Math.abs(event.clientX - swipe.x) / seconds, 1600);
      bank.sweep(swipe.x - box.left, event.clientX - box.left, event.clientY - box.top, speedNow);
      swipe.x = event.clientX;
      swipe.time = event.timeStamp;
    };
    const release = (event) => {
      if (event.pointerId !== swipe?.id) return;
      swipe = null;
      scene.classList.remove('is-sweeping');
    };
    scene.addEventListener('pointerdown', grab);
    window.addEventListener('pointermove', move);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => scene.addEventListener(name, release));

    return () => {
      cancelAnimationFrame(frame);
      sizeWatcher.disconnect();
      onScreen.disconnect();
      nearby.disconnect();
      clearTimeout(early);
      model?.stop();
      scene.removeEventListener('pointerdown', grab);
      window.removeEventListener('pointermove', move);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => scene.removeEventListener(name, release));
    };
  }, []);

  return (
    <div ref={sceneRef} className="footer-scene" aria-hidden="true">
      <p className="footer-scene-hint">Click and swipe to sweep the snow</p>
      <canvas ref={backRef} className="snowbank-back" />
      <div ref={sleighRef} className="sleigh" />
      <canvas ref={frontRef} className="snowbank-front" />
    </div>
  );
};

export default FooterScene;
