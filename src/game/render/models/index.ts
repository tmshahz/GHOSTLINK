/**
 * GROK LANE: close-up procedural models (agents/tasks/010-grok-models.md).
 *
 * This file fixes the interface the game codes against. Codex (game side) imports ONLY from
 * here. Grok replaces the placeholder bodies below with real models and poses, keeping every
 * exported name and signature. Procedural Three.js primitives only, no model files.
 */
import * as THREE from 'three';

export type CharacterKind = 'operative' | 'guard' | 'guard-heavy' | 'colonel' | 'prisoner';

/** Every pose the game asks for. `t` is seconds into the pose, `speed` 0..1 blends walk/run. */
export type PoseName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'crouch-idle'
  | 'crouch-walk'
  | 'prone-idle'
  | 'prone-crawl'
  | 'climb'
  | 'aim-pistol'
  | 'aim-binoculars'
  | 'use-phone'
  | 'takedown'
  | 'throw'
  | 'place'
  | 'hold-hand'
  | 'hide'
  | 'stagger'
  | 'down-unconscious'
  | 'down-dead';

export type HeldItem = 'none' | 'tranq-pistol' | 'pistol' | 'knife' | 'knuckles' | 'binoculars' | 'noise-maker' | 'emp' | 'c4' | 'phone' | 'flashlight';

/** Named joints the game may attach things to (lights, held items) or read positions from. */
export interface CharacterRig {
  kind: CharacterKind;
  /** Add this to the scene. Origin = between the feet, facing +X (angle 0, the game's convention). */
  root: THREE.Group;
  joints: {
    hips: THREE.Object3D;
    spine: THREE.Object3D;
    head: THREE.Object3D;
    armL: THREE.Object3D;
    armR: THREE.Object3D;
    forearmL: THREE.Object3D;
    forearmR: THREE.Object3D;
    handL: THREE.Object3D;
    handR: THREE.Object3D;
    legL: THREE.Object3D;
    legR: THREE.Object3D;
    shinL: THREE.Object3D;
    shinR: THREE.Object3D;
  };
  /** Eye height in metres for the current pose (perception and camera use it). */
  eyeHeight: number;
  /** Set the pose for this frame. Called every frame; blend smoothly between poses inside. */
  pose(name: PoseName, t: number, speed?: number): void;
  /** Put an item in the right hand (or 'none'). */
  hold(item: HeldItem): void;
  /** Free GPU resources this rig owns. */
  dispose(): void;
}

export function createCharacter(kind: CharacterKind): CharacterRig {
  // PLACEHOLDER: capsule body with the joint hierarchy, no real posing.
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: kind === 'operative' ? 0x1f252c : kind === 'prisoner' ? 0x6b5a4a : 0x2d3640, roughness: 0.8 });
  const j = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const hips = j(root, 0, 0.95, 0);
  const spine = j(hips, 0, 0.25, 0);
  const head = j(spine, 0, 0.5, 0);
  const armL = j(spine, 0, 0.42, -0.22);
  const armR = j(spine, 0, 0.42, 0.22);
  const forearmL = j(armL, 0, -0.3, 0);
  const forearmR = j(armR, 0, -0.3, 0);
  const handL = j(forearmL, 0, -0.28, 0);
  const handR = j(forearmR, 0, -0.28, 0);
  const legL = j(hips, 0, 0, -0.1);
  const legR = j(hips, 0, 0, 0.1);
  const shinL = j(legL, 0, -0.45, 0);
  const shinR = j(legR, 0, -0.45, 0);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.2, 4, 8), mat);
  body.position.y = 0.9;
  body.castShadow = true;
  root.add(body);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat);
  head.add(headMesh);
  return {
    kind,
    root,
    joints: { hips, spine, head, armL, armR, forearmL, forearmR, handL, handR, legL, legR, shinL, shinR },
    eyeHeight: 1.65,
    pose() {},
    hold() {},
    dispose() {
      body.geometry.dispose();
      headMesh.geometry.dispose();
      mat.dispose();
    },
  };
}

/** Props the level and items use. Each returns a group with its origin on the floor, centred. */
export type PropKind =
  | 'crate' | 'crate-stack' | 'barrel' | 'pallet' | 'container'
  | 'car' | 'van' | 'truck' | 'boat' | 'jetty-post' | 'bollard'
  | 'lamp-post' | 'bench' | 'planter' | 'hedge' | 'tree' | 'fence' | 'gate'
  | 'desk' | 'chair' | 'shelf' | 'server-rack' | 'filing-cabinet' | 'sofa' | 'bed' | 'cage' | 'table'
  | 'door' | 'window' | 'railing' | 'stairs' | 'ladder' | 'drainpipe' | 'vent-grate' | 'balcony-rail'
  | 'security-camera' | 'item-tranq-pistol' | 'item-pistol' | 'item-knife' | 'item-knuckles'
  | 'item-binoculars' | 'item-noise-maker' | 'item-emp' | 'item-c4' | 'data-drive';

export function createProp(kind: PropKind, opts: { width?: number; depth?: number; height?: number; variant?: number } = {}): THREE.Group {
  // PLACEHOLDER: a grey box of the requested size.
  const g = new THREE.Group();
  const w = opts.width ?? 1;
  const d = opts.depth ?? 1;
  const h = opts.height ?? 1;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x555b63, roughness: 0.9 }));
  m.position.y = h / 2;
  m.castShadow = m.receiveShadow = true;
  m.name = kind;
  g.add(m);
  return g;
}
