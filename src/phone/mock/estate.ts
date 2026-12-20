/**
 * The mock estate for phone.html?mock=1: a stand-in for Level 1 (docs/vision-v2.md §2) at full
 * size, 240 × 190 m. Docks at the south, the yard, the warehouse (2 floors) and the third
 * building (2 floors + basement) at the front, the main building (3 floors with setbacks) at
 * the back. Built from code with the Grid helper so it's easy to change.
 *
 * This is NOT the game's level (Codex builds that in src/game/level). It only has to look and
 * behave like a v3 session so every phone screen can be built and tested without the laptop.
 */
import type { BuildingSnapshot, DeviceType, FloorIndex, MapSnapshot, NetworkZoneId, Vec2 } from '../../shared/events';
import { Grid, rng } from './grid';

export const ESTATE_W = 240;
export const ESTATE_H = 190;

type Room = { id: string; name: string; x: number; z: number; w: number; h: number };

interface FloorDef {
  index: FloorIndex;
  name: string;
  grid: Grid;
  rooms: Room[];
}

interface BuildingDef {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  h: number;
  floors: FloorDef[];
}

const room = (id: string, name: string, x: number, z: number, w: number, h: number): Room => ({ id, name, x, z, w, h });

// ---------------------------------------------------------------------------
// Warehouse: x 28..83, z 92..131. Two floors; the colonel's office and the prisoner upstairs.
// ---------------------------------------------------------------------------
function warehouse(): BuildingDef {
  const X = 28;
  const Z = 92;
  const W = 56;
  const H = 40;
  const f0 = new Grid(X, Z, W, H, '.').box(X, Z, W, H);
  f0.vline(70, 92, 13).hline(70, 104, 14).set(70, 98, 'D').set(77, 104, '_');
  for (const z of [97, 101, 105]) f0.fill(33, z, 18, 1, 'S');
  f0.fill(56, 112, 3, 3, 'C').fill(36, 116, 4, 2, 'C').fill(46, 122, 2, 4, 'C').fill(62, 120, 4, 2, 'C').fill(66, 126, 3, 3, 'C');
  f0.fill(52, 116, 2, 3, 'T');
  f0.fill(74, 95, 4, 1, 'k');
  f0.fill(76, 108, 4, 4, '^');
  f0.fill(40, 131, 2, 1, 'D').set(28, 100, 'D').set(60, 92, 'D');
  for (const x of [60, 66, 72]) f0.set(x, 131, 'W');
  for (const z of [112, 118, 124]) f0.set(83, z, 'W');

  const f1 = new Grid(X, Z, W, H, '.').box(X, Z, W, H);
  f1.hline(28, 107, 56).hline(28, 112, 56);
  f1.vline(55, 92, 16).vline(70, 92, 16);
  f1.set(42, 107, '_').set(62, 107, '_').set(77, 107, '_');
  f1.vline(50, 112, 20).vline(60, 112, 20).hline(50, 122, 11);
  f1.set(40, 112, '_').set(55, 112, 'D').set(70, 112, '_').set(55, 122, '_');
  f1.fill(38, 98, 5, 2, 'k').fill(58, 95, 1, 10, 'S').fill(66, 95, 1, 10, 'S').fill(73, 94, 6, 1, 'R');
  for (const z of [115, 119, 123, 127]) f1.fill(31, z, 4, 1, 'k').fill(43, z, 4, 1, 'k');
  f1.fill(64, 116, 6, 2, 'k');
  f1.fill(76, 108, 4, 4, '^');
  for (const x of [40, 62]) f1.set(x, 92, 'W');
  for (const x of [45, 70]) f1.set(x, 131, 'W');
  f1.set(83, 122, 'W').set(83, 100, 'W');

  return {
    id: 'warehouse',
    name: 'Warehouse',
    x: X,
    z: Z,
    w: W,
    h: H,
    floors: [
      {
        index: 0,
        name: 'Ground floor',
        grid: f0,
        rooms: [room('wh-hall', 'Loading hall', 29, 93, 41, 38), room('wh-office', 'Yard office', 71, 93, 12, 11), room('wh-bay', 'Bay', 71, 105, 12, 26)],
      },
      {
        index: 1,
        name: 'Upper floor',
        grid: f1,
        rooms: [
          room('wh-colonel', "Colonel's office", 29, 93, 26, 14),
          room('wh-records', 'Records', 56, 93, 14, 14),
          room('wh-radio', 'Radio room', 71, 93, 12, 14),
          room('wh-corridor', 'Corridor', 29, 108, 54, 4),
          room('wh-barracks', 'Barracks', 29, 113, 21, 18),
          room('wh-cell', 'Cell', 51, 113, 9, 9),
          room('wh-store', 'Store', 51, 123, 9, 8),
          room('wh-guards', 'Guard room', 61, 113, 22, 18),
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Third building: x 160..205, z 94..127. Two floors and the basement dungeon.
// ---------------------------------------------------------------------------
function thirdBuilding(): BuildingDef {
  const X = 160;
  const Z = 94;
  const W = 46;
  const H = 34;
  const stairwell = (g: Grid) => g.vline(197, 94, 8).hline(197, 101, 9).set(197, 99, '_').fill(199, 96, 4, 4, '^');

  const f0 = new Grid(X, Z, W, H, '.').box(X, Z, W, H);
  f0.hline(160, 114, 46).set(170, 114, '_').set(195, 114, '_');
  f0.vline(183, 94, 21).set(183, 104, '_');
  stairwell(f0);
  f0.fill(176, 120, 12, 1, 'k');
  for (const z of [98, 102, 106, 110]) f0.fill(164, z, 15, 1, 'k');
  for (const z of [104, 108]) f0.fill(186, z, 9, 1, 'k');
  f0.fill(182, 127, 2, 1, 'D').set(160, 110, 'D').set(170, 94, 'D');
  for (const x of [166, 198]) f0.set(x, 127, 'W');
  f0.set(160, 100, 'W').set(205, 110, 'W').set(205, 120, 'W');

  const f1 = new Grid(X, Z, W, H, '.').box(X, Z, W, H);
  f1.vline(190, 94, 34).set(190, 110, '_').set(190, 120, '_');
  stairwell(f1);
  for (const z of [98, 103, 108, 113, 118, 123]) f1.fill(163, z, 3, 1, 'k').fill(176, z, 3, 1, 'k');
  f1.fill(194, 112, 6, 4, 'k');
  for (const x of [170, 180]) f1.set(x, 94, 'W');
  for (const x of [168, 198]) f1.set(x, 127, 'W');

  const b = new Grid(X, Z, W, H, '.').box(X, Z, W, H);
  b.vline(181, 94, 34).set(181, 100, '_');
  b.hline(160, 111, 21).set(170, 111, '_');
  stairwell(b);
  b.fill(164, 97, 3, 3, 'R').fill(170, 97, 3, 3, 'R').fill(176, 100, 2, 6, 'R');
  b.set(181, 116, 'D');
  b.vline(196, 104, 23, 'F').hline(196, 103, 10).hline(196, 110, 10, 'F').hline(196, 116, 10, 'F').hline(196, 121, 10, 'F');
  b.fill(186, 110, 3, 2, 'k');
  b.fill(160, 122, 5, 1, 'v');

  return {
    id: 'third',
    name: 'Third building',
    x: X,
    z: Z,
    w: W,
    h: H,
    floors: [
      {
        index: 1,
        name: 'First floor',
        grid: f1,
        rooms: [room('tb-dorm', 'Dormitory', 161, 95, 29, 32), room('tb-rec', 'Rec room', 191, 102, 14, 25), room('tb-stairs1', 'Stairs', 198, 95, 7, 6)],
      },
      {
        index: 0,
        name: 'Ground floor',
        grid: f0,
        rooms: [
          room('tb-lab-a', 'Lab A', 161, 95, 22, 19),
          room('tb-lab-b', 'Lab B', 184, 95, 13, 19),
          room('tb-stairs0', 'Stairs', 198, 95, 7, 6),
          room('tb-reception', 'Reception', 161, 115, 44, 12),
        ],
      },
      {
        index: -1,
        name: 'Basement',
        grid: b,
        rooms: [
          room('tb-boiler', 'Boiler room', 161, 95, 20, 16),
          room('tb-tunnel', 'Service tunnel', 161, 112, 20, 15),
          room('tb-dungeon', 'Dungeon', 182, 104, 14, 23),
          room('tb-cells', 'Cells', 197, 104, 8, 23),
          room('tb-stairsb', 'Stairs', 198, 95, 7, 6),
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Main building: x 70..169, z 16..65. Three floors; each one smaller, so terraces step back.
// ---------------------------------------------------------------------------
function mainBuilding(): BuildingDef {
  const X = 70;
  const Z = 16;
  const W = 100;
  const H = 50;
  const stairs = (g: Grid) => g.fill(117, 36, 6, 4, '^');

  const f0 = new Grid(X, Z, W, H, '.').box(X, Z, W, H);
  f0.vline(100, 16, 50).set(100, 30, '_').set(100, 55, '_');
  f0.hline(70, 40, 31).set(85, 40, '_');
  f0.hline(100, 45, 41).set(110, 45, '_').set(130, 45, '_');
  f0.vline(140, 16, 50).set(140, 30, '_').set(140, 55, '_');
  f0.hline(140, 40, 30).set(155, 40, '_');
  stairs(f0);
  for (const z of [22, 28]) f0.fill(106, z, 8, 1, 'k').fill(126, z, 8, 1, 'k');
  f0.fill(73, 19, 1, 18, 'k').fill(80, 26, 10, 2, 'k').fill(74, 48, 6, 2, 'k').fill(90, 58, 2, 2, 'S');
  f0.fill(104, 50, 2, 2, 'C').fill(134, 50, 2, 2, 'C').fill(104, 60, 2, 2, 'C').fill(134, 60, 2, 2, 'C');
  f0.fill(146, 48, 3, 6, 'T').fill(156, 48, 3, 6, 'T').fill(146, 20, 1, 16, 'S');
  f0.fill(119, 65, 2, 1, 'D').set(70, 52, 'D').set(169, 52, 'D').set(110, 16, 'D').set(130, 16, 'D').fill(154, 65, 4, 1, 'D');
  for (const x of [80, 90, 130, 150, 162]) f0.set(x, 65, 'W');
  for (const x of [80, 90, 150, 160]) f0.set(x, 16, 'W');
  f0.set(70, 25, 'W').set(70, 34, 'W').set(169, 25, 'W');

  // Floor 1: footprint x 76..163, z 16..59; the rest of the roof below is a terrace.
  const f1 = new Grid(X, Z, W, H, '=').box(X, Z, W, H, 'F');
  f1.fill(76, 16, 88, 44, '.').box(76, 16, 88, 44);
  f1.vline(100, 16, 44).set(100, 28, '_').set(100, 50, '_');
  f1.vline(140, 16, 44).set(140, 28, '_').set(140, 50, '_');
  f1.hline(100, 41, 41).set(120, 41, '_');
  stairs(f1);
  f1.fill(120, 59, 1, 1, 'D').set(90, 59, '_').set(150, 59, '_');
  for (const z of [20, 26, 32]) f1.fill(80, z, 6, 1, 'k').fill(90, z, 6, 1, 'k');
  f1.fill(104, 45, 32, 1, 'k').fill(104, 49, 1, 6, 'R').fill(135, 49, 1, 6, 'R');
  for (const x of [144, 150, 156]) f1.fill(x, 20, 1, 34, 'S');
  f1.fill(80, 62, 2, 2, 'C').fill(110, 62, 2, 2, 'C').fill(130, 62, 2, 2, 'C').fill(158, 62, 2, 2, 'C');
  for (const x of [84, 96, 144, 156]) f1.set(x, 59, 'W');

  // Floor 2: footprint x 88..151, z 16..47; a second terrace on floor 1's roof.
  const f2 = new Grid(X, Z, W, H, ' ');
  f2.fill(76, 16, 88, 44, '=').box(76, 16, 88, 44, 'F');
  f2.fill(88, 16, 64, 32, '.').box(88, 16, 64, 32);
  f2.vline(109, 16, 32).vline(131, 16, 32).set(109, 40, '_').set(131, 40, '_');
  f2.hline(109, 31, 23).set(120, 31, 'D');
  f2.set(120, 47, '_');
  stairs(f2);
  f2.fill(112, 18, 1, 10, 'R').fill(128, 18, 1, 10, 'R').fill(118, 22, 4, 2, 'k');
  f2.fill(92, 20, 8, 2, 'k').fill(92, 30, 2, 10, 'S').fill(136, 22, 8, 5, 'k');
  for (const x of [96, 140]) f2.set(x, 47, 'W');
  f2.fill(100, 52, 2, 2, 'C').fill(140, 52, 2, 2, 'C');

  return {
    id: 'main',
    name: 'Main building',
    x: X,
    z: Z,
    w: W,
    h: H,
    floors: [
      {
        index: 2,
        name: 'Top floor',
        grid: f2,
        rooms: [
          room('mb-data', 'Data room', 110, 17, 21, 14),
          room('mb-study', 'Study', 89, 17, 20, 30),
          room('mb-suite', 'Master suite', 132, 17, 19, 30),
          room('mb-landing2', 'Landing', 110, 32, 21, 15),
          room('mb-terrace2', 'Upper terrace', 76, 48, 88, 12),
        ],
      },
      {
        index: 1,
        name: 'First floor',
        grid: f1,
        rooms: [
          room('mb-offices', 'Offices', 77, 17, 23, 42),
          room('mb-gallery', 'Gallery', 101, 17, 39, 24),
          room('mb-security', 'Security room', 101, 42, 39, 17),
          room('mb-library', 'Library', 141, 17, 22, 42),
          room('mb-terrace1', 'Terrace', 70, 60, 100, 6),
        ],
      },
      {
        index: 0,
        name: 'Ground floor',
        grid: f0,
        rooms: [
          room('mb-kitchen', 'Kitchen', 71, 17, 29, 23),
          room('mb-guardroom', 'Guard room', 71, 41, 29, 24),
          room('mb-hall', 'Great hall', 101, 17, 39, 28),
          room('mb-lobby', 'Lobby', 101, 46, 39, 19),
          room('mb-service', 'Service rooms', 141, 17, 28, 23),
          room('mb-garage', 'Garage', 141, 41, 28, 24),
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Grounds
// ---------------------------------------------------------------------------
function grounds(buildings: BuildingDef[]): Grid {
  const g = new Grid(0, 0, ESTATE_W, ESTATE_H, ' ');
  g.fill(0, 0, ESTATE_W, 166, 'g');
  g.fill(0, 166, ESTATE_W, 6, 'b');
  g.fill(0, 172, ESTATE_W, 18, '~');
  g.fill(40, 172, 6, 15, 'b').fill(110, 172, 8, 17, 'b').fill(180, 172, 6, 15, 'b');
  g.fill(47, 175, 3, 9, 'T').fill(119, 177, 3, 10, 'T').fill(187, 176, 3, 8, 'T');
  g.fill(30, 167, 2, 3, 'C').fill(70, 167, 2, 2, 'C').fill(96, 168, 2, 2, 'C').fill(140, 167, 3, 2, 'C').fill(160, 168, 2, 2, 'C');

  // The slope up from the water: a stepped path and a service ramp.
  g.fill(111, 151, 8, 15, 'p').fill(111, 156, 8, 4, '^');
  g.fill(200, 151, 8, 15, ',');

  // Estate wall with the south gate and the service gate.
  g.box(4, 4, 232, 147);
  g.fill(113, 150, 4, 1, 'D').fill(202, 150, 4, 1, 'D');
  g.box(123, 141, 6, 6).fill(124, 142, 4, 4, '.').set(123, 144, '_');

  // Roads and parking.
  g.fill(8, 74, 224, 6, ',');
  g.fill(112, 66, 8, 84, ',');
  g.fill(52, 80, 6, 12, ',');
  g.fill(180, 80, 6, 14, ',');
  g.fill(200, 80, 8, 70, ',');
  g.fill(188, 36, 40, 34, ',');
  for (const x of [192, 198, 204, 216, 222]) g.fill(x, 39, 2, 4, 'T');
  g.fill(193, 61, 4, 2, 'T').fill(212, 62, 4, 2, 'T');

  // Hedges along the drive (low cover) with gaps.
  for (let z = 84; z < 141; z++) {
    if ((z - 84) % 12 < 9) g.set(110, z, 'h').set(121, z, 'h');
  }
  // Garden walls and planters in the yard.
  g.fill(70, 140, 20, 1, 'C').fill(140, 140, 20, 1, 'C').fill(20, 60, 1, 10, 'C').fill(176, 20, 1, 10, 'C');

  for (const b of buildings) g.stamp(b.floors.find((f) => f.index === 0)!.grid);

  // Routes that start outdoors: climb spots, a ladder, the drain into the basement.
  g.set(85, 122, 'c');
  g.set(88, 66, 'c').set(89, 66, 'c');
  g.set(170, 50, 'H');
  g.fill(148, 122, 12, 1, 'v');

  // Trees: seeded scatter on open grass, away from roads and buildings.
  const r = rng(7);
  const clear = (x: number, z: number) => {
    for (let dz = -3; dz <= 4; dz++) for (let dx = -3; dx <= 4; dx++) if (g.get(x + dx, z + dz) !== 'g') return false;
    return true;
  };
  for (let i = 0; i < 900; i++) {
    const x = 6 + Math.floor(r() * 228);
    const z = 6 + Math.floor(r() * 158);
    if (z > 146 && z < 152) continue;
    if (clear(x, z)) g.fill(x, z, 2, 2, 't');
  }
  return g;
}

// ---------------------------------------------------------------------------
// Devices, guards and the operative's route
// ---------------------------------------------------------------------------

export interface DeviceDef {
  id: string;
  type: DeviceType;
  name: string;
  zone: NetworkZoneId;
  position: Vec2;
  building: string | null;
  floor: FloorIndex;
  facing?: number;
  fov?: number;
  range?: number;
  /** Lights: on at start. Doors: locked at start. */
  initially?: boolean;
}

const deg = (d: number) => (d * Math.PI) / 180;
const E = 0;
const S = Math.PI / 2;
const W_ = Math.PI;
const N = -Math.PI / 2;

function cam(id: string, name: string, zone: NetworkZoneId, x: number, z: number, facing: number, range: number, building: string | null = null, floor = 0, fovDeg = 70): DeviceDef {
  return { id, type: 'camera', name, zone, position: { x, z }, building, floor, facing, fov: deg(fovDeg), range };
}
function light(id: string, name: string, zone: NetworkZoneId, x: number, z: number, building: string | null = null, floor = 0, on = true): DeviceDef {
  return { id, type: 'light', name, zone, position: { x, z }, building, floor, initially: on };
}
function door(id: string, name: string, zone: NetworkZoneId, x: number, z: number, building: string | null = null, floor = 0, locked = false): DeviceDef {
  return { id, type: 'door', name, zone, position: { x, z }, building, floor, initially: locked };
}

export function estateDevices(): DeviceDef[] {
  const x = 'exterior';
  return [
    // Exterior network: owned from the start.
    cam('cam-dock', 'Dock camera', x, 100.5, 165.2, deg(172), 32),
    cam('cam-gate', 'South gate camera', x, 121.5, 148.5, deg(100), 18),
    cam('cam-drive', 'Drive camera', x, 123.5, 100.5, S, 24),
    cam('cam-wh-load', 'Warehouse loading camera', x, 44.5, 133.5, deg(60), 16),
    cam('cam-wh-west', 'Warehouse west camera', x, 26.5, 90.5, S, 20),
    cam('cam-tb-front', 'Third building front camera', x, 190.5, 129.5, deg(110), 18),
    cam('cam-tb-drain', 'Drain camera', x, 146.5, 128.5, N, 14),
    cam('cam-main-front', 'Main front camera', x, 111.5, 67.5, deg(80), 24),
    cam('cam-main-east', 'Main east camera', x, 171.5, 30.5, S, 22),
    cam('cam-parking', 'Parking camera', x, 187.5, 34.5, deg(30), 24),
    light('lt-dock-w', 'West dock lamp', x, 60.5, 168.5),
    light('lt-dock', 'Start pier lamp', x, 113.5, 169.5),
    light('lt-dock-e', 'East dock lamp', x, 170.5, 168.5),
    light('lt-gate', 'Gate floodlight', x, 115.5, 146.5),
    light('lt-drive-1', 'Drive lamp', x, 109.5, 100.5),
    light('lt-drive-2', 'Drive lamp', x, 122.5, 124.5),
    light('lt-yard-w', 'West yard floodlight', x, 58.5, 84.5),
    light('lt-yard-e', 'East yard floodlight', x, 178.5, 84.5),
    light('lt-main-steps', 'Main steps light', x, 120.5, 70.5),
    light('lt-parking', 'Parking floodlight', x, 206.5, 55.5),
    door('dr-gate', 'South gate', x, 115, 150.5, null, 0, true),
    door('dr-service', 'Service gate', x, 204, 150.5, null, 0, true),

    // Warehouse network.
    cam('cam-wh-hall', 'Loading hall camera', 'warehouse', 29.5, 130.5, deg(-45), 26, 'warehouse', 0),
    cam('cam-wh-back', 'Back door camera', 'warehouse', 62.5, 93.5, deg(120), 16, 'warehouse', 0),
    cam('cam-wh-office', 'Yard office camera', 'warehouse', 82.5, 93.5, deg(135), 12, 'warehouse', 0),
    cam('cam-wh-corr', 'Upstairs corridor camera', 'warehouse', 29.5, 109.5, E, 32, 'warehouse', 1),
    cam('cam-wh-cell', 'Cell camera', 'warehouse', 59.5, 113.5, deg(135), 10, 'warehouse', 1),
    cam('cam-wh-colonel', "Colonel's office camera", 'warehouse', 54.5, 93.5, deg(150), 20, 'warehouse', 1),
    light('lt-wh-hall-1', 'Hall lights', 'warehouse', 42.5, 112.5, 'warehouse', 0),
    light('lt-wh-hall-2', 'Hall lights', 'warehouse', 60.5, 124.5, 'warehouse', 0),
    light('lt-wh-office', 'Office lamp', 'warehouse', 76.5, 98.5, 'warehouse', 0),
    light('lt-wh-corr', 'Corridor lights', 'warehouse', 50.5, 109.5, 'warehouse', 1),
    light('lt-wh-colonel', "Colonel's lamp", 'warehouse', 40.5, 101.5, 'warehouse', 1),
    light('lt-wh-cell', 'Cell bulb', 'warehouse', 55.5, 117.5, 'warehouse', 1, false),
    door('dr-wh-load', 'Loading door', 'warehouse', 41, 131.5, 'warehouse', 0, true),
    door('dr-wh-side', 'Side door', 'warehouse', 28.5, 100.5, 'warehouse', 0, false),
    door('dr-wh-back', 'Back door', 'warehouse', 60.5, 92.5, 'warehouse', 0, true),
    door('dr-wh-office', 'Office door', 'warehouse', 70.5, 98.5, 'warehouse', 0, false),
    door('dr-wh-cell', 'Cell door', 'warehouse', 55.5, 112.5, 'warehouse', 1, true),

    // Third building network.
    cam('cam-tb-recep', 'Reception camera', 'third', 204.5, 115.5, deg(160), 22, 'third', 0),
    cam('cam-tb-lab', 'Lab camera', 'third', 161.5, 95.5, deg(40), 20, 'third', 0),
    cam('cam-tb-dorm', 'Dormitory camera', 'third', 161.5, 126.5, deg(-40), 24, 'third', 1),
    cam('cam-tb-dungeon', 'Dungeon camera', 'third', 182.5, 104.5, deg(45), 22, 'third', -1),
    cam('cam-tb-boiler', 'Boiler room camera', 'third', 179.5, 95.5, deg(150), 18, 'third', -1),
    light('lt-tb-recep', 'Reception lights', 'third', 183.5, 121.5, 'third', 0),
    light('lt-tb-lab', 'Lab lights', 'third', 172.5, 104.5, 'third', 0),
    light('lt-tb-dorm', 'Dorm lights', 'third', 175.5, 110.5, 'third', 1, false),
    light('lt-tb-dungeon', 'Dungeon lamp', 'third', 189.5, 115.5, 'third', -1),
    door('dr-tb-front', 'Front doors', 'third', 183, 127.5, 'third', 0, true),
    door('dr-tb-side', 'Side door', 'third', 160.5, 110.5, 'third', 0, true),
    door('dr-tb-back', 'Back door', 'third', 170.5, 94.5, 'third', 0, false),
    door('dr-tb-dungeon', 'Dungeon door', 'third', 181.5, 116.5, 'third', -1, true),

    // Main building network.
    cam('cam-mb-lobby', 'Lobby camera', 'main', 101.5, 46.5, deg(35), 26, 'main', 0),
    cam('cam-mb-hall', 'Great hall camera', 'main', 139.5, 17.5, deg(150), 28, 'main', 0),
    cam('cam-mb-kitchen', 'Kitchen camera', 'main', 71.5, 17.5, deg(40), 22, 'main', 0),
    cam('cam-mb-garage', 'Garage camera', 'main', 168.5, 64.5, deg(-140), 22, 'main', 0),
    cam('cam-mb-terrace', 'Terrace camera', 'main', 70.5, 62.5, E, 34, 'main', 1),
    cam('cam-mb-security', 'Security room camera', 'main', 139.5, 58.5, deg(-150), 26, 'main', 1),
    cam('cam-mb-gallery', 'Gallery camera', 'main', 101.5, 17.5, deg(30), 28, 'main', 1),
    cam('cam-mb-data', 'Data room camera', 'main', 110.5, 17.5, deg(40), 16, 'main', 2),
    cam('cam-mb-landing', 'Landing camera', 'main', 130.5, 46.5, deg(-140), 18, 'main', 2),
    light('lt-mb-lobby', 'Lobby chandelier', 'main', 120.5, 55.5, 'main', 0),
    light('lt-mb-hall', 'Great hall lights', 'main', 120.5, 30.5, 'main', 0),
    light('lt-mb-kitchen', 'Kitchen lights', 'main', 85.5, 28.5, 'main', 0),
    light('lt-mb-terrace', 'Terrace lamps', 'main', 120.5, 62.5, 'main', 1),
    light('lt-mb-security', 'Security room lights', 'main', 120.5, 50.5, 'main', 1),
    light('lt-mb-data', 'Data room lights', 'main', 120.5, 24.5, 'main', 2),
    door('dr-mb-front', 'Front doors', 'main', 120, 65.5, 'main', 0, true),
    door('dr-mb-west', 'West door', 'main', 70.5, 52.5, 'main', 0, true),
    door('dr-mb-east', 'East door', 'main', 169.5, 52.5, 'main', 0, false),
    door('dr-mb-garage', 'Garage door', 'main', 156, 65.5, 'main', 0, true),
    door('dr-mb-terrace', 'Terrace door', 'main', 120.5, 59.5, 'main', 1, true),
    door('dr-mb-data', 'Data room door', 'main', 120.5, 31.5, 'main', 2, true),
  ];
}

export interface GuardDef {
  id: string;
  building: string | null;
  floor: FloorIndex;
  /** Closed patrol loop. One point = stands still (looks around). */
  route: [number, number][];
  speed: number;
}

export function estateGuards(): GuardDef[] {
  return [
    { id: 'g1', building: null, floor: 0, route: [[60, 168.5], [95, 168.5], [95, 170.5], [60, 170.5]], speed: 1.3 },
    { id: 'g2', building: null, floor: 0, route: [[170, 168.5], [184, 168.5], [183, 183], [170, 169.5]], speed: 1.1 },
    { id: 'g3', building: null, floor: 0, route: [[126, 148.5], [131, 148.5]], speed: 0.6 },
    { id: 'g4', building: null, floor: 0, route: [[24, 88], [88, 88], [88, 136], [24, 136]], speed: 1.4 },
    { id: 'g5', building: null, floor: 0, route: [[116, 84], [116, 140]], speed: 1.5 },
    { id: 'g6', building: null, floor: 0, route: [[155, 90], [210, 90], [210, 132], [155, 132]], speed: 1.4 },
    { id: 'g7', building: 'warehouse', floor: 0, route: [[32, 110], [68, 110], [68, 128], [32, 128]], speed: 1.2 },
    { id: 'g8', building: 'warehouse', floor: 1, route: [[32, 109.5], [80, 109.5]], speed: 1.1 },
    { id: 'g9', building: 'warehouse', floor: 1, route: [[44, 102]], speed: 0 },
    { id: 'g10', building: 'third', floor: 0, route: [[165, 120], [200, 120]], speed: 1.0 },
    { id: 'g11', building: 'third', floor: -1, route: [[185, 106], [192, 106], [192, 124], [185, 124]], speed: 0.9 },
    { id: 'g12', building: 'main', floor: 0, route: [[104, 56], [136, 56], [136, 48], [104, 48]], speed: 1.2 },
    { id: 'g13', building: 'main', floor: 1, route: [[74, 62.5], [166, 62.5]], speed: 1.3 },
    { id: 'g14', building: 'main', floor: 2, route: [[114, 26], [126, 26]], speed: 0.7 },
    { id: 'g15', building: null, floor: 0, route: [[112, 69], [128, 69]], speed: 0.9 },
    { id: 'g16', building: 'main', floor: 0, route: [[110, 25], [130, 25], [130, 35], [110, 35]], speed: 1.1 },
  ];
}

export type RouteWait =
  | { kind: 'door'; deviceId: string; timeout: number; hint: string }
  | { kind: 'quick-hack'; cameraId: string; timeout: number }
  | { kind: 'breach'; building: string; timeout: number; hint: string }
  | { kind: 'pause'; seconds: number };

export interface RoutePoint {
  x: number;
  z: number;
  building?: string | null;
  floor?: FloorIndex;
  stance?: 'stand' | 'crouch' | 'prone';
  activity?: 'moving' | 'climbing' | 'crawling' | 'aiming';
  flashlight?: boolean;
  /** Things that happen on arrival. */
  wait?: RouteWait;
  place?: 'noise-maker' | 'emp' | 'c4';
  tag?: string[];
  say?: string;
}

/** The operative's scripted route: dock → gate → warehouse (quick hack, breach) → upstairs → main building data room. */
export function operativeRoute(): RoutePoint[] {
  const wh = { building: 'warehouse', floor: 0 };
  const wh1 = { building: 'warehouse', floor: 1 };
  const mb1 = { building: 'main', floor: 1 };
  const mb2 = { building: 'main', floor: 2 };
  return [
    { x: 113.5, z: 184.5 },
    { x: 113.5, z: 171 },
    { x: 114.5, z: 160, say: 'Steps up from the water. The gate is at the top.' },
    {
      x: 115,
      z: 152.2,
      stance: 'crouch',
      wait: { kind: 'door', deviceId: 'dr-gate', timeout: 45, hint: 'South gate is locked. It is on the exterior net: tap it on the map and unlock it.' },
    },
    { x: 115, z: 146 },
    { x: 100, z: 141, stance: 'crouch', place: 'noise-maker', say: 'Noise-maker placed by the garden wall. Fire it from the map or Kit.' },
    { x: 78, z: 139, stance: 'crouch', activity: 'aiming', tag: ['g4', 'g5'], say: 'Binoculars: two guards tagged.' },
    { x: 52, z: 137.5, stance: 'crouch', place: 'emp' },
    { x: 45.5, z: 135.2, stance: 'crouch', activity: 'aiming', wait: { kind: 'quick-hack', cameraId: 'cam-wh-load', timeout: 30 } },
    { x: 26, z: 136, stance: 'crouch' },
    { x: 25, z: 100.5, stance: 'crouch' },
    { x: 29.5, z: 100.5, ...wh, stance: 'crouch' },
    { x: 31.5, z: 95.5, ...wh, stance: 'crouch', wait: { kind: 'breach', building: 'warehouse', timeout: 90, hint: 'You are inside the warehouse. Breach its network: the button is above the tabs.' } },
    { x: 54, z: 95.5, ...wh, stance: 'crouch' },
    { x: 54, z: 109, ...wh, place: 'c4', say: 'C4 set under the stairs. Detonate it from the map if you need a big distraction.' },
    { x: 77, z: 109.5, ...wh },
    { x: 77.6, z: 109.5, ...wh1, activity: 'climbing' },
    { x: 62, z: 109.5, ...wh1, stance: 'crouch' },
    { x: 56, z: 111, ...wh1, stance: 'crouch', wait: { kind: 'pause', seconds: 4 }, say: 'Prisoner is behind this door. Come back for her once the way out is clear.' },
    { x: 80, z: 118, ...wh1, stance: 'crouch' },
    { x: 82.4, z: 122.5, ...wh1, activity: 'climbing' },
    { x: 86, z: 122.5, building: null, floor: 0, activity: 'climbing' },
    { x: 92, z: 110 },
    { x: 92, z: 80 },
    { x: 88.5, z: 67, stance: 'crouch' },
    { x: 88.5, z: 63, ...mb1, activity: 'climbing' },
    { x: 118, z: 62.5, ...mb1, stance: 'crouch' },
    { x: 120.5, z: 57, ...mb1, stance: 'crouch', wait: { kind: 'breach', building: 'main', timeout: 90, hint: 'Inside the main building. Breach it to see every floor.' } },
    { x: 120.5, z: 44, ...mb1, stance: 'crouch' },
    { x: 119.5, z: 38, ...mb1 },
    { x: 119.8, z: 38, ...mb2, activity: 'climbing' },
    { x: 120.5, z: 33, ...mb2, stance: 'crouch', wait: { kind: 'door', deviceId: 'dr-mb-data', timeout: 45, hint: 'Data room door is locked. Unlock it from the map: top floor.' } },
    { x: 120.5, z: 23, ...mb2, stance: 'crouch', say: 'At the data. Pulling it now.' },
  ];
}

export function buildEstate(): { map: MapSnapshot; buildings: BuildingDef[] } {
  const buildings = [mainBuilding(), warehouse(), thirdBuilding()];
  const ground = grounds(buildings);
  const snapshots: BuildingSnapshot[] = buildings.map((b) => ({
    id: b.id,
    name: b.name,
    x: b.x,
    z: b.z,
    w: b.w,
    h: b.h,
    floors: b.floors.map((f) => ({ index: f.index, name: f.name, tiles: f.grid.rows(), rooms: f.rooms })),
  }));
  const map: MapSnapshot = {
    levelId: 'mock-estate',
    name: 'The Estate (mock)',
    width: ESTATE_W,
    height: ESTATE_H,
    tiles: ground.rows(),
    interiors: buildings.map(({ id, name, x, z, w, h }) => ({ id, name, x, z, w, h })),
    rooms: [
      room('docks', 'Docks', 0, 166, 240, 24),
      room('shore', 'Shore path', 100, 151, 30, 15),
      room('yard', 'Main yard', 5, 70, 230, 80),
      room('parking', 'Parking', 188, 36, 40, 34),
      room('north-garden', 'North garden', 5, 5, 230, 65),
    ],
    buildings: snapshots,
    extraction: { x: 113.5, z: 184.5 },
  };
  return { map, buildings };
}

export const DIRS = { E, S, W: W_, N };
