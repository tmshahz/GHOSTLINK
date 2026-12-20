import { describe, expect, it } from 'vitest';
import { dodge } from './mapRender';
import { MAX_SCALE, clampView, fitView, focusRect, lerpView, panBy, toScreen, toWorld, zoomAt } from './viewport';

const MAP = { width: 240, height: 190 };
const SIZE = { w: 375, h: 600 };

describe('map viewport', () => {
  it('fits the whole map and round-trips screen and world points', () => {
    const v = fitView(MAP, SIZE);
    const [x0, y0] = toScreen(v, SIZE, 0, 0);
    const [x1, y1] = toScreen(v, SIZE, MAP.width, MAP.height);
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(x1).toBeLessThanOrEqual(SIZE.w);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(y1).toBeLessThanOrEqual(SIZE.h);
    const [wx, wz] = toWorld(v, SIZE, 123, 456);
    const [sx, sy] = toScreen(v, SIZE, wx, wz);
    expect(sx).toBeCloseTo(123, 6);
    expect(sy).toBeCloseTo(456, 6);
  });

  it('zooms about the finger: the point under it stays put', () => {
    const v = { cx: 120, cz: 95, scale: 4 };
    const before = toWorld(v, SIZE, 300, 100);
    const z = zoomAt(v, SIZE, 300, 100, 2);
    expect(z.scale).toBe(8);
    const after = toWorld(z, SIZE, 300, 100);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
    expect(zoomAt(v, SIZE, 0, 0, 1000).scale).toBe(MAX_SCALE);
  });

  it('pans with the finger and keeps the map on screen', () => {
    const v = { cx: 120, cz: 95, scale: 4 };
    const p = panBy(v, 40, 0);
    expect(p.cx).toBeCloseTo(110, 6);
    const far = clampView({ cx: 10_000, cz: -10_000, scale: 4 }, MAP, SIZE);
    expect(far.cx).toBeLessThanOrEqual(MAP.width);
    expect(far.cz).toBeGreaterThanOrEqual(0);
  });

  it('frames a building and eases between views', () => {
    const r = { x: 70, z: 16, w: 100, h: 50 };
    const v = focusRect(r, SIZE);
    expect(v.cx).toBeCloseTo(120, 6);
    expect(v.cz).toBeCloseTo(41, 6);
    const [ax] = toScreen(v, SIZE, r.x, r.z);
    const [bx] = toScreen(v, SIZE, r.x + r.w, r.z + r.h);
    expect(ax).toBeGreaterThanOrEqual(0);
    expect(bx).toBeLessThanOrEqual(SIZE.w);
    const a = { cx: 0, cz: 0, scale: 2 };
    const b = { cx: 100, cz: 50, scale: 8 };
    expect(lerpView(a, b, 0)).toEqual(a);
    expect(lerpView(a, b, 1)).toEqual(b);
    const mid = lerpView(a, b, 0.5);
    expect(mid.scale).toBeCloseTo(4, 6); // log-space: halfway between 2 and 8
  });
});

describe('map labels', () => {
  const follow = { x: 8, y: 8, w: 40, h: 40 };
  const floors = { x: 317, y: 8, w: 50, h: 150 };

  it('moves a label off the follow button to its right', () => {
    const r = dodge({ x: 20, y: 10, w: 120, h: 13 }, [follow, floors], 375);
    expect(r.x).toBeGreaterThanOrEqual(follow.x + follow.w);
    expect(r.y).toBe(10);
  });

  it('moves a label off the floor switcher to its left', () => {
    const r = dodge({ x: 260, y: 100, w: 110, h: 13 }, [follow, floors], 375);
    expect(r.x + r.w).toBeLessThanOrEqual(floors.x);
  });

  it('leaves a label alone when nothing is in the way', () => {
    const want = { x: 100, y: 300, w: 80, h: 13 };
    expect(dodge(want, [follow, floors], 375)).toEqual(want);
  });
});
