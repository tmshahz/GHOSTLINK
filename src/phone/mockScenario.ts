/**
 * Scripted Ghostlink session for phone.html?mock=1.
 * Walks the operative through the annex, changes the kit, and plays confirmed → stale tracks.
 * Phone requests (equip, lights, doors, breach) mutate this fake world the same way the UI expects.
 */
import { annex } from '../game/level/annex';
import type {
  AlertLevel,
  CommsMessage,
  CompanionSnapshot,
  CompanionToGameEvent,
  DeviceSnapshot,
  HackResult,
  InventoryItem,
  ItemKind,
  NetworkZoneId,
  TrackedEnemy,
} from '../shared/events';
import { annexMapSnapshot, roomAt } from './annexMap';
import type { ActionFeedback } from './useGhostlink';

const ITEM_NAMES: Record<ItemKind, string> = {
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
};
const ITEM_ORDER: ItemKind[] = ['tranq-pistol', 'noise-maker', 'emp'];
const HACK_DISABLE: Record<string, number> = { clean: 25, noisy: 15, partial: 8 };

interface Waypoint {
  t: number;
  x: number;
  z: number;
  stance?: 'stand' | 'crouch';
  flashlight?: boolean;
}

/** Scripted walk: yard → loading bay → office terminal. */
const PATH: Waypoint[] = [
  { t: 0, x: 2.5, z: 35.5 },
  { t: 3, x: 10.5, z: 34.5 },
  { t: 7, x: 18.5, z: 30.5 },
  { t: 10, x: 23.5, z: 26.2 },
  { t: 13, x: 27.5, z: 22.5 },
  { t: 16, x: 27.5, z: 14.2 },
  { t: 19, x: 16.5, z: 13.5 },
  { t: 22, x: 16.5, z: 9.5 },
  { t: 24, x: 19.5, z: 9.5 },
  { t: 27, x: 14.2, z: 8.6, stance: 'crouch' },
  { t: 90, x: 14.2, z: 8.6, stance: 'crouch' },
];

interface LightRt {
  on: boolean;
}
interface CamRt {
  mode: 'online' | 'disabled' | 'looped';
  until: number;
}
interface DoorRt {
  locked: boolean;
}

export interface MockTick {
  state: CompanionSnapshot;
  comms: CommsMessage[];
  alert: { level: AlertLevel; reason: string } | null;
  lastResult: ActionFeedback | null;
  newComms: CommsMessage[];
  alertChanged: boolean;
}

export class MockSession {
  readonly map = annexMapSnapshot();
  time = 0;
  mission: CompanionSnapshot['mission'] = { status: 'briefing', objective: annex.objective };
  player = {
    position: { x: 2.5, z: 35.5 },
    facing: -Math.PI / 2,
    stance: 'stand' as 'stand' | 'crouch',
    uplink: false,
    accessPoint: null as string | null,
    room: null as string | null,
    flashlight: false,
    inventory: [{ kind: 'noise-maker', name: ITEM_NAMES['noise-maker'], count: 1 }] as InventoryItem[],
    equipped: 'noise-maker' as ItemKind | null,
  };
  alertLevel: AlertLevel = 0;
  trace = 4;
  zones = new Set<NetworkZoneId>(annex.startingZones);
  comms: CommsMessage[] = [];
  lastResult: ActionFeedback | null = null;
  alertEvent: { level: AlertLevel; reason: string } | null = null;
  private lights = new Map<string, LightRt>();
  private cams = new Map<string, CamRt>();
  private doors = new Map<string, DoorRt>();
  private taken = new Set<string>();
  private fired = new Set<string>();
  private commsSeq = 0;
  private lastSeen = new Map<string, { x: number; z: number; facing: number; at: number }>();
  private pendingComms: CommsMessage[] = [];
  private alertChanged = false;
  private started = false;

