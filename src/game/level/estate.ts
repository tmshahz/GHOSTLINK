import { house } from './house';
import { warehouse } from './warehouse';
import { pumps } from './pumps';
import type { BuildingSnapshot, ItemKind } from '../../shared/events';
import type { GuardDefinition, LevelDefinition, Link, Point } from './types';

// This file is also imported directly by the Node map exporter. All plans use
// integer tile addresses. Only the helpers convert them into metre positions.
const at = (x: number, z: number, floor = 0): Point => ({ x: x + 0.5, z: z + 0.5, floor });
const devices: LevelDefinition['devices'] = [],
  guards: GuardDefinition[] = [],
  links: Link[] = [],
  items: LevelDefinition['items'] = [];
const buildings: BuildingSnapshot[] = [];
const north = -Math.PI / 2,
  south = Math.PI / 2,
  west = Math.PI,
  east = 0;
const out = 'exterior';

class Plan {
  cells: string[][];
  constructor(w: number, h: number, fill: string) {
    this.cells = Array.from({ length: h }, () => Array<string>(w).fill(fill));
  }
  put(x: number, z: number, char: string, w = 1, h = 1) {
    for (let i = z; i < z + h; i++) this.cells[i].fill(char, x, x + w);
  }
  rim(x: number, z: number, w: number, h: number, char: string) {
    this.put(x, z, char, w);
    this.put(x, z + h - 1, char, w);
    this.put(x, z, char, 1, h);
    this.put(x + w - 1, z, char, 1, h);
  }
  rows() {
    return this.cells.map((row) => row.join(''));
  }
}

function camera(name: string, position: Point, facing: number, networkZone = out) {
  const id = 'cam-' + devices.length;
  devices.push({
    type: 'camera',
    id,
    name,
    position,
    networkZone,
    height: 2.6,
    facing,
    sweep: 0.55,
    sweepPeriod: 8 + (devices.length % 5),
    range: networkZone === out ? 22 : 17,
    fov: 1.54,
  });
}
function lamp(name: string, position: Point, networkZone = out, fuse = false) {
  const outdoor = networkZone === out,
    basement = position.floor === -1;
  devices.push({
    type: 'light',
    id: 'lamp-' + devices.length,
    name,
    position,
    networkZone,
    height: outdoor ? 3.8 : 2.86,
    radius: outdoor ? 10 : 7.5,
    intensity: basement ? 0.32 : 0.85,
    color: outdoor ? 0xffcc90 : basement ? 0x8abbd3 : 0xc1e5ff,
    fixture: outdoor ? 'pole' : 'fluorescent',
    on: true,
    fuse,
  });
}
function patrol(name: string, points: Point[], networkZone = out, type: GuardDefinition['type'] = 'standard') {
  const n = guards.length;
  const [spawn, ...stops] = points;
  guards.push({
    id: 'g' + (n + 1),
    type,
    name,
    networkZone,
    spawn,
    loop: true,
    route: [...stops, spawn].map((p, i) => ({ ...p, wait: 1 + ((i + n) % 3) })),
    equipment: n > 1 && n % 3 === 0 ? ['flashlight'] : [],
  });
}
function stash(kind: ItemKind, x: number, z: number, amount = 1, floor = 0) {
  items.push({ id: 'kit-' + items.length, kind, amount, position: at(x, z, floor) });
}

const land = new Plan(240, 190, 'g');
land.rim(0, 0, 240, 164, 'F');
land.put(0, 164, '~', 240, 26);
land.put(1, 157, 'b', 238, 7);
for (const x of [54, 120, 186]) {
  land.put(x - 4, 164, 'b', 9, 24);
  land.put(x - 5, 166, 'J', 1, 1);
  for (let z = 170; z <= 187; z += 5) for (const side of [-5, 5]) land.put(x + side, z, 'J');
  land.put(x - 3, 172, 'C', 2, 2);
  land.put(x + 2, 167, 'C', 2, 2);
}
land.put(120, 184, 'P');
land.put(1, 150, '#', 238);
for (const x of [50, 120, 189]) {
  land.put(x - 4, 134, ',', 9, 23);
  land.put(x - 3, 82, 'p', 7, 51);
}
land.put(8, 134, ',', 224, 7);
land.put(10, 61, ',', 220, 7);
land.put(116, 48, ',', 9, 90);
land.put(13, 6, 'p', 214, 4);
for (const x of [14, 78, 157, 222]) land.put(x, 7, 'p', 4, 131);
for (const z of [42, 82, 111]) land.put(15, z, 'p', 210, 3);
for (const x of [98, 139]) land.put(x, 47, 'p', 3, 89);

// Alternating breaks in the lawns. The long bypass lanes run outside these beds.
for (const x of [24, 84, 103, 130, 148, 211]) {
  for (const z of [18, 36, 53, 74, 91, 108, 126]) {
    if (x === 24 && z === 108) continue;
    if (z < 48 && x >= 96 && x < 144) continue;
    const dz = (x + z) % 4;
    land.put(x, z + dz, 'h', 6, 2);
    land.put(x + (z % 2 ? 0 : 5), z + dz + 2, 'h', 1, 3);
  }
}
for (const x of [37, 58, 168, 193]) {
  for (const z of [19, 37, 51, 73]) land.put(x, z, 'h', 3, 7);
}
for (const [x, z, w, h] of [
  [109, 68, 3, 6],
  [126, 88, 3, 6],
  [111, 114, 3, 7],
  [90, 131, 6, 3],
  [150, 138, 6, 3],
  [72, 114, 3, 6],
  [210, 114, 3, 6],
  [146, 34, 3, 6],
  [66, 69, 7, 3],
  [175, 68, 6, 3],
])
  land.put(x, z, 'T', w, h);
