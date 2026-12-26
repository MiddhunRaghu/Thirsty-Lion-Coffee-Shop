// The 3D Santa. It runs inside santaWorker.js, away from the page itself.
import * as THREE from 'three';
import {
  add, ball, carve, clamp, createStage, dot, furRing, group, join, limb, makeMaterials, merge, mesh, mix, moving, normalOf, random, rod, sculpt, sheet, smooth, spread, strands, surfacePoint, unit,
} from './sculpt';

const HEAD = [0, 1.06, 0.1];
const FIST = [0.66, 1.66, 0.22];

// driving: sits in the sleigh holding the reins, instead of hanging on a rope.
export const buildSanta = (m, { driving = false } = {}) => {
  const trim = (parent, ...args) => {
    const [base, fur] = furRing(...args);
    mesh(parent, base, m.furBase);
    mesh(parent, fur, m.fur, false);
  };

  // root sits exactly in his fist, so everything swings from the rope
  const root = new THREE.Group();
  const body = group(root);
  if (!driving) body.position.set(-FIST[0], -FIST[1], -FIST[2]);

  /* coat */
  const BELT = -0.17;
  const coat = (p) => {
    let d = ball(p, [0, -0.08, 0.08], [0.61, 0.52, 0.54]);
    d = join(d, ball(p, [0, 0.36, 0], [0.44, 0.38, 0.33]), 0.2);
    d = join(d, ball(p, [0.38, 0.5, 0], [0.19, 0.17, 0.18]), 0.16);
    d = join(d, ball(p, [-0.38, 0.5, 0], [0.19, 0.17, 0.18]), 0.16);
    d = join(d, ball(p, [0, -0.46, 0.02], [0.55, 0.26, 0.47]), 0.16);
    const angle = Math.atan2(p[0], p[2]);
    const nearBelt = Math.exp(-(((p[1] - BELT) / 0.2) ** 2));
    d += 0.035 * Math.exp(-(((p[1] - BELT) / 0.07) ** 2));
    d += nearBelt * 0.017 * Math.sin(angle * 19 + Math.sin(p[1] * 9) * 1.5);
    d += 0.009 * Math.sin(p[1] * 24 + Math.sin(angle * 2.5) * 3) * smooth(0.12, 0.45, Math.abs(p[0]));
    return Math.max(d, -(p[1] + 0.66));
  };
  mesh(body, sculpt(coat, [0, 0, 0], { detail: 68 }), m.velvet);
  const around = (y, out) => (a) => {
    const dir = [Math.sin(a), 0, Math.cos(a)];
    return add(surfacePoint(coat, [0, y, 0.02], dir), dir, out);
  };
  trim(body, around(-0.59, 0.01), [0, -0.59, 0.02], 0.062, 2600);

  /* fur strip down the front */
  const strip = (y) => surfacePoint(coat, [0, y, 0], [0, 0, 1]);
  mesh(
    body,
    sheet((u, v) => {
      const y = mix(0.62, -0.58, u);
      const w = v * Math.PI * 2;
      const p = strip(y);
      return [Math.cos(w) * 0.062, p[1], p[2] + Math.sin(w) * 0.035];
    }, 40, 12),
    m.furBase
  );
  mesh(
    body,
    strands(
      1700,
      () => {
        const y = mix(0.6, -0.57, random());
        if (Math.abs(y - BELT) < 0.1) return null;
        const p = strip(y);
        const x = spread(0.066);
        const n = unit([x * 9, 0, 1]);
        return {
          p: [x, p[1], p[2] + 0.022],
          n,
          flow: add(n, [spread(0.8), spread(0.8) - 0.4, 0]),
          len: 0.04 + random() * 0.045,
        };
      },
      { width: 0.0125, segs: 2, droop: 0.7, wave: 0.35, dark: 0.76 }
    ),
    m.fur,
    false
  );

  /* belt and buckle */
  const beltLine = around(BELT, 0.018);
  mesh(
    body,
    sheet((u, v) => {
      const a = -u * Math.PI * 2;
      const w = v * Math.PI * 2;
      const c = Math.cos(w);
      const s = Math.sin(w);
      const dir = [Math.sin(a), 0, Math.cos(a)];
      const p = add(beltLine(a), dir, Math.sign(c) * Math.abs(c) ** 0.5 * 0.03);
      return [p[0], p[1] + Math.sign(s) * Math.abs(s) ** 0.35 * 0.078, p[2]];
    }, 72, 20),
    m.leather
  );
  const plate = (w, h, r) => {
    const s = new THREE.Shape();
    s.moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r);
    s.quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r);
    s.lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
    return s;
  };
  const frame = plate(0.15, 0.125, 0.035);
  frame.holes.push(plate(0.095, 0.07, 0.015));
  const buckle = group(body, [0, BELT, beltLine(0)[2] + 0.05]);
  buckle.rotation.x = 0.06;
  const bevel = { depth: 0.018, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 4 };
  mesh(buckle, new THREE.ExtrudeGeometry(frame, bevel), m.gold);
  const pin = mesh(buckle, new THREE.CapsuleGeometry(0.011, 0.12, 4, 10), m.gold);
  pin.rotation.z = Math.PI / 2;
  pin.position.set(0.045, 0, 0.03);

  /* arms: a sleeve in two parts, a fur cuff and a knitted glove */
  const makeArm = (shoulder, elbow, wrist) => {
    const upper = group(body, shoulder);
    const e = add(elbow, shoulder, -1);
    mesh(upper, limb([0, 0, 0], e, 0.185, 0.15), m.velvet);
    const lower = group(upper, e);
    const w = add(wrist, elbow, -1);
    mesh(lower, limb([0, 0, 0], w, 0.152, 0.125, 0.011), m.velvet);
    const hand = group(lower, w);
    hand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...unit(w)));
    trim(hand, (a) => [Math.sin(a) * 0.115, -0.01, Math.cos(a) * 0.115], [0, -0.01, 0], 0.058, 1100, 0.065);
    return { upper, lower, hand };
  };
  // the arm holding the rope or the reins
  const holding = driving
    ? makeArm([0.42, 0.5, 0], [0.66, 0.1, 0.24], [0.42, 0.14, 0.68])
    : makeArm([0.42, 0.5, 0], [0.84, 0.94, 0.06], [0.71, 1.44, 0.18]);
  const fist = driving ? group(holding.hand, [0, 0.15, 0]) : group(body, FIST);
  const fistShape = (p) => {
    let d = ball(p, [0.02, -0.02, -0.03], [0.115, 0.13, 0.1]);
    d = join(d, rod(p, [0.03, -0.18, -0.03], [0.02, -0.06, -0.03], 0.085), 0.06);
    for (let i = 0; i < 4; i++) {
      const y = 0.085 - i * 0.057;
      d = join(d, rod(p, [-0.085, y, 0.055], [0.09, y + 0.008, 0.05], 0.035), 0.016);
    }
    return join(d, rod(p, [-0.09, -0.06, 0.03], [0.01, 0.045, 0.105], 0.036), 0.012);
  };
  mesh(fist, sculpt(fistShape, [0, -0.02, 0], { detail: 40 }), m.glove);
  if (!driving) {
    mesh(
      fist,
      sheet((u, v) => {
        const w = v * Math.PI * 2;
        const twist = 0.032 + Math.abs(Math.sin(w * 1.5 + u * 22)) * 0.009;
        return [Math.sin(u * 2.5) * 0.05 + Math.cos(w) * twist, 0.16 - u * 0.62, 0.02 + smooth(0.3, 0.75, u) * 0.2 + Math.sin(w) * twist];
      }, 50, 16),
      m.rope
    );
  }

  // the waving arm
  const waving = makeArm([-0.42, 0.5, 0], [-0.86, 0.3, 0.12], [-1.08, 0.74, 0.3]);
  const openHand = (p) => {
    let d = ball(p, [0, 0.15, 0], [0.095, 0.11, 0.055]);
    d = join(d, rod(p, [0, 0, 0], [0, 0.1, 0], 0.07), 0.05);
    [-0.32, -0.1, 0.12, 0.34].forEach((a, i) => {
      const reach = [0.15, 0.18, 0.175, 0.14][i];
      const from = [Math.sin(a) * 0.12, 0.17 + Math.cos(a) * 0.04, 0];
      d = join(d, rod(p, from, add(from, [Math.sin(a) * reach, Math.cos(a) * reach, 0.02]), 0.036, 0.029), 0.018);
    });
    return join(d, rod(p, [0.06, 0.1, 0.02], [0.17, 0.19, 0.04], 0.038, 0.032), 0.03);
  };
  mesh(waving.hand, sculpt(openHand, [0, 0.16, 0], { detail: 52 }), m.glove);

  /* legs and boots */
  const bootShape = (p) => {
    let d = rod(p, [0, 0.02, -0.02], [0, 0.32, -0.01], 0.125, 0.165);
    d = join(d, ball(p, [0, -0.06, 0.13], [0.125, 0.115, 0.24]), 0.09);
    d = join(d, ball(p, [0, -0.08, -0.04], [0.115, 0.1, 0.12]), 0.06);
    d += 0.008 * Math.sin(p[1] * 42 + p[2] * 9) * Math.exp(-(((p[1] - 0.06) / 0.09) ** 2));
    d -= 0.014 * Math.exp(-(((p[1] + 0.135) / 0.018) ** 2)); // edge of the sole
    return Math.max(d, -(p[1] + 0.155), p[1] - 0.34);
  };
  const boot = sculpt(bootShape, [0, 0.05, 0.02], { detail: 44 });
  const makeLeg = (side) => {
    const hip = group(body, [side * 0.25, -0.5, 0.02]);
    mesh(hip, limb([0, 0, 0], [side * 0.05, -0.42, 0.1], 0.225, 0.19), m.velvet);
    const knee = group(hip, [side * 0.05, -0.42, 0.1]);
    mesh(knee, limb([0, 0, 0], [0, -0.2, -0.03], 0.188, 0.17), m.velvet);
    const foot = group(knee, [0, -0.52, -0.05]);
    foot.rotation.y = side * 0.35;
    mesh(foot, boot, m.leather);
    trim(foot, (a) => [Math.sin(a) * 0.155, 0.33, Math.cos(a) * 0.155 - 0.01], [0, 0.33, -0.01], 0.055, 1300, 0.065);
    return { hip, knee, foot };
  };
  const legs = [makeLeg(-1), makeLeg(1)];

  /* head */
  const head = group(body, HEAD);
  const mirror = (p) => [Math.abs(p[0]), p[1], p[2]];
  const face = (q) => {
    const p = mirror(q);
    let d = ball(p, [0, 0, 0], [0.33, 0.41, 0.35]);
    d = join(d, ball(p, [0.12, 0.165, 0.27], [0.12, 0.035, 0.05]), 0.05); // brow
    d = carve(d, ball(p, [0.128, 0.06, 0.37], [0.085, 0.055, 0.07]), 0.05); // eye socket
    d = join(d, ball(p, [0.175, -0.065, 0.245], [0.115, 0.09, 0.1]), 0.05); // cheek
    d = join(d, rod(p, [0, 0.08, 0.325], [0, -0.03, 0.395], 0.032, 0.045), 0.05); // nose
    d = join(d, ball(p, [0, -0.045, 0.415], [0.066, 0.058, 0.06]), 0.025);
    d = join(d, ball(p, [0.052, -0.06, 0.37], [0.036, 0.034, 0.042]), 0.02);
    return join(d, ball(p, [0.34, -0.01, -0.02], [0.045, 0.085, 0.06]), 0.02); // ear
  };
  const near = (p, c, r) => Math.exp(-((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) / (r * r));
  const skinColor = (q) => {
    const p = mirror(q);
    const red = clamp(near(p, [0.19, -0.06, 0.32], 0.1) * 0.75 + near(p, [0, -0.045, 0.45], 0.075) * 0.8 + near(p, [0.36, 0, 0], 0.08) * 0.5, 0, 1);
    const shade = 1 - 0.12 * near(p, [0.128, 0.055, 0.3], 0.085);
    return [mix(0.86, 0.8, red) * shade, mix(0.52, 0.25, red) * shade, mix(0.38, 0.17, red) * shade];
  };
  mesh(head, sculpt(face, [0, 0, 0], { detail: 80, color: skinColor }), m.skin);

  /* eyes */
  const eyes = [-1, 1].map((side) => {
    const socket = group(head, [side * 0.126, 0.052, 0.262]);
    const eye = group(socket);
    const cap = (r, theta, material) => {
      const o = mesh(eye, new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, theta), material, false);
      o.rotation.x = Math.PI / 2;
    };
    mesh(eye, new THREE.SphereGeometry(0.07, 28, 20), m.eye, false);
    cap(0.0712, 0.5, m.iris);
    cap(0.0722, 0.26, m.pupil);
    const glint = mesh(socket, new THREE.SphereGeometry(0.0085, 8, 8), m.glint, false);
    glint.position.set(-0.018, 0.022, 0.068);
    const upper = mesh(socket, new THREE.SphereGeometry(0.0775, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), m.lid);
    const lower = mesh(
      socket,
      new THREE.SphereGeometry(0.0765, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      m.lid
    );
    moving(upper);
    lower.rotation.x = 0.2; // cheeks pushed up by the smile
    upper.rotation.z = -side * 0.1;
    return { eye, upper };
  });

  /* eyebrows */
  const brows = [];
  for (const side of [-1, 1]) {
    const brow = group(head);
    mesh(
      brow,
      strands(
        330,
        () => {
          const t = random();
          const arch = 0.168 + Math.sin(t * Math.PI) * 0.03 - t * 0.022;
          const p = surfacePoint(face, [side * mix(0.045, 0.225, t), arch + spread(0.018), 0], [0, 0, 1], 0.6);
          const n = normalOf(face, p);
          return { p, n, flow: [side, 0.35 - t * 0.9 + spread(0.4), 0.45], len: 0.055 + random() * 0.035 };
        },
        { width: 0.012, segs: 3, droop: 0.2, dark: 0.92 }
      ),
      m.fur,
      false
    );
    brows.push(brow);
  }

  /* mouth, beard and moustache */
  const mouth = group(head);
  const half = Math.PI / 2;
  const inside = mesh(mouth, new THREE.SphereGeometry(0.09, 28, 14, 0, Math.PI * 2, half, half), m.mouth, false);
  inside.scale.z = 0.5;
  const teeth = mesh(mouth, new THREE.CapsuleGeometry(0.014, 0.115, 6, 14), m.eye, false);
  teeth.rotation.z = half;
  teeth.position.set(0, -0.012, 0.038);
  const lip = mesh(mouth, new THREE.TorusGeometry(0.086, 0.014, 10, 30, Math.PI), m.lip, false);
  lip.rotation.z = Math.PI;
  lip.position.z = 0.022;

  const beard = group(head);
  const beardShape = (q) => {
    const p = mirror(q);
    let d = ball(p, [0, -0.36, 0.2], [0.33, 0.24, 0.19]);
    d = join(d, ball(p, [0, -0.58, 0.25], [0.2, 0.24, 0.13]), 0.14);
    d = join(d, rod(p, [0.315, 0.12, 0.02], [0.27, -0.24, 0.13], 0.055, 0.12), 0.1);
    d = carve(d, ball(p, [0, -0.18, 0.42], [0.15, 0.115, 0.14]), 0.035);
    // locks of hair
    return d + 0.017 * Math.sin(p[0] * 34 + Math.sin(p[1] * 13) * 1.6);
  };
  const beardCentre = [0, -0.36, 0.16];
  mesh(beard, sculpt(beardShape, beardCentre, { detail: 56 }), m.furBase);
  const hairOn = (shape, centre, flow, len, keep = () => true) => () => {
    const dir = unit([spread(1), spread(1), spread(1)]);
    const p = surfacePoint(shape, centre, dir);
    if (!keep(p)) return null;
    const n = normalOf(shape, p);
    const f = flow(p);
    return { p, n, flow: add(add(f, n, -dot(f, n)), n, 0.12), len: len(p) * (0.7 + random() * 0.6) };
  };
  mesh(
    beard,
    strands(
      4600,
      hairOn(
        beardShape,
        beardCentre,
        (p) => [-p[0] * 0.9 * smooth(-0.25, -0.6, p[1]) + spread(0.18), -1, spread(0.1)],
        (p) => mix(0.13, 0.25, smooth(-0.1, -0.6, p[1])),
        (p) => p[2] > -0.05
      ),
      { width: 0.0145, segs: 4, wave: 0.2, droop: 0.3, shape: beardShape, lift: 0.022, dark: 0.68 }
    ),
    m.fur,
    false
  );
  for (const side of [-1, 1]) {
    const lobe = (p) => {
      let d = rod(p, [side * 0.025, -0.115, 0.405], [side * 0.13, -0.165, 0.385], 0.045, 0.052);
      d = join(d, rod(p, [side * 0.13, -0.165, 0.385], [side * 0.245, -0.175, 0.3], 0.05, 0.03), 0.05);
      d = join(d, rod(p, [side * 0.245, -0.175, 0.3], [side * 0.31, -0.125, 0.25], 0.028, 0.008), 0.03);
      return d;
    };
    const centre = [side * 0.13, -0.16, 0.375];
    mesh(head, sculpt(lobe, centre, { detail: 24 }), m.furBase);
    mesh(
      head,
      strands(
        850,
        hairOn(lobe, centre, (p) => {
          const t = Math.abs(p[0]);
          return [side, mix(-0.75, 0.8, smooth(0.05, 0.3, t)) + spread(0.15), -t * 2.2];
        }, () => 0.12),
        { width: 0.0135, segs: 4, shape: lobe, lift: 0.012, wave: 0.08, dark: 0.66 }
      ),
      m.fur,
      false
    );
  }

  /* hat: the floppy end is reshaped every frame so it swings */
  const hat = group(head, [0, 0.245, -0.03]);
  hat.rotation.set(-0.16, 0, 0.06);
  trim(hat, (a) => [Math.sin(a) * 0.315, 0.03, Math.cos(a) * 0.325], [0, 0.03, 0], 0.07, 3000, 0.08);
  const HU = 36;
  const HV = 40;
  const hatGeometry = new THREE.PlaneGeometry(1, 1, HV, HU);
  moving(mesh(hat, hatGeometry, m.velvet)).frustumCulled = false;
  const pom = group(hat);
  mesh(pom, new THREE.SphereGeometry(0.075, 20, 16), m.furBase);
  mesh(
    pom,
    strands(
      1500,
      () => {
        const n = unit([spread(1), spread(1), spread(1)]);
        return { p: add([0, 0, 0], n, 0.07), n, flow: add(n, [spread(0.4), spread(0.4), spread(0.4)]), len: 0.045 + random() * 0.03 };
      },
      { width: 0.0125, segs: 2, droop: 0.5, wave: 0.3, dark: 0.76 }
    ),
    m.fur,
    false
  );
  const line = new THREE.CatmullRomCurve3(Array.from({ length: 6 }, () => new THREE.Vector3()));
  const shapeHat = (sx, sy) => {
    const pts = [
      [0, 0.02, 0], [-0.01, 0.2, -0.01], [-0.07, 0.38, -0.02],
      [-0.25 + sx * 0.3, 0.47 + sy * 0.2, 0], [-0.42 + sx * 0.7, 0.33 + sy * 0.7, 0.06], [-0.49 + sx, 0.12 + sy, 0.1],
    ];
    pts.forEach((p, i) => line.points[i].set(...p));
    const frames = line.computeFrenetFrames(HU, false);
    const position = hatGeometry.attributes.position;
    const c = new THREE.Vector3();
    for (let i = 0; i <= HU; i++) {
      const t = i / HU;
      line.getPoint(t, c);
      const r = mix(0.335, 0.045, Math.min(1, t * 1.12) ** 0.85);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      for (let j = 0; j <= HV; j++) {
        const w = (j / HV) * Math.PI * 2;
        const fold = 1 + 0.055 * Math.sin(t * 30 + Math.sin(w) * 2) * smooth(0.12, 0.4, t);
        const x = Math.cos(w) * r * fold;
        const y = Math.sin(w) * r * fold;
        position.setXYZ(i * (HV + 1) + j, c.x + N.x * x + B.x * y, c.y + N.y * x + B.y * y, c.z + N.z * x + B.z * y);
      }
    }
    position.needsUpdate = true;
    hatGeometry.computeVertexNormals();
    pom.position.copy(line.points[5]);
  };
  shapeHat(0, 0);
  merge(root);

  return { root, fist, head, eyes, brows, mouth, beard, holding, waving, legs, shapeHat };
};