  constructor() {
    for (const d of annex.devices) {
      if (d.type === 'light') this.lights.set(d.id, { on: d.on });
      if (d.type === 'camera') this.cams.set(d.id, { mode: 'online', until: 0 });
      if (d.type === 'door') this.doors.set(d.id, { locked: d.locked });
    }
    this.say('handler', 'Utilities net is ours: yard and bay lights answer to you. The exit camera is on the security net. Find a terminal.');
  }

  startMission() {
    if (this.started) return;
    this.started = true;
    this.mission = { status: 'active', objective: annex.objective };
    this.say('handler', 'Move. Stay off the floodlights.');
  }

  step(dt: number) {
    this.pendingComms = [];
    this.alertChanged = false;
    this.time += dt;
    if (!this.started && this.time >= 1.2) this.startMission();
    this.trace = Math.max(0, this.trace - 0.4 * dt);
    this.advancePlayer();
    this.pickup();
    this.updateAccess();
    this.tickCameras();
    this.scriptEvents();
  }

  send(e: CompanionToGameEvent) {
    if (e.type === 'PHONE_ENGAGED') {
      this.player.uplink = true;
      return;
    }
    if (e.type === 'PHONE_RELEASED') {
      this.player.uplink = false;
      return;
    }
    if (e.type === 'EQUIP_ITEM') {
      const kind = e.kind ?? null;
      if (kind === null || this.player.inventory.some((i) => i.kind === kind)) this.player.equipped = kind;
      return;
    }
    if (e.type === 'REQUEST_DEVICE_ACTION') {
      this.lastResult = { requestId: e.requestId, ...this.act(e.deviceId, e.action) };
      return;
    }
    if (e.type === 'HACK_COMPLETED') {
      this.player.uplink = false;
      this.lastResult = { requestId: e.requestId, ...this.hack(e.accessPointId, e.targetDeviceId, e.result) };
    }
  }

  snapshot(): MockTick {
    const tick: MockTick = {
      state: this.buildState(),
      comms: this.comms.slice(),
      alert: this.alertEvent,
      lastResult: this.lastResult,
      newComms: this.pendingComms.slice(),
      alertChanged: this.alertChanged,
    };
    this.pendingComms = [];
    this.alertChanged = false;
    return tick;
  }

  private advancePlayer() {
    if (this.mission.status !== 'active' || this.player.uplink) return;
    const t = this.time;
    let i = 0;
    while (i < PATH.length - 1 && PATH[i + 1].t < t) i++;
    const a = PATH[i];
    const b = PATH[Math.min(i + 1, PATH.length - 1)];
    const span = Math.max(0.001, b.t - a.t);
    const u = Math.min(1, Math.max(0, (t - a.t) / span));
    const x = a.x + (b.x - a.x) * u;
    const z = a.z + (b.z - a.z) * u;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    if (dx * dx + dz * dz > 0.01) this.player.facing = Math.atan2(dz, dx);
    this.player.position = { x, z };
    this.player.stance = (u > 0.5 ? b.stance : a.stance) ?? 'stand';
    this.player.flashlight = Boolean((u > 0.5 ? b.flashlight : a.flashlight) ?? false);
    this.player.room = roomAt(this.map, x, z);
  }

  private pickup() {
    const p = this.player.position;
    for (const item of annex.items) {
      if (this.taken.has(item.id)) continue;
      if (Math.hypot(p.x - item.position.x, p.z - item.position.z) > 0.9) continue;
      this.taken.add(item.id);
      this.addItem(item.kind, item.amount ?? 1);
      this.say('system', `Kit updated: ${ITEM_NAMES[item.kind]}.`);
    }
  }

  private addItem(kind: ItemKind, amount: number) {
    if (kind === 'tranq-darts') {
      const pistol = this.player.inventory.find((i) => i.kind === 'tranq-pistol');
      if (pistol) pistol.count += amount;
      return;
    }
    let item = this.player.inventory.find((i) => i.kind === kind);
    if (!item) {
      item = { kind, name: ITEM_NAMES[kind], count: 0 };
      this.player.inventory.push(item);
      this.player.inventory.sort((a, b) => ITEM_ORDER.indexOf(a.kind) - ITEM_ORDER.indexOf(b.kind));
    }
    item.count += amount;
    if (!this.player.equipped) this.player.equipped = kind;
  }

