/**
 * Runtime simulation types shared by the sim core, the AI/stealth systems and the renderer.
 * Angle convention: radians, direction = (cos a, sin a) in (x, z). See shared/events.ts.
 */
import type { AlertLevel, MissionStatus, NetworkZoneId, Stance, Vec2 } from '../../shared/events';
import type { CameraDevice, DeviceDefinition, DoorDevice, LightDevice, TerminalDevice } from '../level/types';
import type { World } from './world';

export type GuardMood = 'patrol' | 'suspicious' | 'investigate' | 'search' | 'alert' | 'returning' | 'down';

export interface PlayerState {
  position: Vec2;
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
}

export interface GuardState {
  id: string;
  position: Vec2;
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

export interface SoundEvent {
  position: Vec2;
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

/** Read/write view of the world passed to AI and stealth systems every tick. */
export interface SimContext {
  world: World;
  /** Mission time (scaled seconds). */
  time: number;
  player: PlayerState;
  devices: DeviceRegistry;
  /** Sounds emitted during this tick. */
  sounds: readonly SoundEvent[];
  /** Gameplay light level 0..1 at a ground point (respects device state and walls). */
  lightAt(p: Vec2): number;
  alertLevel: AlertLevel;
  raiseAlert(level: AlertLevel, reason: string): void;
  /** Ends the mission in failure (e.g. guard catches the player). */
  failMission(reason: string): void;
  /** Zones Ghostlink controls. */
  zones: ReadonlySet<NetworkZoneId>;
  emitSound(e: Omit<SoundEvent, 'time'>): void;
}

/** Implemented in src/game/ai (Codex lane). */
export interface GuardSystem {
  readonly guards: readonly GuardState[];
  update(dt: number, ctx: SimContext): void;
}

/** Implemented in src/game/stealth (Codex lane): cameras watching, tracking info for the phone. */
export interface StealthSystem {
  update(dt: number, ctx: SimContext, guards: readonly GuardState[]): void;
  /** Enemies Ghostlink currently has information about (for the phone). */
  trackedEnemies(time: number): import('../../shared/events').TrackedEnemy[];
}
