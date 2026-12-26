// The snow lying in the footer: it piles up where flakes land, and can be
// swept away. Works on two canvases, one behind the sleigh and one in front.
const COLUMN = 4; // px
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// One px wide strips of snow, from the shaded side to the sunny side.
const SHADES = 48;
const DEPTH = 160;
const makeShades = () => {
  const canvas = document.createElement('canvas');
  canvas.width = SHADES;
  canvas.height = DEPTH;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < SHADES; i++) {
    const light = i / (SHADES - 1);
    const g = ctx.createLinearGradient(0, 0, 0, DEPTH);
    g.addColorStop(0, `rgb(${212 + light * 43}, ${225 + light * 30}, ${240 + light * 15})`);
    g.addColorStop(0.06, `rgb(${198 + light * 52}, ${214 + light * 38}, ${234 + light * 20})`);
    g.addColorStop(0.24, `rgb(${219 + light * 12}, ${230 + light * 9}, ${243 + light * 6})`);
    g.addColorStop(0.42, 'rgb(208, 222, 239)');
    g.addColorStop(1, 'rgb(172, 194, 220)');
    ctx.fillStyle = g;
    ctx.fillRect(i, 0, 1, DEPTH);
  }
  return canvas;
};
// Grains and sparkles laid over the snow.
const makeGrain = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 9000; i++) {
    const r = Math.random();
    ctx.fillStyle = r < 0.5 ? 'rgba(110, 145, 190, 0.16)' : r < 0.985 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 1)';
    const s = 0.6 + Math.random() * 1.1;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, s, s);
  }
  return canvas;
};

