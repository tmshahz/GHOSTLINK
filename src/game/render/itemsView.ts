import { createProp } from './models';
import { elevation } from '../level/types';
/**
 * Item pickups lying in the level: small low-poly objects on a faint cyan ring,
 * bobbing so they read in the dark. Hidden once picked up.
 */
import * as THREE from 'three';
import type { ItemKind } from '../../shared/events';
import type { Simulation } from '../sim/simulation';
import { emissive, PALETTE, softBlobTexture, std } from './materials';

function itemMesh(kind: ItemKind): THREE.Object3D {
  const g = new THREE.Group();
  const dark = std(0x15191d, 0.4, 0.6);
  switch (kind) {
    case 'smoke':
      return createProp('item-noise-maker');
    case 'medkit': {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.31, 0.16), std(0xdad9c3)));
      const cross = emissive(0x2ad697, 1.6);
      g.add(
        new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.17), cross),
        new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.17), cross),
      );
      break;
    }
    case 'tranq-pistol': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.06), dark);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.05), dark);
      grip.position.set(-0.1, -0.09, 0);
      grip.rotation.z = 0.25;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.065), emissive(PALETTE.ghost, 1.6));
      tip.position.set(0.15, 0.02, 0);
      g.add(body, grip, tip);
      break;
    }
    case 'pistol-ammo':
    case 'tranq-darts': {
      for (let i = 0; i < 3; i++) {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 5), emissive(PALETTE.ghost, 1.2));
        d.rotation.z = Math.PI / 2;
        d.position.z = (i - 1) * 0.05;
        g.add(d);
      }
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.18), dark);
      box.position.y = -0.03;
      g.add(box);
      break;
    }
    case 'noise-maker': {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), std(0x3c4a3a, 0.6, 0.3));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.02, 10), emissive(PALETTE.amber, 1.4));
      g.add(c, band);
      break;
    }
    case 'pistol':
    case 'binoculars':
    case 'knuckles':
    case 'c4':
    case 'knife':
      return createProp(`item-${kind}`, { width: 0.32, height: 0.16, depth: 0.18 });
    case 'night-vision':
    case 'thermal': {
      const lens = emissive(kind === 'thermal' ? PALETTE.amber : 0x2ad697, 1.5);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.05), dark);
      g.add(strap);
      for (const side of [-1, 1]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 10), dark);
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 10), lens);
        tube.rotation.x = glass.rotation.x = Math.PI / 2;
        tube.position.set(side * 0.07, 0, 0.05);
        glass.position.set(side * 0.07, 0, 0.115);
        g.add(tube, glass);
      }
      break;
    }
    case 'emp': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), dark);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), emissive(PALETTE.ghost, 2.2));
      core.position.y = 0.06;
      g.add(b, core);
      break;
    }
  }
  return g;
}

export class ItemsView {
  readonly group = new THREE.Group();
  private entries: { obj: THREE.Group; index: number }[] = [];

  constructor(private sim: Simulation) {
    const ringMat = new THREE.MeshBasicMaterial({
      map: softBlobTexture(),
      color: PALETTE.ghost,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    sim.pickups.forEach((p, index) => {
      const holder = new THREE.Group();
      holder.position.set(p.def.position.x, elevation(p.def.position), p.def.position.z);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      const m = itemMesh(p.def.kind);
      m.position.y = 0.45;
      m.traverse((o) => (o.castShadow = true));
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: softBlobTexture(),
          color: p.def.kind === 'medkit' ? 0x52ffa4 : 0x22d0da,
          depthWrite: false,
          transparent: true,
          opacity: 0.33,
          blending: THREE.AdditiveBlending,
        }),
      );
      glow.scale.setScalar(0.95);
      holder.add(ring, m, glow);
      this.group.add(holder);
      this.entries.push({ obj: holder, index });
    });
  }

  update(time: number) {
    for (const e of this.entries) {
      const taken = this.sim.pickups[e.index].taken;
      const p = this.sim.player.position;
      const d = Math.hypot(e.obj.position.x - p.x, e.obj.position.z - p.z);
      e.obj.visible = !taken;
      if (taken) continue;
      const glow = e.obj.children[2] as THREE.Sprite;
      glow.material.opacity = 0.23 * (1 - THREE.MathUtils.smoothstep(d, 18, 27));
      const m = e.obj.children[1];
      glow.position.y = m.position.y = 0.92 + Math.sin(time * 2 + e.index) * 0.05;
      m.rotation.y = time * 0.65 + e.index;
    }
  }
}
