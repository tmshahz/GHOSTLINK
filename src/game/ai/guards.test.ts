import { expect, it } from 'vitest';
import { annex } from '../level/annex';
import { Simulation, type SimInput } from '../sim/simulation';
import { distance } from '../stealth/perception';
import { Pathfinder } from './pathfinding';

const idle = { move: { x: 0, z: 0 }, sprint: false, crouch: false };
function tick(sim: Simulation, seconds: number, input: SimInput = idle) {
  for (let i = 0; i < Math.round(seconds * 60); i++) sim.step(1 / 60, input);
}

it('visits every waypoint in order for two full loops without clipping or stalling', () => {
  const sim = new Simulation(annex);
  sim.start();
  const progress = annex.guards.map(() => ({ count: 0, stopped: 0 }));
  for (let frame = 0; frame < 180 * 60; frame++) {
    sim.step(1 / 60, idle);
    for (const [i, g] of sim.guards.guards.entries()) {
      const p = progress[i];
      const route = annex.guards[i].route;
      if (distance(g.position, route[p.count % route.length]) < 0.03) p.count++;
      p.stopped = g.speed > 0 ? 0 : p.stopped + 1;
      if (!sim.world.isWalkable(g.position) || p.stopped > 180) throw Error(g.id + ' stuck at ' + sim.time);
    }
  }
  progress.forEach((p, i) => expect(p.count).toBeGreaterThanOrEqual(annex.guards[i].route.length * 2));
});

it('rejects diagonal corner cuts and respects a mid-route lock', () => {
  const def = { ...annex.guards[0], spawn: { x: 1.5, z: 1.5 }, route: [{ x: 6.5, z: 1.5 }] };
  const sim = new Simulation({ ...annex, guards: [def], devices: [], tiles: ['########', '#...D..#', '######.#', '#####P##'] });
  sim.start();
  const g = sim.guards.guards[0];
  expect(new Pathfinder(8, 4).find(sim.world, g.position, sim.player.position)).toBeNull();
  tick(sim, 1);
  const door = { x: 4.5, z: 1.5 };
  sim.world.setDoorLocked(door, true);
  tick(sim, 1);
  expect(g.position.x).toBeLessThan(4);
  expect(g.bark?.text).toMatch(/Locked/);
  sim.world.setDoorLocked(door, false);
  tick(sim, 1);
  expect(g.speed).toBe(0);
  tick(sim, 4);
  expect(g.position.x).toBeCloseTo(6.5);
});

it.each([true, false])('hears sprint but not crouch 5 m behind (sprint=%s)', sprint => {
  const sim = new Simulation(annex);
  sim.start();
  sim.player.position = { x: 19.5, z: 30.5 };
  tick(sim, sprint ? 0.32 : 0.7, { move: { x: 1, z: 0 }, sprint, crouch: !sprint });
  expect(sim.guards.guards[1].mood).toBe(sprint ? 'investigate' : 'patrol');
});

it('spots a walker in the night guard beam, calls backup, then catches on contact', () => {
  const sim = new Simulation(annex);
  sim.start();
  sim.player.position = { x: 28.5, z: 6.5 };
  tick(sim, 1.3, { ...idle, move: { x: 0, z: 1 } });
  expect(sim.alertLevel).toBe(2);
  expect(sim.guards.guards.map(g => g.mood)).toEqual(['alert', 'investigate', 'investigate']);
  expect(sim.mission.status).toBe('active');
  expect(sim.comms.at(-1)?.from).toBe('intercept');
  tick(sim, 2);
  expect(sim.mission).toEqual({ status: 'failed', reason: 'Caught by Night guard' });
});

it('searches a lost contact and resumes patrol without following an unseen player', () => {
  const sim = new Simulation(annex);
  sim.start();
  sim.player.position = { x: 28.5, z: 6.5 };
  tick(sim, 2.2);
  const g = sim.guards.guards[0];
  expect(g.mood).toBe('alert');
  sim.player.position = { x: 2.5, z: 35.5 };
  tick(sim, 9);
  expect(g.mood).toBe('search');
  tick(sim, 20);
  expect(g.mood).toBe('patrol');
});

it.each(['online', 'disabled', 'looped'] as const)('stairwell camera only reports online (%s)', mode => {
  const sim = new Simulation({ ...annex, guards: [annex.guards[1]] });
  sim.start();
  const cam = sim.devices.cameras[0];
  cam.mode = mode;
  cam.modeUntil = 30;
  sim.player.position = { x: 30.5, z: 3.3 };
  tick(sim, 7);
  expect(sim.alertLevel).toBe(mode === 'online' ? 1 : 0);
  expect(sim.guards.guards[0].mood).toBe(mode === 'online' ? 'investigate' : 'patrol');
  expect(sim.comms.filter(c => c.from === 'intercept')).toHaveLength(mode === 'online' ? 1 : 0);
});

it('earns a frozen, expiring camera fix through the office terminal', () => {
  const sim = new Simulation({ ...annex, guards: [annex.guards[0]] });
  sim.start();
  const g = sim.guards.guards[0];
  g.position = { x: 38.5, z: 12.5 };
  sim.player.position = { x: 14.5, z: 8.5 };
  tick(sim, 0.1);
  expect(sim.snapshot().enemies).toEqual([]);
  sim.completeHack('term-office', 'cam-exit', { outcome: 'clean', durationMs: 1000, traceAdded: 0 });
  tick(sim, 0.1);
  const fixes = sim.snapshot().enemies;
  expect(fixes).toMatchObject([{ id: 'g1', confidence: 'confirmed', lastSeenAt: sim.time }]);
  sim.requestDeviceAction('cam-corridor', 'disable');
  tick(sim, 1);
  expect(sim.snapshot().enemies).toEqual([{ ...fixes[0], confidence: 'stale' }]);
  expect(g.position).not.toEqual(fixes[0].position);
  sim.zones.clear();
  tick(sim, 30);
  expect(sim.snapshot().enemies).toEqual([]);
});

it('checks a dead camera once per outage and then resumes rounds', () => {
  const sim = new Simulation({ ...annex, guards: [annex.guards[0]] });
  sim.start();
  const g = sim.guards.guards[0];
  g.position = { x: 38.5, z: 12.5 };
  g.facing = 0;
  const cam = sim.devices.cameras[2];
  cam.mode = 'disabled';
  cam.modeUntil = 60;
  tick(sim, 0.1);
  expect(g.mood).toBe('suspicious');
  expect(g.bark?.text).toContain('Camera');
  tick(sim, 2.5);
  expect(g.mood).toBe('investigate');
  tick(sim, 12);
  expect(g.mood).toBe('patrol');
  expect(sim.alertLevel).toBe(0);
});

it('sweeps the patrol gaze without veering off a straight route', () => {
  const sim = new Simulation(annex);
  sim.start();
  const g = sim.guards.guards[1];
  tick(sim, 1);
  const first = g.facing;
  tick(sim, 2.4);
  expect(first * g.facing).toBeLessThan(0);
  expect(g.position.z).toBe(30.5);
});

it('keeps an alert audible ahead of earlier guards answering the radio', () => {
  const sim = new Simulation(annex);
  sim.start();
  sim.player.position = { x: 29.5, z: 30.5 };
  tick(sim, 1.9);
  const guards = sim.guards.guards;
  expect(guards[1].mood).toBe('alert');
  expect(guards.find(g => g.bark)?.id).toBe('g2');
});
