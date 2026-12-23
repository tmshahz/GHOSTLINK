import * as THREE from 'three';
import { elevation, STOREY, type Point } from '../level/types';
import type { World } from '../sim/world';
import { createProp } from './models';
import { createSurfaceLibrary, type ReflectionLamp, type SurfaceKind, type SurfaceLibrary } from './surfaces';

const surfaces: Record<string, number> = {
  g: 0x26382c,
  p: 0x525a60,
  b: 0x5d4736,
  P: 0x5d4736,
  '~': 0x0b2232,
  ',': 0x353c43,
  '.': 0x4b535b,
  '=': 0x525e69,
  _: 0x555c61,
  v: 0x34434f,
};
const solids: Record<string, number> = {
  h: 0x263f28,
  J: 0x543e2c,
  '#': 0x626e7a,
  C: 0x5e533e,
  k: 0x5a4635,
  R: 0x1d2933,
  T: 0x2e3b46,
  S: 0x424a3e,
  F: 0x354652,
  W: 0x626e7a,
};

function floorSurfaceFor(char: string, indoor: boolean): SurfaceKind {
  switch (char) {
    case '~':
    case 'J':
      return 'water';
    case 'b':
    case 'P':
      return 'boardwalk';
    case 'g':
      return 'foliage';
    case ',':
    case 'p':
    case '=':
      return 'asphalt';
    case '.':
    case '_':
      return 'indoor';
    case 'v':
      return 'metal';
    default:
      return indoor ? 'indoor' : 'asphalt';
  }
}

function solidSurfaceFor(char: string): SurfaceKind {
  switch (char) {
    case 'h':
      return 'foliage';
    case '#':
    case 'W':
      return 'wall';
    case 'k':
    case 'J':
      return 'wood';
    default:
      return 'metal';
  }
}

const cube = new THREE.BoxGeometry();

interface Block {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
}

/** Compress horizontal runs, then instance by spatial chunk & material family for frustum culling. */
export class LevelMesh {
  readonly group = new THREE.Group();
  private chunks = new Map<string, Block[]>();
  private basement = new THREE.Group();
  private props = new THREE.Group();
  private cages = new THREE.Group();
  private buildingCages = false;
  private drive?: THREE.Group;
  private lib: SurfaceLibrary;

