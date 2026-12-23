import * as THREE from 'three';
import { elevation, sameFloor, type Point } from '../level/types';
import type { Simulation } from '../sim/simulation';
import type { GuardState } from '../sim/types';
import { vision } from '../stealth/config';
import { distance } from '../stealth/perception';
import { softBlobTexture } from './materials';
import type { QualityConfig } from './quality';

// Open smooth frustum pointing along +Z from emitter at z = 0 (r=0.05) to base at z = 1 (r=1).
// Using an open frustum instead of ConeGeometry avoids apex normal pinching / longitudinal facet bands.
function makeBeamGeo(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.05, 1, 1, 36, 4, true);
  // Move top (emitter) to origin, base to y = -1, then rotate -PI/2 around X so base lies at +Z = +1.
  geo.translate(0, -0.5, 0);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

const beamGeo = makeBeamGeo();
const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

let cachedCookie: THREE.Texture | null | undefined;

/** Procedural tactical flashlight gobo: bright hot center, subtle outer ring, soft dark edge. */
function flashlightCookie(): THREE.Texture | null {
  if (cachedCookie !== undefined) return cachedCookie;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    cachedCookie = null;
    return null;
  }
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) {
    cachedCookie = null;
    return null;
  }
  const img = g.createImageData(size, size);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half + 0.5) / half;
      const dy = (y - half + 0.5) / half;
      const r = Math.hypot(dx, dy);
      let v = 0;
      if (r < 1) {
        // Hot inner core
        const core = Math.exp(-r * r * 6.5);
        // Smooth broad spill
        const spill = Math.pow(Math.max(0, 1 - r), 1.6) * 0.52;
        // Subtle tactical bezel ring near r = 0.62
        const ring = Math.exp(-Math.pow((r - 0.62) / 0.08, 2)) * 0.14;
        // Outer hard-to-soft clip
        const edge = 1 - THREE.MathUtils.smoothstep(r, 0.72, 0.99);
        v = Math.min(1, (core + spill + ring) * edge);
      }
      const b = Math.round(v * 255);
      const i = (y * size + x) * 4;
      img.data[i] = b;
      img.data[i + 1] = b;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedCookie = tex;
  return tex;
}

