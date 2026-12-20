/**
 * Camera geometry for the mock feeds (pure, no DOM): grid raycasting, line of sight,
 * who a camera can see, and where they land in the image. feedCanvas.ts paints with it.
 */
import { blocksSight, lowCover, tileKind } from '../map/tiles';

export type TileLookup = (x: number, z: number) => string;

export interface FeedCamera {
  x: number;
  z: number;
  facing: number;
  fov: number;
  range: number;
}

export interface RayHit {
  /** Distance along the ray to where it enters the tile. */
  dist: number;
  ch: string;
  /** 0 = crossed an x edge, 1 = a z edge (for shading). */
  side: 0 | 1;
  tx: number;
  tz: number;
}

/** Image projection constants: a camera mounted high and tilted down a little. */
export const CAM_HEIGHT = 2.6;
export const HORIZON = 0.36;

export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function focal(width: number, fov: number): number {
  return width / 2 / Math.tan(fov / 2);
}

/**
 * Walk the grid along one ray (DDA). Returns every tile that stands up from the floor
 * (low cover, tall props, walls), nearest first, stopping at the first one that blocks sight.
 */
export function castRay(get: TileLookup, ox: number, oz: number, angle: number, maxDist: number, maxHits = 6): RayHit[] {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  let mx = Math.floor(ox);
  let mz = Math.floor(oz);
  const ddx = dx === 0 ? 1e30 : Math.abs(1 / dx);
  const ddz = dz === 0 ? 1e30 : Math.abs(1 / dz);
  const sx = dx < 0 ? -1 : 1;
  const sz = dz < 0 ? -1 : 1;
  let sdx = dx < 0 ? (ox - mx) * ddx : (mx + 1 - ox) * ddx;
  let sdz = dz < 0 ? (oz - mz) * ddz : (mz + 1 - oz) * ddz;
  const hits: RayHit[] = [];
  let prev = '';
  for (let i = 0; i < 512; i++) {
    let side: 0 | 1;
    let dist: number;
    if (sdx < sdz) {
      dist = sdx;
      sdx += ddx;
      mx += sx;
      side = 0;
    } else {
      dist = sdz;
      sdz += ddz;
      mz += sz;
      side = 1;
    }
    if (dist > maxDist) break;
    const ch = get(mx, mz);
    const kind = tileKind(ch);
    if (blocksSight(kind)) {
      hits.push({ dist, ch, side, tx: mx, tz: mz });
      break;
    }
    if ((lowCover(kind) || kind === 'door' || kind === 'window' || kind === 'fence') && ch !== prev) {
      hits.push({ dist, ch, side, tx: mx, tz: mz });
      if (hits.length >= maxHits) break;
    }
    prev = lowCover(kind) || kind === 'door' || kind === 'window' || kind === 'fence' ? ch : '';
  }
  return hits;
}

/** True if nothing that blocks sight lies between a and b. */
export function lineOfSight(get: TileLookup, ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.ceil(d / 0.25);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(ax + (bx - ax) * t);
    const z = Math.floor(az + (bz - az) * t);
    if (x === Math.floor(bx) && z === Math.floor(bz)) continue;
    if (blocksSight(tileKind(get(x, z)))) return false;
  }
  return true;
}

/** Can this camera see a point (same floor assumed)? */
export function cameraSees(get: TileLookup, cam: FeedCamera, x: number, z: number): boolean {
  const d = Math.hypot(x - cam.x, z - cam.z);
  if (d > cam.range || d < 0.3) return false;
  const rel = angleDiff(Math.atan2(z - cam.z, x - cam.x), cam.facing);
  if (Math.abs(rel) > cam.fov / 2) return false;
  return lineOfSight(get, cam.x, cam.z, x, z);
}

/** Where a standing figure (1.8 m tall) at (x, z) lands in a width×height image, as a 0..1 box. */
export function projectFigure(cam: FeedCamera, x: number, z: number, width: number, height: number, figureH = 1.8): { box: [number, number, number, number]; perp: number; cx: number } | null {
  const d = Math.hypot(x - cam.x, z - cam.z);
  const rel = angleDiff(Math.atan2(z - cam.z, x - cam.x), cam.facing);
  if (Math.abs(rel) >= Math.PI / 2) return null;
  const perp = Math.max(0.4, d * Math.cos(rel));
  const f = focal(width, cam.fov);
  const cx = width / 2 + Math.tan(rel) * f;
  const hy = height * HORIZON;
  const bottom = hy + (CAM_HEIGHT * f) / perp;
  const top = hy + ((CAM_HEIGHT - figureH) * f) / perp;
  const w = (0.75 * f) / perp;
  let u = (cx - w / 2) / width;
  let v = top / height;
  let bw = w / width;
  let bh = (bottom - top) / height;
  // Clip to the image.
  if (u < 0) {
    bw += u;
    u = 0;
  }
  if (v < 0) {
    bh += v;
    v = 0;
  }
  bw = Math.min(bw, 1 - u);
  bh = Math.min(bh, 1 - v);
  if (bw <= 0.005 || bh <= 0.005) return null;
  return { box: [round3(u), round3(v), round3(bw), round3(bh)], perp, cx };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
