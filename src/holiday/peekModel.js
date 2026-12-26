// The 3D Santa behind the login box. y = 0 is the top edge of the box.
// It runs inside santaWorker.js.
import * as THREE from 'three';
import { clamp, createStage, makeMaterials, mix } from './sculpt';
import { buildSanta } from './santaModel';

const vec = (p) => new THREE.Vector3(...p);
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// Returns a function that bends an arm so its wrist reaches `target`, with the
// elbow pointing towards `pole`. `rest` is the arm as it was built.
const makeReach = (arm, rest) => {
  const shoulder = vec(rest.shoulder);
  const upper = vec(rest.elbow).sub(shoulder);
  const lower = vec(rest.wrist).sub(vec(rest.elbow));
  const a = upper.length();
  const b = lower.length();
  upper.normalize();
  lower.normalize();
  return (target, pole) => {
    const way = vec(target).sub(shoulder);
    const distance = Math.min(way.length(), (a + b) * 0.999);
    way.normalize();
    const out = vec(pole);
    out.addScaledVector(way, -out.dot(way)).normalize();
    const along = (a * a + distance * distance - b * b) / (2 * distance);
    const elbow = way
      .clone()
      .multiplyScalar(along)
      .addScaledVector(out, Math.sqrt(Math.max(a * a - along * along, 0)));
    const forearm = way.multiplyScalar(distance).sub(elbow).normalize();
    arm.upper.quaternion.setFromUnitVectors(upper, elbow.normalize());
    arm.lower.quaternion.setFromUnitVectors(
      lower,
      forearm.applyQuaternion(arm.upper.quaternion.clone().invert())
    );
  };
};

export const createPeek = (canvas, view) => {
  const stage = createStage(canvas, view, { target: [0, 0.8, 0], reach: 2.2 });
  const materials = makeMaterials();
  stage.prepare(materials);

  const s = buildSanta(materials, { driving: true });
  s.legs.forEach(({ hip }) => (hip.visible = false));
  const holding = makeReach(s.holding, {
    shoulder: [0.42, 0.5, 0], elbow: [0.66, 0.1, 0.24], wrist: [0.42, 0.14, 0.68],
  });
  const waving = makeReach(s.waving, {
    shoulder: [-0.42, 0.5, 0], elbow: [-0.86, 0.3, 0.12], wrist: [-1.08, 0.74, 0.3],
  });
  // A second open glove, swapped in for his fist when he covers his eyes.
  const openHand = new THREE.Group();
  s.waving.hand.children
    .filter((o) => o.material === materials.glove)
    .forEach((o) => openHand.add(o.clone()));
  openHand.scale.x = -1;
  s.holding.hand.add(openHand);
  stage.scene.add(s.root);

  // Stands in for the box on the page: invisible, but hides what is behind it.
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(8, 4, 0.1),
    new THREE.MeshBasicMaterial({ colorWrite: false })
  );
  box.position.set(0, -2, 0.7);
  box.renderOrder = -1;
  stage.scene.add(box);

  const state = { hide: 0, busy: 0, x: 0, y: 0, blink: 2 };

  return {
    resize: stage.resize,
    // look: where he looks, -1..1 each way. typing: someone is in a text field.
    // secret: someone is in a password field.
    update({ dt, time, look, typing, secret, calm }) {
      const ease = (rate) => (calm ? 1 : 1 - Math.exp(-dt * rate));
      const t = calm ? 0 : time;
      state.hide += ((secret ? 1 : 0) - state.hide) * ease(8);
      state.busy += ((typing ? 1 : 0) - state.busy) * ease(5);
      state.x += (look.x - state.x) * ease(7);
      state.y += (look.y - state.y) * ease(7);
      const { hide, busy, x, y } = state;

      s.root.position.y = Math.sin(t * 1.5) * 0.012;
      s.root.rotation.set(busy * 0.07, x * 0.12 * (1 - hide), 0);
      s.head.rotation.set(
        mix(y * 0.32, 0.12, hide),
        x * 0.45 * (1 - hide),
        -0.05 + Math.sin(t * 0.9) * 0.035
      );

      // Waves, rests his hand a little lower while someone types, or hides his eyes.
      const wave = Math.sin(t * 4) * (1 - busy);
      waving(
        blend([-0.98 + wave * 0.13, mix(0.78, 0.6, busy), 0.35], [-0.2, 0.83, 0.6], hide),
        blend([-0.6, -1, 0.1], [-0.55, -1, 0.1], hide)
      );
      holding(blend([0.6, 0.18, 0.72], [0.2, 0.83, 0.6], hide), blend([1, 0.1, -0.1], [0.55, -1, 0.1], hide));
      openHand.visible = hide > 0.35;
      s.fist.visible = !openHand.visible;

      state.blink -= dt;
      if (state.blink < -0.16) state.blink = 2 + Math.random() * 3;
      const blink = state.blink < 0 && !calm ? Math.sin((-state.blink / 0.16) * Math.PI) : 0;
      s.eyes.forEach(({ eye, upper }) => {
        eye.rotation.set(y * 0.4, x * 0.4, 0);
        upper.rotation.x = mix(-0.38, 0.4, clamp(Math.max(blink, hide * 1.3), 0, 1));
      });
      s.mouth.scale.set(1, mix(0.9, 0.55, hide), 1);
      s.mouth.position.set(0, -0.178, 0.345);
      s.shapeHat(Math.sin(t * 1.2) * 0.02 - x * 0.04, 0);
      stage.render();
    },
  };
};