function makeVolumetricBeamMaterial(color: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
      uLength: { value: 8 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mv = viewMatrix * worldPos;
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uLength;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(vViewPos);
        float camDist = length(vViewPos);
        // Fade softly near camera so stepping inside/close to a beam never fills the viewport
        float nearFade = smoothstep(0.65, 2.6, camDist);
        // Soft silhouette falloff so cone edges vanish cleanly
        float fresnel = pow(max(dot(n, v), 0.0), 2.1);
        // vUv.y = 1 at emitter apex, 0 at far end
        float along = clamp(vUv.y, 0.0, 1.0);
        // Soften very close to the muzzle and fade cleanly toward the far end
        float axial = smoothstep(0.0, 0.25, along) * smoothstep(1.0, 0.92, along) * (0.28 + 0.72 * pow(along, 1.4));
        // Subtle animated rain/dust motes drifting downwards through the beam
        float motes = 0.82 + 0.18 * noise(vec2(vWorldPos.x * 2.5 + vWorldPos.z * 2.5, vWorldPos.y * 3.0 + uTime * 3.4));
        float alpha = fresnel * axial * motes * nearFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

interface GuardLightSlot {
  light: THREE.SpotLight;
  target: THREE.Object3D;
  shadowed: boolean;
  guardId: string | null;
  weight: number;
}

interface GuardBeamVisual {
  guardIndex: number;
  beam: THREE.Mesh;
  beamMat: THREE.ShaderMaterial;
  glare: THREE.Sprite;
  pool: THREE.Mesh;
}

const PLAYER_TORCH_COLOR = 0xdbf0ff;
const GUARD_TORCH_COLOR = 0xffe2b3;
const GUARD_RANGE = vision.lampRange; // 9 m
const GUARD_HALF_ANGLE = vision.lampHalfAngle; // 0.42 rad
const PLAYER_PITCH = -0.14;
const GUARD_PITCH = -0.13;

export class FlashlightsView {
  readonly group = new THREE.Group();

  private playerSpot: THREE.SpotLight;
  private playerTarget = new THREE.Object3D();
  private playerBeam: THREE.Mesh;
  private playerBeamMat: THREE.ShaderMaterial;
  private playerGlare: THREE.Sprite;

  private guardSlots: GuardLightSlot[] = [];
  private guardVisuals: GuardBeamVisual[] = [];

  private _origin = new THREE.Vector3();
  private _dir = new THREE.Vector3();
  private _lookTarget = new THREE.Vector3();
  private _assignedGuardIds = new Set<string>();

  constructor(
    private sim: Simulation,
    quality: QualityConfig,
  ) {
    const cookie = flashlightCookie();
    const blob = softBlobTexture();

    // 1. Player flashlight: shadowed SpotLight with gobo cookie + volumetric beam + muzzle glare
    this.playerSpot = new THREE.SpotLight(PLAYER_TORCH_COLOR, 0, 18, 0.5, 0.62, 1.35);
    if (cookie) this.playerSpot.map = cookie;
    this.playerSpot.target = this.playerTarget;
    if (quality.torchShadow) {
      this.playerSpot.castShadow = true;
      this.playerSpot.shadow.mapSize.set(quality.torchShadowSize, quality.torchShadowSize);
      this.playerSpot.shadow.bias = -0.0005;
      this.playerSpot.shadow.normalBias = 0.025;
      this.playerSpot.shadow.camera.near = 0.25;
      this.playerSpot.shadow.camera.far = 19;
    }
    this.group.add(this.playerSpot, this.playerTarget);

    this.playerBeamMat = makeVolumetricBeamMaterial(0xaadfff, 0.13);
    this.playerBeam = new THREE.Mesh(beamGeo, this.playerBeamMat);
    this.playerBeam.visible = false;
    this.playerBeam.frustumCulled = false;

    this.playerGlare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: blob,
        color: 0xe6f6ff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.playerGlare.scale.setScalar(0.32);
    this.playerGlare.visible = false;
    this.group.add(this.playerBeam, this.playerGlare);

    // 2. Guard flashlight SpotLight pool (constant count -> zero runtime shader recompiles)
    for (let i = 0; i < quality.guardSpotLights; i++) {
      const shadowed = i < quality.guardShadowLights;
      const light = new THREE.SpotLight(GUARD_TORCH_COLOR, 0, GUARD_RANGE * 1.25, GUARD_HALF_ANGLE * 1.05, 0.55, 1.35);
      if (cookie) light.map = cookie;
      const target = new THREE.Object3D();
      light.target = target;
      if (shadowed) {
        light.castShadow = true;
        light.shadow.mapSize.set(Math.min(quality.shadowMapSize, 1024), Math.min(quality.shadowMapSize, 1024));
        light.shadow.bias = -0.0006;
        light.shadow.normalBias = 0.03;
        light.shadow.camera.near = 0.25;
        light.shadow.camera.far = GUARD_RANGE * 1.3;
      }
      this.group.add(light, target);
      this.guardSlots.push({ light, target, shadowed, guardId: null, weight: 0 });
    }

    // 3. Per-guard cheap volumetric beam, muzzle glare, and distant ground spill pool
    const poolMat = new THREE.MeshBasicMaterial({
      map: blob,
      color: GUARD_TORCH_COLOR,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    sim.guards.guards.forEach((_, idx) => {
      const beamMat = makeVolumetricBeamMaterial(GUARD_TORCH_COLOR, 0.16);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.visible = false;

      const glare = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: blob,
          color: 0xffefd0,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      glare.scale.setScalar(0.38);
      glare.visible = false;

      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.visible = false;

      this.group.add(beam, glare, pool);
      this.guardVisuals.push({ guardIndex: idx, beam, beamMat, glare, pool });
    });
  }

  private beamClipDistance(origin: Point, dirX: number, dirZ: number, maxRange: number): number {
    const floor = origin.floor ?? 0;
    const step = 0.4;
    for (let d = 0.45; d <= maxRange; d += step) {
      const t = this.sim.world.tileAt({ x: origin.x + dirX * d, z: origin.z + dirZ * d, floor });
      if (t.blocksSight) return Math.max(0.45, d - 0.12);
    }
    return maxRange;
  }

  private placeBeam(
    mesh: THREE.Mesh,
    glare: THREE.Sprite,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    length: number,
    halfAngle: number,
  ) {
    mesh.position.set(ox, oy, oz);
    this._lookTarget.set(ox + dx, oy + dy, oz + dz);
    mesh.lookAt(this._lookTarget);
    const radius = Math.tan(halfAngle) * length;
    mesh.scale.set(radius, radius, length);
    glare.position.set(ox + dx * 0.06, oy + dy * 0.06, oz + dz * 0.06);
  }

  update(focus: Point, cameraPos: THREE.Vector3, dt: number, time: number) {
    // 1. Player flashlight
    const p = this.sim.player;
    const playerOn = p.flashlight;
    if (playerOn) {
      const fx = Math.cos(p.facing);
      const fz = Math.sin(p.facing);
      // Right vector in XZ for +X forward: (-fz, fx)
      const rx = -fz;
      const rz = fx;
      const h = p.stance === 'stand' ? 1.36 : p.stance === 'crouch' ? 0.92 : 0.36;
      const baseY = elevation(p.position);
      const ox = p.position.x + fx * 0.28 + rx * 0.16;
      const oy = baseY + h;
      const oz = p.position.z + fz * 0.28 + rz * 0.16;

      const cosP = Math.cos(PLAYER_PITCH);
      const sinP = Math.sin(PLAYER_PITCH);
      const dx = fx * cosP;
      const dy = sinP;
      const dz = fz * cosP;

      this.playerSpot.intensity = 145;
      this.playerSpot.position.set(ox, oy, oz);
      this.playerTarget.position.set(ox + dx * 4, oy + dy * 4, oz + dz * 4);
      this.playerTarget.updateMatrixWorld();

      const indoor = this.sim.world.isIndoor(p.position);
      const clip = this.beamClipDistance(p.position, fx, fz, 8.5);
      this.playerBeam.visible = true;
      this.playerGlare.visible = true;
      this.playerBeamMat.uniforms.uTime.value = time;
      this.playerBeamMat.uniforms.uOpacity.value = indoor ? 0.115 : 0.165;
      this.placeBeam(this.playerBeam, this.playerGlare, ox, oy, oz, dx, dy, dz, clip, 0.38);
    } else {
      this.playerSpot.intensity = 0;
      this.playerBeam.visible = false;
      this.playerGlare.visible = false;
    }

    // 2. Rank nearby guards with active flashlights for real SpotLight pool
    const litGuards: { guard: GuardState; idx: number; dist: number; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number; clip: number }[] = [];
    const cosGP = Math.cos(GUARD_PITCH);
    const sinGP = Math.sin(GUARD_PITCH);

    this.sim.guards.guards.forEach((g, idx) => {
      const vis = this.guardVisuals[idx];
      const active = g.flashlightOn && g.mood !== 'down' && !g.dead;
      const dist = distance(g.position, focus);
      const visible = active && sameFloor(focus, g.position) && dist < 56;
      if (!visible) {
        vis.beam.visible = false;
        vis.glare.visible = false;
        vis.pool.visible = false;
        return;
      }

      const fx = Math.cos(g.facing);
      const fz = Math.sin(g.facing);
      const rx = -fz;
      const rz = fx;
      const baseY = elevation(g.position);
      const ox = g.position.x + fx * 0.28 + rx * 0.18;
      const oy = baseY + 1.34;
      const oz = g.position.z + fz * 0.28 + rz * 0.18;
      const dx = fx * cosGP;
      const dy = sinGP;
      const dz = fz * cosGP;
      const clip = this.beamClipDistance(g.position, fx, fz, GUARD_RANGE);

      // Update cheap volumetric beam & glare (drawn for ALL active guards!)
      vis.beam.visible = true;
      vis.glare.visible = true;
      vis.beamMat.uniforms.uTime.value = time;
      const fade = THREE.MathUtils.smoothstep(56 - dist, 0, 14);
      vis.beamMat.uniforms.uOpacity.value = 0.155 * fade;
      this.placeBeam(vis.beam, vis.glare, ox, oy, oz, dx, dy, dz, clip, GUARD_HALF_ANGLE * 0.88);

      // Glare flares sharply when guard points toward camera without becoming an oversized orb
      this._origin.set(ox, oy, oz);
      this._dir.copy(cameraPos).sub(this._origin).normalize();
      const towardCam = Math.max(0, this._dir.x * dx + this._dir.y * dy + this._dir.z * dz);
      const glareScale = 0.16 + Math.pow(towardCam, 5) * 0.28;
      vis.glare.scale.setScalar(glareScale);

      // Floor spill mesh (shown only for guards NOT receiving a real SpotLight)
      const midDist = Math.min(clip * 0.58, GUARD_RANGE * 0.55);
      const poolLen = Math.min(clip, GUARD_RANGE) * 0.92;
      const poolWidth = Math.tan(GUARD_HALF_ANGLE) * poolLen * 1.3;
      vis.pool.position.set(g.position.x + fx * midDist, baseY + 0.03, g.position.z + fz * midDist);
      vis.pool.rotation.y = -g.facing;
      vis.pool.scale.set(poolLen, 1, poolWidth);

      litGuards.push({ guard: g, idx, dist, ox, oy, oz, dx, dy, dz, clip });
    });

    litGuards.sort((a, b) => a.dist - b.dist);
    const wanted = litGuards.slice(0, this.guardSlots.length);
    const wantedMap = new Map(wanted.map((w) => [w.guard.id, w]));

    // Sticky slot assignment for guard SpotLights
    this._assignedGuardIds.clear();
    for (const slot of this.guardSlots) {
      if (slot.guardId && wantedMap.has(slot.guardId)) {
        this._assignedGuardIds.add(slot.guardId);
      } else {
        slot.guardId = null;
      }
    }
    for (const w of wanted) {
      if (this._assignedGuardIds.has(w.guard.id)) continue;
      const free = this.guardSlots.find((s) => !s.guardId);
      if (!free) break;
      free.guardId = w.guard.id;
      free.weight = 0.2;
      this._assignedGuardIds.add(w.guard.id);
    }

    // Update SpotLight transforms & hide fake ground pool on guards with real SpotLights
    const fadeStep = Math.min(1, dt * 8);
    for (const slot of this.guardSlots) {
      const info = slot.guardId ? wantedMap.get(slot.guardId) : undefined;
      if (info) {
        slot.weight += (1 - slot.weight) * fadeStep;
        slot.light.position.set(info.ox, info.oy, info.oz);
        slot.target.position.set(info.ox + info.dx * 5, info.oy + info.dy * 5, info.oz + info.dz * 5);
        slot.target.updateMatrixWorld();
        slot.light.intensity = 105 * slot.weight;
      } else {
        slot.weight = Math.max(0, slot.weight - dt * 10);
        slot.light.intensity = 105 * slot.weight;
      }
    }

    for (const lg of litGuards) {
      this.guardVisuals[lg.idx].pool.visible = !this._assignedGuardIds.has(lg.guard.id);
    }
  }
}
