import { useLocation } from 'react-router-dom';
import SantaRope from './SantaRope';

const CRYSTALS = 20; // detailed snowflakes, close to the viewer
const POWDER = 60; // small soft flakes, further away

// Repeatable "random" number from 0 to 1, so flakes don't jump on re-render.
const rand = (seed) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const between = (seed, min, max) => min + rand(seed) * (max - min);

const makeFlake = (i, isCrystal) => {
  const seed = i * 7 + (isCrystal ? 1000 : 0);
  const depth = rand(seed); // 0 = far away, 1 = close
  const count = isCrystal ? CRYSTALS : POWDER;
  const size = isCrystal ? 13 + depth * 15 : 3 + depth * 6;
  // Closer flakes fall a little faster, which gives the snow depth.
  const fall = isCrystal ? 30 - depth * 9 : 40 - depth * 12;
  return {
    className: isCrystal ? `flake crystal crystal-${(i % 3) + 1}` : 'flake powder',
    style: {
      left: `${((i + rand(seed + 1)) / count) * 100}%`,
      '--size': `${size.toFixed(1)}px`,
      '--opacity': (isCrystal ? 0.7 + depth * 0.3 : 0.45 + depth * 0.45).toFixed(2),
      '--fall': `${fall.toFixed(1)}s`,
      '--drift': `${between(seed + 2, 12, 38).toFixed(0)}px`,
      '--sway': `${between(seed + 3, 5, 10).toFixed(1)}s`,
      '--spin': `${between(seed + 4, 24, 50).toFixed(0)}s`,
      '--turn': rand(seed + 5) > 0.5 ? '360deg' : '-360deg',
      // A negative delay starts each flake part-way down the screen.
      '--delay': `${-between(seed + 6, 0, fall).toFixed(1)}s`,
    },
  };
};

const flakes = [
  ...Array.from({ length: POWDER }, (_, i) => makeFlake(i, false)),
  ...Array.from({ length: CRYSTALS }, (_, i) => makeFlake(i, true)),
];

// Falling snow, Santa on his rope and the holiday heading font. Styles are in holiday.css.
const HolidayDecor = () => {
  // Login and sign up have their own Santa: PeekSanta.jsx
  const onAuthPage = useLocation().pathname.startsWith('/auth');
  return (
    <>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Merriweather:wght@700&display=swap"
      />
      <div className="snowfall" aria-hidden="true">
        {flakes.map(({ className, style }, index) => (
          <span key={index} className={className} style={style}>
            <span className="flake-shape" />
          </span>
        ))}
      </div>
      {!onAuthPage && <SantaRope />}
    </>
  );
};

export default HolidayDecor;
