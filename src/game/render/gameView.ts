import * as THREE from 'three';
import type { FrameTarget } from '../../shared/events';
import { elevation, type Point } from '../level/types';
import type { Simulation } from '../sim/simulation';
import { FEED_PITCH } from '../stealth/cameras';
import { distance } from '../stealth/perception';
import { Atmosphere } from './atmosphere';
import { CameraRig } from './cameraRig';
import { Actor } from './characters';
import { DevicesView } from './devicesView';
import { ItemsWithEffects } from './itemEffects';
import { LevelMesh } from './levelMesh';

export class GameView {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  private level: LevelMesh;
  private devices: DevicesView;
  private atmosphere: Atmosphere;
  private player = new Actor('operative');
  private guards: Actor[];
  private prisoner = new Actor('prisoner');
  private effects: ItemsWithEffects;
  private cones: THREE.Mesh[] = [];
  private debug = false;
  private lens = new THREE.PerspectiveCamera(60, 16 / 9, 0.09, 80);
  private buffer = document.createElement('canvas');

  constructor(
    private sim: Simulation,
    container: HTMLElement,
  ) {
    container.appendChild(this.renderer.domElement);
    this.buffer.width = 320;
    this.buffer.height = 180;
    this.scene.background = new THREE.Color(0x152235);
    this.scene.fog = new THREE.FogExp2(0x152235, 0.009);
    const moon = new THREE.DirectionalLight(0xaacaee, 1.25);
    moon.position.set(-12, 23, 9);
    this.scene.add(new THREE.HemisphereLight(0xb6d2f5, 0x525868, 1.12), moon);
    this.level = new LevelMesh(sim.world);
    this.devices = new DevicesView(sim);
    this.atmosphere = new Atmosphere(sim.world);
    this.effects = new ItemsWithEffects(sim);
    this.scene.add(
      this.prisoner.rig.root,
      this.player.rig.root,
      this.level.group,
      this.devices.group,
      this.atmosphere.group,
      this.effects.group,
    );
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
    window.addEventListener('resize', () => this.resize());
  }
  setDebug(on: boolean) {
    this.debug = on;
  }
  private resize() {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35, Math.sqrt(2100000 / (innerWidth * innerHeight))));
    this.renderer.setSize(innerWidth, innerHeight);
    this.rig.camera.aspect = innerWidth / innerHeight;
  }
  private prepare(focus: Point, feed = false) {
    const q = this.sim.operation?.prisoner;
    const root = this.prisoner.rig.root;
    root.visible = !!q && !q.rescued && distance(q.position, focus) < 65 && this.sim.world.hasLineOfSight(focus, q.position);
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
    this.level.update(focus, this.sim.items.dungeonDestroyed, this.sim.operation?.stolen);
    this.devices.update(focus);
    this.sim.guards.guards.forEach((g, i) => {
      const actor = this.guards[i];
      actor.rig.root.visible = distance(g.position, focus) < 78 && this.sim.world.hasLineOfSight(focus, g.position);
      if (actor.rig.root.visible) actor.guard(g, this.sim.time);
      const cone = this.cones[i];
      cone.visible = this.debug && !feed;
      if (cone.visible) {
        cone.position.set(g.position.x, elevation(g.position) + 0.04, g.position.z);
        cone.rotation.y = -g.facing;
      }
    });
  }
  render(dt: number, time: number) {
    const p = this.sim.player;
    this.prepare(p.position);
    this.player.player(p, this.sim.time, this.sim.operation?.prisoner.following);
    this.player.rig.root.visible = this.rig.follow(this.sim, this.player.rig.root.position, dt, this.player.rig.eyeHeight);
    this.effects.update(time);
    this.atmosphere.update(dt, time, this.sim.world.isIndoor(p.position));
    this.renderer.render(this.scene, this.rig.camera);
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
    this.prepare(p, true);
    this.player.rig.root.visible = true;
    const r = this.renderer,
      ratio = r.getPixelRatio(),
      width = 320,
      height = 180;
    const viewport = r.getViewport(new THREE.Vector4());
    r.setViewport(0, 0, width / ratio, height / ratio);
    r.render(this.scene, c);
    this.buffer
      .getContext('2d')!
      .drawImage(r.domElement, 0, r.domElement.height - height, width, height, 0, 0, width, height);
    r.setViewport(viewport);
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
