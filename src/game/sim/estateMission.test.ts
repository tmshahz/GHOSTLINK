import { expect, it } from 'vitest';
import { estate } from '../level/estate';
import { centre as at, floorOf } from '../level/types';
import { distance } from '../stealth/perception';
import { Simulation, type SimInput } from './simulation';

const idle = { move: { x: 0, z: 0 }, sprint: false, crouch: false };
function run(s: Simulation, frames: number, input: Partial<SimInput> = {}) {
  for (let i = 0; i < frames; i++) s.step(1 / 60, { ...idle, ...input });
}
function mission() {
  const s = new Simulation({ ...estate, guards: [], devices: estate.devices.filter((d) => d.type === 'door') });
  s.start();
  return s;
}

/** Walk the authored level through actual player collision, acceleration and
 * interaction. In the patrol test, crouch between stops and rise to fire. */
function walk(s: Simulation, held: boolean, ...points: number[][]) {
  for (const [x, z] of points) {
    const goal = at(x, z);
    let remaining = 6500;
    while (distance(goal, s.player.position) > 0.16 && s.mission.status === 'active' && remaining--) {
      const p = s.player.position;
      run(s, 1, { held, crouch: s.level.guards.length > 0, move: { x: goal.x - p.x, z: goal.z - p.z } });
      if (held && !s.operation!.prisoner.following && !s.operation!.prisoner.rescued)
        throw Error('Lost hand near ' + JSON.stringify(p));
    }
    if (remaining < 0) throw Error('Stuck going to ' + [x, z] + ' at ' + JSON.stringify(s.player.position));
    run(s, 20, { held });
  }
}
function traverse(s: Simulation, held = false) {
  run(s, 1, { held, assist: held, interact: !held });
  expect(s.player.travel).toBeDefined();
  run(s, 80, { held });
}

it('walks from spawn through the front door, climbs both stairs, copies and returns to extract', () => {
  const s = mission();
  run(s, 120);
  expect(s.mission.status).toBe('active');
  expect(s.snapshot().mission.stats).toBeUndefined();
  walk(s, false, [120, 48]);
  run(s, 1, { interact: true });
  walk(s, false, [120, 46], [115, 46], [115, 44], [98, 44], [98, 22], [105, 22]);
  traverse(s);
  walk(s, false, [109, 20], [109, 26]);
  traverse(s);
  walk(s, false, [109, 21], [130, 21], [130, 24]);
  run(s, 100, { held: true });
  run(s, 1);
  run(s, 50, { held: true });
  expect(s.operation!.stolen).toBe(false);
  run(s, 70, { held: true });
  expect(s.operation!.stolen).toBe(true);
  expect(s.mission.status).toBe('active');
  walk(s, false, [130, 21], [109, 21], [109, 24]);
  traverse(s);
  walk(s, false, [109, 20], [105, 20]);
  traverse(s);
  walk(s, false, [98, 22], [98, 44], [115, 44], [115, 46], [120, 46], [120, 184]);
  expect(s.snapshot().mission).toMatchObject({
    status: 'complete',
    stats: { kills: 0, knockouts: 0, alarms: 0, timesSpotted: 0, itemsUsed: 0 },
  });
});

it('reaches the warehouse prisoner, releases and retakes her hand, rounds corners and escorts her down to the dock', () => {
  const s = mission(),
    q = s.operation!.prisoner;
  walk(s, false, [120, 137], [50, 137], [50, 129]);
  run(s, 1, { interact: true });
  walk(s, false, [50, 127], [45, 127], [45, 125], [32, 125], [32, 109], [39, 109]);
  traverse(s);
  walk(s, false, [39, 105], [64, 105], [64, 119], [60, 119]);
  run(s, 26, { held: true });
  expect(s.snapshot().player.activity).toBe('escorting');
  walk(s, true, [64, 119]);
  run(s, 1);
  const stopped = { ...q.position };
  walk(s, false, [64, 117]);
  expect(q.position).toEqual(stopped);
  expect(q.following).toBe(false);
  walk(s, false, [64, 119]);
  run(s, 24, { held: true });
  walk(s, true, [64, 105], [39, 105], [39, 107]);
  traverse(s, true);
  expect(floorOf(q.position)).toBe(0);
  walk(s, true, [32, 109], [32, 125], [45, 125], [45, 127], [50, 127], [50, 137], [120, 137], [120, 184]);
  expect(q.rescued).toBe(true);
  expect(s.snapshot().mission.objectives?.find((o) => o.id === 'rescue')?.done).toBe(true);
  expect(s.mission.status).toBe('active');
});

