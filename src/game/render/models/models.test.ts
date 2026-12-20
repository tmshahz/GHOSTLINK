import { afterAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { countTriangles, disposeModelCache } from './cache';
import {
  CHARACTER_KINDS,
  HELD_ITEMS,
  POSE_NAMES,
  PROP_KINDS,
  createCharacter,
  createProp,
} from './index';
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
      expect(tris).toBeLessThanOrEqual(3000);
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
