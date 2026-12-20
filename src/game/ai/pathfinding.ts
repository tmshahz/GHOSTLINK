import { floorOf, sameFloor, type Point as Vec2 } from '../level/types';
import type { World } from '../sim/world';
import { distance } from '../stealth/perception';

export const guardRadius = 0.26;

/** Sweep a square around the segment. Conservative at corners, including exact diagonals. */
export function clearPath(world: World, a: Vec2, b: Vec2) {
  if (!sameFloor(a,b)) return false;
  const r = guardRadius;
  const dx = b.x - a.x, dz = b.z - a.z;
  const maxX = Math.floor(Math.max(a.x, b.x) + r), maxZ = Math.floor(Math.max(a.z, b.z) + r);
  for (let z = Math.floor(Math.min(a.z, b.z) - r); z <= maxZ; z++) {
    for (let x = Math.floor(Math.min(a.x, b.x) - r); x <= maxX; x++) {
      if (world.isWalkable({x,z,floor:floorOf(a)})) continue;
      const x1 = dx ? (x - r - a.x) / dx : -Infinity;
      const x2 = dx ? (x + 1 + r - a.x) / dx : Infinity;
      const z1 = dz ? (z - r - a.z) / dz : -Infinity;
      const z2 = dz ? (z + 1 + r - a.z) / dz : Infinity;
      if (Math.max(0, Math.min(x1, x2), Math.min(z1, z2)) <= Math.min(1, Math.max(x1, x2), Math.max(z1, z2))) return false;
    }
  }
  return true;
}

/** One workspace per mission. Paths are retained by guards until the goal or door state changes. */
export class Pathfinder {
  private costs: Float64Array;
  private scores: Float64Array;
  private parent: Int32Array;
  private closed: Uint8Array;
  private open: number[] = [];

  constructor(private width: number, height: number) {
    const n = width * height;
    this.costs = new Float64Array(n);
    this.scores = new Float64Array(n);
    this.parent = new Int32Array(n);
    this.closed = new Uint8Array(n);
  }

  find(world: World, from: Vec2, to: Vec2): Vec2[] | null {
    const floor = floorOf(from);
    if (!sameFloor(from,to) || !world.isWalkable(to)) return null;
    if (clearPath(world, from, to)) return [{ ...to }];
    const { width, costs, scores, parent, closed, open } = this;
    const tx = Math.floor(to.x), tz = Math.floor(to.z);
    const goal = tz * width + tx;
    const start = Math.floor(from.z) * width + Math.floor(from.x);
    costs.fill(Infinity);
    closed.fill(0);
    costs[start] = scores[start] = 0;
    open.length = 0;
    open.push(start);
    while (open.length) {
      let best = 0;
      for (let i = 1; i < open.length; i++) if (scores[open[i]] < scores[open[best]]) best = i;
      const current = open[best];
      open[best] = open[open.length - 1];
      open.pop();
      if (current === goal) {
        const reverse: Vec2[] = [];
        for (let i = goal; ; i = parent[i]) {
          reverse.push({ floor, x: i % width + 0.5, z: Math.floor(i / width) + 0.5 });
          if (i === start) break;
        }
        // Impacts can land flush against a wall. Approach the tile centre in that case.
        if (clearPath(world, reverse[0], to)) reverse.unshift({ ...to });
        const path: Vec2[] = [];
        let anchor = from;
        for (let i = reverse.length - 1; i >= 0;) {
          let j = 0;
          while (j < i && !clearPath(world, anchor, reverse[j])) j++;
          anchor = reverse[j];
          if (!path.length || distance(path[path.length - 1], anchor) > 0.001) path.push(anchor);
          i = j - 1;
        }
        return path;
      }
      closed[current] = 1;
      const x = current % width, z = Math.floor(current / width);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, nz = z + dz;
          const next = nz * width + nx;
          if (closed[next] || !world.isWalkable({x:nx,z:nz,floor})) continue;
          if (dx && dz && (!world.isWalkable({x:nx,z,floor}) || !world.isWalkable({x,z:nz,floor}))) continue;
          const cost = costs[current] + (dx && dz ? Math.SQRT2 : 1);
          if (cost >= costs[next]) continue;
          if (costs[next] === Infinity) open.push(next);
          parent[next] = current;
          costs[next] = cost;
          scores[next] = cost + Math.hypot(tx - nx, tz - nz);
        }
      }
    }
    return null;
  }
}
