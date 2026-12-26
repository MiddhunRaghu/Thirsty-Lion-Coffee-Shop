// The 3D sleigh with Santa driving and two reindeer. It faces right (+x) and
// stands on y = 0. It runs inside santaWorker.js.
import * as THREE from 'three';
import {
  add, alike, ball, clamp, createStage, group, join, limb, makeMaterials, merge, mesh, mix, moving, normalOf, random, rod, sculpt, sheet,
  smooth, spread, strands, surfacePoint, unit,
} from './sculpt';
import { buildSanta } from './santaModel';

const vec = (p) => new THREE.Vector3(...p);
const curve = (points) => new THREE.CatmullRomCurve3(points.map(vec));

// A tube along a line of points that can get thinner towards its end.
const tube = (points, r0, r1 = r0, detail = 40) => {
  const line = curve(points);
  const { normals, binormals } = line.computeFrenetFrames(100);
  return sheet(
    (u, v) => {
      const i = clamp(Math.round(u * 100), 0, 100);
      const end = Math.sqrt(clamp((1 - u) * 14, 0.0004, 1)) * Math.sqrt(clamp(u * 14, 0.0004, 1));
      const r = mix(r0, r1, u) * end;
      const w = v * Math.PI * 2;
      return line
        .getPoint(u)
        .addScaledVector(normals[i], Math.cos(w) * r)
        .addScaledVector(binormals[i], Math.sin(w) * r)
        .toArray();
    },
    detail,
    10
  );
};

const makeExtraMaterials = (m) => alike({
  paint: new THREE.MeshPhysicalMaterial({
    color: 0x7a070c, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.25,
  }),
  cushion: new THREE.MeshPhysicalMaterial({
    color: 0x07402c, roughness: 0.85, bumpMap: m.velvet.bumpMap, bumpScale: 0.6, sheen: 0.7, sheenColor: 0x3f9a75,
  }),
  sack: new THREE.MeshStandardMaterial({
    color: 0x7d5a35, roughness: 1, bumpMap: m.glove.bumpMap, bumpScale: 2,
  }),
  hide: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  antler: new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.7, bumpMap: m.leather.bumpMap, bumpScale: 0.6 }),
  hoof: new THREE.MeshStandardMaterial({ color: 0x17110d, roughness: 0.5 }),
  redNose: new THREE.MeshPhysicalMaterial({
    color: 0xd01010, emissive: 0xff1a10, emissiveIntensity: 0.55, roughness: 0.2, clearcoat: 1,
  }),
  strap: new THREE.MeshPhysicalMaterial({ color: 0x8f0d10, roughness: 0.45, clearcoat: 0.5 }),
  blue: new THREE.MeshPhysicalMaterial({ color: 0x173f7a, roughness: 0.35, clearcoat: 0.6 }),
  green: new THREE.MeshPhysicalMaterial({ color: 0x0b6b3d, roughness: 0.35, clearcoat: 0.6 }),
  cream: new THREE.MeshPhysicalMaterial({ color: 0xefe4cf, roughness: 0.4, clearcoat: 0.5 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb347, emissiveIntensity: 2.2 }),
});

