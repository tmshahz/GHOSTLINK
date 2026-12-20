/**
 * Review page for the model kit. Served at /src/game/render/models/preview.html
 */
import * as THREE from 'three';
import {
  CHARACTER_KINDS,
  HELD_ITEMS,
  POSE_NAMES,
  PROP_KINDS,
  createCharacter,
  createProp,
  type CharacterKind,
  type CharacterRig,
  type HeldItem,
  type PoseName,
  type PropKind,
} from './index';
import { countTriangles } from './cache';

type Mode = 'character' | 'lineup' | 'props' | 'prop' | 'feed';

const view = document.getElementById('view')!;
const stats = document.getElementById('stats')!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.72;
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070a);
scene.fog = new THREE.Fog(0x0b1016, 28, 70);

scene.add(new THREE.HemisphereLight(0x3d5574, 0x0d1116, 1.15));
scene.add(new THREE.AmbientLight(0x1a2532, 0.35));
const moon = new THREE.DirectionalLight(0x9db4e0, 0.9);
moon.position.set(-8, 14, 6);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.left = -16;
moon.shadow.camera.right = 16;
moon.shadow.camera.top = 16;
moon.shadow.camera.bottom = -16;
moon.shadow.bias = -0.0008;
scene.add(moon);
const fill = new THREE.DirectionalLight(0x8aa0b8, 0.55);
fill.position.set(5, 7, 9);
scene.add(fill);

const lamp = new THREE.SpotLight(0xffe2b0, 28, 16, 0.55, 0.45, 1.4);
lamp.position.set(3.2, 4.2, 2.4);
lamp.castShadow = true;
const lampTarget = new THREE.Object3D();
scene.add(lamp, lampTarget);
lamp.target = lampTarget;

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(18, 40),
  new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.92, metalness: 0.04 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(16, 16, 0x1c2830, 0x12181e);
grid.position.y = 0.002;
scene.add(grid);

const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 80);
const orbit = { theta: 0.85, phi: 1.15, dist: 4.2, tx: 0, ty: 1.0, tz: 0 };

let mode: Mode = 'character';
let kind: CharacterKind = 'operative';
let pose: PoseName = 'idle';
let held: HeldItem = 'tranq-pistol';
let propKind: PropKind = 'car';
let variant = 0;
let speed = 0.45;
let spin = true;

let rig: CharacterRig | null = null;
const lineup: CharacterRig[] = [];
let propObj: THREE.Group | null = null;
const propGrid: THREE.Group[] = [];

function clearLineup() {
  for (const r of lineup) {
    scene.remove(r.root);
    r.dispose();
  }
  lineup.length = 0;
}
function clearProps() {
  if (propObj) {
    scene.remove(propObj);
    (propObj.userData.dispose as (() => void) | undefined)?.();
    propObj = null;
  }
  for (const p of propGrid) {
    scene.remove(p);
    (p.userData.dispose as (() => void) | undefined)?.();
  }
  propGrid.length = 0;
}
function clearRig() {
  if (!rig) return;
  scene.remove(rig.root);
  rig.dispose();
  rig = null;
}

function showCharacter() {
  clearRig();
  clearLineup();
  clearProps();
  rig = createCharacter(kind);
  rig.hold(held);
  scene.add(rig.root);
  orbit.tx = 0;
  orbit.ty = 1.0;
  orbit.tz = 0;
  orbit.dist = 3.6;
  lampTarget.position.set(0, 1, 0);
}

function showLineup() {
  clearRig();
  clearLineup();
  clearProps();
  CHARACTER_KINDS.forEach((k, i) => {
    const r = createCharacter(k);
    r.root.position.z = (i - 2) * 1.45;
    r.pose('idle', 0, 0);
    if (k === 'operative') r.hold('tranq-pistol');
    scene.add(r.root);
    lineup.push(r);
  });
  orbit.tx = 0;
  orbit.ty = 1.0;
  orbit.tz = 0;
  orbit.dist = 6.4;
  orbit.theta = 0.15;
}