it('reveals the cells once on sight and completes the optional objective on a remote demolition', () => {
  const s = mission();
  s.player.position = at(62, 106);
  run(s, 1, { interact: true });
  s.equip('c4');
  s.player.position = at(195, 99, -1);
  run(s, 5, { yaw: Math.PI });
  expect(s.operation!.discovered).toBe(false);
  run(s, 5, { yaw: 0 });
  expect(s.operation!.discovered).toBe(true);
  expect(s.comms.filter((m) => m.text.includes('cages'))).toHaveLength(1);
  s.player.position = at(198, 99, -1);
  run(s, 1, { place: true });
  const device = s.snapshot().devices.find((d) => d.type === 'charge')!;
  expect(device).toMatchObject({ building: 'pumps', floor: -1 });
  s.player.position = at(191, 99, -1);
  expect(s.requestDeviceAction(device.id, 'detonate').accepted).toBe(true);
  run(s, 2);
  expect(s.snapshot().mission.objectives?.find((o) => o.id === 'dungeon')?.done).toBe(true);
  expect(s.world.isWalkable(at(194, 95, -1))).toBe(true);
  expect(s.stats).toMatchObject({ itemsUsed: 1, alarms: 1 });
});

it('a guard reports an escaped prisoner even when she has stopped to hide', () => {
  const guard = { ...estate.guards[0], spawn: at(56, 119, 1), route: [] };
  const s = new Simulation({ ...estate, guards: [guard], devices: [] });
  s.start();
  run(s, 15);
  expect(s.alertLevel).toBe(0);
  s.operation!.prisoner.freed = true;
  run(s, 1);
  expect(s.alertLevel).toBe(2);
  expect(s.guards.guards[0].mood).toBe('investigate');
});

it('records distinct kills, knockouts, sightings and final failure stats', () => {
  const s = new Simulation({
    ...estate,
    guards: [{ ...estate.guards[0], spawn: at(121, 181), route: [] }],
    devices: [],
    startingLoadout: [
      { kind: 'knuckles', amount: 1 },
      { kind: 'pistol', amount: 1 },
    ],
  });
  s.start();
  s.player.position = at(120, 181);
  s.equip('knuckles');
  run(s, 1, { use: true });
  run(s, 50);
  s.equip('pistol');
  run(s, 1, { use: true, aim: at(125, 181) });
  s.failMission('Test failure');
  expect(s.snapshot().mission.stats).toEqual({ itemsUsed: 2, kills: 1, knockouts: 1, timesSpotted: 0, alarms: 0 });
});

it('can extract by terrace with the full Estate roster and surveillance running', () => {
  const s = new Simulation(estate);
  s.start();
  const patrol = (name: string) => {
    const def = estate.guards.find((g) => g.name === name)!;
    return s.guards.guards.find((g) => g.id === def.id)!;
  };
  // The west shoreline keeps us off the drive, behind the orchard patrol.
  const route = [
    [120, 156],
    [50, 156],
    [50, 141],
    [10, 141],
    [10, 48],
    [133, 48],
  ];
  const check = () => {
    if (s.mission.status === 'failed')
      throw Error(s.mission.reason + ' at ' + JSON.stringify(s.player.position) + ' t=' + s.time);
  };
  walk(s, false, [120, 164]);
  run(s, 1, { use: true, pitch: 0.01, aim: patrol('Jetty west').position });
  walk(s, false, [120, 163]);
  run(s, 1, { use: true, pitch: 0.01, aim: patrol('Jetty east').position });
  walk(s, false, ...route);
  check();
  traverse(s);
  walk(s, false, [133, 44]);
  traverse(s);
  walk(s, false, [138, 42], [138, 30], [134, 30], [134, 21]);
  check();
  const heavy = patrol('Data vault detail');
  run(s, 1, { use: true, pitch: 0.02, aim: heavy.position });
  run(s, 18, { crouch: true });
  walk(s, false, [130, 21], [130, 24]);
  check();
  run(s, 1, { use: true, pitch: 0.01, aim: patrol('Relay room detail').position });
  run(s, 121, { held: true, crouch: true });
  check();
  walk(s, false, [130, 21], [134, 21], [134, 30], [138, 30], [138, 42], [133, 42]);
  check();
  traverse(s);
  walk(s, false, [133, 46]);
  traverse(s);
  // Let the motor pool patrol pass the base of the pipe.
  run(s, 11 * 60, { prone: true });
  walk(s, false, ...route.reverse().slice(0, -1), [108, 156]);
  s.equip('smoke');
  run(s, 1, { use: true, aim: at(117, 156) });
  walk(s, false, [120, 156]);
  run(s, 1, { use: true, aim: at(120, 164) });
  for (let i = 0; i < 380 && s.mission.status === 'active'; i++) run(s, 1, { move: { x: 0, z: 1 }, sprint: true });
  check();
  expect(s.mission.status).toBe('complete');
  expect(s.snapshot().mission.stats).toMatchObject({ kills: 0, knockouts: 4, itemsUsed: 6 });
  expect(s.stats.timesSpotted).toBeGreaterThan(0);
}, 15000);