  private updateAccess() {
    const term = annex.devices.find((d) => d.type === 'terminal');
    if (!term || term.type !== 'terminal') {
      this.player.accessPoint = null;
      return;
    }
    const d = Math.hypot(this.player.position.x - term.position.x, this.player.position.z - term.position.z);
    this.player.accessPoint = this.mission.status === 'active' && d <= term.useRadius ? term.id : null;
  }

  private tickCameras() {
    for (const cam of this.cams.values()) {
      if (cam.mode !== 'online' && this.time >= cam.until) {
        cam.mode = 'online';
        cam.until = 0;
      }
    }
  }

  private scriptEvents() {
    this.once(8, 'noise', () => this.say('system', 'Yard floodlight is drawing attention. Kill it from GhostNet if you need the dark.'));
    this.once(14, 'bay', () => this.say('intercept', 'Dock hand: bay is quiet. Too quiet.'));
    this.once(18, 'alert', () => this.raise(1, 'camera-glance'));
    this.once(21, 'clear', () => this.raise(0, 'lost-contact'));
    this.once(26, 'office', () => this.say('handler', 'Office terminal is in reach. Breach the security net when you are ready.'));
  }

  private once(at: number, id: string, fn: () => void) {
    if (this.time >= at && !this.fired.has(id)) {
      this.fired.add(id);
      fn();
    }
  }

  private enemies(): TrackedEnemy[] {
    const tracks: TrackedEnemy[] = [];
    const seen: { id: string; x: number; z: number; facing: number; from: number; until: number }[] = [
      { id: 'g2', x: 24.5, z: 30.5, facing: Math.PI, from: 6, until: 12 },
      { id: 'g3', x: 27.5 + Math.sin(this.time * 0.4) * 3, z: 20.5, facing: 0.2, from: 13, until: 17.5 },
      { id: 'g1', x: 28.5, z: 13.5, facing: Math.PI, from: 16.5, until: 20 },
    ];
    for (const s of seen) {
      if (this.time >= s.from && this.time < s.until) {
        this.lastSeen.set(s.id, { x: s.x, z: s.z, facing: s.facing, at: this.time });
        tracks.push({
          id: s.id,
          position: { x: s.x, z: s.z },
          facing: s.facing,
          confidence: 'confirmed',
          lastSeenAt: this.time,
          source: 'camera',
        });
      } else if (this.lastSeen.has(s.id)) {
        const last = this.lastSeen.get(s.id)!;
        if (this.time - last.at <= 30) {
          tracks.push({
            id: s.id,
            position: { x: last.x, z: last.z },
            facing: last.facing,
            confidence: 'stale',
            lastSeenAt: last.at,
            source: 'camera',
          });
        }
      }
    }
    return tracks;
  }

  private devices(): DeviceSnapshot[] {
    return annex.devices.map((def) => {
      const owned = this.zones.has(def.networkZone);
      let state: DeviceSnapshot['state'] = {};
      let actions: string[] = [];
      if (def.type === 'light') {
        const on = this.lights.get(def.id)!.on;
        state = { on };
        if (owned) actions = ['toggle'];
      } else if (def.type === 'camera') {
        const c = this.cams.get(def.id)!;
        const secondsLeft = c.mode === 'online' ? 0 : Math.max(0, Math.ceil(c.until - this.time));
        state = { mode: c.mode, secondsLeft };
        if (owned && c.mode === 'online') actions = ['disable'];
      } else if (def.type === 'door') {
        const locked = this.doors.get(def.id)!.locked;
        state = { locked };
        if (owned && !def.isExit) actions = locked ? ['unlock'] : ['lock'];
      } else if (def.type === 'terminal') {
        state = { inRange: this.player.accessPoint === def.id };
      }
      return {
        id: def.id,
        type: def.type,
        name: def.name,
        zone: def.networkZone,
        position: def.position,
        state,
        actions,
      };
    });
  }

