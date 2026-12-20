import {elevation} from '../level/types';
import * as THREE from 'three';
import { EMP_RADIUS, type ItemEffect } from '../items';
import type { Simulation } from '../sim/simulation';
import { ItemsView } from './itemsView';
import { PALETTE } from './materials';

const shapes = {
  dart: new THREE.BoxGeometry(1, 0.018, 0.018),
  throw: new THREE.OctahedronGeometry(0.105),
  emp: new THREE.RingGeometry(0.984, 1, 64).rotateX(-Math.PI / 2),
};

/** Reuse pickup group/update plumbing, with one pooled mesh per simultaneous effect. */
export class ItemsWithEffects extends ItemsView {
  private pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];

  constructor(private mission: Simulation) {
    super(mission);
  }

  override update(time: number) {
    super.update(time);
    const { effects } = this.mission.items;
    for (let i = 0; i < effects.length; i++) this.draw(i, effects[i]);
    for (let i = effects.length; i < this.pool.length; i++) this.pool[i].visible = false;
  }

  private draw(index: number, fx: ItemEffect) {
    const { from, to, start, end, kind } = fx;
    let mesh = this.pool[index];
    if (!mesh) {
      mesh = new THREE.Mesh(shapes[kind], new THREE.MeshBasicMaterial({
        color: PALETTE.ghost, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      this.group.add(mesh);
      this.pool.push(mesh);
    }
    const t = THREE.MathUtils.clamp((this.mission.time - start) / (end - start), 0, 1);
    const dx = to.x - from.x, dz = to.z - from.z;
    mesh.visible = true;
    mesh.geometry = shapes[kind];
    mesh.scale.setScalar(1);
    mesh.rotation.set(0, 0, 0);
    mesh.material.opacity = 0.75 * (1 - t);
    switch (kind) {
      case 'dart':
        mesh.position.set(from.x + dx / 2, elevation(from)+1.15, from.z + dz / 2);
        mesh.rotation.y = -Math.atan2(dz, dx);
        mesh.scale.x = Math.hypot(dx, dz);
        break;
      case 'throw':
        mesh.material.opacity = 0.9;
        mesh.position.set(from.x + t * dx, elevation(from)+0.1 + (1 - t) * (1.05 + 6 * t), from.z + t * dz);
        mesh.rotation.z = t * Math.PI * 3;
        break;
      case 'emp':
        mesh.position.set(to.x, elevation(to)+0.06, to.z);
        mesh.scale.setScalar(EMP_RADIUS * (1 - (1 - t) ** 2));
    }
  }
}
