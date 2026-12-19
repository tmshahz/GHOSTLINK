/**
 * THE CONTRACT between the desktop game and the phone companion.
 *
 * Every message that crosses the relay is one of the types below.
 * Rules:
 *  - The desktop game is authoritative. The phone only displays state and REQUESTS things.
 *  - Coordinates are world metres on the ground plane: x = east, z = south. 1 tile = 1 metre.
 *  - Angles are radians on the ground plane: direction = (cos a, sin a) in (x, z).
 *  - Change this file deliberately: both apps depend on it. Bump PROTOCOL_VERSION on breaking changes.
 */

export const PROTOCOL_VERSION = 1;

export interface Vec2 {
  x: number;
  z: number;
}

export type NetworkZoneId = 'admin' | 'security' | 'utilities' | 'vault';
export type Stance = 'stand' | 'crouch';
export type AlertLevel = 0 | 1 | 2 | 3;
export type DeviceType = 'camera' | 'door' | 'light' | 'terminal' | 'sensor';
export type MissionStatus = 'briefing' | 'active' | 'complete' | 'failed';

/** Static facility layout, sent once when the phone links (and again on reconnect). */
export interface MapSnapshot {
  levelId: string;
  name: string;
  width: number;
  height: number;
  /** ASCII rows, same legend as the level file (see src/game/level/legend.ts). */
  tiles: string[];
  interiors: { id: string; name: string; x: number; z: number; w: number; h: number }[];
}

export interface DeviceSnapshot {
  id: string;
  type: DeviceType;
  name: string;
  zone: NetworkZoneId;
  position: Vec2;
  /** Device-specific state, e.g. { on: true } for lights, { mode: 'disabled', secondsLeft: 12 } for cameras. */
  state: Record<string, string | number | boolean>;
  /** Actions the phone may currently request with REQUEST_DEVICE_ACTION. Empty if the zone is not controlled. */
  actions: string[];
}

export type TrackConfidence = 'confirmed' | 'stale';
export type TrackSource = 'camera' | 'sensor' | 'radio' | 'tag' | 'scan';

export interface TrackedEnemy {
  id: string;
  position: Vec2;
  facing: number;
  confidence: TrackConfidence;
  /** Mission time (seconds) when last confirmed. Phone uses it to fade stale markers. */
  lastSeenAt: number;
  source: TrackSource;
}

export interface CompanionSnapshot {
  /** Mission time in seconds (scaled game time). */
  time: number;
  mission: { status: MissionStatus; objective: string };
  player: {
    position: Vec2;
    facing: number;
    stance: Stance;
    /** True while the operative is in the uplink stance (phone engaged). */
    uplink: boolean;
    /** Access point (terminal device id) the operative is close enough to use, or null. */
    accessPoint: string | null;
  };
  alertLevel: AlertLevel;
  /** Network trace 0..100. */
  trace: number;
  /** Zones Ghostlink currently controls. */
  zones: NetworkZoneId[];
  devices: DeviceSnapshot[];
  /** Only enemies Ghostlink has earned information about. Never the full guard list. */
  enemies: TrackedEnemy[];
}

export type HackOutcome = 'clean' | 'noisy' | 'partial' | 'failed' | 'aborted';

export interface HackResult {
  outcome: HackOutcome;
  /** Trace the minigame generated, 0..100. */
  traceAdded: number;
  durationMs: number;
}

export interface IntelEntry {
  id: string;
  title: string;
  body: string;
  category: 'comms' | 'personnel' | 'code' | 'schedule' | 'evidence';
}

export interface CommsMessage {
  id: string;
  from: 'handler' | 'system' | 'intercept';
  text: string;
  time: number;
}

// ---------------------------------------------------------------------------
// Phone -> Game
// ---------------------------------------------------------------------------

export type CompanionToGameEvent =
  | { type: 'HELLO'; protocol: number }
  | { type: 'PHONE_ENGAGED'; mode: 'map' | 'hack' | 'device' }
  | { type: 'PHONE_RELEASED' }
  | { type: 'REQUEST_DEVICE_ACTION'; requestId: string; deviceId: string; action: string }
  | {
      type: 'HACK_COMPLETED';
      requestId: string;
      /** Terminal device the hack was run through. */
      accessPointId: string;
      /** Device the hack targets (e.g. a camera). */
      targetDeviceId: string;
      result: HackResult;
    };

// ---------------------------------------------------------------------------
// Game -> Phone
// ---------------------------------------------------------------------------

export type GameToCompanionEvent =
  | { type: 'MAP'; map: MapSnapshot }
  | { type: 'SESSION_STATE'; state: CompanionSnapshot }
  | { type: 'ALERT_LEVEL_CHANGED'; level: AlertLevel; reason: string }
  | { type: 'INTEL_DISCOVERED'; intel: IntelEntry }
  | { type: 'COMMS'; message: CommsMessage }
  | { type: 'ACTION_RESULT'; requestId: string; accepted: boolean; reason?: string };

/** How often the game sends SESSION_STATE (Hz). Discrete events are sent immediately. */
export const SNAPSHOT_HZ = 5;
