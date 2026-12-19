import type { DeviceType, ItemKind, NetworkZoneId, Vec2 } from '../../shared/events';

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

/** A room inside a building. Used for wall cutaway, phone map labels and AI search areas. */
export interface RoomDefinition extends Rect {
  id: string;
  name: string;
  building: string;
}

export interface ItemPickup {
  id: string;
  kind: ItemKind;
  position: Vec2;
  /** Rounds / charges granted. Defaults to 1. */
  amount?: number;
}

interface DeviceBase {
  id: string;
  type: DeviceType;
  name: string;
  position: Vec2;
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

export interface PatrolPoint {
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
  spawn: Vec2;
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
  /** Buildings (roof + wall height). */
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
