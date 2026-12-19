/**
 * Owns the Three.js renderer and scene. Reads the Simulation each frame; never writes to it.
 */
import * as THREE from 'three';
import type { Simulation } from '../sim/simulation';
import { Atmosphere } from './atmosphere';
import { CameraRig } from './cameraRig';
import { GuardView, PlayerView } from './characters';
import { DevicesView } from './devicesView';
import { ItemsWithEffects as ItemsView } from './itemEffects';
import { LevelMesh } from './levelMesh';
import { PALETTE } from './materials';

const FOG_OUTDOOR = { near: 52, far: 86 };
const FOG_INDOOR = { near: 58, far: 110 };

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  private level: LevelMesh;
  private devices: DevicesView;
  private atmosphere: Atmosphere;
  private itemsView: ItemsView;
  private xray: THREE.MeshBasicMaterial;
  private player: PlayerView;
  private guards: GuardView[];
  private guardCones: THREE.Mesh[] = [];
  private fog: THREE.Fog;
  private moon: THREE.DirectionalLight;
  private size = { w: 1, h: 1 };
  private debug = false;

  constructor(private sim: Simulation, container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.55;
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(PALETTE.void);
    this.fog = new THREE.Fog(PALETTE.fog, FOG_OUTDOOR.near, FOG_OUTDOOR.far);
    this.scene.fog = this.fog;

    // Night base light: cold moon + faint sky bounce. Fixtures do the rest.
    this.scene.add(new THREE.HemisphereLight(0x3d5574, 0x0d1116, 1.15));
    this.scene.add(new THREE.AmbientLight(0x1a2532, 0.35));
    this.moon = new THREE.DirectionalLight(0x9db4e0, 0.9);
    this.moon.position.set(-18, 30, 10);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(2048, 2048);
    const cam = this.moon.shadow.camera;
    cam.left = -26;
    cam.right = 26;
    cam.top = 26;
    cam.bottom = -26;
    cam.near = 1;
    cam.far = 90;
    this.moon.shadow.bias = -0.0008;
    this.moon.shadow.normalBias = 0.02;
    const w = sim.world;
    this.moon.target.position.set(w.width / 2, 0, w.height / 2);
    this.moon.position.add(this.moon.target.position);
    this.scene.add(this.moon, this.moon.target);

    this.level = new LevelMesh(sim.level, sim.world);
    this.devices = new DevicesView(sim);
    this.atmosphere = new Atmosphere(sim.world);
    this.player = new PlayerView();
    this.itemsView = new ItemsView(sim);
    this.scene.add(this.itemsView.group);
    // See-through silhouette: the operative's meshes also live on layer 1 and are drawn a
    // second time only where something hides them (depth test reversed).
    this.player.rig.root.traverse((o) => o instanceof THREE.Mesh && !o.userData.noXray && o.layers.enable(1));
    this.xray = new THREE.MeshBasicMaterial({
      color: PALETTE.ghost,
      transparent: true,
      opacity: 0.24,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    });
    this.guards = sim.guards.guards.map((_, i) => new GuardView(i < 2));
    this.scene.add(this.level.group, this.devices.group, this.atmosphere.group, this.player.rig.root);
    for (const g of this.guards) this.scene.add(g.rig.root);

    // Debug vision cones for guards
    for (const g of sim.guards.guards) {
      const geo = new THREE.CircleGeometry(g.visionRange, 24, -g.visionFov / 2, g.visionFov);
      geo.rotateX(-Math.PI / 2);
      const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: PALETTE.amber, transparent: true, opacity: 0.1, depthWrite: false }));
      cone.visible = false;
      this.guardCones.push(cone);
      this.scene.add(cone);
    }

    this.rig = new CameraRig(sim.player.position);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.domElement.addEventListener('wheel', (e) => this.rig.zoom(e.deltaY), { passive: true });
  }

  setDebug(on: boolean) {
    this.debug = on;
    this.devices.setDebug(on);
  }

  render(dt: number, time: number) {
    const p = this.sim.player;
    this.player.update(p, dt, time);
    this.sim.guards.guards.forEach((g, i) => {
      this.guards[i]?.update(g, dt);
      const cone = this.guardCones[i];
      if (cone) {
        cone.visible = this.debug;
        cone.position.set(g.position.x, 0.04, g.position.z);
        cone.rotation.y = -g.facing;
      }
    });
    this.devices.update(time, dt);
    this.itemsView.update(time);
    const room = p.room ? this.sim.level.rooms.find((r) => r.id === p.room) ?? null : null;
    const building = this.sim.world.interiorAt(p.position)?.id ?? (room ? room.building : null);
    this.level.update(dt, p.position, room, building, time);
    const indoor = this.sim.world.isIndoor(p.position);
    this.atmosphere.update(dt, time, indoor);
    const f = indoor ? FOG_INDOOR : FOG_OUTDOOR;
    const k = 1 - Math.exp(-2 * dt);
    this.fog.near += (f.near - this.fog.near) * k;
    this.fog.far += (f.far - this.fog.far) * k;

    this.rig.update(dt, p.position, p.velocity, this.size);
    const cam = this.rig.camera;
    this.renderer.clear();
    this.renderer.render(this.scene, cam);

    // Silhouette pass (no clear, no background, no shadow update)
    const bg = this.scene.background;
    this.scene.background = null;
    this.scene.overrideMaterial = this.xray;
    this.renderer.shadowMap.autoUpdate = false;
    cam.layers.set(1);
    this.renderer.render(this.scene, cam);
    cam.layers.set(0);
    this.renderer.shadowMap.autoUpdate = true;
    this.scene.overrideMaterial = null;
    this.scene.background = bg;
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.size = { w, h };
    this.renderer.setSize(w, h);
    this.rig.resize(w, h);
  }
}
