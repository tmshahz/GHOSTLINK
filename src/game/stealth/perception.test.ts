import { expect, it } from 'vitest';
import { annex } from '../level/annex';
import { Simulation } from '../sim/simulation';
import { audible, perceive } from './perception';

function scene(metres: number, light: number, speed = 0) {
  const { player, world } = new Simulation(annex);
  const eye = { position: { x: 10.5, z: 35.5 }, facing: 0, fov: 1.6, height: 1.65, range: 9, alertness: 1 };
  player.position = { x: eye.position.x + metres, z: 35.5 };
  player.velocity.x = speed;
  const see = () => perceive(eye, { player, world, lightAt: () => light });
  return { eye, player, see };
}

it('leaves time to hide when motionless in darkness', () => {
  expect(scene(6, 0.15).see().rate * 3).toBeLessThan(1);
});

it('identifies a lit walker in 1–1.6 seconds', () => {
  const seconds = 1 / scene(5, 0.7, 2.8).see().rate;
  expect(seconds).toBeGreaterThanOrEqual(1);
  expect(seconds).toBeLessThanOrEqual(1.6);
});

it('respects low cover except for elevated cameras within 3 m', () => {
  const { eye, player, see } = scene(4, 1);
  eye.position = { x: 8.5, z: 33.5 };
  player.position = { x: 11.5, z: 33.5 };
  expect(see().visible).toBe(true);
  player.stance = 'crouch';
  expect(see().rate).toBe(0);
  eye.height = 2.7;
  expect(see().visible).toBe(true);
  player.position.x += 1;
  expect(see().visible).toBe(false);
});

it('recognizes even a dark crouched target at point blank in under half a second', () => {
  const { player, see } = scene(1.5, 0);
  player.stance = 'crouch';
  expect(see().rate).toBeGreaterThan(2);
});

it('cannot see a walker behind or beyond range', () => {
  expect(scene(-3, 1, 2.8).see().visible).toBe(false);
  expect(scene(10, 1, 2.8).see().visible).toBe(false);
});

it('spots an exposed torch in two seconds and reacts faster to direct glare', () => {
  const { player, see } = scene(7, 0);
  player.flashlight = true;
  const lit = see().rate;
  expect(lit).toBeGreaterThanOrEqual(0.5);
  player.facing = Math.PI;
  expect(see().glare).toBe(true);
  expect(see().rate).toBeGreaterThan(lit);
});

it('halves hearing through walls', () => {
  const sim = new Simulation(annex);
  const sound = { position: { x: 14.5, z: 6.5 }, intensity: 0.9, category: 'sprint', radius: 6, time: 0, source: 'player' } as const;
  expect(audible(sim, { x: 10.5, z: 6.5 }, sound)).toBe(false);
  expect(audible(sim, { x: 11.5, z: 6.5 }, sound)).toBe(true);
  expect(audible(sim, { x: 18.5, z: 6.5 }, sound)).toBe(true);
});
