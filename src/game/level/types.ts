/**
 * Author in world metres. tiles = outdoor grid, P = spawn. Each building overlays
 * its rectangle with equally sized ASCII floors (spaces on upper floors are air).
 * Floor 0 shares the outdoor grid. Floor n starts at n * STOREY metres. Room
 * labels, devices, waypoints and link endpoints are absolute, usually tile centres.
 * Omitted floor means 0. Each link is reversible except a drop. Climbing back
 * down a climb is a drop. Mark the upper landing of stairs/ladders with ^.
 * ledge = a pull-up onto a terrace or low roof, one floor up; like climb, going back is a drop.
 * leap = a jump across a gap of up to 3 m on one floor; reversible.
 * Stairs run in a straight line from the foot to the landing. On the upper floor, mark
 * every tile over the steps with o, so nothing covers them.
 * A window W is solid to movement, crossed by a window link between its two sides.
 * A run of v tiles needs no link unless it also changes elevation.
 */
import type { BuildingSnapshot, DeviceType, ItemKind, NetworkZoneId, Vec2 } from '../../shared/events';

export interface Point extends Vec2 {
  floor?: number;
}
export interface Link {
  kind: 'stairs' | 'ladder' | 'climb' | 'drop' | 'window' | 'drain' | 'ledge' | 'leap';
  from: Point;
  to: Point;
  /** Stairs only: tread width in metres. */
  width?: number;
  /** Ladders only: direction from the ladder to the wall it is fixed to (radians). */
  face?: number;
}
export const STOREY = 3.2;
export const floorOf = (p: Point) => p.floor ?? 0;
export const elevation = (p: Point) => floorOf(p) * STOREY;
export const sameFloor = (a: Point, b: Point) => floorOf(a) === floorOf(b);
export const centre = (x: number, z: number, floor = 0): Point => ({ x: x + 0.5, z: z + 0.5, floor });

/** Axis-aligned rectangle on the ground plane, in tiles/metres. */
export interface Rect {
  x: number;
  z: number;
  w: number;
  h: number;
}

export interface InteriorDefinition extends Rect {
  id: string;
  name: string;
  /** Wall height for this building, metres. */
  wallHeight: number;
}

/** A room inside a building. Used for phone map labels and AI search areas. */
export interface RoomDefinition extends Rect {
  id: string;
  name: string;
  building: string;
}

export interface ItemPickup {
  id: string;
  kind: ItemKind;
  position: Point;
  /** Rounds / charges granted. Defaults to 1. */
  amount?: number;
}

interface DeviceBase {
  id: string;
  type: DeviceType;
  name: string;
  position: Point;
  networkZone: NetworkZoneId;
}

export interface LightDevice extends DeviceBase {
  type: 'light';
  /** Mounting height of the fixture (metres). */
  height: number;
  /** Gameplay light radius (metres). Inside it, lightAt() rises toward `intensity`. */
  radius: number;
  /** Gameplay brightness 0..1 at the centre. */
  intensity: number;
  color: number;
  fixture: 'fluorescent' | 'pole' | 'flood' | 'desk' | 'beacon';
  on: boolean;
  castShadow?: boolean;
  /** Toggle this entire floor circuit. */
  fuse?: boolean;
}

export interface CameraDevice extends DeviceBase {
  type: 'camera';
  height: number;
  /** Centre direction of the sweep (radians, see events.ts angle convention). */
  facing: number;
  /** Half-width of the sweep arc (radians). */
  sweep: number;
  /** Seconds for one full left->right->left cycle. */
  sweepPeriod: number;
  /** Vision cone */
  fov: number;
  range: number;
}

export interface TerminalDevice extends DeviceBase {
  type: 'terminal';
  /** Ghostlink can breach this zone from here. */
  grantsZone: NetworkZoneId;
  /** How close the operative must be (metres). */
  useRadius: number;
}

export interface DoorDevice extends DeviceBase {
  type: 'door';
  locked: boolean;
  /** Reaching this door completes the room/milestone. */
  isExit?: boolean;
}

export type DeviceDefinition = LightDevice | CameraDevice | TerminalDevice | DoorDevice;

export interface PatrolPoint extends Point {
  x: number;
  z: number;
  /** Seconds to wait here. */
  wait?: number;
  /** Direction to look while waiting (radians). */
  look?: number;
}

export interface GuardDefinition {
  id: string;
  type: 'standard' | 'specialist' | 'heavy' | 'commander';
  name: string;
  spawn: Point;
  route: PatrolPoint[];
  /** Loop back to start (true) or ping-pong (false). */
  loop: boolean;
  networkZone: NetworkZoneId;
  equipment: string[];
}

export interface LevelDefinition {
  id: string;
  name: string;
  objective: string;
  /** ASCII map, one string per row (z), one char per tile (x). See legend.ts. */
  tiles: string[];
  buildings?: BuildingSnapshot[];
  links?: Link[];
  extraction?: Point;
  targets?: { data: Point; prisoner: Point; dungeon: Point };
  /** Legacy Annex rectangles and ground labels. */
  interiors: InteriorDefinition[];
  /** Rooms inside buildings (floor rectangles, walls excluded). */
  rooms: RoomDefinition[];
  /** Base light 0..1 when no fixture reaches a point. */
  ambient: { outdoor: number; indoor: number };
  devices: DeviceDefinition[];
  guards: GuardDefinition[];
  /** Items lying in the level. */
  items: ItemPickup[];
  /** What the operative carries at the start. */
  startingLoadout: { kind: ItemKind; amount: number }[];
  /** Zones Ghostlink controls at mission start (the handler pre-compromised them). */
  startingZones: NetworkZoneId[];
}

export interface EstatePlan {
  building: BuildingSnapshot;
  devices: DeviceDefinition[];
  links: Link[];
  // Name, storey, role, then stops [column, row, wait in seconds, gaze in radians].
  patrols: [string, number, GuardDefinition['type'], [number, number, number, number][]][];
}