export const createSnowbank = (back, front) => {
  const shades = makeShades();
  const grain = makeGrain();
  const layers = [back, front].map((canvas) => ({ canvas, ctx: canvas.getContext('2d') }));
  const seed = Math.random() * 100;
  let width = 0;
  let height = 0;
  let full = 60; // deepest the snow gets, px
  let snow = [];
  let bits = [];

  const drift = (x) =>
    0.72 + 0.14 * Math.sin(x * 0.011 + seed) + 0.08 * Math.sin(x * 0.027 + seed * 2) + 0.05 * Math.sin(x * 0.071 + seed * 3);
  const limit = (i) => full * drift(i * COLUMN);
  const throwBit = (x, y, vx, vy) => {
    if (bits.length < 700) bits.push({ x, y, vx, vy, r: 0.8 + Math.random() * 2.4, life: 1 });
  };

  return {
    resize(w, h, depth) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const old = snow.map((v) => v / full);
      width = w;
      height = h;
      full = depth;
      // Keep what is there; new ground starts with a good layer already.
      snow = Array.from({ length: Math.ceil(w / COLUMN) + 1 }, (_, i) => (old[i] === undefined ? limit(i) * 0.7 : old[i] * full));
      layers.forEach(({ canvas, ctx }) => {
        canvas.width = w * ratio;
        canvas.height = h * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      });
    },
    depthAt(x) {
      return snow[clamp(Math.round(x / COLUMN), 0, snow.length - 1)] || 0;
    },
    // A flake lands and leaves a soft mound.
    land(x, size) {
      const reach = 24 + size * 2.4;
      const from = Math.max(0, Math.floor((x - reach) / COLUMN));
      const to = Math.min(snow.length - 1, Math.ceil((x + reach) / COLUMN));
      for (let i = from; i <= to; i++) {
        const d = (i * COLUMN - x) / reach;
        const room = clamp((limit(i) * 1.12 - snow[i]) / 14, 0, 1);
        snow[i] += Math.max(0, 1 - d * d) ** 2 * (1.5 + size * 0.22) * room;
      }
    },
    // Sweeps from x0 to x1. The faster the swipe, the further the snow flies.
    sweep(x0, x1, y, speed) {
      const reach = 30;
      const way = Math.sign(x1 - x0);
      const left = Math.min(x0, x1);
      const right = Math.max(x0, x1);
      let moved = 0;
      for (let i = Math.max(0, Math.floor((left - reach) / COLUMN)); i * COLUMN <= right + reach && i < snow.length; i++) {
        const x = i * COLUMN;
        const out = Math.max(left - x, x - right, 0) / reach;
        const take = snow[i] * (1 - out * out) ** 2 * 0.9;
        if (take <= 0.05) continue;
        snow[i] -= take;
        moved += take;
        for (let n = take * 0.07 + Math.random(); n > 1; n--) {
          throwBit(x, height - snow[i] - Math.random() * take, way * (40 + Math.random() * speed * 0.55) + (Math.random() - 0.5) * 90, -60 - Math.random() * (110 + speed * 0.14));
        }
      }
      // Some of it is pushed along in front of the hand.
      if (way) {
        for (let n = 0; n < 12; n++) {
          const i = Math.round((x1 + way * (reach + n * COLUMN)) / COLUMN);
          if (i >= 0 && i < snow.length) snow[i] = Math.min(snow[i] + (moved * 0.3) / 12, full * 1.35);
        }
      }
    },
    dust(x, amount) {
      for (let n = amount + Math.random(); n > 1; n--) {
        throwBit(x + (Math.random() - 0.5) * 16, height - this.depthAt(x), -30 - Math.random() * 70, -20 - Math.random() * 70);
      }
    },
    step(dt) {
      // Fine snow always falls, and steep edges slide down.
      const next = snow.slice();
      for (let i = 0; i < snow.length; i++) {
        const a = snow[Math.max(0, i - 1)];
        const b = snow[Math.min(snow.length - 1, i + 1)];
        const slope = Math.max(Math.abs(a - snow[i]), Math.abs(b - snow[i]));
        const slide = clamp((slope - 1.6) * 0.25, 0.012, 0.45) * Math.min(1, dt * 60);
        next[i] += ((a + b) / 2 - snow[i]) * slide;
        next[i] += (limit(i) - next[i]) * dt * 0.012;
        next[i] = Math.max(0, next[i]);
      }
      snow = next;
      bits = bits.filter((b) => {
        b.vy += 420 * dt;
        b.vx *= 1 - 1.1 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt * 0.55;
        if (b.vy > 0 && b.y > height - this.depthAt(b.x)) {
          const i = Math.round(b.x / COLUMN);
          if (snow[i] !== undefined) snow[i] = Math.min(snow[i] + b.r * 0.35, full * 1.35);
          return false;
        }
        return b.life > 0;
      });
    },
    draw() {
      layers.forEach(({ ctx }, layer) => {
        const far = layer === 0;
        ctx.clearRect(0, 0, width, height);
        const topOf = (i) => {
          const v = snow[clamp(i, 0, snow.length - 1)];
          // The far edge of the snow is a bit higher, which gives it depth.
          return far ? v + Math.min(v, 14) * (0.8 + 0.4 * Math.sin(i * 0.09 + seed)) : v;
        };
        ctx.globalAlpha = 1;
        for (let i = 0; i < snow.length; i++) {
          const h = topOf(i);
          if (h < 0.4) continue;
          const slope = (topOf(i + 3) - topOf(i - 3)) / (COLUMN * 6);
          const light = clamp(0.62 + slope * 1.5 - (far ? 0.3 : 0), 0, 1);
          ctx.drawImage(shades, Math.round(light * (SHADES - 1)), 0, 1, DEPTH, i * COLUMN - 2.5, height - h - 2, COLUMN + 1, DEPTH);
        }
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = ctx.createPattern(grain, 'repeat');
        ctx.fillRect(0, height - full * 1.8, width, full * 1.8);
        // Trim the columns to one smooth outline.
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(-9, height + 9);
        ctx.lineTo(-9, height - topOf(0));
        for (let i = 0; i < snow.length; i++) {
          const y = height - topOf(i);
          ctx.quadraticCurveTo(i * COLUMN, y, (i + 0.5) * COLUMN, (y + height - topOf(i + 1)) / 2);
        }
        ctx.lineTo(width + 9, height + 9);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        if (far) return;
        ctx.fillStyle = '#f7fbff';
        bits.forEach((b) => {
          ctx.globalAlpha = clamp(b.life * 1.6, 0, 1);
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        });
      });
    },
  };
};
