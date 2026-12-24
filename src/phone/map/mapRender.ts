/**
 * Canvas drawing for the phone map. Tiles are pre-rendered once per floor into small offscreen
 * canvases (4 px per tile) and scaled; markers are drawn in screen space so they stay readable and
 * tappable at every zoom. Zooming out drops detail instead of shrinking it. drawMap returns the
 * tap targets it drew.
 */
import type { BuildingSnapshot, CompanionSnapshot, DeviceSnapshot, FloorIndex, MapSnapshot, TrackedEnemy, Vec2 } from '../../shared/events';
import { buildingAt, cameraOnline, chargeKind, defaultFloor, floorShort, isOwned, onLayer, secondsLeft } from '../model';
import type { BuildingSpot, HitSpot, MapTarget } from './pick';
import { sameTarget } from './pick';
import { TILE_COLOR, tileKind } from './tiles';
import { toScreen, type Size, type View } from './viewport';

const TILE_PX = 4;

const C = {
  ink: '#0b0d11',
  stone: '#c9b79c',
  dim: '#8f8675',
  cyan: '#22d0da',
  amber: '#d2954b',
  red: '#e5383b',
  green: '#57b87f',
  lamp: '#f0dfb8',
};
const CONDENSED = "'Avenir Next Condensed', 'Roboto Condensed', 'sans-serif-condensed', 'Arial Narrow', sans-serif";

