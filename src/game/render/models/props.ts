/**
 * Estate prop kit. Origin on the floor, centred. width/depth/height scale the default size.
 */
import * as THREE from 'three';
import type { PropKind } from './index';
import {
  PALETTE,
  collectDispose,
  emissive,
  glass,
  mergeStamps,
  stampBox,
  stampCyl,
  stampSph,
  std,
  type Stamp,
} from './cache';
import { createItemProp, isItemProp } from './items';
import { applyMap, chainTexture, concreteTexture, fabricTexture, metalTexture, woodTexture } from './textures';

interface Built {
  group: THREE.Group;
  owned: THREE.BufferGeometry[];
  defW: number;
  defD: number;
  defH: number;
}

const metal = () => {
  const m = std('pr-metal', PALETTE.metal, 0.42, 0.55);
  applyMap(m, metalTexture('pr', PALETTE.metal));
  return m;
};
const metalDark = () => std('pr-metal-d', PALETTE.metalDark, 0.48, 0.5);
const wood = () => {
  const m = std('pr-wood', PALETTE.wood, 0.78, 0.06);
  applyMap(m, woodTexture('pr', PALETTE.wood));
  return m;
};
const crateM = () => {
  const m = std('pr-crate', PALETTE.crate, 0.84, 0.05);
  applyMap(m, woodTexture('crate', PALETTE.crate));
  return m;
};
const concrete = () => {
  const m = std('pr-conc', PALETTE.concrete, 0.9, 0.04);
  applyMap(m, concreteTexture('pr', PALETTE.concrete));
  return m;
};
const rubber = () => std('pr-rubber', PALETTE.rubber, 0.75, 0.1);
const foliage = () => {
  const m = std('pr-leaf', PALETTE.foliage, 0.88, 0.02);
  applyMap(m, fabricTexture('leaf', PALETTE.foliage));
  return m;
};
const paint = (key: string, color: number) => std(key, color, 0.55, 0.25);

function finish(stamps: Stamp[], defW: number, defD: number, defH: number, extra?: THREE.Object3D[]): Built {
  const owned: THREE.BufferGeometry[] = [];
  const group = mergeStamps(stamps, owned);
  if (extra) for (const o of extra) group.add(o);
  return { group, owned, defW, defD, defH };
}

function crate(variant: number): Built {
  const m = crateM();
  const band = metalDark();
  const s: Stamp[] = [
    stampBox(m, 1, 1, 1, 0, 0.5, 0),
    stampBox(band, 1.02, 0.06, 1.02, 0, 0.18, 0),
    stampBox(band, 1.02, 0.06, 1.02, 0, 0.82, 0),
    stampBox(m, 0.92, 0.04, 0.08, 0, 0.98, 0),
  ];
  if (variant % 2 === 1) s.push(stampBox(std('crate-mark', 0x7c6a3a, 0.7, 0.1), 0.3, 0.12, 0.02, 0, 0.55, 0.51));
  return finish(s, 1, 1, 1);
}

function crateStack(): Built {
  const a = crate(0);
  const b = crate(1);
  b.group.position.set(0.08, 1.0, -0.06);
  b.group.rotation.y = 0.12;
  const c = crate(0);
  c.group.scale.setScalar(0.85);
  c.group.position.set(-0.12, 2.0, 0.05);
  a.group.add(b.group, c.group);
  a.owned.push(...b.owned, ...c.owned);
  a.defH = 2.85;
  return a;
}

function barrel(variant: number): Built {
  const body = variant % 2 === 0 ? std('barrel-g', 0x3a4a38, 0.55, 0.35) : std('barrel-r', 0x4a3030, 0.55, 0.35);
  return finish(
    [
      stampCyl(body, 0.32, 0.9, 0, 0.45, 0, 0, 0, 0, 10),
      stampCyl(metal(), 0.33, 0.04, 0, 0.12, 0, 0, 0, 0, 10),
      stampCyl(metal(), 0.33, 0.04, 0, 0.78, 0, 0, 0, 0, 10),
      stampCyl(metalDark(), 0.12, 0.03, 0, 0.91, 0),
    ],
    0.66,
    0.66,
    0.92,
  );
}

