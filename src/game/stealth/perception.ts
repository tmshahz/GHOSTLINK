import { elevation, floorOf, type Point } from '../level/types';
import type { Vec2 } from '../../shared/events';
import type { SimContext, SoundEvent } from '../sim/types';
import { behavior, vision as v } from './config';

export interface Observer {
  position: Vec2;
  height: number;
  facing: number;
  fov: number;
  range: number;
  alertness: number;
  flashlight?: boolean;
}

type Scene = Pick<SimContext, 'world' | 'player' | 'lightAt'>;
const hidden = { visible: false, rate: 0, glare: false };

export function distance(a: Vec2, b: Vec2) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function bearing(a: Vec2, b: Vec2) {
  return Math.atan2(b.z - a.z, b.x - a.x);
}

function angleOff(a: number, b: number) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

export function inCone(eye: Observer, target: Vec2) {
  const d = distance(eye.position, target);
  return d <= eye.range && (!d || angleOff(eye.facing, bearing(eye.position, target)) <= eye.fov / 2);
}

/** Geometry first. No light sampling or recognition through an occluder. */
export function perceive(eye: Observer, ctx: Scene) {
  const p = ctx.player;
  const d = distance(eye.position, p.position);
  if (d > eye.range) return hidden;
  const direction = bearing(eye.position, p.position);
  const off = d ? angleOff(eye.facing, direction) : 0;
  if (off > eye.fov / 2) return hidden;
  const crouch = p.stance !== 'stand';
  const elevated = eye.height > v.eyeHeight;
  const lowCoverBlocks = crouch && (!elevated || d > v.overlook);
  if (
    ctx.world.obscured(eye.position, p.position) ||
    !ctx.world.hasLineOfSight(eye.position, p.position, { lowCoverBlocks })
  )
    return hidden;

  let light = ctx.lightAt(p.position);
  if (p.flashlight) light = Math.max(light, v.personalLight);
  if (eye.flashlight && d <= v.lampRange && off <= v.lampHalfAngle) light = Math.max(light, v.lampLight);
  const speed = Math.hypot(p.velocity.x, p.velocity.z);
  const motion = Math.min(v.sprint, v.still + ((1 - v.still) * speed) / v.walkSpeed);
  const falloff = Math.max(0, 1 + (v.reference - d) * v.falloff);
  const peripheral = 1 - v.peripheral * ((2 * off) / eye.fov) ** 2;
  const glare =
    p.flashlight && !elevated && d <= v.beamRange && angleOff(p.facing, direction + Math.PI) <= v.beamHalfAngle;
  let rate =
    v.base *
    falloff *
    (v.ambient + (1 - v.ambient) * light) *
    motion *
    (p.stance === 'prone' ? 0.15 : crouch ? v.crouch : 1);
  if (p.flashlight) rate = Math.max(rate, glare ? v.beamRate : v.torchRate);
  rate *= peripheral * eye.alertness;
  if (d <= v.near) rate = Math.max(rate, v.nearRate);
  return { visible: true, rate, glare };
}

export function audible(ctx: Pick<SimContext, 'world'>, ear: Point, sound: SoundEvent) {
  const levels = Math.abs(floorOf(ear) - floorOf(sound.position));
  const d = Math.hypot(distance(ear, sound.position), elevation(ear) - elevation(sound.position));
  const radius = sound.radius * 0.68 ** levels;
  return d <= radius && (d <= radius * behavior.muffled || ctx.world.hasLineOfSight(ear, sound.position));
}
