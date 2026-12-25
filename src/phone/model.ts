/**
 * Pure helpers the phone screens share: buildings and floors, networks, device labels,
 * charge kinds, camera groups. No React, no DOM (tested in model.test.ts).
 */
import type {
  BuildingSnapshot,
  CompanionSnapshot,
  DeviceSnapshot,
  FloorIndex,
  InventoryItem,
  ItemKind,
  MapSnapshot,
  NetworkZoneId,
  TrackedEnemy,
} from '../shared/events';

export const EXTERIOR: NetworkZoneId = 'exterior';

export function buildingById(map: MapSnapshot | null, id: string | null | undefined): BuildingSnapshot | null {
  if (!map?.buildings || !id) return null;
  return map.buildings.find((b) => b.id === id) ?? null;
}

export function buildingAt(map: MapSnapshot, x: number, z: number): BuildingSnapshot | null {
  for (const b of map.buildings ?? []) {
    if (x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.h) return b;
  }
  return null;
}

/** Floors top to bottom, the order a floor switcher shows them. */
export function floorsTopDown(b: BuildingSnapshot): FloorIndex[] {
  return b.floors.map((f) => f.index).sort((a, c) => c - a);
}

/** Short floor label: B for basements, G for ground, 1, 2… above. */
export function floorShort(index: FloorIndex): string {
  if (index < 0) return index === -1 ? 'B' : `B${-index}`;
  if (index === 0) return 'G';
  return String(index);
}

export function floorName(b: BuildingSnapshot | null, index: FloorIndex): string {
  const f = b?.floors.find((fl) => fl.index === index);
  if (f?.name) return f.name;
  if (index < 0) return 'Basement';
  if (index === 0) return 'Ground floor';
  return `Floor ${index}`;
}

/** Where the default floor of a building is: ground if it has one, else its lowest. */
export function defaultFloor(b: BuildingSnapshot): FloorIndex {
  if (b.floors.some((f) => f.index === 0)) return 0;
  return Math.min(...b.floors.map((f) => f.index));
}

export function networkName(map: MapSnapshot | null, zone: NetworkZoneId): string {
  if (zone === EXTERIOR) return 'Exterior';
  const b = buildingById(map, zone);
  if (b) return b.name;
  return zone.charAt(0).toUpperCase() + zone.slice(1);
}

export function isOwned(state: CompanionSnapshot, zone: NetworkZoneId): boolean {
  return state.zones.includes(zone);
}

/** Room name at a point on a given floor (or outdoors), for location labels. */
export function roomNameAt(map: MapSnapshot, x: number, z: number, building: string | null, floor: FloorIndex): string | null {
  const b = buildingById(map, building);
  const rooms = b ? (b.floors.find((f) => f.index === floor)?.rooms ?? []) : map.rooms;
  for (const r of rooms) {
    if (x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.h) return r.name;
  }
  return null;
}

export function operativeLocation(map: MapSnapshot, s: CompanionSnapshot): { place: string; detail: string | null } {
  const p = s.player;
  const b = buildingById(map, p.building ?? null);
  const floor = p.floor ?? 0;
  const room = roomNameAt(map, p.position.x, p.position.z, b?.id ?? null, floor);
  if (b) return { place: `${b.name} · ${floorShort(floor)}`, detail: room };
  return { place: room ?? 'Outdoors', detail: null };
}

// ---------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------

export type ChargeKind = 'c4' | 'noise-maker' | 'emp';

/** What a placed charge is. The action names it first ('detonate' C4, 'activate' noise, 'trigger' EMP). */
export function chargeKind(d: DeviceSnapshot): ChargeKind | null {
  if (d.type !== 'charge') return null;
  const s = String(d.state.item ?? d.state.kind ?? '').toLowerCase();
  if (s === 'c4' || s === 'noise-maker' || s === 'emp') return s;
  if (d.actions.includes('detonate')) return 'c4';
  if (d.actions.includes('activate')) return 'noise-maker';
  if (d.actions.includes('trigger')) return 'emp';
  const n = d.name.toLowerCase();
  if (n.includes('c4')) return 'c4';
  if (n.includes('emp')) return 'emp';
  if (n.includes('noise')) return 'noise-maker';
  return null;
}

