import * as THREE from 'three';
import { elevation, STOREY, type Point } from '../level/types';
import type { World } from '../sim/world';
import { createProp } from './models';
import { std } from './materials';

const surfaces: Record<string, number> = {
  g: 0x33483e,
  p: 0x657076,
  b: 0x795c47,
  P: 0x796148,
  '~': 0x12354a,
  ',': 0x414a54,
  '.': 0x58616a,
  '=': 0x677785,
  _: 0x6f7372,
  v: 0x465767,
};
const solids: Record<string, number> = {
  h: 0x355539,
  J: 0x674831,
  '#': 0x566576,
  C: 0x756044,
  k: 0x6f5943,
  R: 0x1d2830,
  T: 0x32404b,
  S: 0x475042,
  F: 0x394c57,
  W: 0x566576,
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
          if (c === '~' || c === 'J') this.box(cx, y - 0.36, cz, w, 0.1, 1, base);
          else if (c === 'b' || c === 'P') {
            this.box(cx, y - 0.12, cz, w, 0.24, 0.98, base);
            if (z >= 164 && z % 4 === 0)
              for (const side of [-1, 1])
                this.box(cx + side * (w / 2 - 0.18), y + 0.01, cz, 0.12, 0.02, 0.86, 0x6dddf5, true);
          } else if (c !== '^') this.box(cx, y - 0.055, cz, w, 0.11, 1, base);
          if (c === ',' && x <= 120 && x + w > 120 && z % 5 < 3) this.box(120.5, y + 0.01, cz, 0.13, 0.02, 1, 0xaa935d);
          if (world.interiorAt({ x: x + 0.5, z: cz, floor }) && c !== '=' && world.tile(x, z, floor + 1).char === ' ') {
            this.box(cx, y + STOREY - 0.06, cz, w, 0.12, 1, 0x424c57);
          }
          if (c === 'G') {
            this.buildingCages = true;
            for (let i = 0; i < w * 5; i++) this.box(x + i / 5, y + 1.25, cz, 0.045, 2.5, 0.05, 0x47413f);
            this.box(cx, y + 2.5, cz, w, 0.1, 0.12, 0x494543);
            for (let i = 0; i < 12; i++)
              this.box(cx + (i % 2) * 0.025, y + 2.4 - i * 0.09, cz + 0.2, 0.07, 0.105, 0.045, 0x827c6a);
            this.buildingCages = false;
          } else if (c === 'J') {
            this.box(cx, y + 0.35, cz, 0.35, 1.5, 0.35, 0x846854);
            this.box(cx, y + 1.06, cz, 0.36, 0.1, 0.36, 0xffcb85, true);
          } else if (c === 'T') {
            this.box(cx, y + 1.12, cz, w, 2.24, 1, 0x36404b);
            this.box(cx, y + 1.69, cz, w + 0.03, 0.54, 1.02, 0x121d27);
            this.box(cx, y + 0.3, cz, w + 0.015, 0.52, 1.01, 0x15191d);
          } else if (c === 'F') {
            for (let i = 0; i < w; i++) this.box(x + i + 0.5, y + 1.1, cz, 0.09, 2.2, 0.09, 0x334958);
            for (const h of [0.5, 1.95]) this.box(cx, y + h, cz, w, 0.07, 0.08, 0x66798b);
          } else if (c === 'v') {
            this.box(cx, y + 2, cz, w, 2.4, 1, 0x283746);
            this.box(cx, y + 0.81, cz, w + 0.03, 0.06, 1.03, 0x78ffe1, true);
          } else if (tile.height) {
            this.box(cx, y + tile.height / 2, cz, w, tile.height, 1, solids[c] ?? 0x515c61);
            if (c === '#') {
              this.box(cx, y + 0.16, cz, w + 0.018, 0.31, 1.018, 0x303d48);
              this.box(cx, y + 2.8, cz, w + 0.025, 0.17, 1.025, 0x3b4856);
            }
            if (c === 'W') {
              this.box(cx, y + 0.84, cz, 1.04, 0.06, 1.04, 0xffcf80, true);
              this.box(cx, y + 2.85, cz, 1, 0.7, 1, 0x405060);
            }
            if (c === 'C' || c === 'R')
              this.box(cx, y + tile.height - 0.18, cz, 1.02, 0.07, 1.02, c === 'R' ? 0x80edff : 0xac905c, c === 'R');
          }
          x += w;
        }
    }
    for (const { from, to, kind } of world.level.links ?? []) {
      if (kind === 'window' || kind === 'drop') continue;
      const x = from.x,
        z = from.z,
        y = elevation(from);
      for (const p of [from, to]) this.box(p.x, elevation(p) + 0.02, p.z, 0.92, 0.035, 0.92, 0x399eae, true);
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
            i % 2 ? 0x657789 : 0x4d6377,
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
        for (let i = 1; i < 9; i++) this.box(x, y + i * 0.35, z, 0.52, 0.055, 0.19, 0xfab457, true);
      }
    }
    // Warm fascia marks occupied levels. Thin rails leave a gap at climb landings.
    for (const b of world.level.buildings ?? []) {
      for (const f of b.floors) {
        if (f.index < 0) continue;
        const z = f.tiles.map((row) => row.includes('#')).lastIndexOf(true) + b.z + 1;
        const row = f.tiles[z - 1 - b.z],
          left = b.x + row.indexOf('#'),
          right = b.x + row.lastIndexOf('#') + 1;
        const y = f.index * STOREY;
        this.box((left + right) / 2, y + 2.98, z + 0.045, right - left, 0.07, 0.09, 0xcfaa79, true);
        for (let x = left + 1; x < right; x += 5) {
          if (row[x - b.x] !== '#') continue;
          this.box(x + 0.5, y + 1.5, z, 0.22, 3, 0.18, 0x354456);
        }
        if (f.index > 0) {
          const edge = f.tiles.map((row) => row.includes('=')).lastIndexOf(true) + b.z + 0.96;
          for (let x = b.x; x < b.x + b.w; x++) {
            if (f.tiles[Math.floor(edge) - b.z][x - b.x] !== '=') continue;
            if (world.links.some((l) => l.kind === 'drop' && l.from.floor === f.index && Math.abs(l.from.x - x - 0.5) < 2))
              continue;
            this.box(x + 0.5, y + 0.86, edge, 1, 0.07, 0.08, 0x728496);
            if (x % 2 === 0) this.box(x + 0.5, y + 0.44, edge, 0.065, 0.88, 0.065, 0x374452);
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
        [targets.data, 0x54f5ff],
        [targets.dungeon, 0xffb651],
      ] as const) {
        this.buildingCages = p === targets.dungeon;
        this.box(p.x, elevation(p) + 0.44, p.z, 0.68, 0.88, 0.65, 0x273341);
        this.box(p.x, elevation(p) + 0.87, p.z, 0.7, 0.08, 0.67, c, true);
      }
      this.buildingCages = false;
      const dock = world.level.extraction!;
      for (const side of [-1, 1]) {
        this.box(dock.x + side * 2, 0.02, dock.z, 0.09, 0.03, 4, 0x69dfef, true);
        this.box(dock.x, 0.02, dock.z + side * 2, 4, 0.03, 0.09, 0x69dfef, true);
      }
    }
    const m = new THREE.Matrix4();
    const matte = std(0xffffff),
      glow = new THREE.MeshBasicMaterial();
    for (const [key, blocks] of this.chunks) {
      const mesh = new THREE.InstancedMesh(cube, key.endsWith('lit') ? glow : matte, blocks.length);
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

  private box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, lit = false) {
    const key = [
      this.buildingCages ? 'cages' : y < -0.15 ? 'below' : 'above',
      Math.floor(x / 24),
      Math.floor(z / 24),
      lit ? 'lit' : 'solid',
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
