import { expect, it } from 'vitest';
import { Simulation } from '../sim/simulation';
import { Pathfinder } from '../ai/pathfinding';
import { distance } from '../stealth/perception';
import { estate } from './estate';
import { centre as at, floorOf, sameFloor, type Point } from './types';

const idle = { move: { x: 0, z: 0 }, sprint: false, crouch: false };
const sim = new Simulation(estate);
const { world: w } = sim;
const path = new Pathfinder(w.width, w.height);

it('uses walkable guard loops, clear mounting points, and a camera in every room', () => {
  for (const g of estate.guards) {
    let prev = g.spawn;
    for (const stop of [...g.route, g.spawn]) {
      expect(w.isWalkable(stop), g.id).toBe(true);
      expect(path.find(w, prev, stop), g.id).not.toBeNull();
      prev = stop;
    }
  }
  for (const d of [...estate.devices, ...estate.items]) {
    if ('type' in d && d.type === 'door') continue;
    expect(w.isWalkable(d.position), d.id + ' ' + JSON.stringify(d.position)).toBe(true);
  }
  for (const b of estate.buildings!)
    for (const f of b.floors) {
      expect(f.tiles.length).toBe(b.h);
      expect(f.tiles.every((row) => row.length === b.w)).toBe(true);
      if (f.index === -1) {
        expect(sim.devices.cameras.some((c) => floorOf(c.def.position) < 0)).toBe(false);
        continue;
      }
      for (const r of f.rooms)
        expect(
          sim.devices.cameras.some((c) => w.roomAt(c.def.position)?.id === r.id),
          r.name,
        ).toBe(true);
    }
  for (const { kind, from, to } of estate.links!) {
    if (kind !== 'stairs') continue;
    for (let z = to.z; z <= from.z; z++) expect(w.isWalkable({ ...from, z })).toBe(true);
  }
  for (const point of Object.values(estate.targets!)) expect(w.isWalkable(point)).toBe(true);
});

it('runs full patrol cycles in the live simulation', () => {
  const s = new Simulation(estate);
  s.start();
  const progress = estate.guards.map(() => 0);
  for (let i = 0; i < 135 * 60; i++) {
    s.step(1 / 60, idle);
    s.guards.guards.forEach((g, index) => {
      const route = estate.guards[index].route;
      if (distance(g.position, route[progress[index] % route.length]) < 0.04) progress[index]++;
    });
  }
  for (const [i, g] of estate.guards.entries()) expect(progress[i], g.name).toBeGreaterThanOrEqual(g.route.length);
});

// Flood outdoors without ever entering a building. This prevents a test reaching
// a nominal entrance by coming through the building from a different side.
function outside() {
  const queue = [estate.extraction!],
    seen = new Set<number>();
  for (const p of queue) {
    const id = Math.floor(p.z) * w.width + Math.floor(p.x);
    if (seen.has(id) || !w.isWalkable(p) || w.interiorAt(p)) continue;
    seen.add(id);
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      queue.push({ x: p.x + x, z: p.z + z });
  }
  return (p: Point) => seen.has(Math.floor(p.z) * w.width + Math.floor(p.x));
}
it('connects the dock to all 18 entrances and walks their thresholds', () => {
  const reachable = outside();
  const s = new Simulation({ ...estate, guards: [] });
  s.start();
  for (const b of estate.buildings!) {
    const doors = s.devices.doors.filter((d) => d.def.networkZone === b.id && !floorOf(d.def.position));
    expect(doors).toHaveLength(3);
    for (const door of doors) {
      const p = door.def.position;
      const dx = p.x > b.x + b.w - 1 ? -1 : 0,
        dz = dx ? 0 : p.z < b.z + 1 ? 1 : -1;
      const start = { x: p.x - dx, z: p.z - dz };
      expect(reachable(start), door.def.id).toBe(true);
      s.player.position = start;
      if (door.locked) s.step(1 / 60, { ...idle, interact: true });
      const end = s.world.moveCircle(start, { x: dx * 2, z: dz * 2 }, 0.3);
      expect(s.world.isIndoor(end), door.def.id).toBe(true);
    }
    const entries = estate.links!.filter((l) => !w.interiorAt(l.from) && w.interiorAt(l.to)?.id === b.id);
    expect(entries.length).toBe(b.id === 'pumps' ? 3 : 2);
    for (const link of entries) {
      expect(reachable(link.from), link.kind).toBe(true);
      s.player.position = link.from;
      s.step(1 / 60, { ...idle, interact: true, prone: true });
      s.step(1.3, idle);
      expect(s.player.position, link.kind).toEqual(link.to);
      if (link.kind === 'drain') {
        const turn = w.moveCircle(link.to, { x: 0, z: -30 }, 0.3, true);
        const exit = w.moveCircle(turn, { x: 5, z: 0 }, 0.3, true);
        expect(w.roomAt(exit)?.name).toBe('Sump');
        expect(w.isWalkable(exit)).toBe(true);
      }
    }
    if (b.id !== 'pumps') {
      const start = at(b.x + 5, b.z + b.h);
      expect(reachable(start)).toBe(true);
      const end = w.moveCircle(start, { x: 0, z: -4 }, 0.3, true);
      expect(w.isIndoor(end)).toBe(true);
      expect(w.isIndoor(w.moveCircle(start, { x: 0, z: -4 }, 0.3))).toBe(false);
    }
  }
});

