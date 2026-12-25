/**
 * Kit items as held meshes (grip at origin, barrel / blade along +X) and as floor pickups.
 */
import * as THREE from 'three';
import type { HeldItem } from './index';
import {
  PALETTE,
  boxGeo,
  cylGeo,
  emissive,
  mesh,
  sphGeo,
  std,
} from './cache';

export type ItemPropKind =
  | 'item-tranq-pistol'
  | 'item-pistol'
  | 'item-knife'
  | 'item-knuckles'
  | 'item-binoculars'
  | 'item-noise-maker'
  | 'item-emp'
  | 'item-c4'
  | 'data-drive';

const dark = () => std('item-dark', 0x15191d, 0.42, 0.55);
const steel = () => std('item-steel', 0x4a535c, 0.38, 0.62);
const grip = () => std('item-grip', 0x1a1e22, 0.7, 0.15);
const olive = () => std('item-olive', 0x3c4a3a, 0.62, 0.28);
const brass = () => std('item-brass', 0x8a7340, 0.4, 0.55);

function pistol(tranq: boolean): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(boxGeo(), dark(), 0.22, 0.055, 0.038, 0.06, 0.02, 0);
  const slide = mesh(boxGeo(), steel(), 0.2, 0.028, 0.04, 0.07, 0.05, 0);
  const barrel = mesh(cylGeo(8), steel(), 0.018, 0.08, 0.018, 0.2, 0.028, 0);
  barrel.rotation.z = Math.PI / 2;
  const gripM = mesh(boxGeo(), grip(), 0.045, 0.11, 0.034, -0.02, -0.05, 0);
  gripM.rotation.z = 0.28;
  const guard = mesh(boxGeo(), dark(), 0.05, 0.012, 0.03, 0.02, -0.02, 0);
  const mag = mesh(boxGeo(), dark(), 0.03, 0.07, 0.028, -0.015, -0.08, 0);
  g.add(body, slide, barrel, gripM, guard, mag);
  if (tranq) {
    const tank = mesh(cylGeo(8), olive(), 0.022, 0.09, 0.022, 0.04, 0.078, 0);
    tank.rotation.z = Math.PI / 2;
    const tip = mesh(cylGeo(6), emissive('item-tranq-tip', PALETTE.ghost, 1.8), 0.012, 0.03, 0.012, 0.25, 0.028, 0);
    tip.rotation.z = Math.PI / 2;
    const stripe = mesh(boxGeo(), emissive('item-tranq-stripe', PALETTE.ghost, 1.1), 0.08, 0.008, 0.042, 0.06, 0.05, 0);
    g.add(tank, tip, stripe);
  } else {
    const sight = mesh(boxGeo(), dark(), 0.012, 0.018, 0.012, 0.15, 0.07, 0);
    const rear = mesh(boxGeo(), dark(), 0.02, 0.016, 0.028, -0.02, 0.068, 0);
    g.add(sight, rear);
  }
  return g;
}

function knife(): THREE.Group {
  const g = new THREE.Group();
  const handle = mesh(boxGeo(), grip(), 0.09, 0.028, 0.022, -0.02, 0, 0);
  const guard = mesh(boxGeo(), steel(), 0.012, 0.05, 0.018, 0.03, 0, 0);
  const blade = mesh(boxGeo(), steel(), 0.16, 0.022, 0.006, 0.12, 0.004, 0);
  const edge = mesh(boxGeo(), std('item-edge', 0x8a929a, 0.25, 0.8), 0.15, 0.006, 0.007, 0.12, -0.01, 0);
  g.add(handle, guard, blade, edge);
  return g;
}

