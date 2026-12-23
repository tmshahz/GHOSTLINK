/**
 * Shared geometries, materials and small helpers for the model kit.
 * Everything here is cached so ~30 guards and hundreds of props stay cheap.
 * Callers must not dispose cached resources; use disposeOwned() / disposeModelCache().
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PALETTE = {
  void: 0x05070a,
  fog: 0x0b1016,
  ghost: 0x2ad4ff,
  hostile: 0xff3b30,
  amber: 0xffa53a,
  safe: 0x37d67a,
  skin: 0xc4a07a,
  skinTired: 0xa88870,
  operative: 0x2a333c,
  operativeCloth: 0x3a4550,
  guard: 0x6d7884,
  guardDark: 0x3e4854,
  heavy: 0x4a5560,
  colonel: 0x4a5640,
  prisoner: 0x8a7360,
  metal: 0x6a7580,
  metalDark: 0x3a4450,
  wood: 0x6a5340,
  crate: 0x5a684c,
  concrete: 0x5a626c,
  rubber: 0x2a2e32,
  glass: 0x8aa4b4,
  foliage: 0x3d5438,
  water: 0x243848,
} as const;

const geos = new Map<string, THREE.BufferGeometry>();
const mats = new Map<string, THREE.Material>();
const texs = new Map<string, THREE.Texture>();
const cachedGeos = new Set<THREE.BufferGeometry>();
const cachedMats = new Set<THREE.Material>();

export function boxGeo(): THREE.BufferGeometry {
  return geo('box', () => new THREE.BoxGeometry(1, 1, 1));
}
export function cylGeo(seg = 8): THREE.BufferGeometry {
  return geo(`cyl${seg}`, () => new THREE.CylinderGeometry(0.5, 0.5, 1, seg, 1, false));
}
export function taperGeo(top = 0.5, bot = 0.38, seg = 8): THREE.BufferGeometry {
  return geo(`taper:${top}:${bot}:${seg}`, () => new THREE.CylinderGeometry(top, bot, 1, seg, 1, false));
}
export function coneGeo(seg = 8): THREE.BufferGeometry {
  return geo(`cone${seg}`, () => new THREE.ConeGeometry(0.5, 1, seg, 1, false));
}
export function sphGeo(w = 8, h = 6): THREE.BufferGeometry {
  return geo(`sph${w}x${h}`, () => new THREE.SphereGeometry(0.5, w, h));
}
export function capGeo(seg = 6): THREE.BufferGeometry {
  return geo(`cap${seg}`, () => new THREE.CapsuleGeometry(0.5, 1, 2, seg));
}
export function planeGeo(): THREE.BufferGeometry {
  return geo('plane', () => new THREE.PlaneGeometry(1, 1));
}

function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geos.get(key);
  if (!g) {
    g = make();
    geos.set(key, g);
    cachedGeos.add(g);
  }
  return g;
}

export function std(
  key: string,
  color: number,
  roughness = 0.82,
  metalness = 0.06,
  extra: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  let m = mats.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    mats.set(key, m);
    cachedMats.add(m);
  }
  return m;
}

/** Standard material with a subtle grazing-angle silhouette rim so characters remain readable in pitch darkness. */
export function rimStd(
  key: string,
  color: number,
  roughness = 0.82,
  metalness = 0.06,
  rimHex = 0x2b4e6e,
  rimStrength = 0.22,
): THREE.MeshStandardMaterial {
  const fullKey = `rim:${key}`;
  let m = mats.get(fullKey) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const rimCol = new THREE.Color(rimHex);
    m.customProgramCacheKey = () => `ghostlink-char-rim-${rimHex}-${rimStrength}`;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uRimCol = { value: rimCol };
      shader.uniforms.uRimStr = { value: rimStrength };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform vec3 uRimCol;
          uniform float uRimStr;
          `,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          float charRim = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.8);
          outgoingLight += uRimCol * (charRim * uRimStr);
          #include <opaque_fragment>
          `,
        );
    };
    mats.set(fullKey, m);
    cachedMats.add(m);
  }
  return m;
}

export function emissive(key: string, color: number, intensity = 1.4): THREE.MeshStandardMaterial {
  return std(key, 0x000000, 0.55, 0.1, { emissive: color, emissiveIntensity: intensity });
}

export function glass(key: string, color: number = PALETTE.glass, opacity = 0.38): THREE.MeshStandardMaterial {
  return std(key, color, 0.12, 0.35, { transparent: true, opacity, depthWrite: false });
}

export function texture(key: string, make: () => THREE.Texture | null): THREE.Texture | null {
  if (texs.has(key)) return texs.get(key)!;
  const t = make();
  if (!t) return null;
  texs.set(key, t);
  return t;
}

/** Drop every cached GPU resource. Tests call this after disposing all models. */
export function disposeModelCache() {
  for (const g of geos.values()) g.dispose();
  for (const m of mats.values()) m.dispose();
  for (const t of texs.values()) t.dispose();
  geos.clear();
  mats.clear();
  texs.clear();
  cachedGeos.clear();
  cachedMats.clear();
}

/** Dispose geometries that belong to this object and are not in the shared cache. */
export function collectDispose(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (!cachedGeos.has(o.geometry)) o.geometry.dispose();
  });
}

export function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function countTriangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) && !(o instanceof THREE.InstancedMesh)) return;
    const g = o.geometry;
    const inst = o instanceof THREE.InstancedMesh ? o.count : 1;
    if (g.index) n += (g.index.count / 3) * inst;
    else if (g.attributes.position) n += (g.attributes.position.count / 3) * inst;
  });
  return n;
}

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();
const _eul = new THREE.Euler();
const _mat4 = new THREE.Matrix4();

export interface Stamp {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

/** Bake a list of transformed primitives into one mesh per material. */
export function mergeStamps(stamps: Stamp[], owned: THREE.BufferGeometry[]): THREE.Group {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const s of stamps) {
    const g = s.geo.clone();
    _pos.set(s.x, s.y, s.z);
    _eul.set(s.rx ?? 0, s.ry ?? 0, s.rz ?? 0);
    _quat.setFromEuler(_eul);
    _scl.set(s.sx, s.sy, s.sz);
    _mat4.compose(_pos, _quat, _scl);
    g.applyMatrix4(_mat4);
    const list = byMat.get(s.mat) ?? [];
    list.push(g);
    byMat.set(s.mat, list);
  }
  const group = new THREE.Group();
  for (const [mat, list] of byMat) {
    const merged = list.length === 1 ? list[0]! : mergeGeometries(list, false);
    if (list.length > 1) for (const g of list) g.dispose();
    if (!merged) continue;
    owned.push(merged);
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

export function stampBox(
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): Stamp {
  return { geo: boxGeo(), mat, x, y, z, sx: w, sy: h, sz: d, rx, ry, rz };
}
export function stampCyl(
  mat: THREE.Material,
  r: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  seg = 8,
): Stamp {
  return { geo: cylGeo(seg), mat, x, y, z, sx: r * 2, sy: h, sz: r * 2, rx, ry, rz };
}
export function stampSph(
  mat: THREE.Material,
  r: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
): Stamp {
  return { geo: sphGeo(), mat, x, y, z, sx: r * 2 * sx, sy: r * 2 * sy, sz: r * 2 * sz };
}
export function stampCone(
  mat: THREE.Material,
  r: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): Stamp {
  return { geo: coneGeo(), mat, x, y, z, sx: r * 2, sy: h, sz: r * 2, rx, ry, rz };
}

export function disposeOwned(owned: THREE.BufferGeometry[]) {
  for (const g of owned) g.dispose();
  owned.length = 0;
}
