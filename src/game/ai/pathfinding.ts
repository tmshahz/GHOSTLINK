import { floorOf, sameFloor, type Point } from '../level/types';
import type { World } from '../sim/world';
import { distance } from '../stealth/perception';

export const guardRadius = 0.26;

/** Sweep a square around the segment. Conservative at corners, including exact diagonals. */
export function clearPath(world: World, a: Point, b: Point) {
  if (!sameFloor(a, b)) return false;
  const r = guardRadius;
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const maxX = Math.floor(Math.max(a.x, b.x) + r),
    maxZ = Math.floor(Math.max(a.z, b.z) + r);
  for (let z = Math.floor(Math.min(a.z, b.z) - r); z <= maxZ; z++) {
    for (let x = Math.floor(Math.min(a.x, b.x) - r); x <= maxX; x++) {
      if (world.isWalkable({ x, z, floor: floorOf(a) })) continue;
      const x1 = dx ? (x - r - a.x) / dx : -Infinity;
      const x2 = dx ? (x + 1 + r - a.x) / dx : Infinity;
      const z1 = dz ? (z - r - a.z) / dz : -Infinity;
      const z2 = dz ? (z + 1 + r - a.z) / dz : Infinity;
      if (Math.max(0, Math.min(x1, x2), Math.min(z1, z2)) <= Math.min(1, Math.max(x1, x2), Math.max(z1, z2)))
        return false;
    }
  }
  return true;
}

/** A* over a stack of grids. A search touches only visited cells. A bounded
 * mission-local cache is discarded whenever a door changes. Inter-floor
 * neighbours exist only at authored stair and ladder endpoints. */
export class Pathfinder {
  private world?: World;
  private revision = -1;
  private cache = new Map<string, Point[] | null>();
  private links = new Map<number, number[]>();
  private parent = new Int32Array(0);
  private cost = new Float64Array(0);
  private seen = new Int32Array(0);
  private generation = 0;
  private stride: number;
  // Stagger expensive replans during mass alerts. Short unobstructed legs
  // and calls from route validation do not consume the guard budget.
  private searchesLeft = Infinity;
  beginTick() {
    this.searchesLeft = 2;
  }
  private heap: { id: number; score: number }[] = [];

  constructor(
    private width: number,
    height: number,
  ) {
    this.stride = width * height;
  }

  private key(p: Point) {
    return this.world!.floors.indexOf(floorOf(p)) * this.stride + Math.floor(p.z) * this.width + Math.floor(p.x);
  }
  private point(id: number): Point {
    return {
      floor: this.world!.floors[Math.floor(id / this.stride)],
      x: (id % this.width) + 0.5,
      z: Math.floor((id % this.stride) / this.width) + 0.5,
    };
  }

  private init(world: World) {
    if (this.world !== world) {
      this.world = world;
      const n = this.stride * world.floors.length;
      this.cost = new Float64Array(n);
      this.parent = new Int32Array(n);
      this.seen = new Int32Array(n);
      this.links.clear();
      for (const { kind, from, to } of world.links) {
        if (kind !== 'stairs' && kind !== 'ladder') continue;
        // The pump basement has no guard navigation, even as a shortcut.
        if (world.level.targets && (floorOf(from) < 0 || floorOf(to) < 0)) continue;
        const a = this.key(from);
        this.links.set(a, [...(this.links.get(a) ?? []), this.key(to)]);
      }
      this.revision = -1;
    }
    if (this.revision !== world.revision) {
      this.cache.clear();
      this.revision = world.revision;
    }
  }

  private push(id: number, score: number) {
    const h = this.heap;
    let i = h.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (h[p].score <= score) break;
      h[i] = h[p];
      i = p;
    }
    h[i] = { id, score };
  }
  private pop() {
    const h = this.heap,
      first = h[0],
      last = h.pop()!;
    if (h.length) {
      let i = 0;
      while (i * 2 + 1 < h.length) {
        let j = i * 2 + 1;
        if (j + 1 < h.length && h[j + 1].score < h[j].score) j++;
        if (last.score <= h[j].score) break;
        h[i] = h[j];
        i = j;
      }
      h[i] = last;
    }
    return first.id;
  }

  /** undefined means retry on the next tick, null means unreachable. */
  find(world: World, from: Point, to: Point): Point[] | null | undefined {
    if (!world.isWalkable(from) || !world.isWalkable(to)) return null;
    if (clearPath(world, from, to)) return [{ ...to }];
    this.init(world);
    const k = [floorOf(from), from.x, from.z, floorOf(to), to.x, to.z].join('/');
    if (this.cache.has(k)) return this.cache.get(k)?.slice() ?? null;
    if (this.searchesLeft <= 0) return undefined;
    this.searchesLeft--;
    const result = this.search(world, from, to);
    if (this.cache.size >= 512) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(k, result);
    return result?.slice() ?? null;
  }

  private search(world: World, from: Point, to: Point) {
    const start = this.key(from),
      goal = this.key(to),
      gen = ++this.generation;
    const { cost, seen, parent, width } = this;
    const tx = Math.floor(to.x),
      tz = Math.floor(to.z);
    this.heap.length = 0;
    cost[start] = 0;
    seen[start] = gen;
    this.push(start, 0);
    const walk = (x: number, z: number, f: number) => {
      const t = world.tile(x, z, f);
      return t.walkable && t.char !== 'v';
    };
    const visit = (current: number, next: number, step: number, x: number, z: number, f: number) => {
      const value = cost[current] + step;
      if (seen[next] === -gen || (seen[next] === gen && value >= cost[next])) return;
      cost[next] = value;
      seen[next] = gen;
      parent[next] = current;
      const dx = Math.abs(tx - x),
        dz = Math.abs(tz - z);
      this.push(
        next,
        value + 1.18 * (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz) + 2 * Math.abs(f - floorOf(to))),
      );
    };
    while (this.heap.length) {
      const current = this.pop();
      if (current === goal) return this.smooth(world, start, goal, from, to);
      if (seen[current] === -gen) continue;
      seen[current] = -gen;
      const x = current % width,
        z = Math.floor((current % this.stride) / width),
        f = world.floors[Math.floor(current / this.stride)];
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            nz = z + dz;
          if (!walk(nx, nz, f)) continue;
          if (dx && dz && (!walk(nx, z, f) || !walk(x, nz, f))) continue;
          visit(current, current + dz * width + dx, dx && dz ? Math.SQRT2 : 1, nx, nz, f);
        }
      for (const next of this.links.get(current) ?? []) {
        const p = this.point(next);
        if (world.isWalkable(p)) visit(current, next, 4, Math.floor(p.x), Math.floor(p.z), floorOf(p));
      }
    }
    return null;
  }

  private smooth(world: World, start: number, goal: number, from: Point, to: Point) {
    const raw: Point[] = [];
    for (let i = goal; ; i = this.parent[i]) {
      raw.push(this.point(i));
      if (i === start) break;
    }
    raw.reverse();
    if (clearPath(world, raw.at(-1)!, to)) raw.push({ ...to });
    const path: Point[] = [];
    let anchor = from;
    for (let i = 0; i < raw.length;) {
      let j = i;
      if (sameFloor(anchor, raw[i])) {
        // Never skip the endpoints of a floor transition.
        while (j + 1 < raw.length && sameFloor(anchor, raw[j + 1]) && clearPath(world, anchor, raw[j + 1])) j++;
      }
      if (!sameFloor(anchor, raw[j]) || distance(anchor, raw[j]) > 0.0001) path.push(raw[j]);
      anchor = raw[j];
      i = j + 1;
    }
    return path.length ? path : [anchor];
  }
}
