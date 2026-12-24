import { describe, expect, it } from 'vitest';
import { EMPTY_LINK, reduceLink } from '../linkState';
import { MockSession } from '../mock/session';
import { run } from '../mock/testUtil';
import { GHOST_FADE_MS, ghostAlpha, HOME_SCALE, MapCamera, trackGhost, type OperativeSpot } from './mapCamera';
import { buildingUnder, pickAll, sameTarget, type HitSpot } from './pick';

const BOUNDS = { width: 240, height: 190 };
const SIZE = { w: 390, h: 600 };
const me = (x: number, z: number, building: string | null = null, floor = 0): OperativeSpot => ({ position: { x, z }, building, floor });

function settled(cam: MapCamera, at: OperativeSpot, from = 0, frames = 120): number {
  let t = from;
  for (let i = 0; i < frames; i++) cam.tick((t += 16), at.position);
  return t;
}

function started(at = me(120, 100)): MapCamera {
  const cam = new MapCamera(BOUNDS);
  cam.resize(SIZE);
  cam.see(at);
  settled(cam, at);
  return cam;
}

describe('MapCamera', () => {
  it('starts on the operative and follows them, floors included', () => {
    const cam = started();
    expect(cam.view).toMatchObject({ cx: 120, cz: 100, scale: HOME_SCALE });
    const moved = me(100, 90, 'house', 1);
    cam.see(moved);
    settled(cam, moved, 2000);
    expect(cam.view!.cx).toBeCloseTo(100, 1);
    expect(cam.view!.cz).toBeCloseTo(90, 1);
    expect(cam.floors.house).toBe(1);
  });

  it('dragging or zooming stops following and stays exactly there', () => {
    for (const touch of [
      (c: MapCamera) => c.pan(80, -40),
      (c: MapCamera) => c.zoom(1.8, 2000, 0),
      (c: MapCamera) => c.pinch(c.view!, 200, 300, 0.5, 4, 4),
      (c: MapCamera) => c.overview(2000, 0),
    ]) {
      const cam = started();
      touch(cam);
      expect(cam.follow).toBe(false);
      const left = { ...cam.view! };
      const far = me(30, 30, 'house', 2);
      cam.see(far);
      settled(cam, far, 3000);
      expect(cam.view).toEqual(left);
      expect(cam.floors.house).toBeUndefined();
    }
  });

  it('survives tab changes, feeds, hacks and a rotated or resized screen', () => {
    // The screens unmount; the camera does not. Remounting only measures the canvas again.
    const cam = started();
    cam.pan(120, 60);
    cam.showFloor('house', 2);
    const left = { view: { ...cam.view! }, floors: cam.floors };
    const s = new MockSession();
    let link = [...s.drain(), ...run(s, 2)].reduce((d, e) => reduceLink(d, e), EMPTY_LINK);
    link = reduceLink(link, { type: 'LOCAL_WATCH', cameraId: 'cam-dock' });
    cam.resize({ w: 390, h: 300 });
    settled(cam, me(10, 10), 4000);
    link = reduceLink(link, { type: 'LOCAL_WATCH', cameraId: null });
    cam.resize(SIZE);
    settled(cam, me(12, 10), 8000);
    expect(link.watching).toBeNull();
    expect({ view: cam.view, floors: cam.floors }).toEqual(left);
  });

  it('Back to me: the operative, their floor, a sensible zoom, and following again', () => {
    const cam = started();
    cam.overview(1000, 0);
    cam.showFloor('house', 0);
    const now = me(60, 40, 'house', 2);
    cam.backToMe(now);
    expect(cam.follow).toBe(true);
    expect(cam.floors.house).toBe(2);
    settled(cam, now, 3000);
    expect(cam.view!.cx).toBeCloseTo(60, 1);
    expect(cam.view!.cz).toBeCloseTo(40, 1);
    expect(cam.view!.scale).toBeCloseTo(HOME_SCALE, 1);
  });

  it('Back to me keeps the zoom the player likes when it is a sensible one', () => {
    const cam = started();
    cam.zoom(1.8, 1000, 0);
    const mine = cam.view!.scale;
    cam.pan(200, 0);
    cam.backToMe(me(120, 100));
    settled(cam, me(120, 100), 3000);
    expect(cam.view!.scale).toBeCloseTo(mine, 2);
  });

  it('looking at another floor stops following; the operative floor does not', () => {
    const at = me(100, 40, 'house', 0);
    const cam = started(at);
    cam.showFloor('house', 0, at);
    expect(cam.follow).toBe(true);
    cam.showFloor('house', 2, at);
    expect(cam.follow).toBe(false);
    cam.see(at);
    expect(cam.floors.house).toBe(2);
  });

  it('tells listeners when following or floors change, not on every pan', () => {
    const cam = started();
    let n = 0;
    cam.subscribe(() => n++);
    cam.pan(10, 0);
    cam.pan(10, 0);
    cam.pan(10, 0);
    expect(n).toBe(1);
  });
});

describe('last known marker', () => {
  it('stays while they look, then fades out instead of vanishing', () => {
    let g = trackGhost(null, { position: { x: 1, z: 2 }, floor: 0 }, 0);
    expect(ghostAlpha(g!, 5000)).toBe(1);
    g = trackGhost(g, null, 6000);
    expect(ghostAlpha(g!, 6000 + GHOST_FADE_MS / 2)).toBeCloseTo(0.5, 5);
    expect(g!.position).toEqual({ x: 1, z: 2 });
    expect(trackGhost(g, null, 6000 + GHOST_FADE_MS)).toBeNull();
    expect(trackGhost(null, undefined, 0)).toBeNull();
  });
});

describe('tapping the map', () => {
  const at = (id: string, x: number, y: number): HitSpot => ({ target: { kind: 'device', id }, x, y });
  const ids = (spots: HitSpot[], x: number, y: number) => pickAll(spots, x, y).map((t) => ('id' in t ? t.id : t.kind));

  it('takes the only thing near the thumb, generously', () => {
    expect(ids([at('a', 100, 100), at('b', 200, 100)], 120, 110)).toEqual(['a']);
    expect(ids([at('a', 100, 100)], 140, 100)).toEqual([]);
  });

  it('a clear winner wins; a close call returns every candidate, nearest first', () => {
    const spots = [at('a', 100, 100), at('b', 118, 100)];
    expect(ids(spots, 99, 100)).toEqual(['a']);
    expect(ids(spots, 111, 100)).toEqual(['b', 'a']);
  });

  it('knows the building under a tap', () => {
    const t = buildingUnder([{ id: 'house', x: 0, y: 0, w: 50, h: 50 }], 20, 20)!;
    expect(sameTarget(t, { kind: 'building', id: 'house' })).toBe(true);
    expect(sameTarget(t, { kind: 'device', id: 'house' })).toBe(false);
    expect(buildingUnder([], 1, 1)).toBeNull();
  });
});
