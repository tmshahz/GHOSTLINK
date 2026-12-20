/**
 * The authoritative mission simulation. Headless: no Three.js, no DOM.
 * The renderer reads from it; the phone bridge sends requests into it.
 */
import type {
  AlertLevel,
  CommsMessage,
  CompanionSnapshot,
  DeviceSnapshot,
  HackResult,
  ItemKind,
  NetworkZoneId,
  Vec2,
} from '../../shared/events';
import { createGuardSystem } from '../ai';
import { createItemSystem, type ItemSystem } from '../items';
import type { ItemPickup, LevelDefinition } from '../level/types';
import { createStealthSystem } from '../stealth';
import type {
  CameraRuntime,
  DeviceRegistry,
  DoorRuntime,
  GuardSystem,
  GuardStimulus,
  LightRuntime,
  MissionState,
  PlayerState,
  SimContext,
  SoundEvent,
  StealthSystem,
  TerminalRuntime,
} from './types';
import { World } from './world';

export interface SimInput {
  /** Desired move direction in WORLD space (x, z); length 0..1. */
  move: Vec2;
  sprint: boolean;
  crouch: boolean;
  /** World point under the mouse (ground plane), or null. */
  aim?: Vec2 | null;
  /** Use the equipped item this step (set for one step per click). */
  use?: boolean;
}

export const ITEM_NAMES: Record<ItemKind, string> = {
  'tranq-pistol': 'Tranquilizer pistol',
  'tranq-darts': 'Tranq darts',
  'noise-maker': 'Noise-maker',
  'emp': 'EMP charge',
  pistol: 'Pistol',
  'pistol-ammo': 'Pistol rounds',
  knife: 'Knife',
  knuckles: 'Knuckle duster',
  binoculars: 'Binoculars',
  c4: 'C4 charge',
};
/** Order items appear in the kit (keys 1-3). */
export const ITEM_ORDER: ItemKind[] = ['tranq-pistol', 'noise-maker', 'emp'];
const PICKUP_RADIUS = 0.8;

export interface PickupRuntime {
  def: ItemPickup;
  taken: boolean;
}

export const PLAYER_SPEED = { walk: 2.8, crouch: 1.4, sprint: 5.0 };
/** Game-time multiplier while the phone is engaged for a hack/device command. */
export const UPLINK_TIME_SCALE = 0.25;

const HACK_DISABLE_SECONDS: Record<string, number> = { clean: 25, noisy: 15, partial: 8 };
const DEVICE_DISABLE_SECONDS = 15;
const DEVICE_DISABLE_TRACE = 15;
const LIGHT_TOGGLE_TRACE = 2;
const TRACE_DECAY_PER_SECOND = 0.4;

export interface ActionResult {
  accepted: boolean;
  reason?: string;
}

export class Simulation {
  readonly world: World;
  readonly player: PlayerState;
  readonly devices: DeviceRegistry;
  readonly guards: GuardSystem;
  readonly stealth: StealthSystem;
  readonly items: ItemSystem;
  readonly pickups: PickupRuntime[];
  /** Darts picked up before the pistol. */
  private spareDarts = 0;
  readonly zones = new Set<NetworkZoneId>();
  readonly comms: CommsMessage[] = [];
  time = 0;
  alertLevel: AlertLevel = 0;
  trace = 0;
  mission: MissionState = { status: 'briefing' };
  /** Sounds emitted during the last step (the renderer/audio can read these). */
  lastSounds: SoundEvent[] = [];

  onAlertChanged?: (level: AlertLevel, reason: string) => void;

  private stride = 0;
  private pendingSounds: SoundEvent[] = [];
  private stimuli: GuardStimulus[] = [];

  constructor(readonly level: LevelDefinition) {
    this.world = new World(level);
    const spawn = this.world.findChar('P')[0] ?? { x: 1.5, z: 1.5 };
    this.player = {
      position: { ...spawn },
      velocity: { x: 0, z: 0 },
      facing: -Math.PI / 2,
      stance: 'stand',
      sprinting: false,
      uplink: false,
      accessPoint: null,
      radius: 0.3,
      room: null,
      flashlight: false,
      inventory: [],
      equipped: null,
    };
    this.devices = buildDevices(level);
    for (const d of this.devices.doors) if (!d.def.isExit) this.world.setDoorLocked(d.def.position, d.locked);
    level.startingZones.forEach((z) => this.zones.add(z));
    for (const l of level.startingLoadout) this.addItem(l.kind, l.amount);
    this.pickups = level.items.map((def) => ({ def, taken: false }));
    this.guards = createGuardSystem(level);
    this.stealth = createStealthSystem(level);
    this.items = createItemSystem(level);
    this.say('handler', 'Utilities net is ours: yard and bay lights answer to you. The exit camera is on the security net. Find a terminal.');
  }