  private buildState(): CompanionSnapshot {
    return {
      time: Math.round(this.time * 10) / 10,
      mission: this.mission,
      player: {
        ...this.player,
        position: { ...this.player.position },
        inventory: this.player.inventory.map((i) => ({ ...i })),
      },
      alertLevel: this.alertLevel,
      trace: Math.round(this.trace),
      zones: [...this.zones],
      devices: this.devices(),
      enemies: this.enemies(),
    };
  }

  private act(deviceId: string, action: string): { accepted: boolean; reason?: string } {
    if (this.mission.status !== 'active') return { accepted: false, reason: 'mission-not-active' };
    const def = annex.devices.find((d) => d.id === deviceId);
    if (!def) return { accepted: false, reason: 'unknown-device' };
    const snap = this.devices().find((d) => d.id === deviceId);
    if (!snap?.actions.includes(action)) return { accepted: false, reason: 'no-access' };
    if (def.type === 'light') {
      const l = this.lights.get(def.id)!;
      l.on = !l.on;
      this.trace = Math.min(100, this.trace + 2);
      this.say('system', `${def.name} ${l.on ? 'on' : 'off'}.`);
      return { accepted: true };
    }
    if (def.type === 'door') {
      this.doors.get(def.id)!.locked = action === 'lock';
      this.trace = Math.min(100, this.trace + 2);
      this.say('system', `${def.name} ${action === 'lock' ? 'locked' : 'unlocked'}.`);
      return { accepted: true };
    }
    if (def.type === 'camera' && action === 'disable') {
      const c = this.cams.get(def.id)!;
      c.mode = 'disabled';
      c.until = this.time + 15;
      this.trace = Math.min(100, this.trace + 15);
      return { accepted: true };
    }
    return { accepted: false, reason: 'unsupported' };
  }

  private hack(accessPointId: string, targetDeviceId: string, result: HackResult): { accepted: boolean; reason?: string } {
    if (this.mission.status !== 'active') return { accepted: false, reason: 'mission-not-active' };
    if (this.player.accessPoint !== accessPointId) return { accepted: false, reason: 'out-of-range' };
    const terminal = annex.devices.find((d) => d.id === accessPointId);
    const target = annex.devices.find((d) => d.id === targetDeviceId);
    if (!terminal || terminal.type !== 'terminal' || !target) return { accepted: false, reason: 'unknown-device' };
    if (target.networkZone !== terminal.grantsZone) return { accepted: false, reason: 'wrong-network' };
    this.trace = Math.min(100, this.trace + Math.max(0, Math.min(100, result.traceAdded || 0)));
    if (result.outcome === 'aborted') return { accepted: false, reason: 'aborted' };
    if (result.outcome === 'failed') {
      this.say('system', 'Breach rejected. Security net logged the attempt.');
      this.raise(1, 'network-intrusion');
      return { accepted: false, reason: 'breach-failed' };
    }
    const newlyOwned = !this.zones.has(terminal.grantsZone);
    this.zones.add(terminal.grantsZone);
    if (newlyOwned) this.say('system', `${terminal.grantsZone.toUpperCase()} net compromised.`);
    if (target.type === 'camera') {
      const c = this.cams.get(target.id)!;
      c.mode = 'disabled';
      c.until = this.time + (HACK_DISABLE[result.outcome] ?? 8);
    }
    return { accepted: true };
  }

  private raise(level: AlertLevel, reason: string) {
    this.alertLevel = level;
    this.alertEvent = { level, reason };
    this.alertChanged = true;
    if (level > 0) this.say('system', `Alert ${level}: ${reason.replace(/-/g, ' ')}.`);
  }

  private say(from: CommsMessage['from'], text: string) {
    const message: CommsMessage = { id: `m${++this.commsSeq}`, from, text, time: Math.round(this.time * 10) / 10 };
    this.comms.push(message);
    this.pendingComms.push(message);
  }
}
