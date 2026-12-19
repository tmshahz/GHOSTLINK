/**
 * Visuals for devices: light fixtures (+ real Three.js lights), security cameras,
 * the Ghostlink terminal and the exit door. Reads runtime state from the sim each frame.
 */
import * as THREE from 'three';
import type { Simulation } from '../sim/simulation';
import type { CameraRuntime, DoorRuntime, LightRuntime } from '../sim/types';
import { coneGradientTexture, emissive, PALETTE, std } from './materials';

interface LightVis {
  rt: LightRuntime;
  light: THREE.PointLight | THREE.SpotLight;
  baseIntensity: number;
  fixtureMat: THREE.MeshStandardMaterial;
  beam?: THREE.Mesh;
}

interface CameraVis {
  rt: CameraRuntime;
  head: THREE.Group;
  led: THREE.MeshStandardMaterial;
  debugCone: THREE.Mesh;
}

export class DevicesView {
  readonly group = new THREE.Group();
  private lights: LightVis[] = [];
  private cameras: CameraVis[] = [];
  private terminalGlow: { light: THREE.PointLight; id: string }[] = [];
  private doors: { rt: DoorRuntime; slab: THREE.Mesh; led: THREE.MeshStandardMaterial; axis: 'x' | 'z'; base: THREE.Vector3; open: number }[] = [];
  private debug = false;

  constructor(private sim: Simulation) {
    for (const rt of sim.devices.lights) this.buildLight(rt);
    for (const rt of sim.devices.cameras) this.buildCamera(rt);
    for (const t of sim.devices.terminals) {
      const l = new THREE.PointLight(PALETTE.ghost, 0.6, 2.2, 2);
      l.position.set(t.def.position.x + 0.3, 1.1, t.def.position.z);
      this.group.add(l);
      this.terminalGlow.push({ light: l, id: t.def.id });
    }
    for (const d of sim.devices.doors) {
      if (d.def.isExit) this.buildDoor(d.def.position, true);
      else this.buildSlidingDoor(d);
    }
  }

  setDebug(on: boolean) {
    this.debug = on;
  }

  update(time: number, dt = 1 / 60) {
    for (const d of this.doors) {
      const target = d.rt.locked ? 0 : 1;
      d.open += (target - d.open) * Math.min(1, dt * 5);
      const off = d.open * 0.92;
      d.slab.position.copy(d.base);
      if (d.axis === 'x') d.slab.position.x += off;
      else d.slab.position.z += off;
      d.led.emissive.setHex(d.rt.locked ? PALETTE.hostile : PALETTE.safe);
    }
    for (const v of this.lights) {
      const { rt } = v;
      let k = rt.on ? 1 : 0;
      // Fluorescent start-up flicker after being switched on.
      if (rt.on && rt.sinceToggle < 0.7 && rt.def.fixture === 'fluorescent') {
        k = Math.random() > 0.45 ? 1 : 0.1;
      }
      // Pole lamps buzz faintly.
      if (rt.on && rt.def.fixture === 'pole') k *= 0.94 + Math.sin(time * 37) * 0.03 + (Math.random() > 0.995 ? -0.5 : 0);
      v.light.intensity = v.baseIntensity * k;
      v.fixtureMat.emissiveIntensity = 2.2 * k;
      if (v.beam) v.beam.visible = k > 0.2;
    }
    for (const c of this.cameras) {
      c.head.rotation.y = -c.rt.facing;
      const color = c.rt.mode === 'online' ? PALETTE.hostile : c.rt.mode === 'looped' ? PALETTE.amber : 0x000000;
      c.led.emissive.setHex(color);
      c.led.emissiveIntensity = c.rt.mode === 'online' ? 1.5 + Math.sin(time * 4) * 1.2 : 1.5;
      c.debugCone.visible = this.debug && c.rt.mode === 'online';
    }
    for (const t of this.terminalGlow) {
      const inRange = this.sim.player.accessPoint === t.id;
      t.light.intensity = inRange ? 2.2 + Math.sin(time * 5) * 0.6 : 0.6;
    }
  }

