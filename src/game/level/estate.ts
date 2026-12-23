import type { BuildingSnapshot, FloorSnapshot, ItemKind } from '../../shared/events';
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
patrol('Jetty west', [at(118, 165), at(106, 162)]);
patrol('Jetty east', [at(123, 158), at(136, 158)]);
patrol('Seawall', [at(104, 147), at(137, 147)]);
patrol('Freight west', [at(44, 136), at(96, 136)]);
patrol('Freight east', [at(143, 135), at(200, 135)]);
patrol('Drive', [at(119, 128), at(119, 88)]);
patrol('West garden', [at(80, 112), at(80, 70)]);
patrol('East garden', [at(158, 117), at(158, 74)]);
patrol('Forecourt', [at(98, 64), at(141, 64)]);
patrol('Motor pool', [at(117, 56), at(150, 56)], out, 'heavy');
patrol('Rear watch', [at(95, 8), at(145, 8)]);
patrol('Orchard', [at(79, 46), at(79, 13)]);

function building(
  id: string,
  name: string,
  x: number,
  z: number,
  w: number,
  h: number,
  rooms: Record<number, string[]>,
) {
  const main = id === 'house',
    depot = id === 'warehouse',
    pump = id === 'pumps';
  const pos = (u: number, v: number, f = 0) => at(x + u, z + v, f);
  const mid = w / 2,
    half = h / 2,
    pipe = main ? 37 : depot ? 29 : 27;
  const floors: FloorSnapshot[] = [];
  const plan = new Map<number, Plan>();
  buildings.push({ id, name, x, z, w, h, floors });
  const door = (grid: Plan, u: number, v: number, f: number, label: string, locked: boolean) => {
    grid.put(u, v, 'D');
    devices.push({
      type: 'door',
      id: id + '-' + f + '-' + label,
      // Upper floors repeat labels (a terrace door per storey): say which one.
      name: name + ' ' + label + (f > 0 ? ', level ' + (f + 1) : ''),
      networkZone: id,
      position: pos(u, v, f),
      locked,
    });
  };
  for (let f = pump ? -1 : 0; f <= (main ? 2 : 1); f++) {
    const inset = Math.max(f * 4, 0),
      right = w - 1 - inset,
      bottom = h - 1 - inset;
    const grid = new Plan(w, h, ' ');
    plan.set(f, grid);
    const edge = Math.max(0, inset - 4);
    grid.put(edge, edge, '=', w - 2 * edge, h - 2 * edge);
    grid.put(inset, inset, '.', w - 2 * inset, h - 2 * inset);
    grid.rim(inset, inset, w - 2 * inset, h - 2 * inset, '#');
    grid.put(mid, inset + 3, '#', 1, half - inset - 5);
    grid.put(mid, half + 3, '#', 1, half - inset - 6);
    grid.put(inset + 3, half, '#', mid - inset - 5);
    grid.put(mid + 3, half, '#', mid - inset - 6);
    const labels = rooms[f];
    const floorName = f === -1 ? 'Basement' : f === 0 ? 'Ground' : 'Level ' + (f + 1);
    const floor: FloorSnapshot = { index: f, name: floorName, tiles: [], rooms: [] };
    floors.push(floor);
    for (let i = 0; i < 4; i++) {
      const left = i % 2 === 0,
        top = i < 2;
      const u = left ? (f === -1 ? 6 : inset + 2) : right - 2,
        v = top ? inset + 2 : bottom - 2;
      const cx = left ? Math.floor((inset + mid) / 2) : Math.floor((right + mid) / 2);
      const cz = top ? Math.floor((inset + half) / 2) : Math.floor((bottom + half) / 2);
      floor.rooms.push({
        id: id + '-' + f + '-' + i,
        name: labels[i],
        x: x + (left ? inset + 1 : mid + 1),
        z: z + (top ? inset + 1 : half + 1),
        w: mid - inset - (left ? 1 : 2),
        h: half - inset - (top ? 1 : 2),
      });
      camera(labels[i], pos(u, v, f), Math.atan2(cz - v, cx - u), id);
      lamp(labels[i] + (i === 0 ? ' · floor fuse' : ''), pos(cx, cz, f), id, i === 0);
      // Keep the full stair run clear beneath the upper landing.
      const byStairs = i === 0 && ((main && f === 1) || (depot && f === 0));
      grid.put(byStairs ? cx + 1 : cx - 1, cz + 1, depot && f === 0 ? 'C' : pump ? 'S' : 'k', 3);
    }
    if (main) {
      camera(floorName + ' cross', pos(mid, half - 1, f), south, id);
      camera(floorName + ' west', pos(inset + 2, half + 1, f), east, id);
    }
    if (f === 0) {
      door(grid, mid, bottom, f, 'front', true);
      door(grid, right, h - 10, f, 'loading', false);
      door(grid, Math.floor(w / 4), 0, f, 'rear', true);
      grid.put(0, 11, 'W');
      links.push({ kind: 'window', from: pos(-1, 11), to: pos(1, 11) });
      if (!pump) grid.put(5, h - 3, 'v', 1, 3);
    }
    if (f > 0) {
      door(grid, mid, bottom, f, 'terrace', false);
      grid.put(inset, half, '_');
      grid.put(right, half, '_');
      links.push({ kind: 'climb', from: pos(pipe, h - edge, f - 1), to: pos(pipe, bottom + 3, f) });
    }
    if (pump && f === -1) {
      grid.put(2, 7, '#', 3, 32);
      grid.put(3, 8, 'v', 1, 31);
      grid.put(3, 8, 'v', 4);
      links.push({ kind: 'drain', from: pos(3, h), to: pos(3, h - 2, -1) });
      for (const u of [24, 31]) grid.put(u, 6, 'G', 2, 3);
      grid.put(28, 9, '_');
    }
    if (main && f === 2) {
      grid.put(30, 10, 'R', 1, 5);
      grid.put(37, 13, 'R', 1, 4);
    }
    const a = pump && f === -1 ? 6 : inset + 4,
      b = right - 4;
    const upper = half - 3,
      lower = half + 3;
    patrol(
      labels[0] + ' detail',
      [pos(a, upper, f), pos(mid - 2, upper, f), pos(mid - 2, inset + 2, f)],
      id,
      main && f > 0 ? 'heavy' : 'standard',
    );
    patrol(labels[3] + ' detail', [pos(b, lower, f), pos(mid + 2, lower, f), pos(mid + 2, bottom - 2, f)], id);
    if (main)
      patrol(
        labels[1] + ' detail',
        [pos(mid + 3, inset + 2, f), pos(right - 3, inset + 2, f), pos(right - 3, half - 2, f)],
        id,
        f === 2 ? 'heavy' : 'standard',
      );
    if (depot && f === 1) patrol('Colonel', [pos(24, 7, f), pos(32, 7, f), pos(32, 12, f)], id, 'commander');
  }
  for (const f of floors) {
    const next = plan.get(f.index + 1);
    if (!next) continue;
    const i = Math.max(0, f.index + 1) * 4;
    const left = i + 5,
      top = i + 4;
    const u = w - i - 5,
      v = h - i - 5;
    links.push(
      { kind: 'stairs', from: pos(left, top + 2, f.index), to: pos(left, top, f.index + 1) },
      { kind: 'ladder', from: pos(u, v, f.index), to: pos(u, v, f.index + 1) },
    );
    next.put(left, top, '^');
    next.put(u, v, '^');
  }
  for (const floor of floors) floor.tiles = plan.get(floor.index)!.rows();
  for (const [u, v, a, label] of [
    [mid - 3, h + 1, south, 'front door'],
    [w + 1, h - 12, east, 'loading door'],
    [mid - 4, -2, north, 'rear wall'],
    [-2, 9, west, 'west window'],
    [pipe + 2, h + 1, west, 'drainpipe'],
  ] as const)
    camera(name + ' · ' + label, pos(u, v), a);
  if (main)
    for (const [u, v, a, label] of [
      [-2, h - 6, south, 'southwest corner'],
      [w + 1, 6, north, 'northeast corner'],
      [mid + 4, -2, west, 'rear garden'],
    ] as const)
      camera(name + ' · ' + label, pos(u, v), a);
}
building('house', 'Main house', 96, 12, 48, 36, {
  0: ['Reception stair', 'Security', 'Dining hall', 'Motor court'],
  1: ['Landing', 'Library', 'Portrait gallery', 'Guest suite'],
  2: ['Records', 'Data vault', 'Private study', 'Relay room'],
});
building('warehouse', 'Warehouse', 30, 99, 40, 30, {
  0: ['Dispatch', 'Secure stores', 'Packing', 'Loading bay'],
  1: ['Watch room', 'Colonel’s office', 'Accounts', 'Holding room'],
});
building('pumps', 'Pump house', 170, 89, 38, 40, {
  [-1]: ['Sump', 'Dungeon', 'Drain service', 'Boiler room'],
  0: ['Turbines', 'Breakers', 'Workshop', 'Pumps'],
  1: ['Roof access', 'Radio', 'Maintenance', 'Staff room'],
});

stash('tranq-darts', 119, 173, 5);
stash('medkit', 118, 177);
stash('medkit', 50, 130);
stash('medkit', 189, 130);
stash('medkit', 120, 49);
stash('medkit', 120, 84);
stash('medkit', 133, 41, 1);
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
