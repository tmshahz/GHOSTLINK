/**
 * How the phone reads level tiles. The game's legend (src/game/level/legend.ts) is the source
 * of truth; this table maps its characters to what the phone map draws. Characters the phone
 * doesn't know fall back to a neutral floor, so a new tile never breaks the map.
 *
 * From the game's legend: ' ' void, ',' 'P' ground, '.' floor, '_' doorway, 'X' exit, '#' wall,
 * 'F' fence, 'G' cage, 'C' 'k' 'A' 'J' low cover, 'h' hedge, 'R' 'T' 'S' 'V' tall, 'D' door,
 * 'g' garden, 'p' path, 'b' boardwalk, '~' water, '=' terrace, '^' stair or ladder landing,
 * 'o' stairwell opening,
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
  o: 'stairs',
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
  ground: '#13171c',
  grass: '#101815',
  path: '#1d2126',
  water: '#0f1f2f',
  deck: '#2b2419',
  floor: '#1a1e24',
  doorway: '#262b32',
  exit: '#17352a',
  wall: '#857a66',
  fence: '#4b473e',
  low: '#2d3137',
  tall: '#3c3f44',
  tree: '#18261d',
  door: '#8a6a3c',
  stairs: '#2f474d',
  ladder: '#2f5256',
  climb: '#1f5a63',
  window: '#558c95',
  crawl: '#40341f',
  terrace: '#22262c',
  hedge: '#213526',
};

/** Blocks every line of sight (used by the mock's cameras). */
export function blocksSight(kind: TileKind): boolean {
  return kind === 'wall' || kind === 'tall' || kind === 'tree';
}

export function lowCover(kind: TileKind): boolean {
  return kind === 'low' || kind === 'hedge';
}
