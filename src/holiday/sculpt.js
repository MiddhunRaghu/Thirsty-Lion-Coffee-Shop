// Tools for sculpting and lighting the 3D characters. Everything is made in
// code, so there are no model files to download.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- small maths helpers ---------- */
let seed = 7;
export const resetRandom = () => (seed = 7);
export const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
export const spread = (amount) => (random() - 0.5) * 2 * amount;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const unit = (a) => {
  const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/* ---------- soft shapes (signed distances) that blend into each other ---------- */
export const ball = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0];
  const y = (p[1] - c[1]) / r[1];
  const z = (p[2] - c[2]) / r[2];
  const u = x / r[0];
  const v = y / r[1];
  const w = z / r[2];
  // Math.sqrt, because Math.hypot is many times slower and this runs millions of times.
  const k0 = Math.sqrt(x * x + y * y + z * z);
  const k1 = Math.sqrt(u * u + v * v + w * w);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
export const rod = (p, a, b, ra, rb = ra) => {
  const ab = add(b, a, -1);
  const ap = add(p, a, -1);
  const h = clamp(dot(ap, ab) / dot(ab, ab), 0, 1);
  return Math.hypot(ap[0] - ab[0] * h, ap[1] - ab[1] * h, ap[2] - ab[2] * h) - mix(ra, rb, h);
};
export const join = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
export const carve = (a, b, k) => -join(-a, b, k);
export const normalOf = (shape, [x, y, z]) => {
  const e = 0.004;
  const a = shape([x + e, y - e, z - e]);
  const b = shape([x - e, y - e, z + e]);
  const c = shape([x - e, y + e, z - e]);
  const d = shape([x + e, y + e, z + e]);
  return unit([a - b - c + d, -a - b + c + d, -a + b - c + d]);
};
// Walks in from outside until it touches the shape.
export const surfacePoint = (shape, centre, dir, reach = 1.4) => {
  let r = reach;
  for (let i = 0; i < 60 && r > 0.01; i++) {
    const d = shape(add(centre, dir, r));
    if (d < 0.0008) break;
    r -= d * 0.75;
  }
  return add(centre, dir, r);
};

