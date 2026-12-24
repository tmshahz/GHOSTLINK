/**
 * Seeded procedural PBR surface library for the Estate level.
 * Generates seamless albedo, roughness, and normal maps in code, and injects
 * world-space planar UV projection, anti-tiling grime, rain-soaked puddles,
 * animated water ripples, and cheap stretched lamp reflections via onBeforeCompile.
 */
import * as THREE from 'three';

export type SurfaceKind =
  | 'asphalt'
  | 'boardwalk'
  | 'wall'
  | 'indoor'
  | 'wood'
  | 'metal'
  | 'foliage'
  | 'water'
  | 'lit';

export const MAX_REFL_LAMPS = 8;

export interface ReflectionLamp {
  x: number;
  y: number;
  z: number;
  intensity: number;
  r: number;
  g: number;
  b: number;
}

export interface SurfaceLibrary {
  materials: Record<SurfaceKind, THREE.Material>;
  update(time: number, lamps: readonly ReflectionLamp[], indoor: boolean): void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Seamless periodic value noise on [0, period). */
function pNoise(x: number, y: number, period: number, seed: number): number {
  const gx = ((x % period) + period) % period;
  const gy = ((y % period) + period) % period;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const ix1 = (ix + 1) % period;
  const iy1 = (iy + 1) % period;
  const a = hash2(ix, iy, seed);
  const b = hash2(ix1, iy, seed);
  const c = hash2(ix, iy1, seed);
  const d = hash2(ix1, iy1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function pFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += pNoise(u * period, v * period, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function clamp255(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function makeCanvasTexture(data: Uint8ClampedArray, size: number, srgb: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function heightToNormal(height: Float32Array, size: number, strength: number): THREE.DataTexture {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const nx = -dx / len;
      const ny = -dy / len;
      const nz = 1 / len;
      const i = (y * size + x) * 4;
      out[i] = clamp255((nx * 0.5 + 0.5) * 255);
      out[i + 1] = clamp255((ny * 0.5 + 0.5) * 255);
      out[i + 2] = clamp255((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return makeCanvasTexture(out, size, false);
}

interface TextureTriple {
  map: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
}

function generateAsphalt(size = 256): TextureTriple {
  const col = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const hgt = new Float32Array(size * size);
  const rnd = mulberry32(101);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = pFbm(u, v, 4, 3, 11);
      const grit = pFbm(u, v, 24, 3, 29);
      const pebble = rnd();
      // Subtle concrete/asphalt expansion seam & hairline crack
      const seamX = Math.abs(u - 0.5) < 0.008 ? 1 : 0;
      const seamY = Math.abs(v - 0.5) < 0.008 ? 1 : 0;
      const crackNoise = Math.abs(pFbm(u, v, 6, 3, 73) - 0.5);
      const crack = crackNoise < 0.012 ? 1 - crackNoise / 0.012 : 0;

      const h = grit * 0.6 + pebble * 0.25 - seamX * 0.45 - seamY * 0.45 - crack * 0.55;
      hgt[y * size + x] = h;

      // Neutral monochrome tinted by instance color
      const shade = 0.72 + macro * 0.28 + (grit - 0.5) * 0.18 + (pebble - 0.5) * 0.08 - (seamX + seamY) * 0.25 - crack * 0.28;
      const b = clamp255(shade * 230);
      const i = (y * size + x) * 4;
      col[i] = clamp255(b * 0.96);
      col[i + 1] = b;
      col[i + 2] = clamp255(b * 1.05);
      col[i + 3] = 255;

      // Wet-variegated roughness: slick dark patches vs rougher aggregate
      const r = Math.min(1, Math.max(0.18, 0.56 + (macro - 0.5) * 0.36 + (seamX + seamY) * 0.25));
      const rb = clamp255(r * 255);
      rgh[i] = rgh[i + 1] = rgh[i + 2] = rb;
      rgh[i + 3] = 255;
    }
  }
  return {
    map: makeCanvasTexture(col, size, true),
    roughnessMap: makeCanvasTexture(rgh, size, false),
    normalMap: heightToNormal(hgt, size, 3.2),
  };
}

function generateBoardwalk(size = 256): TextureTriple {
  const col = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const hgt = new Float32Array(size * size);
  const planks = 6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankF = v * planks;
    const plankIdx = Math.floor(plankF);
    const py = plankF - plankIdx;
    const gapY = py < 0.055 || py > 0.945 ? 1 : 0;
    const bevelY = Math.min(py, 1 - py) < 0.1 ? 0.65 : 1.0;
    const plankSeed = hash2(plankIdx, 3, 211);
    const buttU = (plankSeed * 0.7 + 0.15) % 1;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const distButt = Math.min(Math.abs(u - buttU), 1 - Math.abs(u - buttU));
      const gapX = distButt < 0.008 ? 1 : 0;
      const gap = Math.max(gapY, gapX);

      // Elongated wood grain along X
      const grain = pFbm(u * 0.5, v * 4 + plankSeed * 2, 8, 4, 307 + plankIdx * 13);
      const streak = Math.sin((v * planks * 7.5 + grain * 3.8) * Math.PI) * 0.5 + 0.5;
      const grime = pFbm(u, v, 4, 3, 353);

      // Bolt / nail heads near butt seam
      const nearBoltX = Math.abs(distButt - 0.025) < 0.008;
      const nearBoltY = Math.abs(py - 0.25) < 0.08 || Math.abs(py - 0.75) < 0.08;
      const bolt = nearBoltX && nearBoltY ? 1 : 0;

      const h = (1 - gap) * (0.55 + streak * 0.25 + grain * 0.2) * bevelY - bolt * 0.22;
      hgt[y * size + x] = h;

      const tone = 0.76 + (plankSeed - 0.5) * 0.22 + (streak - 0.5) * 0.16 + (grime - 0.5) * 0.18;
      const gDark = gap ? 0.26 : bolt ? 0.45 : 1.0;
      const moss = gap ? 0.12 : Math.max(0, 0.35 - grime) * 0.3;
      const i = (y * size + x) * 4;
      col[i] = clamp255(tone * gDark * 228);
      col[i + 1] = clamp255((tone * 0.96 + moss) * gDark * 222);
      col[i + 2] = clamp255(tone * 0.88 * gDark * 212);
      col[i + 3] = 255;

      // Rain-slicked weathered timber: crevices rough, raised grain glossier
      const r = gap ? 0.95 : Math.max(0.24, Math.min(0.85, 0.52 - streak * 0.15 + (grime - 0.5) * 0.25));
      const rb = clamp255(r * 255);
      rgh[i] = rgh[i + 1] = rgh[i + 2] = rb;
      rgh[i + 3] = 255;
    }
  }
  return {
    map: makeCanvasTexture(col, size, true),
    roughnessMap: makeCanvasTexture(rgh, size, false),
    normalMap: heightToNormal(hgt, size, 4.5),
  };
}

function generateWallPlaster(size = 256): TextureTriple {
  const col = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const blotch = pFbm(u, v, 4, 4, 401);
      const fine = pFbm(u, v, 20, 3, 439);
      // Concrete architectural panel lines + tie-rod holes
      const jointX = Math.abs(u - 0.5) < 0.007 || u < 0.005 || u > 0.995 ? 1 : 0;
      const jointY = Math.abs(v - 0.5) < 0.007 ? 1 : 0;
      const joint = Math.max(jointX, jointY);
      // Vertical rain/drip streaks
      const streak = pFbm(u * 3.5, v * 0.4, 8, 3, 499);
      const drip = Math.max(0, streak - 0.58) * 1.4;

      const h = fine * 0.5 + blotch * 0.35 - joint * 0.55;
      hgt[y * size + x] = h;

      const shade = 0.78 + (blotch - 0.5) * 0.28 + (fine - 0.5) * 0.14 - joint * 0.24 - drip * 0.22;
      const i = (y * size + x) * 4;
      col[i] = clamp255(shade * 226);
      col[i + 1] = clamp255(shade * 229);
      col[i + 2] = clamp255(shade * 232);
      col[i + 3] = 255;

      const r = Math.min(0.96, Math.max(0.45, 0.8 - drip * 0.22 + (blotch - 0.5) * 0.2 + joint * 0.12));
      const rb = clamp255(r * 255);
      rgh[i] = rgh[i + 1] = rgh[i + 2] = rb;
      rgh[i + 3] = 255;
    }
  }
  return {
    map: makeCanvasTexture(col, size, true),
    roughnessMap: makeCanvasTexture(rgh, size, false),
    normalMap: heightToNormal(hgt, size, 3.0),
  };
}

function generateIndoorFloor(size = 256): TextureTriple {
  const col = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const hgt = new Float32Array(size * size);
  const tiles = 4;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ty = Math.floor(v * tiles);
    const fy = v * tiles - ty;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const tx = Math.floor(u * tiles);
      const fx = u * tiles - tx;
      const grout = fx < 0.018 || fx > 0.982 || fy < 0.018 || fy > 0.982 ? 1 : 0;
      const tileTint = (hash2(tx, ty, 521) - 0.5) * 0.11;
      const scuff = pFbm(u, v, 8, 4, 577);
      const fine = pFbm(u, v, 24, 2, 599);

      const h = (1 - grout) * (0.65 + fine * 0.18 + scuff * 0.12);
      hgt[y * size + x] = h;

      const shade = grout ? 0.66 : 0.85 + tileTint + (scuff - 0.5) * 0.24 + (fine - 0.5) * 0.08;
      const i = (y * size + x) * 4;
      col[i] = clamp255(shade * 224);
      col[i + 1] = clamp255(shade * 228);
      col[i + 2] = clamp255(shade * 234);
      col[i + 3] = 255;

      // Worn semi-gloss institutional floor catches fluorescent pools cleanly
      const r = grout ? 0.92 : Math.max(0.26, Math.min(0.76, 0.46 + (scuff - 0.5) * 0.34));
      const rb = clamp255(r * 255);
      rgh[i] = rgh[i + 1] = rgh[i + 2] = rb;
      rgh[i + 3] = 255;
    }
  }
  return {
    map: makeCanvasTexture(col, size, true),
    roughnessMap: makeCanvasTexture(rgh, size, false),
    normalMap: heightToNormal(hgt, size, 2.8),
  };
}

