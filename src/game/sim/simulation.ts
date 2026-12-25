/**
 * The authoritative mission simulation. Headless: no Three.js, no DOM.
 * The renderer reads from it; the phone bridge sends requests into it.
 */
import { POINTS, REMOTE_HACK_SECONDS, REMOTE_HACK_COOLDOWN } from '../../shared/events';
import { combat } from '../stealth/config';
import type {
  AlertLevel,
  CommsMessage,
  CompanionSnapshot,
  DeviceSnapshot,
  HackResult,
  HackKind,
  GameToCompanionEvent,
  TrackedEnemy,
  MapSnapshot,
  ItemKind,
  NetworkZoneId,
  Vec2,
} from '../../shared/events';
import { createGuardSystem } from '../ai';
import { actions, createItemSystem, type ItemSystem } from '../items';
import { floorOf, sameFloor, elevation, type Point, type ItemPickup, type LevelDefinition } from '../level/types';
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
import { distance, bearing } from '../stealth/perception';
import { onFeed } from '../stealth/cameras';
import { EstateMission } from './estateMission';
import { World } from './world';

export interface SimInput {
  /** Desired move direction in WORLD space (x, z); length 0..1. */
  move: Vec2;
  sprint: boolean;
  crouch: boolean;
  prone?: boolean;
  interact?: boolean;
  held?: boolean;
  assist?: boolean;
  aiming?: boolean;
  tag?: boolean;
  hack?: boolean;
  yaw?: number;
  pitch?: number;
  aim?: Vec2 | null;
  /** Use the equipped item this step (set for one step per click). */
  use?: boolean;
  place?: boolean;
}

export const ITEM_NAMES: Record<ItemKind, string> = {
  'tranq-pistol': 'Tranquilizer pistol',
  'tranq-darts': 'Tranq darts',
  'noise-maker': 'Noise-maker',
  emp: 'EMP charge',
  pistol: 'Pistol',
  'pistol-ammo': 'Pistol rounds',
  knife: 'Knife',
  knuckles: 'Knuckle duster',
  binoculars: 'Binoculars',
  c4: 'C4 charge',
  smoke: 'Smoke grenade',
  medkit: 'Medkit',
  'night-vision': 'Night vision',
  thermal: 'Infrared',
};
/** Order items appear in the kit (keys 1-9). */
export const ITEM_ORDER: ItemKind[] = [
  'tranq-pistol',
  'binoculars',
  'pistol',
  'knife',
  'knuckles',
  'noise-maker',
  'emp',
  'c4',
  'smoke',
  'night-vision',
  'thermal',
];
const PICKUP_RADIUS = 1.3;

export interface PickupRuntime {
  def: ItemPickup;
  taken: boolean;
}

export const PLAYER_SPEED = { walk: 2.8, crouch: 1.4, sprint: 5.0 };
/** Game-time multiplier while the phone is engaged for a hack/device command. */
export const UPLINK_TIME_SCALE = 0.25;

const HACK_DISABLE_SECONDS: Record<string, number> = { clean: 25, noisy: 15, partial: 8 };

const LIGHT_TOGGLE_TRACE = 2;
const TRACE_DECAY_PER_SECOND = 0.4;

export interface ActionResult {
  accepted: boolean;
  reason?: string;
}

export class Simulation {
  score = 0;
  private credited = new Set<string>();
  private remote?: CameraRuntime;
  private remoteReadyAt = 0;
  get remoteHackReadyIn() {
    const ready = this.remote ? this.remote.modeUntil + REMOTE_HACK_COOLDOWN : this.remoteReadyAt;
    const left = ready - this.time;
    return left < 1e-7 ? 0 : left;
  }
  readonly world: World;
  operation?: EstateMission;
  readonly stats = { kills: 0, knockouts: 0, alarms: 0, timesSpotted: 0, itemsUsed: 0 };
  readonly player: PlayerState;
  readonly devices: DeviceRegistry;
  guards: GuardSystem;
  stealth: StealthSystem;
  items: ItemSystem;
  readonly pickups: PickupRuntime[];
  /** Darts picked up before the pistol. */
  private spareDarts = 0;
  private spareRounds = 0;
  readonly zones = new Set<NetworkZoneId>();
  readonly comms: CommsMessage[] = [];
  time = 0;
  alertLevel: AlertLevel = 0;
  trace = 0;
  mission: MissionState = { status: 'briefing' };
  /** Sounds emitted during the last step (the renderer/audio can read these). */
  lastSounds: SoundEvent[] = [];

