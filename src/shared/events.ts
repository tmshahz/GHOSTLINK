/**
 * THE CONTRACT between the desktop game and the phone companion.
 *
 * Every message that crosses the relay is one of the types below.
 * Rules:
 *  - The desktop game is authoritative. The phone only displays state and REQUESTS things.
 *  - Coordinates are world metres on the ground plane: x = east, z = south. 1 tile = 1 metre.
 *  - Angles are radians on the ground plane: direction = (cos a, sin a) in (x, z).
 *  - Change this file deliberately: both apps depend on it. Bump PROTOCOL_VERSION on breaking changes.
 *
 * v3 (docs/vision-v2.md): floors and buildings, tagging, camera feeds on the phone, placed
 * devices fired from the phone, building breach without terminals, quick camera hacks.
 * Both sides speak v3. The v3 fields stay optional in the types, but the v3 game always sends
 * them. Two v2 leftovers remain only because the game's Annex test fixture still uses them:
 * `player.accessPoint` (now optional; the phone ignores it) and the 'terminal' device type.
 * They go when the game drops terminals. HACK_COMPLETED is gone: use HACK_FINISHED.
 */

export const PROTOCOL_VERSION = 3;

export interface Vec2 {
  x: number;
  z: number;
}

/** A network the phone can own. v3: 'exterior' (owned from the start) and one per building id. */
export type NetworkZoneId = 'admin' | 'security' | 'utilities' | 'vault' | 'exterior' | (string & {});
export type Stance = 'stand' | 'crouch' | 'prone';
export type AlertLevel = 0 | 1 | 2 | 3;
/** 'drone' = a flying patrol camera on the exterior network. state: { mode: 'online' | 'disabled' | 'down' }, action 'disable'.
 *  'charge' = a device the operative placed in the world (C4, noise-maker, EMP). 'terminal': v2, only in the Annex test fixture; remove with it. */
export type DeviceType = 'camera' | 'door' | 'light' | 'terminal' | 'sensor' | 'charge' | 'drone';
export type MissionStatus = 'briefing' | 'active' | 'complete' | 'failed';
export type ItemKind =
  | 'tranq-pistol'
  | 'tranq-darts'
  | 'pistol'
  | 'pistol-ammo'
  | 'knife'
  | 'knuckles'
  | 'binoculars'
  | 'noise-maker'
  | 'emp'
  | 'c4'
  /** Thrown smoke grenade. */
  | 'smoke'
  /** Pickup only: heals to full when collected, never enters the inventory. */
  | 'medkit'
  /** 016-018: worn goggles. Equipping puts them on, so they use the item slot. */
  | 'night-vision'
  | 'thermal';

/** Floor index inside a building: -1 basement, 0 ground, 1 first floor, ... Outdoors is 0. */
export type FloorIndex = number;

/** One floor of a building. Its tiles cover the building's rectangle only. */
export interface FloorSnapshot {
  index: FloorIndex;
  name: string;
  /** ASCII rows over the building rectangle (x..x+w, z..z+h), same legend as the level. */
  tiles: string[];
  rooms: { id: string; name: string; x: number; z: number; w: number; h: number }[];
}

export interface BuildingSnapshot {
  id: string;
  name: string;
  /** Rectangle on the ground plane (world metres) the floors are drawn over. */
  x: number;
  z: number;
  w: number;
  h: number;
  floors: FloorSnapshot[];
}

/** One entry of the operative's kit. 'tranq-darts' pickups are added to the pistol's count. */
export interface InventoryItem {
  kind: ItemKind;
  name: string;
  /** Rounds (pistol) or charges (gadgets). */
  count: number;
}

/** Static facility layout, sent once when the phone links (and again on reconnect). */
export interface MapSnapshot {
  levelId: string;
  name: string;
  width: number;
  height: number;
  /** ASCII rows, same legend as the level file (see src/game/level/legend.ts). */
  tiles: string[];
  interiors: { id: string; name: string; x: number; z: number; w: number; h: number }[];
  /** Rooms (floor rectangles) for labels. */
  rooms: { id: string; name: string; x: number; z: number; w: number; h: number }[];
  /** v3: buildings with every floor. `tiles` above is then the outdoor ground (floor 0). */
  buildings?: BuildingSnapshot[];
  /** v3: where the mission starts and ends (extraction). */
  extraction?: Vec2;
}