function pallet(): Built {
  const w = wood();
  const s: Stamp[] = [];
  for (let i = 0; i < 5; i++) s.push(stampBox(w, 1.2, 0.04, 0.14, 0, 0.1, -0.4 + i * 0.2));
  for (const z of [-0.4, 0, 0.4]) s.push(stampBox(w, 1.2, 0.08, 0.1, 0, 0.04, z));
  return finish(s, 1.2, 1.0, 0.12);
}

function container(variant: number): Built {
  const col = variant % 3 === 0 ? 0x3a4a58 : variant % 3 === 1 ? 0x4a3a32 : 0x2e3a34;
  const body = paint(`cont-${variant % 3}`, col);
  const s: Stamp[] = [stampBox(body, 6.0, 2.5, 2.4, 0, 1.25, 0)];
  for (let i = 0; i < 8; i++) s.push(stampBox(metalDark(), 0.06, 2.4, 2.42, -2.6 + i * 0.75, 1.25, 0));
  s.push(stampBox(metal(), 0.08, 2.3, 2.2, 3.02, 1.2, 0));
  s.push(stampBox(metalDark(), 0.12, 0.12, 0.12, 3.08, 1.2, 0.4));
  return finish(s, 6.1, 2.4, 2.5);
}

function wheels(s: Stamp[], zOff: number, xF: number, xR: number, r: number, y: number) {
  for (const x of [xF, xR]) {
    for (const z of [-zOff, zOff]) {
      s.push(stampCyl(rubber(), r, 0.18, x, y, z, Math.PI / 2, 0, 0, 10));
      s.push(stampCyl(metal(), r * 0.45, 0.19, x, y, z, Math.PI / 2, 0, 0, 8));
    }
  }
}

function car(variant: number): Built {
  const cols = [0x2c3a4a, 0x4a3030, 0x2e3c34, 0x3a3e44];
  const body = paint(`car-${variant % 4}`, cols[variant % 4]!);
  const s: Stamp[] = [
    stampBox(body, 4.2, 0.55, 1.75, 0, 0.55, 0),
    stampBox(body, 2.1, 0.5, 1.65, -0.15, 1.05, 0),
    stampBox(glass('car-glass'), 1.9, 0.42, 1.55, -0.15, 1.08, 0),
    stampBox(metalDark(), 4.3, 0.12, 1.8, 0, 0.28, 0),
    stampBox(emissive('car-head', 0xe8f1ff, 0.8), 0.08, 0.12, 0.28, 2.12, 0.55, -0.55),
    stampBox(emissive('car-head', 0xe8f1ff, 0.8), 0.08, 0.12, 0.28, 2.12, 0.55, 0.55),
    stampBox(emissive('car-tail', PALETTE.hostile, 0.6), 0.06, 0.1, 0.24, -2.12, 0.55, -0.55),
    stampBox(emissive('car-tail', PALETTE.hostile, 0.6), 0.06, 0.1, 0.24, -2.12, 0.55, 0.55),
  ];
  wheels(s, 0.82, 1.25, -1.3, 0.32, 0.32);
  return finish(s, 4.4, 1.85, 1.4);
}

function van(variant: number): Built {
  const body = paint(`van-${variant % 2}`, variant % 2 ? 0x2a3036 : 0x3a3e42);
  const s: Stamp[] = [
    stampBox(body, 5.0, 1.7, 2.0, 0, 1.05, 0),
    stampBox(body, 1.3, 0.7, 1.95, 1.7, 1.55, 0),
    stampBox(glass('car-glass'), 1.1, 0.5, 1.85, 1.75, 1.6, 0),
    stampBox(metalDark(), 5.1, 0.14, 2.05, 0, 0.28, 0),
  ];
  wheels(s, 0.92, 1.5, -1.55, 0.36, 0.36);
  return finish(s, 5.2, 2.05, 2.15);
}

function truck(variant: number): Built {
  const cab = paint(`trk-${variant % 2}`, 0x2c3338);
  const bed = std('trk-bed', 0x3a4038, 0.7, 0.2);
  const s: Stamp[] = [
    stampBox(cab, 2.0, 1.8, 2.3, 2.2, 1.2, 0),
    stampBox(glass('car-glass'), 0.9, 0.6, 2.15, 2.7, 1.7, 0),
    stampBox(bed, 4.4, 1.5, 2.35, -0.9, 1.15, 0),
    stampBox(metalDark(), 6.6, 0.16, 2.4, 0.2, 0.32, 0),
    stampCyl(metalDark(), 0.18, 0.7, 1.3, 1.9, 0.9),
  ];
  wheels(s, 1.05, 2.2, -2.0, 0.42, 0.42);
  s.push(stampCyl(rubber(), 0.42, 0.18, -0.7, 0.42, -1.05, Math.PI / 2, 0, 0, 10));
  s.push(stampCyl(rubber(), 0.42, 0.18, -0.7, 0.42, 1.05, Math.PI / 2, 0, 0, 10));
  return finish(s, 7.0, 2.45, 2.6);
}