/* ---------- reindeer ---------- */
const BROWN = [0.2, 0.1, 0.05];
const DARK = [0.075, 0.038, 0.022];
const PALE = [0.62, 0.52, 0.41];
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// Shapes shared by both reindeer, so they are only built once.
const makeReindeerParts = () => {
  const body = (p) => {
    let d = ball(p, [0, 1.06, 0], [0.56, 0.29, 0.235]);
    d = join(d, ball(p, [0.36, 1.1, 0], [0.27, 0.33, 0.225]), 0.14);
    d = join(d, ball(p, [-0.4, 1.13, 0], [0.27, 0.28, 0.23]), 0.14);
    return join(d, ball(p, [0.28, 1.36, 0], [0.18, 0.09, 0.1]), 0.12); // withers
  };
  const coat = (p) => {
    const belly = smooth(1.0, 0.82, p[1]);
    const chest = smooth(0.36, 0.62, p[0]);
    const rump = smooth(-0.52, -0.66, p[0]) * smooth(1.05, 1.2, p[1]);
    return blend(BROWN, PALE, Math.max(belly * 0.55, chest * 0.9, rump));
  };
  const centre = [0, 1.1, 0];
  const bodyFur = strands(
    6500,
    () => {
      const p = surfacePoint(body, centre, unit([spread(1), spread(1), spread(1)]));
      const n = normalOf(body, p);
      return { p, n, flow: add([-1, -0.45, spread(0.25)], n, 0.35), len: 0.06 + random() * 0.04 };
    },
    { width: 0.011, segs: 2, shape: body, lift: 0.01, dark: 0.82, tint: coat }
  );

  // the neck and head move on their own, so they start at 0,0,0
  const neck = (p) => {
    let d = rod(p, [-0.06, -0.12, 0], [0.33, 0.42, 0], 0.215, 0.12);
    d = join(d, rod(p, [0.05, -0.18, 0], [0.3, 0.26, 0], 0.17, 0.09), 0.08);
    return d;
  };
  const neckTint = (p) => blend(PALE, BROWN, smooth(0.16, 0.3, p[1] - p[0] * 0.55) * 0.55);
  const neckFur = strands(
    3800,
    () => {
      const p = surfacePoint(neck, [0.13, 0.13, 0], unit([spread(1), spread(1), spread(1)]));
      const n = normalOf(neck, p);
      const mane = smooth(0.12, -0.12, p[1] - p[0] * 0.6);
      return { p, n, flow: add([-0.35, -1, spread(0.25)], n, 0.3), len: mix(0.08, 0.2, mane) };
    },
    { width: 0.011, segs: 3, droop: 0.5, wave: 0.15, dark: 0.74, tint: neckTint }
  );

  const head = (p) => {
    let d = ball(p, [0, 0, 0], [0.17, 0.14, 0.12]);
    d = join(d, rod(p, [0.08, -0.03, 0], [0.36, -0.13, 0], 0.092, 0.062), 0.06);
    d = join(d, ball(p, [0.37, -0.13, 0], [0.075, 0.066, 0.072]), 0.04);
    d = join(d, ball(p, [0.09, 0.055, 0.085], [0.05, 0.022, 0.03]), 0.03); // brow
    d = join(d, ball(p, [0.09, 0.055, -0.085], [0.05, 0.022, 0.03]), 0.03);
    return d + 0.012 * Math.exp(-(((p[1] + 0.155 + (p[0] - 0.36) * 0.1) / 0.008) ** 2)) * smooth(0.2, 0.3, p[0]); // mouth
  };
  const headTint = (p) => {
    const muzzle = smooth(0.24, 0.36, p[0]);
    const eye = Math.exp(-((p[0] - 0.09) ** 2 + (p[1] - 0.02) ** 2) / 0.0035);
    return blend(blend(BROWN, DARK, 0.35), PALE, clamp(muzzle * 0.8 + eye * 0.35 + smooth(0, -0.1, p[1]) * 0.35, 0, 1));
  };
  const headFur = strands(
    1100,
    () => {
      const p = surfacePoint(head, [0.08, -0.03, 0], unit([spread(1), spread(1), spread(1)]));
      if (p[0] > 0.33) return null;
      const n = normalOf(head, p);
      return { p, n, flow: add([-1, -0.1, 0], n, 0.25), len: 0.045 };
    },
    { width: 0.012, segs: 2, shape: head, lift: 0.007, dark: 0.75, tint: headTint }
  );

  const antler = [
    tube([[0, 0, 0], [-0.09, 0.16, 0.08], [-0.17, 0.4, 0.2], [-0.08, 0.66, 0.3], [0.13, 0.84, 0.3]], 0.031, 0.013),
    tube([[-0.03, 0.06, 0.03], [0.08, 0.13, 0.06], [0.19, 0.25, 0.05]], 0.021, 0.008, 16),
    tube([[-0.15, 0.34, 0.17], [-0.02, 0.42, 0.24], [0.08, 0.56, 0.24]], 0.021, 0.008, 16),
    tube([[-0.15, 0.5, 0.25], [-0.27, 0.6, 0.27], [-0.31, 0.75, 0.24]], 0.019, 0.008, 16),
    tube([[-0.07, 0.67, 0.3], [-0.12, 0.82, 0.32], [-0.09, 0.96, 0.3]], 0.018, 0.007, 16),
  ];

  const tinted = (geometry, tint) => {
    const position = geometry.attributes.position;
    const colors = [];
    for (let i = 0; i < position.count; i++) colors.push(...tint([position.getX(i), position.getY(i), position.getZ(i)]));
    return geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  };
  const leg = (a, b, ra, rb, from, to) =>
    tinted(limb([0, 0, 0], add(b, a, -1), ra, rb, 0), (p) => blend(from, to, smooth(0, -0.4, p[1])));
  const origin = [0, 0, 0];
  const ear = (p) => ball(p, [0, 0.1, 0], [0.035, 0.12, 0.052]);
  const hoof = (p) =>
    Math.max(join(ball(p, [0.02, -0.01, 0.025], [0.07, 0.07, 0.036]), ball(p, [0.02, -0.01, -0.025], [0.07, 0.07, 0.036]), 0.008), -(p[1] + 0.045));
  return {
    body: sculpt(body, centre, { detail: 52, color: coat }),
    bodyFur,
    neck: sculpt(neck, [0.13, 0.13, 0], { detail: 36, color: neckTint }),
    neckFur,
    head: sculpt(head, [0.08, -0.03, 0], { detail: 52, color: headTint }),
    headFur,
    antler,
    ear: sculpt(ear, [0, 0.1, 0], { detail: 22, color: () => blend(BROWN, PALE, 0.25) }),
    hoof: sculpt(hoof, [0.01, 0, 0], { detail: 22 }),
    frontUpper: leg(origin, [0, -0.43, 0], 0.115, 0.062, BROWN, DARK),
    frontLower: leg(origin, [0, -0.43, 0], 0.056, 0.042, DARK, DARK),
    backUpper: leg(origin, [0.07, -0.42, 0], 0.17, 0.075, BROWN, DARK),
    backLower: leg(origin, [-0.09, -0.46, 0], 0.062, 0.042, DARK, DARK),
    tail: strands(
      260,
      () => {
        const n = unit([-1, spread(1), spread(1)]);
        return { p: add([0, 0, 0], n, 0.02), n, flow: [-0.8, -0.5 + spread(0.5), spread(0.4)], len: 0.12 + random() * 0.06 };
      },
      { width: 0.016, segs: 3, droop: 0.6, dark: 0.75, tint: () => PALE }
    ),
    // straps lie on top of the coat
    girth: [0.08, 0.5].map((x) =>
      sheet((u, v) => {
        const a = u * Math.PI * 2;
        const w = v * Math.PI * 2;
        const dir = [0, Math.cos(a), Math.sin(a)];
        const p = add(surfacePoint(body, [x, 1.08, 0], dir), dir, 0.024 + Math.sin(w) * 0.011);
        return add(p, [Math.cos(w) * 0.038, 0, 0]);
      }, 44, 10)
    ),
  };
};

