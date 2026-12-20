/**
 * Paints a mock camera frame (browser only): a small grid raycast in CCTV greens, with guards
 * as silhouettes, noise and scanlines, encoded as a JPEG data URL like the laptop sends.
 */
import { blocksSight, tileKind, type TileKind } from '../map/tiles';
import { castRay, CAM_HEIGHT, focal, HORIZON, projectFigure } from './feed';
import { rng } from './grid';
import type { FeedView } from './session';

const FLOOR_LUMA: Partial<Record<TileKind, number>> = {
  grass: 58,
  ground: 92,
  path: 82,
  water: 34,
  deck: 96,
  floor: 104,
  doorway: 104,
  terrace: 90,
  stairs: 118,
  crawl: 66,
  climb: 120,
  ladder: 92,
  exit: 110,
  void: 10,
};
const WALL_LUMA: Partial<Record<TileKind, number>> = {
  wall: 172,
  tall: 140,
  tree: 70,
  low: 132,
  hedge: 84,
  door: 156,
  window: 190,
  fence: 150,
};
/** Lift the shadows like a cheap night-vision CCTV sensor. */
const CURVE = Array.from({ length: 256 }, (_, i) => Math.round(255 * Math.pow(i / 255, 0.72)));

let canvas: HTMLCanvasElement | null = null;
let vignette: Float32Array | null = null;

