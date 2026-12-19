/**
 * Builds the static level from the ASCII map: floors, walls (with cutaway), props,
 * fence, truck, roof. Everything is procedural primitives (brief §5.4).
 */
import * as THREE from 'three';
import type { Vec2 } from '../../shared/events';
import type { LevelDefinition, RoomDefinition } from '../level/types';
import type { World } from '../sim/world';
import { chainLinkTexture, noiseTexture, PALETTE, std, emissive } from './materials';

const CUT_HEIGHT = 0.35;

interface Occluder {
  x: number;
  z: number;
  full: number;
  current: number;
  interiorId: string | null;
}

export class LevelMesh {
  readonly group = new THREE.Group();
  private walls: THREE.InstancedMesh;
  private occluders: Occluder[] = [];
  private roofs: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; id: string }[] = [];
  private rackLeds: THREE.InstancedMesh | null = null;
  private ledColors: THREE.Color[] = [];
  private tmp = new THREE.Object3D();
  /** Per room: indices of the walls on its camera-facing (south + east) sides. */
  private frontWalls = new Map<string, Set<number>>();

  constructor(private level: LevelDefinition, private world: World) {
    this.buildGround();
    this.walls = this.buildWalls();
    this.buildProps();
    this.buildFence();
    this.buildTruck();
    this.buildRoofs();
    this.indexFrontWalls();
  }

  /**
   * Walls to drop for each room: its south row and east column (the sides facing the camera).
   * Static per room, so walls only move when the player changes room, never while walking around.
   */
  private indexFrontWalls() {
    for (const r of this.level.rooms) {
      const set = new Set<number>();
      this.occluders.forEach((o, i) => {
        const tx = Math.floor(o.x);
        const tz = Math.floor(o.z);
        const south = tz === r.z + r.h && tx >= r.x - 1 && tx <= r.x + r.w;
        const east = tx === r.x + r.w && tz >= r.z - 1 && tz <= r.z + r.h;
        if (south || east) set.add(i);
      });
      this.frontWalls.set(r.id, set);
    }
  }

  /**
   * Indoors: drop the current room's camera-facing walls and fade the roof.
   * Outdoors: nothing moves (the renderer draws a silhouette when the player is hidden).
   */
  update(dt: number, _player: Vec2, room: RoomDefinition | null, inBuilding: string | null, time: number) {
    const k = 1 - Math.exp(-9 * dt);
    const cutSet = room ? this.frontWalls.get(room.id) : undefined;

    for (let i = 0; i < this.occluders.length; i++) {
      const o = this.occluders[i];
      const target = cutSet?.has(i) ? CUT_HEIGHT : o.full;
      if (Math.abs(o.current - target) > 0.001) {
        o.current += (target - o.current) * k;
        if (Math.abs(o.current - target) < 0.002) o.current = target;
        this.tmp.position.set(o.x, 0, o.z);
        this.tmp.scale.set(1, o.current, 1);
        this.tmp.updateMatrix();
        this.walls.setMatrixAt(i, this.tmp.matrix);
        this.walls.instanceMatrix.needsUpdate = true;
      }
    }

    for (const r of this.roofs) {
      const target = inBuilding === r.id ? 0 : 1;
      r.mat.opacity += (target - r.mat.opacity) * k;
      r.mesh.visible = r.mat.opacity > 0.02;
    }

    // Server rack LEDs blink.
    if (this.rackLeds) {
      const c = new THREE.Color();
      for (let i = 0; i < this.ledColors.length; i++) {
        const on = Math.sin(time * (2 + (i % 7)) + i * 1.7) > -0.2;
        c.copy(this.ledColors[i]).multiplyScalar(on ? 1 : 0.08);
        this.rackLeds.setColorAt(i, c);
      }
      this.rackLeds.instanceColor!.needsUpdate = true;
    }
  }

  private buildGround() {
    const { width, height } = this.world;
    const asphaltTex = noiseTexture('asphalt', { base: PALETTE.asphalt, variance: 0.06, stains: 40 });
    asphaltTex.repeat.set(width / 4, height / 4);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(width + 40, height + 40), std(0xffffff, 0.95, 0, { map: asphaltTex }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(width / 2, 0, height / 2);
    ground.receiveShadow = true;
    asphaltTex.repeat.set((width + 40) / 4, (height + 40) / 4);
    this.group.add(ground);

    // Puddles: glossy dark patches that pick up specular highlights from lights.
    const puddleMat = std(0x2a3036, 0.1, 0.3, { transparent: true, opacity: 0.55 });
    const rnd = mulberry(7);
    for (let i = 0; i < 10; i++) {
      for (let tries = 0; tries < 20; tries++) {
        const x = 1 + rnd() * (width - 2);
        const z = 13 + rnd() * (height - 15);
        if (!this.world.isWalkable({ x, z }) || this.world.isIndoor({ x, z })) continue;
        const p = new THREE.Mesh(new THREE.CircleGeometry(0.35 + rnd() * 0.6, 18), puddleMat);
        p.rotation.x = -Math.PI / 2;
        p.scale.set(1, 0.5 + rnd() * 0.6, 1);
        p.position.set(x, 0.006, z);
        p.receiveShadow = true;
        this.group.add(p);
        break;
      }
    }

    // Indoor floors
    const concreteTex = noiseTexture('concrete', { base: PALETTE.concrete, variance: 0.05, stains: 25 });
    for (const r of this.level.interiors) {
      const tex = concreteTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(r.w / 3, r.h / 3);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), std(0xffffff, 0.8, 0.02, { map: tex }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(r.x + r.w / 2, 0.01, r.z + r.h / 2);
      floor.receiveShadow = true;
      this.group.add(floor);
    }

    // Loading dock markings (hazard stripes in front of the loading door + metal thresholds)
    const stripe = std(PALETTE.markings, 0.9);
    const threshold = std(PALETTE.steel, 0.45, 0.6);
    this.forEachTile((ch, x, z) => {
      if (ch === '_' || ch === 'X') {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 1), threshold);
        m.position.set(x + 0.5, 0.015, z + 0.5);
        m.receiveShadow = true;
        this.group.add(m);
      }
      if (ch === '_' && this.world.tile(x, z + 1).char === ',') {
        for (let i = 0; i < 2; i++) {
          const s = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 1.6), stripe);
          s.rotation.x = -Math.PI / 2;
          s.rotation.z = 0.6;
          s.position.set(x + 0.25 + i * 0.5, 0.012, z + 1.9);
          this.group.add(s);
        }
      }
    });
  }

  private buildWalls(): THREE.InstancedMesh {
    const tiles: Occluder[] = [];
    this.forEachTile((ch, x, z) => {
      if (ch !== '#') return;
      const interior = this.world.interiorAt({ x: x + 0.5, z: z + 0.5 });
      const full = interior ? interior.wallHeight : 2.6;
      tiles.push({ x: x + 0.5, z: z + 0.5, full, current: full, interiorId: interior?.id ?? null });
    });
    // Unit box with its base at y=0 so scaling y changes height from the floor.
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const tex = noiseTexture('wall', { base: 0xa0a8b0, variance: 0.08, stains: 30 });
    const mat = std(0xffffff, 0.92, 0.02, { map: tex });
    const mesh = new THREE.InstancedMesh(geo, mat, tiles.length);
    const color = new THREE.Color();
    const rnd = mulberry(3);
    tiles.forEach((t, i) => {
      this.tmp.position.set(t.x, 0, t.z);
      this.tmp.scale.set(1, t.full, 1);
      this.tmp.updateMatrix();
      mesh.setMatrixAt(i, this.tmp.matrix);
      color.set(t.interiorId ? PALETTE.wallOuter : PALETTE.wallInner);
      color.multiplyScalar(0.92 + rnd() * 0.12);
      mesh.setColorAt(i, color);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.occluders = tiles;
    this.group.add(mesh);
    return mesh;
  }

  private buildProps() {
    const rnd = mulberry(11);
    const crateMat = std(PALETTE.crate, 0.88);
    const crateStrap = std(0x1c2018, 0.7, 0.3);
    const deskMat = std(PALETTE.desk, 0.7, 0.15);
    const monitorMat = std(0x0c0f12, 0.4, 0.3);
    const screenDim = emissive(0x3a6f8a, 0.6);
    const screenGhost = emissive(PALETTE.ghost, 1.6);
    const ledPositions: THREE.Vector3[] = [];
    const rackMat = std(PALETTE.rack, 0.5, 0.5);
    const shelfMat = std(0x3b3f3a, 0.8, 0.3);
    const vendMat = std(0x1d2a38, 0.5, 0.4);

    this.forEachTile((ch, x, z) => {
      const cx = x + 0.5;
      const cz = z + 0.5;
      if (ch === 'C') {
        const s = 0.82 + rnd() * 0.12;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(s, 0.95, s), crateMat);
        crate.position.set(cx, 0.475, cz);
        crate.rotation.y = (rnd() - 0.5) * 0.25;
        crate.castShadow = crate.receiveShadow = true;
        const strap = new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, 0.08, s + 0.02), crateStrap);
        strap.position.y = 0.15;
        crate.add(strap);
        this.group.add(crate);
      }
      if (ch === 'k' || ch === 'A') {
        const desk = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.78, 0.8), deskMat);
        desk.position.set(cx, 0.39, cz);
        desk.castShadow = desk.receiveShadow = true;
        this.group.add(desk);
        if (ch === 'A' || rnd() > 0.45) {
          const mon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.06), monitorMat);
          mon.position.set(cx, 0.98, cz);
          mon.castShadow = true;
          const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.28), ch === 'A' ? screenGhost : screenDim);
          screen.position.z = 0.032;
          mon.add(screen);
          // Face the room: terminal on the west wall faces east.
          mon.rotation.y = ch === 'A' ? Math.PI / 2 : 0;
          this.group.add(mon);
        }
      }
      if (ch === 'R' || ch === 'S' || ch === 'V') {
        const h = ch === 'R' ? 2.2 : ch === 'S' ? 2.0 : 1.9;
        const mat = ch === 'R' ? rackMat : ch === 'S' ? shelfMat : vendMat;
        const body = new THREE.Mesh(new THREE.BoxGeometry(ch === 'V' ? 0.8 : 0.96, h, ch === 'V' ? 0.8 : 0.96), mat);
        body.position.set(cx, h / 2, cz);
        body.castShadow = body.receiveShadow = true;
        this.group.add(body);
        if (ch === 'S') {
          for (let i = 1; i < 4; i++) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.5 + rnd() * 0.3, 0.3, 0.6), crateMat);
            box.position.set(cx + (rnd() - 0.5) * 0.2, i * 0.5 + 0.15, cz);
            this.group.add(box);
          }
        }
        if (ch === 'V') {
          const front = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.2), emissive(0x8fc4ff, 1.4));
          front.position.set(cx - 0.41, 1.1, cz);
          front.rotation.y = -Math.PI / 2;
          this.group.add(front);
        }
      }
      if (ch === 'R') {
        for (let i = 0; i < 16; i++) {
          const side = i % 2 === 0 ? -0.505 : 0.505;
          ledPositions.push(new THREE.Vector3(cx + side, 0.35 + Math.floor(i / 2) * 0.22, cz - 0.3 + rnd() * 0.6));
        }
      }
    });

    if (ledPositions.length) {
      const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.03, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff }), ledPositions.length);
      const palette = [new THREE.Color(PALETTE.safe), new THREE.Color(PALETTE.ghost), new THREE.Color(PALETTE.amber)];
      ledPositions.forEach((p, i) => {
        this.tmp.position.copy(p);
        this.tmp.scale.set(1, 1, 1);
        this.tmp.updateMatrix();
        leds.setMatrixAt(i, this.tmp.matrix);
        const roll = rnd();
        const c = palette[roll < 0.55 ? 0 : roll < 0.85 ? 1 : 2];
        this.ledColors.push(c.clone());
        leds.setColorAt(i, c);
      });
      this.rackLeds = leds;
      this.group.add(leds);
    }
  }

  private buildFence() {
    const tex = chainLinkTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.6, color: 0x9aa4ae });
    const postMat = std(PALETTE.steel, 0.5, 0.6);
    const H = 2.4;
    this.forEachTile((ch, x, z) => {
      if (ch !== 'F') return;
      const isF = (dx: number, dz: number) => this.world.tile(x + dx, z + dz).char === 'F';
      const horiz = isF(-1, 0) || isF(1, 0);
      const vert = isF(0, -1) || isF(0, 1);
      const addPanel = (rotY: number) => {
        const t = tex.clone();
        t.needsUpdate = true;
        t.repeat.set(2, H * 2);
        const m = mat.clone();
        m.map = t;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(1, H), m);
        p.position.set(x + 0.5, H / 2, z + 0.5);
        p.rotation.y = rotY;
        p.castShadow = true;
        this.group.add(p);
      };
      if (horiz) addPanel(0);
      if (vert) addPanel(Math.PI / 2);
      if ((x + z) % 2 === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, H + 0.2, 6), postMat);
        post.position.set(x + 0.5, (H + 0.2) / 2, z + 0.5);
        post.castShadow = true;
        this.group.add(post);
      }
    });
  }

  private buildTruck() {
    const cells: { x: number; z: number }[] = [];
    this.forEachTile((ch, x, z) => ch === 'T' && cells.push({ x, z }));
    if (!cells.length) return;
    const x0 = Math.min(...cells.map((c) => c.x));
    const x1 = Math.max(...cells.map((c) => c.x)) + 1;
    const z0 = Math.min(...cells.map((c) => c.z));
    const z1 = Math.max(...cells.map((c) => c.z)) + 1;
    const len = x1 - x0;
    const wid = z1 - z0;
    const g = new THREE.Group();
    g.position.set(x0, 0, z0 + wid / 2);
    const body = new THREE.Mesh(new THREE.BoxGeometry(len * 0.72, 2.1, wid * 0.92), std(0x3a4249, 0.75, 0.2));
    body.position.set(len * 0.36, 1.45, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(len * 0.24, 1.6, wid * 0.9), std(PALETTE.truck, 0.6, 0.3));
    cab.position.set(len * 0.86, 1.2, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, wid * 0.8), std(0x0a1218, 0.1, 0.8));
    glass.position.set(len * 0.98, 1.55, 0);
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(len * 0.98, 0.35, wid * 0.7), std(0x15181b, 0.8, 0.3));
    chassis.position.set(len * 0.5, 0.55, 0);
    for (const m of [body, cab, glass, chassis]) {
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = std(0x0c0d0f, 0.9);
    for (const wx of [0.18, 0.55, 0.88]) {
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(len * wx, 0.42, s * wid * 0.42);
        w.castShadow = true;
        g.add(w);
      }
    }
    const tail = emissive(PALETTE.hostile, 2.2);
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.22), tail);
      t.position.set(0.0, 0.75, s * wid * 0.35);
      g.add(t);
    }
    this.group.add(g);
  }

  private buildRoofs() {
    for (const r of this.level.interiors) {
      const mat = std(0x262b31, 0.9, 0.1, { transparent: true, opacity: 1 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.25, r.h), mat);
      roof.position.set(r.x + r.w / 2, r.wallHeight + 0.125, r.z + r.h / 2);
      roof.castShadow = true;
      roof.receiveShadow = true;
      // Rooftop clutter: AC units and vents so the roof reads as a roof.
      const unitMat = std(0x3d454d, 0.7, 0.3);
      const rnd = mulberry(21);
      for (let i = 0; i < 5; i++) {
        const u = new THREE.Mesh(new THREE.BoxGeometry(1 + rnd() * 1.4, 0.6 + rnd() * 0.5, 1 + rnd()), unitMat.clone());
        (u.material as THREE.MeshStandardMaterial).transparent = true;
        u.position.set((rnd() - 0.5) * (r.w - 4), 0.45, (rnd() - 0.5) * (r.h - 4));
        u.castShadow = true;
        roof.add(u);
      }
      roof.traverse((o) => {
        if (o instanceof THREE.Mesh && o !== roof) {
          // Children share the roof's fade
          o.onBeforeRender = () => ((o.material as THREE.MeshStandardMaterial).opacity = mat.opacity);
        }
      });
      this.roofs.push({ mesh: roof, mat, id: r.id });
      this.group.add(roof);
    }
  }

  private forEachTile(fn: (ch: string, x: number, z: number) => void) {
    this.level.tiles.forEach((row, z) => {
      for (let x = 0; x < row.length; x++) fn(row[x], x, z);
    });
  }
}

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
