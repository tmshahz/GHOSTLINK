/**
 * Static world queries over the tile grid: movement collision, line of sight,
 * indoor/outdoor, surfaces. Pure and headless (no Three.js) so AI and tests can use it.
 *
 * Light is NOT here because it depends on device state; see Simulation.lightAt().
 */
import type { Vec2 } from '../../shared/events';
import { LOCKED_DOOR, tileInfo, type TileInfo } from '../level/legend';
import type { InteriorDefinition, LevelDefinition, RoomDefinition } from '../level/types';

export interface LineOfSightOptions {
  /** True when the target is crouched: low cover (crates, desks) then blocks the line. */
  lowCoverBlocks?: boolean;
}

export class World {
  readonly width: number;
  readonly height: number;
  private grid: TileInfo[];
  /** Dynamic tile overrides (locked doors). Key = tz * width + tx. */
  private overrides = new Map<number, TileInfo>();

  constructor(readonly level: LevelDefinition) {
    this.height = level.tiles.length;
    this.width = Math.max(...level.tiles.map((r) => r.length));
    this.grid = [];
    for (let z = 0; z < this.height; z++) {
      for (let x = 0; x < this.width; x++) this.grid.push(tileInfo(level.tiles[z][x] ?? ' '));
    }
  }

  tile(tx: number, tz: number): TileInfo {
    if (tx < 0 || tz < 0 || tx >= this.width || tz >= this.height) return tileInfo(' ');
    const i = tz * this.width + tx;
    return this.overrides.get(i) ?? this.grid[i];
  }

  /** Lock (wall) or unlock (walkable) the door on a 'D' tile. */
  setDoorLocked(p: Vec2, locked: boolean): void {
    const i = Math.floor(p.z) * this.width + Math.floor(p.x);
    if (locked) this.overrides.set(i, LOCKED_DOOR);
    else this.overrides.delete(i);
  }

  tileAt(p: Vec2): TileInfo {
    return this.tile(Math.floor(p.x), Math.floor(p.z));
  }

  isWalkable(p: Vec2): boolean {
    return this.tileAt(p).walkable;
  }

  interiorAt(p: Vec2): InteriorDefinition | null {
    for (const r of this.level.interiors) {
      if (p.x >= r.x && p.x < r.x + r.w && p.z >= r.z && p.z < r.z + r.h) return r;
    }
    return null;
  }

  roomAt(p: Vec2): RoomDefinition | null {
    for (const r of this.level.rooms) {
      if (p.x >= r.x && p.x < r.x + r.w && p.z >= r.z && p.z < r.z + r.h) return r;
    }
    return null;
  }

  isIndoor(p: Vec2): boolean {
    return this.interiorAt(p) !== null;
  }

  /** Find every spawn char in the map. */
  findChar(ch: string): Vec2[] {
    const out: Vec2[] = [];
    this.level.tiles.forEach((row, z) => {
      for (let x = 0; x < row.length; x++) if (row[x] === ch) out.push({ x: x + 0.5, z: z + 0.5 });
    });
    return out;
  }

  /**
   * Move a circle (radius r) from `pos` by `delta`, sliding along blocked tiles.
   * Returns the new position. Axis-separated, sub-stepped so fast moves cannot tunnel.
   */
  moveCircle(pos: Vec2, delta: Vec2, r: number): Vec2 {
    const len = Math.hypot(delta.x, delta.z);
    const steps = Math.max(1, Math.ceil(len / 0.2));
    let p = { x: pos.x, z: pos.z };
    for (let i = 0; i < steps; i++) {
      p = this.resolve({ x: p.x + delta.x / steps, z: p.z }, r);
      p = this.resolve({ x: p.x, z: p.z + delta.z / steps }, r);
    }
    return p;
  }

  /** Push a circle out of any blocked tiles it overlaps. */
  private resolve(p: Vec2, r: number): Vec2 {
    const out = { x: p.x, z: p.z };
    for (let pass = 0; pass < 2; pass++) {
      const x0 = Math.floor(out.x - r);
      const x1 = Math.floor(out.x + r);
      const z0 = Math.floor(out.z - r);
      const z1 = Math.floor(out.z + r);
      for (let tz = z0; tz <= z1; tz++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (this.tile(tx, tz).walkable) continue;
          const cx = Math.max(tx, Math.min(out.x, tx + 1));
          const cz = Math.max(tz, Math.min(out.z, tz + 1));
          const dx = out.x - cx;
          const dz = out.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          if (d2 > 1e-10) {
            const d = Math.sqrt(d2);
            out.x = cx + (dx / d) * r;
            out.z = cz + (dz / d) * r;
          } else {
            // Centre is inside the tile: push out along the shallowest axis.
            const left = out.x - tx;
            const right = tx + 1 - out.x;
            const up = out.z - tz;
            const down = tz + 1 - out.z;
            const m = Math.min(left, right, up, down);
            if (m === left) out.x = tx - r;
            else if (m === right) out.x = tx + 1 + r;
            else if (m === up) out.z = tz - r;
            else out.z = tz + 1 + r;
          }
        }
      }
    }
    return out;
  }

  /**
   * Grid line of sight between two ground points (Amanatides & Woo traversal).
   * The tiles containing `from` and `to` themselves never block.
   */
  hasLineOfSight(from: Vec2, to: Vec2, opts: LineOfSightOptions = {}): boolean {
    let tx = Math.floor(from.x);
    let tz = Math.floor(from.z);
    const endX = Math.floor(to.x);
    const endZ = Math.floor(to.z);
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
    const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;
    let tMaxX = stepX > 0 ? (tx + 1 - from.x) * tDeltaX : stepX < 0 ? (from.x - tx) * tDeltaX : Infinity;
    let tMaxZ = stepZ > 0 ? (tz + 1 - from.z) * tDeltaZ : stepZ < 0 ? (from.z - tz) * tDeltaZ : Infinity;

    for (let guard = 0; guard < 4096; guard++) {
      if (tx === endX && tz === endZ) return true;
      if (tMaxX < tMaxZ) {
        tMaxX += tDeltaX;
        tx += stepX;
      } else {
        tMaxZ += tDeltaZ;
        tz += stepZ;
      }
      if (tx === endX && tz === endZ) return true;
      const t = this.tile(tx, tz);
      if (t.blocksSight) return false;
      if (opts.lowCoverBlocks && t.lowCover) return false;
    }
    return true;
  }
}
