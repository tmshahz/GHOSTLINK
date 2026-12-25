/**
 * A fake v3 game session for phone.html?mock=1. It speaks the contract exactly like the laptop
 * does: it receives CompanionToGameEvents and emits GameToCompanionEvents into an outbox, so the
 * phone runs the same code path against the mock as against the real game.
 *
 * Headless and deterministic (no Math.random, no DOM). Camera frames are painted by an injected
 * `renderFeed` (feedCanvas.ts in the browser, a stub in tests).
 */
import type {
  AlertLevel,
  CommsMessage,
  CompanionSnapshot,
  CompanionToGameEvent,
  DeviceSnapshot,
  FloorIndex,
  FrameTarget,
  GameToCompanionEvent,
  HackResult,
  InventoryItem,
  ItemKind,
  MapSnapshot,
  NetworkZoneId,
  Objective,
  Stance,
  Threat,
  TrackedEnemy,
  Vec2,
} from '../../shared/events';
import { FEED_HZ, POINTS, REMOTE_HACK_COOLDOWN, REMOTE_HACK_SECONDS, SNAPSHOT_HZ } from '../../shared/events';
import { guardLabel } from '../model';
import { cameraSees, projectFigure, type FeedCamera, type TileLookup } from './feed';
import { buildEstate, estateDevices, estateGuards, operativeRoute, type DeviceDef, type GuardDef, type RoutePoint } from './estate';

export const FEED_W = 320;
export const FEED_H = 180;
const UPLINK_TIME_SCALE = 0.25;
const HACK_DISABLE: Record<string, number> = { clean: 25, noisy: 15, partial: 8 };
const STALE_SECONDS = 20;
const MAX_HEALTH = 5;
/** Seconds each phase of a hunt lasts in the mock: seen, then lost, then a wary search, then calm. */
const HUNT = { alert: 5, evasion: 14, caution: 10 } as const;

export interface FeedFigure {
  id: string;
  x: number;
  z: number;
  facing: number;
  kind: 'guard' | 'operative';
  down: boolean;
}

/** Everything the feed painter needs for one frame. */
export interface FeedView {
  cameraId: string;
  camera: FeedCamera;
  get: TileLookup;
  /** Height (m) of a blocking tile, so buildings, trees and crates stand at the right size. */
  heightOf: (ch: string, x: number, z: number) => number;
  indoor: boolean;
  figures: FeedFigure[];
  /** 0..1: how lit the scene is (lights near the camera on/off). */
  light: number;
  width: number;
  height: number;
  /** Changes every frame, for noise. */
  seed: number;
}

export interface MockSessionOptions {
  /** Play an older game: none of the 014 fields or actions are sent. */
  legacy?: boolean;
  renderFeed?: (view: FeedView) => string;
}

type CamMode = 'online' | 'disabled';

interface GuardRt {
  def: GuardDef;
  pos: Vec2;
  facing: number;
  patrolDist: number;
  mode: 'patrol' | 'investigate' | 'search' | 'return' | 'down' | 'dead';
  target: Vec2 | null;
  until: number;
  alertUntil: number;
  tagged: boolean;
  lastSeen: { x: number; z: number; facing: number; at: number } | null;
  downAt: number;
}

interface Charge {
  id: string;
  kind: 'noise-maker' | 'emp' | 'c4';
  position: Vec2;
  building: string | null;
  floor: FloorIndex;
}

const ITEM_NAMES: Record<ItemKind, string> = {
  'tranq-pistol': 'Tranquilizer pistol',
  'tranq-darts': 'Tranq darts',
  pistol: 'Pistol',
  'pistol-ammo': 'Pistol rounds',
  knife: 'Knife',
  knuckles: 'Knuckle duster',
  binoculars: 'Binoculars',
  'noise-maker': 'Noise-maker',
  emp: 'EMP charge',
  c4: 'C4 charge',
  smoke: 'Smoke grenade',
  medkit: 'Medkit',
  'night-vision': 'Night vision',
  thermal: 'Infrared',
};
const ITEM_ORDER: ItemKind[] = ['tranq-pistol', 'pistol', 'knife', 'knuckles', 'binoculars', 'smoke', 'noise-maker', 'emp', 'c4', 'night-vision', 'thermal'];
const CHARGE_ACTION = { c4: 'detonate', 'noise-maker': 'activate', emp: 'trigger' } as const;
const PAUSED = { accepted: false, reason: 'paused' } as const;
const CHARGE_NAME = { c4: 'C4 charge', 'noise-maker': 'Noise-maker', emp: 'EMP charge' } as const;

export const MOCK_ACTIONS: { id: string; label: string }[] = [
  { id: 'skip', label: 'Skip the current wait' },
  { id: 'prompt', label: 'Quick hack: nearest camera' },
  { id: 'jump-hack', label: 'Jump: loading camera hack' },
  { id: 'jump-breach', label: 'Jump: warehouse breach' },
  { id: 'jump-main', label: 'Jump: main building breach' },
  { id: 'place-c4', label: 'Place C4 here' },
  { id: 'place-noise', label: 'Place noise-maker here' },
  { id: 'place-emp', label: 'Place EMP here' },
  { id: 'spotted', label: 'Spotted: hunt, lose them, calm' },
  { id: 'caution', label: 'Someone is suspicious' },
  { id: 'hit', label: 'Take a hit' },
  { id: 'heal', label: 'Pick up a medkit' },
  { id: 'knockout', label: 'Knock a guard out (+100)' },
  { id: 'pause', label: 'Pause / resume the game' },
  { id: 'complete', label: 'End: mission complete' },
  { id: 'fail', label: 'End: mission failed' },
];

