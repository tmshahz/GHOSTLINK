import { expect, it } from 'vitest';
import { testMap } from '../level/testMap';
import { centre as at } from '../level/types';
import { Simulation } from './simulation';

const idle = { move: { x: 0, z: 0 }, sprint: false, crouch: false };
const result = { outcome: 'clean', traceAdded: 2, durationMs: 3500 } as const;
function start() {
  const sim = new Simulation(testMap);
  sim.start();
  return sim;
}

it('separates floors and traces only through open stairs and beyond terrace edges', () => {
  const { world: w } = start();
  expect(w.tile(12, 7, 1).char).toBe('R');
  expect(w.isWalkable(at(12, 7))).toBe(true);
  expect(w.hasLineOfSight(at(18, 6), at(18, 6, 1))).toBe(true);
  expect(w.hasLineOfSight(at(14, 9), at(14, 9, 1))).toBe(false);
  expect(w.hasLineOfSight(at(17, 13, 1), at(17, 18))).toBe(true);
  expect(w.hasLineOfSight(at(17, 13, 1), at(17, 10))).toBe(false);
  w.setDoorLocked(at(13, 13), true);
  expect(w.isWalkable(at(13, 13, 1))).toBe(true);
});

it('prevents standing inside a duct and prevents walking through it', () => {
  const s = start();
  s.player.position = at(10, 14);
  const forward = { ...idle, move: { x: 0, z: -1 } };
  for (let i = 0; i < 60; i++) s.step(1 / 60, forward);
  expect(s.player.position.z).toBeGreaterThan(14);
  for (let i = 0; i < 65; i++) s.step(1 / 60, { ...forward, prone: true });
  s.step(1 / 60, idle);
  expect(s.player.stance).toBe('prone');
  expect(s.breachable).toBeNull();
  for (let i = 0; i < 40; i++) s.step(1 / 60, forward);
  expect(s.breachable).toBe('house');
});

it('climbs, drops, vaults windows and uses stairs with controls locked in transit', () => {
  const s = start();
  for (const link of s.world.links) {
    s.player.position = { ...link.from };
    s.step(1 / 60, { ...idle, interact: true });
    expect(s.snapshot().player.activity).toBe('climbing');
    s.step(0.3, { ...idle, move: { x: 1, z: 0 }, use: true, aim: at(7, 3) });
    expect(s.player.position).toEqual(link.from);
    expect(s.player.inventory[0].count).toBe(6);
    s.step(1, idle);
    expect(s.player.position).toEqual(link.to);
  }
});
it('opens a local door and refuses a remote lock across an occupied threshold', () => {
  const s = start();
  s.player.position = at(13, 14);
  s.step(1 / 60, { ...idle, interact: true });
  expect(s.world.isWalkable(at(13, 13))).toBe(true);
  s.zones.add('house');
  s.player.position = at(13, 13);
  expect(s.requestDeviceAction('door', 'lock').accepted).toBe(false);
});
it('exposes v3 snapshots, admits breaches only indoors and grants remote camera disable after breach', () => {
  const s = start();
  expect(s.mapSnapshot()).toMatchObject({ extraction: testMap.extraction, buildings: testMap.buildings });
  expect(s.snapshot().devices[0]).toMatchObject({ building: 'house', floor: 0 });
  expect(s.snapshot().devices[1]).toMatchObject({
    building: null,
    floor: 0,
    facing: Math.PI / 2,
    fov: 1.55,
    range: 15,
    actions: ['watch','disable'],
  });
  expect(s.snapshot().mission.objectives).toHaveLength(1);
  expect(s.completeHack('breach', 'house', result).accepted).toBe(false);
  s.player.position = at(17, 13, 1);
  expect(s.completeHack('breach', 'house', result).accepted).toBe(false);
  s.player.position = at(14, 9, 1);
  expect(s.snapshot().player).toMatchObject({ building: 'house', floor: 1, breachable: 'house', activity: 'idle' });
  expect(s.completeHack('breach', 'other', result).accepted).toBe(false);
  expect(s.completeHack('breach', 'house', result).accepted).toBe(true);
  expect(s.breachable).toBeNull();
  expect(s.deviceActions('cam2')).toEqual(['watch','disable']);
  expect(s.requestDeviceAction('cam2', 'disable').accepted).toBe(true);
});
it('keeps only live watched fixes and validates tags against the current lens', () => {
  const s = start();
  expect(s.watchCamera('cam2')).toBe(false);
  s.zones.add('house');
  expect(s.snapshot().enemies).toEqual([]);
  s.watchCamera('cam2');
  expect(s.snapshot().enemies).toMatchObject([{ id: 'watch0', floor: 0, status: 'calm', tagged: false }]);
  expect(s.tagFromFeed('watch0', 'cam3').accepted).toBe(false);
  expect(s.tagFromFeed('watch1', 'cam2').accepted).toBe(false);
  s.devices.cameras[2].facing = Math.PI;
  expect(s.tagFromFeed('watch0', 'cam2').accepted).toBe(false);
  expect(s.snapshot().enemies).toEqual([]);
  s.devices.cameras[2].facing = 0;
  expect(s.tagFromFeed('watch0', 'cam2').accepted).toBe(true);
  s.watchCamera(null);
  expect(s.snapshot().enemies).toMatchObject([{ tagged: true, source: 'tag' }]);
});
it('tags from binoculars only while sighted', () => {
  const s = start();
  s.player.position = at(9, 9);
  s.equip('binoculars');
  s.step(0.01, { ...idle, tag: true, yaw: 0 });
  expect(s.snapshot().enemies).toEqual([]);
  s.step(0.01, { ...idle, tag: true, yaw: 0, aiming: true });
  expect(s.snapshot().enemies).toMatchObject([{ id: 'watch0', tagged: true }]);
});
it.each([
  ['clean', 25],
  ['noisy', 15],
  ['partial', 8],
  ['failed', 0],
] as const)('requires a fresh, close, facing prompt for %s', (outcome, duration) => {
  const s = start();
  let id: string | undefined;
  s.onPrompt = (e) => (id = e.hackId);
  const look = { ...idle, hack: true, yaw: -Math.PI / 2, pitch: 0.45 };
  s.step(0.01, look);
  expect(id).toBeUndefined();
  s.player.position = at(13, 18);
  s.step(0.01, { ...look, yaw: 0 });
  expect(id).toBeUndefined();
  s.step(0.01, look);
  expect(id).toBeTruthy();
  expect(s.completeHack('camera', 'cam0', result, 'forged').accepted).toBe(false);
  const r = s.completeHack('camera', 'cam0', { ...result, outcome }, id);
  expect(r.accepted).toBe(!!duration);
  if (duration) expect(s.devices.cameras[0].modeUntil - s.time).toBeCloseTo(duration);
  else expect(s.alertLevel).toBe(1);
  expect(s.completeHack('camera', 'cam0', result, id).accepted).toBe(false);
});
