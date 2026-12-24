import * as THREE from 'three';
import type { Simulation } from '../sim/simulation';
import type { LightRuntime } from '../sim/types';
import { elevation, sameFloor, type Point } from '../level/types';
import { distance } from '../stealth/perception';
import { createProp } from './models';
import { PALETTE, softBlobTexture, std } from './materials';
import type { QualityConfig } from './quality';

const box = new THREE.BoxGeometry();
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const coneGeo = new THREE.CylinderGeometry(0.08, 1, 1, 32, 4, true);
coneGeo.translate(0, -0.5, 0);

const onMat = new THREE.MeshBasicMaterial({ color: PALETTE.safe });
const offMat = new THREE.MeshBasicMaterial({ color: PALETTE.hostile });
const doorSlab = std(0x28343f, 0.65, 0.35);
const poleMat = std(0x232c34, 0.72, 0.55);
const housingMat = std(0x182028, 0.68, 0.45);
const unlitLens = std(0x141a20, 0.55, 0.2);

function makeSoftConeMaterial(color: THREE.Color, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone() },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(vViewPos);
        // Fade to zero at silhouette edges so the cone never shows hard triangle sides
        float edge = pow(abs(dot(n, v)), 2.2);
        // ConeGeometry uv.y = 1 at apex (lens), 0 at base (floor)
        float vertical = pow(clamp(vUv.y, 0.0, 1.0), 1.35) * smoothstep(0.0, 0.18, vUv.y);
        float alpha = edge * vertical * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

interface LampVisual {
  rt: LightRuntime;
  group: THREE.Group;
  lens: THREE.Mesh;
  lensOnMat: THREE.MeshStandardMaterial;
  halo: THREE.Sprite;
  cone: THREE.Mesh;
  coneBaseOpacity: number;
  isPole: boolean;
  tint: THREE.Color;
}

interface LampSlot {
  light: THREE.SpotLight;
  target: THREE.Object3D;
  shadowed: boolean;
  assigned: LightRuntime | null;
  pending: LightRuntime | null;
  weight: number;
  peakIntensity: number;
}

function visualLampColor(rt: LightRuntime): THREE.Color {
  const c = new THREE.Color(rt.def.color);
  // Push outdoor pole lamps toward rich sodium-amber and indoor tubes toward cold cyan-white.
  if (rt.def.fixture === 'pole') {
    c.lerp(new THREE.Color(0xff9238), 0.55);
  } else if (rt.def.position.floor === -1) {
    c.setHex(0xff1508);
  } else {
    c.lerp(new THREE.Color(0xbce2ff), 0.25);
  }
  return c;
}

export class DevicesView {
  reduced = false;
  readonly group = new THREE.Group();
  private slots: LampSlot[] = [];
  private heads = new Map<Point, THREE.Group>();
  private lampVisuals: LampVisual[] = [];
  private updates: ((focus: Point) => void)[] = [];
  private desired = new Set<LightRuntime>();
  private assignedSet = new Set<LightRuntime>();