/* ---------- animation ---------- */
// The centre point of the view is his fist on the rope.
export const createSanta = (canvas, view) => {
  const stage = createStage(canvas, view, { target: [-0.6, -1.6, 0], reach: 2.4 });
  const materials = makeMaterials();
  stage.prepare(materials);

  const s = buildSanta(materials);
  stage.scene.add(s.root);

  const state = { excite: 0, yaw: 0, headX: 0, headY: 0, tipX: 0, tipY: 0, tipVX: 0, tipVY: 0, legs: 0, step: 0, blink: 2 };

  return {
    resize: stage.resize,
    // vx, vy: his speed in px/s. look: where the cursor is, -1..1 each way.
    update({ dt, time, vx, vy, dragging, look, calm }) {
      const ease = (rate) => 1 - Math.exp(-dt * rate);
      state.excite += ((dragging ? 1 : 0) - state.excite) * ease(9);
      const { excite } = state;
      const idle = calm ? 0 : 1;

      // body turns with the movement and drifts a little on the rope
      const yaw = clamp(vx * 0.0011, -0.7, 0.7) + Math.sin(time * 0.6) * 0.16 * idle - 0.08;
      state.yaw += (yaw - state.yaw) * ease(5);
      s.root.rotation.set(0, state.yaw, 0.13);

      // head and eyes follow the cursor
      state.headX += (look.x * 0.5 - state.headX) * ease(5);
      state.headY += (look.y * 0.3 - state.headY) * ease(5);
      s.head.rotation.set(state.headY + Math.sin(time * 1.3) * 0.025 * idle, state.headX - state.yaw * 0.6, -0.06 + Math.sin(time * 0.9) * 0.04 * idle);
      state.blink -= dt;
      if (state.blink < -0.16) state.blink = 1.8 + Math.random() * 3;
      const shut = state.blink < 0 ? Math.sin((-state.blink / 0.16) * Math.PI) : 0;
      s.eyes.forEach(({ eye, upper }) => {
        eye.rotation.set(look.y * 0.22, look.x * 0.4, 0);
        upper.rotation.x = mix(mix(-0.38, -0.62, excite), 0.4, shut);
      });
      s.brows.forEach((brow) => (brow.position.y = excite * 0.028));

      // a smile that turns into "whoa!" while he is dragged
      s.mouth.scale.set(mix(1, 0.62, excite), mix(0.9, 1.1, excite), 1);
      s.mouth.position.set(0, mix(-0.178, -0.18, excite), 0.345);
      s.beard.position.y = -excite * 0.035;
      s.beard.rotation.x = clamp(vy * 0.0002, -0.15, 0.15);

      // legs trail behind and kick, faster while he is dragged
      state.step += dt * mix(2, 11, excite) * idle;
      state.legs += (clamp(-vx * 0.0011, -0.6, 0.6) - state.legs) * ease(7);
      s.legs.forEach(({ hip, knee, foot }, i) => {
        const swing = Math.sin(state.step + i * Math.PI);
        hip.rotation.x = -0.12 + swing * mix(0.13, 0.5, excite);
        hip.rotation.z = state.legs + (i ? 0.06 : -0.06);
        knee.rotation.x = 0.28 - swing * mix(0.12, 0.4, excite);
        foot.rotation.x = 0.12 + swing * 0.1;
      });

      // friendly wave, or flailing when he is pulled around
      const wave = Math.sin(time * mix(4.2, 13, excite)) * idle;
      s.waving.upper.rotation.z = -0.05 + wave * mix(0.04, 0.22, excite) - excite * 0.15;
      s.waving.lower.rotation.z = wave * mix(0.24, 0.35, excite);

      // the tip of the hat swings on its own spring
      const targetX = clamp(-vx * 0.0006, -0.35, 0.45);
      const targetY = clamp(vy * 0.0006, -0.12, 0.4);
      for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) {
        const h = Math.min(left, 0.008);
        state.tipVX += ((targetX - state.tipX) * 80 - state.tipVX * 5) * h;
        state.tipVY += ((targetY - state.tipY) * 80 - state.tipVY * 5) * h;
        state.tipX += state.tipVX * h;
        state.tipY += state.tipVY * h;
      }
      s.shapeHat(state.tipX, state.tipY);

      stage.render();
    },
  };
};
