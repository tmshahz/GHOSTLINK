import * as THREE from 'three';
import type { FrameTarget } from '../../shared/events';
import { elevation, sameFloor, type Point } from '../level/types';
import type { Simulation } from '../sim/simulation';
import { FEED_PITCH } from '../stealth/cameras';
import { distance } from '../stealth/perception';
import { Atmosphere } from './atmosphere';
import { CameraRig } from './cameraRig';
import { headland } from './horizon';
import { lightning } from '../sim/weather';
import { Signals } from './signals';
import { Actor } from './characters';
import { DevicesView } from './devicesView';
import { FlashlightsView } from './flashlights';
import { ItemsWithEffects } from './itemEffects';
import { LevelMesh } from './levelMesh';
import { PostProcess } from './postProcess';
import { getQualityConfig, type QualityConfig } from './quality';
import { MAX_REFL_LAMPS, type ReflectionLamp } from './surfaces';

const BG_OUTDOOR = new THREE.Color(0x04080f);
const BG_INDOOR = new THREE.Color(0x020407);
const FOG_OUTDOOR = new THREE.Color(0x0e1a2a); // Near the sky, so far buildings fade into haze, not into black
const FOG_INDOOR = new THREE.Color(0x020508);

const NIGHT = { sky: new THREE.Color(0x3a628d), ground: new THREE.Color(0x141c26), level: 0.5 };
const room = (sky: number, ground: number, level: number) => ({
  sky: new THREE.Color(sky),
  ground: new THREE.Color(ground),
  level,
});
/** Lamplight bouncing off each building's own walls. Without it only the pool under a lamp exists. */
const BOUNCE: Record<string, typeof NIGHT> = {
  house: room(0xffd2a0, 0x6b4a30, 2.1),
  warehouse: room(0xa8c4e6, 0x34414f, 2.3),
  pumps: room(0x9adcc6, 0x2b4c43, 2.6),
};
const OTHER_ROOM = room(0xa9c4dc, 0x28323c, 1.5);
/** The dungeon stays almost black, whatever its lamps do. */
const DUNGEON = room(0x7a5048, 0x1a1111, 0.7);
/** What is left of the bounce where every lamp is out: enough to walk by, clearly darker than a lit room. */
const LIGHTS_OUT = 0.3;
const BOUNCE_REACH = 13;

export class GameView {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  brightness = 1;
  reduced = false;
  quality: QualityConfig = getQualityConfig();
  private level: LevelMesh;
  private devices: DevicesView;
  private flashlights: FlashlightsView;
  private atmosphere: Atmosphere;
  private post: PostProcess | null = null;
  private player = new Actor('operative');
  private guards: Actor[];
  private silhouettes: THREE.InstancedMesh;
  private prisoner = new Actor('prisoner');
  private signals: Signals;
  private effects: ItemsWithEffects;
  private cones: THREE.Mesh[] = [];
  private debug = false;
  private lens = new THREE.PerspectiveCamera(60, 16 / 9, 0.09, 80);
  private buffer = document.createElement('canvas');

  private hemi: THREE.HemisphereLight;
  private moon: THREE.DirectionalLight;
  private rimLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private indoorBlend = 0;
  private bounce = 1;
  private reflLamps: ReflectionLamp[] = Array.from({ length: MAX_REFL_LAMPS }, () => ({
    x: 0,
    y: -100,
    z: 0,
    intensity: 0,
    r: 0,
    g: 0,
    b: 0,
  }));
  private reflTmpColor = new THREE.Color();