const buildReindeer = (parent, parts, m, { redNose, phase }) => {
  const root = group(parent);
  const body = group(root);
  mesh(body, parts.body, m.hide);
  mesh(body, parts.bodyFur, m.hide, false);
  parts.girth.forEach((g) => mesh(body, g, m.strap));
  const tail = group(body, [-0.64, 1.2, 0]);
  mesh(tail, parts.tail, m.hide, false);

  const neck = group(body, [0.5, 1.22, 0]);
  mesh(neck, parts.neck, m.hide);
  mesh(neck, parts.neckFur, m.hide, false);
  // collar with bells
  const collar = mesh(neck, new THREE.TorusGeometry(0.212, 0.026, 10, 36), m.strap);
  collar.position.set(0.1, 0.06, 0);
  collar.rotation.set(-0.95, Math.PI / 2, 0, 'YXZ');
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    const bell = mesh(collar, new THREE.SphereGeometry(0.037, 14, 12), m.gold);
    bell.position.set(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0);
  }

  const head = group(neck, [0.39, 0.5, 0]);
  mesh(head, parts.head, m.hide);
  mesh(head, parts.headFur, m.hide, false);
  const nose = mesh(head, new THREE.SphereGeometry(redNose ? 0.056 : 0.044, 18, 14), redNose ? m.redNose : m.hoof);
  nose.position.set(0.425, -0.105, 0);
  nose.scale.set(0.85, 0.8, 1);
  const ears = [];
  const lids = [];
  [-1, 1].forEach((side) => {
    const eye = mesh(head, new THREE.SphereGeometry(0.033, 16, 12), m.pupil, false);
    eye.position.set(0.095, 0.018, side * 0.094);
    const glint = mesh(head, new THREE.SphereGeometry(0.007, 8, 6), m.glint, false);
    glint.position.set(0.11, 0.033, side * 0.124);
    const lid = mesh(head, new THREE.SphereGeometry(0.037, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.hoof, false);
    lid.position.copy(eye.position);
    lids.push({ lid: moving(lid), side });
    const ear = group(head, [-0.09, 0.07, side * 0.1]);
    ear.rotation.set(side * 1.15, 0, 0.45);
    mesh(ear, parts.ear, m.hide);
    ears.push(ear);
    const antler = group(head, [-0.02, 0.11, side * 0.045]);
    antler.scale.z = side;
    parts.antler.forEach((g) => mesh(antler, g, m.antler));
  });
  // bridle
  const noseBand = mesh(head, new THREE.TorusGeometry(0.083, 0.011, 8, 24), m.strap, false);
  noseBand.position.set(0.25, -0.09, 0);
  noseBand.rotation.y = Math.PI / 2;

  const legs = [
    [0.38, 0.95, 0.12, true, 0], [0.38, 0.95, -0.12, true, 0.5],
    [-0.42, 1.0, 0.13, false, 0.5], [-0.42, 1.0, -0.13, false, 0],
  ].map(([x, y, z, front, offset]) => {
    const upper = group(body, [x, y, z]);
    mesh(upper, front ? parts.frontUpper : parts.backUpper, m.hide);
    const lower = group(upper, front ? [0, -0.43, 0] : [0.07, -0.42, 0]);
    mesh(lower, front ? parts.frontLower : parts.backLower, m.hide);
    const hoof = group(lower, front ? [0, -0.46, 0] : [-0.09, -0.52, 0]);
    mesh(hoof, parts.hoof, m.hoof);
    return { upper, lower, hoof, front, offset };
  });

  merge(head, { deep: true, keep: ears });
  merge(root);

  let blink = 1 + phase * 3;
  return {
    root,
    update(dt, time, stride, pace, look) {
      const t = time + phase * 7;
      const step = (stride + phase * 0.12) * Math.PI * 2;
      body.position.y = Math.abs(Math.sin(step)) * 0.055 * pace;
      body.rotation.z = Math.sin(step * 2) * 0.018 * pace;
      legs.forEach(({ upper, lower, hoof, front, offset }, i) => {
        const a = step + offset * Math.PI * 2;
        // Now and then a standing reindeer paws the snow.
        const paw = i === 0 ? Math.max(0, Math.sin(t * 0.55)) ** 12 * (0.5 + 0.5 * Math.sin(t * 7)) * (1 - pace) : 0;
        const lift = Math.max(0, Math.cos(a));
        upper.rotation.z = Math.sin(a) * 0.52 * pace + paw * 0.55;
        lower.rotation.z = -lift * (front ? 1.15 : 0.75) * pace - paw * 0.9;
        hoof.rotation.z = -lift * 0.5 * pace;
      });
      neck.rotation.z = Math.sin(t * 0.9) * 0.05 * (1 - pace) + Math.sin(step * 2) * 0.05 * pace - 0.05;
      neck.rotation.y = -look.x * 0.12;
      head.rotation.z = Math.sin(t * 1.1 + 1) * 0.06 + 0.02;
      head.rotation.y = Math.sin(t * 0.42) * 0.22 * (1 - pace) - 0.12;
      ears.forEach((ear, i) => {
        ear.rotation.y = Math.max(0, Math.sin(t * 1.7 + i * 2)) ** 8 * Math.sin(t * 22) * 0.35;
      });
      tail.rotation.y = Math.sin(t * 6) * 0.3 * (0.3 + pace);
      blink -= dt;
      if (blink < -0.18) blink = 2 + Math.random() * 3;
      const shut = blink < 0 ? Math.sin((-blink / 0.18) * Math.PI) : 0;
      lids.forEach(({ lid, side }) => (lid.rotation.x = side * mix(-0.25, 1.5, shut)));
    },
  };
};

