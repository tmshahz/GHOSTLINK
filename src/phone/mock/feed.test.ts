import { describe, expect, it } from 'vitest';
import { castRay, cameraSees, lineOfSight, projectFigure, type FeedCamera, type TileLookup } from './feed';

/**
 *   x: 0123456789
 *  z0  ##########
 *  z1  #........#
 *  z2  #...C....#
 *  z3  #...#....#
 *  z4  #........#
 *  z5  ##########
 */
const ROWS = ['##########', '#........#', '#...C....#', '#...#....#', '#........#', '##########'];
const get: TileLookup = (x, z) => ROWS[z]?.[x] ?? ' ';

describe('mock feed geometry', () => {
  it('a ray stops at the first wall and reports low cover on the way', () => {
    const hits = castRay(get, 1.5, 2.5, 0, 20);
    expect(hits.map((h) => h.ch)).toEqual(['C', '#']);
    expect(hits[0].tx).toBe(4);
    expect(hits[1].tx).toBe(9);
    expect(hits[1].dist).toBeCloseTo(7.5, 6);
    // The tall wall tile at (4,3) blocks a ray along z=3.5.
    expect(castRay(get, 1.5, 3.5, 0, 20).map((h) => h.ch)).toEqual(['#']);
    expect(castRay(get, 1.5, 3.5, 0, 20)[0].tx).toBe(4);
  });

  it('line of sight: low cover does not block, walls do', () => {
    expect(lineOfSight(get, 1.5, 2.5, 7.5, 2.5)).toBe(true);
    expect(lineOfSight(get, 1.5, 3.5, 7.5, 3.5)).toBe(false);
  });

  it('a camera sees inside its cone and range only', () => {
    const cam: FeedCamera = { x: 1.5, z: 1.5, facing: 0, fov: Math.PI / 2, range: 7 };
    expect(cameraSees(get, cam, 6.5, 1.5)).toBe(true);
    expect(cameraSees(get, cam, 8.6, 1.5)).toBe(false); // out of range
    expect(cameraSees(get, cam, 1.5, 4.5)).toBe(false); // outside the cone
    expect(cameraSees(get, cam, 6.5, 2.2)).toBe(true);
    expect(cameraSees(get, cam, 6.5, 3.9)).toBe(false); // the line clips the wall tile at (4,3)
    expect(cameraSees(get, { ...cam, z: 3.5 }, 6.5, 3.5)).toBe(false); // behind the wall
  });

  it('projects a figure: centred when dead ahead, smaller when further away', () => {
    const cam: FeedCamera = { x: 0, z: 0, facing: 0, fov: Math.PI / 2, range: 30 };
    const near = projectFigure(cam, 4, 0, 320, 180)!;
    const far = projectFigure(cam, 12, 0, 320, 180)!;
    expect(near.box[0] + near.box[2] / 2).toBeCloseTo(0.5, 2);
    expect(far.box[3]).toBeLessThan(near.box[3]);
    expect(far.perp).toBeCloseTo(12, 6);
    const left = projectFigure(cam, 6, -2, 320, 180)!;
    expect(left.cx).toBeLessThan(160);
    expect(projectFigure(cam, -3, 0, 320, 180)).toBeNull(); // behind the camera
    for (const p of [near, far, left]) {
      const [u, v, w, h] = p.box;
      expect(u).toBeGreaterThanOrEqual(0);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(u + w).toBeLessThanOrEqual(1);
      expect(v + h).toBeLessThanOrEqual(1);
    }
  });
});