  private watchId: string | null = null;
  private challenge?: { id: string; target: string; expires: number };
  private sequence = 0;
  onPrompt?: (event: Extract<GameToCompanionEvent, { type: 'HACK_PROMPT' }>) => void;
  onAlertChanged?: (level: AlertLevel, reason: string) => void;

  private stride = 0;
  private pendingSounds: SoundEvent[] = [];
  private stimuli: GuardStimulus[] = [];

  constructor(readonly level: LevelDefinition) {
    this.world = new World(level);
    const spawn = this.world.findChar('P')[0] ?? { x: 1.5, z: 1.5 };
    this.player = {
      health: combat.health,
      maxHealth: combat.health,
      aiming: false,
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
    this.equip('tranq-pistol');
    this.pickups = level.items.map((def) => ({ def, taken: false }));
    this.guards = createGuardSystem(level);
    this.stealth = createStealthSystem(level);
    this.items = createItemSystem(level);
    if (level.targets && level.extraction) this.operation = new EstateMission(this);
    this.say('handler', 'Exterior feeds are live. Get indoors to breach each building.');
  }

  private holds = new Set<string>();
  private releaseOnResume = false;
  get paused() {
    return this.holds.size > 0;
  }
  hold(reason: string, on: boolean) {
    if (on && this.mission.status === 'active') this.holds.add(reason);
    else this.holds.delete(reason);
    if (!this.paused && this.releaseOnResume) this.setUplink(false);
  }

  // Keep the renderer’s device bindings, callbacks and relay room alive.
  reset() {
    this.holds.clear();
    this.disconnect();
    this.remote = undefined;
    this.remoteReadyAt = 0;
    const fresh = new Simulation(this.level);
    this.world.reset(fresh.world);
    this.devices.byId.forEach((device, id) => {
      if ('empUntil' in device) delete device.empUntil;
      Object.assign(device, fresh.devices.byId.get(id));
    });
    this.pickups.forEach((p) => (p.taken = false));
    this.lastPickup = null;
    this.time = this.alertLevel = this.trace = this.score = this.stride = 0;
    this.credited.clear();
    this.lastSounds = [];
    this.pendingSounds = [];
    this.stimuli = [];
    this.zones.clear();
    fresh.zones.forEach((z) => this.zones.add(z));
    this.comms.splice(0, this.comms.length, ...fresh.comms);
    this.mission = fresh.mission;
    Object.assign(this.stats, fresh.stats);
    delete this.player.action;
    delete this.player.travel;
    delete this.player.hit;
    delete this.player.marker;
    Object.assign(this.player, fresh.player);
    this.spareDarts = fresh.spareDarts;
    this.spareRounds = fresh.spareRounds;
    this.guards = fresh.guards;
    this.items = fresh.items;
    this.stealth = fresh.stealth;
    this.operation = fresh.operation && new EstateMission(this);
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
    if (this.paused) return;
    if (this.mission.status !== 'active') {
      this.updateDevices(dt);
      return;
    }
    this.time += dt;
    this.pendingSounds = [];
    const occupied = this.operation?.holdAction(dt, input) ?? false;
    if (occupied) this.player.velocity = { x: 0, z: 0 };
    else this.updatePlayer(dt, input);
    this.operation?.follow(dt);
    this.updateDevices(dt);

    const ctx = this.context();
    if (
      (input.use || (input.place && ['c4', 'emp', 'noise-maker'].includes(this.player.equipped ?? ''))) &&
      !occupied &&
      !this.operation?.prisoner.following &&
      !this.player.travel &&
      this.player.equipped &&
      !this.player.uplink
    ) {
      const item = this.player.inventory.find((i) => i.kind === this.player.equipped);
      if (
        item &&
        item.count > 0 &&
        this.items.use({ kind: item.kind, aim: input.aim ?? null, pitch: input.pitch, place: input.place }, ctx)
      ) {
        this.stats.itemsUsed++;
        if (item.kind !== 'knife' && item.kind !== 'knuckles') item.count--;
        if (item.count <= 0 && item.kind !== 'tranq-pistol' && item.kind !== 'pistol') {
          this.player.inventory = this.player.inventory.filter((i) => i !== item);
          this.player.equipped = null;
        }
      }
    }
    this.items.update(dt, ctx);
    if (this.watchId && !this.watched) this.watchId = null;
    this.guards.update(dt, ctx);
    this.stimuli.length = 0;
    this.stealth.update(dt, ctx, this.guards.guards);

    this.trace = Math.max(0, this.trace - TRACE_DECAY_PER_SECOND * dt);
    this.lastSounds = this.pendingSounds;
    if (this.mission.status !== 'active') return;
    if (this.operation) this.operation.check(input);
    else this.checkExit();
  }

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  /** Gameplay light level 0..1 at a ground point. Authored zones, not rendered pixels. */
  lightAt(p: Point): number {
    const indoor = this.world.isIndoor(p);
    let level = indoor ? this.level.ambient.indoor : this.level.ambient.outdoor;
    for (const l of this.devices.lights) {
      if (!l.on || !sameFloor(p, l.def.position)) continue;
      const d = Math.hypot(p.x - l.def.position.x, p.z - l.def.position.z);
      if (d >= l.def.radius) continue;
      if (!this.world.hasLineOfSight(l.def.position, p)) continue;
      const k = 1 - (d / l.def.radius) ** 2;
      level = Math.max(level, l.def.intensity * k);
    }
    return Math.min(1, level);
  }

  deviceActions(id: string): string[] {
    const charge = this.items.charges.find((c) => c.id === id);
    if (charge) return [actions[charge.kind]];
    const def = this.devices.byId.get(id)?.def;
    if (!def || !this.zones.has(def.networkZone)) return [];
    const rt = this.devices.byId.get(id);
    switch (def.type) {
      case 'light':
        if ((rt as LightRuntime).empUntil !== undefined) return [];
        return ['toggle'];
      case 'camera':
        return (rt as CameraRuntime).mode === 'online'
          ? this.remoteHackReadyIn
            ? ['watch']
            : ['watch', 'disable']
          : [];
      case 'door':
        if (def.isExit || (def.id === 'warehouse-cage' && !(rt as DoorRuntime).locked)) return [];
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
    // A phone can finish or disconnect during a hold. Leave the frozen snapshot
    // unchanged and release on the last resume, even if the peer has gone away.
    if (this.paused) {
      if (!on) this.releaseOnResume = true;
      return;
    }
    this.releaseOnResume = false;
    this.player.uplink = on;
    if (!on) this.challenge = undefined;
  }

  requestDeviceAction(deviceId: string, action: string): ActionResult {
    if (this.paused) return { accepted: false, reason: 'paused' };
    if (this.mission.status !== 'active') return { accepted: false, reason: 'mission-not-active' };
    if (this.items.charges.some((c) => c.id === deviceId)) return { accepted: this.items.trigger(deviceId, action) };
    const rt = this.devices.byId.get(deviceId);
    if (!rt) return { accepted: false, reason: 'unknown-device' };
    if (action === 'disable' && rt.def.type === 'camera' && this.zones.has(rt.def.networkZone)) {
      if (!this.deviceActions(deviceId).includes(action)) return { accepted: false, reason: 'cooldown' };
      this.remote = rt as CameraRuntime;
      this.remote.mode = 'disabled';
      this.remote.modeUntil = this.time + REMOTE_HACK_SECONDS;
      if (this.watchId === deviceId) this.watchId = null;
      return { accepted: true };
    }
    if (!this.deviceActions(deviceId).includes(action)) return { accepted: false, reason: 'no-access' };

    if (rt.def.type === 'light') {
      const l = rt as LightRuntime;
      l.on = !l.on;
      l.sinceToggle = 0;
      if (l.def.fuse)
        for (const peer of this.devices.lights) {
          if (
            peer.def.networkZone === l.def.networkZone &&
            sameFloor(peer.def.position, l.def.position) &&
            !peer.empUntil
          ) {
            peer.on = l.on;
            peer.sinceToggle = 0;
          }
        }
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
    if (action === 'watch') return { accepted: this.watchCamera(deviceId) };
    return { accepted: false, reason: 'unsupported' };
  }

  get breachable() {
    const pos = this.player.position;
    const id = this.world.interiorAt(pos)?.id;
    return this.mission.status === 'active' &&
      !this.player.travel &&
      id &&
      this.world.isIndoor(pos) &&
      !this.zones.has(id)
      ? id
      : null;
  }

  get watched() {
    const c = this.devices.cameras.find((c) => c.def.id === this.watchId);
    return c && this.deviceActions(c.def.id).includes('watch') ? c : null;
  }

  watchCamera(id: string | null) {
    if (id !== null && !this.deviceActions(id).includes('watch')) return false;
    this.watchId = id;
    return true;
  }

  disconnect() {
    this.setUplink(false);
    this.challenge = undefined;
    this.watchId = null;
  }

  visibleGuards() {
    const cam = this.watched;
    return cam ? this.guards.guards.filter((g) => onFeed(this, cam, g)) : [];
  }

  tagFromFeed(id: string, camera: string): ActionResult {
    if (this.paused) return { accepted: false, reason: 'paused' };
    const guard = this.visibleGuards().find((g) => g.id === id && g.mood !== 'down');
    if (!guard || this.watchId !== camera) return { accepted: false, reason: 'not-visible' };
    guard.tagged = true;
    return { accepted: true };
  }

  private lookingAt(target: Point, height: number, input: SimInput, tolerance: number) {
    const p = this.player,
      d = distance(p.position, target);
    const off = bearing(p.position, target) - (input.yaw ?? p.facing);
    const eye = p.stance === 'prone' ? 0.44 : p.stance === 'crouch' ? 1.06 : 1.55;
    const pitch = Math.atan2(elevation(target) + height - elevation(p.position) - eye, d);
    return (
      Math.cos(off) >= Math.cos(tolerance) &&
      Math.abs(pitch - (input.pitch ?? 0)) < tolerance + 0.55 / Math.max(d, 1) &&
      !this.world.obscured(p.position, target) &&
      this.world.hasLineOfSight(p.position, target, { lowCoverBlocks: p.stance !== 'stand' })
    );
  }

  hackTarget(input: SimInput) {
    return this.devices.cameras.find(
      ({ def, mode }) =>
        mode === 'online' &&
        sameFloor(def.position, this.player.position) &&
        distance(def.position, this.player.position) <= 3 &&
        this.lookingAt(def.position, def.height, input, 0.38),
    );
  }

  completeHack(kind: HackKind, targetId: string, result: HackResult, hackId?: string): ActionResult {
    if (this.paused) return { accepted: false, reason: 'paused' };
    if (
      this.mission.status !== 'active' ||
      !result ||
      !['clean', 'noisy', 'partial', 'aborted', 'failed'].includes(result.outcome)
    )
      return { accepted: false, reason: 'invalid-hack' };
    const camera = this.devices.cameras.find((c) => c.def.id === targetId);
    if (kind === 'camera') {
      const ch = this.challenge,
        p = this.player.position;
      if (
        !ch ||
        ch.id !== hackId ||
        ch.target !== targetId ||
        ch.expires < this.time ||
        !camera ||
        camera.mode !== 'online' ||
        !sameFloor(camera.def.position, p) ||
        distance(camera.def.position, p) > 3 ||
        !this.world.hasLineOfSight(camera.def.position, p)
      )
        return { accepted: false, reason: 'invalid-prompt' };
      this.challenge = undefined;
    } else if (kind !== 'breach' || !this.breachable || this.breachable !== targetId)
      return { accepted: false, reason: 'not-inside' };
    if (result.outcome === 'aborted') return { accepted: false, reason: 'aborted' };
    this.addTrace(Math.max(0, Math.min(100, Number(result.traceAdded) || 0)));
    if (result.outcome === 'failed') {
      this.raiseAlert(1, 'network-intrusion');
      return { accepted: false, reason: 'hack-failed' };
    }
    if (kind === 'camera' && camera) {
      camera.mode = 'disabled';
      camera.modeUntil = this.time + HACK_DISABLE_SECONDS[result.outcome];
    } else {
      this.zones.add(targetId);
      this.say('system', targetId.toUpperCase() + ' network unlocked.');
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
    if (kind === 'pistol-ammo') {
      const gun = this.player.inventory.find((i) => i.kind === 'pistol');
      if (gun) gun.count += amount;
      else this.spareRounds += amount;
      return;
    }
    if (kind === 'pistol') {
      amount += this.spareRounds;
      this.spareRounds = 0;
    }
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

  nearbyPickup() {
    const p = this.player.position;
    return this.pickups.find(
      (pk) =>
        !pk.taken &&
        (pk.def.kind !== 'medkit' || this.player.health < this.player.maxHealth) &&
        sameFloor(pk.def.position, p) &&
        distance(p, pk.def.position) <= PICKUP_RADIUS &&
        this.world.hasLineOfSight(p, pk.def.position),
    );
  }

  private collect(pk: PickupRuntime) {
    pk.taken = true;
    const amount = pk.def.amount ?? 1;
    if (pk.def.kind === 'medkit') {
      this.player.health = this.player.maxHealth;
      this.lastPickup = { text: 'Health restored', time: this.time };
      return;
    }
    this.addItem(pk.def.kind, amount);
    this.lastPickup = { text: `${ITEM_NAMES[pk.def.kind]}${amount > 1 ? ` ×${amount}` : ''}`, time: this.time };
    if (!this.player.equipped && pk.def.kind !== 'tranq-darts' && pk.def.kind !== 'pistol-ammo')
      this.player.equipped = pk.def.kind;
  }

  /** Last thing picked up (the desktop shows a brief indicator). */
  lastPickup: { text: string; time: number } | null = null;

  private occupied(p: Point): boolean {
    const tx = Math.floor(p.x);
    const tz = Math.floor(p.z);
    const on = (q: Point) => sameFloor(p, q) && Math.abs(q.x - (tx + 0.5)) < 0.9 && Math.abs(q.z - (tz + 0.5)) < 0.9;
    const q = this.operation?.prisoner;
    return (
      on(this.player.position) ||
      (!!q && !q.rescued && on(q.position)) ||
      this.guards.guards.some((g) => on(g.position))
    );
  }

  // -------------------------------------------------------------------------
  // Phone snapshot
  // -------------------------------------------------------------------------

  mapSnapshot(): MapSnapshot {
    const l = this.level;
    return {
      levelId: l.id,
      name: l.name,
      width: this.world.width,
      height: this.world.height,
      tiles: l.tiles,
      interiors: l.interiors,
      rooms: l.rooms,
      buildings: l.buildings ?? [],
      extraction: l.extraction ?? this.world.findChar('P')[0],
    };
  }

  private tracks(): TrackedEnemy[] {
    const visible = this.visibleGuards();
    return this.guards.guards
      .filter((g) => g.tagged || visible.includes(g))
      .map((g) => ({
        id: g.id,
        position: { x: g.position.x, z: g.position.z },
        facing: g.facing,
        floor: floorOf(g.position),
        tagged: !!g.tagged,
        lastSeenAt: this.time,
        source: g.tagged ? 'tag' : 'camera',
        confidence: 'confirmed',
        status: g.dead
          ? 'dead'
          : g.mood === 'down'
            ? 'down'
            : g.mood === 'alert'
              ? 'alert'
              : g.mood === 'suspicious'
                ? 'suspicious'
                : g.mood === 'investigate' || g.mood === 'search'
                  ? 'searching'
                  : 'calm',
      }));
  }

  get objective() {
    return this.operation
      ? this.operation.stolen
        ? 'Return to the dock'
        : 'Find the incriminating evidence'
      : this.level.objective;
  }
  snapshot(): CompanionSnapshot {
    const devices: DeviceSnapshot[] = this.devices.defs.map((def) => {
      const rt = this.devices.byId.get(def.id)!;
      let state: DeviceSnapshot['state'] = {};
      if (def.type === 'light') state = { on: (rt as LightRuntime).on };
      if (def.type === 'camera') {
        const c = rt as CameraRuntime;
        state = {
          mode: c.mode,
          secondsLeft: c.mode === 'online' ? 0 : Math.max(0, Math.ceil(c.modeUntil - this.time)),
        };
      }
      if (def.type === 'door') state = { locked: (rt as DoorRuntime).locked };
      if (def.type === 'terminal') state = { inRange: this.player.accessPoint === def.id };
      return {
        building: this.world.interiorAt(def.position)?.id ?? null,
        floor: floorOf(def.position),
        ...(def.type === 'camera' ? { facing: (rt as CameraRuntime).facing, fov: def.fov, range: def.range } : {}),
        id: def.id,
        type: def.type,
        name: def.name,
        zone: def.networkZone,
        position: def.position,
        state,
        actions: this.deviceActions(def.id),
      };
    });
    for (const charge of this.items.charges) {
      devices.push({
        id: charge.id,
        name: ITEM_NAMES[charge.kind],
        type: 'charge',
        zone: 'exterior',
        building: this.world.interiorAt(charge.position)?.id ?? null,
        floor: floorOf(charge.position),
        position: { ...charge.position },
        state: { kind: charge.kind, armed: true },
        actions: [actions[charge.kind]],
      });
    }
    return {
      time: round(this.time, 1),
      threat: this.guards.threat,
      lastKnown: this.guards.lastKnown,
      remoteHackReadyIn: this.remoteHackReadyIn,
      mission: {
        score: this.score,
        paused: this.paused,
        status: this.mission.status,
        objective: this.objective,
        ...(['failed', 'complete'].includes(this.mission.status) ? { stats: { ...this.stats } } : {}),
        ...(this.mission.reason ? { reason: this.mission.reason } : {}),
        objectives: this.operation?.objectives() ?? [
          { id: 'primary', text: this.level.objective, optional: false, done: this.mission.status === 'complete' },
        ],
      },
      player: {
        health: this.player.health,
        maxHealth: this.player.maxHealth,
        position: { x: round(this.player.position.x, 2), z: round(this.player.position.z, 2) },
        building: this.world.interiorAt(this.player.position)?.id ?? null,
        floor: floorOf(this.player.position),
        breachable: this.breachable,
        activity: this.player.travel
          ? 'climbing'
          : this.player.uplink
            ? 'hacking'
            : this.operation?.prisoner.following
              ? 'escorting'
              : this.player.aiming
                ? 'aiming'
                : Math.hypot(this.player.velocity.x, this.player.velocity.z) > 0.05
                  ? this.player.stance === 'prone'
                    ? 'crawling'
                    : 'moving'
                  : 'idle',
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
      enemies: this.tracks(),
    };
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  raiseAlert(level: AlertLevel, reason: string): void {
    if (level <= this.alertLevel) return;
    this.stats.alarms++;
    this.alertLevel = level;
    this.onAlertChanged?.(level, reason);
  }

  damage(amount: number, from: Point, cause: string) {
    const p = this.player;
    if (this.mission.status !== 'active' || (p.hit && this.time + 1e-7 < p.hit.at + combat.immunity)) return false;
    p.health = Math.max(0, p.health - amount);
    p.hit = { at: this.time, from: { ...from } };
    if (!p.health) this.failMission(cause);
    return true;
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
      stats: this.stats,
      prisoner: this.operation?.prisoner,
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
      damage: (n, from, cause) => this.damage(n, from, cause),
      score: (id, dead) => {
        if (this.credited.has(id)) return;
        this.credited.add(id);
        this.score += dead ? POINTS.kill : POINTS.knockout;
      },
      failMission: (r) => this.failMission(r),
      zones: this.zones,
      emitSound: (e) => this.pendingSounds.push({ ...e, time: this.time }),
      guards: this.guards.guards,
      say: (from, text) => this.say(from, text),
    };
  }

  nearbyLink() {
    const pos = this.player.position;
    return this.world.links.find(
      (l) =>
        sameFloor(pos, l.from) &&
        distance(pos, l.from) <= 1.15 &&
        this.world.hasLineOfSight(pos, l.from) &&
        this.world.isWalkable(l.to, true),
    );
  }

  nearbyDoor() {
    const pos = this.player.position;
    return this.devices.doors.find(
      (d) =>
        !d.def.isExit &&
        sameFloor(pos, d.def.position) &&
        distance(pos, d.def.position) < 1.55 &&
        this.world.hasLineOfSight(pos, d.def.position),
    );
  }

  prompt(input: SimInput) {
    const p = this.player;
    if (p.travel || p.uplink || this.mission.status !== 'active') return null;
    const prompt = this.operation?.prompt();
    if (prompt || this.operation?.prisoner.following) return prompt ?? null;
    if (this.hackTarget(input)) return 'H · Hack camera';
    const pickup = this.nearbyPickup();
    if (pickup) return 'E · ' + ITEM_NAMES[pickup.def.kind];
    const link = this.nearbyLink();
    if (link) return link.kind === 'drain' && p.stance !== 'prone' ? 'Z · Go prone' : 'E · ' + link.kind;
    const door = this.nearbyDoor();
    if (door?.def.id === 'warehouse-cage' && !door.locked) return null;
    if (door) return door.locked ? 'E · Open door' : 'E · Close door';
    return null;
  }

  private interact() {
    const p = this.player,
      pickup = this.nearbyPickup(),
      link = this.nearbyLink(),
      door = this.nearbyDoor();
    const escort = this.operation?.prisoner.following;
    if (pickup && !escort) this.collect(pickup);
    else if (link) {
      if (escort && link.kind !== 'stairs') return;
      if ((link.kind === 'drain' || !this.world.isWalkable(link.to)) && p.stance !== 'prone') return;
      p.travel = {
        link,
        start: this.time,
        duration: link.kind === 'stairs' ? 0.98 : link.kind === 'window' ? 1.04 : 1.26,
      };
      p.facing = link.kind === 'drop' ? bearing(link.to, link.from) : bearing(link.from, link.to);
      p.velocity = { x: 0, z: 0 };
    } else if (door?.def.id === 'warehouse-cage' && (!door.locked || !this.operation?.key)) {
      if (door.locked) this.lastPickup = { time: this.time, text: 'Cage locked' };
    } else if (door && (door.locked || !this.occupied(door.def.position))) {
      door.locked = !door.locked;
      this.world.setDoorLocked(door.def.position, door.locked);
      this.pendingSounds.push({
        position: door.def.position,
        radius: 5,
        intensity: 0.55,
        category: 'door',
        source: 'player',
        time: this.time,
      });
    }
  }

  private updatePlayer(dt: number, input: SimInput) {
    const p = this.player;
    if (p.action && this.time >= p.action.until) p.action = undefined;
    if (p.action && p.action.pose !== 'throw') {
      p.velocity = { x: 0, z: 0 };
      return;
    }
    if (p.travel) {
      const { start, duration, link } = p.travel;
      if (this.time >= start + duration) {
        p.position = { ...link.to };
        p.room = this.world.roomAt(p.position)?.id ?? null;
        if (link.kind === 'stairs') this.operation?.arrive();
        p.travel = undefined;
      }
      return;
    }
    const escort = !!this.operation?.prisoner.following;
    const inDuct = this.world.tileAt(p.position).char === 'v';
    p.stance = inDuct || (input.prone && !escort) ? 'prone' : input.crouch ? 'crouch' : 'stand';
    p.aiming = !!input.aiming && !p.uplink && !escort;
    p.sprinting = !escort && input.sprint && p.stance === 'stand' && !p.uplink && !p.aiming;
    if (p.uplink) {
      p.velocity = { x: 0, z: 0 };
      return;
    }
    if (escort ? input.assist : input.interact) this.interact();
    if (p.travel) return;
    if (p.aiming && input.tag) {
      const g = this.guards.guards
        .filter(
          (g) =>
            g.mood !== 'down' &&
            distance(p.position, g.position) < (p.equipped === 'binoculars' ? 65 : 30) &&
            this.lookingAt(g.position, 1.25, input, 0.06),
        )
        .sort((a, b) => distance(p.position, a.position) - distance(p.position, b.position))[0];
      if (g) {
        g.tagged = true;
        this.lastPickup = { text: 'Guard tagged', time: this.time };
      }
    }
    const camera = input.hack && this.hackTarget(input);
    if (camera) {
      const id = 'quick-' + ++this.sequence;
      this.challenge = { id, target: camera.def.id, expires: this.time + 30 };
      this.onPrompt?.({
        type: 'HACK_PROMPT',
        hackId: id,
        kind: 'camera',
        targetId: camera.def.id,
        targetName: camera.def.name,
        seed: this.sequence,
      });
    }

    let mx = input.move.x;
    let mz = input.move.z;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    const speed =
      p.stance === 'prone'
        ? 0.82
        : p.aiming
          ? 1.15
          : p.sprinting
            ? PLAYER_SPEED.sprint
            : p.stance === 'crouch'
              ? PLAYER_SPEED.crouch
              : PLAYER_SPEED.walk;
    const accel = 1 - Math.exp(-14 * dt);
    p.velocity.x += (mx * speed - p.velocity.x) * accel;
    p.velocity.z += (mz * speed - p.velocity.z) * accel;

    const before = p.position;
    p.position = this.world.moveCircle(
      before,
      { x: p.velocity.x * dt, z: p.velocity.z * dt },
      p.radius,
      p.stance === 'prone',
    );
    const moved = Math.hypot(p.position.x - before.x, p.position.z - before.z);
    if (dt > 0) {
      // Real velocity after collision (so sliding into walls reads as slow).
      p.velocity.x = (p.position.x - before.x) / dt;
      p.velocity.z = (p.position.z - before.z) / dt;
    }
    if (p.aiming && input.yaw !== undefined) p.facing = input.yaw;
    else if (len > 0.1) p.facing = Math.atan2(mz, mx);

    // Footsteps -> sound events
    this.stride += moved;
    const strideLen = p.sprinting ? 1.1 : 0.75;
    if (this.stride >= strideLen) {
      this.stride = 0;
      const surface = this.world.tileAt(p.position).surface;
      const base = surface === 'metal' ? 4.5 : surface === 'concrete' ? 3 : 2.5;
      const mult = p.stance === 'prone' ? 0.15 : p.sprinting ? 2.2 : p.stance === 'crouch' ? 0.35 : 1;
      this.pendingSounds.push({
        position: { ...p.position },
        radius: base * mult,
        intensity: p.sprinting ? 0.9 : p.stance === 'crouch' ? 0.15 : 0.4,
        category: p.sprinting ? 'sprint' : 'footstep',
        time: this.time,
        source: 'player',
      });
    }

    p.room = this.world.roomAt(p.position)?.id ?? null;
  }

  private updateDevices(dt: number) {
    for (const l of this.devices.lights) l.sinceToggle += dt;
    for (const c of this.devices.cameras) {
      if (c.mode !== 'online' && this.time + 1e-7 >= c.modeUntil) c.mode = 'online';
      if (c.mode === 'online') {
        // An EMP may prolong the original outage. A later close-range hack is independent.
        if (c === this.remote) {
          this.remoteReadyAt = c.modeUntil + REMOTE_HACK_COOLDOWN;
          this.remote = undefined;
        }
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
  const reg: DeviceRegistry = {
    lights: [],
    cameras: [],
    terminals: [],
    doors: [],
    byId: new Map(),
    defs: level.devices,
  };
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