  /** Real-time multiplier the main loop should apply. */
  get timeScale(): number {
    return this.player.uplink ? UPLINK_TIME_SCALE : 1;
  }

  start(): void {
    if (this.mission.status === 'briefing') this.mission = { status: 'active' };
  }

  /** Advance the simulation by `dt` GAME seconds (already scaled). */
  step(dt: number, input: SimInput): void {
    if (this.mission.status !== 'active') {
      this.updateDevices(dt);
      return;
    }
    this.time += dt;
    this.pendingSounds = [];
    this.updatePlayer(dt, input);
    this.updateDevices(dt);

    const ctx = this.context();
    if (input.use && this.player.equipped && !this.player.uplink) {
      const item = this.player.inventory.find((i) => i.kind === this.player.equipped);
      if (item && item.count > 0 && this.items.use({ kind: item.kind, aim: input.aim ?? null }, ctx)) {
        item.count--;
        if (item.count <= 0 && item.kind !== 'tranq-pistol') {
          this.player.inventory = this.player.inventory.filter((i) => i !== item);
          this.player.equipped = null;
        }
      }
    }
    this.items.update(dt, ctx);
    this.guards.update(dt, ctx);
    this.stimuli.length = 0;
    this.stealth.update(dt, ctx, this.guards.guards);

    this.trace = Math.max(0, this.trace - TRACE_DECAY_PER_SECOND * dt);
    this.lastSounds = this.pendingSounds;
    this.checkExit();
  }

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  /** Gameplay light level 0..1 at a ground point. Authored zones, not rendered pixels. */
  lightAt(p: Vec2): number {
    const indoor = this.world.isIndoor(p);
    let level = indoor ? this.level.ambient.indoor : this.level.ambient.outdoor;
    for (const l of this.devices.lights) {
      if (!l.on) continue;
      const d = Math.hypot(p.x - l.def.position.x, p.z - l.def.position.z);
      if (d >= l.def.radius) continue;
      if (!this.world.hasLineOfSight(l.def.position, p)) continue;
      const k = 1 - (d / l.def.radius) ** 2;
      level = Math.max(level, l.def.intensity * k);
    }
    return Math.min(1, level);
  }

  deviceActions(id: string): string[] {
    const def = this.devices.defs.find((d) => d.id === id);
    if (!def || !this.zones.has(def.networkZone)) return [];
    const rt = this.devices.byId.get(id);
    switch (def.type) {
      case 'light':
        if ((rt as LightRuntime).empUntil !== undefined) return [];
        return ['toggle'];
      case 'camera':
        return (rt as CameraRuntime).mode === 'online' ? ['disable'] : [];
      case 'door':
        if (def.isExit) return [];
        return (rt as DoorRuntime).locked ? ['unlock'] : ['lock'];
      default:
        return [];
    }
  }

  // -------------------------------------------------------------------------
  // Phone requests (validated here: the phone never decides outcomes)
  // -------------------------------------------------------------------------

  setUplink(on: boolean): void {
    if (this.mission.status !== 'active') return;
    this.player.uplink = on;
  }