export const CHARGE_ITEM: Record<ChargeKind, ItemKind> = { c4: 'c4', 'noise-maker': 'noise-maker', emp: 'emp' };

/** Fire actions on a charge (vision §4): whichever of these the device offers. */
export const FIRE_ACTIONS = ['detonate', 'activate', 'trigger'];

export function fireAction(d: DeviceSnapshot): string | null {
  return d.actions.find((a) => FIRE_ACTIONS.includes(a)) ?? null;
}

/** The game's C4 blast reaches 6 m (BLAST_RADIUS); warn a little further out. */
const BLAST_WARNING_M = 8;

/** C4 fires on one tap, unless the operative would be caught in the blast: then it asks first. */
export function blastRisk(s: Pick<CompanionSnapshot, 'player'>, d: DeviceSnapshot): boolean {
  if (chargeKind(d) !== 'c4') return false;
  const p = s.player;
  const sameFloor = (d.floor ?? 0) === (p.floor ?? 0) && (d.building ?? null) === (p.building ?? null);
  return sameFloor && distance(d.position, p.position) <= BLAST_WARNING_M;
}

/** What the kit lists. Medkits heal on pickup and ammo belongs to its gun, so neither appears. */
export function carriedItems(s: Pick<CompanionSnapshot, 'player'>): InventoryItem[] {
  return s.player.inventory.filter((i) => i.kind !== 'medkit' && i.kind !== 'tranq-darts' && i.kind !== 'pistol-ammo');
}

export function actionLabel(d: DeviceSnapshot, action: string): string {
  switch (action) {
    case 'toggle':
      if (d.type === 'light') return d.state.on ? 'Kill light' : 'Light on';
      return 'Toggle';
    case 'unlock':
      return 'Unlock';
    case 'lock':
      return 'Lock';
    case 'watch':
      return 'View feed';
    case 'detonate':
      return 'Detonate';
    case 'activate':
      return 'Activate';
    case 'trigger':
      return 'Trigger';
    case 'disable':
      return 'Disable';
    default:
      return action.charAt(0).toUpperCase() + action.slice(1).replace(/-/g, ' ');
  }
}

export function cameraMode(d: DeviceSnapshot): string {
  return String(d.state.mode ?? 'online');
}

export function cameraOnline(d: DeviceSnapshot): boolean {
  return cameraMode(d) === 'online';
}

export function secondsLeft(d: DeviceSnapshot): number {
  return Math.max(0, Math.ceil(Number(d.state.secondsLeft ?? 0)));
}

export function deviceStatus(d: DeviceSnapshot): string {
  switch (d.type) {
    case 'light':
      return d.state.on ? 'On' : 'Off';
    case 'door':
      return d.state.locked ? 'Locked' : d.state.open ? 'Open' : 'Unlocked';
    case 'camera': {
      const mode = cameraMode(d);
      const left = secondsLeft(d);
      if (mode === 'online') return 'Online';
      const label = mode === 'disabled' ? 'Off' : mode.charAt(0).toUpperCase() + mode.slice(1);
      return left > 0 ? `${label} · ${left}s` : label;
    }
    case 'drone':
      return d.state.mode === 'online' ? 'Flying' : d.state.mode === 'down' ? 'Destroyed' : 'Off';
    case 'charge':
      return 'Armed';
    default:
      return '';
  }
}

