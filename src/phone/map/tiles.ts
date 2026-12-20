/**
 * How the phone reads level tiles. The game's legend (src/game/level/legend.ts) is the source
 * of truth; this table maps its characters to what the phone map draws. Characters the phone
 * doesn't know fall back to a neutral floor, so a new tile never breaks the map.
 *
 * From the game's legend: ' ' void, ',' 'P' ground, '.' floor, '_' doorway, 'X' exit, '#' wall,
 * 'F' fence, 'G' cage, 'C' 'k' 'A' 'J' low cover, 'h' hedge, 'R' 'T' 'S' 'V' tall, 'D' door,
 * 'g' garden, 'p' path, 'b' boardwalk, '~' water, '=' terrace, '^' stair or ladder landing,
 * 'W' window, 'v' crawl duct.
 * Phone-only extras the mock uses (the game draws these as props or links, not tiles):
 * 't' tree, 'H' ladder, 'c' climb spot.
 */
export type TileKind =
  | 'void'
  | 'ground'
  | 'grass'
  | 'path'
  | 'water'
  | 'deck'
  | 'floor'
  | 'doorway'
  | 'exit'
  | 'wall'
  | 'fence'
  | 'low'
  | 'tall'
  | 'tree'
  | 'door'
  | 'stairs'
  | 'ladder'
  | 'climb'
  | 'window'
  | 'crawl'
  | 'terrace'
  | 'hedge';

const KIND: Record<string, TileKind> = {
  ' ': 'void',
  ',': 'ground',
  P: 'ground',
  g: 'grass',
  p: 'path',
  b: 'deck',
  '~': 'water',
  '=': 'terrace',
  '.': 'floor',
  _: 'doorway',
  X: 'exit',
  '#': 'wall',
  F: 'fence',
  G: 'fence',
  C: 'low',
  k: 'low',
  A: 'low',
  J: 'low',
  h: 'hedge',
  R: 'tall',
  T: 'tall',
  S: 'tall',
  V: 'tall',
  D: 'door',
  '^': 'stairs',
  W: 'window',
  v: 'crawl',
  t: 'tree',
  H: 'ladder',
  c: 'climb',
};

export function tileKind(ch: string): TileKind {
  return KIND[ch] ?? 'floor';
}

/** True when the phone has its own entry for this character (instead of the floor fallback). */
export function knowsTile(ch: string): boolean {
  return Object.prototype.hasOwnProperty.call(KIND, ch);
}

export const TILE_COLOR: Record<TileKind, string | null> = {
  void: null,
  ground: '#0f171d',
  grass: '#0a1511',
  path: '#151c1f',
  water: '#04101b',
  deck: '#1b1812',
  floor: '#14222a',
  doorway: '#1a2c35',
  exit: '#123a26',
  wall: '#3a5a6a',
  fence: '#22343e',
  low: '#1f3846',
  tall: '#29404d',
  tree: '#12291e',
  door: '#4a6a78',
  stairs: '#1f4250',
  ladder: '#2b4b3c',
  climb: '#1d5566',
  window: '#4b7f96',
  crawl: '#3d3220',
  terrace: '#101d24',
  hedge: '#173523',
};

/** Blocks every line of sight (used by the mock's cameras). */
export function blocksSight(kind: TileKind): boolean {
  return kind === 'wall' || kind === 'tall' || kind === 'tree';
}

export function lowCover(kind: TileKind): boolean {
  return kind === 'low' || kind === 'hedge';
}
