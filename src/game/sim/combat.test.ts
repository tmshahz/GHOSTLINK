import { expect, it } from 'vitest';
import { testMap } from '../level/testMap';
import { estate } from '../level/estate';
import { centre as at } from '../level/types';
import { Simulation, type SimInput } from './simulation';
import { hitChance } from '../ai';

const idle = { move: { x: 0, z: 0 }, crouch: false, sprint: false };
function run(s: Simulation, n = 1, extra: Partial<SimInput> = {}) {
  for (let i = 0; i < n; i++) s.step(1 / 60, { ...idle, ...extra });
}
function setup(heavy = false, count = 1) {
  const s = new Simulation({
    ...testMap,
    devices: [],
    startingLoadout: estate.startingLoadout,
    guards: Array.from({ length: count }, (_, i) => ({
      ...testMap.guards[0],
      id: String(i),
      type: heavy ? 'heavy' : 'standard',
      spawn: at(10, 18),
      route: [],
    })),
  });
  s.start();
  s.player.position = at(15, 18);
  return s;
}
it('survives four independent hits, ignoring overlaps, with a reason on the fifth', () => {
  const s = setup(false, 0);
  for (let i = 1; i <= 5; i++) {
    expect(s.damage(1, at(11, 18), 'Shot')).toBe(true);
    run(s, 35);
    expect(s.damage(1, at(11, 18), 'Shot')).toBe(false);
    expect(s.player.health).toBe(5 - i);
    expect(s.mission.status).toBe(i === 5 ? 'failed' : 'active');
    run(s);
  }
  expect(s.mission.reason).toBe('Shot');
});
it('shoves on contact and cannot strike twice in quick succession', () => {
  const s = setup();
  s.player.position = at(11, 18);
  run(s, 30);
  expect(s.player.health).toBe(4);
  expect(s.player.position.x).toBeGreaterThan(11.5);
  run(s, 55);
  expect(s.player.health).toBe(4);
  expect(s.mission.status).toBe('active');
});
it('warns before shooting, caps shooters and gives an advantage to darkness and movement', () => {
  const s = setup(false, 4);
  for (const g of s.guards.guards) g.suspicion = 1;
  run(s, 45);
  expect(s.guards.guards.filter((g) => g.aimingAt)).toHaveLength(2);
  expect(s.guards.guards.some((g) => g.fired)).toBe(false);
  run(s, 6);
  expect(s.guards.guards.filter((g) => g.fired)).toHaveLength(2);
  const lit = hitChance(5, 1, false, false);
  expect(hitChance(5, 0, false, false)).toBeLessThan(lit / 3);
  expect(hitChance(5, 1, true, false)).toBeLessThan(lit);
  expect(hitChance(15, 1, false, true)).toBeLessThan(lit);
});
for (const gun of ['pistol', 'tranq-pistol'] as const)
  for (const heavy of [false, true]) {
    it(gun + ' respects head height and body armour, heavy=' + heavy, () => {
      for (const head of [false, true]) {
        const s = setup(heavy);
        s.equip(gun);
        const g = s.guards.guards[0];
        for (let i = 0; i < (head ? 1 : heavy ? 3 : 2); i++) {
          expect(g.mood).not.toBe('down');
          run(s, 1, { use: true, aim: g.position, pitch: head ? 0.03 : -0.12 });
        }
        expect(s.player.marker?.head).toBe(head);
        expect(g.mood).toBe('down');
        expect(s.score).toBe(gun === 'pistol' ? 50 : 100);
      }
    });
  }
it('scores once across repeated sleeps and a kill', () => {
  const s = setup();
  const g = s.guards.guards[0];
  run(s, 1, { use: true, pitch: 0.02, aim: g.position });
  run(s, 2700);
  expect(g.mood).toBe('search');
  run(s, 1, { use: true, pitch: 0.02, aim: g.position });
  s.equip('pistol');
  run(s, 1, { use: true, aim: g.position });
  expect(g.dead).toBe(true);
  expect(s.stats.knockouts).toBe(2);
  expect(s.snapshot().mission.score).toBe(100);
});
it('blocks smoke sight both ways, disarms a guard and releases to search', () => {
  const s = setup();
  const g = s.guards.guards[0];
  s.equip('smoke');
  run(s, 1, { use: true, aim: g.position });
  run(s, 42);
  expect(s.world.obscured(at(5, 18), at(15, 18))).toBe(true);
  expect(s.world.obscured(at(15, 18), at(5, 18))).toBe(true);
  expect(g.coughing).toBe(true);
  run(s, 420);
  expect(g.coughing).toBe(false);
  expect(g.mood).toBe('search');
});
it('leaves a medkit for a wounded operative and heals without storing it', () => {
  const s = new Simulation(estate);
  s.start();
  const meds = s.pickups.filter((p) => p.def.kind === 'medkit');
  expect(meds).toHaveLength(6);
  s.player.position = meds[0].def.position;
  run(s, 1, { interact: true });
  expect(meds[0].taken).toBe(false);
  s.damage(4, at(1, 1), 'test');
  run(s, 1, { interact: true });
  expect(meds[0].taken).toBe(true);
  expect(s.player.health).toBe(5);
  expect(s.player.inventory.some((i) => i.kind === 'medkit')).toBe(false);
});
it('loses sight, searches the last fix, then clears with no residual marker', () => {
  const s = setup();
  s.guards.guards[0].suspicion = 1;
  run(s);
  expect(s.guards.threat.phase).toBe('alert');
  s.player.position = at(3, 3);
  run(s, 240);
  expect(s.guards.threat.phase).toBe('evasion');
  expect(s.guards.threat.remaining).toBeCloseTo(0.5);
  expect(s.guards.lastKnown?.position).toMatchObject(at(15, 18));
  run(s, 250);
  expect(s.guards.threat.phase).toBe('caution');
  run(s, 610);
  expect(s.guards.lastKnown).toBeNull();
  expect(s.guards.threat).toEqual({ phase: 'clear', remaining: 0 });
});
it('does not reacquire every frame when a target moves along the edge of pursuit range', () => {
  const s = setup();
  const g = s.guards.guards[0];
  g.position = at(4, 18);
  g.suspicion = 1;
  s.player.position = at(9, 18);
  run(s);
  expect(s.guards.threat.phase).toBe('alert');
  s.player.position = at(23, 18);
  run(s);
  s.player.position = at(22, 18);
  run(s, 15);
  expect(s.guards.threat.phase).toBe('evasion');
  run(s, 25);
  expect(s.guards.threat.phase).toBe('alert');
});
it('disables only one controlled camera for six seconds then cools for four', () => {
  const s = new Simulation({ ...testMap, guards: [] });
  s.start();
  expect(s.requestDeviceAction('cam2', 'disable').accepted).toBe(false);
  expect(s.requestDeviceAction('cam0', 'disable').accepted).toBe(true);
  expect(s.snapshot().remoteHackReadyIn).toBe(10);
  run(s, 359);
  expect(s.deviceActions('cam0')).toEqual([]);
  run(s);
  expect(s.deviceActions('cam0')).toEqual(['watch']);
  expect(s.requestDeviceAction('cam1', 'disable').reason).toBe('cooldown');
  const online = s.devices.cameras.find((c) => c.def.id === 'cam0')!;
  online.mode = 'disabled';
  online.modeUntil = s.time + 25;
  run(s, 240);
  expect(s.deviceActions('cam1')).toContain('disable');
  expect(s.trace).toBe(0);
  expect(s.timeScale).toBe(1);
});
