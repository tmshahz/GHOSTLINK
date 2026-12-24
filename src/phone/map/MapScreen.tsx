/**
 * The main screen: the estate, following the operative until you drag or zoom, then staying put.
 * Where it looks lives in a MapCamera owned by the app, so nothing here can lose your place.
 * Tap anything for its actions; when things overlap, you choose.
 */
import { useEffect, useMemo, useReducer, useRef } from 'react';
import type { CompanionSnapshot, FloorIndex, MapSnapshot, TrackedEnemy, Vec2 } from '../../shared/events';
import { reducedMotion } from '../haptics';
import { IconEstate, IconFollow, IconMinus, IconPlus } from '../icons';
import { buildingById, defaultFloor, distance, floorShort, floorsTopDown, reach } from '../model';
import { TriggerButton } from '../ui';
import type { GhostlinkState } from '../useGhostlink';
import { ghostAlpha, trackGhost, type Ghost, type MapCamera, type OperativeSpot } from './mapCamera';
import { drawMap, FAR, layersFor, type Rect } from './mapRender';
import { MapSheet } from './MapSheet';
import { buildingUnder, pickAll, type BuildingSpot, type HitSpot, type MapTarget } from './pick';
import type { Size, View } from './viewport';

interface Track {
  from: Vec2;
  to: Vec2;
  fromA: number;
  toA: number;
  at: number;
}

/** Snapshots come every 200 ms; glide between them. */
const GLIDE_MS = 210;
/** The map redraws at 30 Hz (every frame only while it is being moved), to spare the battery and,
 *  when the phone is embedded in the game's own page, the game. */
const FRAME_MS = 30;
const MAX_TRIGGERS = 3;

function sample(t: Track, now: number): { position: Vec2; facing: number } {
  const u = Math.min(1, Math.max(0, (now - t.at) / GLIDE_MS));
  const turn = Math.atan2(Math.sin(t.toA - t.fromA), Math.cos(t.toA - t.fromA));
  return { position: { x: t.from.x + (t.to.x - t.from.x) * u, z: t.from.z + (t.to.z - t.from.z) * u }, facing: t.fromA + turn * u };
}

function retarget(tracks: Map<string, Track>, id: string, to: Vec2, toA: number, now: number) {
  const prev = tracks.get(id);
  const cur = prev && sample(prev, now);
  const glide = cur && distance(cur.position, to) <= 8;
  tracks.set(id, { from: glide ? cur.position : to, fromA: glide ? cur.facing : toA, to, toA, at: now });
}

export function spotOf(s: CompanionSnapshot): OperativeSpot {
  return { position: s.player.position, building: s.player.building ?? null, floor: s.player.floor ?? 0 };
}

