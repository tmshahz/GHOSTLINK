/**
 * Canvas drawing for the phone map. Tiles are pre-rendered once per floor into small offscreen
 * canvases (4 px per tile) and scaled; markers are drawn in screen space at a fixed size so
 * they stay tappable at every zoom. drawMap returns the tap targets it drew.
 */
import type { BuildingSnapshot, CompanionSnapshot, DeviceSnapshot, FloorIndex, MapSnapshot, TrackedEnemy, Vec2 } from '../../shared/events';
import { cameraOnline, chargeKind, defaultFloor, floorShort, guardLabel, isOwned, onLayer, secondsLeft } from '../model';
import { TILE_COLOR, tileKind } from './tiles';
import { toScreen, type Size, type View } from './viewport';

const TILE_PX = 4;

export const C = {
  bg: '#04070a',
  ghost: '#2ad4ff',
  hostile: '#ff3b30',
  amber: '#ffa53a',
  safe: '#37d67a',
  ink: '#d3dde6',
  dim: '#6d7a86',
  light: '#f3e7c4',
};

export type MapTarget =
  | { kind: 'device'; id: string }
  | { kind: 'enemy'; id: string }
  | { kind: 'operative' }
  | { kind: 'extraction' }
  | { kind: 'building'; id: string };

export interface HitSpot {
  target: MapTarget;
  x: number;
  y: number;
  r: number;
}

export interface BuildingSpot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Interp {
  player: { position: Vec2; facing: number };
  enemy: (e: TrackedEnemy) => { position: Vec2; facing: number };
}

