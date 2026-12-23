import { it, expect } from 'vitest';
import type { ItemKind } from '../../shared/events';
import { centre as at, type GuardDefinition } from '../level/types';
import { testMap } from '../level/testMap';
import { estate } from '../level/estate';
import { Simulation } from '../sim/simulation';

const idle = { move: { x: 0, z: 0 }, sprint: false, crouch: false };
function advance(s: Simulation, n: number) {
  for (let i = 0; i < 60 * n; i++) s.step(1 / 60, idle);
}
function kit(kind: ItemKind, guards: GuardDefinition[] = []) {
  const s = new Simulation({ ...testMap, guards, startingLoadout: [{ kind, amount: 1 }] });
  s.start();
  s.player.position = at(12, 18);
  s.equip(kind);
  return s;
}
const subject = { ...testMap.guards[0], spawn: at(13, 18), route: [] };
const witness = { ...subject, id: 'witness', spawn: at(9, 18) };
it.each(['knife', 'knuckles'] as const)('applies %s up close and the witness reacts to severity', (kind) => {
  const s = kit(kind, [subject, witness]);
  s.step(0.01, { ...idle, use: true });
  expect(s.player.action?.pose).toBe('takedown');
  expect(s.player.inventory[0].count).toBe(1);
  const [victim, observer] = s.guards.guards;
  expect(victim.mood).toBe('down');
  expect(victim.dead).toBe(kind === 'knife');
  expect(s.alertLevel).toBe(kind === 'knife' ? 2 : 1);
  expect(observer.mood).toBe('investigate');
});
it('rejects a distant strike and a frontal attack on an aware guard', () => {
  const s = kit('knife', [subject]);
  s.player.position = at(9, 18);
  s.step(0.01, { ...idle, use: true });
  const g = s.guards.guards[0];
  expect(g.mood).not.toBe('down');
  g.suspicion = 0.8;
  s.player.position = at(14, 18);
  s.step(0.01, { ...idle, use: true });
  expect(g.mood).not.toBe('down');
});
it('merges spare ammo into a loud finite pistol and leaves a lasting body', () => {
  const s = new Simulation({
    ...testMap,
    devices: [],
    guards: [subject],
    startingLoadout: [
      { kind: 'pistol-ammo', amount: 2 },
      { kind: 'pistol', amount: 1 },
    ],
  });
  s.start();
  s.equip('pistol');
  s.player.position = at(8, 18);
  s.step(0.01, { ...idle, use: true, aim: at(13, 18) });
  expect(s.player.inventory).toMatchObject([{ kind: 'pistol', count: 2 }]);
  expect(s.lastSounds[0].radius).toBeGreaterThan(35);
  expect(s.guards.guards[0].staggered).toBe(true);
  s.step(0.01, { ...idle, use: true, aim: at(13, 18) });
  advance(s, 92);
  expect(s.guards.guards[0]).toMatchObject({ dead: true, mood: 'down' });
});
it('a heavy sees farther, moves slower and withstands two body shots', () => {
  const s = kit('pistol', [{ ...subject, type: 'heavy', route: [at(18, 18)] }]);
  const g = s.guards.guards[0];
  advance(s, 0.2);
  expect(g.visionRange).toBeGreaterThan(9);
  expect(g.speed).toBeLessThan(1.35);
  s.step(0.01, { ...idle, use: true, aim: at(18, 18) });
  expect(g.mood).not.toBe('down');
  expect(s.player.inventory[0].count).toBe(0);
  s.player.inventory[0].count++;
  s.step(0.01, { ...idle, use: true, aim: at(18, 18) });
  expect(g.mood).not.toBe('down');
  s.player.inventory[0].count++;
  s.step(0.01, { ...idle, use: true, aim: at(18, 18) });
  expect(g.dead).toBe(true);
});
it.each([
  ['noise-maker', 'activate'],
  ['emp', 'trigger'],
  ['c4', 'detonate'],
] as const)('places %s without firing, validates and consumes its phone action once', (kind, action) => {
  const s = kit(kind, [subject]);
  s.step(0.01, { ...idle, place: true });
  const charge = s.snapshot().devices.find((d) => d.type === 'charge')!;
  expect(charge).toMatchObject({ floor: 0, building: null, actions: [action], state: { kind } });
  s.player.position = at(2, 19);
  advance(s, 1);
  expect(s.guards.guards[0].mood).toBe('patrol');
  expect(s.devices.cameras[0].mode).toBe('online');
  expect(s.requestDeviceAction(charge.id, 'toggle').accepted).toBe(false);
  expect(s.requestDeviceAction(charge.id, action).accepted).toBe(true);
  expect(s.requestDeviceAction(charge.id, action).accepted).toBe(false);
  s.step(0.01, idle);
  expect(s.items.charges).toHaveLength(0);
  if (kind === 'emp') expect(s.devices.cameras[0].mode).toBe('disabled');
  if (kind === 'noise-maker') expect(s.guards.guards[0].mood).toBe('investigate');
  if (kind === 'c4') {
    expect(s.guards.guards[0].dead).toBe(true);
    expect(s.lastSounds[0].radius).toBeGreaterThan(60);
  }
});
it.each([0, -1])('only destroys the dungeon at the supports on its own floor (%s)', (floor) => {
  const s = new Simulation({ ...estate, guards: [], startingLoadout: [{ kind: 'c4', amount: 1 }] });
  s.start();
  s.equip('c4');
  s.player.position = at(198, 99, floor);
  s.step(0.01, { ...idle, use: true, aim: at(201, 99, floor) });
  const charge = s.items.charges[0];
  expect(charge.position).toEqual(at(198, 99, floor));
  s.player.position = at(191, 99, floor);
  s.requestDeviceAction(charge.id, 'detonate');
  s.step(0.01, idle);
  expect(s.items.dungeonDestroyed).toBe(floor === -1);
  expect(s.mission.status).toBe('active');
});
it('requires the operative to get clear of their own C4', () => {
  const s = kit('c4');
  s.step(0.01, { ...idle, use: true });
  s.requestDeviceAction(s.items.charges[0].id, 'detonate');
  s.step(0.01, idle);
  expect(s.mission.status).toBe('active');
  expect(s.player.health).toBe(2);
});