function boat(): Built {
  const hull = std('boat-hull', 0x2a3338, 0.55, 0.2);
  const deck = wood();
  return finish(
    [
      stampBox(hull, 4.6, 0.55, 1.6, 0, 0.32, 0),
      stampBox(hull, 1.2, 0.4, 1.2, 2.2, 0.38, 0),
      stampBox(deck, 3.6, 0.08, 1.35, -0.2, 0.62, 0),
      stampBox(hull, 1.1, 0.7, 1.2, -1.3, 0.95, 0),
      stampBox(glass('car-glass'), 0.9, 0.4, 1.05, -1.3, 1.05, 0),
      stampCyl(metal(), 0.04, 1.4, 0.4, 1.3, 0),
      stampBox(std('boat-flag', 0x3a3030, 0.8, 0.05), 0.4, 0.22, 0.02, 0.55, 1.9, 0),
    ],
    5.0,
    1.7,
    2.1,
  );
}

function jettyPost(): Built {
  return finish(
    [
      stampCyl(wood(), 0.12, 1.6, 0, 0.8, 0, 0, 0, 0, 8),
      stampCyl(metalDark(), 0.14, 0.08, 0, 1.55, 0),
      stampBox(wood(), 0.5, 0.08, 0.18, 0.2, 1.2, 0),
    ],
    0.4,
    0.3,
    1.6,
  );
}

function bollard(): Built {
  return finish(
    [
      stampCyl(metalDark(), 0.14, 0.7, 0, 0.35, 0, 0, 0, 0, 10),
      stampCyl(metal(), 0.18, 0.08, 0, 0.72, 0, 0, 0, 0, 10),
      stampCyl(concrete(), 0.22, 0.08, 0, 0.04, 0),
    ],
    0.44,
    0.44,
    0.76,
  );
}

function lampPost(): Built {
  return finish(
    [
      stampCyl(metalDark(), 0.07, 3.6, 0, 1.8, 0, 0, 0, 0, 8),
      stampCyl(concrete(), 0.18, 0.12, 0, 0.06, 0),
      stampBox(metal(), 0.5, 0.06, 0.08, 0.22, 3.55, 0),
      stampBox(metalDark(), 0.28, 0.16, 0.22, 0.46, 3.42, 0),
      stampBox(emissive('lamp', 0xffe2b0, 1.8), 0.2, 0.06, 0.16, 0.46, 3.32, 0),
    ],
    0.7,
    0.3,
    3.7,
  );
}

function bench(): Built {
  const w = wood();
  const m = metalDark();
  return finish(
    [
      stampBox(w, 1.5, 0.06, 0.42, 0, 0.42, 0),
      stampBox(w, 1.5, 0.4, 0.06, 0, 0.68, -0.2),
      stampBox(m, 0.06, 0.42, 0.4, -0.68, 0.21, 0),
      stampBox(m, 0.06, 0.42, 0.4, 0.68, 0.21, 0),
    ],
    1.5,
    0.5,
    0.9,
  );
}

function planter(): Built {
  return finish(
    [
      stampBox(concrete(), 0.9, 0.4, 0.9, 0, 0.2, 0),
      stampBox(std('dirt', 0x2a241c, 0.95, 0.02), 0.78, 0.08, 0.78, 0, 0.4, 0),
      stampSph(foliage(), 0.28, 0, 0.62, 0, 1.1, 0.8, 1.1),
      stampSph(foliage(), 0.2, 0.18, 0.58, 0.1),
    ],
    0.9,
    0.9,
    0.85,
  );
}

function hedge(variant: number): Built {
  const f = foliage();
  const s: Stamp[] = [];
  const n = 4;
  for (let i = 0; i < n; i++) {
    s.push(stampBox(f, 0.7, 1.1 + (i % 2) * 0.08, 0.55, -1.05 + i * 0.7, 0.55, 0));
    s.push(stampSph(f, 0.28, -1.05 + i * 0.7, 1.12, 0.02));
  }
  if (variant % 2) s.push(stampBox(f, 2.8, 0.2, 0.5, 0, 1.15, 0));
  return finish(s, 2.8, 0.6, 1.25);
}