export class MockSession {
  readonly map: MapSnapshot;
  time = 0;
  private wall = 0;
  private outbox: GameToCompanionEvent[] = [];
  private renderFeed: (view: FeedView) => string;
  private layers = new Map<string, TileLookup>();
  private heights = new Map<string, number>();
  private defs = estateDevices();
  private lights = new Map<string, boolean>();
  private doors = new Map<string, boolean>();
  private cams = new Map<string, { mode: CamMode; until: number }>();
  private zones = new Set<NetworkZoneId>(['exterior']);
  private guards: GuardRt[];
  private charges: Charge[] = [];
  private chargeSeq = 0;
  private route: RoutePoint[] = operativeRoute();
  private cur = 1;
  private waiting: { point: RoutePoint; since: number; started: boolean } | null = null;
  private player = {
    position: { x: 113.5, z: 184.5 },
    facing: -Math.PI / 2,
    stance: 'stand' as Stance,
    activity: 'idle' as NonNullable<CompanionSnapshot['player']['activity']>,
    building: null as string | null,
    floor: 0,
    uplink: false,
    flashlight: false,
    inventory: [] as InventoryItem[],
    equipped: 'tranq-pistol' as ItemKind | null,
  };
  private mission: CompanionSnapshot['mission'];
  private objectives: Objective[] = [
    { id: 'data', text: 'Steal the data from the main building', optional: false, done: false },
    { id: 'exfil', text: 'Get back to the dock for extraction', optional: false, done: false },
    { id: 'prisoner', text: 'Rescue the prisoner (warehouse, top floor)', optional: true, done: false },
  ];
  private alertLevel: AlertLevel = 0;
  private alertSince = 0;
  private trace = 3;
  private watching: string | null = null;
  private feedClock = 0;
  private stateClock = 0;
  private prompt: { hackId: string; cameraId: string } | null = null;
  private hackSeq = 0;
  private commsSeq = 0;
  private started = false;
  private seq = 0;
  private legacy: boolean;
  private health = MAX_HEALTH;
  private score = 0;
  private paused = false;
  private hunt: { phase: Exclude<Threat['phase'], 'clear'>; until: number; total: number } | null = null;
  private lastKnown: NonNullable<CompanionSnapshot['lastKnown']> | null = null;
  /** The camera switched off from the phone: one at a time, then a wait. */
  private remote: { cameraId: string; until: number } | null = null;

