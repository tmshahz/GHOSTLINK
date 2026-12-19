/**
 * Palette, shared materials and small procedural textures (no image files).
 * Brief §5.3: charcoal, concrete gray, desaturated blue, dirty green, near-black;
 * accents: red = hostile/alarm, cyan = Ghostlink, amber = unstable, green = safe (sparingly).
 */
import * as THREE from 'three';

export const PALETTE = {
  void: 0x05070a,
  fog: 0x0b1016,
  asphalt: 0x262a2f,
  concrete: 0x2c3137,
  wallOuter: 0x3a4047,
  wallInner: 0x343a40,
  metalDark: 0x23282e,
  steel: 0x4a535c,
  crate: 0x37412f,
  desk: 0x2a2f35,
  rack: 0x121519,
  truck: 0x2b3137,
  uniform: 0x4b525a,
  operative: 0x1f252c,
  ghost: 0x2ad4ff,
  hostile: 0xff3b30,
  amber: 0xffa53a,
  safe: 0x37d67a,
  markings: 0x7c6a3a,
};

const texCache = new Map<string, THREE.Texture>();

/** Grainy noise texture with optional stains, for concrete/asphalt grime. */
export function noiseTexture(key: string, opts: { base: number; variance: number; stains?: number; size?: number; repeat?: number }): THREE.Texture {
  const cached = texCache.get(key);
  if (cached) return cached;
  const size = opts.size ?? 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const base = new THREE.Color(opts.base);
  let seed = hash(key);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < size * size; i++) {
    const n = (rnd() - 0.5) * opts.variance;
    img.data[i * 4] = clamp255((base.r + n) * 255);
    img.data[i * 4 + 1] = clamp255((base.g + n) * 255);
    img.data[i * 4 + 2] = clamp255((base.b + n) * 255);
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let s = 0; s < (opts.stains ?? 0); s++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 10 + rnd() * size * 0.25;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(0,0,0,${0.12 + rnd() * 0.15})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/** Chain-link fence pattern with transparency. */
export function chainLinkTexture(): THREE.Texture {
  const cached = texCache.get('chain');
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(150,160,170,0.9)';
  g.lineWidth = 2;
  for (let i = -64; i < 128; i += 16) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 64, 64);
    g.stroke();
    g.beginPath();
    g.moveTo(i + 64, 0);
    g.lineTo(i, 64);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set('chain', tex);
  return tex;
}

/** Soft radial blob for mist sprites and light pools. */
export function softBlobTexture(): THREE.Texture {
  const cached = texCache.get('blob');
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  texCache.set('blob', tex);
  return tex;
}

/** Vertical gradient for fake light cones (bright at the top, fading down). */
export function coneGradientTexture(): THREE.Texture {
  const cached = texCache.get('cone');
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  texCache.set('cone', tex);
  return tex;
}

export function std(color: number, roughness = 0.85, metalness = 0.05, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export function emissive(color: number, intensity = 1.5) {
  return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity, roughness: 0.6 });
}

function clamp255(v: number) {
  return Math.max(0, Math.min(255, v));
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