export interface Scene {
  map: MapSnapshot;
  state: CompanionSnapshot;
  selected: Record<string, FloorIndex>;
  watching: string | null;
  highlight: MapTarget | null;
  /** ms, for pulses. */
  now: number;
  interp: Interp;
  /** Screen rects covered by buttons on top of the canvas: labels keep out of them. */
  reserved?: Rect[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Nudge a label rect out of any reserved rect: left of it if there is room, else below it. */
export function dodge(r: Rect, reserved: readonly Rect[], width: number): Rect {
  let out = { ...r };
  for (let pass = 0; pass < 3; pass++) {
    const hit = reserved.find((q) => overlaps(out, q));
    if (!hit) break;
    const left = hit.x - out.w - 4;
    const right = hit.x + hit.w + 4;
    if (hit.x > width / 2 && left >= 4) out = { ...out, x: left };
    else if (hit.x <= width / 2 && right + out.w <= width - 4) out = { ...out, x: right };
    else out = { ...out, y: hit.y + hit.h + 4 };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tile layers
// ---------------------------------------------------------------------------

const rgbCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}

/** Paint ASCII rows into a canvas at TILE_PX per tile. Void stays transparent. */
export function paintTiles(rows: string[], width: number): HTMLCanvasElement {
  const h = rows.length;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width * TILE_PX);
  canvas.height = Math.max(1, h * TILE_PX);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(canvas.width, canvas.height);
  const d = img.data;
  const W = canvas.width;
  for (let z = 0; z < h; z++) {
    const row = rows[z];
    for (let x = 0; x < width; x++) {
      const kind = tileKind(row[x] ?? ' ');
      const col = TILE_COLOR[kind];
      if (!col) continue;
      const [r, g, b] = rgb(col);
      for (let py = 0; py < TILE_PX; py++) {
        for (let pxx = 0; pxx < TILE_PX; pxx++) {
          let k = 1;
          if (kind === 'stairs' && py % 2 === 1) k = 0.65;
          else if (kind === 'crawl' && (pxx + py) % 2 === 1) k = 0.6;
          else if (kind === 'climb' && (pxx === py || pxx === TILE_PX - 1 - py)) k = 1.9;
          else if (kind === 'ladder' && (pxx === 0 || pxx === TILE_PX - 1 || py === 1)) k = 1.6;
          else if (kind === 'water' && (x * 3 + z * 7 + py) % 9 === 0) k = 1.5;
          else if ((kind === 'wall' || kind === 'door') && (py === 0 || pxx === 0)) k = 1.18;
          const i = ((z * TILE_PX + py) * W + x * TILE_PX + pxx) * 4;
          d[i] = Math.min(255, r * k);
          d[i + 1] = Math.min(255, g * k);
          d[i + 2] = Math.min(255, b * k);
          d[i + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export class TileLayers {
  private ground: HTMLCanvasElement | null = null;
  private floors = new Map<string, HTMLCanvasElement>();
  constructor(readonly map: MapSnapshot) {}

  groundLayer(): HTMLCanvasElement {
    if (!this.ground) this.ground = paintTiles(this.map.tiles, this.map.width);
    return this.ground;
  }

  floorLayer(b: BuildingSnapshot, index: FloorIndex): HTMLCanvasElement | null {
    const key = `${b.id}:${index}`;
    let c = this.floors.get(key);
    if (!c) {
      const f = b.floors.find((fl) => fl.index === index);
      if (!f) return null;
      c = paintTiles(f.tiles, b.w);
      this.floors.set(key, c);
    }
    return c;
  }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

export function drawMap(ctx: CanvasRenderingContext2D, size: Size, view: View, layers: TileLayers, scene: Scene): { spots: HitSpot[]; buildings: BuildingSpot[] } {
  const { map, state } = scene;
  const spots: HitSpot[] = [];
  const bspots: BuildingSpot[] = [];
  const S = (x: number, z: number) => toScreen(view, size, x, z);
  const sc = view.scale;
  const t = scene.now / 1000;

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.imageSmoothingEnabled = false;

  // Ground.
  const [gx, gy] = S(0, 0);
  ctx.drawImage(layers.groundLayer(), gx, gy, map.width * sc, map.height * sc);

  // Buildings: the selected floor over a dimmed footprint; the floor below shows faintly.
  for (const b of map.buildings ?? []) {
    const sel = scene.selected[b.id] ?? defaultFloor(b);
    const [bx, by] = S(b.x, b.z);
    const bw = b.w * sc;
    const bh = b.h * sc;
    bspots.push({ id: b.id, x: bx, y: by, w: bw, h: bh });
    if (bx > size.w || by > size.h || bx + bw < 0 || by + bh < 0) continue;
    if (sel !== 0) {
      ctx.fillStyle = sel < 0 ? 'rgba(4,7,10,0.9)' : 'rgba(4,7,10,0.72)';
      ctx.fillRect(bx, by, bw, bh);
      const below = sel > 0 ? layers.floorLayer(b, sel - 1) : null;
      if (below) {
        ctx.globalAlpha = 0.22;
        ctx.drawImage(below, bx, by, bw, bh);
        ctx.globalAlpha = 1;
      }
    }
    const layer = layers.floorLayer(b, sel);
    if (layer) ctx.drawImage(layer, bx, by, bw, bh);
    const here = state.player.building === b.id;
    ctx.strokeStyle = here ? 'rgba(42,212,255,0.75)' : isOwned(state, b.id) ? 'rgba(42,212,255,0.35)' : 'rgba(255,165,58,0.35)';
    ctx.lineWidth = here ? 1.5 : 1;
    ctx.setLineDash(isOwned(state, b.id) ? [] : [4, 3]);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.setLineDash([]);
  }

  // Room and area labels once there's room for them.
  if (sc >= 3.2) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${sc >= 7 ? 10 : 9}px ui-monospace, Menlo, monospace`;
    for (const b of map.buildings ?? []) {
      const sel = scene.selected[b.id] ?? defaultFloor(b);
      const f = b.floors.find((fl) => fl.index === sel);
      for (const r of f?.rooms ?? []) drawRoomLabel(ctx, S, r, sc, size);
    }
    if (sc < 6) {
      ctx.fillStyle = 'rgba(211,221,230,0.28)';
      for (const r of map.rooms) {
        const [x, y] = S(r.x + r.w / 2, r.z + 2);
        if (x > -60 && x < size.w + 60 && y > -20 && y < size.h + 20) ctx.fillText(r.name.toUpperCase(), x, y);
      }
    }
  }

  const visible = (d: { building?: string | null; floor?: FloorIndex }) => onLayer(d.building, d.floor, scene.selected, map);

  // Light pools and camera cones (world space).
  for (const d of state.devices) {
    if (!visible(d)) continue;
    if (d.type === 'light' && d.state.on) {
      const [x, y] = S(d.position.x, d.position.z);
      const r = 5.5 * sc;
      if (x < -r || y < -r || x > size.w + r || y > size.h + r) continue;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(243,231,196,0.20)');
      grad.addColorStop(1, 'rgba(243,231,196,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const d of state.devices) {
    if (d.type !== 'camera' || d.facing === undefined || !visible(d)) continue;
    if (!isOwned(state, d.zone)) continue;
    drawCone(ctx, S, sc, d, d.id === scene.watching);
  }

  // Extraction.
  if (map.extraction) {
    const [x, y] = S(map.extraction.x, map.extraction.z);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    ctx.strokeStyle = C.safe;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.4 + 0.4 * pulse;
    ctx.beginPath();
    ctx.arc(x, y, 9 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.safe;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.fill();
    if (sc >= 2.2) label(ctx, 'EXFIL', x, y + 15, C.safe);
    spots.push({ target: { kind: 'extraction' }, x, y, r: 16 });
  }

  // Devices. Zoomed out to the whole estate, a locked network's devices would bury the map
  // (the estate has ~70 cameras), so the overview shows only what the phone controls.
  const overview = sc < OVERVIEW_SCALE;
  for (const d of state.devices) {
    if (!visible(d)) continue;
    const [x, y] = S(d.position.x, d.position.z);
    if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) continue;
    const owned = d.actions.length > 0 || isOwned(state, d.zone);
    if (overview && !owned && d.type !== 'charge') continue;
    drawDevice(ctx, d, x, y, owned, t, sc, d.id === scene.watching);
    spots.push({ target: { kind: 'device', id: d.id }, x, y, r: d.type === 'charge' ? 16 : 13 });
  }

  // Guards. Ones on another floor of a building show as small ghosts with their floor.
  for (const e of state.enemies) {
    const { position, facing } = scene.interp.enemy(e);
    const [x, y] = S(position.x, position.z);
    if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) continue;
    const building = buildingAtPoint(map, position.x, position.z);
    const onFloor = !building || (e.floor ?? 0) === (scene.selected[building.id] ?? defaultFloor(building));
    if (!onFloor) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = C.hostile;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '8px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(floorShort(e.floor ?? 0), x + 5, y);
      ctx.globalAlpha = 1;
      spots.push({ target: { kind: 'enemy', id: e.id }, x, y, r: 10 });
      continue;
    }
    drawEnemy(ctx, e, x, y, facing, state.time, t, sc);
    spots.push({ target: { kind: 'enemy', id: e.id }, x, y, r: 14 });
  }

  // The operative, always on top.
  {
    const p = state.player;
    const { position, facing } = scene.interp.player;
    const [x, y] = S(position.x, position.z);
    const building = buildingAtPoint(map, position.x, position.z);
    const offFloor = building && p.building === building.id && (p.floor ?? 0) !== (scene.selected[building.id] ?? defaultFloor(building));
    if (p.flashlight && !offFloor) {
      ctx.fillStyle = 'rgba(220,235,255,0.14)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, Math.max(26, 7 * sc), facing - 0.42, facing + 0.42);
      ctx.closePath();
      ctx.fill();
    }
    const halo = ctx.createRadialGradient(x, y, 0, x, y, 18);
    halo.addColorStop(0, 'rgba(42,212,255,0.35)');
    halo.addColorStop(1, 'rgba(42,212,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
    if (p.uplink) {
      const k = (t * 1.4) % 1;
      ctx.strokeStyle = `rgba(42,212,255,${1 - k})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 8 + k * 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    chevron(ctx, x, y, facing, 8.5, C.ghost, offFloor ? 'hollow' : 'solid');
    if (offFloor) label(ctx, `YOU ${floorShort(p.floor ?? 0)}`, x, y + 15, C.ghost);
    spots.push({ target: { kind: 'operative' }, x, y, r: 16 });
  }

  // Selection ring.
  if (scene.highlight) {
    const h = spots.find((s) => sameTarget(s.target, scene.highlight!));
    if (h) {
      ctx.strokeStyle = C.ghost;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r + 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (scene.highlight.kind === 'building') {
      const b = bspots.find((q) => q.id === (scene.highlight as { id: string }).id);
      if (b) {
        ctx.strokeStyle = C.ghost;
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
      }
    }
  }

  // Building names on top of everything.
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.font = '10px ui-monospace, Menlo, monospace';
  for (const b of map.buildings ?? []) {
    const spot = bspots.find((q) => q.id === b.id)!;
    if (spot.x > size.w || spot.y > size.h + 14 || spot.x + spot.w < 0 || spot.y + spot.h < 0) continue;
    const sel = scene.selected[b.id] ?? defaultFloor(b);
    const owned = isOwned(state, b.id);
    const text = `${b.name.toUpperCase()} · ${floorShort(sel)}${owned ? '' : ' · LOCKED'}`;
    const tw = ctx.measureText(text).width + 4;
    const want = { x: Math.max(2, Math.min(spot.x - 2, size.w - tw - 2)), y: Math.max(14, spot.y - 3) - 12, w: tw, h: 13 };
    const r = dodge(want, scene.reserved ?? [], size.w);
    ctx.fillStyle = 'rgba(4,7,10,0.75)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = owned ? C.ghost : C.amber;
    ctx.fillText(text, r.x + 2, r.y + 12);
  }

  return { spots, buildings: bspots };
}

function drawRoomLabel(
  ctx: CanvasRenderingContext2D,
  S: (x: number, z: number) => [number, number],
  r: { name: string; x: number; z: number; w: number; h: number },
  sc: number,
  size: Size,
) {
  if (r.w * sc < 34) return;
  const [x, y] = S(r.x + r.w / 2, r.z + r.h / 2);
  if (x < -40 || y < -10 || x > size.w + 40 || y > size.h + 10) return;
  ctx.fillStyle = 'rgba(211,221,230,0.42)';
  ctx.fillText(r.name.toUpperCase(), x, y);
}

function drawCone(ctx: CanvasRenderingContext2D, S: (x: number, z: number) => [number, number], sc: number, d: DeviceSnapshot, watched: boolean) {
  const [x, y] = S(d.position.x, d.position.z);
  const range = (d.range ?? 12) * sc;
  if (x < -range || y < -range || x > ctx.canvas.width + range || y > ctx.canvas.height + range) return;
  const fov = d.fov ?? 1.2;
  const a = d.facing ?? 0;
  const online = cameraOnline(d);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, range, a - fov / 2, a + fov / 2);
  ctx.closePath();
  if (watched) {
    ctx.fillStyle = 'rgba(42,212,255,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(42,212,255,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (online) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, range);
    grad.addColorStop(0, 'rgba(255,59,48,0.22)');
    grad.addColorStop(1, 'rgba(255,59,48,0.04)');
    ctx.fillStyle = grad;
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(42,212,255,0.35)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Below this many pixels per metre the map is an overview: smaller glyphs, locked devices hidden. */
export const OVERVIEW_SCALE = 2.6;

function drawDevice(ctx: CanvasRenderingContext2D, d: DeviceSnapshot, x: number, y: number, owned: boolean, t: number, sc: number, watched: boolean) {
  ctx.save();
  if (sc < OVERVIEW_SCALE && d.type !== 'charge') {
    ctx.translate(x, y);
    ctx.scale(0.65, 0.65);
    ctx.translate(-x, -y);
  }
  ctx.globalAlpha = owned ? 1 : 0.5;
  ctx.lineWidth = 1.5;
  switch (d.type) {
    case 'light': {
      const on = Boolean(d.state.on);
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      if (on) {
        ctx.fillStyle = C.light;
        ctx.fill();
      } else {
        ctx.strokeStyle = C.dim;
        ctx.stroke();
      }
      break;
    }
    case 'camera': {
      const online = cameraOnline(d);
      const col = online ? C.hostile : C.ghost;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(d.facing ?? 0);
      ctx.fillStyle = online ? col : C.bg;
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.rect(-6, -4, 8, 8);
      ctx.moveTo(2, -1.5);
      ctx.lineTo(7, -4);
      ctx.lineTo(7, 4);
      ctx.lineTo(2, 1.5);
      ctx.closePath();
      if (online) ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (watched) {
        ctx.strokeStyle = C.ghost;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
      const left = secondsLeft(d);
      if (!online && left > 0) label(ctx, `${left}s`, x, y - 12, C.ghost);
      break;
    }
    case 'door': {
      const locked = Boolean(d.state.locked);
      ctx.fillStyle = locked ? C.amber : C.bg;
      ctx.strokeStyle = locked ? C.amber : C.safe;
      ctx.beginPath();
      ctx.rect(x - 4.5, y - 4.5, 9, 9);
      if (locked) ctx.fill();
      ctx.stroke();
      if (locked) {
        ctx.fillStyle = C.bg;
        ctx.fillRect(x - 1, y - 2.5, 2, 5);
      }
      break;
    }
    case 'charge': {
      const kind = chargeKind(d);
      const col = kind === 'c4' ? C.hostile : kind === 'emp' ? C.ghost : C.amber;
      const k = (t * 1.1) % 1;
      ctx.strokeStyle = col;
      ctx.globalAlpha = (owned ? 1 : 0.5) * (1 - k);
      ctx.beginPath();
      ctx.arc(x, y, 8 + k * 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = owned ? 1 : 0.5;
      ctx.fillStyle = C.bg;
      ctx.strokeStyle = col;
      ctx.beginPath();
      if (kind === 'c4') ctx.rect(x - 8, y - 6, 16, 12);
      else ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = 'bold 8px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kind === 'c4' ? 'C4' : kind === 'emp' ? 'E' : 'N', x, y + 0.5);
      if (sc >= 4 && kind) label(ctx, kind === 'noise-maker' ? 'NOISE' : kind.toUpperCase(), x, y + 17, col);
      break;
    }
    default:
      ctx.fillStyle = C.dim;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
  }
  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: TrackedEnemy, x: number, y: number, facing: number, missionTime: number, t: number, sc: number) {
  const status = e.status ?? 'calm';
  const stale = e.confidence === 'stale';
  const age = Math.max(0, missionTime - e.lastSeenAt);
  ctx.save();
  if (stale) ctx.globalAlpha = Math.max(0.25, 1 - age / 25);
  if (status === 'dead' || status === 'down') {
    ctx.strokeStyle = status === 'dead' ? C.hostile : C.dim;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 4);
    ctx.lineTo(x + 4, y + 4);
    ctx.moveTo(x + 4, y - 4);
    ctx.lineTo(x - 4, y + 4);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const col = status === 'suspicious' || status === 'searching' ? C.amber : C.hostile;
  if (status === 'alert') {
    const k = (t * 1.8) % 1;
    ctx.strokeStyle = `rgba(255,59,48,${1 - k})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 7 + k * 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  chevron(ctx, x, y, facing, 7.5, col, stale ? 'dashed' : 'solid');
  if (e.tagged) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + 3, y - 11);
    ctx.lineTo(x, y - 8);
    ctx.lineTo(x - 3, y - 11);
    ctx.closePath();
    ctx.fill();
  }
  if (status === 'searching' || status === 'suspicious') {
    ctx.fillStyle = C.amber;
    ctx.font = 'bold 9px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x + 8, y - 7);
  }
  if (sc >= 5) label(ctx, guardLabel(e.id), x, y + 14, col);
  ctx.restore();
}

function chevron(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, size: number, col: string, mode: 'solid' | 'hollow' | 'dashed') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, size * 0.65);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.7, -size * 0.65);
  ctx.closePath();
  if (mode === 'solid') {
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = 'rgba(4,7,10,0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    if (mode === 'dashed') ctx.setLineDash([2, 2]);
    ctx.stroke();
  }
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, col: string) {
  ctx.font = '9px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 4;
  ctx.fillStyle = 'rgba(4,7,10,0.7)';
  ctx.fillRect(x - w / 2, y - 6, w, 12);
  ctx.fillStyle = col;
  ctx.fillText(text, x, y);
}

function buildingAtPoint(map: MapSnapshot, x: number, z: number): BuildingSnapshot | null {
  for (const b of map.buildings ?? []) if (x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.h) return b;
  return null;
}

export function sameTarget(a: MapTarget, b: MapTarget): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'device' || a.kind === 'enemy' || a.kind === 'building') return a.id === (b as { id: string }).id;
  return true;
}

/** Nearest tap target within its radius, else the building under the tap. */
export function pick(spots: HitSpot[], buildings: BuildingSpot[], x: number, y: number): MapTarget | null {
  let best: HitSpot | null = null;
  let bestD = Infinity;
  for (const s of spots) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= s.r + 6 && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  if (best) return best.target;
  for (const b of buildings) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return { kind: 'building', id: b.id };
  }
  return null;
}
