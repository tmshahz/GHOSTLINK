/**
 * Night atmosphere for outdoor areas: rain streaks and drifting ground mist.
 * Rain never falls inside buildings.
 */
import * as THREE from 'three';
import type { World } from '../sim/world';
import { mulberry } from './levelMesh';
import { softBlobTexture } from './materials';

const DROPS = 1500;
const TOP = 14;
const FALL = 16;
const STREAK = 0.45;

export class Atmosphere {
  readonly group = new THREE.Group();
  private positions: Float32Array;
  private rain: THREE.LineSegments;
  private mist: { mesh: THREE.Mesh; vx: number; vz: number; base: number }[] = [];
  private rnd = mulberry(99);

  constructor(private world: World) {
    this.positions = new Float32Array(DROPS * 6);
    for (let i = 0; i < DROPS; i++) this.respawn(i, this.rnd() * TOP);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.rain = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x8ea3b8, transparent: true, opacity: 0.16, depthWrite: false }),
    );
    this.rain.frustumCulled = false;
    this.group.add(this.rain);

    const blob = softBlobTexture();
    for (let i = 0; i < 16; i++) {
      const size = 5 + this.rnd() * 6;
      const mat = new THREE.MeshBasicMaterial({ map: blob, color: 0x7d8da0, transparent: true, opacity: 0.08, depthWrite: false });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.7), mat);
      m.rotation.x = -Math.PI / 2;
      const p = this.outdoorPoint();
      m.position.set(p.x, 0.25 + this.rnd() * 0.6, p.z);
      this.group.add(m);
      this.mist.push({ mesh: m, vx: (this.rnd() - 0.5) * 0.25, vz: (this.rnd() - 0.5) * 0.15, base: 0.05 + this.rnd() * 0.06 });
    }
  }

  update(dt: number, time: number, playerIndoor = false) {
    const rainMat = this.rain.material as THREE.LineBasicMaterial;
    rainMat.opacity += ((playerIndoor ? 0.05 : 0.16) - rainMat.opacity) * Math.min(1, dt * 3);
    const p = this.positions;
    for (let i = 0; i < DROPS; i++) {
      const o = i * 6;
      p[o + 1] -= FALL * dt;
      p[o + 4] -= FALL * dt;
      p[o] -= 1.2 * dt; // wind
      p[o + 3] -= 1.2 * dt;
      if (p[o + 4] <= 0) this.respawn(i, TOP);
    }
    (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    for (const m of this.mist) {
      m.mesh.position.x += m.vx * dt;
      m.mesh.position.z += m.vz * dt;
      const mat = m.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = m.base * (0.7 + 0.3 * Math.sin(time * 0.3 + m.base * 50));
      if (m.mesh.position.x < -4 || m.mesh.position.x > this.world.width + 4) m.vx *= -1;
      if (m.mesh.position.z < 8 || m.mesh.position.z > this.world.height + 4) m.vz *= -1;
    }
  }

  private respawn(i: number, y: number) {
    const pt = this.outdoorPoint();
    const o = i * 6;
    this.positions[o] = pt.x;
    this.positions[o + 1] = y + STREAK;
    this.positions[o + 2] = pt.z;
    this.positions[o + 3] = pt.x - 0.04;
    this.positions[o + 4] = y;
    this.positions[o + 5] = pt.z;
  }

  private outdoorPoint(): { x: number; z: number } {
    for (let t = 0; t < 30; t++) {
      const x = -6 + this.rnd() * (this.world.width + 12);
      const z = -6 + this.rnd() * (this.world.height + 12);
      if (!this.world.isIndoor({ x, z })) return { x, z };
    }
    return { x: 2, z: 20 };
  }
}