/* ---------- geometry builders ---------- */
const toGeometry = ({ positions, normals, colors, index }) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  return g;
};
const gridIndex = (nu, nv) => {
  const index = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = a + nv + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return index;
};
export const sculpt = (shape, centre, { detail = 64, color } = {}) => {
  const positions = [];
  const normals = [];
  const colors = color ? [] : null;
  const uvs = [];
  for (let i = 0; i <= detail; i++) {
    const a = (i / detail) * Math.PI * 2;
    for (let j = 0; j <= detail; j++) {
      const b = (j / detail) * Math.PI;
      const dir = [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)];
      const p = surfacePoint(shape, centre, dir);
      positions.push(...p);
      normals.push(...normalOf(shape, p));
      uvs.push(i / detail, j / detail);
      if (color) colors.push(...color(p));
    }
  }
  const index = gridIndex(detail, detail);
  for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  const g = toGeometry({ positions, normals, colors, index });
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
};
// A sheet described by a function of (u, v), both 0..1.
export const sheet = (fn, nu, nv) => {
  const positions = [];
  const normals = [];
  const uvs = [];
  const e = 0.002;
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const u = i / nu;
      const v = j / nv;
      const du = add(fn(Math.min(u + e, 1), v), fn(Math.max(u - e, 0), v), -1);
      const dv = add(fn(u, v + e), fn(u, v - e), -1);
      positions.push(...fn(u, v));
      normals.push(...unit(cross(du, dv)));
      uvs.push(v, u);
    }
  }
  // Make both the faces and the normals point outwards.
  const index = gridIndex(nu, nv);
  const at = (list, i) => list.slice(i * 3, i * 3 + 3);
  let volume = 0;
  let agree = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [at(positions, index[i]), at(positions, index[i + 1]), at(positions, index[i + 2])];
    const facing = cross(add(b, a, -1), add(c, a, -1));
    volume += dot(a, facing);
    agree += dot(facing, at(normals, index[i]));
  }
  if (volume < 0) index.reverse();
  if (volume * agree < 0) normals.forEach((n, i) => (normals[i] = -n));
  const g = toGeometry({ positions, normals, index });
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
};
// Sleeve or trouser leg from a to b, rounded at the ends, with cloth folds.
export const limb = (a, b, ra, rb, folds = 0.014) => {
  const axis = unit(add(b, a, -1));
  const side = unit(cross(axis, Math.abs(axis[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1]));
  const front = cross(axis, side);
  return sheet(
    (u, v) => {
      const s = u * 1.3 - 0.15;
      const t = clamp(s, 0, 1);
      const over = s < 0 ? -s / 0.15 : s > 1 ? (s - 1) / 0.15 : 0;
      const round = Math.sqrt(Math.max(1 - over * over, 0.0004));
      const r0 = mix(ra, rb, t);
      const along = (s < 0 ? -1 : 1) * Math.sin((over * Math.PI) / 2) * r0 * 0.8;
      const w = v * Math.PI * 2;
      // folds bunch up near the joints and fade out in between
      const bunch = 0.25 + 0.75 * (Math.exp(-((t / 0.28) ** 2)) + Math.exp(-(((1 - t) / 0.3) ** 2)));
      const crease =
        (Math.sin(t * 17 + Math.sin(w + 1) * 2.6 + w) * 0.6 + Math.sin(t * 29 - Math.sin(w * 2) * 2.4 - w * 2) * 0.4) * bunch;
      const r = (r0 + crease * folds) * round;
      let p = add(a, add(b, a, -1), t);
      p = add(p, axis, along);
      p = add(p, side, Math.cos(w) * r);
      return add(p, front, Math.sin(w) * r);
    },
    28,
    22
  );
};

// Fur and hair: thousands of thin tapered strands.
// sample() gives { p: root, n: outward, flow: direction, len }.
export const strands = (count, sample, { width = 0.011, segs = 3, droop = 0, wave = 0, shape, lift = 0.02, dark = 0.6, tint }) => {
  const positions = [];
  const normals = [];
  const colors = [];
  const index = [];
  for (let i = 0; i < count; i++) {
    const s = sample();
    if (!s) continue;
    let p = s.p;
    let n = s.n;
    let dir = unit(s.flow);
    const bright = 0.88 + random() * 0.12;
    const phase = p[0] * 16 + Math.sin(p[1] * 11 + p[2] * 7) * 2;
    const [red, green, blue] = tint ? tint(p) : [1, 0.985, 0.965];
    const first = positions.length / 3;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const side = unit(cross(dir, n));
      const w = width * (1 - t * 0.82) * 0.5;
      positions.push(...add(p, side, w), ...add(p, side, -w));
      normals.push(...unit(add(n, side, 0.55)), ...unit(add(n, side, -0.55)));
      const c = mix(dark, 1, Math.sqrt(t)) * bright;
      colors.push(c * red, c * green, c * blue, c * red, c * green, c * blue);
      if (k < segs) {
        const v = first + k * 2;
        index.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      }
      dir = unit(add(add(dir, side, Math.cos(phase + t * 5) * wave), [0, -1, 0], droop / segs));
      p = add(p, dir, s.len / segs);
      if (shape) {
        n = normalOf(shape, p);
        p = add(p, n, lift * (0.35 + t) - shape(p));
      }
    }
  }
  return toGeometry({ positions, normals, colors, index });
};
// Fur on a ring (cuffs, hat brim, coat hem). ring(angle) gives the centre line.
export const furRing = (ring, centre, radius, count, len = 0.075) => {
  const at = (a, b) => {
    const c = ring(a);
    const tangent = unit(add(ring(a + 0.02), ring(a - 0.02), -1));
    let out = unit(add(c, centre, -1));
    out = unit(add(out, tangent, -dot(out, tangent)));
    const up = cross(tangent, out);
    const n = add(add([0, 0, 0], out, Math.cos(b)), up, Math.sin(b));
    return { p: add(c, n, radius), n };
  };
  const base = sheet((u, v) => at(-u * Math.PI * 2, v * Math.PI * 2).p, 40, 12);
  const fur = strands(
    count,
    () => {
      const { p, n } = at(random() * Math.PI * 2, spread(2.4));
      return {
        p: add(p, n, -0.01),
        n,
        flow: add(n, [spread(0.8), spread(0.8) - 0.25, spread(0.8)]),
        len: len * (0.45 + random() * 0.6),
      };
    },
    { width: 0.0125, segs: 2, droop: 0.7, wave: 0.35, dark: 0.76 }
  );
  return [base, fur];
};

/* ---------- textures ---------- */
// A bumpy weave (cloth) or grain (leather, skin) drawn on the fly.
export const grain = (kind) => {
  const size = 128;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const weave = kind === 'knit' ? Math.abs(Math.sin((x * Math.PI) / 8)) * 90 + Math.abs(Math.sin(((y + (x % 16 < 8 ? 4 : 0)) * Math.PI) / 8)) * 60 : 80;
    const v = weave + random() * 90;
    image.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  return t;
};