function generateMetal(size = 256): TextureTriple {
  const col = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const rustMask = Math.max(0, pFbm(u, v, 6, 4, 613) - 0.56) * 2.4;
      const brush = pFbm(u * 1.5, v * 8, 8, 3, 641);
      // Ribbed industrial panel seams + rivets
      const panelEdge = Math.abs(u - 0.5) < 0.012 || Math.abs(v - 0.5) < 0.012 ? 1 : 0;
      const rib = Math.sin(u * Math.PI * 16) * 0.5 + 0.5;
      const rivet =
        (Math.abs(((u * 8) % 1) - 0.5) < 0.07 && (Math.abs(v - 0.06) < 0.02 || Math.abs(v - 0.94) < 0.02)) ? 1 : 0;

      const h = 0.5 + (rib - 0.5) * 0.14 + brush * 0.18 - panelEdge * 0.45 + rivet * 0.35 + rustMask * 0.16;
      hgt[y * size + x] = h;

      const base = 0.8 + (brush - 0.5) * 0.18 - panelEdge * 0.25 + rivet * 0.15;
      const rust = Math.min(1, rustMask);
      const i = (y * size + x) * 4;
      col[i] = clamp255((base * (1 - rust * 0.15) + rust * 0.28) * 225);
      col[i + 1] = clamp255((base * (1 - rust * 0.42)) * 220);
      col[i + 2] = clamp255((base * (1 - rust * 0.62)) * 218);
      col[i + 3] = 255;

      // Painted steel is semi-gloss; rust patches turn rough & matte
      const r = Math.min(0.96, Math.max(0.24, 0.42 + rust * 0.48 + panelEdge * 0.2 + (brush - 0.5) * 0.16));
      const rb = clamp255(r * 255);
      rgh[i] = rgh[i + 1] = rgh[i + 2] = rb;
      rgh[i + 3] = 255;
    }
  }
  return {
    map: makeCanvasTexture(col, size, true),
    roughnessMap: makeCanvasTexture(rgh, size, false),
    normalMap: heightToNormal(hgt, size, 3.6),
  };
}

