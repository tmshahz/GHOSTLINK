/**
 * Where the map is looking. It lives above the screens (App keeps one per map), so changing tabs,
 * opening a feed or running a hack never moves it. Two rules:
 *  - following: centred on the operative, on their floor;
 *  - not following: exactly where the player left it, until they touch it or tap "Back to me".
 * No DOM here (tested in mapCamera.test.ts).
 */
import type { FloorIndex, Vec2 } from '../../shared/events';
import { clampView, focusRect, fitView, lerpView, panBy, zoomAt, type Bounds, type Size, type View } from './viewport';

/** Screen pixels per metre when following starts: about 65 m across a phone. */
export const HOME_SCALE = 6;
/** "Back to me" keeps the player's own zoom if it is in this range. */
export const SENSIBLE_SCALE: [number, number] = [4, 14];

export interface OperativeSpot {
  position: Vec2;
  building: string | null;
  floor: FloorIndex;
}

interface Fly {
  from: View;
  to: View;
  start: number;
  dur: number;
}

export class MapCamera {
  view: View | null = null;
  follow = true;
  /** Floor shown for each building the player or the operative has picked. */
  floors: Record<string, FloorIndex> = {};
  private size: Size = { w: 1, h: 1 };
  private homeScale = HOME_SCALE;
  private fly: Fly | null = null;
  private last = 0;
  private listeners = new Set<() => void>();

  constructor(readonly bounds: Bounds) {}

  /** Called when `follow` or `floors` change (not on every pan). */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed() {
    for (const fn of this.listeners) fn();
  }

  /** The canvas size. A new size never moves the centre or the zoom. */
  resize(size: Size) {
    this.size = size;
  }

  get moving(): boolean {
    return this.fly !== null;
  }

  /** Once per snapshot: while following, show the operative's floor. */
  see(me: OperativeSpot) {
    if (!this.follow || !me.building || this.floors[me.building] === me.floor) return;
    this.floors = { ...this.floors, [me.building]: me.floor };
    this.changed();
  }

  /** Once per drawn frame. `at` is the operative's (smoothed) position. */
  tick(now: number, at: Vec2): View {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.view) {
      this.view = this.clamp({ cx: at.x, cz: at.z, scale: this.homeScale });
      return this.view;
    }
    if (this.fly) {
      const f = this.fly;
      const t = f.dur <= 0 ? 1 : Math.min(1, (now - f.start) / f.dur);
      this.view = lerpView(f.from, f.to, t);
      if (t >= 1) this.fly = null;
    } else if (this.follow) {
      const k = 1 - Math.exp(-dt * 11);
      const v = this.view;
      this.view = this.clamp({
        cx: v.cx + (at.x - v.cx) * k,
        cz: v.cz + (at.z - v.cz) * k,
        scale: v.scale * Math.pow(this.homeScale / v.scale, k),
      });
    }
    return this.view;
  }

  /** The player took over: stop where we are. */
  private take(): View | null {
    this.fly = null;
    if (this.follow) {
      this.follow = false;
      this.changed();
    }
    return this.view;
  }

  pan(dx: number, dy: number) {
    const v = this.take();
    if (v) this.view = this.clamp(panBy(v, dx, dy));
  }

  /** Two fingers: `from` is the view when the pinch began, at screen point (x, y). */
  pinch(from: View, x: number, y: number, factor: number, dx: number, dy: number) {
    this.take();
    this.view = this.clamp(panBy(zoomAt(from, this.size, x, y, factor, this.bounds), dx, dy));
  }

  /** Zoom about a screen point (default: the middle). */
  zoom(factor: number, now: number, dur = 200, x = this.size.w / 2, y = this.size.h / 2) {
    const v = this.take();
    if (v) this.go(zoomAt(v, this.size, x, y, factor, this.bounds), now, dur);
  }

  /** The player asked to see a place (from the Kit, a camera, a building). */
  lookAt(p: Vec2, where: { building: string | null; floor: FloorIndex }, now: number, dur = 320) {
    const v = this.take();
    if (where.building) this.showFloor(where.building, where.floor);
    this.go({ cx: p.x, cz: p.z, scale: Math.max(v?.scale ?? HOME_SCALE, HOME_SCALE) }, now, dur);
  }

  lookAtRect(r: { x: number; z: number; w: number; h: number }, now: number, dur = 320) {
    this.take();
    this.go(focusRect(r, this.size), now, dur);
  }

  overview(now: number, dur = 320) {
    this.take();
    this.go(fitView(this.bounds, this.size), now, dur);
  }

  /** Pick a floor. Looking at a floor the operative isn't on stops following. */
  showFloor(building: string, floor: FloorIndex, me?: OperativeSpot) {
    const away = this.follow && me !== undefined && !(me.building === building && me.floor === floor);
    if (away) this.follow = false;
    if (!away && this.floors[building] === floor) return;
    this.floors = { ...this.floors, [building]: floor };
    this.changed();
  }

  /** One tap home: the operative, their floor and a sensible zoom, and follow again. */
  backToMe(me: OperativeSpot) {
    const s = this.view?.scale ?? HOME_SCALE;
    this.homeScale = s >= SENSIBLE_SCALE[0] && s <= SENSIBLE_SCALE[1] ? s : HOME_SCALE;
    this.fly = null;
    this.follow = true;
    if (me.building) this.floors = { ...this.floors, [me.building]: me.floor };
    this.changed();
  }

  private go(to: View, now: number, dur: number) {
    const target = this.clamp(to);
    if (!this.view || dur <= 0) {
      this.view = target;
      this.fly = null;
    } else this.fly = { from: this.view, to: target, start: now, dur };
  }

  private clamp(v: View): View {
    return clampView(v, this.bounds, this.size);
  }
}

// ---------------------------------------------------------------------------
// "They last saw you here"
// ---------------------------------------------------------------------------

export const GHOST_FADE_MS = 1400;

export interface Ghost {
  position: Vec2;
  floor: FloorIndex;
  /** When the guards gave up (local ms), or null while they are still looking. */
  goneAt: number | null;
}

/** Keeps the marker for a moment after `lastKnown` goes null, so it can fade out. */
export function trackGhost(prev: Ghost | null, known: { position: Vec2; floor: FloorIndex } | null | undefined, now: number): Ghost | null {
  if (known) return { position: known.position, floor: known.floor, goneAt: null };
  if (!prev) return null;
  if (prev.goneAt === null) return { ...prev, goneAt: now };
  return now - prev.goneAt >= GHOST_FADE_MS ? null : prev;
}

export function ghostAlpha(g: Ghost, now: number): number {
  return g.goneAt === null ? 1 : Math.max(0, 1 - (now - g.goneAt) / GHOST_FADE_MS);
}
