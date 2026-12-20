/**
 * Tiny ASCII grid builder for the mock estate. All coordinates are WORLD tiles;
 * the grid knows its own origin, so a building floor can be drawn in world space.
 */
export class Grid {
  private cells: string[][];

  constructor(
    readonly x0: number,
    readonly z0: number,
    readonly w: number,
    readonly h: number,
    fill = ' ',
  ) {
    this.cells = Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
  }

  inside(x: number, z: number): boolean {
    return x >= this.x0 && x < this.x0 + this.w && z >= this.z0 && z < this.z0 + this.h;
  }

  get(x: number, z: number): string {
    return this.inside(x, z) ? this.cells[z - this.z0][x - this.x0] : ' ';
  }

  set(x: number, z: number, ch: string): this {
    if (this.inside(x, z)) this.cells[z - this.z0][x - this.x0] = ch;
    return this;
  }

  /** Filled rectangle x..x+w-1, z..z+h-1. */
  fill(x: number, z: number, w: number, h: number, ch: string): this {
    for (let r = z; r < z + h; r++) for (let c = x; c < x + w; c++) this.set(c, r, ch);
    return this;
  }

  /** Rectangle outline. */
  box(x: number, z: number, w: number, h: number, ch = '#'): this {
    this.hline(x, z, w, ch).hline(x, z + h - 1, w, ch);
    return this.vline(x, z, h, ch).vline(x + w - 1, z, h, ch);
  }

  hline(x: number, z: number, len: number, ch = '#'): this {
    return this.fill(x, z, len, 1, ch);
  }

  vline(x: number, z: number, len: number, ch = '#'): this {
    return this.fill(x, z, 1, len, ch);
  }

  /** Replace only tiles that currently hold `from`. */
  replace(x: number, z: number, w: number, h: number, from: string, to: string): this {
    for (let r = z; r < z + h; r++) for (let c = x; c < x + w; c++) if (this.get(c, r) === from) this.set(c, r, to);
    return this;
  }

  /** Copy every non-void tile of another grid onto this one. */
  stamp(other: Grid): this {
    for (let r = 0; r < other.h; r++) {
      for (let c = 0; c < other.w; c++) {
        const ch = other.cells[r][c];
        if (ch !== ' ') this.set(other.x0 + c, other.z0 + r, ch);
      }
    }
    return this;
  }

  rows(): string[] {
    return this.cells.map((r) => r.join(''));
  }
}

/** Deterministic RNG (mulberry32), same as the hacking minigames use. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
