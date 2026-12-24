import * as THREE from 'three';
import { elevation, floorOf } from '../level/types';
import type { Simulation } from '../sim/simulation';

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.045, 380);
  yaw = -Math.PI / 2;
  pitch = -0.13;
  private boom = 1;
  private travelEye = 1.58;
  private anchor = new THREE.Vector3();
  private offset = new THREE.Vector3();
  private forward = new THREE.Vector3();

  follow(sim: Simulation, feet: THREE.Vector3, dt: number, eyeHeight: number) {
    const p = sim.player,
      zoom = p.aiming && p.equipped === 'binoculars';
    const height =
      p.stance === 'prone'
        ? Math.min(0.48, eyeHeight)
        : p.stance === 'crouch'
          ? Math.min(1.12, eyeHeight)
          : Math.min(1.63, eyeHeight);
    this.anchor.copy(feet);
    this.travelEye += (height - this.travelEye) * (1 - Math.exp(-dt * 10));
    this.anchor.y += p.travel ? this.travelEye : height;
    const cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw);
    this.forward.set(cos * Math.cos(this.pitch), Math.sin(this.pitch), sin * Math.cos(this.pitch));
    const shoulder = zoom ? 0 : p.aiming ? 0.48 : 0.62;
    this.offset
      .set(-sin * shoulder, zoom ? 0 : 0.12, cos * shoulder)
      .addScaledVector(this.forward, zoom ? 0 : p.aiming ? -1.1 : -3.05);
    let fraction = 1;
    const floor =
      p.travel && sim.time - p.travel.start > p.travel.duration * 0.5 ? floorOf(p.travel.link.to) : floorOf(p.position);
    for (let i = 1; i <= 40; i++) {
      const t = i / 40,
        x = feet.x + this.offset.x * t,
        z = feet.z + this.offset.z * t,
        y = this.anchor.y + this.offset.y * t;
      if (
        sim.world.cameraBlocked(x + 0.1, y, z, floor) ||
        sim.world.cameraBlocked(x - 0.1, y, z, floor) ||
        sim.world.cameraBlocked(x, y, z + 0.1, floor) ||
        sim.world.cameraBlocked(x, y, z - 0.1, floor)
      ) {
        fraction = t - 0.025;
        break;
      }
    }
    this.boom = Math.min(fraction, this.boom + dt * 4);
    const c = this.camera;
    c.position.copy(this.anchor).addScaledVector(this.offset, this.boom);
    c.rotation.set(this.pitch, -this.yaw - Math.PI / 2, 0, 'YXZ');
    c.fov += ((zoom ? 17 : p.aiming ? 43 : 62) - c.fov) * (1 - Math.exp(-18 * dt));
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    return !zoom && this.offset.length() * this.boom > 0.57;
  }

  /** Converge the weapon on the centre ray, compensating for shoulder parallax. */
  aim(sim: Simulation) {
    const p = sim.player.position,
      cam = this.camera.position;
    let range = sim.player.equipped === 'binoculars' ? 66 : 40;
    for (const g of sim.guards.guards) {
      if (g.mood === 'down') continue;
      const dx = g.position.x - cam.x,
        dz = g.position.z - cam.z;
      const along = dx * Math.cos(this.yaw) + dz * Math.sin(this.yaw);
      if (
        along > 0 &&
        along < range &&
        Math.abs(cam.y + along * Math.tan(this.pitch) - elevation(g.position) - 1) < 1 &&
        Math.abs(dx * Math.sin(this.yaw) - dz * Math.cos(this.yaw)) < 0.45 &&
        sim.world.hasLineOfSight(p, g.position)
      )
        range = along;
    }
    const x = cam.x + range * Math.cos(this.yaw),
      z = cam.z + range * Math.sin(this.yaw);
    const yaw = Math.atan2(z - p.z, x - p.x);
    const length = Math.max(1, Math.min(9, 1.5 / Math.tan(Math.max(0.01, -this.pitch))));
    const eye = sim.player.stance === 'prone' ? 0.44 : sim.player.stance === 'crouch' ? 1.08 : 1.58;
    const pitch = Math.atan2(cam.y + range * Math.tan(this.pitch) - elevation(p) - eye, Math.hypot(x - p.x, z - p.z));
    return { yaw, pitch, aim: { x: p.x + length * Math.cos(yaw), z: p.z + length * Math.sin(yaw) } };
  }
}