  requestDeviceAction(deviceId: string, action: string): ActionResult {
    if (this.mission.status !== 'active') return { accepted: false, reason: 'mission-not-active' };
    const rt = this.devices.byId.get(deviceId);
    if (!rt) return { accepted: false, reason: 'unknown-device' };
    if (!this.deviceActions(deviceId).includes(action)) return { accepted: false, reason: 'no-access' };

    if (rt.def.type === 'light') {
      const l = rt as LightRuntime;
      l.on = !l.on;
      l.sinceToggle = 0;
      this.addTrace(LIGHT_TOGGLE_TRACE);
      return { accepted: true };
    }
    if (rt.def.type === 'door') {
      const d = rt as DoorRuntime;
      const wantLocked = action === 'lock';
      // Never lock a door on top of someone.
      if (wantLocked && this.occupied(d.def.position)) return { accepted: false, reason: 'doorway-blocked' };
      d.locked = wantLocked;
      this.world.setDoorLocked(d.def.position, d.locked);
      this.addTrace(LIGHT_TOGGLE_TRACE);
      return { accepted: true };
    }
    if (rt.def.type === 'camera' && action === 'disable') {
      const c = rt as CameraRuntime;
      c.mode = 'disabled';
      c.modeUntil = this.time + DEVICE_DISABLE_SECONDS;
      this.addTrace(DEVICE_DISABLE_TRACE);
      return { accepted: true };
    }
    return { accepted: false, reason: 'unsupported' };
  }

  completeHack(accessPointId: string, targetDeviceId: string, result: HackResult): ActionResult {
    if (this.mission.status !== 'active') return { accepted: false, reason: 'mission-not-active' };
    if (this.player.accessPoint !== accessPointId) return { accepted: false, reason: 'out-of-range' };
    const terminal = this.devices.byId.get(accessPointId) as TerminalRuntime | undefined;
    const target = this.devices.defs.find((d) => d.id === targetDeviceId);
    if (!terminal || terminal.def.type !== 'terminal' || !target) return { accepted: false, reason: 'unknown-device' };
    if (target.networkZone !== terminal.def.grantsZone) return { accepted: false, reason: 'wrong-network' };

    const traceAdded = Math.max(0, Math.min(100, result.traceAdded || 0));
    if (result.outcome === 'aborted') return { accepted: false, reason: 'aborted' };
    this.addTrace(traceAdded);
    if (result.outcome === 'failed') {
      this.say('system', 'Breach rejected. Security net logged the attempt.');
      this.raiseAlert(1, 'network-intrusion');
      return { accepted: false, reason: 'breach-failed' };
    }

    const newlyOwned = !this.zones.has(terminal.def.grantsZone);
    this.zones.add(terminal.def.grantsZone);
    if (newlyOwned) this.say('system', `${terminal.def.grantsZone.toUpperCase()} net compromised.`);
    if (target.type === 'camera') {
      const c = this.devices.byId.get(target.id) as CameraRuntime;
      c.mode = 'disabled';
      c.modeUntil = this.time + (HACK_DISABLE_SECONDS[result.outcome] ?? 8);
    }
    return { accepted: true };
  }

  // -------------------------------------------------------------------------
  // Kit
  // -------------------------------------------------------------------------

  toggleFlashlight(): void {
    if (this.mission.status === 'active') this.player.flashlight = !this.player.flashlight;
  }

  /** Equip an item kind (or null for hands free). Ignored if not carried. */
  equip(kind: ItemKind | null): void {
    if (kind === null || this.player.inventory.some((i) => i.kind === kind)) this.player.equipped = kind;
  }

  /** Cycle through carried items, then hands free. */
  cycleEquip(): void {
    const kinds = this.player.inventory.map((i) => i.kind);
    if (!kinds.length) return;
    const i = this.player.equipped ? kinds.indexOf(this.player.equipped) : -1;
    this.player.equipped = i + 1 < kinds.length ? kinds[i + 1] : null;
  }

  private addItem(kind: ItemKind, amount: number) {
    if (kind === 'tranq-darts') {
      const pistol = this.player.inventory.find((i) => i.kind === 'tranq-pistol');
      if (pistol) pistol.count += amount;
      else this.spareDarts += amount;
      return;
    }
    let item = this.player.inventory.find((i) => i.kind === kind);
    if (!item) {
      item = { kind, name: ITEM_NAMES[kind], count: 0 };
      this.player.inventory.push(item);
      this.player.inventory.sort((a, b) => ITEM_ORDER.indexOf(a.kind) - ITEM_ORDER.indexOf(b.kind));
    }
    item.count += amount;
    if (kind === 'tranq-pistol') {
      item.count += this.spareDarts;
      this.spareDarts = 0;
    }
  }