/* ---------- sleigh ---------- */
const WIDTH = 0.6; // from the middle to each side
const buildSleigh = (parent, m) => {
  const sleigh = group(parent);
  // side view: up the seat back, along the floor, up the curled front
  const hull = [[-1.78, 1.62], [-1.62, 1.6], [-1.5, 1.3], [-1.42, 0.85], [-1.12, 0.5], [-0.5, 0.4], [0.3, 0.42], [0.72, 0.62], [0.92, 1.0], [1.14, 1.2], [1.3, 1.1]];
  const rail = [[-1.62, 1.6], [-1.4, 1.42], [-1.1, 1.13], [-0.7, 0.98], [-0.2, 0.92], [0.3, 0.9], [0.66, 0.98], [0.96, 1.05]];
  const hullLine = curve(hull.map(([x, y]) => [x, y, 0]));
  mesh(
    sleigh,
    sheet((u, v) => {
      // a thick bent board
      const p = hullLine.getPoint(u);
      const t = hullLine.getTangent(clamp(u, 0, 1));
      const w = v * Math.PI * 2;
      const c = Math.cos(w);
      const s = Math.sin(w);
      const off = Math.sign(s) * Math.abs(s) ** 0.4 * 0.028;
      return [p.x - t.y * off, p.y + t.x * off, Math.sign(c) * Math.abs(c) ** 0.25 * WIDTH];
    }, 60, 28),
    m.paint
  );
  const panel = new THREE.Shape();
  const lower = hullLine.getPoints(60).filter((p) => p.y < 1.56 && p.x < 0.97);
  panel.moveTo(lower[0].x, lower[0].y);
  lower.forEach((p) => panel.lineTo(p.x, p.y));
  curve(rail.map(([x, y]) => [x, y, 0])).getPoints(40).reverse().forEach((p) => panel.lineTo(p.x, p.y));
  const side = new THREE.ExtrudeGeometry(panel, { depth: 0.03, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 });
  [-1, 1].forEach((s) => {
    const z = s * WIDTH;
    mesh(sleigh, side, m.paint).position.z = z - 0.015;
    mesh(sleigh, tube(rail.map(([x, y]) => [x, y, z]), 0.036, 0.036, 50), m.gold);
    mesh(sleigh, tube(hull.map(([x, y]) => [x, y, z * 1.02]), 0.026, 0.026, 60), m.gold);
    // gold scrollwork
    const face = z + s * 0.035;
    const scroll = (cx, cy, r, turn, start) =>
      tube(
        Array.from({ length: 16 }, (_, i) => {
          const a = start + (i / 15) * Math.PI * 3.2 * turn;
          const q = r * (1 - i / 17);
          return [cx + Math.cos(a) * q, cy + Math.sin(a) * q, face];
        }),
        0.015, 0.009, 44
      );
    mesh(sleigh, scroll(-1.12, 0.84, 0.17, 1, -0.6), m.gold);
    mesh(sleigh, scroll(-0.62, 0.7, 0.13, -1, 2.6), m.gold);
    mesh(sleigh, scroll(0.02, 0.66, 0.13, 1, 0.4), m.gold);
    mesh(sleigh, scroll(0.48, 0.74, 0.12, -1, 3.4), m.gold);
    mesh(sleigh, tube([[-1.0, 0.7, face], [-0.8, 0.86, face], [-0.35, 0.8, face], [-0.1, 0.74, face]], 0.012, 0.012, 24), m.gold);
    mesh(sleigh, tube([[0.1, 0.55, face], [0.3, 0.52, face], [0.46, 0.62, face]], 0.012, 0.012, 20), m.gold);
    // runner with its curled tip, and the struts holding the body
    const r = s * 0.5;
    mesh(
      sleigh,
      tube([[-1.75, 0.13, r], [-1.5, 0.05, r], [-0.8, 0.04, r], [0.4, 0.04, r], [1.05, 0.07, r], [1.45, 0.25, r], [1.6, 0.56, r], [1.46, 0.78, r], [1.28, 0.7, r], [1.32, 0.56, r]], 0.042, 0.03, 80),
      m.gold
    );
    [[-1.15, 0.5], [-0.35, 0.4], [0.45, 0.46]].forEach(([x, y]) => {
      mesh(sleigh, tube([[x - 0.16, 0.05, r], [x - 0.1, 0.22, r], [x, y, r]], 0.024, 0.024, 16), m.gold);
      mesh(sleigh, tube([[x + 0.16, 0.05, r], [x + 0.1, 0.22, r], [x, y, r]], 0.024, 0.024, 16), m.gold);
    });
  });
  // seat
  const seat = (p) => ball(p, [-0.2, 0.62, 0], [0.42, 0.17, 0.56]) + 0.01 * Math.sin(p[0] * 24) * Math.sin(p[2] * 24);
  mesh(sleigh, sculpt(seat, [-0.2, 0.62, 0], { detail: 40 }), m.cushion);
  const rest = (p) => ball(p, [-0.62, 0.95, 0], [0.12, 0.42, 0.55]) + 0.014 * Math.sin(p[1] * 22) * Math.sin(p[2] * 22);
  mesh(sleigh, sculpt(rest, [-0.62, 0.95, 0], { detail: 48 }), m.cushion);
  // lantern
  const lantern = group(sleigh, [1.2, 0.86, 0.4]);
  mesh(lantern, new THREE.CylinderGeometry(0.05, 0.05, 0.12, 16), m.glow, false);
  [0.07, -0.07].forEach((y) => (mesh(lantern, new THREE.CylinderGeometry(0.066, 0.07, 0.025, 18), m.gold).position.y = y));
  mesh(lantern, new THREE.ConeGeometry(0.06, 0.06, 18), m.gold).position.y = 0.11;
  mesh(lantern, new THREE.TorusGeometry(0.035, 0.007, 8, 18), m.gold).position.y = 0.165;

  /* the sack and the presents */
  const load = group(sleigh, [-1.08, 0.62, 0]);
  const sack = (p) => {
    let d = ball(p, [0, 0.42, 0], [0.42, 0.5, 0.5]);
    d = join(d, rod(p, [0.02, 0.8, 0], [0.03, 1.02, 0], 0.25, 0.33), 0.12);
    const a = Math.atan2(p[2], p[0]);
    d += 0.02 * Math.sin(a * 9 + Math.sin(p[1] * 8)) * smooth(0.25, 0.85, p[1]);
    d += 0.05 * Math.exp(-(((p[1] - 0.86) / 0.05) ** 2));
    return Math.max(d, p[1] - 1.08);
  };
  mesh(load, sculpt(sack, [0, 0.55, 0], { detail: 60 }), m.sack);
  const tie = mesh(load, new THREE.TorusGeometry(0.265, 0.026, 10, 36), m.gold);
  tie.rotation.x = Math.PI / 2;
  tie.position.set(0.02, 0.86, 0);
  const present = (at, size, turn, wrap, ribbon) => {
    const g = group(load, at);
    g.rotation.set(...turn);
    const [w, h, d] = size;
    mesh(g, new THREE.BoxGeometry(w, h, d), wrap);
    mesh(g, new THREE.BoxGeometry(w * 0.18, h * 1.02, d * 1.02), ribbon);
    mesh(g, new THREE.BoxGeometry(w * 1.02, h * 1.021, d * 0.18), ribbon);
    [-1, 1].forEach((s) => {
      const loop = mesh(g, new THREE.TorusGeometry(0.05, 0.016, 8, 20), ribbon);
      loop.scale.set(1.25, 0.8, 1.3);
      loop.position.set(s * 0.055, h / 2 + 0.035, 0);
      loop.rotation.z = s * 0.45;
    });
  };
  present([-0.12, 1.14, 0.14], [0.27, 0.27, 0.27], [0.1, 0.4, 0.22], m.green, m.gold);
  present([0.16, 1.17, -0.08], [0.24, 0.34, 0.24], [0, -0.3, -0.18], m.cream, m.strap);
  present([-0.04, 1.2, -0.2], [0.3, 0.24, 0.24], [0.2, 0.2, 0.1], m.blue, m.cream);
  // candy cane
  const cane = [[0.12, 0.95, 0.24], [0.14, 1.3, 0.25], [0.13, 1.44, 0.26], [0.04, 1.52, 0.27], [-0.06, 1.46, 0.27], [-0.07, 1.36, 0.27]];
  mesh(load, tube(cane, 0.03, 0.03, 40), m.cream);
  const caneLine = curve(cane);
  for (let i = 1; i < 11; i++) {
    const stripe = mesh(load, new THREE.TorusGeometry(0.025, 0.0095, 8, 16), m.strap, false);
    stripe.position.copy(caneLine.getPointAt(i / 11));
    stripe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), caneLine.getTangentAt(i / 11).add(new THREE.Vector3(0.35, 0, 0)).normalize());
  }
  merge(sleigh, { deep: true });
  return sleigh;
};