function generateFoliage(size = 256): TextureTriple {
  const col = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const clumps = pFbm(u, v, 8, 4, 709);
      const blades = pFbm(u, v, 28, 3, 733);
      const h = clumps * 0.45 + blades * 0.55;
      hgt[y * size + x] = h;

      const shade = 0.62 + clumps * 0.34 + (blades - 0.5) * 0.3;
      const i = (y * size + x) * 4;
      col[i] = clamp255(shade * 195);
      col[i + 1] = clamp255(shade * 235);
      col[i + 2] = clamp255(shade * 198);
      col[i + 3] = 255;

      // Wet foliage has slightly glossy specular tips
      const r = Math.min(0.92, Math.max(0.38, 0.72 - blades * 0.22));
      const rb = clamp255(r * 255);
      rgh[i] = rgh[i + 1] = rgh[i + 2] = rb;
      rgh[i + 3] = 255;
    }
  }
  return {
    map: makeCanvasTexture(col, size, true),
    roughnessMap: makeCanvasTexture(rgh, size, false),
    normalMap: heightToNormal(hgt, size, 4.2),
  };
}

interface SharedUniforms {
  uTime: { value: number };
  uReflPos: { value: THREE.Vector4[] };
  uReflCol: { value: THREE.Vector3[] };
}