  private buildLight(rt: LightRuntime) {
    const d = rt.def;
    const fixtureMat = emissive(d.color, 2.2);
    const pos = new THREE.Vector3(d.position.x, d.height, d.position.z);
    let light: THREE.PointLight | THREE.SpotLight;
    let base: number;
    let beam: THREE.Mesh | undefined;
    const r = d.radius;

    switch (d.fixture) {
      case 'pole': {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, d.height, 8), std(PALETTE.steel, 0.6, 0.5));
        pole.position.set(d.position.x, d.height / 2, d.position.z);
        pole.castShadow = true;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.35), fixtureMat);
        head.position.copy(pos).add(new THREE.Vector3(0.25, 0, 0));
        this.group.add(pole, head);
        const spot = new THREE.SpotLight(d.color, 1, r * 3, 0.95, 0.6, 1.4);
        spot.position.copy(head.position);
        spot.target.position.set(d.position.x + 0.6, 0, d.position.z);
        this.group.add(spot.target);
        light = spot;
        base = 120 * d.intensity;
        beam = this.beam(head.position, r * 0.95, d.height, d.color, 0.07);
        break;
      }
      case 'flood': {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.2), fixtureMat);
        box.position.copy(pos);
        this.group.add(box);
        const spot = new THREE.SpotLight(d.color, 1, r * 3, 0.85, 0.5, 1.4);
        spot.position.copy(pos);
        spot.target.position.set(d.position.x, 0, d.position.z + 2.2);
        this.group.add(spot.target);
        light = spot;
        base = 90 * d.intensity;
        beam = this.beam(pos, r * 0.8, d.height, d.color, 0.06, new THREE.Vector3(0, 0, 1.2));
        break;
      }
      case 'fluorescent': {
        const tube = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.18), fixtureMat);
        tube.position.copy(pos);
        this.group.add(tube);
        light = new THREE.PointLight(d.color, 1, r * 2.2, 1.6);
        light.position.copy(pos).add(new THREE.Vector3(0, -0.2, 0));
        base = 40 * d.intensity * (r / 4) ** 2;
        break;
      }
      case 'desk': {
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 10, 1, true), fixtureMat);
        shade.position.copy(pos);
        this.group.add(shade);
        light = new THREE.PointLight(d.color, 1, r * 2.2, 1.8);
        light.position.copy(pos);
        base = 9 * d.intensity;
        break;
      }
      default: {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), fixtureMat);
        bulb.position.copy(pos);
        this.group.add(bulb);
        light = new THREE.PointLight(d.color, 1, r * 2.2, 1.6);
        light.position.copy(pos);
        base = 15 * d.intensity;
      }
    }

    if (d.castShadow) {
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.bias = -0.0015;
      light.shadow.camera.near = 0.5;
    }
    this.group.add(light);
    this.lights.push({ rt, light, baseIntensity: base, fixtureMat, beam });
  }

  /** Fake volumetric light cone, visible against fog and rain. */
  private beam(top: THREE.Vector3, radius: number, height: number, color: number, opacity: number, lean = new THREE.Vector3()): THREE.Mesh {
    const geo = new THREE.ConeGeometry(radius, height, 24, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      map: coneGradientTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(top.x + lean.x / 2, top.y - height / 2, top.z + lean.z / 2);
    if (lean.lengthSq() > 0) m.rotation.x = Math.atan2(lean.z, height) * -1;
    this.group.add(m);
    return m;
  }

  private buildCamera(rt: CameraRuntime) {
    const d = rt.def;
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), std(PALETTE.metalDark, 0.6, 0.4));
    mount.position.set(d.position.x, d.height + 0.15, d.position.z);
    this.group.add(mount);

    const head = new THREE.Group();
    head.position.set(d.position.x, d.height, d.position.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.2), std(0xb9c0c7, 0.5, 0.3));
    body.position.x = 0.18;
    body.castShadow = true;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.06, 12), std(0x05070a, 0.15, 0.8));
    lens.rotation.z = Math.PI / 2;
    lens.position.x = 0.41;
    const led = emissive(PALETTE.hostile, 2);
    const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), led);
    ledMesh.position.set(0.3, 0.1, 0);
    head.add(body, lens, ledMesh);
    head.rotation.z = -0.35; // tilt down

    // Debug view cone (only in debug overlay; the desktop stays HUD-free)
    const coneGeo = new THREE.CircleGeometry(d.range, 24, -d.fov / 2, d.fov);
    coneGeo.rotateX(-Math.PI / 2);
    const debugCone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({ color: PALETTE.hostile, transparent: true, opacity: 0.12, depthWrite: false }),
    );
    debugCone.position.set(0, -d.height + 0.03, 0);
    debugCone.rotation.z = 0.35;
    const coneHolder = new THREE.Group();
    coneHolder.position.copy(head.position);
    coneHolder.add(debugCone);
    debugCone.rotation.set(0, 0, 0);
    debugCone.position.y = -d.height + 0.03;
    this.group.add(head, coneHolder);
    this.cameras.push({ rt, head, led, debugCone });
    // Keep the debug cone yaw in sync with the head
    const sync = () => (coneHolder.rotation.y = head.rotation.y);
    debugCone.onBeforeRender = sync;
  }

  /** Steel door on a 'D' tile: closed when locked, slides into the wall when unlocked. */
  private buildSlidingDoor(rt: DoorRuntime) {
    const tx = Math.floor(rt.def.position.x);
    const tz = Math.floor(rt.def.position.z);
    const w = this.sim.world;
    const horizontal = w.tile(tx - 1, tz).char === '#' || w.tile(tx + 1, tz).char === '#';
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(horizontal ? 0.98 : 0.14, 2.5, horizontal ? 0.14 : 0.98),
      std(0x4a535c, 0.4, 0.6),
    );
    const base = new THREE.Vector3(tx + 0.5, 1.25, tz + 0.5);
    slab.position.copy(base);
    slab.castShadow = slab.receiveShadow = true;
    const led = emissive(PALETTE.hostile, 2);
    const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.16), led);
    ledMesh.position.set(0, 0.95, 0);
    slab.add(ledMesh);
    // Frame posts either side
    const postMat = std(0x262c32, 0.6, 0.4);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? 0.08 : 0.2, 2.6, horizontal ? 0.2 : 0.08), postMat);
      post.position.set(tx + 0.5 + (horizontal ? s * 0.5 : 0), 1.3, tz + 0.5 + (horizontal ? 0 : s * 0.5));
      this.group.add(post);
    }
    this.group.add(slab);
    this.doors.push({ rt, slab, led, axis: horizontal ? 'x' : 'z', base, open: rt.locked ? 0 : 1 });
  }

  private buildDoor(p: { x: number; z: number }, isExit: boolean) {
    // Steel door set into the north wall of the tile.
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 0.12), std(0x3e464e, 0.45, 0.55));
    door.position.set(p.x, 1.15, Math.floor(p.z) + 0.08);
    door.castShadow = door.receiveShadow = true;
    this.group.add(door);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.06), std(0x8a949e, 0.3, 0.8));
    bar.position.set(p.x, 1.05, Math.floor(p.z) + 0.17);
    this.group.add(bar);
    if (isExit) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.05), emissive(PALETTE.safe, 1.8));
      sign.position.set(p.x, 2.55, Math.floor(p.z) + 0.1);
      this.group.add(sign);
    }
  }
}
