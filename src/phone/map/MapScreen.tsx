/**
 * The main screen (vision §6.1): the whole estate with pan, pinch and follow, a floor switcher
 * per building, tagged guards and camera cones. Tap anything for its actions.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompanionSnapshot, FloorIndex, MapSnapshot, TrackedEnemy, Vec2 } from '../../shared/events';
import { IconClose, IconFollow, IconMinus, IconPlus } from '../icons';
import { buildingById, defaultFloor, floorShort, floorsTopDown, isOwned, operativeLocation } from '../model';
import type { GhostlinkState } from '../useGhostlink';
import { drawMap, pick, TileLayers, type BuildingSpot, type HitSpot, type MapTarget, type Rect } from './mapRender';
import { MapSheet } from './MapSheet';
import { clampView, fitScale, fitView, focusRect, lerpView, panBy, zoomAt, type Size, type View } from './viewport';

export interface MapFocus {
  target: MapTarget;
  nonce: number;
}

interface Track {
  fx: number;
  fz: number;
  ff: number;
  tx: number;
  tz: number;
  tf: number;
  at: number;
}

const LERP_MS = 210;

function sample(t: Track, now: number): { position: Vec2; facing: number } {
  const u = Math.min(1, Math.max(0, (now - t.at) / LERP_MS));
  let df = t.tf - t.ff;
  while (df > Math.PI) df -= Math.PI * 2;
  while (df < -Math.PI) df += Math.PI * 2;
  return { position: { x: t.fx + (t.tx - t.fx) * u, z: t.fz + (t.tz - t.fz) * u }, facing: t.ff + df * u };
}

function retarget(tracks: Map<string, Track>, id: string, p: Vec2, facing: number, now: number) {
  const t = tracks.get(id);
  if (!t) {
    tracks.set(id, { fx: p.x, fz: p.z, ff: facing, tx: p.x, tz: p.z, tf: facing, at: now });
    return;
  }
  const cur = sample(t, now);
  const jump = Math.hypot(cur.position.x - p.x, cur.position.z - p.z) > 8;
  t.fx = jump ? p.x : cur.position.x;
  t.fz = jump ? p.z : cur.position.z;
  t.ff = jump ? facing : cur.facing;
  t.tx = p.x;
  t.tz = p.z;
  t.tf = facing;
  t.at = now;
}

export function MapScreen({
  g,
  map,
  state,
  focus,
  onOpenFeed,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  focus: MapFocus | null;
  onOpenFeed: (cameraId: string) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef<Size>({ w: 1, h: 1 });
  const viewRef = useRef<View | null>(null);
  const flyRef = useRef<{ from: View; to: View; start: number; dur: number } | null>(null);
  const spotsRef = useRef<{ spots: HitSpot[]; buildings: BuildingSpot[] }>({ spots: [], buildings: [] });
  const tracks = useRef(new Map<string, Track>());
  const layers = useMemo(() => new TileLayers(map), [map]);

  const [follow, setFollow] = useState(true);
  const [selected, setSelected] = useState<Record<string, FloorIndex>>({});
  const [sheet, setSheet] = useState<MapTarget | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [legend, setLegend] = useState(false);

  // Latest values for the draw loop.
  const live = useRef({ state, selected, sheet, follow, watching: g.watching });
  live.current = { state, selected, sheet, follow, watching: g.watching };

  // Smooth movement between 5 Hz snapshots.
  useEffect(() => {
    const now = performance.now();
    retarget(tracks.current, '@player', state.player.position, state.player.facing, now);
    for (const e of state.enemies) retarget(tracks.current, e.id, e.position, e.facing, now);
  }, [state]);

  // Show the operative's floor whenever they change floor or building.
  const pb = state.player.building ?? null;
  const pf = state.player.floor ?? 0;
  useEffect(() => {
    if (pb) setSelected((s) => (s[pb] === pf ? s : { ...s, [pb]: pf }));
  }, [pb, pf]);

  // Kit / Cameras asked to show something here.
  useEffect(() => {
    if (!focus) return;
    setSheet(focus.target);
    setFollow(false);
    const pos = targetPosition(focus.target, state, map);
    if (pos) {
      if (pos.building) setSelected((s) => ({ ...s, [pos.building!]: pos.floor }));
      const v = viewRef.current ?? fitView(map, sizeRef.current);
      flyTo({ cx: pos.x, cz: pos.z, scale: Math.max(v.scale, 6) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  function flyTo(to: View, dur = 380) {
    const from = viewRef.current ?? to;
    flyRef.current = { from, to: clampView(to, map, sizeRef.current), start: performance.now(), dur };
  }

  // Canvas sizing, gestures and the draw loop.
  useEffect(() => {
    const stage = stageRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      sizeRef.current = { w, h };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      if (!viewRef.current) {
        const p = live.current.state.player.position;
        viewRef.current = clampView({ cx: p.x, cz: p.z, scale: Math.max(3.2, fitScale(map, sizeRef.current) * 3.2) }, map, sizeRef.current);
      } else viewRef.current = clampView(viewRef.current, map, sizeRef.current);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    // --- gestures ---
    const pts = new Map<number, { x: number; y: number; sx: number; sy: number; t: number }>();
    let pinch: { d: number; mx: number; my: number; view: View } | null = null;
    let dragged = false;
    let lastTap = { t: 0, x: 0, y: 0 };
    const local = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const stopFollow = () => {
      if (live.current.follow) setFollow(false);
      flyRef.current = null;
    };
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('[data-overlay]')) return;
      stage.setPointerCapture(e.pointerId);
      const p = local(e);
      pts.set(e.pointerId, { ...p, sx: p.x, sy: p.y, t: performance.now() });
      if (pts.size === 1) dragged = false;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, view: viewRef.current! };
        dragged = true;
      }
    };
    const onMove = (e: PointerEvent) => {
      const q = pts.get(e.pointerId);
      if (!q) return;
      const p = local(e);
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      q.x = p.x;
      q.y = p.y;
      const size = sizeRef.current;
      if (pts.size >= 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        let v = zoomAt(pinch.view, size, pinch.mx, pinch.my, d / Math.max(1, pinch.d), map);
        v = panBy(v, mx - pinch.mx, my - pinch.my);
        viewRef.current = clampView(v, map, size);
        flyRef.current = null;
        return;
      }
      if (!dragged && Math.hypot(p.x - q.sx, p.y - q.sy) > 7) {
        dragged = true;
        stopFollow();
      }
      if (dragged && pts.size === 1) viewRef.current = clampView(panBy(viewRef.current!, dx, dy), map, size);
    };
    const onUp = (e: PointerEvent) => {
      const q = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) {
        // Continue as a one-finger drag from here.
        const [r] = [...pts.values()];
        r.sx = r.x;
        r.sy = r.y;
      }
      if (!q || dragged || e.type === 'pointercancel') return;
      if (performance.now() - q.t > 450) return;
      const now = performance.now();
      const hit = pick(spotsRef.current.spots, spotsRef.current.buildings, q.x, q.y);
      const isDouble = now - lastTap.t < 320 && Math.hypot(q.x - lastTap.x, q.y - lastTap.y) < 30;
      lastTap = { t: now, x: q.x, y: q.y };
      if (hit && hit.kind !== 'building') {
        setSheet(hit);
        return;
      }
      if (isDouble) {
        stopFollow();
        const v = viewRef.current!;
        flyTo(zoomAt(v, sizeRef.current, q.x, q.y, 2, map), 220);
        return;
      }
      setSheet(hit);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = { x: e.offsetX, y: e.offsetY };
      flyRef.current = null;
      const keep = live.current.follow;
      const v = zoomAt(viewRef.current!, sizeRef.current, keep ? sizeRef.current.w / 2 : p.x, keep ? sizeRef.current.h / 2 : p.y, Math.exp(-e.deltaY * 0.0016), map);
      viewRef.current = clampView(v, map, sizeRef.current);
    };
    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('wheel', onWheel, { passive: false });

    // --- draw loop ---
    let raf = 0;
    let lastFocusCheck = 0;
    let reserved: Rect[] = [];
    const measureOverlays = () => {
      const base = stage.getBoundingClientRect();
      reserved = [...stage.querySelectorAll<HTMLElement>('[data-overlay]')].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
      });
    };
    measureOverlays();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const L = live.current;
      const size = sizeRef.current;
      const fly = flyRef.current;
      if (fly) {
        const t = Math.min(1, (now - fly.start) / fly.dur);
        viewRef.current = lerpView(fly.from, fly.to, t);
        if (t >= 1) flyRef.current = null;
      } else if (L.follow) {
        const p = tracks.current.get('@player');
        if (p) {
          const s = sample(p, now).position;
          const v = viewRef.current!;
          viewRef.current = clampView({ ...v, cx: v.cx + (s.x - v.cx) * 0.25, cz: v.cz + (s.z - v.cz) * 0.25 }, map, size);
        }
      }
      const view = viewRef.current!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const playerTrack = tracks.current.get('@player');
      spotsRef.current = drawMap(ctx, size, view, layers, {
        map,
        state: L.state,
        selected: L.selected,
        watching: L.watching,
        highlight: L.sheet,
        now,
        reserved,
        interp: {
          player: playerTrack ? sample(playerTrack, now) : { position: L.state.player.position, facing: L.state.player.facing },
          enemy: (e: TrackedEnemy) => {
            const t = tracks.current.get(e.id);
            return t ? sample(t, now) : { position: e.position, facing: e.facing };
          },
        },
      });
      if (now - lastFocusCheck > 250) {
        lastFocusCheck = now;
        measureOverlays();
        setFocusId(focusBuildingId(map, L.state, view, L.follow));
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      stage.removeEventListener('wheel', onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, layers]);

  const loc = operativeLocation(map, state);
  const focusB = buildingById(map, focusId);
  const zoom = (factor: number) => {
    const v = viewRef.current;
    if (!v) return;
    const s = sizeRef.current;
    flyTo(zoomAt(v, s, s.w / 2, s.h / 2, factor, map), 200);
  };
  const objective = state.mission.objectives?.find((o) => !o.done && !o.optional)?.text ?? state.mission.objective;

  return (
    <section className="map-screen">
      <header className="map-head">
        <div className="where">
          <b>{loc.place}</b>
          {loc.detail && <span> · {loc.detail}</span>}
        </div>
        <div className="objective">▸ {objective}</div>
      </header>

      <div className="chips" role="toolbar" aria-label="Jump to">
        <button
          type="button"
          className="chip-btn"
          onClick={() => {
            setFollow(false);
            flyTo(fitView(map, sizeRef.current));
          }}
        >
          Estate
        </button>
        {(map.buildings ?? []).map((b) => (
          <button
            type="button"
            key={b.id}
            className={`chip-btn ${focusId === b.id ? 'on' : ''} ${isOwned(state, b.id) ? 'owned' : 'locked'}`}
            onClick={() => {
              setFollow(false);
              flyTo(focusRect(b, sizeRef.current));
            }}
          >
            {b.name}
          </button>
        ))}
      </div>

      <div ref={stageRef} className="map-stage">
        <canvas ref={canvasRef} className="map-canvas" />

        <div className="map-tools tl" data-overlay>
          <button
            type="button"
            className={`tool ${follow ? 'on' : ''}`}
            aria-pressed={follow}
            aria-label="Follow the operative"
            onClick={() => {
              setFollow(true);
              const v = viewRef.current;
              const p = state.player.position;
              if (v) flyTo({ cx: p.x, cz: p.z, scale: Math.max(v.scale, 4) }, 300);
            }}
          >
            <IconFollow on={follow} />
          </button>
        </div>

        {focusB && focusB.floors.length > 1 && (
          <div className="floors" data-overlay aria-label={`${focusB.name} floors`}>
            <div className="floors-name">{focusB.name.split(' ')[0]}</div>
            {floorsTopDown(focusB).map((f) => {
              const sel = (selected[focusB.id] ?? defaultFloor(focusB)) === f;
              const you = state.player.building === focusB.id && (state.player.floor ?? 0) === f;
              const tagged = state.enemies.filter((e) => (e.floor ?? 0) === f && e.status !== 'dead' && e.status !== 'down' && inside(focusB, e.position)).length;
              return (
                <button
                  type="button"
                  key={f}
                  className={`floor-btn ${sel ? 'on' : ''}`}
                  aria-pressed={sel}
                  onClick={() => setSelected((s) => ({ ...s, [focusB.id]: f }))}
                >
                  {floorShort(f)}
                  {you && <i className="you" />}
                  {tagged > 0 && <i className="foes">{tagged}</i>}
                </button>
              );
            })}
          </div>
        )}

        <div className="map-tools br" data-overlay>
          <button type="button" className="tool" aria-label="Zoom in" onClick={() => zoom(1.8)}>
            <IconPlus />
          </button>
          <button type="button" className="tool" aria-label="Zoom out" onClick={() => zoom(1 / 1.8)}>
            <IconMinus />
          </button>
          <button type="button" className={`tool txt ${legend ? 'on' : ''}`} aria-label="Legend" onClick={() => setLegend((v) => !v)}>
            ?
          </button>
        </div>

        {legend && (
          <div className="legend" data-overlay onClick={() => setLegend(false)}>
            <span><i className="lg you" /> you</span>
            <span><i className="lg foe" /> tagged / seen guard</span>
            <span><i className="lg foe hollow" /> last seen</span>
            <span><i className="lg sus" /> suspicious</span>
            <span><i className="lg cam" /> camera + cone</span>
            <span><i className="lg lamp" /> light</span>
            <span><i className="lg door" /> locked door</span>
            <span><i className="lg c4" /> placed charge</span>
            <span><i className="lg exfil" /> extraction</span>
            <span className="dim">Tap anything for actions. Pinch or double-tap to zoom.</span>
          </div>
        )}

        {g.watching && (
          <FeedThumb g={g} onOpen={() => onOpenFeed(g.watching!)} onClose={() => g.watch(null)} />
        )}
      </div>

      {sheet && (
        <MapSheet
          g={g}
          map={map}
          state={state}
          target={sheet}
          selected={selected}
          onClose={() => setSheet(null)}
          onFloor={(b, f) => setSelected((s) => ({ ...s, [b]: f }))}
          onFly={(b) => {
            const bb = buildingById(map, b);
            if (bb) {
              setFollow(false);
              flyTo(focusRect(bb, sizeRef.current));
            }
          }}
          onOpenFeed={onOpenFeed}
        />
      )}
    </section>
  );
}

function FeedThumb({ g, onOpen, onClose }: { g: GhostlinkState; onOpen: () => void; onClose: () => void }) {
  const cam = g.state?.devices.find((d) => d.id === g.watching);
  const frame = g.frame && g.frame.cameraId === g.watching ? g.frame : null;
  return (
    <div className="pip" data-overlay>
      <button type="button" className="pip-view" onClick={onOpen} aria-label={`Open ${cam?.name ?? 'feed'}`}>
        {frame ? <img src={frame.image} alt="" /> : <span className="pip-wait">LINKING…</span>}
        <span className="pip-name">
          <i className="rec" /> {cam?.name ?? 'Feed'}
        </span>
      </button>
      <button type="button" className="pip-x" onClick={onClose} aria-label="Stop watching">
        <IconClose size={14} />
      </button>
    </div>
  );
}

function inside(b: { x: number; z: number; w: number; h: number }, p: Vec2): boolean {
  return p.x >= b.x && p.x < b.x + b.w && p.z >= b.z && p.z < b.z + b.h;
}

/** Which building the floor switcher is for: the operative's when following, else the one in view. */
function focusBuildingId(map: MapSnapshot, s: CompanionSnapshot, v: View, follow: boolean): string | null {
  if (follow && s.player.building) return s.player.building;
  let best: string | null = null;
  let bestD = Infinity;
  for (const b of map.buildings ?? []) {
    const dx = Math.max(b.x - v.cx, 0, v.cx - (b.x + b.w));
    const dz = Math.max(b.z - v.cz, 0, v.cz - (b.z + b.h));
    const d = Math.hypot(dx, dz);
    if (d < bestD) {
      bestD = d;
      best = b.id;
    }
  }
  // Only when the building is close to the centre of the screen (within ~90 px).
  return bestD * v.scale <= 90 ? best : null;
}

function targetPosition(t: MapTarget, s: CompanionSnapshot, map: MapSnapshot): { x: number; z: number; building: string | null; floor: FloorIndex } | null {
  if (t.kind === 'device') {
    const d = s.devices.find((x) => x.id === t.id);
    return d ? { x: d.position.x, z: d.position.z, building: d.building ?? null, floor: d.floor ?? 0 } : null;
  }
  if (t.kind === 'enemy') {
    const e = s.enemies.find((x) => x.id === t.id);
    if (!e) return null;
    const b = (map.buildings ?? []).find((q) => inside(q, e.position));
    return { x: e.position.x, z: e.position.z, building: b?.id ?? null, floor: e.floor ?? 0 };
  }
  if (t.kind === 'operative') return { x: s.player.position.x, z: s.player.position.z, building: s.player.building ?? null, floor: s.player.floor ?? 0 };
  if (t.kind === 'extraction' && map.extraction) return { ...map.extraction, building: null, floor: 0 };
  if (t.kind === 'building') {
    const b = buildingById(map, t.id);
    return b ? { x: b.x + b.w / 2, z: b.z + b.h / 2, building: null, floor: 0 } : null;
  }
  return null;
}