interface WorldSurfaceOpts {
  textures: TextureTriple;
  uvScale: number;
  roughness: number;
  metalness: number;
  normalScale: number;
  wetness: number; // 0 = dry indoor, 0.5..1.0 = outdoor rain puddles + reflections
  wallWeathering?: boolean;
  isWater?: boolean;
  cacheKey: string;
}

function makeWorldMaterial(opts: WorldSurfaceOpts, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: opts.roughness,
    metalness: opts.metalness,
  });

  mat.customProgramCacheKey = () => `ghostlink-surf-${opts.cacheKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uReflPos = shared.uReflPos;
    shader.uniforms.uReflCol = shared.uReflCol;
    shader.uniforms.uTriMap = { value: opts.textures.map };
    shader.uniforms.uTriRough = { value: opts.textures.roughnessMap };
    shader.uniforms.uTriNorm = { value: opts.textures.normalMap };
    shader.uniforms.uUvScale = { value: opts.uvScale };
    shader.uniforms.uNormScale = { value: opts.normalScale };
    shader.uniforms.uWet = { value: opts.wetness };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vTriWorldPos;
        varying vec3 vTriWorldNormal;
        `,
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 triWP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          triWP = instanceMatrix * triWP;
        #endif
        triWP = modelMatrix * triWP;
        vTriWorldPos = triWP.xyz;
        vec3 triWN = objectNormal;
        #ifdef USE_INSTANCING
          triWN = mat3(instanceMatrix) * triWN;
        #endif
        vTriWorldNormal = normalize(mat3(modelMatrix) * triWN);
        `,
      );

    const fragHelpers = /* glsl */ `
      #include <common>
      uniform float uTime;
      uniform vec4 uReflPos[${MAX_REFL_LAMPS}];
      uniform vec3 uReflCol[${MAX_REFL_LAMPS}];
      uniform sampler2D uTriMap;
      uniform sampler2D uTriRough;
      uniform sampler2D uTriNorm;
      uniform float uUvScale;
      uniform float uNormScale;
      uniform float uWet;
      varying vec3 vTriWorldPos;
      varying vec3 vTriWorldNormal;

      float triHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float triNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(triHash(i), triHash(i + vec2(1.0, 0.0)), u.x),
          mix(triHash(i + vec2(0.0, 1.0)), triHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float triFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * triNoise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }
      vec2 triPlanarUv(vec3 wp, vec3 wn) {
        vec3 an = abs(wn);
        if (an.y > 0.5) return wp.xz * uUvScale;
        if (an.x > 0.5) return wp.zy * uUvScale;
        return wp.xy * uUvScale;
      }
      // Stretched specular reflections of nearby active lamps on wet surfaces & water
      vec3 wetLampReflections(vec3 wp, vec3 wn, float gloss, float stretch) {
        vec3 V = normalize(cameraPosition - wp);
        float NdotV = max(dot(wn, V), 0.02);
        float fresnel = mix(0.08, 1.0, pow(1.0 - NdotV, 3.2));
        vec3 sum = vec3(0.0);
        for (int i = 0; i < ${MAX_REFL_LAMPS}; i++) {
          vec4 lp = uReflPos[i];
          if (lp.w <= 0.001) continue;
          // Keep reflections on the lamp's own floor/water level
          if (abs((lp.y - 3.0) - wp.y) > 4.2) continue;
          vec3 toL = lp.xyz - wp;
          float d2 = dot(toL, toL);
          float atten = lp.w / (1.0 + d2 * 0.018);
          vec3 L = toL * inversesqrt(max(d2, 0.0001));
          vec3 H = normalize(L + V);
          // Anisotropic rain-streak highlight: tighter sideways than along the view direction
          vec3 Vh = normalize(vec3(V.x, 0.0, V.z) + vec3(0.0001));
          vec3 Rh = vec3(-Vh.z, 0.0, Vh.x);
          float hAlong = dot(H, Vh) / stretch;
          float hCross = dot(H, Rh);
          float hUp = max(dot(H, wn), 0.0);
          float spec = exp(-(hCross * hCross * 95.0 + hAlong * hAlong * 18.0) * gloss) * pow(hUp, 3.0);
          sum += uReflCol[i] * spec * atten;
        }
        return sum * fresnel;
      }
    `;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', fragHelpers)
      .replace(
        '#include <map_fragment>',
        opts.isWater
          ? /* glsl */ `
          float wMacro = triFbm(vTriWorldPos.xz * 0.14 + vec2(uTime * 0.05, -uTime * 0.03));
          diffuseColor.rgb *= mix(vec3(0.55, 0.72, 0.85), vec3(0.9, 1.05, 1.15), wMacro);
          `
          : /* glsl */ `
          vec3 triN = normalize(vTriWorldNormal);
          vec2 triUv = triPlanarUv(vTriWorldPos, triN);
          // Macro anti-tiling variation breaks up large runs without blurring crisp seams
          float macroVar = triFbm(vTriWorldPos.xz * 0.17 + vTriWorldPos.y * 0.25);
          float fineVar = triNoise(vTriWorldPos.xz * 0.65);
          vec3 texSample = texture2D(uTriMap, triUv).rgb;
          texSample *= (0.76 + macroVar * 0.42 + (fineVar - 0.5) * 0.1);
          ${
            opts.wallWeathering
              ? /* glsl */ `
          // Vertical architectural weathering: damp dark grime near floor & streaks from ceiling
          float floorFrac = fract(max(0.0, vTriWorldPos.y) / 3.2);
          float baseDamp = smoothstep(0.0, 0.24, floorFrac);
          float topGrime = 1.0 - 0.18 * smoothstep(0.75, 1.0, floorFrac);
          float dripLine = triNoise(vec2((vTriWorldPos.x + vTriWorldPos.z) * 1.4, floor(vTriWorldPos.y / 3.2)));
          float wallFactor = mix(1.0, (0.64 + 0.36 * baseDamp) * topGrime * (0.86 + 0.18 * dripLine), 1.0 - abs(triN.y));
          texSample *= wallFactor;
          `
              : ''
          }
          // Puddle mask on upward-facing wet outdoor surfaces
          float puddleMask = 0.0;
          if (uWet > 0.01 && triN.y > 0.65) {
            float pNoiseVal = triFbm(vTriWorldPos.xz * 0.28 + vec2(3.1, 7.4));
            puddleMask = smoothstep(0.47, 0.66, pNoiseVal) * uWet;
            // Wet porous concrete/wood darkens inside puddles
            texSample *= mix(1.0, 0.64, puddleMask);
          }
          diffuseColor.rgb *= texSample;
          `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        opts.isWater
          ? /* glsl */ `
          float roughnessFactor = 0.09;
          `
          : /* glsl */ `
          float roughnessFactor = roughness;
          float texR = texture2D(uTriRough, triUv).g;
          roughnessFactor = clamp(roughness * (0.55 + texR * 0.72), 0.06, 0.98);
          if (uWet > 0.01 && triN.y > 0.65) {
            // Wet outdoor ground has general rain sheen + mirror-slick puddles
            roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.56, uWet);
            roughnessFactor = mix(roughnessFactor, 0.07, puddleMask);
          }
          `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        opts.isWater
          ? /* glsl */ `
          vec2 wpXZ = vTriWorldPos.xz;
          float w1 = triNoise(wpXZ * 1.45 + vec2(uTime * 0.42, -uTime * 0.28));
          float w2 = triNoise(wpXZ * 3.4 + vec2(-uTime * 0.58, uTime * 0.4));
          float w3 = sin(wpXZ.x * 2.9 + uTime * 1.8 + w1 * 2.5) * cos(wpXZ.y * 2.3 - uTime * 1.35) * 0.22;
          float w4 = sin(wpXZ.y * 5.2 - uTime * 2.4 + wpXZ.x * 1.1) * 0.12;
          vec3 waterN = normalize(vec3((w1 - 0.5) * 0.28 + (w2 - 0.5) * 0.22 + w3 * 0.16, 1.0, (w2 - 0.5) * 0.28 - (w1 - 0.5) * 0.2 + w4));
          normal = normalize((viewMatrix * vec4(waterN, 0.0)).xyz);
          `
          : /* glsl */ `
          vec3 an = abs(triN);
          vec3 tAxis;
          vec3 bAxis;
          if (an.y > 0.5) {
            tAxis = vec3(1.0, 0.0, 0.0);
            bAxis = vec3(0.0, 0.0, -sign(triN.y));
          } else if (an.x > 0.5) {
            tAxis = vec3(0.0, 0.0, sign(triN.x));
            bAxis = vec3(0.0, 1.0, 0.0);
          } else {
            tAxis = vec3(sign(triN.z), 0.0, 0.0);
            bAxis = vec3(0.0, 1.0, 0.0);
          }
          vec3 mapN = texture2D(uTriNorm, triUv).xyz * 2.0 - 1.0;
          float nAmt = uNormScale * (1.0 - puddleMask * 0.85);
          vec3 worldN = normalize(triN + (tAxis * mapN.x + bAxis * mapN.y) * nAmt);
          // Subtle animated raindrop ripples inside puddles
          if (puddleMask > 0.15) {
            vec2 cell = floor(vTriWorldPos.xz * 2.2);
            vec2 f = fract(vTriWorldPos.xz * 2.2) - 0.5;
            float phase = fract(uTime * 1.15 + triHash(cell));
            float dist = length(f);
            float ring = sin((dist - phase * 0.45) * 34.0) * exp(-dist * 7.0) * (1.0 - phase) * puddleMask;
            worldN = normalize(worldN + vec3(f.x, 0.0, f.y) * ring * 0.25);
          }
          normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);
          `,
      )
      .replace(
        '#include <opaque_fragment>',
        opts.isWater
          ? /* glsl */ `
          // Dark nocturnal ocean: low Fresnel sky reflection, sharp moon shimmer, warm lamp ribbons
          vec3 wV = normalize(cameraPosition - vTriWorldPos);
          float wFres = pow(1.0 - max(dot(waterN, wV), 0.02), 3.6);
          vec3 moonL = normalize(vec3(-0.35, 0.36, -0.86));
          vec3 moonH = normalize(moonL + wV);
          float moonGlint = pow(max(dot(waterN, moonH), 0.0), 85.0) * 0.22;
          outgoingLight += vec3(0.022, 0.052, 0.084) * wFres + vec3(0.16, 0.32, 0.5) * moonGlint;
          outgoingLight += wetLampReflections(vTriWorldPos, waterN, 0.42, 3.6) * 2.2;
          #include <opaque_fragment>
          `
          : /* glsl */ `
          if (uWet > 0.01 && triN.y > 0.65) {
            float reflAmt = mix(0.2 * uWet, 0.88 * uWet, puddleMask);
            if (vTriWorldPos.z>157.0 && vTriWorldPos.y>-.2)
              reflAmt *= 2.8 + 1.6 * sin(vTriWorldPos.z*52.0 + puddleMask*8.0);
            vec3 wV = normalize(cameraPosition - vTriWorldPos);
            float pFres = pow(1.0 - max(dot(worldN, wV), 0.02), 3.5);
            // Faint cold night-sky glint in puddles so wet dock & asphalt read even in shadow
            outgoingLight += vec3(0.024, 0.052, 0.082) * pFres * reflAmt;
            outgoingLight += wetLampReflections(vTriWorldPos, worldN, mix(0.35, 1.35, puddleMask), mix(1.5, 2.6, puddleMask)) * reflAmt;
          }
          #include <opaque_fragment>
          `,
      );
  };

  return mat;
}

export function createSurfaceLibrary(): SurfaceLibrary {
  const shared: SharedUniforms = {
    uTime: { value: 0 },
    uReflPos: { value: Array.from({ length: MAX_REFL_LAMPS }, () => new THREE.Vector4(0, -100, 0, 0)) },
    uReflCol: { value: Array.from({ length: MAX_REFL_LAMPS }, () => new THREE.Vector3(0, 0, 0)) },
  };

  const asphaltTex = generateAsphalt(256);
  const boardwalkTex = generateBoardwalk(256);
  const wallTex = generateWallPlaster(256);
  const indoorTex = generateIndoorFloor(256);
  const metalTex = generateMetal(256);
  const foliageTex = generateFoliage(256);

  const materials: Record<SurfaceKind, THREE.Material> = {
    asphalt: makeWorldMaterial(
      {
        textures: asphaltTex,
        uvScale: 0.34,
        roughness: 0.78,
        metalness: 0.06,
        normalScale: 0.65,
        wetness: 0.9,
        cacheKey: 'asphalt',
      },
      shared,
    ),
    boardwalk: makeWorldMaterial(
      {
        textures: boardwalkTex,
        uvScale: 0.42,
        roughness: 0.51,
        metalness: 0.06,
        normalScale: 0.67,
        wetness: 1.0,
        cacheKey: 'boardwalk',
      },
      shared,
    ),
    wall: makeWorldMaterial(
      {
        textures: wallTex,
        uvScale: 0.32,
        roughness: 0.88,
        metalness: 0.04,
        normalScale: 0.7,
        wetness: 0.0,
        wallWeathering: true,
        cacheKey: 'wall',
      },
      shared,
    ),
    indoor: makeWorldMaterial(
      {
        textures: indoorTex,
        uvScale: 0.4,
        roughness: 0.62,
        metalness: 0.08,
        normalScale: 0.5,
        wetness: 0.0,
        cacheKey: 'indoor',
      },
      shared,
    ),
    wood: makeWorldMaterial(
      {
        textures: boardwalkTex,
        uvScale: 0.62,
        roughness: 0.78,
        metalness: 0.03,
        normalScale: 0.72,
        wetness: 0.35,
        cacheKey: 'wood',
      },
      shared,
    ),
    metal: makeWorldMaterial(
      {
        textures: metalTex,
        uvScale: 0.55,
        roughness: 0.54,
        metalness: 0.48,
        normalScale: 0.75,
        wetness: 0.25,
        cacheKey: 'metal',
      },
      shared,
    ),
    foliage: makeWorldMaterial(
      {
        textures: foliageTex,
        uvScale: 0.48,
        roughness: 0.82,
        metalness: 0.02,
        normalScale: 0.9,
        wetness: 0.2,
        cacheKey: 'foliage',
      },
      shared,
    ),
    water: makeWorldMaterial(
      {
        textures: asphaltTex,
        uvScale: 0.2,
        roughness: 0.09,
        metalness: 0.18,
        normalScale: 0.5,
        wetness: 1.0,
        isWater: true,
        cacheKey: 'water',
      },
      shared,
    ),
    lit: new THREE.MeshBasicMaterial(),
  };

  return {
    materials,
    update(time: number, lamps: readonly ReflectionLamp[], indoor: boolean) {
      shared.uTime.value = time;
      const posArr = shared.uReflPos.value;
      const colArr = shared.uReflCol.value;
      for (let i = 0; i < MAX_REFL_LAMPS; i++) {
        const l = !indoor ? lamps[i] : undefined;
        if (l) {
          posArr[i].set(l.x, l.y, l.z, l.intensity);
          colArr[i].set(l.r, l.g, l.b);
        } else {
          posArr[i].set(0, -100, 0, 0);
          colArr[i].set(0, 0, 0);
        }
      }
    },
  };
}
