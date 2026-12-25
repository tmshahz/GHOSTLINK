/**
 * Tile legend for ASCII level maps. One character = one 1x1 metre tile.
 *
 *   ' '  void (outside the playable map)
 *   ','  outdoor ground (asphalt)
 *   '.'  indoor floor (concrete)
 *   '_'  doorway / open threshold (walkable)
 *   'v'  low crawl duct, prone only
 *   '='  open-air terrace
 *   '^'  stairwell / ladder landing
 *   'o'  stairwell opening: a hole in an upper floor above the steps below. No slab, no walking
 *   'W'  vaultable window (link required)
 *   g garden, h hedge, p path, b boardwalk, ~ water, J jetty post, G cage
 *   'P'  player spawn (outdoor ground)
 *   'X'  exit door (walkable trigger, completes the milestone)
 *   '#'  wall            - blocks movement and sight
 *   'F'  chain fence     - blocks movement, NOT sight
 *   'C'  crate           - low cover: blocks movement; hides a CROUCHED target
 *   'k'  desk            - low cover
 *   'A'  terminal desk   - low cover (Ghostlink access point sits here)
 *   'R'  server rack     - tall: blocks movement and sight
 *   'T'  vehicle         - tall: blocks movement and sight
 *   'S'  shelf / cabinet - tall: blocks movement and sight
 *   'V'  vending machine - tall: blocks movement and sight (glows)
 *   'D'  door            - a door device sits here; walkable when unlocked, a wall when locked
 */

export type Surface = 'asphalt' | 'concrete' | 'metal' | 'none';

export interface TileInfo {
  char: string;
  walkable: boolean;
  /** Blocks every line of sight. */
  blocksSight: boolean;
  /** Blocks line of sight only to/from crouched targets. */
  lowCover: boolean;
  surface: Surface;
  /** Visual height of the blocker (metres). 0 for floor tiles. */
  height: number;
}

const T = (
  char: string,
  walkable: boolean,
  blocksSight: boolean,
  lowCover: boolean,
  surface: Surface,
  height: number,
): TileInfo => ({
  char,
  walkable,
  blocksSight,
  lowCover,
  surface,
  height,
});

export const LEGEND: Record<string, TileInfo> = {
  ' ': T(' ', false, false, false, 'none', 0),
  ',': T(',', true, false, false, 'asphalt', 0),
  '.': T('.', true, false, false, 'concrete', 0),
  _: T('_', true, false, false, 'metal', 0),
  v: T('v', true, false, false, 'metal', 0),
  '=': T('=', true, false, false, 'concrete', 0),
  '^': T('^', true, false, false, 'metal', 0),
  o: T('o', false, false, false, 'none', 0),
  W: T('W', false, false, true, 'none', 0.82),
  g: T('g', true, false, false, 'asphalt', 0),
  h: T('h', false, false, true, 'none', 1.1),
  p: T('p', true, false, false, 'concrete', 0),
  b: T('b', true, false, false, 'metal', 0),
  '~': T('~', false, false, false, 'none', 0),
  J: T('J', false, false, true, 'none', 0.9),
  G: T('G', false, false, false, 'none', 2.55),
  P: T('P', true, false, false, 'asphalt', 0),
  X: T('X', true, false, false, 'metal', 0),
  '#': T('#', false, true, false, 'none', 3.2),
  F: T('F', false, false, false, 'none', 2.4),
  C: T('C', false, false, true, 'none', 0.95),
  k: T('k', false, false, true, 'none', 0.8),
  A: T('A', false, false, true, 'none', 0.9),
  R: T('R', false, true, false, 'none', 2.2),
  T: T('T', false, true, false, 'none', 2.4),
  S: T('S', false, true, false, 'none', 2.0),
  V: T('V', false, true, false, 'none', 1.9),
  D: T('D', true, false, false, 'metal', 0),
};

/** What a 'D' tile becomes while its door is locked. */
export const LOCKED_DOOR: TileInfo = T('D', false, true, false, 'metal', 3.2);

export function tileInfo(char: string): TileInfo {
  return LEGEND[char] ?? LEGEND[' '];
}
