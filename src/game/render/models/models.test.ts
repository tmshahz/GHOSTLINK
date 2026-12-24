import { afterAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { countTriangles, disposeModelCache } from './cache';
import { CHARACTER_KINDS, HELD_ITEMS, POSE_NAMES, PROP_KINDS, createCharacter, createProp } from './index';
import { BIG_PROPS } from './props';

afterAll(() => {
  disposeModelCache();
});

describe('character kit', () => {
  it('builds every kind within the triangle budget', () => {
    for (const kind of CHARACTER_KINDS) {
      const rig = createCharacter(kind);
      expect(rig.kind).toBe(kind);
      expect(rig.root).toBeInstanceOf(THREE.Group);
      expect(rig.joints.hips).toBeTruthy();
      expect(rig.joints.handR).toBeTruthy();
      const tris = countTriangles(rig.root);
      expect(tris).toBeGreaterThan(200);
      expect(tris).toBeLessThanOrEqual(kind === 'operative' ? 6000 : 4000);
      const top = new THREE.Box3().setFromObject(rig.root, true).max.y;
      if (kind === 'operative') expect(top).toBeCloseTo(1.68, 2);
      if (kind.startsWith('guard') || kind === 'colonel') expect(top).toBeGreaterThan(1.8);
      rig.dispose();
    }
  });

  it('poses, holds items, and drops eye height when crouched or prone', () => {
    const rig = createCharacter('operative');
    rig.pose('idle', 0, 0);
    const stand = rig.eyeHeight;
    expect(stand).toBeGreaterThan(1.4);
    for (const name of POSE_NAMES) {
      rig.pose(name, 0.4, 0.6);
    }
    for (let i = 0; i < 20; i++) rig.pose('crouch-idle', 0.4 + i / 60, 0);
    expect(rig.eyeHeight).toBeLessThan(stand - 0.2);
    for (let i = 0; i < 20; i++) rig.pose('prone-idle', 0.8 + i / 60, 0);
    expect(rig.eyeHeight).toBeLessThan(0.6);
    for (const item of HELD_ITEMS) rig.hold(item);
    rig.hold('none');
    rig.dispose();
  });

  it('leaves no see-through gap at the waist, standing, walking, crouched or aiming', () => {
    // The body's centre line from just above the hip joint to the spine joint must lie inside
    // some torso or hip box. A gap here showed the ground through the operative at idle.
    const isTorsoMesh = (m: THREE.Mesh, j: Record<string, THREE.Object3D>) => {
      let o: THREE.Object3D | null = m.parent;
      while (o) {
        if (o === j.head || o === j.armL || o === j.armR || o === j.legL || o === j.legR) return false;
        if (o === j.hips || o === j.spine) return true;
        o = o.parent;
      }
      return false;
    };
    const local = new THREE.Vector3();
    for (const kind of CHARACTER_KINDS) {
      for (const name of ['idle', 'walk', 'run', 'crouch-idle', 'aim-pistol'] as const) {
        const rig = createCharacter(kind);
        for (let i = 1; i <= 90; i++) rig.pose(name, i / 60, name === 'walk' ? 1.4 : name === 'run' ? 4 : 0);
        rig.root.updateMatrixWorld(true);
        const j = rig.joints as unknown as Record<string, THREE.Object3D>;
        const boxes: THREE.Mesh[] = [];
        rig.root.traverse((o) => {
          if (o instanceof THREE.Mesh && o.geometry.type === 'BoxGeometry' && isTorsoMesh(o, j)) boxes.push(o);
        });
        const from = j.hips.getWorldPosition(new THREE.Vector3());
        const to = j.spine.getWorldPosition(new THREE.Vector3());
        const holes: number[] = [];
        for (let s = 0; s <= 20; s++) {
          const p = from.clone().lerp(to, s / 20);
          const inside = boxes.some((b) => {
            b.worldToLocal(local.copy(p));
            return Math.abs(local.x) <= 0.5 && Math.abs(local.y) <= 0.5 && Math.abs(local.z) <= 0.5;
          });
          if (!inside) holes.push(s / 20);
        }
        expect(holes, `${kind} ${name}: gap along hips→spine at`).toEqual([]);
        rig.dispose();
      }
    }
  });

  it('bends knees backwards (never forwards) and keeps feet near the ground', () => {
    const footWorld = new THREE.Vector3();
    for (const name of POSE_NAMES) {
      const rig = createCharacter('operative');
      for (let i = 1; i <= 90; i++) rig.pose(name, i / 60, name === 'run' ? 1 : 0.6);
      expect(rig.joints.shinL.rotation.z, `${name} shinL`).toBeLessThanOrEqual(0.001);
      expect(rig.joints.shinR.rotation.z, `${name} shinR`).toBeLessThanOrEqual(0.001);
      if (name === 'idle' || name === 'crouch-idle' || name === 'hide' || name === 'place') {
        rig.root.updateMatrixWorld(true);
        footWorld.set(0, -0.48, 0).applyMatrix4(rig.joints.shinL.matrixWorld);
        expect(footWorld.y, `${name} left foot Y`).toBeGreaterThan(-0.08);
        expect(footWorld.y, `${name} left foot Y`).toBeLessThan(0.1);
        footWorld.set(0, -0.48, 0).applyMatrix4(rig.joints.shinR.matrixWorld);
        expect(footWorld.y, `${name} right foot Y`).toBeGreaterThan(-0.08);
        expect(footWorld.y, `${name} right foot Y`).toBeLessThan(0.1);
      }
      rig.dispose();
    }
  });

  it('dispose frees owned resources and does not throw twice', () => {
    const rig = createCharacter('guard');
    rig.hold('pistol');
    rig.dispose();
    rig.dispose();
    expect(rig.root.parent).toBeNull();
  });
});

describe('prop kit', () => {
  it('builds every kind within the triangle budget', () => {
    for (const kind of PROP_KINDS) {
      const g = createProp(kind, { variant: 1 });
      expect(g).toBeInstanceOf(THREE.Group);
      const tris = countTriangles(g);
      const cap = BIG_PROPS.has(kind) ? 2000 : 500;
      expect(tris, `${kind} triangles`).toBeGreaterThan(8);
      expect(tris, `${kind} triangles`).toBeLessThanOrEqual(cap);
      const dispose = g.userData.dispose as (() => void) | undefined;
      expect(dispose).toBeTypeOf('function');
      dispose?.();
    }
  });

  it('respects width / depth / height', () => {
    const g = createProp('crate', { width: 2, depth: 2, height: 2 });
    expect(g.scale.x).toBeCloseTo(2);
    expect(g.scale.y).toBeCloseTo(2);
    expect(g.scale.z).toBeCloseTo(2);
    (g.userData.dispose as () => void)();
  });

  it('dispose frees merged prop geometry', () => {
    const g = createProp('desk');
    const geos: THREE.BufferGeometry[] = [];
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) geos.push(o.geometry);
    });
    expect(geos.length).toBeGreaterThan(0);
    let freed = 0;
    for (const geo of geos) geo.addEventListener('dispose', () => freed++);
    (g.userData.dispose as () => void)();
    expect(freed).toBe(geos.length);
  });
});