export function paintFeed(v: FeedView): string {
  const W = v.width;
  const H = v.height;
  if (!canvas) canvas = document.createElement('canvas');
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
    vignette = null;
  }
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const px = img.data;
  const cam = v.camera;
  const f = focal(W, cam.fov);
  const hy = H * HORIZON;
  const L = v.light;
  const maxD = cam.range * 1.8;
  const fog = (d: number) => Math.max(0.22, Math.min(1, 1 - d / (maxD * 1.25)));

  const put = (x: number, y: number, lum: number) => {
    const i = (y * W + x) * 4;
    const l = CURVE[Math.max(0, Math.min(255, Math.round(lum)))];
    px[i] = l * 0.8;
    px[i + 1] = l;
    px[i + 2] = l * 0.86;
    px[i + 3] = 255;
  };

  // Sky or ceiling.
  for (let y = 0; y < Math.ceil(hy); y++) {
    const lum = v.indoor ? 22 + 14 * L : 14 + (y / hy) * 16;
    for (let x = 0; x < W; x++) put(x, y, lum);
  }

  // Floor, cast in 2×2 blocks.
  for (let y = Math.ceil(hy); y < H; y += 2) {
    const perp = (CAM_HEIGHT * f) / Math.max(0.5, y + 1 - hy);
    for (let x = 0; x < W; x += 2) {
      let lum = 6;
      if (perp < maxD) {
        const rel = Math.atan((x + 1 - W / 2) / f);
        const d = perp / Math.cos(rel);
        const a = cam.facing + rel;
        const wx = cam.x + Math.cos(a) * d;
        const wz = cam.z + Math.sin(a) * d;
        const kind = tileKind(v.get(Math.floor(wx), Math.floor(wz)));
        lum = (FLOOR_LUMA[kind] ?? 70) * fog(d) * (0.55 + 0.45 * L);
        if (kind === 'stairs' && wz - Math.floor(wz) < 0.5) lum *= 0.7;
        if ((kind === 'floor' || kind === 'deck') && (Math.abs(wx % 2) < 0.06 || Math.abs(wz % 2) < 0.06)) lum *= 0.82;
      }
      put(x, y, lum);
      if (x + 1 < W) put(x + 1, y, lum);
      if (y + 1 < H) {
        put(x, y + 1, lum);
        if (x + 1 < W) put(x + 1, y + 1, lum);
      }
    }
  }

  // Walls and props, far to near, per column. zbuf keeps the nearest opaque distance.
  const zbuf = new Float32Array(W).fill(Infinity);
  for (let col = 0; col < W; col++) {
    const rel = Math.atan((col + 0.5 - W / 2) / f);
    const hits = castRay(v.get, cam.x, cam.z, cam.facing + rel, maxD);
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      const kind = tileKind(h.ch);
      const perp = Math.max(0.25, h.dist * Math.cos(rel));
      const height = v.heightOf(h.ch, h.tx, h.tz);
      const top = Math.max(0, Math.floor(hy - ((height - CAM_HEIGHT) * f) / perp));
      const bottom = Math.min(H, Math.ceil(hy + (CAM_HEIGHT * f) / perp));
      const base = (WALL_LUMA[kind] ?? 96) * (h.side ? 0.76 : 1) * fog(h.dist) * (0.5 + 0.5 * L);
      if (kind === 'fence' && col % 3 !== 0) {
        // Bars and railings: thin uprights plus a top rail.
        const railY = top;
        for (let y = railY; y < Math.min(bottom, railY + 2); y++) put(col, y, base);
        continue;
      }
      for (let y = top; y < bottom; y++) {
        let lum = base;
        if (kind === 'window') {
          const worldY = CAM_HEIGHT - ((y - hy) * perp) / f;
          if (worldY > 0.9 && worldY < 2.5) lum = base * 0.45;
        }
        if (kind === 'tree') lum *= 0.85 + 0.3 * (((col * 7 + y * 13) % 11) / 11);
        put(col, y, lum);
      }
      if (blocksSight(kind)) zbuf[col] = perp;
    }
  }

  // Figures: guards and the operative, occluded by walls.
  const figures = [...v.figures].sort((a, b) => Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const fig of figures) {
    const p = projectFigure(cam, fig.x, fig.z, W, H, fig.down ? 0.45 : 1.8);
    if (!p) continue;
    const [u, vv, bw, bh] = p.box;
    const x0 = Math.floor(u * W);
    const y0 = Math.floor(vv * H);
    const w = Math.max(2, Math.round(bw * W));
    const h = Math.max(3, Math.round(bh * H));
    const lum = (fig.kind === 'operative' ? 190 : 225) * (0.75 + 0.25 * L);
    for (let x = x0; x < x0 + w && x < W; x++) {
      if (x < 0 || p.perp >= zbuf[x]) continue;
      const fx = (x - x0) / w;
      for (let y = y0; y < y0 + h && y < H; y++) {
        if (y < 0) continue;
        const fy = (y - y0) / h;
        if (fig.down) {
          if (fy > 0.3) put(x, y, lum * 0.7);
          continue;
        }
        const head = fy < 0.17 && Math.abs(fx - 0.5) < 0.2;
        const body = fy >= 0.17 && fy < 0.6 && Math.abs(fx - 0.5) < 0.42;
        const legs = fy >= 0.6 && (Math.abs(fx - 0.3) < 0.14 || Math.abs(fx - 0.7) < 0.14);
        if (head || body || legs) put(x, y, fy < 0.17 ? lum * 1.05 : lum * (0.85 - fy * 0.25));
      }
    }
  }

  // Noise, scanlines, vignette.
  const r = rng(v.seed * 2654435761);
  if (!vignette) vignette = makeVignette(W, H);
  for (let y = 0; y < H; y++) {
    const scan = y % 3 === 0 ? 0.82 : 1;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const k = scan * vignette[y * W + x];
      px[i] *= k;
      px[i + 1] *= k;
      px[i + 2] *= k;
    }
  }
  for (let n = 0; n < 1400; n++) {
    const i = (Math.floor(r() * H) * W + Math.floor(r() * W)) * 4;
    const d = (r() - 0.5) * 70;
    px[i] += d;
    px[i + 1] += d;
    px[i + 2] += d;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.6);
}

function makeVignette(W: number, H: number): Float32Array {
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x / W - 0.5) * 1.6;
      const dy = (y / H - 0.5) * 1.6;
      out[y * W + x] = Math.max(0.35, 1 - (dx * dx + dy * dy) * 0.55);
    }
  }
  return out;
}
