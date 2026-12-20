import * as THREE from 'three';
import type { Simulation } from '../sim/simulation';
import { elevation, sameFloor, type Point } from '../level/types';
import { distance } from '../stealth/perception';
import { createProp } from './models';
import { PALETTE, std } from './materials';

const box = new THREE.BoxGeometry();
const led = (color: number) => new THREE.MeshBasicMaterial({ color });
const on = led(PALETTE.safe),
  off = led(PALETTE.hostile),
  slab = std(0x375164);

export class DevicesView {
  readonly group = new THREE.Group();
  private pool = Array.from({ length: 5 }, () => new THREE.PointLight(0xffffff, 0, 8, 1.5));
  private updates: ((focus: Point) => void)[] = [];
  private torch = new THREE.SpotLight(0xd4ecff, 0, 16, 0.39, 0.6, 1.5);

  constructor(private sim: Simulation) {
    this.group.add(...this.pool, this.torch, this.torch.target);
    for (const l of sim.devices.lights) {
      const { position: p, height, color } = l.def;
      const light = new THREE.Mesh(box, led(color));
      light.position.set(p.x, elevation(p) + height, p.z);
      light.scale.set(1.12, 0.12, 0.27);
      this.group.add(light);
      if (l.def.fixture === 'pole') {
        const pole = new THREE.Mesh(box, slab);
        pole.scale.set(0.11, height, 0.11);
        pole.position.set(p.x - 0.48, elevation(p) + height / 2, p.z);
        this.group.add(pole);
      }
      this.updates.push((focus) => {
        light.visible = distance(p, focus) < 55;
        light.material.color.setHex(l.on ? color : 0x273239);
      });
    }
    for (const c of sim.devices.cameras) {
      const { position: p, height } = c.def;
      const head = new THREE.Group();
      const body = createProp('security-camera', { width: 0.48, height: 0.24, depth: 0.26 });
      body.position.set(-0.23, -0.12, 0);
      const indicator = new THREE.Mesh(box, off);
      indicator.scale.set(0.1, 0.1, 0.17);
      indicator.position.set(0.045, 0, 0);
      head.position.set(p.x, elevation(p) + height, p.z);
      head.add(body, indicator);
      this.group.add(head);
      this.updates.push((focus) => {
        head.visible = distance(p, focus) < 48;
        head.rotation.y = -c.facing;
        indicator.material = c.mode === 'online' ? off : on;
      });
    }
    for (const door of sim.devices.doors) {
      const p = door.def.position;
      const frame = new THREE.Group(),
        panel = new THREE.Mesh(box, slab),
        signal = new THREE.Mesh(box, on);
      frame.position.set(p.x, elevation(p), p.z);
      if (sim.world.tileAt({ ...p, z: p.z - 1 }).char === '#') frame.rotation.y = Math.PI / 2;
      panel.scale.set(1, 2.72, 0.25);
      panel.position.y = 1.36;
      signal.scale.set(1, 0.1, 1.02);
      signal.position.y = 2.78;
      frame.add(panel, signal);
      this.group.add(frame);
      this.updates.push(() => {
        panel.visible = door.locked;
        signal.material = door.locked ? off : on;
      });
    }
  }

  update(focus: Point) {
    for (const update of this.updates) update(focus);
    const near = this.sim.devices.lights
      .filter((l) => l.on && sameFloor(focus, l.def.position) && distance(l.def.position, focus) < 28)
      .sort((a, b) => distance(a.def.position, focus) - distance(b.def.position, focus));
    this.pool.forEach((lamp, i) => {
      const l = near[i]?.def;
      lamp.intensity = l ? l.intensity * 40 : 0;
      if (!l) return;
      lamp.color.setHex(l.color);
      lamp.distance = l.radius * 1.25;
      lamp.position.set(l.position.x, elevation(l.position) + l.height - 0.17, l.position.z);
    });
    const p = this.sim.player;
    this.torch.intensity = p.flashlight ? 85 : 0;
    this.torch.position.set(
      p.position.x,
      elevation(p.position) + (p.stance === 'stand' ? 1.45 : p.stance === 'crouch' ? 0.95 : 0.4),
      p.position.z,
    );
    this.torch.target.position
      .copy(this.torch.position)
      .add(new THREE.Vector3(Math.cos(p.facing), -0.16, Math.sin(p.facing)));
  }
}