  constructor(opts: MockSessionOptions = {}) {
    this.renderFeed = opts.renderFeed ?? (() => 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
    this.legacy = opts.legacy ?? false;
    const { map } = buildEstate();
    this.map = map;
    this.indexLayers();
    for (const d of this.defs) {
      if (d.type === 'light') this.lights.set(d.id, d.initially ?? true);
      if (d.type === 'door') this.doors.set(d.id, d.initially ?? false);
      if (d.type === 'camera') this.cams.set(d.id, { mode: 'online', until: 0 });
    }
    this.guards = estateGuards().map((def) => ({
      def,
      pos: { x: def.route[0][0], z: def.route[0][1] },
      facing: 0,
      patrolDist: 0,
      mode: 'patrol',
      target: null,
      until: 0,
      alertUntil: 0,
      tagged: false,
      lastSeen: null,
      downAt: 0,
    }));
    this.addItem('tranq-pistol', 12);
    if (!this.legacy) {
      this.addItem('pistol', 12);
      this.addItem('smoke', 3);
    }
    this.addItem('binoculars', 1);
    this.addItem('knuckles', 1);
    this.addItem('noise-maker', 2);
    this.addItem('emp', 1);
    this.player.equipped = 'tranq-pistol';
    this.mission = { status: 'briefing', objective: this.objectives[0].text, objectives: this.objectives };
    this.emit({ type: 'MAP', map: this.map });
    this.say('handler', 'You are on the start pier. The exterior net is ours: outside cameras and lights answer to you. Buildings need a breach from inside.');
    this.emitState();
  }

  /** Events for the phone since the last drain. */
  drain(): GameToCompanionEvent[] {
    const out = this.outbox;
    this.outbox = [];
    return out;
  }

  step(dt: number): void {
    this.wall += dt;
    if (this.paused) {
      // The game holds still but keeps sending snapshots.
      this.stateClock += dt;
      if (this.stateClock >= 1 / SNAPSHOT_HZ - 1e-6) {
        this.stateClock = 0;
        this.emitState();
      }
      return;
    }
    const sdt = this.player.uplink ? dt * UPLINK_TIME_SCALE : dt;
    this.time += sdt;
    if (!this.started && this.time >= 1.5) {
      this.started = true;
      this.mission = { ...this.mission, status: 'active' };
      this.say('handler', 'Go. Up the steps to the south gate.');
    }
    this.trace = Math.max(0, this.trace - 0.4 * sdt);
    this.tickCameras();
    if (this.mission.status === 'active') {
      this.movePlayer(sdt);
      this.moveGuards(sdt);
    }
    this.decayAlert();
    this.tickHunt();
    this.stateClock += dt;
    if (this.stateClock >= 1 / SNAPSHOT_HZ - 1e-6) {
      this.stateClock = 0;
      this.emitState();
    }
    this.feedClock += dt;
    if (this.watching && this.feedClock >= 1 / FEED_HZ - 1e-6) {
      this.feedClock = 0;
      this.emitFrame();
    }
  }

  receive(e: CompanionToGameEvent): void {
    switch (e.type) {
      case 'HELLO':
        this.emit({ type: 'MAP', map: this.map });
        this.emitState();
        return;
      case 'PHONE_ENGAGED':
        this.player.uplink = true;
        return;
      case 'PHONE_RELEASED':
        this.player.uplink = false;
        return;
      case 'EQUIP_ITEM':
        if (this.paused) return;
        if (e.kind === null || this.player.inventory.some((i) => i.kind === e.kind)) this.player.equipped = e.kind;
        this.emitState();
        return;
      case 'WATCH_CAMERA': {
        if (e.cameraId === null) {
          this.watching = null;
          return;
        }
        const cam = this.devices().find((d) => d.id === e.cameraId);
        if (cam?.actions.includes('watch')) {
          this.watching = e.cameraId;
          this.feedClock = 1;
        }
        return;
      }
      case 'REQUEST_DEVICE_ACTION':
        this.result(e.requestId, this.paused ? PAUSED : this.act(e.deviceId, e.action));
        this.emitState();
        return;
      case 'TAG_ENEMY':
        this.result(e.requestId, this.paused ? PAUSED : this.tagFromFeed(e.enemyId, e.viaCameraId));
        this.emitState();
        return;
      case 'HACK_FINISHED':
        this.player.uplink = false;
        this.result(e.requestId, this.paused ? PAUSED : this.hackFinished(e.kind, e.targetId, e.hackId, e.result));
        this.emitState();
        return;
    }
  }

  // -------------------------------------------------------------------------
  // Mock menu
  // -------------------------------------------------------------------------

  runMock(id: string): void {
    const p = this.player.position;
    switch (id) {
      case 'skip':
        if (this.waiting) this.finishWait('Skipped.');
        break;
      case 'prompt': {
        const cams = this.defs.filter((d) => d.type === 'camera' && this.sameLayer(d.building, d.floor) && this.cams.get(d.id)!.mode === 'online');
        cams.sort((a, b) => Math.hypot(a.position.x - p.x, a.position.z - p.z) - Math.hypot(b.position.x - p.x, b.position.z - p.z));
        if (cams[0]) this.promptHack(cams[0].id);
        break;
      }
      case 'jump-hack':
        this.jumpTo(this.route.findIndex((r) => r.wait?.kind === 'quick-hack'));
        break;
      case 'jump-breach':
        this.jumpTo(this.route.findIndex((r) => r.wait?.kind === 'breach' && r.wait.building === 'warehouse'));
        break;
      case 'jump-main':
        this.jumpTo(this.route.findIndex((r) => r.wait?.kind === 'breach' && r.wait.building === 'main'));
        break;
      case 'place-c4':
        this.addItem('c4', 1);
        this.place('c4');
        break;
      case 'place-noise':
        this.addItem('noise-maker', 1);
        this.place('noise-maker');
        break;
      case 'place-emp':
        this.addItem('emp', 1);
        this.place('emp');
        break;
      case 'spotted':
        this.raise(2, 'mock-alarm');
        this.startHunt('alert');
        break;
      case 'caution':
        this.startHunt('caution');
        break;
      case 'hit':
        this.health = Math.max(0, this.health - 1);
        if (this.health === 0) this.end('failed', 'Shot by the dock patrol');
        break;
      case 'heal':
        this.health = MAX_HEALTH;
        break;
      case 'knockout': {
        const g = this.guards.find((x) => x.mode !== 'down' && x.mode !== 'dead');
        if (g) {
          g.mode = 'down';
          g.downAt = this.time;
          this.score += POINTS.knockout;
        }
        break;
      }
      case 'pause':
        this.paused = !this.paused;
        break;
      case 'complete':
        this.end('complete', 'Extracted with the data');
        break;
      case 'fail':
        this.end('failed', 'Shot by the dock patrol');
        break;
    }
    if (!this.started) {
      this.started = true;
      this.mission = { ...this.mission, status: 'active' };
    }
    this.emitState();
  }

  private end(status: 'complete' | 'failed', reason: string) {
    this.started = true;
    if (status === 'complete') this.objectives.forEach((o) => (o.done = o.done || !o.optional));
    const knockouts = this.guards.filter((g) => g.mode === 'down').length;
    const kills = this.guards.filter((g) => g.mode === 'dead').length;
    this.mission = {
      ...this.mission,
      status,
      reason,
      objectives: this.objectives.map((o) => ({ ...o })),
      stats: { kills, knockouts, alarms: this.alertLevel ? 1 : 0, timesSpotted: this.alertLevel ? 1 : 0, itemsUsed: 2 },
    };
  }

  /** Seen (alert), lost (evasion), wary (caution), calm: each phase drains into the next. */
  private startHunt(phase: NonNullable<typeof this.hunt>['phase']) {
    this.hunt = { phase, until: this.time + HUNT[phase], total: HUNT[phase] };
    if (phase === 'alert') this.lastKnown = null;
    if (phase === 'evasion') {
      const p = this.player;
      this.lastKnown = { position: round(p.position), floor: p.floor, at: round1(this.time) };
      this.disturb(p.position, p.building, p.floor, 40);
    }
  }

  private tickHunt() {
    if (!this.hunt || this.time < this.hunt.until) return;
    if (this.hunt.phase === 'alert') this.startHunt('evasion');
    else if (this.hunt.phase === 'evasion') this.startHunt('caution');
    else {
      this.hunt = null;
      this.lastKnown = null;
    }
  }

  private threat(): Threat {
    if (!this.hunt) return { phase: 'clear', remaining: 0 };
    const left = (this.hunt.until - this.time) / this.hunt.total;
    return { phase: this.hunt.phase, remaining: this.hunt.phase === 'alert' ? 1 : Math.max(0, Math.min(1, left)) };
  }

  private get remoteHackReadyIn(): number {
    return this.remote ? Math.max(0, this.remote.until + REMOTE_HACK_COOLDOWN - this.time) : 0;
  }

  private jumpTo(index: number) {
    if (index < 1) return;
    const prev = this.route[index - 1];
    this.player.position = { x: prev.x, z: prev.z };
    this.player.building = prev.building ?? null;
    this.player.floor = prev.floor ?? 0;
    this.waiting = null;
    this.prompt = null;
    this.cur = index;
    // Earlier steps are done: open what they would have opened.
    for (let i = 0; i < index; i++) {
      const w = this.route[i].wait;
      if (w?.kind === 'door') this.doors.set(w.deviceId, false);
      if (w?.kind === 'breach') this.zones.add(w.building);
    }
  }

  // -------------------------------------------------------------------------
  // The operative
  // -------------------------------------------------------------------------

  private movePlayer(dt: number) {
    if (this.player.uplink) return;
    if (this.waiting) {
      this.tickWait();
      return;
    }
    if (this.cur >= this.route.length) {
      this.player.activity = 'idle';
      return;
    }
    const target = this.route[this.cur];
    const p = this.player.position;
    const stance = target.stance ?? 'stand';
    const activity = target.activity ?? 'moving';
    const speed = activity === 'climbing' ? 1.4 : stance === 'prone' ? 0.9 : stance === 'crouch' ? 2.4 : 3.6;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const d = Math.hypot(dx, dz);
    this.player.stance = stance;
    this.player.activity = activity === 'moving' && d < 0.01 ? 'idle' : activity;
    if (d > 0.05) this.player.facing = Math.atan2(dz, dx);
    const stepLen = speed * dt;
    if (d > stepLen) {
      this.player.position = { x: p.x + (dx / d) * stepLen, z: p.z + (dz / d) * stepLen };
      return;
    }
    this.player.position = { x: target.x, z: target.z };
    this.arrive(target);
  }

  private arrive(pt: RoutePoint) {
    this.player.building = pt.building ?? null;
    this.player.floor = pt.floor ?? 0;
    if (pt.say) this.say('handler', pt.say);
    if (pt.tag) {
      for (const id of pt.tag) {
        const g = this.guards.find((x) => x.def.id === id);
        if (g && !g.tagged && g.mode !== 'dead' && g.mode !== 'down') g.tagged = true;
      }
    }
    if (pt.place) {
      if (pt.place === 'c4') this.addItem('c4', 1);
      this.place(pt.place, !pt.say);
    }
    if (pt.wait) {
      this.waiting = { point: pt, since: this.time, started: false };
      this.player.activity = 'idle';
      this.tickWait();
      return;
    }
    this.cur++;
    if (this.cur >= this.route.length) this.reachData();
  }

  private tickWait() {
    const w = this.waiting!;
    const wait = w.point.wait!;
    const elapsed = this.time - w.since;
    if (!w.started) {
      w.started = true;
      const done = wait.kind === 'breach' ? this.zones.has(wait.building) : wait.kind === 'door' ? !this.doors.get(wait.deviceId) : false;
      if ((wait.kind === 'door' || wait.kind === 'breach') && !done) this.say('handler', wait.hint);
      if (wait.kind === 'quick-hack') this.promptHack(wait.cameraId);
    }
    switch (wait.kind) {
      case 'door':
        if (!this.doors.get(wait.deviceId)) return this.finishWait();
        if (elapsed > wait.timeout) {
          this.doors.set(wait.deviceId, false);
          return this.finishWait('No answer, so I opened it from here. Next time, use the map.');
        }
        return;
      case 'breach':
        if (this.zones.has(wait.building)) return this.finishWait();
        this.player.activity = 'idle';
        if (elapsed > wait.timeout) {
          this.ownZone(wait.building);
          return this.finishWait('I patched you into that network remotely. Moving on.');
        }
        return;
      case 'quick-hack':
        this.player.activity = this.prompt ? 'hacking' : 'idle';
        if (!this.prompt) return this.finishWait();
        if (elapsed > wait.timeout) {
          this.prompt = null;
          return this.finishWait('Camera hack timed out. Moving on.');
        }
        return;
      case 'pause':
        if (elapsed > wait.seconds) return this.finishWait();
        return;
    }
  }

  private finishWait(line?: string) {
    if (line) this.say('handler', line);
    this.waiting = null;
    this.cur++;
    if (this.cur >= this.route.length) this.reachData();
  }

  private reachData() {
    const data = this.objectives.find((o) => o.id === 'data');
    if (data && !data.done) {
      data.done = true;
      this.mission = { ...this.mission, objective: this.objectives[1].text, objectives: this.objectives.map((o) => ({ ...o })) };
      this.say('system', 'Data copied. Objective updated: get back to the dock.');
      this.emit({
        type: 'INTEL_DISCOVERED',
        intel: { id: 'intel-ledger', title: 'The ledger', category: 'evidence', body: 'Shipments, names and payments. This is what we came for.' },
      });
    }
  }

  // -------------------------------------------------------------------------
  // Guards
  // -------------------------------------------------------------------------

  private moveGuards(dt: number) {
    for (const g of this.guards) {
      if (g.mode === 'down' || g.mode === 'dead') continue;
      if (g.mode === 'patrol') {
        const route = g.def.route;
        if (route.length === 1 || g.def.speed === 0) {
          g.pos = { x: route[0][0], z: route[0][1] };
          g.facing = Math.sin(this.time * 0.35 + g.def.id.length) * 1.6 + Math.PI / 2;
          continue;
        }
        g.patrolDist += g.def.speed * dt;
        const { pos, facing } = alongLoop(route, g.patrolDist);
        g.pos = pos;
        g.facing = facing;
        continue;
      }
      const goal = g.mode === 'return' ? alongLoop(g.def.route, g.patrolDist).pos : g.target;
      if (!goal) continue;
      if (g.mode === 'search') {
        g.facing += dt * 1.4;
        if (this.time >= g.until) g.mode = 'return';
        continue;
      }
      const dx = goal.x - g.pos.x;
      const dz = goal.z - g.pos.z;
      const d = Math.hypot(dx, dz);
      const speed = g.mode === 'investigate' ? 1.9 : 1.3;
      if (d > 0.05) g.facing = Math.atan2(dz, dx);
      if (d <= speed * dt) {
        g.pos = { ...goal };
        if (g.mode === 'investigate') {
          g.mode = 'search';
          g.until = this.time + 6;
        } else g.mode = 'patrol';
      } else {
        g.pos = { x: g.pos.x + (dx / d) * speed * dt, z: g.pos.z + (dz / d) * speed * dt };
      }
    }
  }

  private guardStatus(g: GuardRt): NonNullable<TrackedEnemy['status']> {
    if (g.mode === 'dead') return 'dead';
    if (g.mode === 'down') return 'down';
    if (this.time < g.alertUntil) return 'alert';
    if (g.mode === 'investigate') return 'suspicious';
    if (g.mode === 'search') return 'searching';
    return 'calm';
  }

  private disturb(at: Vec2, building: string | null, floor: FloorIndex, radius: number, alert = false) {
    for (const g of this.guards) {
      if (g.mode === 'down' || g.mode === 'dead') continue;
      if (g.def.building !== building || g.def.floor !== floor) continue;
      if (Math.hypot(g.pos.x - at.x, g.pos.z - at.z) > radius) continue;
      g.mode = 'investigate';
      g.target = { x: at.x + 0.8, z: at.z + 0.8 };
      if (alert) g.alertUntil = this.time + 25;
    }
  }

  // -------------------------------------------------------------------------
  // Devices
  // -------------------------------------------------------------------------

  private devices(): DeviceSnapshot[] {
    const out: DeviceSnapshot[] = this.defs.map((d) => this.deviceSnapshot(d));
    for (const c of this.charges) {
      out.push({
        id: c.id,
        type: 'charge',
        name: CHARGE_NAME[c.kind],
        zone: 'kit',
        position: { ...c.position },
        state: { item: c.kind, armed: true },
        actions: this.mission.status === 'active' ? [CHARGE_ACTION[c.kind]] : [],
        building: c.building,
        floor: c.floor,
      });
    }
    return out;
  }

  private deviceSnapshot(d: DeviceDef): DeviceSnapshot {
    const owned = this.zones.has(d.zone) && this.mission.status === 'active';
    let state: DeviceSnapshot['state'] = {};
    let actions: string[] = [];
    if (d.type === 'light') {
      state = { on: this.lights.get(d.id)! };
      if (owned) actions = ['toggle'];
    } else if (d.type === 'door') {
      const locked = this.doors.get(d.id)!;
      state = { locked };
      if (owned) actions = [locked ? 'unlock' : 'lock'];
    } else if (d.type === 'camera') {
      const c = this.cams.get(d.id)!;
      state = { mode: c.mode, secondsLeft: c.mode === 'online' ? 0 : Math.max(0, Math.ceil(c.until - this.time)) };
      // Like the real game: a camera that is off offers nothing until it comes back.
      if (owned && c.mode === 'online') actions = this.legacy || this.remoteHackReadyIn > 0 ? ['watch'] : ['watch', 'disable'];
    }
    return {
      id: d.id,
      type: d.type,
      name: d.name,
      zone: d.zone,
      position: { ...d.position },
      state,
      actions,
      building: d.building,
      floor: d.floor,
      ...(d.type === 'camera' ? { facing: d.facing, fov: d.fov, range: d.range } : {}),
    };
  }

  private act(deviceId: string, action: string): { accepted: boolean; reason?: string } {
    if (this.mission.status !== 'active') return { accepted: false, reason: 'mission-not-active' };
    const snap = this.devices().find((d) => d.id === deviceId);
    if (!snap) return { accepted: false, reason: 'unknown-device' };
    if (action === 'disable' && snap.type === 'camera' && !this.legacy && this.zones.has(snap.zone)) {
      if (!snap.actions.includes('disable')) return { accepted: false, reason: 'cooldown' };
      this.remote = { cameraId: deviceId, until: this.time + REMOTE_HACK_SECONDS };
      this.cams.set(deviceId, { mode: 'disabled', until: this.remote.until });
      if (this.watching === deviceId) this.watching = null;
      return { accepted: true };
    }
    if (!snap.actions.includes(action)) return { accepted: false, reason: 'no-access' };
    if (snap.type === 'light') {
      const on = !this.lights.get(deviceId);
      this.lights.set(deviceId, on);
      this.trace = Math.min(100, this.trace + 2);
      if (!on) this.disturb(snap.position, snap.building ?? null, snap.floor ?? 0, 6);
      return { accepted: true };
    }
    if (snap.type === 'door') {
      this.doors.set(deviceId, action === 'lock');
      this.trace = Math.min(100, this.trace + 2);
      return { accepted: true };
    }
    if (snap.type === 'camera' && action === 'watch') return { accepted: true };
    if (snap.type === 'charge') {
      const c = this.charges.find((x) => x.id === deviceId)!;
      this.fireCharge(c);
      return { accepted: true };
    }
    return { accepted: false, reason: 'unsupported' };
  }

  private place(kind: Charge['kind'], announce = true) {
    const item = this.player.inventory.find((i) => i.kind === kind);
    if (!item || item.count <= 0) return;
    item.count -= 1;
    if (item.count === 0) {
      this.player.inventory = this.player.inventory.filter((i) => i !== item);
      if (this.player.equipped === kind) this.player.equipped = this.player.inventory[0]?.kind ?? null;
    }
    const p = this.player.position;
    this.charges.push({
      id: `charge-${++this.chargeSeq}`,
      kind,
      position: { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 },
      building: this.player.building,
      floor: this.player.floor,
    });
    if (announce) this.say('system', `${CHARGE_NAME[kind]} placed. It is on the map and in Kit.`);
  }

  private fireCharge(c: Charge) {
    this.charges = this.charges.filter((x) => x !== c);
    if (c.kind === 'noise-maker') {
      this.disturb(c.position, c.building, c.floor, 16);
      if (!this.hunt) this.startHunt('caution');
      this.say('system', 'Noise-maker fired. Guards nearby are moving to it.');
      return;
    }
    if (c.kind === 'emp') {
      for (const d of this.defs) {
        if (!this.sameLayerAs(d, c) || Math.hypot(d.position.x - c.position.x, d.position.z - c.position.z) > 12) continue;
        if (d.type === 'camera') this.cams.set(d.id, { mode: 'disabled', until: this.time + 14 });
        if (d.type === 'light') this.lights.set(d.id, false);
      }
      this.disturb(c.position, c.building, c.floor, 10);
      this.say('system', 'EMP pulse. Cameras and lights nearby are down for a few seconds.');
      return;
    }
    let killed = 0;
    for (const g of this.guards) {
      if (g.mode === 'dead' || g.def.building !== c.building || g.def.floor !== c.floor) continue;
      const d = Math.hypot(g.pos.x - c.position.x, g.pos.z - c.position.z);
      if (d <= 6) {
        g.mode = 'dead';
        g.downAt = this.time;
        g.tagged = false;
        this.score += POINTS.kill;
        killed++;
      }
    }
    for (const d of this.defs) {
      if (d.type === 'light' && this.sameLayerAs(d, c) && Math.hypot(d.position.x - c.position.x, d.position.z - c.position.z) <= 9) this.lights.set(d.id, false);
    }
    this.disturb(c.position, c.building, c.floor, 40, true);
    for (const g of this.guards) if (g.mode !== 'dead' && g.mode !== 'down') g.alertUntil = this.time + 25;
    this.raise(2, 'explosion');
    this.startHunt('evasion');
    this.say('system', killed ? `Detonation. ${killed} down near the blast.` : 'Detonation. Everyone heard that.');
    const dungeon = this.map.buildings?.find((b) => b.id === 'third')?.floors.find((f) => f.index === -1)?.rooms.find((r) => r.id === 'tb-dungeon');
    if (dungeon && c.building === 'third' && c.floor === -1 && inRect(c.position, dungeon)) {
      const o = this.objectives.find((x) => x.id === 'dungeon');
      if (o) o.done = true;
      this.mission = { ...this.mission, objectives: this.objectives.map((x) => ({ ...x })) };
      this.say('handler', 'The dungeon is gone. Good.');
    }
  }

  private tickCameras() {
    for (const c of this.cams.values()) {
      if (c.mode !== 'online' && this.time >= c.until) c.mode = 'online';
    }
  }

  // -------------------------------------------------------------------------
  // Hacks, tags, feeds
  // -------------------------------------------------------------------------

  private promptHack(cameraId: string) {
    const def = this.defs.find((d) => d.id === cameraId);
    if (!def) return;
    const hackId = `hk-${++this.hackSeq}`;
    this.prompt = { hackId, cameraId };
    this.player.activity = 'hacking';
    this.emit({ type: 'HACK_PROMPT', hackId, kind: 'camera', targetId: cameraId, targetName: def.name, seed: 1000 + this.hackSeq * 7919 });
  }

  private hackFinished(kind: string, targetId: string, hackId: string | undefined, r: HackResult): { accepted: boolean; reason?: string } {
    if (this.mission.status !== 'active') return { accepted: false, reason: 'mission-not-active' };
    if (r.outcome === 'aborted') {
      if (kind === 'camera' && this.prompt?.hackId === hackId) this.prompt = null;
      return { accepted: false, reason: 'aborted' };
    }
    this.trace = Math.min(100, this.trace + Math.max(0, Math.min(100, r.traceAdded || 0)));
    if (kind === 'breach') {
      if (this.player.building !== targetId) return { accepted: false, reason: 'not-inside' };
      if (this.zones.has(targetId)) return { accepted: false, reason: 'already-owned' };
      if (r.outcome === 'failed') {
        this.raise(1, 'network-intrusion');
        this.say('system', 'Breach failed. Their security logged the attempt.');
        return { accepted: false, reason: 'breach-failed' };
      }
      this.ownZone(targetId);
      return { accepted: true };
    }
    if (kind === 'camera') {
      if (!this.prompt || this.prompt.hackId !== hackId) return { accepted: false, reason: 'hack-expired' };
      this.prompt = null;
      if (r.outcome === 'failed') {
        this.raise(1, 'camera-tamper');
        return { accepted: false, reason: 'breach-failed' };
      }
      this.cams.set(targetId, { mode: 'disabled', until: this.time + (HACK_DISABLE[r.outcome] ?? 8) });
      const def = this.defs.find((d) => d.id === targetId);
      this.say('system', `${def?.name ?? 'Camera'} is blind for ${HACK_DISABLE[r.outcome] ?? 8}s.`);
      return { accepted: true };
    }
    return { accepted: false, reason: 'unsupported' };
  }

  private ownZone(building: string) {
    if (this.zones.has(building)) return;
    this.zones.add(building);
    const b = this.map.buildings?.find((x) => x.id === building);
    this.say('system', `${b?.name ?? building} network is yours: every camera, light and door inside.`);
    if (building === 'warehouse') {
      this.emit({
        type: 'INTEL_DISCOVERED',
        intel: { id: 'intel-colonel', title: "Colonel's schedule", category: 'schedule', body: 'He stays in his office upstairs unless the alarm goes. Radio check every ten minutes.' },
      });
      this.objectives.push({ id: 'dungeon', text: 'Destroy the dungeon under the third building', optional: true, done: false });
      this.mission = { ...this.mission, objectives: this.objectives.map((o) => ({ ...o })) };
      this.say('intercept', 'Guard (radio): basement under the third building is full again. Colonel wants it kept quiet.');
    }
    if (building === 'main') {
      this.emit({
        type: 'INTEL_DISCOVERED',
        intel: { id: 'intel-dataroom', title: 'Data room', category: 'code', body: 'Top floor, behind a locked door on the main building network. One guard inside.' },
      });
    }
  }

  private tagFromFeed(enemyId: string, viaCameraId: string): { accepted: boolean; reason?: string } {
    const g = this.guards.find((x) => x.def.id === enemyId);
    if (!g || g.mode === 'dead' || g.mode === 'down') return { accepted: false, reason: 'unknown-enemy' };
    const cam = this.defs.find((d) => d.id === viaCameraId);
    if (!cam || !this.cameraCanSee(cam, g)) return { accepted: false, reason: 'not-visible' };
    if (!g.tagged) {
      g.tagged = true;
      this.say('system', `Tagged ${guardLabel(enemyId)} from the ${cam.name.toLowerCase()}.`);
    }
    return { accepted: true };
  }

  private cameraCanSee(cam: DeviceDef, g: GuardRt): boolean {
    if (this.cams.get(cam.id)?.mode !== 'online') return false;
    if (g.def.building !== cam.building || (cam.building && g.def.floor !== cam.floor)) return false;
    return cameraSees(this.layer(cam.building, cam.floor), feedCam(cam), g.pos.x, g.pos.z);
  }

  private emitFrame() {
    const cam = this.defs.find((d) => d.id === this.watching);
    if (!cam || this.cams.get(cam.id)?.mode !== 'online') return;
    const fc = feedCam(cam);
    const get = this.layer(cam.building, cam.floor);
    const figures: FeedFigure[] = [];
    const targets: FrameTarget[] = [];
    for (const g of this.guards) {
      if (!this.cameraCanSee(cam, g)) continue;
      const down = g.mode === 'down' || g.mode === 'dead';
      figures.push({ id: g.def.id, x: g.pos.x, z: g.pos.z, facing: g.facing, kind: 'guard', down });
      if (down) continue;
      const proj = projectFigure(fc, g.pos.x, g.pos.z, FEED_W, FEED_H);
      if (proj) targets.push({ enemyId: g.def.id, box: proj.box, tagged: g.tagged });
      g.lastSeen = { x: g.pos.x, z: g.pos.z, facing: g.facing, at: this.time };
    }
    const p = this.player;
    if (this.sameLayer(cam.building, cam.floor) && cameraSees(get, fc, p.position.x, p.position.z)) {
      figures.push({ id: 'operative', x: p.position.x, z: p.position.z, facing: p.facing, kind: 'operative', down: false });
    }
    const lit = this.defs.some(
      (d) => d.type === 'light' && this.lights.get(d.id) && this.sameLayerAs(d, cam) && Math.hypot(d.position.x - cam.position.x, d.position.z - cam.position.z) < cam.range! * 0.8,
    );
    const image = this.renderFeed({
      cameraId: cam.id,
      camera: fc,
      get,
      heightOf: (ch, x, z) => this.heightOf(cam.building, cam.floor, ch, x, z),
      indoor: Boolean(cam.building),
      figures,
      light: lit ? 1 : 0.45,
      width: FEED_W,
      height: FEED_H,
      seed: ++this.seq,
    });
    this.emit({ type: 'CAMERA_FRAME', cameraId: cam.id, time: round1(this.time), image, width: FEED_W, height: FEED_H, targets });
  }

  // -------------------------------------------------------------------------
  // Snapshot
  // -------------------------------------------------------------------------

  private enemies(): TrackedEnemy[] {
    const out: TrackedEnemy[] = [];
    const watched = this.defs.find((d) => d.id === this.watching);
    for (const g of this.guards) {
      const base = { id: g.def.id, floor: g.def.floor, status: this.guardStatus(g) };
      if (g.mode === 'dead' || g.mode === 'down') {
        if ((g.lastSeen || g.downAt) && this.time - g.downAt < 20) {
          out.push({ ...base, position: { ...g.pos }, facing: g.facing, confidence: 'confirmed', lastSeenAt: round1(g.downAt), source: 'tag', tagged: false });
        }
        continue;
      }
      if (g.tagged) {
        out.push({ ...base, position: round(g.pos), facing: g.facing, confidence: 'confirmed', lastSeenAt: round1(this.time), source: 'tag', tagged: true });
        continue;
      }
      if (watched && this.cameraCanSee(watched, g)) {
        g.lastSeen = { x: g.pos.x, z: g.pos.z, facing: g.facing, at: this.time };
        out.push({ ...base, position: round(g.pos), facing: g.facing, confidence: 'confirmed', lastSeenAt: round1(this.time), source: 'camera', tagged: false });
        continue;
      }
      if (g.lastSeen && this.time - g.lastSeen.at <= STALE_SECONDS) {
        out.push({
          ...base,
          position: { x: g.lastSeen.x, z: g.lastSeen.z },
          facing: g.lastSeen.facing,
          confidence: 'stale',
          lastSeenAt: round1(g.lastSeen.at),
          source: 'camera',
          tagged: false,
        });
      }
    }
    return out;
  }

  private emitState() {
    const p = this.player;
    const breachable = p.building && !this.zones.has(p.building) && p.activity !== 'climbing' && this.mission.status === 'active' ? p.building : null;
    const state: CompanionSnapshot = {
      time: round1(this.time),
      mission: {
        ...this.mission,
        objectives: this.objectives.map((o) => ({ ...o })),
        ...(this.legacy ? {} : { score: this.score, paused: this.paused }),
      },
      player: {
        position: round(p.position),
        facing: Math.round(p.facing * 100) / 100,
        stance: p.stance,
        uplink: p.uplink,
        building: p.building,
        floor: p.floor,
        breachable,
        activity: p.uplink ? 'hacking' : p.activity,
        room: null,
        flashlight: p.flashlight,
        inventory: p.inventory.map((i) => ({ ...i })),
        equipped: p.equipped,
        ...(this.legacy ? {} : { health: this.health, maxHealth: MAX_HEALTH }),
      },
      alertLevel: this.alertLevel,
      ...(this.legacy
        ? {}
        : { threat: this.threat(), lastKnown: this.lastKnown && { ...this.lastKnown }, remoteHackReadyIn: round1(this.remoteHackReadyIn) }),
      trace: Math.round(this.trace),
      zones: [...this.zones],
      devices: this.devices(),
      enemies: this.enemies(),
    };
    this.emit({ type: 'SESSION_STATE', state });
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private addItem(kind: ItemKind, amount: number) {
    let item = this.player.inventory.find((i) => i.kind === kind);
    if (!item) {
      item = { kind, name: ITEM_NAMES[kind], count: 0 };
      this.player.inventory.push(item);
      this.player.inventory.sort((a, b) => ITEM_ORDER.indexOf(a.kind) - ITEM_ORDER.indexOf(b.kind));
    }
    item.count += amount;
  }

  private sameLayer(building: string | null, floor: FloorIndex): boolean {
    if (building !== this.player.building) return false;
    return !building || floor === this.player.floor;
  }

  private sameLayerAs(a: { building: string | null; floor: FloorIndex }, b: { building: string | null; floor: FloorIndex }): boolean {
    return a.building === b.building && (!a.building || a.floor === b.floor);
  }

  private indexLayers() {
    const ground = this.map.tiles;
    this.layers.set('out', (x, z) => ground[z]?.[x] ?? ' ');
    for (const b of this.map.buildings ?? []) {
      this.heights.set(b.id, b.floors.filter((f) => f.index >= 0).length * 3.2);
      for (const f of b.floors) {
        const rows = f.tiles;
        this.layers.set(`${b.id}:${f.index}`, (x, z) => rows[z - b.z]?.[x - b.x] ?? ' ');
      }
    }
  }

  private layer(building: string | null, floor: FloorIndex): TileLookup {
    if (!building) return this.layers.get('out')!;
    return this.layers.get(`${building}:${floor}`) ?? this.layers.get('out')!;
  }

  private heightOf(building: string | null, floor: FloorIndex, ch: string, x: number, z: number): number {
    switch (ch) {
      case '#': {
        if (building) return 3.2;
        for (const b of this.map.buildings ?? []) if (x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.h) return this.heights.get(b.id) ?? 3.2;
        return 2.8;
      }
      case 't':
        return 6;
      case 'T':
        return 1.7;
      case 'C':
        return 0.95;
      case 'h':
        return 1.1;
      case 'k':
        return 0.8;
      case 'S':
      case 'R':
        return 2.1;
      case 'F':
        return building && floor > 0 ? 1.1 : 2.4;
      case 'D':
        return 2.4;
      case 'W':
        return 3.2;
      default:
        return 1;
    }
  }

  private raise(level: AlertLevel, reason: string) {
    if (level <= this.alertLevel && reason !== 'mock-alarm') return;
    this.alertLevel = level;
    this.alertSince = this.time;
    this.emit({ type: 'ALERT_LEVEL_CHANGED', level, reason });
  }

  private decayAlert() {
    if (this.alertLevel === 0) return;
    const hold = this.alertLevel >= 2 ? 40 : 30;
    if (this.time - this.alertSince > hold) {
      this.alertLevel = (this.alertLevel - 1) as AlertLevel;
      this.alertSince = this.time;
      this.emit({ type: 'ALERT_LEVEL_CHANGED', level: this.alertLevel, reason: 'cooling-down' });
    }
  }

  private result(requestId: string, r: { accepted: boolean; reason?: string }) {
    this.emit({ type: 'ACTION_RESULT', requestId, accepted: r.accepted, reason: r.reason });
  }

  private say(from: CommsMessage['from'], text: string) {
    this.emit({ type: 'COMMS', message: { id: `m${++this.commsSeq}`, from, text, time: round1(this.time) } });
  }

  private emit(e: GameToCompanionEvent) {
    this.outbox.push(e);
  }

  /** For tests: the guard ids a camera can see right now. */
  visibleTo(cameraId: string): string[] {
    const cam = this.defs.find((d) => d.id === cameraId);
    if (!cam) return [];
    return this.guards.filter((g) => g.mode !== 'dead' && this.cameraCanSee(cam, g)).map((g) => g.def.id);
  }

  /** For tests: move a guard and stop it patrolling. */
  placeGuard(id: string, x: number, z: number) {
    const g = this.guards.find((q) => q.def.id === id);
    if (!g) return;
    g.pos = { x, z };
    g.mode = 'search';
    g.until = Number.POSITIVE_INFINITY;
  }

  /** For tests. */
  get playerState() {
    return this.player;
  }

  /** For tests: charges placed in the world. */
  get placedCharges(): readonly Charge[] {
    return this.charges;
  }
}

function feedCam(d: DeviceDef): FeedCamera {
  return { x: d.position.x, z: d.position.z, facing: d.facing ?? 0, fov: d.fov ?? Math.PI / 2.6, range: d.range ?? 18 };
}

/** Position and heading after walking `dist` metres around a closed loop. */
export function alongLoop(route: [number, number][], dist: number): { pos: Vec2; facing: number } {
  const n = route.length;
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = route[i];
    const b = route[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push(l);
    total += l;
  }
  if (total === 0) return { pos: { x: route[0][0], z: route[0][1] }, facing: 0 };
  let d = ((dist % total) + total) % total;
  for (let i = 0; i < n; i++) {
    if (d <= segs[i] || i === n - 1) {
      const a = route[i];
      const b = route[(i + 1) % n];
      const t = segs[i] === 0 ? 0 : Math.min(1, d / segs[i]);
      return { pos: { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t }, facing: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    d -= segs[i];
  }
  return { pos: { x: route[0][0], z: route[0][1] }, facing: 0 };
}

function inRect(p: Vec2, r: { x: number; z: number; w: number; h: number }): boolean {
  return p.x >= r.x && p.x < r.x + r.w && p.z >= r.z && p.z < r.z + r.h;
}

function round(p: Vec2): Vec2 {
  return { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