  constructor(private world: World) {
    this.lib = createSurfaceLibrary();
    this.group.add(this.basement, this.props);
    this.basement.add(this.cages);
    for (const floor of world.floors) {
      const y = floor * STOREY;
      for (let z = 0; z < world.height; z++)
        for (let x = 0; x < world.width;) {
          const tile = world.tile(x, z, floor),
            c = tile.char;
          if (c === ' ') {
            x++;
            continue;
          }
          let w = 1;
          while (w < 20 && world.tile(x + w, z, floor) === tile && !'WCkR^'.includes(c)) w++;
          const cx = x + w / 2,
            cz = z + 0.5;
          const isIndoor = !!world.interiorAt({ x: x + 0.5, z: cz, floor });
          const base = surfaces[c] ?? (isIndoor ? surfaces['.'] : surfaces[',']);
          const flSurf = floorSurfaceFor(c, isIndoor);

          if (c === '~' || c === 'J') this.box(cx, y - 0.34, cz, w, 0.12, 1, base, 'water', false);
          else if (c === 'b' || c === 'P') {
            this.box(cx, y - 0.12, cz, w, 0.24, 0.98, base, 'boardwalk', false);
            if (z >= 164 && z % 4 === 0)
              for (const side of [-1, 1])
                this.box(cx + side * (w / 2 - 0.18), y + 0.01, cz, 0.1, 0.02, 0.72, 0x228da8, 'lit', false);
          } else if (c !== '^') this.box(cx, y - 0.055, cz, w, 0.11, 1, base, flSurf, floor > 0);

          if (c === ',' && x <= 120 && x + w > 120 && z % 5 < 3)
            this.box(120.5, y + 0.01, cz, 0.13, 0.02, 1, 0x8a7649, 'asphalt', false);
          if (isIndoor && c !== '=' && world.tile(x, z, floor + 1).char === ' ') {
            this.box(cx, y + STOREY - 0.06, cz, w, 0.12, 1, 0x3b444e, 'wall', true);
          }
          if (c === 'G') {
            this.buildingCages = true;
            for (let i = 0; i < w * 5; i++) this.box(x + i / 5, y + 1.25, cz, 0.045, 2.5, 0.05, 0x4b4542, 'metal', true);
            this.box(cx, y + 2.5, cz, w, 0.1, 0.12, 0x4d4947, 'metal', true);
            for (let i = 0; i < 12; i++)
              this.box(cx + (i % 2) * 0.025, y + 2.4 - i * 0.09, cz + 0.2, 0.07, 0.105, 0.045, 0x827c6a, 'metal', false);
            this.buildingCages = false;
          } else if (c === 'J') {
            this.box(cx, y + 0.35, cz, 0.35, 1.5, 0.35, 0x5d4838, 'wood', false);
            this.box(cx, y + 1.06, cz, 0.32, 0.08, 0.32, 0xd1944c, 'lit', false);
          } else if (c === 'T') {
            this.box(cx, y + 1.12, cz, w, 2.24, 1, 0x303b46, 'metal', true);
            this.box(cx, y + 1.69, cz, w + 0.03, 0.54, 1.02, 0x0e1820, 'metal', true);
            this.box(cx, y + 0.3, cz, w + 0.015, 0.52, 1.01, 0x111518, 'metal', true);
          } else if (c === 'F') {
            for (let i = 0; i < w; i++) this.box(x + i + 0.5, y + 1.1, cz, 0.09, 2.2, 0.09, 0x2f404c, 'metal', false);
            for (const h of [0.5, 1.95]) this.box(cx, y + h, cz, w, 0.07, 0.08, 0x536576, 'metal', false);
          } else if (c === 'v') {
            this.box(cx, y + 2, cz, w, 2.4, 1, 0x283644, 'metal', true);
            this.box(cx, y + 0.81, cz, w + 0.03, 0.05, 1.03, 0x359e90, 'lit', false);
          } else if (tile.height) {
            const casts = tile.blocksSight || c === 'W';
            const surf = solidSurfaceFor(c);
            this.box(cx, y + tile.height / 2, cz, w, tile.height, 1, solids[c] ?? 0x485258, surf, casts);
            if (c === '#') {
              this.box(cx, y + 0.16, cz, w + 0.018, 0.31, 1.018, 0x2b3640, 'wall', true);
              this.box(cx, y + 2.8, cz, w + 0.025, 0.17, 1.025, 0x35424f, 'wall', true);
            }
            if (c === 'W') {
              this.box(cx, y + 0.84, cz, 1.04, 0.06, 1.04, 0x8f7348, 'wood', false);
              this.box(cx, y + 2.85, cz, 1, 0.7, 1, 0x3c4b59, 'wall', true);
            }
            if (c === 'C' || c === 'R')
              this.box(
                cx,
                y + tile.height - 0.18,
                cz,
                1.02,
                0.07,
                1.02,
                c === 'R' ? 0x289eb5 : 0x7a6540,
                c === 'R' ? 'lit' : 'metal',
                false,
              );
          }
          x += w;
        }
    }
    for (const { from, to, kind } of world.level.links ?? []) {
      if (kind === 'window' || kind === 'drop') continue;
      const x = from.x,
        z = from.z,
        y = elevation(from);
      for (const p of [from, to]) this.box(p.x, elevation(p) + 0.02, p.z, 0.84, 0.03, 0.84, 0x1e6b78, 'lit', false);
      if (kind === 'stairs') {
        for (let i = 0; i < 12; i++) {
          const t = (i + 1) / 12;
          this.box(
            x + (to.x - x) * t,
            y + t * STOREY - 0.14,
            z + (to.z - z) * t,
            to.x === x ? 0.96 : 0.32,
            0.28,
            to.z === z ? 0.96 : 0.32,
            i % 2 ? 0x566675 : 0x415263,
            'indoor',
            true,
          );
        }
      } else if (kind === 'climb' || kind === 'ladder') {
        const prop = createProp(kind === 'ladder' ? 'ladder' : 'drainpipe', {
          width: kind === 'ladder' ? 0.54 : 0.13,
          height: STOREY,
          depth: 0.14,
        });
        prop.position.set(x, y, z);
        this.props.add(prop);
        for (let i = 1; i < 9; i++) this.box(x, y + i * 0.35, z, 0.52, 0.055, 0.19, 0xaa7b3a, 'metal', false);
      }
    }
    for (const b of world.level.buildings ?? []) {
      for (const f of b.floors) {
        if (f.index < 0) continue;
        const z = f.tiles.map((row) => row.includes('#')).lastIndexOf(true) + b.z + 1;
        const row = f.tiles[z - 1 - b.z],
          left = b.x + row.indexOf('#'),
          right = b.x + row.lastIndexOf('#') + 1;
        const y = f.index * STOREY;
        this.box((left + right) / 2, y + 2.98, z + 0.045, right - left, 0.08, 0.1, 0x7c674c, 'wall', true);
        for (let x = left + 1; x < right; x += 5) {
          if (row[x - b.x] !== '#') continue;
          this.box(x + 0.5, y + 1.5, z, 0.22, 3, 0.18, 0x33404e, 'wall', true);
        }
        if (f.index > 0) {
          const edge = f.tiles.map((row) => row.includes('=')).lastIndexOf(true) + b.z + 0.96;
          for (let x = b.x; x < b.x + b.w; x++) {
            if (f.tiles[Math.floor(edge) - b.z][x - b.x] !== '=') continue;
            if (world.links.some((l) => l.kind === 'drop' && l.from.floor === f.index && Math.abs(l.from.x - x - 0.5) < 2))
              continue;
            this.box(x + 0.5, y + 0.86, edge, 1, 0.07, 0.08, 0x5c6a78, 'metal', false);
            if (x % 2 === 0) this.box(x + 0.5, y + 0.44, edge, 0.065, 0.88, 0.065, 0x333f4a, 'metal', false);
          }
        }
      }
    }
    const targets = world.level.targets;
    if (targets) {
      const data = createProp('data-drive', { width: 0.46, height: 0.4, depth: 0.27 });
      data.position.set(targets.data.x, elevation(targets.data) + 0.9, targets.data.z);
      this.props.add(data);
      this.drive = data;
      for (const [p, c] of [
        [targets.data, 0x2ad4ff],
        [targets.dungeon, 0xd48c3a],
      ] as const) {
        this.buildingCages = p === targets.dungeon;
        this.box(p.x, elevation(p) + 0.44, p.z, 0.68, 0.88, 0.65, 0x27323e, 'metal', false);
        this.box(p.x, elevation(p) + 0.87, p.z, 0.7, 0.08, 0.67, c, 'lit', false);
      }
      this.buildingCages = false;
      const dock = world.level.extraction!;
      for (const side of [-1, 1]) {
        this.box(dock.x + side * 2, 0.015, dock.z, 0.07, 0.025, 4, 0x1b7f96, 'lit', false);
        this.box(dock.x, 0.015, dock.z + side * 2, 4, 0.025, 0.07, 0x1b7f96, 'lit', false);
      }
    }

    const m = new THREE.Matrix4();
    for (const [key, blocks] of this.chunks) {
      const parts = key.split('/');
      const surface = parts[3] as SurfaceKind;
      const casts = parts[4] === 's';
      const mat = this.lib.materials[surface];
      const mesh = new THREE.InstancedMesh(cube, mat, blocks.length);
      mesh.castShadow = casts;
      mesh.receiveShadow = surface !== 'lit';
      blocks.forEach(({ x, y, z, w, h, d, color }, i) => {
        mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
        mesh.setColorAt(i, new THREE.Color(color));
      });
      mesh.computeBoundingSphere();
      (key.startsWith('cages') ? this.cages : key.startsWith('below') ? this.basement : this.group).add(mesh);
    }
    this.chunks.clear();
  }

  update(focus: Point, destroyed = false, stolen = false, time = 0, lamps: readonly ReflectionLamp[] = []) {
    this.cages.scale.y = destroyed ? 0.08 : 1;
    this.cages.position.y = destroyed ? -STOREY * 0.92 : 0;
    this.basement.visible = elevation(focus) < 0 || this.world.tileAt(focus).char === '^';
    this.lib.update(time, lamps, this.world.isIndoor(focus));
    for (const prop of this.props.children)
      prop.visible =
        !(stolen && prop === this.drive) && Math.hypot(prop.position.x - focus.x, prop.position.z - focus.z) < 48;
  }

  private box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    surface: SurfaceKind,
    casts: boolean,
  ) {
    const key = [
      this.buildingCages ? 'cages' : y < -0.5 ? 'below' : 'above',
      Math.floor(x / 24),
      Math.floor(z / 24),
      surface,
      casts ? 's' : 'n',
    ].join('/');
    let chunk = this.chunks.get(key);
    if (!chunk) this.chunks.set(key, (chunk = []));
    chunk.push({ x, y, z, w, h, d, color });
  }
}

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