for (const [x, z] of [
  [117, 154],
  [124, 159],
  [111, 144],
  [130, 142],
  [68, 143],
  [168, 144],
  [90, 89],
  [145, 115],
  [125, 75],
  [112, 100],
  [105, 50],
  [136, 51],
  [48, 94],
  [182, 83],
  [35, 132],
  [196, 133],
  [19, 66],
  [218, 78],
])
  land.put(x, z, 'C', 3, 2);

// Yard lamps, named by place (the phone lists them by name). The drive lamps run from the
// water up to the house, the line the design calls "follow the lights".
for (const [x, z, name] of [
  [114, 161, 'Drive lamp 1'],
  [127, 151, 'Drive lamp 2'],
  [114, 137, 'Drive lamp 3'],
  [126, 120, 'Drive lamp 4'],
  [114, 104, 'Drive lamp 5'],
  [126, 84, 'Drive lamp 6'],
  [114, 65, 'Drive lamp 7'],
  [126, 54, 'Drive lamp 8'],
  [51, 132, 'Freight road lamp, far west'],
  [190, 132, 'Freight road lamp, far east'],
  [79, 137, 'Freight road lamp, west'],
  [159, 137, 'Freight road lamp, east'],
  [47, 63, 'Forecourt lamp, far west'],
  [81, 66, 'Forecourt lamp, west'],
  [157, 63, 'Forecourt lamp, east'],
  [193, 66, 'Forecourt lamp, far east'],
  [118, 9, 'Rear service road lamp'],
  [77, 104, 'Warehouse yard lamp'],
  [162, 105, 'Pump house yard lamp'],
] as const)
  lamp(name, at(x, z));
// Yard cameras, named by place (see the sketch in docs/estate-design.md).
for (const [x, z, a, name] of [
  [113, 154, south, 'Seawall, centre gate'],
  [127, 147, north, 'Main drive, foot'],
  [114, 123, north, 'Main drive, south'],
  [126, 97, south, 'Main drive, north'],
  [113, 77, east, 'Drive hedges'],
  [129, 63, west, 'Forecourt, centre'],
  [77, 138, west, 'Freight road, west'],
  [161, 138, east, 'Freight road, east'],
  [76, 64, east, 'Forecourt, west'],
  [163, 63, west, 'Forecourt, east'],
  [53, 151, north, 'Seawall, west gate'],
  [186, 151, north, 'Seawall, east gate'],
] as const)
  camera(name, at(x, z), a);
patrol('Jetty west', [at(116, 161), at(101, 161)]);
patrol('Jetty east', [at(129, 158), at(141, 158)]);
patrol('Seawall', [at(100, 147), at(112, 147)]);
patrol('Freight west', [at(44, 136), at(96, 136)]);
patrol('Freight east', [at(143, 135), at(200, 135)]);
patrol('Drive', [at(112, 128), at(112, 122), at(103, 122), at(103, 129)]);
patrol('West garden', [at(80, 112), at(80, 70)]);
patrol('East garden', [at(158, 117), at(158, 74)]);
patrol('Forecourt', [at(98, 64), at(141, 64)]);
patrol('Motor pool', [at(137, 56), at(150, 56)], out, 'heavy');
patrol('Rear watch', [at(95, 8), at(145, 8)]);
patrol('Orchard', [at(79, 46), at(79, 13)]);

// Plans are literal floor grids and world-space device records, in editor order.
for (const plan of [house, warehouse, pumps]) {
  buildings.push(plan.building);
  links.push(...plan.links);
  devices.push(...plan.devices);
  for (const [name, floor, type, stops] of plan.patrols) {
    const route = stops.map(([x, z, wait, look]) => ({ ...at(x, z, floor), wait, look }));
    const spawn = route.shift()!;
    guards.push({
      name,
      id: 'g' + (guards.length + 1),
      spawn,
      type,
      route: [...route, spawn],
      networkZone: plan.building.id,
      loop: true,
      equipment: plan.building.id === 'pumps' || type === 'heavy' ? ['flashlight'] : [],
    });
  }
}

lamp('Jetty lantern · west', at(116,179));
lamp('Jetty lantern · east', at(124,169));
stash('tranq-darts', 119, 173, 5);
stash('medkit', 118, 177);
stash('medkit', 50, 130);
stash('medkit', 189, 130);
stash('medkit', 120, 49);
stash('medkit', 120, 84);
stash('medkit', 133, 41, 1, 1);
stash('knuckles', 122, 170);
stash('noise-maker', 43, 105, 2);
stash('noise-maker', 95, 137, 2);
stash('knife', 39, 119);
stash('c4', 62, 106, 2);
stash('pistol', 58, 106, 5, 1);
stash('pistol-ammo', 131, 20, 6);
stash('emp', 197, 97, 2);
stash('emp', 132, 33, 1, 2);
stash('tranq-darts', 108, 38, 4);

export const estate: LevelDefinition = {
  id: 'estate',
  name: 'The Estate',
  objective: 'Steal the data from the top floor of the main house and return to the dock.',
  tiles: land.rows(),
  interiors: [],
  rooms: [],
  buildings,
  links,
  extraction: at(120, 184),
  targets: { data: at(130, 24, 2), prisoner: at(60, 119, 1), dungeon: at(198, 99, -1) },
  ambient: { outdoor: 0.11, indoor: 0.045 },
  devices,
  guards,
  items,
  startingLoadout: [
    { kind: 'tranq-pistol', amount: 12 },
    { kind: 'pistol', amount: 12 },
    { kind: 'smoke', amount: 3 },
    { kind: 'binoculars', amount: 1 },
  ],
  startingZones: [out],
};
