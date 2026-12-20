/**
 * How the phone reads level tiles. The game's legend (src/game/level/legend.ts) is the source
 * of truth; this table maps its characters to what the phone map draws. Characters the phone
 * doesn't know fall back to a neutral floor, so a new tile never breaks the map.
 *
 * v3 characters used by the mock estate (keep in step with the game's legend when it lands):
 *   '"' grass   ':' gravel path   '~' water   '=' deck / pier   't' tree or hedge (tall)
 *   's' stairs  'H' ladder        'c' climb spot   'w' window   'v' crawl tile (prone only)
 *   'b' balcony / terrace (open-air floor on an upper storey)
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
  | 'balcony';

const KIND: Record<string, TileKind> = {
  ' ': 'void',
  ',': 'ground',
  P: 'ground',
  '"': 'grass',
  ':': 'path',
  '~': 'water',
  '=': 'deck',
  '.': 'floor',
  _: 'doorway',
  X: 'exit',
  '#': 'wall',
  F: 'fence',
  C: 'low',
  k: 'low',
  A: 'low',
  R: 'tall',
  T: 'tall',
  S: 'tall',
  V: 'tall',
  t: 'tree',
  D: 'door',
  s: 'stairs',
  H: 'ladder',
  c: 'climb',
  w: 'window',
  v: 'crawl',
  b: 'balcony',
};

export function tileKind(ch: string): TileKind {
  return KIND[ch] ?? 'floor';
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
  balcony: '#101d24',
};

/** Blocks every line of sight (used by the mock's cameras). */
export function blocksSight(kind: TileKind): boolean {
  return kind === 'wall' || kind === 'tall' || kind === 'tree';
}

export function lowCover(kind: TileKind): boolean {
  return kind === 'low';
}
