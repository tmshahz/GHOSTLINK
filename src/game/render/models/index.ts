/**
 * GROK LANE: close-up procedural models (agents/tasks/010-grok-models.md).
 *
 * This file fixes the interface the game codes against. Codex (game side) imports ONLY from
 * here. Grok replaces the placeholder bodies below with real models and poses, keeping every
 * exported name and signature. Procedural Three.js primitives only, no model files.
 */
import type * as THREE from 'three';
import { createCharacter as buildCharacter } from './character';
import { createProp as buildProp } from './props';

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

export type HeldItem =
  | 'smoke'
  | 'none'
  | 'tranq-pistol'
  | 'pistol'
  | 'knife'
  | 'knuckles'
  | 'binoculars'
  | 'noise-maker'
  | 'emp'
  | 'c4'
  | 'phone'
  | 'flashlight';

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
  return buildCharacter(kind);
}

/** Props the level and items use. Each returns a group with its origin on the floor, centred. */
export type PropKind =
  | 'crate'
  | 'crate-stack'
  | 'barrel'
  | 'pallet'
  | 'container'
  | 'car'
  | 'van'
  | 'truck'
  | 'boat'
  | 'jetty-post'
  | 'bollard'
  | 'lamp-post'
  | 'bench'
  | 'planter'
  | 'hedge'
  | 'tree'
  | 'fence'
  | 'gate'
  | 'desk'
  | 'chair'
  | 'shelf'
  | 'server-rack'
  | 'filing-cabinet'
  | 'sofa'
  | 'bed'
  | 'cage'
  | 'table'
  | 'door'
  | 'window'
  | 'railing'
  | 'stairs'
  | 'ladder'
  | 'drainpipe'
  | 'vent-grate'
  | 'balcony-rail'
  | 'security-camera'
  | 'item-tranq-pistol'
  | 'item-pistol'
  | 'item-knife'
  | 'item-knuckles'
  | 'item-binoculars'
  | 'item-noise-maker'
  | 'item-emp'
  | 'item-c4'
  | 'data-drive';

export function createProp(
  kind: PropKind,
  opts: { width?: number; depth?: number; height?: number; variant?: number } = {},
): THREE.Group {
  return buildProp(kind, opts);
}

/** Added: lists for tools and tests. Does not change the original signatures. */
export const CHARACTER_KINDS: readonly CharacterKind[] = ['operative', 'guard', 'guard-heavy', 'colonel', 'prisoner'];
export const PROP_KINDS: readonly PropKind[] = [
  'crate',
  'crate-stack',
  'barrel',
  'pallet',
  'container',
  'car',
  'van',
  'truck',
  'boat',
  'jetty-post',
  'bollard',
  'lamp-post',
  'bench',
  'planter',
  'hedge',
  'tree',
  'fence',
  'gate',
  'desk',
  'chair',
  'shelf',
  'server-rack',
  'filing-cabinet',
  'sofa',
  'bed',
  'cage',
  'table',
  'door',
  'window',
  'railing',
  'stairs',
  'ladder',
  'drainpipe',
  'vent-grate',
  'balcony-rail',
  'security-camera',
  'item-tranq-pistol',
  'item-pistol',
  'item-knife',
  'item-knuckles',
  'item-binoculars',
  'item-noise-maker',
  'item-emp',
  'item-c4',
  'data-drive',
];
export const POSE_NAMES: readonly PoseName[] = [
  'idle',
  'walk',
  'run',
  'crouch-idle',
  'crouch-walk',
  'prone-idle',
  'prone-crawl',
  'climb',
  'aim-pistol',
  'aim-binoculars',
  'use-phone',
  'takedown',
  'throw',
  'place',
  'hold-hand',
  'hide',
  'stagger',
  'down-unconscious',
  'down-dead',
];
export const HELD_ITEMS: readonly HeldItem[] = [
  'smoke',
  'none',
  'tranq-pistol',
  'pistol',
  'knife',
  'knuckles',
  'binoculars',
  'noise-maker',
  'emp',
  'c4',
  'phone',
  'flashlight',
];
