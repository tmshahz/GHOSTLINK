import { it, expect } from 'vitest';
import { estate } from '../level/estate';
import { testMap } from '../level/testMap';
import { centre as at, floorOf, type Link } from '../level/types';
import { Simulation } from '../sim/simulation';
import { audible } from '../stealth/perception';
import { Pathfinder } from './pathfinding';

const idle = { move: { x: 0, z: 0 }, sprint: false, crouch: false };
function crossing(kind: Link['kind']) {
  const from = at(18, 8),
    to = at(18, 6, 1);
  const sim = new Simulation({
    ...testMap,
    devices: [],
    links: [{ kind, from, to }],
    guards: [{ ...testMap.guards[0], spawn: at(16, 8), route: [{ ...at(16, 6, 1), wait: 2 }] }],
  });
  sim.start();
  return sim;
}

it.each(['stairs', 'ladder', 'climb', 'drain', 'window', 'drop'] as const)(
  'allows patrol floor changes by legal links only (%s)',
  (kind) => {
    const s = crossing(kind);
    for (let i = 0; i < 360; i++) s.step(1 / 60, idle);
    expect(floorOf(s.guards.guards[0].position)).toBe(kind === 'stairs' || kind === 'ladder' ? 1 : 0);
  },
);

it('invalidates cached cross-floor paths on a lock and excludes vents', () => {
  const s = new Simulation(testMap),
    paths = new Pathfinder(s.world.width, s.world.height);
  const find = () => paths.find(s.world, at(13, 16), at(16, 9, 1));
  expect(find()).toBeNull();
  s.world.setDoorLocked(at(13, 13), false);
  expect(find()).not.toBeNull();
  s.world.setDoorLocked(at(13, 13), true);
  expect(find()).toBeNull();
});
it('attenuates hearing through floors, less through stairwells', () => {
  const s = crossing('stairs');
  const sound = { category: 'impact', source: 'device', time: 0, intensity: 0.9, position: at(14, 9), radius: 8 } as const;
  expect(audible(s, at(14, 9, 1), sound)).toBe(false);
  expect(audible(s, at(14, 9, 1), { ...sound, radius: 14 })).toBe(true);
  expect(audible(s, at(18, 6, 1), { ...sound, position: at(18, 6) })).toBe(true);
});
it('indexes the two sides of a vent, balcony and stairs for sweeps', () => {
  const { world } = crossing('stairs');
  expect(world.searchPoints).toEqual(expect.arrayContaining([at(10, 12), at(10, 14), at(18, 6, 1)]));
  expect(new Simulation(testMap).world.searchPoints).toContainEqual(at(17, 13, 1));
});
it('routes all 32 posts to the vault and reuses routes without mutating cached paths', () => {
  const s = new Simulation(estate),
    paths = new Pathfinder(s.world.width, s.world.height);
  const run = () => {
    const start = performance.now();
    for (const g of s.guards.guards) {
      const path = paths.find(s.world, g.position, estate.targets!.data);
      expect(path?.length, g.id).toBeGreaterThan(0);
      path!.length = 0;
    }
    return performance.now() - start;
  };
  const cold = run(),
    hot = run();
  console.log('32 vault routes, ms (cold / cached)', cold.toFixed(2), hot.toFixed(2));
});
