import { type Point as Vec2 } from '../level/types';
import type { World } from '../sim/world';

/** Traverse tile boundaries in ray order, returning a point just before the first obstruction. */
export function endpoint(world: World, from: Vec2, aim: Vec2, range: number, dart: boolean): Vec2 | null {
  const dx = aim.x - from.x, dz = aim.z - from.z;
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length < 0.001) return null;
  const ux = dx / length, uz = dz / length;
  let limit = dart ? range : Math.min(length, range);
  let x = Math.floor(from.x), z = Math.floor(from.z);
  const sx = Math.sign(dx), sz = Math.sign(dz);
  let nextX = ux ? (x + (sx > 0 ? 1 : 0) - from.x) / ux : Infinity;
  let nextZ = uz ? (z + (sz > 0 ? 1 : 0) - from.z) / uz : Infinity;
  while (Math.min(nextX, nextZ) <= limit) {
    const t = Math.min(nextX, nextZ);
    if (t === nextX) {
      x += sx;
      nextX += Math.abs(1 / ux);
    }
    if (t === nextZ) {
      z += sz;
      nextZ += Math.abs(1 / uz);
    }
    const tile = world.tile(x, z, from.floor);
    if (!tile.walkable && !(dart && tile.lowCover)) {
      limit = Math.max(0, t - 0.01);
      break;
    }
  }
  return { ...from, x: from.x + ux * limit, z: from.z + uz * limit };
}