export interface DeviceSnapshot {
  id: string;
  type: DeviceType;
  name: string;
  zone: NetworkZoneId;
  position: Vec2;
  /** Device-specific state, e.g. { on: true } for lights, { mode: 'disabled', secondsLeft: 12 } for cameras. */
  state: Record<string, string | number | boolean>;
  /** Actions the phone may currently request with REQUEST_DEVICE_ACTION. Empty if the zone is not controlled.
   *  v3 examples: light 'toggle', door 'unlock'/'lock', camera 'watch', charge 'detonate'/'activate'/'trigger'.
   *  014/015: camera 'disable' = the remote hack, off for REMOTE_HACK_SECONDS. Listed only while it can be used now. */
  actions: string[];
  /** v3: building id, or null outdoors. */
  building?: string | null;
  floor?: FloorIndex;
  /** v3 cameras: view direction and cone, for drawing on the map. */
  facing?: number;
  fov?: number;
  range?: number;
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
  floor?: FloorIndex;
  /** v3: tagged by the operative (binoculars, aim, or from a feed). Tagged guards are tracked live. */
  tagged?: boolean;
  /** v3: what the guard is doing, as far as Ghostlink can tell. */
  status?: 'calm' | 'suspicious' | 'searching' | 'alert' | 'down' | 'dead';
}

export interface Objective {
  id: string;
  text: string;
  optional: boolean;
  done: boolean;
}

export interface CompanionSnapshot {
  /** Mission time in seconds (scaled game time). */
  time: number;
  mission: {
    status: MissionStatus;
    objective: string;
    objectives?: Objective[];
    /** Final tally, only after extraction or failure. */
    stats?: { kills: number; knockouts: number; alarms: number; timesSpotted: number; itemsUsed: number };
    /** Why it ended, e.g. "Caught by Dispatch detail". Only after failure (and success if the game says). */
    reason?: string;
    /** 014: points so far (see POINTS). */
    score?: number;
    /** 014: the desktop game is paused. Requests are refused with reason 'paused'. */
    paused?: boolean;
  };
  player: {
    position: Vec2;
    facing: number;
    stance: Stance;
    /** True while the operative is in the uplink stance (phone engaged). */
    uplink: boolean;
    /** v2, Annex fixture only, remove with terminals: terminal device id in range, or null. The phone ignores it. */
    accessPoint?: string | null;
    /** v3: building the operative is inside, or null outdoors. */
    building?: string | null;
    floor?: FloorIndex;
    /** v3: building id the phone may breach right now (inside it, not yet breached), else null. */
    breachable?: string | null;
    /** v3: what the operative is doing. */
    activity?: 'idle' | 'moving' | 'climbing' | 'crawling' | 'aiming' | 'escorting' | 'hacking';
    /** Room id the operative is in, or null outdoors. */
    room: string | null;
    /** 014: hits left and the maximum. Absent on older games: hide the health display. */
    health?: number;
    maxHealth?: number;
    /** Personal flashlight on (makes the operative easier to see). */
    flashlight: boolean;
    inventory: InventoryItem[];
    equipped: ItemKind | null;
  };
  alertLevel: AlertLevel;
  /** 014: the live alert ring. Unlike alertLevel, it calms down again. */
  threat?: Threat;
  /** 014: where the guards last saw the operative, while they are still looking. Null when nobody is. */
  lastKnown?: { position: Vec2; floor: FloorIndex; at: number } | null;
  /** 014: seconds until the next remote camera hack is ready (0 = ready). */
  remoteHackReadyIn?: number;
  /** Network trace 0..100. */
  trace: number;
  /** Zones Ghostlink currently controls. */
  zones: NetworkZoneId[];
  devices: DeviceSnapshot[];
  /** Only enemies Ghostlink has earned information about. Never the full guard list. */
  enemies: TrackedEnemy[];
}

