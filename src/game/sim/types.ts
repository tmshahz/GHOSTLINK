/**
 * Runtime simulation types shared by the sim core, the AI/stealth systems and the renderer.
 * Angle convention: radians, direction = (cos a, sin a) in (x, z). See shared/events.ts.
 */
import type {
  AlertLevel,
  InventoryItem,
  ItemKind,
  MissionStatus,
  NetworkZoneId,
  Stance,
  Vec2,
} from '../../shared/events';
import type {
  Point,
  Link,
  CameraDevice,
  DeviceDefinition,
  DoorDevice,
  LightDevice,
  TerminalDevice,
} from '../level/types';
import type { World } from './world';

export type GuardMood = 'patrol' | 'suspicious' | 'investigate' | 'search' | 'alert' | 'returning' | 'down';

export interface PlayerState {
  health: number;
  maxHealth: number;
  hit?: { at: number; from: Point };
  marker?: { at: number; head: boolean };
  aiming: boolean;
  action?: { pose: 'takedown' | 'place' | 'throw'; until: number };
  travel?: { link: Link; start: number; duration: number };
  position: Point;
  /** Current velocity (m/s). */
  velocity: Vec2;
  facing: number;
  stance: Stance;
  sprinting: boolean;
  /** Phone engaged for a hack/device command: cannot move, world slowed. */
  uplink: boolean;
  /** Terminal id in range, or null. */
  accessPoint: string | null;
  radius: number;
  /** Room id (null outdoors or in a doorway). */
  room: string | null;
  /** Personal flashlight. Lights the way, but a lit operative is easy to see (perception should treat light >= 0.6). */
  flashlight: boolean;
  inventory: InventoryItem[];
  equipped: ItemKind | null;
}

export interface GuardState {
  aimingAt?: number;
  fired?: { at: number; target: Point };
  wakes?: number;
  coughing?: boolean;
  /** Small idle act, set by the guard brain and animated by the renderer. */
  gesture?: 'talk' | 'listen' | 'smoke' | 'shelter' | 'radio' | 'look-around';
  heavy?: boolean;
  tagged?: boolean;
  dead?: boolean;
  staggered?: boolean;
  crossing?: { from: Point; to: Point; start: number; end: number };
  id: string;
  position: Point;
  facing: number;
  mood: GuardMood;
  /** 0..1 how close this guard is to fully spotting the player. Not shown on desktop. */
  suspicion: number;
  /** Current walk speed (m/s), used by the renderer for animation. */
  speed: number;
  flashlightOn: boolean;
  /** Vision parameters, exposed for debug rendering. */
  visionRange: number;
  visionFov: number;
  /** Optional short bark the renderer shows as a subtitle ("...hello?"). */
  bark?: { text: string; until: number };
}

/** Anything that is noticing the operative right now. Drives the awareness arcs on screen. */
export interface Watcher {
  id: string;
  kind: 'guard' | 'camera' | 'drone';
  position: Point;
  /** 0..1, 1 = fully spotted. */
  level: number;
}

export interface SoundEvent {
  position: Point;
  /** Audible radius in metres. */
  radius: number;
  /** 0..1 */
  intensity: number;
  category: 'footstep' | 'sprint' | 'door' | 'impact' | 'machinery' | 'voice';
  /** Mission time when emitted. */
  time: number;
  source: 'player' | 'guard' | 'device';
}

export interface LightRuntime {
  def: LightDevice;
  on: boolean;
  /** An EMP temporarily prevents remote toggles. */
  empUntil?: number;
  /** Seconds since last toggle (for flicker). */
  sinceToggle: number;
}

export type CameraMode = 'online' | 'disabled' | 'looped';

export interface CameraRuntime {
  def: CameraDevice;
  mode: CameraMode;
  /** Mission time when a disable/loop ends. */
  modeUntil: number;
  /** Current look direction (radians), updated by the sweep. */
  facing: number;
}

export interface TerminalRuntime {
  def: TerminalDevice;
}

export interface DoorRuntime {
  def: DoorDevice;
  locked: boolean;
}

export interface DeviceRegistry {
  lights: LightRuntime[];
  cameras: CameraRuntime[];
  terminals: TerminalRuntime[];
  doors: DoorRuntime[];
  byId: Map<string, LightRuntime | CameraRuntime | TerminalRuntime | DoorRuntime>;
  defs: DeviceDefinition[];
}

export interface MissionState {
  status: MissionStatus;
  reason?: string;
}

export type GuardStimulus =
  | { kind: 'hit'; guardId: string; head?: boolean; method: 'pistol' | 'knife' | 'knuckles' | 'c4' }
  | { kind: 'camera'; position: Point }
  | { kind: 'dart'; guardId: string; head?: boolean }
  | { kind: 'emp'; position: Point; radius: number };

export interface Prisoner {
  position: Point;
  facing: number;
  freed: boolean;
  following: boolean;
  rescued: boolean;
}

/** Read/write view of the world passed to AI and stealth systems every tick. */
export interface SimContext {
  prisoner?: Prisoner;
  stats: NonNullable<import('../../shared/events').CompanionSnapshot['mission']['stats']>;
  /** Consumed at the next guard update, including sightings from the previous tick. */
  stimuli: GuardStimulus[];
  world: World;
  /** Mission time (scaled seconds). */
  time: number;
  player: PlayerState;
  devices: DeviceRegistry;
  /** Sounds emitted during this tick. */
  sounds: readonly SoundEvent[];
  /** Gameplay light level 0..1 at a ground point (respects device state and walls). */
  lightAt(p: Point): number;
  alertLevel: AlertLevel;
  raiseAlert(level: AlertLevel, reason: string): void;
  damage(amount: number, from: Point, cause: string): boolean;
  score(id: string, dead: boolean): void;
  failMission(reason: string): void;
  /** Zones Ghostlink controls. */
  zones: ReadonlySet<NetworkZoneId>;
  emitSound(e: Omit<SoundEvent, 'time'>): void;
  /** Current guard states (read-only view; the guard system owns them). */
  guards: readonly GuardState[];
  /** Short line for the phone's comms feed. */
  say(from: 'handler' | 'system' | 'intercept', text: string): void;
}

/** Implemented in src/game/ai (Codex lane). */
export interface GuardSystem {
  threat: import('../../shared/events').Threat;
  lastKnown: import('../../shared/events').CompanionSnapshot['lastKnown'];
  readonly guards: readonly GuardState[];
  update(dt: number, ctx: SimContext): void;
}

/** Implemented in src/game/stealth (Codex lane): cameras watching, tracking info for the phone. */
export interface StealthSystem {
  update(dt: number, ctx: SimContext, guards: readonly GuardState[]): void;
}