function knuckles(): THREE.Group {
  const g = new THREE.Group();
  const bar = mesh(boxGeo(), steel(), 0.09, 0.018, 0.07, 0.02, 0.01, 0);
  for (let i = 0; i < 4; i++) {
    const ring = mesh(cylGeo(8), steel(), 0.028, 0.016, 0.028, 0.02, 0.028, -0.027 + i * 0.018);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  const palm = mesh(boxGeo(), grip(), 0.03, 0.02, 0.06, -0.03, 0, 0);
  g.add(bar, palm);
  return g;
}

function binoculars(): THREE.Group {
  const g = new THREE.Group();
  const bridge = mesh(boxGeo(), dark(), 0.04, 0.03, 0.08, 0, 0, 0);
  for (const z of [-0.045, 0.045]) {
    const tube = mesh(cylGeo(8), dark(), 0.055, 0.12, 0.055, 0.04, 0, z);
    tube.rotation.z = Math.PI / 2;
    const lens = mesh(cylGeo(8), glassLens(), 0.048, 0.012, 0.048, 0.1, 0, z);
    lens.rotation.z = Math.PI / 2;
    const eye = mesh(cylGeo(8), dark(), 0.04, 0.03, 0.04, -0.04, 0, z);
    eye.rotation.z = Math.PI / 2;
    g.add(tube, lens, eye);
  }
  g.add(bridge);
  return g;
}

function glassLens() {
  return std('item-lens', 0x1a3040, 0.08, 0.7, { emissive: 0x0a2030, emissiveIntensity: 0.4 });
}

function canister(kind: 'noise' | 'emp' | 'c4'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'c4') {
    const brick = mesh(boxGeo(), std('item-c4', 0x3a3f34, 0.7, 0.1), 0.16, 0.05, 0.1, 0.02, 0, 0);
    const wrap = mesh(boxGeo(), std('item-c4-tape', 0x2a2e28, 0.8, 0.05), 0.17, 0.018, 0.104, 0.02, 0.02, 0);
    const led = mesh(boxGeo(), emissive('item-c4-led', PALETTE.hostile, 1.6), 0.02, 0.012, 0.02, 0.08, 0.03, 0.03);
    const wire = mesh(cylGeo(6), dark(), 0.008, 0.08, 0.008, -0.06, 0.04, 0);
    g.add(brick, wrap, led, wire);
    return g;
  }
  const body = mesh(cylGeo(10), kind === 'emp' ? dark() : olive(), 0.07, 0.12, 0.07, 0.02, 0, 0);
  body.rotation.z = Math.PI / 2;
  const band = mesh(
    cylGeo(10),
    kind === 'emp' ? emissive('item-emp-band', PALETTE.ghost, 1.6) : emissive('item-noise-band', PALETTE.amber, 1.3),
    0.074,
    0.018,
    0.074,
    0.02,
    0,
    0,
  );
  band.rotation.z = Math.PI / 2;
  const cap = mesh(cylGeo(8), steel(), 0.04, 0.02, 0.04, 0.09, 0, 0);
  cap.rotation.z = Math.PI / 2;
  g.add(body, band, cap);
  if (kind === 'emp') {
    const core = mesh(sphGeo(8, 6), emissive('item-emp-core', PALETTE.ghost, 2.0), 0.04, 0.04, 0.04, 0.02, 0.05, 0);
    g.add(core);
  }
  return g;
}

function phone(): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(boxGeo(), dark(), 0.012, 0.13, 0.07, 0.02, 0.02, 0);
  const screen = mesh(boxGeo(), emissive('item-phone', PALETTE.ghost, 2.1), 0.004, 0.11, 0.058, 0.028, 0.02, 0);
  g.add(body, screen);
  return g;
}

function flashlight(): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(cylGeo(8), dark(), 0.04, 0.14, 0.04, 0.04, 0, 0);
  body.rotation.z = Math.PI / 2;
  const head = mesh(cylGeo(8), steel(), 0.05, 0.03, 0.05, 0.12, 0, 0);
  head.rotation.z = Math.PI / 2;
  const lens = mesh(cylGeo(8), emissive('item-torch', 0xe8f1ff, 1.4), 0.04, 0.01, 0.04, 0.138, 0, 0);
  lens.rotation.z = Math.PI / 2;
  g.add(body, head, lens);
  return g;
}

function dataDrive(): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(boxGeo(), dark(), 0.12, 0.03, 0.08, 0, 0.02, 0);
  const plate = mesh(boxGeo(), steel(), 0.1, 0.008, 0.06, 0, 0.038, 0);
  const led = mesh(boxGeo(), emissive('item-drive', PALETTE.ghost, 2.0), 0.02, 0.01, 0.02, 0.04, 0.04, 0.02);
  const port = mesh(boxGeo(), brass(), 0.03, 0.012, 0.02, -0.06, 0.02, 0);
  g.add(body, plate, led, port);
  return g;
}

const HELD: Record<Exclude<HeldItem, 'none'>, () => THREE.Group> = {
  smoke: () => canister('noise'),
  'tranq-pistol': () => pistol(true),
  pistol: () => pistol(false),
  knife,
  knuckles,
  binoculars,
  'noise-maker': () => canister('noise'),
  emp: () => canister('emp'),
  c4: () => canister('c4'),
  phone,
  flashlight,
};

export function createHeldItem(item: HeldItem): THREE.Group | null {
  if (item === 'none') return null;
  // Worn items (goggles) are equipped but never held.
  const g = HELD[item]?.();
  if (!g) return null;
  g.name = `held:${item}`;
  return g;
}

export function createItemProp(kind: ItemPropKind): THREE.Group {
  let inner: THREE.Group;
  switch (kind) {
    case 'item-tranq-pistol':
      inner = pistol(true);
      break;
    case 'item-pistol':
      inner = pistol(false);
      break;
    case 'item-knife':
      inner = knife();
      break;
    case 'item-knuckles':
      inner = knuckles();
      break;
    case 'item-binoculars':
      inner = binoculars();
      break;
    case 'item-noise-maker':
      inner = canister('noise');
      break;
    case 'item-emp':
      inner = canister('emp');
      break;
    case 'item-c4':
      inner = canister('c4');
      break;
    case 'data-drive':
      inner = dataDrive();
      break;
  }
  inner.position.y = 0.06;
  inner.rotation.y = 0.4;
  const g = new THREE.Group();
  g.add(inner);
  g.name = kind;
  return g;
}

export function isItemProp(kind: string): kind is ItemPropKind {
  return kind.startsWith('item-') || kind === 'data-drive';
}
