import * as THREE from 'three';
import { elevation, STOREY, type Point } from '../level/types';
import type { World } from '../sim/world';
import { createProp } from './models';
import { std } from './materials';

const surfaces: Record<string, number> = {
  g: 0x2a3b31,
  p: 0x4b5359,
  b: 0x5c4738,
  P: 0x5c4939,
  '~': 0x0b2230,
  ',': 0x30373f,
  '.': 0x444c54,
  '=': 0x4f5c68,
  _: 0x525759,
  v: 0x34424e,
};
const solids: Record<string, number> = {
  h: 0x28412b,
  J: 0x523c2a,
  '#': 0x45515e,
  C: 0x5e4d37,
  k: 0x574636,
  R: 0x18222a,
  T: 0x293540,
  S: 0x3b4338,
  F: 0x2f3f4a,
  W: 0x45515e,
};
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

/** Compress horizontal runs, then instance by spatial chunk for frustum culling. */
export class LevelMesh {
  readonly group = new THREE.Group();
  private chunks = new Map<string, Block[]>();
  private basement = new THREE.Group();
  private props = new THREE.Group();
  private cages = new THREE.Group();
  private buildingCages = false;
  private drive?: THREE.Group;

  constructor(private world: World) {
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
          const base = surfaces[c] ?? (world.interiorAt({ x: x + 0.5, z: cz, floor }) ? surfaces['.'] : surfaces[',']);
          if (c === '~' || c === 'J') this.box(cx, y - 0.36, cz, w, 0.1, 1, base, 'noshadow');
          else if (c === 'b' || c === 'P') {
            this.box(cx, y - 0.12, cz, w, 0.24, 0.98, base, 'noshadow');
            if (z >= 164 && z % 4 === 0)
              for (const side of [-1, 1])
                this.box(cx + side * (w / 2 - 0.18), y + 0.01, cz, 0.1, 0.02, 0.72, 0x269cb8, 'lit');
          } else if (c !== '^') this.box(cx, y - 0.055, cz, w, 0.11, 1, base, floor > 0 ? 'solid' : 'noshadow');
          if (c === ',' && x <= 120 && x + w > 120 && z % 5 < 3)
            this.box(120.5, y + 0.01, cz, 0.13, 0.02, 1, 0x867449, 'noshadow');
          if (world.interiorAt({ x: x + 0.5, z: cz, floor }) && c !== '=' && world.tile(x, z, floor + 1).char === ' ') {
            this.box(cx, y + STOREY - 0.06, cz, w, 0.12, 1, 0x323b44, 'solid');
          }
          if (c === 'G') {
            this.buildingCages = true;
            for (let i = 0; i < w * 5; i++) this.box(x + i / 5, y + 1.25, cz, 0.045, 2.5, 0.05, 0x47413f, 'solid');
            this.box(cx, y + 2.5, cz, w, 0.1, 0.12, 0x494543, 'solid');
            for (let i = 0; i < 12; i++)
              this.box(cx + (i % 2) * 0.025, y + 2.4 - i * 0.09, cz + 0.2, 0.07, 0.105, 0.045, 0x827c6a, 'noshadow');
            this.buildingCages = false;
          } else if (c === 'J') {
            // Jetty posts: low cover, no deceptive shadow pocket
            this.box(cx, y + 0.35, cz, 0.35, 1.5, 0.35, 0x5d4838, 'noshadow');
            this.box(cx, y + 1.06, cz, 0.32, 0.08, 0.32, 0xb8864b, 'lit');
          } else if (c === 'T') {
            this.box(cx, y + 1.12, cz, w, 2.24, 1, 0x2c3640, 'solid');
            this.box(cx, y + 1.69, cz, w + 0.03, 0.54, 1.02, 0x0e1820, 'solid');
            this.box(cx, y + 0.3, cz, w + 0.015, 0.52, 1.01, 0x111518, 'solid');
          } else if (c === 'F') {
            for (let i = 0; i < w; i++) this.box(x + i + 0.5, y + 1.1, cz, 0.09, 2.2, 0.09, 0x2a3c48, 'noshadow');
            for (const h of [0.5, 1.95]) this.box(cx, y + h, cz, w, 0.07, 0.08, 0x4c5d6d, 'noshadow');
          } else if (c === 'v') {
            this.box(cx, y + 2, cz, w, 2.4, 1, 0x23303d, 'solid');
            this.box(cx, y + 0.81, cz, w + 0.03, 0.05, 1.03, 0x359e90, 'lit');
          } else if (tile.height) {
            // Only sight-blocking solids (#, R, T, S, V) and window frames cast shadows;
            // low cover (C crates, k desks, h hedges) does NOT cast pitch-black shadows so visuals match Simulation.lightAt().
            const casts = tile.blocksSight || c === 'W';
            this.box(cx, y + tile.height / 2, cz, w, tile.height, 1, solids[c] ?? 0x434c52, casts ? 'solid' : 'noshadow');
            if (c === '#') {
              this.box(cx, y + 0.16, cz, w + 0.018, 0.31, 1.018, 0x26313a, 'solid');
              this.box(cx, y + 2.8, cz, w + 0.025, 0.17, 1.025, 0x303b47, 'solid');
            }
            if (c === 'W') {
              this.box(cx, y + 0.84, cz, 1.04, 0.06, 1.04, 0x8f7348, 'noshadow');
              this.box(cx, y + 2.85, cz, 1, 0.7, 1, 0x34424f, 'solid');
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
                c === 'R' ? 'lit' : 'noshadow',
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
      for (const p of [from, to]) this.box(p.x, elevation(p) + 0.02, p.z, 0.84, 0.03, 0.84, 0x1e6b78, 'lit');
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
            i % 2 ? 0x526170 : 0x3d4d5e,
            'solid',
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
        for (let i = 1; i < 9; i++) this.box(x, y + i * 0.35, z, 0.52, 0.055, 0.19, 0xaa7b3a, 'noshadow');
      }
    }
    // Architectural fascia and railings (shaded, not unlit glowing)
    for (const b of world.level.buildings ?? []) {
      for (const f of b.floors) {
        if (f.index < 0) continue;
        const z = f.tiles.map((row) => row.includes('#')).lastIndexOf(true) + b.z + 1;
        const row = f.tiles[z - 1 - b.z],
          left = b.x + row.indexOf('#'),
          right = b.x + row.lastIndexOf('#') + 1;
        const y = f.index * STOREY;
        this.box((left + right) / 2, y + 2.98, z + 0.045, right - left, 0.08, 0.1, 0x7a654a, 'solid');
        for (let x = left + 1; x < right; x += 5) {
          if (row[x - b.x] !== '#') continue;
          this.box(x + 0.5, y + 1.5, z, 0.22, 3, 0.18, 0x2c3846, 'solid');
        }
        if (f.index > 0) {
          const edge = f.tiles.map((row) => row.includes('=')).lastIndexOf(true) + b.z + 0.96;
          for (let x = b.x; x < b.x + b.w; x++) {
            if (f.tiles[Math.floor(edge) - b.z][x - b.x] !== '=') continue;
            if (world.links.some((l) => l.kind === 'drop' && l.from.floor === f.index && Math.abs(l.from.x - x - 0.5) < 2))
              continue;
            this.box(x + 0.5, y + 0.86, edge, 1, 0.07, 0.08, 0x566472, 'noshadow');
            if (x % 2 === 0) this.box(x + 0.5, y + 0.44, edge, 0.065, 0.88, 0.065, 0x2e3944, 'noshadow');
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
        this.box(p.x, elevation(p) + 0.44, p.z, 0.68, 0.88, 0.65, 0x232d38, 'noshadow');
        this.box(p.x, elevation(p) + 0.87, p.z, 0.7, 0.08, 0.67, c, 'lit');
      }
      this.buildingCages = false;
      const dock = world.level.extraction!;
      for (const side of [-1, 1]) {
        this.box(dock.x + side * 2, 0.015, dock.z, 0.07, 0.025, 4, 0x1e8ba3, 'lit');
        this.box(dock.x, 0.015, dock.z + side * 2, 4, 0.025, 0.07, 0x1e8ba3, 'lit');
      }
    }
    const m = new THREE.Matrix4();
    const matte = std(0xffffff, 0.84, 0.08);
    const glow = new THREE.MeshBasicMaterial();
    for (const [key, blocks] of this.chunks) {
      const isLit = key.endsWith('/lit');
      const casts = key.endsWith('/solid');
      const mesh = new THREE.InstancedMesh(cube, isLit ? glow : matte, blocks.length);
      mesh.castShadow = casts;
      mesh.receiveShadow = !isLit;
      blocks.forEach(({ x, y, z, w, h, d, color }, i) => {
        mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
        mesh.setColorAt(i, new THREE.Color(color));
      });
      mesh.computeBoundingSphere();
      (key.startsWith('cages') ? this.cages : key.startsWith('below') ? this.basement : this.group).add(mesh);
    }
    this.chunks.clear();
  }

  update(focus: Point, destroyed = false, stolen = false) {
    this.cages.scale.y = destroyed ? 0.08 : 1;
    this.cages.position.y = destroyed ? -STOREY * 0.92 : 0;
    this.basement.visible = elevation(focus) < 0 || this.world.tileAt(focus).char === '^';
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
    kind: 'solid' | 'noshadow' | 'lit' = 'solid',
  ) {
    const key = [
      this.buildingCages ? 'cages' : y < -0.15 ? 'below' : 'above',
      Math.floor(x / 24),
      Math.floor(z / 24),
      kind,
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