// The same settings everywhere mean fewer programs for the graphics card to
// prepare, which makes the characters appear sooner.
export const alike = (materials) => {
  Object.values(materials).forEach((material) => (material.side = THREE.DoubleSide));
  return materials;
};
export const makeMaterials = () => {
  const cloth = grain('cloth');
  const knit = grain('knit');
  return alike({
    velvet: new THREE.MeshPhysicalMaterial({
      color: 0x9c0a10, roughness: 0.85, bumpMap: cloth, bumpScale: 0.6,
      sheen: 0.6, sheenRoughness: 0.4, sheenColor: 0xd8453c,
    }),
    fur: new THREE.MeshStandardMaterial({
      color: 0xfffdf8, roughness: 0.9, vertexColors: true, emissive: 0xfff6ea, emissiveIntensity: 0.1,
    }),
    furBase: new THREE.MeshStandardMaterial({ color: 0xeeeae3, roughness: 1 }),
    skin: new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.52, sheen: 0.5, sheenRoughness: 0.5, sheenColor: 0xff9a80,
    }),
    lid: new THREE.MeshStandardMaterial({ color: 0xdf9f85, roughness: 0.6 }),
    leather: new THREE.MeshPhysicalMaterial({
      color: 0x15110f, roughness: 0.42, bumpMap: cloth, bumpScale: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3,
    }),
    glove: new THREE.MeshPhysicalMaterial({
      color: 0x073323, roughness: 0.95, bumpMap: knit, bumpScale: 1.2, sheen: 0.4, sheenColor: 0x2f7d5e,
    }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe0a83a, metalness: 1, roughness: 0.24 }),
    eye: new THREE.MeshPhysicalMaterial({ color: 0xf4efe9, roughness: 0.2, clearcoat: 1 }),
    iris: new THREE.MeshPhysicalMaterial({ color: 0x3f7fb5, roughness: 0.25, clearcoat: 1 }),
    pupil: new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.1, clearcoat: 1 }),
    glint: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x4a1210, roughness: 0.7 }),
    lip: new THREE.MeshPhysicalMaterial({ color: 0xc0675a, roughness: 0.4 }),
    rope: new THREE.MeshStandardMaterial({ color: 0xb98a4e, roughness: 0.95 }),
  });
};

/* ---------- assembling ---------- */
export const mesh = (parent, geometry, material, casts = true) => {
  const o = new THREE.Mesh(geometry, material);
  o.castShadow = casts;
  o.receiveShadow = true;
  parent.add(o);
  return o;
};
export const group = (parent, at = [0, 0, 0]) => {
  const g = new THREE.Group();
  g.position.set(...at);
  parent.add(g);
  return g;
};

// Marks a mesh that is animated on its own, so merge() leaves it alone.
export const moving = (o) => {
  o.userData.moving = true;
  return o;
};
// Joins meshes that never move against each other, because drawing a few big
// meshes is much faster than many small ones. With deep = true the groups
// inside are joined as well, except those in `keep`.
export const merge = (node, { deep = false, keep = [] } = {}) => {
  node.updateMatrixWorld(true);
  const toNode = node.matrixWorld.clone().invert();
  const found = new Map();
  const collect = (parent) => {
    [...parent.children].forEach((child) => {
      if (child.isMesh && !child.userData.moving) {
        const key = `${child.material.uuid} ${child.castShadow}`;
        if (!found.has(key)) found.set(key, []);
        found.get(key).push(child);
      } else if (child.isGroup && !keep.includes(child)) {
        if (deep) collect(child);
        else merge(child, { keep });
      }
    });
  };
  collect(node);
  found.forEach((parts) => {
    if (parts.length < 2 && parts[0].parent === node) return;
    const { material, castShadow } = parts[0];
    const geometries = parts.map((part) => {
      const g = part.geometry.clone();
      if (!material.bumpMap) g.deleteAttribute('uv');
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      const matrix = toNode.clone().multiply(part.matrixWorld);
      g.applyMatrix4(matrix);
      if (matrix.determinant() < 0) g.index.array.reverse(); // mirrored
      part.removeFromParent();
      return g;
    });
    mesh(node, mergeGeometries(geometries), material, castShadow);
  });
};

/* ---------- canvas, camera and lights ---------- */
// view: canvas width and height in px, x and y of the scene's centre point in
// it, and unit: how many px one unit of the model is.
// target and reach: the area that gets shadows.
export const createStage = (canvas, view, { target, reach }) => {
  resetRandom();
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.debug.checkShaderErrors = false; // the check is slow
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.34;
  pmrem.dispose();

  const distance = 13;
  const camera = new THREE.PerspectiveCamera(
    (2 * Math.atan(view.height / view.unit / 2 / distance) * 180) / Math.PI,
    view.width / view.height, 1, 30
  );
  camera.position.set(
    (view.width / 2 - view.x) / view.unit,
    -(view.height / 2 - view.y) / view.unit,
    distance
  );

  const key = new THREE.DirectionalLight(0xfff0dc, 2.9);
  key.position.set(target[0] - 4.4, target[1] + 6.1, 5);
  key.target.position.set(...target);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.03;
  key.shadow.bias = -0.0008;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 18 });
  const rim = new THREE.DirectionalLight(0xbfdcff, 2.2);
  rim.position.set(4, 2.5, -4);
  scene.add(key, key.target, rim);

  return {
    scene,
    render: () => renderer.render(scene, camera),
    resize({ scale, pixelRatio }) {
      renderer.setPixelRatio(Math.min(pixelRatio, 2));
      renderer.setSize(view.width * scale, view.height * scale, false);
    },
    // Lets the graphics card prepare materials while the shapes are built.
    prepare(materials) {
      const sample = new THREE.BoxGeometry(0.01, 0.01, 0.01);
      const boxes = new THREE.Group();
      Object.values(materials).forEach((material) => {
        const box = new THREE.Mesh(sample, material);
        box.receiveShadow = true;
        boxes.add(box);
      });
      scene.add(boxes);
      renderer.compile(scene, camera);
      scene.remove(boxes);
    },
  };
};