function tree(variant: number): Built {
  const trunk = wood();
  const f = foliage();
  const h = 4.2 + (variant % 3) * 0.4;
  return finish(
    [
      stampCyl(trunk, 0.16, h * 0.45, 0, h * 0.22, 0, 0, 0, 0, 7),
      stampCyl(trunk, 0.08, 0.8, 0.2, h * 0.4, 0.1, 0, 0, 0.5, 6),
      stampSph(f, 1.15, 0, h * 0.62, 0, 1, 0.85, 1),
      stampSph(f, 0.8, 0.45, h * 0.55, 0.2),
      stampSph(f, 0.7, -0.4, h * 0.58, -0.15),
      stampSph(f, 0.55, 0.1, h * 0.78, 0.1),
    ],
    2.4,
    2.4,
    h,
  );
}

function fence(): Built {
  const m = metal();
  const chain = std('fence-chain', 0x8a949e, 0.5, 0.4, { transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const map = chainTexture();
  if (map) {
    chain.map = map;
    chain.alphaMap = map;
    chain.transparent = true;
  }
  const s: Stamp[] = [
    stampCyl(m, 0.04, 1.6, -1.0, 0.8, 0),
    stampCyl(m, 0.04, 1.6, 1.0, 0.8, 0),
    stampBox(m, 2.0, 0.04, 0.04, 0, 1.55, 0),
    stampBox(m, 2.0, 0.04, 0.04, 0, 0.12, 0),
    stampBox(chain, 1.96, 1.4, 0.02, 0, 0.82, 0),
  ];
  return finish(s, 2.0, 0.1, 1.6);
}

function gate(): Built {
  const m = metal();
  return finish(
    [
      stampCyl(m, 0.07, 2.1, -1.1, 1.05, 0),
      stampCyl(m, 0.07, 2.1, 1.1, 1.05, 0),
      stampBox(m, 2.2, 0.08, 0.08, 0, 2.05, 0),
      stampBox(m, 1.0, 1.8, 0.05, -0.52, 1.0, 0),
      stampBox(m, 1.0, 1.8, 0.05, 0.52, 1.0, 0),
      stampBox(metalDark(), 0.08, 0.12, 0.08, -0.08, 1.0, 0.04),
      stampBox(metalDark(), 0.08, 0.12, 0.08, 0.08, 1.0, 0.04),
    ],
    2.3,
    0.16,
    2.15,
  );
}

function desk(): Built {
  const w = wood();
  return finish(
    [
      stampBox(w, 1.4, 0.06, 0.7, 0, 0.74, 0),
      stampBox(w, 0.06, 0.72, 0.66, -0.64, 0.36, 0),
      stampBox(w, 0.06, 0.72, 0.66, 0.64, 0.36, 0),
      stampBox(metalDark(), 0.4, 0.04, 0.5, 0.3, 0.4, 0),
      stampBox(std('paper', 0x8a8478, 0.9, 0.02), 0.28, 0.01, 0.2, -0.2, 0.78, 0.05),
    ],
    1.4,
    0.7,
    0.78,
  );
}

function chair(): Built {
  const w = wood();
  const seat = std('chair-seat', 0x2a3036, 0.8, 0.08);
  return finish(
    [
      stampBox(seat, 0.44, 0.06, 0.44, 0, 0.46, 0),
      stampBox(seat, 0.44, 0.46, 0.06, 0, 0.72, -0.2),
      stampBox(w, 0.05, 0.46, 0.05, -0.18, 0.23, -0.18),
      stampBox(w, 0.05, 0.46, 0.05, 0.18, 0.23, -0.18),
      stampBox(w, 0.05, 0.46, 0.05, -0.18, 0.23, 0.18),
      stampBox(w, 0.05, 0.46, 0.05, 0.18, 0.23, 0.18),
    ],
    0.46,
    0.48,
    0.96,
  );
}

function shelf(): Built {
  const m = metal();
  const s: Stamp[] = [
    stampBox(m, 0.06, 1.9, 0.4, -0.55, 0.95, 0),
    stampBox(m, 0.06, 1.9, 0.4, 0.55, 0.95, 0),
  ];
  for (let i = 0; i < 4; i++) s.push(stampBox(m, 1.16, 0.04, 0.4, 0, 0.2 + i * 0.5, 0));
  s.push(stampBox(crateM(), 0.3, 0.22, 0.28, -0.25, 0.84, 0));
  s.push(stampBox(std('shelf-box', 0x3a4048, 0.7, 0.1), 0.24, 0.18, 0.22, 0.28, 1.32, 0));
  return finish(s, 1.2, 0.42, 1.9);
}

function serverRack(): Built {
  const body = std('rack', 0x121519, 0.5, 0.4);
  const s: Stamp[] = [stampBox(body, 0.7, 2.0, 0.8, 0, 1.0, 0)];
  for (let i = 0; i < 8; i++) {
    s.push(stampBox(metalDark(), 0.62, 0.16, 0.04, 0, 0.22 + i * 0.22, 0.4));
    const on = i % 3 !== 1;
    s.push(stampBox(emissive(on ? 'rack-on' : 'rack-off', on ? PALETTE.safe : 0x223028, on ? 1.1 : 0.2), 0.04, 0.03, 0.02, 0.24, 0.22 + i * 0.22, 0.43));
  }
  return finish(s, 0.7, 0.8, 2.0);
}

function filingCabinet(): Built {
  const m = metal();
  return finish(
    [
      stampBox(m, 0.5, 1.3, 0.62, 0, 0.65, 0),
      stampBox(metalDark(), 0.46, 0.02, 0.02, 0, 0.4, 0.32),
      stampBox(metalDark(), 0.46, 0.02, 0.02, 0, 0.72, 0.32),
      stampBox(metalDark(), 0.46, 0.02, 0.02, 0, 1.04, 0.32),
      stampBox(metalDark(), 0.08, 0.03, 0.04, 0, 0.4, 0.34),
      stampBox(metalDark(), 0.08, 0.03, 0.04, 0, 0.72, 0.34),
      stampBox(metalDark(), 0.08, 0.03, 0.04, 0, 1.04, 0.34),
    ],
    0.5,
    0.62,
    1.3,
  );
}

function sofa(): Built {
  const c = std('sofa', 0x3a342e, 0.88, 0.04);
  applyMap(c, fabricTexture('sofa', 0x3a342e));
  return finish(
    [
      stampBox(c, 1.8, 0.38, 0.8, 0, 0.28, 0),
      stampBox(c, 1.8, 0.5, 0.18, 0, 0.62, -0.32),
      stampBox(c, 0.16, 0.42, 0.8, -0.82, 0.5, 0),
      stampBox(c, 0.16, 0.42, 0.8, 0.82, 0.5, 0),
      stampBox(c, 0.7, 0.12, 0.5, -0.4, 0.52, 0.05),
      stampBox(c, 0.7, 0.12, 0.5, 0.4, 0.52, 0.05),
    ],
    1.8,
    0.85,
    0.88,
  );
}

function bed(): Built {
  const frame = wood();
  const sheet = std('sheet', 0x6a6860, 0.9, 0.02);
  const blanket = std('blanket', 0x3a4048, 0.88, 0.03);
  return finish(
    [
      stampBox(frame, 2.0, 0.18, 1.1, 0, 0.2, 0),
      stampBox(sheet, 1.9, 0.12, 1.02, 0, 0.34, 0),
      stampBox(blanket, 1.3, 0.08, 1.02, -0.25, 0.42, 0),
      stampBox(sheet, 0.4, 0.1, 0.7, 0.7, 0.44, 0),
      stampBox(frame, 2.0, 0.7, 0.08, 0, 0.55, -0.52),
    ],
    2.0,
    1.15,
    0.9,
  );
}

function cage(): Built {
  const m = metal();
  const s: Stamp[] = [
    stampBox(m, 1.4, 0.06, 1.4, 0, 0.03, 0),
    stampBox(m, 1.4, 0.06, 1.4, 0, 2.0, 0),
  ];
  for (let i = 0; i < 5; i++) {
    const t = -0.56 + i * 0.28;
    s.push(stampBox(m, 0.035, 1.94, 0.035, t, 1.0, -0.68));
    s.push(stampBox(m, 0.035, 1.94, 0.035, t, 1.0, 0.68));
    s.push(stampBox(m, 0.035, 1.94, 0.035, -0.68, 1.0, t));
    s.push(stampBox(m, 0.035, 1.94, 0.035, 0.68, 1.0, t));
  }
  s.push(stampBox(m, 0.5, 1.7, 0.04, 0, 0.9, 0.7));
  return finish(s, 1.4, 1.4, 2.05);
}

function table(): Built {
  const w = wood();
  return finish(
    [
      stampBox(w, 1.6, 0.06, 0.9, 0, 0.74, 0),
      stampBox(w, 0.08, 0.72, 0.08, -0.7, 0.36, -0.36),
      stampBox(w, 0.08, 0.72, 0.08, 0.7, 0.36, -0.36),
      stampBox(w, 0.08, 0.72, 0.08, -0.7, 0.36, 0.36),
      stampBox(w, 0.08, 0.72, 0.08, 0.7, 0.36, 0.36),
    ],
    1.6,
    0.9,
    0.78,
  );
}

function door(): Built {
  const panel = std('door', 0x2a3036, 0.6, 0.25);
  return finish(
    [
      stampBox(metalDark(), 1.05, 2.2, 0.1, 0, 1.1, 0),
      stampBox(panel, 0.92, 2.05, 0.06, 0, 1.05, 0.02),
      stampBox(metal(), 0.04, 0.12, 0.04, 0.36, 1.05, 0.06),
      stampBox(glass('door-glass'), 0.28, 0.4, 0.02, 0, 1.55, 0.05),
    ],
    1.05,
    0.12,
    2.2,
  );
}

function windowProp(): Built {
  return finish(
    [
      stampBox(metalDark(), 1.2, 1.3, 0.1, 0, 1.45, 0),
      stampBox(glass('win-glass', PALETTE.glass, 0.32), 1.05, 1.15, 0.03, 0, 1.45, 0.02),
      stampBox(metal(), 0.04, 1.15, 0.04, 0, 1.45, 0.03),
      stampBox(metal(), 1.05, 0.04, 0.04, 0, 1.45, 0.03),
    ],
    1.2,
    0.12,
    2.1,
  );
}

function railing(): Built {
  const m = metal();
  const s: Stamp[] = [stampBox(m, 2.0, 0.05, 0.05, 0, 1.0, 0), stampBox(m, 2.0, 0.04, 0.04, 0, 0.5, 0)];
  for (let i = 0; i < 5; i++) s.push(stampCyl(m, 0.025, 1.0, -0.9 + i * 0.45, 0.5, 0, 0, 0, 0, 6));
  return finish(s, 2.0, 0.08, 1.05);
}

function stairs(): Built {
  const m = concrete();
  const s: Stamp[] = [];
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    s.push(stampBox(m, 1.2, 0.18, 0.28, 0, 0.09 + i * 0.18, -1.3 + i * 0.28));
  }
  return finish(s, 1.2, 2.8, 1.8);
}

function ladder(): Built {
  const m = metal();
  const s: Stamp[] = [
    stampBox(m, 0.05, 3.0, 0.05, -0.22, 1.5, 0),
    stampBox(m, 0.05, 3.0, 0.05, 0.22, 1.5, 0),
  ];
  for (let i = 0; i < 9; i++) s.push(stampBox(m, 0.48, 0.04, 0.04, 0, 0.25 + i * 0.32, 0));
  return finish(s, 0.5, 0.1, 3.0);
}

function drainpipe(): Built {
  const m = metal();
  return finish(
    [
      stampCyl(m, 0.06, 3.4, 0, 1.7, 0, 0, 0, 0, 8),
      stampCyl(m, 0.08, 0.1, 0, 0.2, 0),
      stampCyl(m, 0.08, 0.1, 0, 1.7, 0),
      stampCyl(m, 0.08, 0.1, 0, 3.2, 0),
      stampBox(m, 0.16, 0.04, 0.08, 0.08, 0.2, 0),
      stampBox(m, 0.16, 0.04, 0.08, 0.08, 1.7, 0),
      stampBox(m, 0.16, 0.04, 0.08, 0.08, 3.2, 0),
    ],
    0.22,
    0.16,
    3.4,
  );
}

function ventGrate(): Built {
  const m = metal();
  const s: Stamp[] = [stampBox(metalDark(), 0.7, 0.5, 0.06, 0, 0.25, 0)];
  for (let i = 0; i < 6; i++) s.push(stampBox(m, 0.6, 0.03, 0.04, 0, 0.08 + i * 0.07, 0.03));
  return finish(s, 0.7, 0.08, 0.5);
}

function balconyRail(): Built {
  const m = metal();
  const s: Stamp[] = [
    stampBox(m, 2.4, 0.06, 0.06, 0, 1.05, 0),
    stampBox(concrete(), 2.4, 0.12, 0.18, 0, 0.06, 0),
  ];
  for (let i = 0; i < 8; i++) s.push(stampBox(m, 0.03, 1.0, 0.03, -1.05 + i * 0.3, 0.55, 0));
  return finish(s, 2.4, 0.2, 1.1);
}

function securityCamera(): Built {
  const housing = std('cam-body', 0x8a949e, 0.4, 0.45);
  return finish(
    [
      stampBox(metal(), 0.16, 0.08, 0.16, 0, 2.48, 0),
      stampCyl(metal(), 0.035, 0.22, 0, 2.34, 0),
      stampBox(housing, 0.28, 0.16, 0.18, 0.1, 2.24, 0),
      stampCyl(metalDark(), 0.07, 0.16, 0.28, 2.22, 0, 0, 0, Math.PI / 2, 8),
      stampCyl(glass('cam-lens', 0x6ec8e0, 0.75), 0.055, 0.03, 0.38, 2.22, 0, 0, 0, Math.PI / 2, 8),
      stampBox(emissive('cam-led', PALETTE.hostile, 2.2), 0.04, 0.04, 0.04, 0.12, 2.34, 0.1),
    ],
    0.55,
    0.28,
    2.55,
  );
}

function buildKind(kind: PropKind, variant: number): Built {
  switch (kind) {
    case 'crate':
      return crate(variant);
    case 'crate-stack':
      return crateStack();
    case 'barrel':
      return barrel(variant);
    case 'pallet':
      return pallet();
    case 'container':
      return container(variant);
    case 'car':
      return car(variant);
    case 'van':
      return van(variant);
    case 'truck':
      return truck(variant);
    case 'boat':
      return boat();
    case 'jetty-post':
      return jettyPost();
    case 'bollard':
      return bollard();
    case 'lamp-post':
      return lampPost();
    case 'bench':
      return bench();
    case 'planter':
      return planter();
    case 'hedge':
      return hedge(variant);
    case 'tree':
      return tree(variant);
    case 'fence':
      return fence();
    case 'gate':
      return gate();
    case 'desk':
      return desk();
    case 'chair':
      return chair();
    case 'shelf':
      return shelf();
    case 'server-rack':
      return serverRack();
    case 'filing-cabinet':
      return filingCabinet();
    case 'sofa':
      return sofa();
    case 'bed':
      return bed();
    case 'cage':
      return cage();
    case 'table':
      return table();
    case 'door':
      return door();
    case 'window':
      return windowProp();
    case 'railing':
      return railing();
    case 'stairs':
      return stairs();
    case 'ladder':
      return ladder();
    case 'drainpipe':
      return drainpipe();
    case 'vent-grate':
      return ventGrate();
    case 'balcony-rail':
      return balconyRail();
    case 'security-camera':
      return securityCamera();
    default: {
      const g = createItemProp(kind);
      return { group: g, owned: [], defW: 0.4, defD: 0.3, defH: 0.15 };
    }
  }
}

export const BIG_PROPS: ReadonlySet<PropKind> = new Set(['container', 'car', 'van', 'truck', 'boat', 'tree', 'hedge', 'crate-stack']);

export function createProp(kind: PropKind, opts: { width?: number; depth?: number; height?: number; variant?: number } = {}): THREE.Group {
  if (isItemProp(kind)) {
    const g = createItemProp(kind);
    g.userData.kind = kind;
    g.userData.dispose = () => collectDispose(g);
    return g;
  }
  const built = buildKind(kind, opts.variant ?? 0);
  const g = built.group;
  g.name = kind;
  const sx = (opts.width ?? built.defW) / built.defW;
  const sy = (opts.height ?? built.defH) / built.defH;
  const sz = (opts.depth ?? built.defD) / built.defD;
  g.scale.set(sx, sy, sz);
  g.userData.kind = kind;
  g.userData.owned = built.owned;
  g.userData.dispose = () => {
    collectDispose(g);
    built.owned.length = 0;
  };
  return g;
}
