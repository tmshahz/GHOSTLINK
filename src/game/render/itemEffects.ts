import { elevation } from '../level/types';
import * as THREE from 'three';
import { createProp } from './models';
import { BLAST_RADIUS, EMP_RADIUS, type ItemEffect } from '../items';
import type { Simulation } from '../sim/simulation';
import { ItemsView } from './itemsView';
import { PALETTE } from './materials';

const ring = new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2);
const shapes = {
  shot: new THREE.BoxGeometry(1, 0.028, 0.028),
  blast: new THREE.IcosahedronGeometry(1, 1),
  sound: ring,
  place: ring,
  strike: new THREE.TorusGeometry(0.25, 0.02, 5, 16, Math.PI),
  dart: new THREE.BoxGeometry(1, 0.018, 0.018),
  throw: new THREE.OctahedronGeometry(0.105),
  emp: new THREE.RingGeometry(0.984, 1, 64).rotateX(-Math.PI / 2),
};

/** Reuse pickup group/update plumbing, with one pooled mesh per simultaneous effect. */
export class ItemsWithEffects extends ItemsView {
  reduced = false;
  private muzzle = new THREE.PointLight(0xffa553, 0, 6);
  private sparks = Array.from(
    { length: 9 },
    () =>
      new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.08, 0.015),
        new THREE.MeshBasicMaterial({ color: 0xffc164, toneMapped: false }),
      ),
  );
  private planted = new Map<string, THREE.Group>();
  private pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];

  constructor(private mission: Simulation) {
    super(mission);
    this.group.add(this.muzzle, ...this.sparks);
  }

  override update(time: number) {
    super.update(time);
    const { effects, charges } = this.mission.items;
    for (const [id, model] of this.planted) {
      if (charges.some((c) => c.id === id)) continue;
      this.group.remove(model);
      const dispose = model.userData.dispose;
      if (typeof dispose === 'function') dispose();
      else
        model.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            if (!Array.isArray(o.material)) o.material.dispose();
          }
        });

      this.planted.delete(id);
    }
    for (const { id, kind, position: p } of charges) {
      if (this.planted.has(id)) continue;
      const model = createProp(`item-${kind}`, { width: 0.34, depth: 0.26, height: 0.16 });
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.04, 6, 4),
        new THREE.MeshBasicMaterial({ color: kind === 'c4' ? 0xff5544 : PALETTE.ghost }),
      );
      light.position.y = 0.18;
      model.add(light);
      model.position.set(p.x, elevation(p) + 0.02, p.z);
      this.group.add(model);
      this.planted.set(id, model);
    }
    let n = 0;
    this.muzzle.intensity = 0;
    for (const spark of this.sparks) spark.visible = false;
    for (const fx of effects) this.draw(n++, fx);
    for (const g of this.mission.guards.guards) {
      if (!g.fired || this.mission.time - g.fired.at > 0.15) continue;
      this.draw(n++, {
        id: 0,
        kind: 'shot',
        from: g.position,
        to: g.fired.target,
        start: g.fired.at,
        end: g.fired.at + 0.15,
      });
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].visible = false;
  }

  private draw(index: number, fx: ItemEffect) {
    const { from, to, start, end, kind } = fx;
    let mesh = this.pool[index];
    if (!mesh) {
      mesh = new THREE.Mesh(
        shapes[kind],
        new THREE.MeshBasicMaterial({
          color: PALETTE.ghost,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      this.group.add(mesh);
      this.pool.push(mesh);
    }
    const t = THREE.MathUtils.clamp((this.mission.time - start) / (end - start), 0, 1);
    const dx = to.x - from.x,
      dz = to.z - from.z;
    mesh.visible = true;
    mesh.geometry = shapes[kind];
    mesh.scale.setScalar(1);
    mesh.rotation.set(0, 0, 0);
    mesh.material.opacity = 0.75 * (1 - t);
    mesh.material.color.setHex(
      kind === 'shot' || kind === 'blast' ? 0xff912d : kind === 'sound' ? PALETTE.amber : PALETTE.ghost,
    );
    switch (kind) {
      case 'blast':
        mesh.position.set(to.x, elevation(to) + 0.25, to.z);
        mesh.scale.setScalar(BLAST_RADIUS * (1 - (1 - t) ** 3));
        mesh.rotation.y = t * 2;
        break;
      case 'strike':
        mesh.position.set((from.x + to.x) / 2, elevation(to) + 1.28, (from.z + to.z) / 2);
        mesh.rotation.set(0.5, -Math.atan2(dz, dx), t * 5);
        break;
      case 'place':
      case 'sound':
        mesh.position.set(to.x, elevation(to) + 0.09, to.z);
        mesh.scale.setScalar(kind === 'place' ? 1 - t : 3 * t);
        break;
      case 'shot':
      case 'dart': {
        const angle = Math.atan2(dz, dx);
        if (kind === 'shot' && t < 0.55) {
          this.muzzle.position.set(
            from.x + 0.6 * Math.cos(angle),
            elevation(from) + 1.4,
            from.z + 0.6 * Math.sin(angle),
          );
          this.muzzle.intensity = (this.reduced ? 1.4 : 24) * (1 - t / 0.55);
        }
        if (
          fx.id &&
          this.mission.world.tileAt({ ...to, x: to.x + 0.04 * Math.cos(angle), z: to.z + 0.04 * Math.sin(angle) })
            .blocksSight
        ) {
          this.sparks.forEach((spark, i) => {
            spark.visible = true;
            spark.position.set(
              to.x + t * (0.45 * Math.sin(i * 13) - 0.4 * Math.cos(angle)),
              elevation(to) + 1.18 + t * Math.cos(i * 13) * 0.55 - t * t * 0.28,
              to.z + t * (0.45 * Math.sin(i * 7) - 0.4 * Math.sin(angle)),
            );
            spark.rotation.z = i * 13 + t;
            spark.scale.setScalar((1 - t) * (this.reduced ? 0.35 : 1));
          });
        }
        mesh.position.set(from.x + dx / 2, (elevation(from) + elevation(to)) / 2 + 1.15, from.z + dz / 2);
        mesh.rotation.y = -Math.atan2(dz, dx);
        mesh.rotation.z = Math.atan2(elevation(to) - elevation(from), Math.hypot(dx, dz));
        mesh.scale.x = Math.hypot(dx, dz, elevation(to) - elevation(from));
        break;
      }
      case 'throw':
        mesh.material.opacity = 0.9;
        mesh.position.set(from.x + t * dx, elevation(from) + 0.1 + (1 - t) * (1.05 + 6 * t), from.z + t * dz);
        mesh.rotation.z = t * Math.PI * 3;
        break;
      case 'emp':
        mesh.position.set(to.x, elevation(to) + 0.06, to.z);
        mesh.scale.setScalar(EMP_RADIUS * (1 - (1 - t) ** 2));
    }
  }
}
