/**
 * Night atmosphere for outdoor areas: player-centered slanted rain streaks and subtle dark ground mist.
 * Rain never falls inside buildings.
 */
import * as THREE from 'three';
import type { Point } from '../level/types';
import type { World } from '../sim/world';
import { mulberry } from './levelMesh';
import { softBlobTexture } from './materials';

const TOP = 13;
const FALL = 18.5;
const WIND_X = -1.6;
const WIND_Z = 0.7;
const STREAK = 0.52;
const RADIUS = 18;

export class Atmosphere {
  readonly group = new THREE.Group();
  private drops: number;
  private positions: Float32Array;
  private rain: THREE.LineSegments;
  private mist: { mesh: THREE.Mesh; vx: number; vz: number; base: number }[] = [];
  private rnd = mulberry(99);
  private focusX = 120;
  private focusZ = 184;

  constructor(
    private world: World,
    dropCount = 1400,
  ) {
    this.drops = dropCount;
    this.positions = new Float32Array(this.drops * 6);
    for (let i = 0; i < this.drops; i++) this.respawn(i, this.rnd() * TOP);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.rain = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x7da4c4, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.rain.frustumCulled = false;
    this.group.add(this.rain);

    const blob = softBlobTexture();
    for (let i = 0; i < 14; i++) {
      const size = 6 + this.rnd() * 7;
      const mat = new THREE.MeshBasicMaterial({
        map: blob,
        color: 0x1e3346,
        transparent: true,
        opacity: 0.05,
        depthWrite: false,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.7), mat);
      m.rotation.x = -Math.PI / 2;
      const p = this.outdoorPointWide();
      m.position.set(p.x, 0.22 + this.rnd() * 0.55, p.z);
      this.group.add(m);
      this.mist.push({
        mesh: m,
        vx: (this.rnd() - 0.5) * 0.25,
        vz: (this.rnd() - 0.5) * 0.15,
        base: 0.035 + this.rnd() * 0.04,
      });
    }
  }

  update(dt: number, time: number, playerIndoor = false, focus?: Point) {
    if (focus) {
      this.focusX = focus.x;
      this.focusZ = focus.z;
    }
    const rainMat = this.rain.material as THREE.LineBasicMaterial;
    const targetOp = playerIndoor ? 0.04 : 0.22;
    rainMat.opacity += (targetOp - rainMat.opacity) * Math.min(1, dt * 4);
    const p = this.positions;
    const maxD2 = (RADIUS + 4) * (RADIUS + 4);
    for (let i = 0; i < this.drops; i++) {
      const o = i * 6;
      p[o + 1] -= FALL * dt;
      p[o + 4] -= FALL * dt;
      p[o] += WIND_X * dt;
      p[o + 3] += WIND_X * dt;
      p[o + 2] += WIND_Z * dt;
      p[o + 5] += WIND_Z * dt;
      const dx = p[o] - this.focusX;
      const dz = p[o + 2] - this.focusZ;
      if (p[o + 4] <= -0.3 || dx * dx + dz * dz > maxD2) this.respawn(i, TOP);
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
    const pt = this.outdoorPointNearFocus();
    const o = i * 6;
    const dx = (WIND_X / FALL) * STREAK;
    const dz = (WIND_Z / FALL) * STREAK;
    this.positions[o] = pt.x;
    this.positions[o + 1] = y + STREAK;
    this.positions[o + 2] = pt.z;
    this.positions[o + 3] = pt.x + dx;
    this.positions[o + 4] = y;
    this.positions[o + 5] = pt.z + dz;
  }

  private outdoorPointNearFocus(): { x: number; z: number } {
    for (let t = 0; t < 14; t++) {
      const x = this.focusX + (this.rnd() * 2 - 1) * RADIUS;
      const z = this.focusZ + (this.rnd() * 2 - 1) * RADIUS;
      const dx = x - this.focusX;
      const dz = z - this.focusZ;
      if (dx * dx + dz * dz < 4.5) continue;
      if (!this.world.isIndoor({ x, z })) return { x, z };
    }
    return { x: this.focusX + RADIUS, z: this.focusZ + RADIUS };
  }

  private outdoorPointWide(): { x: number; z: number } {
    for (let t = 0; t < 30; t++) {
      const x = -6 + this.rnd() * (this.world.width + 12);
      const z = -6 + this.rnd() * (this.world.height + 12);
      if (!this.world.isIndoor({ x, z })) return { x, z };
    }
    return { x: 120, z: 175 };
  }
}
