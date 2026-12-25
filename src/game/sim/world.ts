/**
 * Static world queries over the tile grid: movement collision, line of sight,
 * indoor/outdoor, surfaces. Pure and headless (no Three.js) so AI and tests can use it.
 *
 * Light is NOT here because it depends on device state; see Simulation.lightAt().
 */
import type { Vec2 } from '../../shared/events';
import { LOCKED_DOOR, tileInfo, type TileInfo } from '../level/legend';
import { floorOf, sameFloor, STOREY, type Point, type LevelDefinition, type Link } from '../level/types';

export interface LineOfSightOptions {
  /** True when the target is crouched: low cover (crates, desks) then blocks the line. */
  lowCoverBlocks?: boolean;
}

const LOCKED_GATE: TileInfo = { ...LOCKED_DOOR, blocksSight: false, height: 2.5 };

export class World {
  readonly width: number;
  readonly height: number;
  private grids = new Map<number, TileInfo[]>();
  readonly links: Link[] = [];
  readonly searchPoints: Point[] = [];
  readonly floors: number[];
  revision = 0;
  readonly smoke: { centre: Point; radius: number; until: number }[] = [];

  // Smoke interrupts vision, but never intercepts bullets, light or sound.
  obscured(a: Point, b: Point = a) {
    return this.smoke.some(({ centre, radius }) => {
      if (!sameFloor(a, centre) && !sameFloor(b, centre)) return false;
      const x = b.x - a.x,
        z = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((centre.x - a.x) * x + (centre.z - a.z) * z) / (x * x + z * z || 1)));
      return Math.hypot(a.x + x * t - centre.x, a.z + z * t - centre.z) <= radius;
    });
  }

  constructor(readonly level: LevelDefinition) {
    this.height = level.tiles.length;
    this.width = Math.max(...level.tiles.map((r) => r.length));
    const paint = (rows: string[], f: number, x: number, z: number) => {
      let grid = this.grids.get(f);
      if (!grid) this.grids.set(f, (grid = []));
      rows.forEach((row, dz) => {
        for (let dx = 0; dx < row.length; dx++) grid![(z + dz) * this.width + x + dx] = tileInfo(row[dx]);
      });
    };
    paint(level.tiles, 0, 0, 0);
    for (const b of level.buildings ?? []) for (const f of b.floors) paint(f.tiles, f.index, b.x, b.z);
    this.floors = [...this.grids.keys()];
    for (const f of this.floors) {
      this.grids.get(f)!.forEach((tile, i) => {
        if (tile.char !== 'v') return;
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const p = { x: (i % this.width) + 0.5 + dx, z: Math.floor(i / this.width) + 0.5 + dz, floor: f };
          if (this.isWalkable(p)) this.searchPoints.push(p);
        }
      });
    }
    for (const link of level.links ?? []) {
      if (link.kind === 'stairs' || link.kind === 'ladder') this.searchPoints.push(link.from, link.to);
      if (link.kind === 'climb' || link.kind === 'ledge') this.searchPoints.push(link.to);
      this.links.push(link);
      if (link.kind !== 'drop')
        this.links.push({
          from: link.to,
          to: link.from,
          kind: link.kind === 'climb' || link.kind === 'ledge' ? 'drop' : link.kind,
        });
    }
  }

  reset(fresh: World) {
    this.grids = fresh.grids;
    this.smoke.length = 0;
    this.revision++;
  }

  tile(tx: number, tz: number, floor = 0): TileInfo {
    if (tx < 0 || tz < 0 || tx >= this.width || tz >= this.height) return tileInfo(' ');
    return this.grids.get(floor)?.[tz * this.width + tx] ?? tileInfo(' ');
  }

  setDoorLocked(p: Point, locked: boolean): void {
    const grid = this.grids.get(floorOf(p))!;
    const i = Math.floor(p.z) * this.width + Math.floor(p.x);
    const barred =
      this.level.targets &&
      this.level.devices.some(
        (d) => d.id === 'warehouse-cage' && sameFloor(d.position, p) && d.position.x === p.x && d.position.z === p.z,
      );
    const tile = !locked ? tileInfo('D') : barred ? LOCKED_GATE : LOCKED_DOOR;
    if (grid[i] !== tile) this.revision++;
    grid[i] = tile;
  }

  collapseCages(target: Point) {
    const grid = this.grids.get(floorOf(target));
    if (!grid) return;
    grid.forEach((tile, i) => {
      if (
        tile.char === 'G' &&
        Math.hypot((i % this.width) + 0.5 - target.x, Math.floor(i / this.width) + 0.5 - target.z) < 10
      )
        grid[i] = tileInfo('.');
    });
    this.revision++;
  }

  tileAt(p: Point): TileInfo {
    return this.tile(Math.floor(p.x), Math.floor(p.z), floorOf(p));
  }

  isWalkable(p: Point, prone = false): boolean {
    const tile = this.tileAt(p);
    return tile.walkable && (prone || tile.char !== 'v');
  }

  interiorAt(p: Point) {
    const buildings = this.level.buildings ?? this.level.interiors;
    if (this.tileAt(p).char === ' ') return null;
    for (const r of buildings) {
      if (p.x >= r.x && p.x < r.x + r.w && p.z >= r.z && p.z < r.z + r.h) return r;
    }
    return null;
  }

  roomAt(p: Point) {
    const b = this.interiorAt(p);
    const rooms = b && 'floors' in b ? b.floors.find((f) => f.index === floorOf(p))?.rooms : this.level.rooms;
    return rooms?.find((r) => p.x >= r.x && p.x < r.x + r.w && p.z >= r.z && p.z < r.z + r.h) ?? null;
  }

  isIndoor(p: Point): boolean {
    return this.interiorAt(p) !== null && !['=', 'D', 'v', 'W'].includes(this.tileAt(p).char);
  }

  /** The camera boom samples the same solids as movement, plus ceilings and duct roofs. */
  cameraBlocked(x: number, y: number, z: number, floor: number) {
    const h = y - floor * STOREY;
    const p = { x, z, floor };
    const tile = this.tileAt(p);
    if (h < 0.1 && tile.char !== ' ') return true;
    if (tile.char === 'v') return h > 0.68;
    if (h > STOREY - 0.16 && this.isIndoor(p)) return true;
    return tile.height > 0 && h <= tile.height + 0.1;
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
  moveCircle(pos: Point, delta: Vec2, r: number, prone = false): Point {
    const len = Math.hypot(delta.x, delta.z);
    const steps = Math.max(1, Math.ceil(len / 0.2));
    let p = { ...pos };
    for (let i = 0; i < steps; i++) {
      p = this.resolve({ ...p, x: p.x + delta.x / steps, z: p.z }, r, prone);
      p = this.resolve({ ...p, x: p.x, z: p.z + delta.z / steps }, r, prone);
    }
    return p;
  }

  /** Push a circle out of any blocked tiles it overlaps. */
  private resolve(p: Point, r: number, prone: boolean): Point {
    const out = { ...p };
    for (let pass = 0; pass < 2; pass++) {
      const x0 = Math.floor(out.x - r);
      const x1 = Math.floor(out.x + r);
      const z0 = Math.floor(out.z - r);
      const z1 = Math.floor(out.z + r);
      for (let tz = z0; tz <= z1; tz++) {
        for (let tx = x0; tx <= x1; tx++) {
          const tile = this.tile(tx, tz, floorOf(p));
          if (tile.walkable && (prone || tile.char !== 'v')) continue;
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
  hasLineOfSight(from: Point, to: Point, opts: LineOfSightOptions = {}): boolean {
    if (!sameFloor(from, to)) {
      // Adjacent floors only. Split the eye ray at the slab. It must pass
      // through an open stairwell or through air beyond a terrace edge.
      const [lo, hi] = floorOf(from) < floorOf(to) ? [from, to] : [to, from];
      if (floorOf(hi) - floorOf(lo) !== 1) return false;
      const mid = { x: (lo.x + hi.x) / 2, z: (lo.z + hi.z) / 2, floor: floorOf(hi) };
      const upper = this.tileAt(mid).char;
      const lower = { ...mid, floor: floorOf(lo) };
      const atrium =
        upper === ' ' &&
        floorOf(hi) === 1 &&
        this.isIndoor(lower) &&
        this.interiorAt(hi)?.id === this.interiorAt(lower)?.id;
      if (!atrium && upper !== '^' && upper !== 'o' && !(upper === ' ' && this.tileAt(hi).char === '=' && !this.isIndoor(lower)))
        return false;
      return (
        !this.tileAt(lower).blocksSight && this.hasLineOfSight(lo, lower, opts) && this.hasLineOfSight(mid, hi, opts)
      );
    }
    if ((this.tileAt(from).char === 'v') !== (this.tileAt(to).char === 'v')) return false;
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
      const t = this.tile(tx, tz, floorOf(from));
      if (t.blocksSight || (t.char === 'v' && this.tileAt(from).char !== 'v')) return false;
      if (opts.lowCoverBlocks && t.lowCover) return false;
    }
    return true;
  }
}