  private updatePickups() {
    const p = this.player.position;
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      if (Math.hypot(p.x - pk.def.position.x, p.z - pk.def.position.z) > PICKUP_RADIUS) continue;
      pk.taken = true;
      const amount = pk.def.amount ?? 1;
      this.addItem(pk.def.kind, amount);
      this.lastPickup = { text: `${ITEM_NAMES[pk.def.kind]}${amount > 1 ? ` ×${amount}` : ''}`, time: this.time };
      if (!this.player.equipped && pk.def.kind !== 'tranq-darts') this.player.equipped = pk.def.kind;
    }
  }

  /** Last thing picked up (the desktop shows a brief indicator). */
  lastPickup: { text: string; time: number } | null = null;

  private occupied(p: Vec2): boolean {
    const tx = Math.floor(p.x);
    const tz = Math.floor(p.z);
    const on = (q: Vec2) => Math.abs(q.x - (tx + 0.5)) < 0.9 && Math.abs(q.z - (tz + 0.5)) < 0.9;
    return on(this.player.position) || this.guards.guards.some((g) => on(g.position));
  }

  // -------------------------------------------------------------------------
  // Phone snapshot
  // -------------------------------------------------------------------------

  snapshot(): CompanionSnapshot {
    const devices: DeviceSnapshot[] = this.devices.defs.map((def) => {
      const rt = this.devices.byId.get(def.id)!;
      let state: DeviceSnapshot['state'] = {};
      if (def.type === 'light') state = { on: (rt as LightRuntime).on };
      if (def.type === 'camera') {
        const c = rt as CameraRuntime;
        state = { mode: c.mode, secondsLeft: c.mode === 'online' ? 0 : Math.max(0, Math.ceil(c.modeUntil - this.time)) };
      }
      if (def.type === 'door') state = { locked: (rt as DoorRuntime).locked };
      if (def.type === 'terminal') state = { inRange: this.player.accessPoint === def.id };
      return { id: def.id, type: def.type, name: def.name, zone: def.networkZone, position: def.position, state, actions: this.deviceActions(def.id) };
    });
    return {
      time: round(this.time, 1),
      mission: { status: this.mission.status, objective: this.level.objective },
      player: {
        position: { x: round(this.player.position.x, 2), z: round(this.player.position.z, 2) },
        facing: round(this.player.facing, 2),
        stance: this.player.stance,
        uplink: this.player.uplink,
        accessPoint: this.player.accessPoint,
        room: this.player.room,
        flashlight: this.player.flashlight,
        inventory: this.player.inventory.map((i) => ({ ...i })),
        equipped: this.player.equipped,
      },
      alertLevel: this.alertLevel,
      trace: Math.round(this.trace),
      zones: [...this.zones],
      devices,
      enemies: this.stealth.trackedEnemies(this.time),
    };
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  raiseAlert(level: AlertLevel, reason: string): void {
    if (level <= this.alertLevel) return;
    this.alertLevel = level;
    this.onAlertChanged?.(level, reason);
  }

  failMission(reason: string): void {
    if (this.mission.status !== 'active') return;
    this.mission = { status: 'failed', reason };
    this.player.uplink = false;
  }

  say(from: CommsMessage['from'], text: string): void {
    this.comms.push({ id: `c${this.comms.length + 1}`, from, text, time: round(this.time, 1) });
  }

  private addTrace(n: number) {
    this.trace = Math.min(100, this.trace + n);
    if (this.trace >= 100) this.raiseAlert(2, 'trace-complete');
  }

  private context(): SimContext {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const sim = this;
    return {
      world: this.world,
      time: this.time,
      player: this.player,
      devices: this.devices,
      sounds: this.pendingSounds,
      stimuli: this.stimuli,
      lightAt: (p) => this.lightAt(p),
      get alertLevel() {
        return sim.alertLevel;
      },
      raiseAlert: (l, r) => this.raiseAlert(l, r),
      failMission: (r) => this.failMission(r),
      zones: this.zones,
      emitSound: (e) => this.pendingSounds.push({ ...e, time: this.time }),
      guards: this.guards.guards,
      say: (from, text) => this.say(from, text),
    };
  }

  private updatePlayer(dt: number, input: SimInput) {
    const p = this.player;
    p.stance = input.crouch ? 'crouch' : 'stand';
    p.sprinting = input.sprint && !input.crouch && !p.uplink;

    let mx = input.move.x;
    let mz = input.move.z;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    if (p.uplink) {
      mx = 0;
      mz = 0;
    }
    const speed = p.sprinting ? PLAYER_SPEED.sprint : p.stance === 'crouch' ? PLAYER_SPEED.crouch : PLAYER_SPEED.walk;
    const accel = 1 - Math.exp(-14 * dt);
    p.velocity.x += (mx * speed - p.velocity.x) * accel;
    p.velocity.z += (mz * speed - p.velocity.z) * accel;

    const before = p.position;
    p.position = this.world.moveCircle(before, { x: p.velocity.x * dt, z: p.velocity.z * dt }, p.radius);
    const moved = Math.hypot(p.position.x - before.x, p.position.z - before.z);
    if (dt > 0) {
      // Real velocity after collision (so sliding into walls reads as slow).
      p.velocity.x = (p.position.x - before.x) / dt;
      p.velocity.z = (p.position.z - before.z) / dt;
    }
    if (len > 0.1 && !p.uplink) p.facing = Math.atan2(mz, mx);

    // Footsteps -> sound events
    this.stride += moved;
    const strideLen = p.sprinting ? 1.1 : 0.75;
    if (this.stride >= strideLen) {
      this.stride = 0;
      const surface = this.world.tileAt(p.position).surface;
      const base = surface === 'metal' ? 4.5 : surface === 'concrete' ? 3 : 2.5;
      const mult = p.sprinting ? 2.2 : p.stance === 'crouch' ? 0.35 : 1;
      this.pendingSounds.push({
        position: { ...p.position },
        radius: base * mult,
        intensity: p.sprinting ? 0.9 : p.stance === 'crouch' ? 0.15 : 0.4,
        category: p.sprinting ? 'sprint' : 'footstep',
        time: this.time,
        source: 'player',
      });
    }

    const room = this.world.roomAt(p.position);
    if (room) p.room = room.id;
    else if (!this.world.isIndoor(p.position)) p.room = null; // keep last room while in a doorway
    this.updatePickups();

    // Access point in range?
    p.accessPoint = null;
    for (const t of this.devices.terminals) {
      if (Math.hypot(p.position.x - t.def.position.x, p.position.z - t.def.position.z) <= t.def.useRadius) {
        p.accessPoint = t.def.id;
        break;
      }
    }
  }

  private updateDevices(dt: number) {
    for (const l of this.devices.lights) l.sinceToggle += dt;
    for (const c of this.devices.cameras) {
      if (c.mode !== 'online' && this.time >= c.modeUntil) c.mode = 'online';
      if (c.mode === 'online') {
        c.facing = c.def.facing + c.def.sweep * Math.sin((this.time / c.def.sweepPeriod) * Math.PI * 2);
      }
    }
  }

  private checkExit() {
    for (const d of this.devices.doors) {
      if (!d.def.isExit || d.locked) continue;
      const dist = Math.hypot(this.player.position.x - d.def.position.x, this.player.position.z - d.def.position.z);
      if (dist < 0.75) {
        this.mission = { status: 'complete' };
        this.player.uplink = false;
      }
    }
  }
}

function buildDevices(level: LevelDefinition): DeviceRegistry {
  const reg: DeviceRegistry = { lights: [], cameras: [], terminals: [], doors: [], byId: new Map(), defs: level.devices };
  for (const def of level.devices) {
    switch (def.type) {
      case 'light': {
        const rt: LightRuntime = { def, on: def.on, sinceToggle: 99 };
        reg.lights.push(rt);
        reg.byId.set(def.id, rt);
        break;
      }
      case 'camera': {
        const rt: CameraRuntime = { def, mode: 'online', modeUntil: 0, facing: def.facing };
        reg.cameras.push(rt);
        reg.byId.set(def.id, rt);
        break;
      }
      case 'terminal': {
        const rt: TerminalRuntime = { def };
        reg.terminals.push(rt);
        reg.byId.set(def.id, rt);
        break;
      }
      case 'door': {
        const rt: DoorRuntime = { def, locked: def.locked };
        reg.doors.push(rt);
        reg.byId.set(def.id, rt);
        break;
      }
    }
  }
  return reg;
}

function round(n: number, d: number) {
  const k = 10 ** d;
  return Math.round(n * k) / k;
}
