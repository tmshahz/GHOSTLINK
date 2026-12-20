/**
 * Procedural canvas textures. In node (vitest) there is no document, so callers
 * fall back to untextured materials.
 */
import * as THREE from 'three';
import { texture } from './cache';

function canCanvas(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function canvas(size: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (!canCanvas()) return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  return { c, g };
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function finish(c: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function noiseFill(
  g: CanvasRenderingContext2D,
  size: number,
  base: number,
  variance: number,
  seedKey: string,
) {
  const img = g.createImageData(size, size);
  const col = new THREE.Color(base);
  let seed = hash(seedKey);
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < size * size; i++) {
    const n = (rnd() - 0.5) * variance;
    img.data[i * 4] = clamp((col.r + n) * 255);
    img.data[i * 4 + 1] = clamp((col.g + n) * 255);
    img.data[i * 4 + 2] = clamp((col.b + n) * 255);
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return rnd;
}

function clamp(v: number) {
  return Math.max(0, Math.min(255, v));
}

export function fabricTexture(key: string, base: number): THREE.Texture | null {
  return texture(`fab:${key}`, () => {
    const made = canvas(128);
    if (!made) return null;
    const { c, g } = made;
    const rnd = noiseFill(g, 128, base, 0.07, key);
    g.strokeStyle = 'rgba(0,0,0,0.08)';
    g.lineWidth = 1;
    for (let y = 0; y < 128; y += 3) {
      g.beginPath();
      g.moveTo(0, y + rnd());
      g.lineTo(128, y);
      g.stroke();
    }
    return finish(c, 2);
  });
}

export function metalTexture(key: string, base: number): THREE.Texture | null {
  return texture(`met:${key}`, () => {
    const made = canvas(128);
    if (!made) return null;
    const { c, g } = made;
    const rnd = noiseFill(g, 128, base, 0.05, key);
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.moveTo(rnd() * 128, rnd() * 128);
      g.lineTo(rnd() * 128, rnd() * 128);
      g.stroke();
    }
    return finish(c, 1);
  });
}

export function woodTexture(key: string, base: number): THREE.Texture | null {
  return texture(`wd:${key}`, () => {
    const made = canvas(128);
    if (!made) return null;
    const { c, g } = made;
    noiseFill(g, 128, base, 0.06, key);
    g.strokeStyle = 'rgba(20,12,6,0.18)';
    for (let x = 4; x < 128; x += 10) {
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 4, 40, x - 3, 80, x + 2, 128);
      g.stroke();
    }
    return finish(c, 1);
  });
}

export function concreteTexture(key: string, base: number): THREE.Texture | null {
  return texture(`cn:${key}`, () => {
    const made = canvas(128);
    if (!made) return null;
    const { c, g } = made;
    const rnd = noiseFill(g, 128, base, 0.08, key);
    for (let s = 0; s < 8; s++) {
      const x = rnd() * 128;
      const y = rnd() * 128;
      const r = 8 + rnd() * 28;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(0,0,0,${0.1 + rnd() * 0.12})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return finish(c, 1);
  });
}

export function chainTexture(): THREE.Texture | null {
  return texture('chain', () => {
    const made = canvas(64);
    if (!made) return null;
    const { c, g } = made;
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(170,180,190,0.95)';
    g.lineWidth = 2;
    for (let i = -64; i < 128; i += 12) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 64, 64);
      g.stroke();
      g.beginPath();
      g.moveTo(i + 64, 0);
      g.lineTo(i, 64);
      g.stroke();
    }
    const tex = finish(c, 4);
    tex.premultiplyAlpha = false;
    return tex;
  });
}

export function stripeTexture(key: string, a: number, b: number): THREE.Texture | null {
  return texture(`st:${key}`, () => {
    const made = canvas(64);
    if (!made) return null;
    const { c, g } = made;
    const ca = new THREE.Color(a);
    const cb = new THREE.Color(b);
    g.fillStyle = `#${ca.getHexString()}`;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = `#${cb.getHexString()}`;
    for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 8);
    return finish(c, 1);
  });
}

export function applyMap(mat: THREE.MeshStandardMaterial, map: THREE.Texture | null) {
  if (map && !mat.map) {
    mat.map = map;
    mat.needsUpdate = true;
  }
}