  constructor(
    private sim: Simulation,
    private quality: QualityConfig,
  ) {
    const totalLamps = quality.shadowedLamps + quality.unshadowedLamps;
    for (let i = 0; i < totalLamps; i++) {
      const shadowed = i < quality.shadowedLamps;
      const light = new THREE.SpotLight(0xffffff, 0, 12, Math.PI / 3, 0.65, 1.55);
      const target = new THREE.Object3D();
      light.target = target;
      if (shadowed) {
        light.castShadow = true;
        light.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
        light.shadow.bias = -0.0007;
        light.shadow.normalBias = 0.035;
        light.shadow.camera.near = 0.35;
        light.shadow.camera.far = 15;
      }
      this.group.add(light, target);
      this.slots.push({
        light,
        target,
        shadowed,
        assigned: null,
        pending: null,
        weight: 0,
        peakIntensity: 0,
      });
    }

    const blobTex = softBlobTexture();

    for (const l of sim.devices.lights) {
      const { position: p, height, fixture, radius, intensity } = l.def;
      const isPole = fixture === 'pole';
      const tint = visualLampColor(l);
      const root = new THREE.Group();
      const baseY = elevation(p);
      root.position.set(p.x, baseY, p.z);

      const lensOnMat = new THREE.MeshStandardMaterial({
        color: tint,
        emissive: tint,
        emissiveIntensity: isPole ? 2.6 : intensity < 0.5 ? 1.5 : 2.1,
        roughness: 0.25,
        metalness: 0.0,
      });

      let lens: THREE.Mesh;
      if (isPole) {
        // Tapered industrial lamppost with cantilevered arm and dark hood
        const mast = new THREE.Mesh(cyl, poleMat);
        mast.scale.set(0.11, height + 0.08, 0.11);
        mast.position.set(-0.46, height / 2, 0);
        mast.castShadow = false;
        mast.receiveShadow = true;

        const baseCollar = new THREE.Mesh(cyl, housingMat);
        baseCollar.scale.set(0.22, 0.32, 0.22);
        baseCollar.position.set(-0.46, 0.16, 0);

        const arm = new THREE.Mesh(box, poleMat);
        arm.scale.set(0.62, 0.07, 0.08);
        arm.position.set(-0.18, height + 0.04, 0);

        const hood = new THREE.Mesh(box, housingMat);
        hood.scale.set(0.68, 0.08, 0.28);
        hood.position.set(0.02, height + 0.05, 0);

        lens = new THREE.Mesh(box, lensOnMat);
        lens.scale.set(0.56, 0.05, 0.21);
        lens.position.set(0.02, height - 0.01, 0);

        root.add(mast, baseCollar, arm, hood, lens);
      } else {
        // Ceiling fluorescent batten with recessed tube
        const batten = new THREE.Mesh(box, housingMat);
        batten.scale.set(1.22, 0.08, 0.28);
        batten.position.set(0, height + 0.04, 0);

        lens = new THREE.Mesh(box, lensOnMat);
        lens.scale.set(1.1, 0.05, 0.16);
        lens.position.set(0, height - 0.01, 0);

        root.add(batten, lens);
      }

      // Soft light corona just beneath the lens (scales with light state)
      const haloMat = new THREE.SpriteMaterial({
        map: blobTex,
        color: tint,
        transparent: true,
        opacity: isPole ? 0.52 : intensity < 0.5 ? 0.24 : 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(isPole ? 0.02 : 0, height - 0.08, 0);
      halo.scale.setScalar(isPole ? 1.55 : 1.15);
      root.add(halo);

      // Faint soft-edged volumetric air-haze cone beneath the fixture
      const coneH = Math.max(1.8, height - 0.06);
      const coneR = Math.min(radius * 0.54, coneH * 1.1);
      const coneBaseOpacity = isPole ? 0.14 : intensity < 0.5 ? 0.04 : 0.065;
      const coneMat = makeSoftConeMaterial(tint, coneBaseOpacity);
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(isPole ? 0.02 : 0, height - 0.04, 0);
      cone.scale.set(coneR, coneH, coneR);
      root.add(cone);

      this.group.add(root);
      this.lampVisuals.push({
        rt: l,
        group: root,
        lens,
        lensOnMat,
        halo,
        cone,
        coneBaseOpacity,
        isPole,
        tint,
      });
    }

    for (const c of sim.devices.cameras) {
      const { position: p, height } = c.def;
      const head = new THREE.Group();
      this.heads.set(p, head);
      const body = createProp('security-camera', { width: 0.62, height: 2.55, depth: 0.34 });
      body.position.set(-0.2, -2.22, 0);
      const indicator = new THREE.Mesh(box, offMat);
      indicator.scale.set(0.08, 0.08, 0.14);
      indicator.position.set(0.045, 0, 0);
      head.position.set(p.x, elevation(p) + height, p.z);
      head.add(body, indicator);
      this.group.add(head);
      this.updates.push((focus) => {
        head.visible = distance(p, focus) < 180;
        head.rotation.y = -c.facing;
        indicator.visible = c.mode === 'online';
        head.rotation.z = indicator.visible ? -0.22 : -1.25;
      });
    }

    const latch = std(0xbda17c, 0.35, 0.63);
    for (const door of sim.devices.doors) {
      const p = door.def.position;
      const frame = new THREE.Group();
      const panel = new THREE.Group();
      const cage = door.def.id === 'warehouse-cage';
      function piece(
        parent: THREE.Group,
        material: THREE.Material,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
      ) {
        const part = new THREE.Mesh(box, material);
        part.position.set(x, y, z);
        part.scale.set(w, h, d);
        part.castShadow = part.receiveShadow = true;
        parent.add(part);
      }
      if (cage) {
        for (let i = -2; i <= 2; i++) piece(panel, poleMat, i * 0.2, 1.25, 0, 0.046, 2.5, 0.055);
        for (const y of [0.1, 1, 2.4]) piece(panel, poleMat, 0, y, 0, 1, 0.06, 0.08);
      } else {
        piece(panel, doorSlab, 0, 1.4, 0, 0.99, 2.8, 0.16);
        for (const sign of [-1, 1]) {
          piece(panel, housingMat, 0, 1.5, sign * 0.09, 0.78, 2.35, 0.045);
          piece(panel, latch, 0.32, 1.13, sign * 0.15, 0.05, 0.36, 0.14);
        }
      }
      for (const sign of [-1, 1]) piece(frame, poleMat, sign * 0.48, 1.47, 0, 0.075, 2.94, 0.32);
      piece(frame, doorSlab, 0, 2.98, 0, 1, 0.42, 0.38);
      const signal = new THREE.Mesh(box, onMat);
      frame.position.set(p.x, elevation(p), p.z);
      if (cage || sim.world.tileAt({ ...p, z: p.z - 1 }).char === '#') frame.rotation.y = Math.PI / 2;
      let open = door.locked ? 0 : 1,
        lastTime = sim.time;
      signal.scale.set(0.86, 0.07, 0.34);
      signal.position.y = 2.84;
      frame.add(panel, signal);
      this.group.add(frame);
      this.updates.push(() => {
        if (sim.time < lastTime) open = door.locked ? 0 : 1;
        const step = Math.max(0, sim.time - lastTime) * 3;
        lastTime = sim.time;
        open =
          sim.time === 0 ? (door.locked ? 0 : 1) : THREE.MathUtils.clamp(open + (door.locked ? -step : step), 0, 1);
        panel.position.x = THREE.MathUtils.smoothstep(open, 0, 1) * 1.05;
        panel.visible = cage || open < 1;
        signal.material = door.locked ? offMat : onMat;
      });
    }
  }

  private configureSlot(slot: LampSlot, rt: LightRuntime) {
    const d = rt.def;
    const baseY = elevation(d.position);
    const mountY = baseY + d.height - 0.1;
    const isPole = d.fixture === 'pole';
    const lx = d.position.x + (isPole ? 0.02 : 0);
    const lz = d.position.z;

    slot.light.color.copy(visualLampColor(rt));
    slot.light.position.set(lx, mountY, lz);
    slot.target.position.set(lx, baseY, lz);
    slot.target.updateMatrixWorld();

    // Match Simulation.lightAt() ground radius with a downward SpotLight cone
    const drop = Math.max(1.2, d.height - 0.1);
    const angle = Math.min(Math.PI * 0.485, Math.atan2(d.radius * (isPole ? 1.06 : 1.32), drop));
    const reach = Math.hypot(d.radius, drop) * (isPole ? 1.24 : 1.36);
    slot.light.angle = angle;
    slot.light.penumbra = isPole ? 0.68 : 0.74;
    slot.light.decay = isPole ? 1.45 : 1.32;
    slot.light.distance = reach;

    if (slot.shadowed) {
      slot.light.shadow.camera.far = reach + 1;
      slot.light.shadow.camera.updateProjectionMatrix();
    }

    // Calibrated so gameplay light pools read dramatically against near-black unlit areas
    const scale = isPole ? 64 : d.position.floor === -1 ? 30 : 54;
    slot.peakIntensity = d.intensity * scale;
  }

  /** Temporarily configure lights around a security camera without disturbing desktop fade state. */
  renderFeedLights(focus: Point) {
    const housing = this.heads.get(focus);
    const visible = housing?.visible;
    if (housing) housing.visible = false;
    const saved = this.slots.map((s) => ({
      pos: s.light.position.clone(),
      peak: s.peakIntensity,
      decay: s.light.decay,
      tgt: s.target.position.clone(),
      color: s.light.color.clone(),
      intensity: s.light.intensity,
      distance: s.light.distance,
      angle: s.light.angle,
      penumbra: s.light.penumbra,
      far: s.light.shadow.camera.far,
    }));
    const near = this.sim.devices.lights
      .filter((l) => l.on && sameFloor(focus, l.def.position) && distance(l.def.position, focus) < 35)
      .sort((a, b) => distance(a.def.position, focus) - distance(b.def.position, focus));
    this.slots.forEach((slot, i) => {
      const l = near[i];
      if (!l) {
        slot.light.intensity = 0;
        return;
      }
      this.configureSlot(slot, l);
      slot.light.intensity = slot.peakIntensity;
    });
    return () => {
      if (housing) housing.visible = !!visible;
      this.slots.forEach((slot, i) => {
        const s = saved[i];
        slot.peakIntensity = s.peak;
        slot.light.decay = s.decay;
        slot.light.position.copy(s.pos);
        slot.target.position.copy(s.tgt);
        slot.target.updateMatrixWorld();
        slot.light.color.copy(s.color);
        slot.light.intensity = s.intensity;
        slot.light.distance = s.distance;
        slot.light.angle = s.angle;
        slot.light.penumbra = s.penumbra;
        if (slot.shadowed) {
          slot.light.shadow.camera.far = s.far;
          slot.light.shadow.camera.updateProjectionMatrix();
        }
      });
    };
  }

  update(focus: Point, dt = 1 / 60, time = 0) {
    for (const u of this.updates) u(focus);

    // 1. Update lamp fixtures, halos, and volumetric cones (instant dark when switched off!)
    for (const v of this.lampVisuals) {
      const p = v.rt.def.position;
      const dist = distance(p, focus);
      const visible = dist < 195 || v.rt.def.fixture === 'pole';
      v.group.visible = visible;
      if (!visible) continue;

      const lit = v.rt.on;
      if (!lit) {
        v.lens.material = unlitLens;
        v.halo.visible = false;
        v.cone.visible = false;
      } else {
        v.lens.material = v.lensOnMat;
        v.halo.visible = true;
        // Subtle power-on flicker right after switching back on
        let flick = 1;
        if (!this.reduced && v.rt.sinceToggle < 0.25) {
          flick = Math.sin(time * 70) > -0.2 ? 1 : 0.3;
        }
        v.cone.visible = dist < 46;
        if (v.cone.visible) {
          const mat = v.cone.material as THREE.ShaderMaterial;
          const distFade = THREE.MathUtils.smoothstep(46 - dist, 0, 14);
          mat.uniforms.uOpacity.value = v.coneBaseOpacity * flick * distFade;
        }
      }
    }

    // 2. Rank active lamps so every lamp illuminating `focus` in Simulation.lightAt() is guaranteed a slot,
    // while strictly preventing light leaks through floors or interior walls!
    const focusIndoor = this.sim.world.isIndoor(focus);
    const candidates: {
      rt: LightRuntime;
      priority: number;
      dist: number;
      litPlayer: boolean;
      allowUnshadowed: boolean;
    }[] = [];
    for (const l of this.sim.devices.lights) {
      if (!l.on) continue;
      const same = sameFloor(focus, l.def.position);
      const lampIndoor = l.def.fixture !== 'pole';
      // Never leak indoor lamps across floors, and never leak any lamp from another floor into an indoor room.
      if (!same && (focusIndoor || lampIndoor)) continue;

      const d = distance(l.def.position, focus);
      if (d > (same ? 42 : 28)) continue;

      const los = same && this.sim.world.hasLineOfSight(l.def.position, focus);
      let litPlayer = false;
      let contribution = 0;
      if (los && d < l.def.radius) {
        litPlayer = true;
        contribution = l.def.intensity * (1 - (d / l.def.radius) ** 2);
      }

      // Skip indoor lamps occluded behind walls when focus is indoors (prevents unshadowed wall bleed)
      if (focusIndoor && lampIndoor && !los) continue;
      // Outdoor pole lamps outside our walls shouldn't bleed into indoor rooms without LOS
      if (focusIndoor && !lampIndoor && !los && d < l.def.radius + 3) continue;

      // Priority: lighting player directly > same floor with LOS > outdoor visible > adjacent outdoor floor
      let priority = 0;
      if (litPlayer) {
        priority = 1000 + contribution * 200;
      } else if (same) {
        priority = (los ? 500 : 180) - d * 4;
      } else {
        priority = 60 - d * 2;
      }
      // Unshadowed slots may only hold lamps that won't bleed through walls onto focus
      const allowUnshadowed = !lampIndoor || los;
      candidates.push({ rt: l, priority, dist: d, litPlayer, allowUnshadowed });
    }
    candidates.sort((a, b) => b.priority - a.priority);

    const maxSlots = this.slots.length;
    const top = candidates.slice(0, maxSlots);
    this.desired.clear();
    for (const c of top) this.desired.add(c.rt);

    // Promote top shadowed candidates to shadowed slots while keeping existing assignments sticky
    const desiredShadow = new Set<LightRuntime>();
    for (let i = 0; i < Math.min(this.quality.shadowedLamps, top.length); i++) {
      desiredShadow.add(top[i].rt);
    }

    // Immediate kill for any slot whose assigned lamp was switched OFF (player toggle / EMP)
    for (const slot of this.slots) {
      if (slot.assigned && !slot.assigned.on) {
        slot.assigned = null;
        slot.pending = null;
        slot.weight = 0;
        slot.light.intensity = 0;
      }
      if (slot.pending && !slot.pending.on) {
        slot.pending = null;
      }
    }

    // Track which desired lamps are already held by an appropriate slot
    this.assignedSet.clear();
    for (const slot of this.slots) {
      const current = slot.pending ?? slot.assigned;
      if (!current) continue;
      const keep = this.desired.has(current) && (!slot.shadowed || desiredShadow.has(current));
      if (keep) {
        this.assignedSet.add(current);
      } else {
        // Evict smoothly (fade out)
        slot.pending = null;
      }
    }

    // Assign unassigned desiredShadow lamps to available shadowed slots first
    const unassignedShadow = top.filter((c) => desiredShadow.has(c.rt) && !this.assignedSet.has(c.rt));
    for (const cand of unassignedShadow) {
      // Find a shadowed slot that is free or fading out
      const slot =
        this.slots.find((s) => s.shadowed && !s.assigned && !s.pending) ??
        this.slots.find((s) => s.shadowed && !s.pending && (!s.assigned || !desiredShadow.has(s.assigned)));
      if (slot) {
        // If this lamp was sitting in an unshadowed slot, release the unshadowed slot immediately
        const prev = this.slots.find((s) => !s.shadowed && (s.assigned === cand.rt || s.pending === cand.rt));
        if (prev) {
          prev.assigned = null;
          prev.pending = null;
          prev.weight = 0;
          prev.light.intensity = 0;
        }
        if (!slot.assigned || cand.litPlayer) {
          slot.assigned = cand.rt;
          slot.pending = null;
          this.configureSlot(slot, cand.rt);
          slot.weight = cand.litPlayer ? Math.max(slot.weight, 0.35) : 0;
        } else {
          slot.pending = cand.rt;
        }
        this.assignedSet.add(cand.rt);
      }
    }

    // Assign remaining unassigned desired lamps to any free/evicted unshadowed slots
    const unassignedRest = top.filter((c) => !this.assignedSet.has(c.rt) && c.allowUnshadowed);
    for (const cand of unassignedRest) {
      const slot =
        this.slots.find((s) => !s.assigned && !s.pending) ??
        this.slots.find((s) => !s.pending && (!s.assigned || !this.desired.has(s.assigned)));
      if (!slot) break;
      if (!slot.assigned || cand.litPlayer) {
        slot.assigned = cand.rt;
        slot.pending = null;
        this.configureSlot(slot, cand.rt);
        slot.weight = cand.litPlayer ? Math.max(slot.weight, 0.35) : 0;
      } else {
        slot.pending = cand.rt;
      }
      this.assignedSet.add(cand.rt);
    }

    // Advance slot fades cleanly
    const fadeSpeed = Math.min(1, dt * 6.5);
    for (const slot of this.slots) {
      if (slot.pending) {
        // Fade old lamp down quickly, then swap cleanly to pending lamp
        slot.weight = Math.max(0, slot.weight - dt * 8);
        if (slot.weight <= 0.01) {
          slot.assigned = slot.pending;
          slot.pending = null;
          this.configureSlot(slot, slot.assigned);
          slot.weight = 0;
        }
      } else if (slot.assigned && this.desired.has(slot.assigned) && slot.assigned.on) {
        slot.weight += (1 - slot.weight) * fadeSpeed;
        if (slot.weight > 0.995) slot.weight = 1;
      } else {
        slot.weight = Math.max(0, slot.weight - dt * 6);
        if (slot.weight <= 0.005) {
          slot.assigned = null;
          slot.weight = 0;
        }
      }
      let flick = 1;
      if (slot.assigned && slot.assigned.sinceToggle < 0.25) {
        flick = Math.sin(time * 70) > -0.2 ? 1 : 0.25;
      }
      if (slot.assigned?.def.position.floor === -1 && !this.reduced) {
        const wave = Math.sin(time * 1.9 + slot.assigned.def.position.x * 0.34);
        if (wave > 0.83) flick = 0.15 + 0.3 * Math.abs(Math.sin(time * 13));
      }
      if (this.reduced) flick = 1;
      slot.light.intensity = slot.assigned ? slot.peakIntensity * slot.weight * flick : 0;
    }
  }
}
