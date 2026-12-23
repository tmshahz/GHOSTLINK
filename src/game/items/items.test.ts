import { expect, it } from 'vitest';
import type { ItemKind, Vec2 } from '../../shared/events';
import { annex } from '../level/annex';
import { Simulation } from '../sim/simulation';

const idle = { move: { x: 0, z: 0 }, sprint: false, crouch: false };
const yard = { x: 24.5, z: 30.5 };
const patrol = annex.guards[1];
function setup(kind: ItemKind, position: Vec2, guards = [patrol]) {
  const sim = new Simulation({ ...annex, guards, startingLoadout: [{ kind, amount: 2 }] });
  sim.start();
  sim.player.position = { ...position };
  sim.equip(kind);
  return sim;
}
function advance(sim: Simulation, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) sim.step(1 / 60, idle);
}
function use(sim: Simulation, aim: Vec2 | null) {
  sim.step(1 / 60, { ...idle, use: true, aim });
}

it('staggers on one dart, sleeps for 45 s on two and wakes searching', () => {
  const sim = setup('tranq-pistol', { x: 18.5, z: 30.5 });
  const g = sim.guards.guards[0];
  use(sim, null);
  expect(sim.player.inventory[0].count).toBe(2);
  const atShot = { ...g.position };
  use(sim, yard);
  expect(sim.player.inventory[0].count).toBe(1);
  expect(sim.items.effects[0]).toMatchObject({ kind: 'dart', to: atShot });
  expect(sim.lastSounds).toMatchObject([{ category: 'impact', radius: 2.5 }]);
  expect(g.staggered).toBe(true);
  expect(g.mood).not.toBe('down');
  use(sim, yard);
  expect(g.mood).toBe('down');
  expect(g.flashlightOn).toBe(false);
  advance(sim, 44.98);
  expect(sim.items.effects).toHaveLength(0);
  expect(g.mood).toBe('down');
  advance(sim, 0.02);
  expect(g.mood).toBe('search');
  expect(g.bark?.text).toContain('Ugh');
  expect(g.flashlightOn).toBe(true);
});

it('a wall stops the dart and the miss makes noise on the near side', () => {
  const sim = setup('tranq-pistol', { x: 22.5, z: 26.5 }, [{ ...patrol, spawn: { x: 22.5, z: 22.5 }, route: [] }]);
  use(sim, { x: 22.5, z: 22.5 });
  expect(sim.items.effects[0].to.z).toBeCloseTo(26.01);
  expect(sim.lastSounds[1]).toMatchObject({ radius: 3, position: sim.items.effects[0].to });
  advance(sim, 2);
  expect(sim.guards.guards[0].mood).not.toBe('down');
});

it('hits the first guard along the ray even when aiming just short', () => {
  const sim = setup('tranq-pistol', { x: 18.5, z: 30.5 }, [
    { ...patrol, id: 'far', spawn: { x: 28.5, z: 30.5 } },
    patrol,
  ]);
  sim.step(1 / 60, { ...idle, use: true, aim: { x: 21.5, z: 30.5 }, pitch: 0.02 });
  advance(sim, 2);
  expect(sim.guards.guards.map((g) => g.mood)).toEqual(['patrol', 'down']);
});

it('a witness runs to a downed colleague, calls it in once and searches', () => {
  const witness = { ...patrol, id: 'witness', spawn: { x: 21.5, z: 30.5 }, route: [] };
  const sim = setup('tranq-pistol', { x: 24.5, z: 36.5 }, [patrol, witness]);
  use(sim, yard);
  use(sim, yard);
  advance(sim, 0.15);
  const g = sim.guards.guards[1];
  expect(sim.alertLevel).toBe(1);
  expect(g.mood).toBe('investigate');
  expect(g.bark?.text).toBe('Man down!');
  expect(g.speed).toBeCloseTo(3.4);
  advance(sim, 5);
  expect(g.mood).toBe('search');
  expect(g.position.x).toBeGreaterThan(23);
});

it('delays the sound until landing, then draws the patrol back to the impact', () => {
  const sim = setup('noise-maker', { x: 12.5, z: 31.5 });
  use(sim, { x: 26.5, z: 31.5 });
  const landing = { x: 21.5, z: 31.5 };
  expect(sim.items.effects[0]).toMatchObject({ kind: 'throw', to: landing });
  advance(sim, 0.5);
  const g = sim.guards.guards[0];
  expect(g.mood).toBe('patrol');
  for (let i = 0; i < 12 && !sim.lastSounds.length; i++) advance(sim, 1 / 60);
  expect(sim.lastSounds).toMatchObject([{ position: landing, radius: 8, intensity: 0.8 }]);
  expect(g.mood).toBe('investigate');
  advance(sim, 1.6);
  expect(g.position).toEqual(landing);
});

it('throws stop at solid obstacles', () => {
  const sim = setup('noise-maker', { x: 20.5, z: 32.5 });
  use(sim, { x: 20.5, z: 25.5 });
  expect(sim.items.effects[0].to.z).toBeCloseTo(30.01);
});

it('EMP blinds cameras and knocks out lights for 15 seconds without trace', () => {
  const sim = setup('emp', { x: 28.5, z: 8.5 }, []);
  const lamp = sim.devices.lights.find((l) => l.def.id === 'lamp-exit')!;
  const desk = sim.devices.lights.find((l) => l.def.id === 'lamp-sec-desk')!;
  const [camera, dock] = sim.devices.cameras;
  desk.on = false;
  sim.zones.add('security');
  use(sim, { x: 29.5, z: 4.5 });
  advance(sim, 0.5);
  expect(camera.mode).toBe('online');
  advance(sim, 0.2);
  expect(sim.items.effects[0].kind).toBe('emp');
  expect(camera.mode).toBe('disabled');
  expect(dock.mode).toBe('online');
  expect(lamp.on).toBe(false);
  expect(sim.requestDeviceAction(lamp.def.id, 'toggle').accepted).toBe(false);
  advance(sim, 14.8);
  expect(camera.mode).toBe('disabled');
  expect(lamp.on).toBe(false);
  advance(sim, 0.2);
  expect(camera.mode).toBe('online');
  expect(lamp.on).toBe(true);
  expect(desk.on).toBe(false);
  expect(sim.trace).toBe(0);
});

it('overlapping pulses preserve original light state and a longer camera outage', () => {
  const sim = setup('emp', { x: 28.5, z: 8.5 }, []);
  const lamp = sim.devices.lights.find((l) => l.def.id === 'lamp-exit')!;
  const cam = sim.devices.cameras[0];
  cam.mode = 'disabled';
  cam.modeUntil = 25;
  use(sim, lamp.def.position);
  advance(sim, 4);
  use(sim, lamp.def.position);
  advance(sim, 12);
  expect(lamp.on).toBe(false);
  advance(sim, 4);
  expect(lamp.on).toBe(true);
  expect(cam.modeUntil).toBe(25);
  expect(cam.mode).toBe('disabled');
});

it('a nearby patrol notices a blackout', () => {
  const sim = setup('emp', { x: 17.5, z: 30.5 });
  use(sim, yard);
  advance(sim, 0.7);
  expect(sim.guards.guards[0]).toMatchObject({ mood: 'suspicious', bark: { text: 'Lights just died…' } });
});
