import type { ItemKind, Vec2 } from '../../shared/events';
import { sameFloor, type LevelDefinition } from '../level/types';
import type { GuardState, LightRuntime, SimContext } from '../sim/types';
import { distance } from '../stealth/perception';
import { endpoint } from './trajectory';

export interface ItemUse {
  kind: ItemKind;
  /** World point under the mouse cursor (ground plane), or null if none. */
  aim: Vec2 | null;
}

export interface ItemSystem {
  /** Try to use an item. Return true if a round/charge was spent. */
  use(use: ItemUse, ctx: SimContext): boolean;
  update(dt: number, ctx: SimContext): void;
  /** Short-lived visual effects for the renderer (dart tracers, thrown objects, EMP pulses). */
  readonly effects: readonly ItemEffect[];
}

export interface ItemEffect {
  id: number;
  kind: 'dart' | 'throw' | 'emp';
  from: Vec2;
  to: Vec2;
  /** Mission time the effect started / ends. */
  start: number;
  end: number;
}

export const EMP_RADIUS = 5;
const EMP_SECONDS = 15;
const FLIGHT = 0.6;
const DART_RANGE = 12;
const THROW_RANGE = 9;
const HIT_RADIUS = 0.45;

function fire(ctx: SimContext, from: Vec2, to: Vec2) {
  const length = distance(from, to);
  const ux = (to.x - from.x) / length, uz = (to.z - from.z) / length;
  let hit: GuardState | undefined;
  let nearest = length;
  for (const g of ctx.guards) {
    if (!sameFloor(from,g.position) || g.mood === 'down') continue;
    const dx = g.position.x - from.x, dz = g.position.z - from.z;
    const along = dx * ux + dz * uz;
    if (along < 0 || along > nearest || Math.abs(dx * uz - dz * ux) > HIT_RADIUS) continue;
    if (!ctx.world.hasLineOfSight(from, g.position)) continue;
    nearest = along;
    hit = g;
  }
  ctx.emitSound({ category: 'impact', position: from, radius: 2.5, intensity: 0.45, source: 'player' });
  if (hit) {
    ctx.stimuli.push({ kind: 'dart', guardId: hit.id });
    ctx.say('system', 'Dart hit. Sedative taking effect.');
    return { ...from, x: from.x + ux * nearest, z: from.z + uz * nearest };
  }
  ctx.emitSound({ category: 'impact', position: to, radius: 3, intensity: 0.55, source: 'player' });
  ctx.say('system', 'Dart missed.');
  return to;
}

export function createItemSystem(_level: LevelDefinition): ItemSystem {
  let id = 0;
  const effects: ItemEffect[] = [];
  const flights: { effect: ItemEffect; emp: boolean }[] = [];
  const previous = new Map<LightRuntime, boolean>();

  function effect(kind: ItemEffect['kind'], from: Vec2, to: Vec2, start: number, duration: number) {
    const fx = { id: ++id, kind, from, to, start, end: start + duration };
    effects.push(fx);
    return fx;
  }

  function pulse(ctx: SimContext, position: Vec2) {
    const until = ctx.time + EMP_SECONDS;
    for (const camera of ctx.devices.cameras) {
      if (!sameFloor(position, camera.def.position) || distance(position, camera.def.position) > EMP_RADIUS) continue;
      camera.mode = 'disabled';
      camera.modeUntil = Math.max(until, camera.modeUntil);
    }
    for (const light of ctx.devices.lights) {
      if (!sameFloor(position, light.def.position) || distance(position, light.def.position) > EMP_RADIUS) continue;
      if (!previous.has(light)) previous.set(light, light.on);
      light.empUntil = until;
      light.on = false;
      light.sinceToggle = 0;
    }
    ctx.stimuli.push({ kind: 'emp', position, radius: EMP_RADIUS });
    ctx.say('system', 'EMP discharged. Local outage for 15 seconds.');
    effect('emp', position, position, ctx.time, 0.65);
  }

  return {
    effects,
    use({ kind, aim }, ctx) {
      if (!aim || !['tranq-pistol','emp','noise-maker'].includes(kind)) return false;
      const from = { ...ctx.player.position };
      const dart = kind === 'tranq-pistol';
      const to = endpoint(ctx.world, from, aim, dart ? DART_RANGE : THROW_RANGE, dart);
      if (!to) return false;
      if (dart) effect('dart', from, fire(ctx, from, to), ctx.time, 0.16);
      else flights.push({ effect: effect('throw', from, to, ctx.time, FLIGHT), emp: kind === 'emp' });
      return true;
    },
    update(_dt, ctx) {
      for (let i = effects.length - 1; i >= 0; i--) {
        if (ctx.time >= effects[i].end) effects.splice(i, 1);
      }
      for (let i = flights.length - 1; i >= 0; i--) {
        const { effect, emp } = flights[i];
        if (ctx.time < effect.end) continue;
        flights.splice(i, 1);
        if (emp) pulse(ctx, effect.to);
        else {
          ctx.emitSound({ category: 'impact', position: effect.to, radius: 8, intensity: 0.8, source: 'player' });
          ctx.say('system', 'Noise-maker active.');
        }
      }
      for (const [light, on] of previous) {
        if (ctx.time < light.empUntil!) continue;
        light.on = on;
        light.sinceToggle = 0;
        delete light.empUntil;
        previous.delete(light);
      }
    },
  };
}