function showProp() {
  clearRig();
  clearLineup();
  clearProps();
  propObj = createProp(propKind, { variant });
  scene.add(propObj);
  const box = new THREE.Box3().setFromObject(propObj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  orbit.tx = center.x;
  orbit.ty = center.y;
  orbit.tz = center.z;
  orbit.dist = Math.max(2.2, size.length() * 1.8);
  lampTarget.position.copy(center);
}

function showPropGrid() {
  clearRig();
  clearLineup();
  clearProps();
  const cols = 8;
  PROP_KINDS.forEach((k, i) => {
    const p = createProp(k, { variant });
    const c = i % cols;
    const r = Math.floor(i / cols);
    p.position.set((c - (cols - 1) / 2) * 2.6, 0, (r - 2) * 2.8);
    scene.add(p);
    propGrid.push(p);
  });
  orbit.tx = 0;
  orbit.ty = 1.4;
  orbit.tz = 0;
  orbit.dist = 14;
  orbit.theta = 0.55;
  orbit.phi = 1.12;
}

function setMode(next: Mode) {
  mode = next;
  if (mode === 'character' || mode === 'feed') showCharacter();
  else if (mode === 'lineup') showLineup();
  else if (mode === 'props') showPropGrid();
  paint();
}

function buttons(id: string, labels: string[], current: () => string, pick: (v: string) => void) {
  const el = document.getElementById(id)!;
  el.innerHTML = '';
  for (const label of labels) {
    const b = document.createElement('button');
    b.textContent = label;
    b.dataset.v = label;
    b.addEventListener('click', () => {
      pick(label);
      paint();
    });
    el.appendChild(b);
  }
  void current;
}

function paint() {
  const mark = (id: string, value: string) => {
    document.querySelectorAll(`#${id} button`).forEach((b) => {
      (b as HTMLButtonElement).classList.toggle('on', (b as HTMLButtonElement).dataset.v === value);
    });
  };
  mark('modes', mode);
  mark('kinds', kind);
  mark('poses', pose);
  mark('items', held);
  mark('props', propKind);
  if (mode === 'prop') {
    document.querySelectorAll('#modes button').forEach((b) => {
      (b as HTMLButtonElement).classList.toggle('on', (b as HTMLButtonElement).dataset.v === 'props');
    });
  }
}

buttons('modes', ['character', 'lineup', 'feed', 'props'], () => mode, (v) => setMode(v as Mode));
buttons('kinds', [...CHARACTER_KINDS], () => kind, (v) => {
  kind = v as CharacterKind;
  if (kind === 'prisoner') held = 'none';
  else if (held === 'none') held = 'tranq-pistol';
  if (mode === 'character' || mode === 'feed') showCharacter();
});
buttons('poses', [...POSE_NAMES], () => pose, (v) => {
  pose = v as PoseName;
});
buttons('items', [...HELD_ITEMS], () => held, (v) => {
  held = v as HeldItem;
  rig?.hold(held);
});
buttons('props', [...PROP_KINDS], () => propKind, (v) => {
  propKind = v as PropKind;
  mode = 'prop';
  showProp();
  paint();
});

document.getElementById('speed')!.addEventListener('input', (e) => {
  speed = Number((e.target as HTMLInputElement).value);
});
document.getElementById('spin')!.addEventListener('change', (e) => {
  spin = (e.target as HTMLInputElement).checked;
});
document.getElementById('variant')!.addEventListener('input', (e) => {
  variant = Number((e.target as HTMLInputElement).value);
  if (propObj) showProp();
  else if (propGrid.length) showPropGrid();
});

let drag = false;
let lx = 0;
let ly = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  drag = true;
  lx = e.clientX;
  ly = e.clientY;
});
window.addEventListener('pointerup', () => {
  drag = false;
});
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  orbit.theta -= (e.clientX - lx) * 0.008;
  orbit.phi = Math.max(0.2, Math.min(1.5, orbit.phi + (e.clientY - ly) * 0.008));
  lx = e.clientX;
  ly = e.clientY;
});
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    orbit.dist = Math.max(1.2, Math.min(28, orbit.dist + e.deltaY * 0.01));
  },
  { passive: true },
);

function resize() {
  const w = view.clientWidth;
  const h = view.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let poseT = 0;

function frame() {
  const dt = clock.getDelta();
  poseT += dt;
  if (spin) orbit.theta += dt * 0.35;

  if (mode === 'feed') {
    camera.fov = 28;
    orbit.dist = 2.4;
  } else {
    camera.fov = 42;
  }
  camera.updateProjectionMatrix();

  if (rig) {
    rig.pose(pose, poseT, speed);
    rig.hold(held);
    orbit.ty += (Math.max(0.28, rig.eyeHeight * 0.72) - orbit.ty) * Math.min(1, dt * 6);
  }
  for (const r of lineup) r.pose('idle', poseT, 0);

  const cp = Math.cos(orbit.phi);
  camera.position.set(
    orbit.tx + orbit.dist * Math.sin(orbit.phi) * Math.cos(orbit.theta),
    orbit.ty + orbit.dist * cp,
    orbit.tz + orbit.dist * Math.sin(orbit.phi) * Math.sin(orbit.theta),
  );
  camera.lookAt(orbit.tx, orbit.ty, orbit.tz);

  renderer.render(scene, camera);

  let tris = 0;
  let label: string = mode;
  if (rig) {
    tris = countTriangles(rig.root);
    label = `${kind} · ${pose} · ${held} · ${tris} tris · eye ${rig.eyeHeight.toFixed(2)} m`;
  } else if (lineup.length) {
    tris = lineup.reduce((n, r) => n + countTriangles(r.root), 0);
    label = `lineup · ${tris} tris total`;
  } else if (propObj) {
    tris = countTriangles(propObj);
    label = `${propKind} · variant ${variant} · ${tris} tris`;
  } else if (propGrid.length) {
    tris = propGrid.reduce((n, p) => n + countTriangles(p), 0);
    label = `prop grid · ${propGrid.length} props · ${tris} tris`;
  }
  stats.textContent = label;
  requestAnimationFrame(frame);
}

setMode('character');
requestAnimationFrame(frame);