/** Is a device drawn on the given floor of its building? Outdoor devices always are. */
export function onLayer(building: string | null | undefined, floor: FloorIndex | undefined, selected: Record<string, FloorIndex>, map: MapSnapshot): boolean {
  if (!building) return true;
  const b = buildingById(map, building);
  if (!b) return true;
  const sel = selected[building] ?? defaultFloor(b);
  return (floor ?? 0) === sel;
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

export function guardLabel(id: string): string {
  const m = /(\d+)\s*$/.exec(id);
  if (m) return `G-${m[1].padStart(2, '0')}`;
  return id.toUpperCase().slice(0, 8);
}

export function guardStatusLabel(e: TrackedEnemy): string {
  const s = e.status ?? 'calm';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function guardSourceLabel(e: TrackedEnemy): string {
  if (e.tagged) return 'Tagged';
  switch (e.source) {
    case 'camera':
      return 'On camera';
    case 'sensor':
      return 'Sensor';
    case 'radio':
      return 'Radio';
    case 'scan':
      return 'Scan';
    default:
      return 'Tagged';
  }
}

// ---------------------------------------------------------------------------
// Cameras by network and floor
// ---------------------------------------------------------------------------

export interface CameraFloorGroup {
  floor: FloorIndex | null;
  title: string;
  cameras: DeviceSnapshot[];
  /** Outdoor cameras next to this building (exterior network only). */
  near?: BuildingSnapshot | null;
}

/** Outdoor cameras within this many metres of a building's walls are listed "around" it. */
const AROUND_M = 8;

function buildingNear(map: MapSnapshot, p: { x: number; z: number }): BuildingSnapshot | null {
  let best: BuildingSnapshot | null = null;
  let bestD = AROUND_M;
  for (const b of map.buildings ?? []) {
    const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w));
    const dz = Math.max(b.z - p.z, 0, p.z - (b.z + b.h));
    const d = Math.hypot(dx, dz);
    if (d <= bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** A camera's name in a list that already says which building it is around or in. */
export function cameraListName(c: DeviceSnapshot, under: BuildingSnapshot | null | undefined): string {
  if (!under) return c.name;
  for (const sep of [' · ', ' - ', ' ']) {
    const prefix = under.name + sep;
    if (c.name.startsWith(prefix) && c.name.length > prefix.length) {
      const rest = c.name.slice(prefix.length);
      return rest.charAt(0).toUpperCase() + rest.slice(1);
    }
  }
  return c.name;
}

export interface CameraGroup {
  zone: NetworkZoneId;
  title: string;
  owned: boolean;
  building: BuildingSnapshot | null;
  floors: CameraFloorGroup[];
  total: number;
}

/** Exterior first, then buildings in map order, then any other network. */
export function cameraGroups(map: MapSnapshot, s: CompanionSnapshot): CameraGroup[] {
  const cams = s.devices.filter((d) => d.type === 'camera');
  const zones: NetworkZoneId[] = [];
  const push = (z: NetworkZoneId) => {
    if (!zones.includes(z)) zones.push(z);
  };
  // The building the operative stands in comes first once it is ours, then the grounds, then map order.
  const here = s.player.building;
  if (here && isOwned(s, here) && cams.some((c) => c.zone === here)) push(here);
  if (cams.some((c) => c.zone === EXTERIOR)) push(EXTERIOR);
  for (const b of map.buildings ?? []) if (cams.some((c) => c.zone === b.id)) push(b.id);
  for (const c of cams) push(c.zone);

  return zones.map((zone) => {
    const list = cams.filter((c) => c.zone === zone);
    const building = buildingById(map, zone);
    const byFloor = new Map<string, CameraFloorGroup>();
    for (const c of list) {
      const inside = Boolean(c.building);
      const floor = inside ? (c.floor ?? 0) : null;
      // Outdoors on the exterior network: split the grounds from the walls of each building.
      const near = floor === null && zone === EXTERIOR ? buildingNear(map, c.position) : null;
      const key = floor === null ? `out:${near?.id ?? ''}` : String(floor);
      if (!byFloor.has(key)) {
        const b = buildingById(map, c.building ?? null);
        byFloor.set(key, {
          floor,
          title:
            floor !== null
              ? floorName(b, floor)
              : near
                ? `Around the ${lowerFirst(near.name)}`
                : zone === EXTERIOR
                  ? 'Grounds'
                  : 'Outside',
          cameras: [],
          near: near ?? (floor === null ? null : b),
        });
      }
      byFloor.get(key)!.cameras.push(c);
    }
    // Upper floors first; outdoors last inside a building, and the open grounds before the
    // ring of cameras around each building (in map order) on the exterior network.
    const order = (f: CameraFloorGroup) =>
      f.floor !== null ? -f.floor : f.near ? 100 + (map.buildings ?? []).findIndex((b) => b.id === f.near!.id) : zone === EXTERIOR ? 50 : 99;
    const floors = [...byFloor.values()].sort((a, b) => order(a) - order(b));
    return { zone, title: networkName(map, zone), owned: isOwned(s, zone), building, floors, total: list.length };
  });
}

/**
 * How far away something feels: metres on the ground, plus a cost for another floor or another
 * building, so the camera down the corridor beats the one right above your head.
 */
export function reach(s: Pick<CompanionSnapshot, 'player'>, d: Pick<DeviceSnapshot, 'position' | 'building' | 'floor'>): number {
  const p = s.player;
  const metres = distance(p.position, d.position);
  if ((d.building ?? null) !== (p.building ?? null)) return metres + 15;
  return d.building ? metres + 12 * Math.abs((d.floor ?? 0) - (p.floor ?? 0)) : metres;
}

/** Every camera on a network we control, nearest first (ones that are briefly off included). */
export function nearestCameras(s: CompanionSnapshot): DeviceSnapshot[] {
  return s.devices
    .filter((d) => d.type === 'camera' && isOwned(s, d.zone))
    .map((d) => ({ d, r: reach(s, d) }))
    .sort((a, b) => a.r - b.r || a.d.id.localeCompare(b.d.id))
    .map((x) => x.d);
}

/** The next (or previous) feed in an order fixed when the feed was opened, wrapping round. */
export function stepCamera(order: readonly string[], current: string, dir: 1 | -1, s: CompanionSnapshot): string {
  const live = order.filter((id) => id === current || s.devices.some((d) => d.id === id && isOwned(s, d.zone)));
  const i = live.indexOf(current);
  return live.length ? live[(i + dir + live.length) % live.length] : current;
}

export function distance(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function placeLabel(map: MapSnapshot, d: { position: { x: number; z: number }; building?: string | null; floor?: FloorIndex }): string {
  const b = buildingById(map, d.building ?? null);
  const room = roomNameAt(map, d.position.x, d.position.z, b?.id ?? null, d.floor ?? 0);
  if (b) return `${b.name} · ${floorShort(d.floor ?? 0)}${room ? ` · ${room}` : ''}`;
  return room ?? 'Outdoors';
}

export function formatMissionTime(t: number): string {
  const s = Math.max(0, Math.floor(t));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** Human words for ACTION_RESULT reasons. Unknown reasons pass through. */
export function reasonText(reason: string | undefined): string {
  if (!reason) return 'Rejected';
  const known: Record<string, string> = {
    'no-access': 'No access: that network is not yours yet',
    'mission-not-active': 'Mission not active',
    'unknown-device': 'Device not found',
    'not-visible': 'Target not visible on that camera',
    'not-inside': 'Get inside the building first',
    'out-of-range': 'Out of range',
    'already-owned': 'Network already yours',
    'breach-failed': 'Breach failed: security logged it',
    aborted: 'Aborted',
    paused: 'The game is paused',
    cooldown: 'Not ready yet',
    'no-answer': 'No answer from the laptop',
    'hack-expired': 'Too late: the operative moved off the camera',
    'invalid-prompt': 'Too late: the operative moved off the camera',
    'hack-failed': 'Hack failed: security logged it',
    'invalid-hack': 'The game did not accept that hack',
    'doorway-blocked': 'Someone is in the doorway',
    unsupported: 'Not possible on that device',
  };
  return known[reason] ?? reason.replace(/-/g, ' ');
}