export function MapScreen({
  g,
  map,
  state,
  camera,
  picked,
  covered,
  onPick,
  inset,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  camera: MapCamera;
  /** What the popup shows: nothing, one thing, or several to choose from. */
  picked: MapTarget[];
  /** A feed slid over the popup: keep it, but don't show it until the feed closes. */
  covered: boolean;
  onPick: (targets: MapTarget[]) => void;
  /** Pixels at the bottom covered by the feed. */
  inset: number;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<{ spots: HitSpot[]; buildings: BuildingSpot[] }>({ spots: [], buildings: [] });
  const tracks = useRef(new Map<string, Track>());
  const ghost = useRef<Ghost | null>(null);
  const layers = useMemo(() => layersFor(map), [map]);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => camera.subscribe(redraw), [camera]);

  // Latest values for the draw loop and the gestures.
  const live = useRef({ state, watching: g.watching, picked, covered, onPick, inset });
  live.current = { state, watching: g.watching, picked, covered, onPick, inset };

  useEffect(() => {
    const now = performance.now();
    retarget(tracks.current, '@me', state.player.position, state.player.facing, now);
    for (const e of state.enemies) retarget(tracks.current, e.id, e.position, e.facing, now);
    camera.see(spotOf(state));
  }, [state, camera]);

  useEffect(() => {
    const stage = stageRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const still = reducedMotion();
    let dpr = 1;
    let size: Size = { w: 1, h: 1 };
    let shift = live.current.inset;
    let fitted = -1;

    const measure = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      size = { w: stage.clientWidth, h: stage.clientHeight };
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      fitted = -1;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);

    // --- gestures ---
    const fingers = new Map<number, { x: number; y: number; sx: number; sy: number; t: number }>();
    let pinch: { d: number; x: number; y: number; view: View } | null = null;
    let dragged = false;
    let lastTap = { t: 0, x: 0, y: 0 };
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const popupOpen = () => live.current.picked.length > 0 && !live.current.covered;
    const at = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      stage.setPointerCapture(e.pointerId);
      const p = at(e);
      fingers.set(e.pointerId, { ...p, sx: p.x, sy: p.y, t: performance.now() });
      if (fingers.size === 1) dragged = false;
      if (fingers.size === 2 && camera.view) {
        pinch = { ...spread(), view: camera.view };
        dragged = true;
      }
    };
    const onMove = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      const p = at(e);
      const dx = p.x - f.x;
      const dy = p.y - f.y;
      f.x = p.x;
      f.y = p.y;
      if (pinch && fingers.size >= 2) {
        const now = spread();
        camera.pinch(pinch.view, pinch.x, pinch.y, now.d / pinch.d, now.x - pinch.x, now.y - pinch.y);
        return;
      }
      if (!dragged && Math.hypot(p.x - f.sx, p.y - f.sy) > 9) {
        dragged = true;
        camera.pan(p.x - f.sx, p.y - f.sy);
      } else if (dragged) camera.pan(dx, dy);
    };
    const onUp = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = null;
      const now = performance.now();
      if (!f || dragged || e.type === 'pointercancel' || now - f.t > 600) return;
      const hits = pickAll(drawn.current.spots, f.x, f.y);
      const again = now - lastTap.t < 320 && Math.hypot(f.x - lastTap.x, f.y - lastTap.y) < 30;
      lastTap = { t: now, x: f.x, y: f.y };
      if (hits.length) return live.current.onPick(hits);
      if (again) {
        if (!live.current.covered) live.current.onPick([]);
        return camera.zoom(2, now, still ? 0 : 220, f.x, f.y);
      }
      // Bare ground closes the popup. A building only opens one while it is small on screen.
      const b = buildingUnder(drawn.current.buildings, f.x, f.y);
      const spot = b && drawn.current.buildings.find((q) => q.id === (b as { id: string }).id);
      if (live.current.covered) return;
      live.current.onPick(b && spot && spot.w < size.w && !popupOpen() ? [b] : []);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camera.zoom(Math.exp(-e.deltaY * 0.0016), performance.now(), 0, e.offsetX, e.offsetY);
    };
    // Browsers send a click after the finger lifts, to whatever is there by then. The popup and the
    // triggers move into place on that same lift, so without this a tap on the map could fire a charge.
    const noLateClick = (e: TouchEvent) => e.preventDefault();
    canvas.addEventListener('touchend', noLateClick, { passive: false });
    canvas.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // --- draw loop ---
    let raf = 0;
    let last = 0;
    let measured = 0;
    let reserved: Rect[] = [];
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const L = live.current;
      // The camera works with the part of the map you can see, so zooming keeps your point still.
      if (fitted !== L.inset) {
        fitted = L.inset;
        camera.resize({ w: size.w, h: Math.max(1, size.h - fitted) });
      }
      const busy = fingers.size > 0 || camera.moving || Math.abs(shift - L.inset) > 0.5;
      if (!busy && now - last < FRAME_MS) return;
      const dt = Math.min(100, now - last);
      last = now;
      shift = still ? L.inset : shift + (L.inset - shift) * (1 - Math.exp(-dt / 60));
      if (now - measured > 400) {
        measured = now;
        const base = stage.getBoundingClientRect();
        reserved = [...stage.querySelectorAll('[data-overlay]')].map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
        });
      }
      const mine = tracks.current.get('@me');
      const me = mine ? sample(mine, now) : { position: L.state.player.position, facing: L.state.player.facing };
      ghost.current = trackGhost(ghost.current, L.state.lastKnown, now);
      const view = camera.tick(now, me.position);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawn.current = drawMap(ctx, size, view, layers, {
        map,
        state: L.state,
        floors: camera.floors,
        watching: L.watching,
        highlight: L.picked.length === 1 ? L.picked[0] : null,
        ghost: ghost.current && { ...ghost.current, alpha: ghostAlpha(ghost.current, now) },
        inset: shift,
        now: still ? 0 : now,
        player: me,
        enemy: (e: TrackedEnemy) => {
          const t = tracks.current.get(e.id);
          return t ? sample(t, now) : e;
        },
        reserved,
      });
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('touchend', noLateClick);
      canvas.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [map, layers, camera]);

  const me = spotOf(state);
  const popup = picked.length > 0 && !covered;
  const chosen = picked.length === 1 ? picked[0] : null;
  // Floors of the building in question: the one tapped, the one you're in, or the one in view.
  const nearView = camera.view && !camera.follow ? closestBuilding(map, camera.view) : null;
  const b = buildingById(map, chosen?.kind === 'building' ? chosen.id : camera.follow ? me.building : (nearView ?? me.building));
  // The nearest charges, but always in the order they were placed: a trigger must not swap places
  // with another one under the thumb. The one in the popup has its button there.
  const placed = state.devices.filter((d) => d.type === 'charge');
  const near = new Set([...placed].sort((x, y) => reach(state, x) - reach(state, y)).slice(0, MAX_TRIGGERS));
  const charges = placed.filter((d) => near.has(d) && !(popup && chosen?.kind === 'device' && chosen.id === d.id));

  return (
    <section ref={stageRef} className="map">
      <canvas ref={canvasRef} />
      <div className="dock" style={inset ? { bottom: inset } : undefined}>
        <div className="dock-row">
          <div className="dock-left">
            {charges.map((d) => (
              <div key={d.id} data-overlay>
                <TriggerButton g={g} state={state} d={d} metres={Math.round(distance(d.position, me.position))} />
              </div>
            ))}
            {!camera.follow && (
              <button type="button" className="back-to-me" data-overlay onClick={() => camera.backToMe(me)}>
                <IconFollow />
                Back to me
              </button>
            )}
          </div>
          <div className="dock-right">
            {b && b.floors.length > 1 && (camera.view?.scale ?? 0) >= FAR && (
              <div className="floors" data-overlay role="group" aria-label={`${b.name} floors`}>
                {floorsTopDown(b).map((f) => {
                  const on = (camera.floors[b.id] ?? defaultFloor(b)) === f;
                  const here = me.building === b.id && me.floor === f;
                  return (
                    <button key={f} type="button" className={on ? 'on' : ''} aria-pressed={on} aria-label={`Floor ${floorShort(f)}${here ? ', you are here' : ''}`} onClick={() => camera.showFloor(b.id, f, me)}>
                      {floorShort(f)}
                      {here && <i />}
                    </button>
                  );
                })}
              </div>
            )}
            {!popup && inset === 0 && (
              <div className="zoom" data-overlay>
                <button type="button" aria-label="Zoom in" onClick={() => camera.zoom(1.7, performance.now())}>
                  <IconPlus />
                </button>
                <button type="button" aria-label="Zoom out" onClick={() => camera.zoom(1 / 1.7, performance.now())}>
                  <IconMinus />
                </button>
                <button type="button" aria-label="Whole estate" onClick={() => camera.overview(performance.now())}>
                  <IconEstate />
                </button>
              </div>
            )}
          </div>
        </div>
        {popup && (
          <MapSheet
            g={g}
            map={map}
            state={state}
            targets={picked}
            onPick={onPick}
            onZoom={(id) => {
              const rect = buildingById(map, id);
              if (rect) camera.lookAtRect(rect, performance.now());
              onPick([]);
            }}
          />
        )}
      </div>
    </section>
  );
}

/** The building under the middle of the view, or within a thumb's width of it. */
function closestBuilding(map: MapSnapshot, v: View): string | null {
  let best: { id: string; d: number } | null = null;
  for (const b of map.buildings ?? []) {
    const d = Math.hypot(Math.max(b.x - v.cx, 0, v.cx - (b.x + b.w)), Math.max(b.z - v.cz, 0, v.cz - (b.z + b.h)));
    if (!best || d < best.d) best = { id: b.id, d };
  }
  return best && best.d * v.scale <= 90 ? best.id : null;
}

/** Where something is, for "show it on the map". */
export function whereIs(s: CompanionSnapshot, deviceId: string): { position: Vec2; building: string | null; floor: FloorIndex } | null {
  const d = s.devices.find((x) => x.id === deviceId);
  return d ? { position: d.position, building: d.building ?? null, floor: d.floor ?? 0 } : null;
}