  constructor(
    private sim: Simulation,
    container: HTMLElement,
  ) {
    container.appendChild(this.renderer.domElement);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.buffer.width = 320;
    this.buffer.height = 180;

    this.scene.background = BG_OUTDOOR.clone();
    this.fog = new THREE.FogExp2(FOG_OUTDOOR.getHex(), 0.0155);
    this.scene.fog = this.fog;

    // Low nocturnal ambient: unlit areas read dark; contrast comes from pools of light.
    this.hemi = new THREE.HemisphereLight(0x3a628d, 0x0a1119, 0.32);
    this.moon = new THREE.DirectionalLight(0x5c8dc4, 0.42);
    // Low over the water, so the fronts you approach from the dock catch it.
    this.moon.position.set(-20, 17, 24);
    // Tiny, short-range cool silhouette fill tucked behind the operative so they never vanish in pitch dark
    this.rimLight = new THREE.PointLight(0x5a9ec4, 0.45, 2.2, 2.0);
    this.scene.add(this.hemi, this.moon, this.rimLight);
    if (sim.level.id === 'estate') this.scene.add(headland());

    this.level = new LevelMesh(sim.world);
    this.devices = new DevicesView(sim, this.quality);
    this.flashlights = new FlashlightsView(sim, this.quality);
    this.atmosphere = new Atmosphere(sim.world, this.quality.rainDrops);
    this.signals = new Signals(sim);
    this.scene.add(this.signals.root);
    this.effects = new ItemsWithEffects(sim);
    this.scene.add(
      this.prisoner.rig.root,
      this.player.rig.root,
      this.level.group,
      this.devices.group,
      this.flashlights.group,
      this.atmosphere.group,
      this.effects.group,
    );
    this.silhouettes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x242c38 }),
      sim.guards.guards.length * 5,
    );
    this.silhouettes.frustumCulled = false;
    this.scene.add(this.silhouettes);
    this.guards = sim.guards.guards.map((g, i) => {
      const type = sim.level.guards[i].type;
      const actor = new Actor(type === 'heavy' ? 'guard-heavy' : type === 'commander' ? 'colonel' : 'guard');
      const geo = new THREE.CircleGeometry(g.visionRange, 24, -g.visionFov / 2, g.visionFov).rotateX(-Math.PI / 2);
      const cone = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0xffac43, transparent: true, opacity: 0.16, depthWrite: false }),
      );
      this.cones.push(cone);
      this.scene.add(actor.rig.root, cone);
      return actor;
    });
    this.resize();
    if (this.quality.postProcess) {
      this.post = new PostProcess(this.renderer, this.scene, this.rig.camera, this.quality);
    }
    window.addEventListener('resize', () => this.resize());
  }

  applyQuality() {
    const next = getQualityConfig();
    if (next.tier === this.quality.tier) return;
    this.quality = next;
    for (const { group } of [this.devices, this.flashlights, this.atmosphere]) {
      this.scene.remove(group);
      group.traverse((o) => {
        if (o instanceof THREE.Light) o.dispose();
        if (
          o instanceof THREE.Mesh ||
          o instanceof THREE.LineSegments ||
          o instanceof THREE.Points ||
          o instanceof THREE.Sprite
        ) {
          o.geometry.dispose();
          const materials = Array.isArray(o.material) ? o.material : [o.material];
          materials.forEach((m) => m.dispose());
        }
      });
    }
    this.post?.dispose();
    this.post = null;
    this.resize();
    this.devices = new DevicesView(this.sim, next);
    this.flashlights = new FlashlightsView(this.sim, next);
    this.atmosphere = new Atmosphere(this.sim.world, next.rainDrops);
    this.scene.add(this.devices.group, this.flashlights.group, this.atmosphere.group);
    this.post = new PostProcess(this.renderer, this.scene, this.rig.camera, next);
  }

  setDebug(on: boolean) {
    this.debug = on;
  }

  private resize() {
    const cap = this.quality.pixelRatioCap;
    const maxPx = this.quality.maxPixels;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, cap, Math.sqrt(maxPx / Math.max(1, innerWidth * innerHeight))),
    );
    this.renderer.setSize(innerWidth, innerHeight);
    this.rig.camera.aspect = innerWidth / innerHeight;
    this.post?.resize(innerWidth, innerHeight);
  }

  /** How much lamplight reaches a spot indoors, 1 by a lit lamp down to LIGHTS_OUT with none near. */
  private bounceAt(p: Point) {
    const home = this.sim.world.interiorAt(p)?.id;
    let near = 0;
    for (const { on, def } of this.sim.devices.lights) {
      if (!on || def.fixture === 'pole' || !sameFloor(def.position, p)) continue;
      if (this.sim.world.interiorAt(def.position)?.id !== home) continue;
      near = Math.max(near, 1 - distance(def.position, p) / BOUNCE_REACH);
    }
    return LIGHTS_OUT + (1 - LIGHTS_OUT) * Math.min(1, near * 1.8);
  }

  private applyEnvironment(indoorAmount: number, at: Point, bounce: number) {
    const inside = elevation(at) < 0 ? DUNGEON : (BOUNCE[this.sim.world.interiorAt(at)?.id ?? ''] ?? OTHER_ROOM);
    const level = inside === DUNGEON ? inside.level : inside.level * bounce;
    this.hemi.color.copy(NIGHT.sky).lerp(inside.sky, indoorAmount);
    this.hemi.groundColor.copy(NIGHT.ground).lerp(inside.ground, indoorAmount);
    this.hemi.intensity = THREE.MathUtils.lerp(NIGHT.level, level, indoorAmount);
    this.moon.intensity = THREE.MathUtils.lerp(1.15, 0.0, indoorAmount);
    (this.scene.background as THREE.Color).copy(BG_OUTDOOR).lerp(BG_INDOOR, indoorAmount);
    this.fog.color.copy(FOG_OUTDOOR).lerp(FOG_INDOOR, indoorAmount);
    this.fog.density = THREE.MathUtils.lerp(0.0118, 0.019, indoorAmount);
  }

  private prepare(focus: Point, dt: number, time: number, feed = false) {
    this.signals.update(feed);
    const q = this.sim.operation?.prisoner;
    const root = this.prisoner.rig.root;
    root.visible = !!q && !q.rescued && distance(q.position, focus) < 165;
    if (q && root.visible) {
      root.position.set(q.position.x, elevation(q.position), q.position.z);
      root.rotation.y = -q.facing;
      const travel = this.sim.player.travel;
      if (q.following && travel) {
        const {
          link: { to },
          start,
          duration,
        } = travel;
        root.position.lerp(
          new THREE.Vector3(to.x, elevation(to), to.z),
          THREE.MathUtils.smoothstep(this.sim.time, start, start + duration),
        );
      }
      this.prisoner.animate(
        q.following ? 'hold-hand' : 'hide',
        this.sim.time,
        q.following ? Math.min(1, Math.hypot(this.sim.player.velocity.x, this.sim.player.velocity.z) / 3) : 0,
      );
    }
    // Gather nearest active outdoor lamps for wet-puddle & water reflections
    let rCount = 0;
    const nearLamps = this.sim.devices.lights
      .filter((l) => l.on && l.def.fixture === 'pole' && distance(l.def.position, focus) < 52)
      .sort((a, b) => distance(a.def.position, focus) - distance(b.def.position, focus));
    for (let i = 0; i < MAX_REFL_LAMPS; i++) {
      const slot = this.reflLamps[i];
      const l = nearLamps[i];
      if (l) {
        this.reflTmpColor.setHex(l.def.color).lerp(new THREE.Color(0xff8e36), 0.55);
        slot.x = l.def.position.x;
        slot.y = elevation(l.def.position) + l.def.height;
        slot.z = l.def.position.z;
        slot.intensity = l.def.intensity * 1.4;
        slot.r = this.reflTmpColor.r;
        slot.g = this.reflTmpColor.g;
        slot.b = this.reflTmpColor.b;
        rCount++;
      } else {
        slot.intensity = 0;
      }
    }
    this.level.update(
      focus,
      this.sim.items.dungeonDestroyed,
      this.sim.operation?.stolen,
      time,
      rCount > 0 ? this.reflLamps : [],
    );
    if (!feed) {
      this.devices.reduced = this.reduced;
      this.devices.update(focus, dt, time);
      this.flashlights.update(focus, this.rig.camera.position, dt, time);
    } else {
      this.flashlights.update(focus, this.lens.position, 0.05, time);
    }
    let distant = 0;
    const matrix = new THREE.Matrix4();
    this.sim.guards.guards.forEach((g, i) => {
      const actor = this.guards[i];
      const range = distance(g.position, focus);
      actor.rig.root.visible = range < 52;
      if (range >= 52 && range < 185) {
        const { x, z } = g.position;
        const block = (w: number, h: number, d: number, y: number, side = 0) => {
          matrix.makeScale(w, h, d).premultiply(new THREE.Matrix4().makeRotationY(-g.facing));
          matrix.setPosition(x - side * Math.sin(g.facing), elevation(g.position) + y, z + side * Math.cos(g.facing));
          this.silhouettes.setMatrixAt(distant++, matrix);
        };
        if (g.mood === 'down') block(1.6, 0.28, 0.48, 0.16);
        else {
          block(0.32, 0.75, g.heavy ? 0.65 : 0.51, 1.18);
          block(0.24, 0.31, 0.23, 1.7);
          for (const side of [-1, 1]) block(0.19, 0.82, 0.16, 0.41, 0.12 * side);
          block(0.34, 0.08, 0.27, 1.84);
        }
      }
      if (actor.rig.root.visible) actor.guard(g, this.sim.time);
      const cone = this.cones[i];
      cone.visible = this.debug && !feed;
      if (cone.visible) {
        cone.position.set(g.position.x, elevation(g.position) + 0.04, g.position.z);
        cone.rotation.y = -g.facing;
      }
    });
    this.silhouettes.count = distant;
    this.silhouettes.instanceMatrix.needsUpdate = true;
  }

  render(dt: number, time: number) {
    const p = this.sim.player;
    const indoor = this.sim.world.isIndoor(p.position) ? 1 : 0;
    this.indoorBlend += (indoor - this.indoorBlend) * Math.min(1, dt * 6);
    if (indoor) this.bounce += (this.bounceAt(p.position) - this.bounce) * Math.min(1, dt * 5);
    this.applyEnvironment(this.indoorBlend, p.position, this.bounce);
    const flash = this.reduced ? 0 : lightning(this.sim.time) * (1 - this.indoorBlend);
    this.moon.intensity += flash * 6;
    this.hemi.intensity += flash * 1.4;
    (this.scene.background as THREE.Color)
      .setHex(0x16273c)
      .lerp(BG_INDOOR, this.indoorBlend)
      .multiplyScalar(1 + flash * 8);

    this.prepare(p.position, dt, time);
    this.player.player(p, this.sim.time, this.sim.operation?.prisoner.following);
    const showPlayer = this.rig.follow(this.sim, this.player.rig.root.position, dt, this.player.rig.eyeHeight);
    this.player.rig.root.visible = showPlayer;
    const camera = this.rig.camera;
    if (this.sim.mission.status === 'briefing') {
      const x = p.position.x,
        z = p.position.z,
        drift = Math.sin(time * 0.12);
      camera.position.set(x - 2.7 + drift * 0.5, 1.36 + drift * 0.1, z + 4.8);
      camera.lookAt(x - 2.35, 1.32, z - 4.5);
      camera.updateMatrixWorld();
    } else if (p.hit && this.sim.time - p.hit.at < 0.23) {
      camera.rotateX((this.reduced ? 0.012 : 0.05) * Math.sin(((this.sim.time - p.hit.at) * Math.PI) / 0.23));
    }

    // Position subtle operative silhouette rim slightly behind shoulders toward camera
    if (showPlayer) {
      const pr = this.player.rig.root.position;
      const cam = this.rig.camera.position;
      const dx = cam.x - pr.x;
      const dz = cam.z - pr.z;
      const len = Math.hypot(dx, dz) || 1;
      this.rimLight.position.set(
        pr.x + (dx / len) * 0.65,
        pr.y + this.player.rig.eyeHeight * 0.85 + 0.25,
        pr.z + (dz / len) * 0.65,
      );
      this.rimLight.intensity = 0.55;
    } else {
      this.rimLight.intensity = 0;
    }

    this.effects.reduced = this.reduced;
    this.effects.update(time);
    this.atmosphere.update(dt, time, indoor > 0.5, p.position);
    if (this.post) {
      this.post.render(time, this.brightness);
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.rig.camera);
    }
  }

  /** Render into the lower-left viewport just before the desktop redraw. No resize or second GL context. */
  frame() {
    const camera = this.sim.watched;
    if (!camera) return null;
    const { def, facing } = camera,
      p = def.position,
      c = this.lens;
    c.position.set(p.x, elevation(p) + def.height, p.z);
    c.rotation.set(FEED_PITCH, -facing - Math.PI / 2, 0, 'YXZ');
    c.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(def.fov / 2) * 9) / 16));
    c.far = def.range + 1;
    c.updateProjectionMatrix();

    // Security cameras see in the dark: lift the picture so a guard is easy to spot and tag on a phone.
    const prevSky = this.hemi.color.clone();
    const prevGround = this.hemi.groundColor.clone();
    const prevHemi = this.hemi.intensity;
    const prevMoon = this.moon.intensity;
    const prevRim = this.rimLight.intensity;
    const prevExp = this.renderer.toneMappingExposure;
    const camIndoor = this.sim.world.isIndoor(p) ? 1 : 0;
    this.applyEnvironment(camIndoor, p, camIndoor ? this.bounceAt(p) : 1);
    this.hemi.intensity = Math.max(this.hemi.intensity, 3.2);
    this.rimLight.intensity = 0;
    this.renderer.toneMappingExposure = camIndoor ? 1.8 : 2.3;

    this.prepare(p, 0, this.sim.time, true);
    const restoreFeedLights = this.devices.renderFeedLights(p);
    this.player.rig.root.visible = true;
    const r = this.renderer,
      ratio = r.getPixelRatio(),
      width = 320,
      height = 180;
    const viewport = r.getViewport(new THREE.Vector4());
    r.setRenderTarget(null);
    r.setViewport(0, 0, width / ratio, height / ratio);
    r.render(this.scene, c);
    const sensor = this.buffer.getContext('2d')!;
    const copy = () =>
      sensor.drawImage(r.domElement, 0, r.domElement.height - height, width, height, 0, 0, width, height);
    copy();
    if (!camIndoor) {
      // Night-vision gain: add the picture to itself so unlit ground still shows who is walking on it.
      sensor.globalCompositeOperation = 'lighter';
      copy();
      sensor.globalCompositeOperation = 'source-over';
    }
    r.setViewport(viewport);
    restoreFeedLights();

    // Restore desktop lighting immediately before desktop render()
    this.hemi.color.copy(prevSky);
    this.hemi.groundColor.copy(prevGround);
    this.hemi.intensity = prevHemi;
    this.moon.intensity = prevMoon;
    this.rimLight.intensity = prevRim;
    this.renderer.toneMappingExposure = prevExp;

    const targets: FrameTarget[] = this.sim.visibleGuards().map((g) => {
      const pos = g.position;
      const head = new THREE.Vector3(pos.x, elevation(pos) + (g.mood === 'down' ? 0.48 : 1.86), pos.z).project(c);
      const foot = new THREE.Vector3(pos.x, elevation(pos), pos.z).project(c);
      const clamp = (n: number) => THREE.MathUtils.clamp(n, 0, 1);
      const u = 0.5 + (head.x + foot.x) / 4,
        v = clamp(0.5 - head.y / 2),
        half = Math.max(0.018, (head.y - foot.y) * 0.065);
      return {
        enemyId: g.id,
        tagged: !!g.tagged,
        box: [clamp(u - half), v, clamp(u + half) - clamp(u - half), clamp(0.5 - foot.y / 2) - v],
      };
    });
    return {
      type: 'CAMERA_FRAME' as const,
      cameraId: def.id,
      time: this.sim.time,
      width,
      height,
      targets,
      image: this.buffer.toDataURL('image/jpeg', 0.62),
    };
  }
}