/** Below FAR only people, charges, buildings and the way out. Between the two: smaller icons, no names. */
export const FAR = 2.6;
export const NEAR = 4.5;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Scene {
  map: MapSnapshot;
  state: CompanionSnapshot;
  floors: Record<string, FloorIndex>;
  watching: string | null;
  highlight: MapTarget | null;
  /** Where the guards last saw the operative, with its fade. */
  ghost: { position: Vec2; floor: FloorIndex; alpha: number } | null;
  /** Pixels at the bottom hidden by the feed: the map centres in what is left. */
  inset: number;
  /** ms, for pulses. 0 when the phone asks for reduced motion. */
  now: number;
  player: { position: Vec2; facing: number };
  enemy: (e: TrackedEnemy) => { position: Vec2; facing: number };
  /** Screen rects covered by buttons: building names keep out of them. */
  reserved: Rect[];
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Nudge a label out of any reserved rect: beside it if there is room, else below it. */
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

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Paint ASCII rows into a canvas at TILE_PX per tile. Void stays transparent. */
function paintTiles(rows: string[], width: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width * TILE_PX);
  canvas.height = Math.max(1, rows.length * TILE_PX);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(canvas.width, canvas.height);
  const d = img.data;
  const W = canvas.width;
  const colors = new Map<string, [number, number, number]>();
  for (let z = 0; z < rows.length; z++) {
    for (let x = 0; x < width; x++) {
      const kind = tileKind(rows[z][x] ?? ' ');
      const hex = TILE_COLOR[kind];
      if (!hex) continue;
      let col = colors.get(hex);
      if (!col) colors.set(hex, (col = rgb(hex)));
      for (let py = 0; py < TILE_PX; py++) {
        for (let px = 0; px < TILE_PX; px++) {
          let k = 1;
          if (kind === 'stairs' && py % 2 === 1) k = 0.65;
          else if (kind === 'crawl' && (px + py) % 2 === 1) k = 0.6;
          else if (kind === 'climb' && (px === py || px === TILE_PX - 1 - py)) k = 1.8;
          else if (kind === 'ladder' && (px === 0 || px === TILE_PX - 1 || py === 1)) k = 1.6;
          const i = ((z * TILE_PX + py) * W + x * TILE_PX + px) * 4;
          for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.min(255, col[ch] * k);
          d[i + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export class TileLayers {
  private painted = new Map<string, HTMLCanvasElement>();
  constructor(readonly map: MapSnapshot) {}

  ground(): HTMLCanvasElement {
    return this.layer('ground', this.map.tiles, this.map.width);
  }

  floor(b: BuildingSnapshot, index: FloorIndex): HTMLCanvasElement | null {
    const f = b.floors.find((fl) => fl.index === index);
    return f ? this.layer(`${b.id}:${index}`, f.tiles, b.w) : null;
  }

  private layer(key: string, rows: string[], width: number): HTMLCanvasElement {
    let c = this.painted.get(key);
    if (!c) this.painted.set(key, (c = paintTiles(rows, width)));
    return c;
  }
}

const layerCache = new WeakMap<MapSnapshot, TileLayers>();

/** Painted once per map, so coming back to the map is instant. */
export function layersFor(map: MapSnapshot): TileLayers {
  let l = layerCache.get(map);
  if (!l) layerCache.set(map, (l = new TileLayers(map)));
  return l;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

export function drawMap(ctx: CanvasRenderingContext2D, size: Size, view: View, layers: TileLayers, scene: Scene): { spots: HitSpot[]; buildings: BuildingSpot[] } {
  const { map, state } = scene;
  const spots: HitSpot[] = [];
  const buildings: BuildingSpot[] = [];
  const port: Size = { w: size.w, h: size.h - scene.inset };
  const S = (p: Vec2) => toScreen(view, port, p.x, p.z);
  const onScreen = (x: number, y: number, pad = 24) => x > -pad && y > -pad && x < size.w + pad && y < port.h + pad;
  const sc = view.scale;
  const t = scene.now / 1000;
  const floorOf = (b: BuildingSnapshot) => scene.floors[b.id] ?? defaultFloor(b);
  /** The floor something is on if that is not the one shown, else null. */
  const elsewhere = (p: Vec2, floor: FloorIndex | undefined): FloorIndex | null => {
    const b = buildingAt(map, p.x, p.z);
    return b && (floor ?? 0) !== floorOf(b) ? (floor ?? 0) : null;
  };

  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.imageSmoothingEnabled = false;
  const [gx, gy] = S({ x: 0, z: 0 });
  ctx.drawImage(layers.ground(), gx, gy, map.width * sc, map.height * sc);

  // Buildings: the shown floor, with the one below it faintly for orientation.
  for (const b of map.buildings ?? []) {
    const shown = floorOf(b);
    const [x, y] = S(b);
    const w = b.w * sc;
    const h = b.h * sc;
    buildings.push({ id: b.id, x, y, w, h });
    if (x > size.w || y > size.h || x + w < 0 || y + h < 0) continue;
    if (shown !== 0) {
      ctx.fillStyle = shown < 0 ? 'rgba(11,13,17,0.92)' : 'rgba(11,13,17,0.76)';
      ctx.fillRect(x, y, w, h);
      const below = shown > 0 ? layers.floor(b, shown - 1) : null;
      if (below) {
        ctx.globalAlpha = 0.2;
        ctx.drawImage(below, x, y, w, h);
        ctx.globalAlpha = 1;
      }
    }
    const layer = layers.floor(b, shown);
    if (layer) ctx.drawImage(layer, x, y, w, h);
    const owned = isOwned(state, b.id);
    ctx.strokeStyle = owned ? C.cyan : C.dim;
    ctx.globalAlpha = state.player.building === b.id ? 0.9 : 0.5;
    ctx.lineWidth = 1;
    ctx.setLineDash(owned ? [] : [5, 4]);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  if (sc >= NEAR) {
    ctx.fillStyle = 'rgba(201,183,156,0.5)';
    ctx.font = `600 12px ${CONDENSED}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rooms = [...(map.buildings ?? []).flatMap((b) => b.floors.find((f) => f.index === floorOf(b))?.rooms ?? []), ...map.rooms];
    for (const r of rooms) {
      const [x, y] = S({ x: r.x + r.w / 2, z: r.z + r.h / 2 });
      const text = r.name.toUpperCase();
      if (onScreen(x, y, 40) && r.w * sc > ctx.measureText(text).width + 8) ctx.fillText(text, x, y);
    }
  }

  const shown = state.devices.filter((d) => onLayer(d.building, d.floor, scene.floors, map));

  // What cameras can see: amber where you'd be spotted, cyan for the one you are watching.
  for (const d of shown) {
    const watched = d.id === scene.watching;
    if (d.type === 'light' && d.state.on && sc >= FAR) {
      const [x, y] = S(d.position);
      ctx.fillStyle = 'rgba(240,223,184,0.08)';
      disc(ctx, x, y, 5.5 * sc);
      ctx.fill();
    }
    if (d.type === 'camera' && d.facing !== undefined && isOwned(state, d.zone) && (sc >= FAR || watched)) cone(ctx, S(d.position), sc, d, watched);
  }

  if (map.extraction) {
    const [x, y] = S(map.extraction);
    if (onScreen(x, y)) {
      ctx.strokeStyle = C.green;
      ctx.lineWidth = 2.5;
      diamond(ctx, x, y, 11);
      ctx.stroke();
      ctx.fillStyle = C.green;
      diamond(ctx, x, y, 4.5);
      ctx.fill();
      label(ctx, 'WAY OUT', x, y + 22, C.green);
      spots.push({ target: { kind: 'extraction' }, x, y });
    }
  }

  for (const d of shown) {
    const watched = d.id === scene.watching;
    const owned = d.type === 'charge' || isOwned(state, d.zone);
    if (d.type !== 'charge' && !watched && (sc < FAR || (!owned && sc < NEAR))) continue;
    const [x, y] = S(d.position);
    if (!onScreen(x, y)) continue;
    ctx.save();
    ctx.translate(x, y);
    if (d.type === 'charge') drawCharge(ctx, d, t);
    else {
      const k = sc >= NEAR || watched ? 1 : 0.7;
      ctx.scale(k, k);
      if (!owned) ctx.globalAlpha = 0.45;
      drawDevice(ctx, d, owned, watched);
    }
    ctx.restore();
    if (d.type === 'camera' && !cameraOnline(d) && owned) label(ctx, secondsLeft(d) > 0 ? `OFF ${secondsLeft(d)}` : 'OFF', x, y - 22, C.cyan);
    spots.push({ target: { kind: 'device', id: d.id }, x, y });
  }

  if (scene.ghost) {
    const [x, y] = S(scene.ghost.position);
    if (onScreen(x, y)) {
      ctx.globalAlpha = scene.ghost.alpha;
      figure(ctx, x, y, t);
      const other = elsewhere(scene.ghost.position, scene.ghost.floor);
      label(ctx, `THEY LAST SAW YOU HERE${other === null ? '' : ` · ${floorShort(other)}`}`, Math.max(76, Math.min(size.w - 76, x)), y + 27, C.amber);
      ctx.globalAlpha = 1;
    }
    if (scene.ghost.alpha === 1) spots.push({ target: { kind: 'ghost' }, x, y });
  }

  for (const e of state.enemies) {
    const { position, facing } = scene.enemy(e);
    const [x, y] = S(position);
    if (!onScreen(x, y)) continue;
    drawEnemy(ctx, e, x, y, facing, state.time, t, elsewhere(position, e.floor));
    spots.push({ target: { kind: 'enemy', id: e.id }, x, y });
  }

  // The operative, always on top.
  {
    const { position, facing } = scene.player;
    const [x, y] = S(position);
    const other = elsewhere(position, state.player.floor);
    if (state.player.flashlight && other === null) {
      ctx.fillStyle = 'rgba(240,223,184,0.16)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, Math.max(30, 7 * sc), facing - 0.42, facing + 0.42);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(34,208,218,0.5)';
    ctx.lineWidth = 1.5;
    disc(ctx, x, y, 19 + (scene.now ? 2 * Math.sin(t * 3) : 0));
    ctx.stroke();
    chevron(ctx, x, y, facing, 13, C.cyan, other === null);
    if (other !== null) label(ctx, `YOU · ${floorShort(other)}`, x, y + 27, C.cyan);
  }

  const marked = scene.highlight && spots.find((s) => sameTarget(s.target, scene.highlight!));
  if (marked) corners(ctx, marked.x, marked.y, 21);

  // Building names on top of everything.
  ctx.font = `700 13px ${CONDENSED}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const b of map.buildings ?? []) {
    const at = buildings.find((q) => q.id === b.id)!;
    if (at.x > size.w - 30 || at.y > port.h || at.x + at.w < 30 || at.y + at.h < 30) continue;
    const owned = isOwned(state, b.id);
    const text = `${b.name.toUpperCase()} · ${floorShort(floorOf(b))}${owned ? '' : ' · LOCKED'}`;
    const w = ctx.measureText(text).width + 12;
    const r = dodge({ x: Math.max(4, Math.min(at.x, size.w - w - 4)), y: Math.max(4, at.y - 21), w, h: 19 }, scene.reserved, size.w);
    ctx.fillStyle = 'rgba(11,13,17,0.85)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = owned ? C.cyan : C.stone;
    ctx.fillText(text, r.x + 6, r.y + 10);
  }

  return { spots, buildings };
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

function cone(ctx: CanvasRenderingContext2D, [x, y]: [number, number], sc: number, d: DeviceSnapshot, watched: boolean) {
  const range = (d.range ?? 12) * sc;
  const half = (d.fov ?? 1.2) / 2;
  const a = d.facing ?? 0;
  const online = cameraOnline(d);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, range, a - half, a + half);
  ctx.closePath();
  if (online) {
    ctx.fillStyle = watched ? 'rgba(34,208,218,0.16)' : 'rgba(210,149,75,0.12)';
    ctx.fill();
  }
  ctx.strokeStyle = watched || !online ? 'rgba(34,208,218,0.55)' : 'rgba(210,149,75,0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash(online ? [] : [3, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Drawn around the origin, about 24 px wide. */
function drawDevice(ctx: CanvasRenderingContext2D, d: DeviceSnapshot, owned: boolean, watched: boolean) {
  const mine = owned ? C.cyan : C.stone;
  ctx.lineWidth = 2;
  ctx.fillStyle = C.ink;
  if (d.type === 'light') {
    const on = Boolean(d.state.on);
    disc(ctx, 0, 0, 9);
    ctx.fillStyle = on ? C.lamp : C.ink;
    ctx.fill();
    ctx.strokeStyle = on ? C.ink : C.dim;
    ctx.stroke();
    if (!on) line(ctx, -6, 6, 6, -6);
    return;
  }
  if (d.type === 'camera') {
    const online = cameraOnline(d);
    ctx.save();
    ctx.rotate(d.facing ?? 0);
    ctx.beginPath();
    ctx.rect(-11, -7, 14, 14);
    ctx.moveTo(4, -3);
    ctx.lineTo(12, -7);
    ctx.lineTo(12, 7);
    ctx.lineTo(4, 3);
    ctx.closePath();
    ctx.fillStyle = online ? mine : C.ink;
    ctx.fill();
    ctx.strokeStyle = online ? C.ink : mine;
    ctx.stroke();
    ctx.restore();
    if (watched) corners(ctx, 0, 0, 18);
    return;
  }
  if (d.type === 'door') {
    const locked = Boolean(d.state.locked);
    ctx.fillStyle = locked ? mine : C.ink;
    ctx.fillRect(-9, -4, 18, 13);
    ctx.strokeStyle = mine;
    ctx.strokeRect(-9, -4, 18, 13);
    // The shackle: closed when locked, swung open when not.
    ctx.beginPath();
    ctx.arc(locked ? 0 : 5, -5, 5, Math.PI, locked ? 0 : -0.4);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = C.dim;
  disc(ctx, 0, 0, 4);
  ctx.fill();
}

function drawCharge(ctx: CanvasRenderingContext2D, d: DeviceSnapshot, t: number) {
  const kind = chargeKind(d);
  const col = kind === 'c4' ? C.red : kind === 'emp' ? C.cyan : C.amber;
  const k = (t * 0.9) % 1;
  if (t) {
    ctx.strokeStyle = col;
    ctx.globalAlpha = 1 - k;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-14 - k * 10, -14 - k * 10, 28 + k * 20, 28 + k * 20);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = col;
  ctx.fillRect(-14, -10, 28, 20);
  ctx.fillStyle = C.ink;
  ctx.font = `700 14px ${CONDENSED}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'c4' ? 'C4' : kind === 'emp' ? 'EMP' : 'NOISE', 0, 1, 25);
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: TrackedEnemy, x: number, y: number, facing: number, time: number, t: number, other: FloorIndex | null) {
  const status = e.status ?? 'calm';
  const stale = e.confidence === 'stale';
  ctx.save();
  if (stale) ctx.globalAlpha = Math.max(0.35, 1 - Math.max(0, time - e.lastSeenAt) / 25);
  if (other !== null) ctx.globalAlpha *= 0.55;
  if (status === 'dead' || status === 'down') {
    ctx.strokeStyle = C.dim;
    ctx.lineWidth = 3;
    line(ctx, x - 6, y - 6, x + 6, y + 6);
    line(ctx, x + 6, y - 6, x - 6, y + 6);
    ctx.restore();
    return;
  }
  const wary = status === 'suspicious' || status === 'searching';
  const col = wary ? C.amber : C.red;
  if (status === 'alert' && t) {
    const k = (t * 1.6) % 1;
    ctx.save();
    ctx.globalAlpha *= 1 - k;
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 2;
    disc(ctx, x, y, 12 + k * 16);
    ctx.stroke();
    ctx.restore();
  }
  chevron(ctx, x, y, facing, 11, col, !stale);
  if (e.tagged) {
    ctx.fillStyle = col;
    diamond(ctx, x, y - 19, 4.5);
    ctx.fill();
  }
  const mark = `${wary ? '?' : status === 'alert' ? '!' : ''}${other === null ? '' : ` ${floorShort(other)}`}`.trim();
  if (mark) label(ctx, mark, x + 18, y - 10, col);
  ctx.restore();
}

/** The outline of a man in a long coat and a cap: where the guards think you are. */
function figure(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = C.amber;
  ctx.fillStyle = 'rgba(11,13,17,0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.lineDashOffset = -t * 6;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(-10, -3);
  ctx.lineTo(-11, 15);
  ctx.lineTo(11, 15);
  ctx.lineTo(10, -3);
  ctx.lineTo(4, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  disc(ctx, 0, -12, 4.5);
  ctx.fill();
  ctx.stroke();
  line(ctx, -7, -16, 7, -16);
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** Four corner brackets around whatever is selected. */
function corners(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.strokeStyle = C.stone;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.moveTo(x + sx * r, y + sy * (r - 8));
    ctx.lineTo(x + sx * r, y + sy * r);
    ctx.lineTo(x + sx * (r - 8), y + sy * r);
  }
  ctx.stroke();
}

function chevron(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, size: number, col: string, solid: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.75, size * 0.72);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.75, -size * 0.72);
  ctx.closePath();
  ctx.fillStyle = solid ? col : C.ink;
  ctx.fill();
  ctx.strokeStyle = solid ? C.ink : col;
  ctx.lineWidth = solid ? 1.5 : 2;
  ctx.stroke();
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, col: string) {
  ctx.font = `700 12px ${CONDENSED}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = 'rgba(11,13,17,0.85)';
  ctx.fillRect(x - w / 2, y - 8, w, 16);
  ctx.fillStyle = col;
  ctx.fillText(text, x, y + 0.5);
}