/* ---------- the whole scene ---------- */
export const createSleigh = (canvas, view) => {
  const stage = createStage(canvas, view, { target: [0, 1.2, 0], reach: 3.6 });
  const base = makeMaterials();
  const m = { ...base, ...makeExtraMaterials(base) };
  stage.prepare(m);

  const root = new THREE.Group();
  root.rotation.set(0.07, -0.34, 0);
  const all = group(root, [-1.05, 0, 0]);

  const sleigh = buildSleigh(all, m);
  const santa = buildSanta(m, { driving: true });
  santa.root.scale.setScalar(0.86);
  santa.root.position.set(-0.12, 1.24, 0);
  santa.root.rotation.y = Math.PI / 2 - 0.25;
  sleigh.add(santa.root);
  santa.legs.forEach(({ hip, knee, foot }, i) => {
    hip.rotation.set(-1.35, 0, i ? 0.08 : -0.08);
    knee.rotation.x = 1.15;
    foot.visible = false; // hidden inside the sleigh
  });

  const parts = makeReindeerParts();
  const team = [
    { ...buildReindeer(all, parts, m, { redNose: true, phase: 0 }), z: 0.42, x: 2.72 },
    { ...buildReindeer(all, parts, m, { redNose: false, phase: 1 }), z: -0.42, x: 2.86 },
  ];
  team.forEach(({ root: deer, x, z }) => deer.position.set(x, 0, z));

  // harness: a pole on each side, and the reins from Santa's hand
  [-0.42, 0.42].forEach((z) => {
    mesh(all, tube([[1.1, 0.5, z * 0.6], [1.7, 0.66, z * 0.5], [2.3, 0.95, z * 0.7], [2.8, 1.02, z * 0.45]], 0.026, 0.02, 40), m.strap);
  });
  const reins = [0.42, -0.42].map((z, i) => {
    const line = new THREE.CatmullRomCurve3([vec([0, 0, 0]), vec([0, 0, 0]), vec([i ? 3.2 : 3.06, 1.5, z])]);
    const rein = mesh(all, new THREE.TubeGeometry(line, 24, 0.013, 6), m.leather, false);
    rein.frustumCulled = false;
    return { line, rein };
  });
  stage.scene.add(root);

  const hand = new THREE.Vector3();
  const point = new THREE.Vector3();
  let blink = 2;
  let stride = 0;
  let sag = 0;
  const gaze = { x: 0, y: 0 };

  return {
    resize: stage.resize,
    // pace: 0 = standing, 1 = trotting. look: where the cursor is, -1..1.
    update({ dt, time, pace, look, calm }) {
      const t = calm ? 0 : time;
      const ease = 1 - Math.exp(-dt * 4);
      stride += dt * 1.35 * pace;
      gaze.x += (look.x - gaze.x) * ease;
      gaze.y += (look.y - gaze.y) * ease;
      team.forEach((deer) => deer.update(calm ? 0 : dt, t, stride, pace, gaze));

      const bump = Math.sin(stride * Math.PI * 4) * pace;
      sleigh.rotation.z = bump * 0.012 + 0.01 * pace;
      sleigh.position.y = Math.abs(bump) * 0.012;

      // Santa faces the road but turns his head to the visitor and waves
      santa.root.position.y = 1.24 + Math.sin(t * 1.6) * 0.008 + Math.abs(bump) * 0.02;
      santa.head.rotation.set(gaze.y * 0.2 + Math.sin(t * 1.3) * 0.025, -0.55 + gaze.x * 0.4, Math.sin(t * 0.9) * 0.04);
      blink -= dt;
      if (blink < -0.16) blink = 2 + Math.random() * 3;
      const shut = blink < 0 && !calm ? Math.sin((-blink / 0.16) * Math.PI) : 0;
      santa.eyes.forEach(({ eye, upper }) => {
        eye.rotation.set(gaze.y * 0.2, -0.12 + gaze.x * 0.3, 0);
        upper.rotation.x = mix(-0.38, 0.4, shut);
      });
      santa.mouth.scale.set(1, 0.9 + Math.sin(t * 3) * 0.06, 1);
      santa.mouth.position.set(0, -0.178, 0.345);
      santa.waving.upper.rotation.z = -0.05 + Math.sin(t * 4) * 0.04;
      santa.waving.lower.rotation.z = Math.sin(t * 4) * 0.26;
      santa.holding.upper.rotation.x = Math.sin(t * 1.4) * 0.02 + bump * 0.05;
      santa.shapeHat(-0.02 + Math.sin(t * 1.2) * 0.02, pace * 0.1 + Math.abs(bump) * 0.06);

      // keep the reins in his hand
      root.updateMatrixWorld(true);
      santa.fist.getWorldPosition(hand);
      all.worldToLocal(hand);
      sag += (mix(0.2, 0.1, pace) - sag) * ease;
      reins.forEach(({ line, rein }) => {
        line.points[0].copy(hand);
        line.points[1].lerpVectors(hand, line.points[2], 0.5);
        line.points[1].y -= sag + bump * 0.02;
        // Shift the ready-made tube so that it follows the new curve.
        const { position } = rein.geometry.attributes;
        for (let i = 0; i <= 24; i++) {
          line.getPoint(i / 24, point);
          for (let j = 0; j <= 6; j++) {
            const a = (j / 6) * Math.PI * 2;
            position.setXYZ(i * 7 + j, point.x, point.y + Math.cos(a) * 0.013, point.z + Math.sin(a) * 0.013);
          }
        }
        position.needsUpdate = true;
      });
      stage.render();
    },
  };
};