it.each(['stairs', 'ladder', 'climb'] as const)('connects the dock to the drive and back by %s alone', (kind) => {
  const s = new Simulation({ ...estate, guards: [] });
  s.start();
  const dock = estate.extraction!,
    data = estate.targets!.data;
  const houseLinks = estate.links!.filter((l) => l.kind === kind && w.interiorAt(l.to)?.id === 'house');
  expect(houseLinks).toHaveLength(2);
  for (const d of s.devices.doors)
    if (d.def.networkZone === 'house') {
      const open = kind === 'stairs' ? 'front' : kind === 'ladder' ? 'loading' : 'terrace';
      s.world.setDoorLocked(d.def.position, !d.def.id.endsWith(open));
    }
  let pos = dock;
  const walk = (to: Point) => {
    expect(sameFloor(pos, to)).toBe(true);
    expect(path.find(s.world, pos, to)).not.toBeNull();
    pos = to;
  };
  const cross = (from: Point, to: Point) => {
    walk(from);
    s.player.position = from;
    s.step(0.01, { ...idle, interact: true });
    s.step(1.3, idle);
    expect(s.player.position).toEqual(to);
    pos = to;
  };
  for (const l of houseLinks) cross(l.from, l.to);
  walk(data);
  for (const l of houseLinks.reverse()) cross(l.to, l.from);
  walk(dock);
});

it('fits the relay envelope even with every guard tagged and network owned', () => {
  const s = new Simulation(estate);
  for (const b of estate.buildings!) s.zones.add(b.id);
  s.guards.guards.forEach((g) => (g.tagged = true));
  for (const data of [
    { type: 'MAP', map: s.mapSnapshot() },
    { type: 'SESSION_STATE', state: s.snapshot() },
  ]) {
    // The map is sent once per link and may grow with the buildings. State goes out five times a second.
    const limit = data.type === 'MAP' ? 262144 : 65536;
    expect(Buffer.byteLength(JSON.stringify({ op: 'send', data }))).toBeLessThan(limit);
  }
});
it('toggles a floor fuse without blacking out the storey above', () => {
  const s = new Simulation(estate);
  s.start();
  s.zones.add('house');
  const lights = s.devices.lights.filter((l) => l.def.networkZone === 'house');
  expect(s.requestDeviceAction(lights[0].def.id, 'toggle').accepted).toBe(true);
  for (const light of lights) expect(light.on).toBe(!!light.def.position.floor);
});

it('keeps every patrol and every possible search route out of the basement', () => {
  const s = new Simulation(estate);
  s.start();
  for (const g of estate.guards) {
    for (const point of [g.spawn, ...g.route]) expect(floorOf(point)).toBeGreaterThanOrEqual(0);
    expect(path.find(s.world, g.spawn, estate.targets!.dungeon)).toBeNull();
  }
  s.player.position = at(175, 95, -1);
  for (let i = 0; i < 1200; i++) s.step(1 / 60, { ...idle, sprint: true, move: { x: Math.sin(i / 40), z: 0 } });
  expect(s.guards.guards.every((g) => floorOf(g.position) >= 0)).toBe(true);
});

it('can reach every objective, device, pickup and landing from extraction after opening doors', () => {
  const s = new Simulation(estate);
  for (const d of s.devices.doors) s.world.setDoorLocked(d.def.position, false);
  const queue = [estate.extraction!],
    seen = new Set<string>();
  const key = (p: Point) => [floorOf(p), p.x, p.z].join('/');
  for (const p of queue) {
    if (seen.has(key(p)) || !s.world.isWalkable(p, true)) continue;
    seen.add(key(p));
    queue.push({ ...p, x: p.x - 1 }, { ...p, x: p.x + 1 }, { ...p, z: p.z - 1 }, { ...p, z: p.z + 1 });
    for (const l of s.world.links) if (sameFloor(p, l.from) && distance(p, l.from) < 0.1) queue.push(l.to);
  }
  for (const p of [
    ...estate.items.map((i) => i.position),
    ...estate.devices.map((d) => d.position),
    ...Object.values(estate.targets!),
    ...s.world.links.flatMap((l) => [l.from, l.to]),
  ])
    expect(seen.has(key(p)), key(p)).toBe(true);
  expect(new Set(estate.devices.map((d) => d.id)).size).toBe(estate.devices.length);
});

it('keeps the cage sealed even from the ladder and terrace until the gate opens', () => {
  const s = new Simulation(estate);
  const prisoner = estate.targets!.prisoner;
  const gate = s.operation!.cage!;
  expect(s.world.hasLineOfSight(at(55, 119, 1), prisoner)).toBe(true);
  expect(s.lightAt(at(55, 119, 1))).toBeGreaterThan(estate.ambient.indoor);
  const routes = new Pathfinder(s.world.width, s.world.height);
  for (const link of s.world.links.filter((l) => floorOf(l.to) === 1 && s.world.interiorAt(l.to)?.id === 'warehouse')) {
    expect(routes.find(s.world, link.to, prisoner), link.kind).toBeNull();
  }
  s.world.setDoorLocked(gate.def.position, false);
  expect(routes.find(s.world, at(50, 119, 1), prisoner)).not.toBeNull();
});