/**
 * 014: what the guards as a whole are doing.
 *  - 'alert': someone sees and hunts the operative (red, flashing, full ring)
 *  - 'evasion': sight lost, still hunting (red ring empties counterclockwise)
 *  - 'caution': suspicious or searching (amber ring empties counterclockwise)
 *  - 'clear': nobody is looking (green, then hidden)
 */
export interface Threat {
  phase: 'clear' | 'caution' | 'evasion' | 'alert';
  /** How full the ring is, 1..0. */
  remaining: number;
}

/** 014: how long a remote camera hack lasts, and the wait after the camera comes back. Seconds of game time. */
export const REMOTE_HACK_SECONDS = 6;
export const REMOTE_HACK_COOLDOWN = 4;

/** 014: points per guard. */
export const POINTS = { knockout: 100, kill: 50 } as const;

/** v3: 'breach' unlocks a whole building's network; 'camera' is the quick hack that switches one camera off. */
export type HackKind = 'breach' | 'camera';

export type HackOutcome = 'clean' | 'noisy' | 'partial' | 'failed' | 'aborted';

export interface HackResult {
  /** 'aborted': the player backed out. The game answers ACTION_RESULT { accepted: false, reason: 'aborted' }
   *  and changes nothing else (no trace, no alert). A camera prompt is used up. */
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

/** A guard visible in a camera frame, so the phone can tag them by tapping. Box is 0..1 of the image. */
export interface FrameTarget {
  enemyId: string;
  box: [u: number, v: number, w: number, h: number];
  tagged: boolean;
}

// ---------------------------------------------------------------------------
// Phone -> Game
// ---------------------------------------------------------------------------

export type CompanionToGameEvent =
  | { type: 'HELLO'; protocol: number }
  | { type: 'PHONE_ENGAGED'; mode: 'map' | 'hack' | 'device' }
  | { type: 'PHONE_RELEASED' }
  /** Choose the item the operative holds (null = hands free). */
  | { type: 'EQUIP_ITEM'; kind: ItemKind | null }
  | { type: 'REQUEST_DEVICE_ACTION'; requestId: string; deviceId: string; action: string }
  /** v3: start/stop receiving CAMERA_FRAMEs from one camera (null = stop). Only cameras with 'watch'. */
  | { type: 'WATCH_CAMERA'; cameraId: string | null }
  /** v3: tag a guard seen in the feed of `viaCameraId`. Answered with ACTION_RESULT. */
  | { type: 'TAG_ENEMY'; requestId: string; enemyId: string; viaCameraId: string }
  /** v3: a hack minigame finished. For 'breach', targetId = building id (phone starts it when
   *  player.breachable is set). For 'camera', hackId comes from the HACK_PROMPT. */
  | { type: 'HACK_FINISHED'; requestId: string; kind: HackKind; targetId: string; hackId?: string; result: HackResult };

// ---------------------------------------------------------------------------
// Game -> Phone
// ---------------------------------------------------------------------------

export type GameToCompanionEvent =
  | { type: 'MAP'; map: MapSnapshot }
  | { type: 'SESSION_STATE'; state: CompanionSnapshot }
  | { type: 'ALERT_LEVEL_CHANGED'; level: AlertLevel; reason: string }
  | { type: 'INTEL_DISCOVERED'; intel: IntelEntry }
  | { type: 'COMMS'; message: CommsMessage }
  | { type: 'ACTION_RESULT'; requestId: string; accepted: boolean; reason?: string }
  /** v3: the operative pointed at a camera up close and pressed hack: the phone opens the quick hack. */
  | { type: 'HACK_PROMPT'; hackId: string; kind: 'camera'; targetId: string; targetName: string; seed: number }
  /** v3: one frame of the watched camera (JPEG data URL, small), about FEED_HZ times a second. */
  | { type: 'CAMERA_FRAME'; cameraId: string; time: number; image: string; width: number; height: number; targets: FrameTarget[] };

/** How often the game sends SESSION_STATE (Hz). Discrete events are sent immediately. */
export const SNAPSHOT_HZ = 5;
/** v3: camera feed frame rate (Hz) while the phone watches a camera. */
export const FEED_HZ = 4;
