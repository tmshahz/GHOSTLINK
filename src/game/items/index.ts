import type { ItemKind, Vec2 } from '../../shared/events';
import { elevation, sameFloor, type LevelDefinition, type Point } from '../level/types';
import type { GuardState, LightRuntime, SimContext } from '../sim/types';
import { bearing, distance } from '../stealth/perception';
import { combat } from '../stealth/config';
import { endpoint } from './trajectory';

export interface ItemUse {
  kind: ItemKind;
  place?: boolean;
  pitch?: number;
  aim: Vec2 | null;
}

export type ChargeKind = 'noise-maker' | 'emp' | 'c4';
export const actions = { 'noise-maker': 'activate', emp: 'trigger', c4: 'detonate' } as const;
export interface Charge {
  id: string;
  kind: ChargeKind;
  position: Point;
}
export interface ItemSystem {
  readonly charges: readonly Charge[];
  readonly dungeonDestroyed: boolean;
  trigger(id: string, action: string): boolean;
  /** Try to use an item. Return true if a round/charge was spent. */
  use(use: ItemUse, ctx: SimContext): boolean;
  update(dt: number, ctx: SimContext): void;
  /** Short-lived visual effects for the renderer (dart tracers, thrown objects, EMP pulses). */
  readonly effects: readonly ItemEffect[];
}

export interface ItemEffect {
  id: number;
  kind: 'dart' | 'throw' | 'emp' | 'shot' | 'blast' | 'sound' | 'strike' | 'place';
  from: Point;
  to: Point;
  /** Mission time the effect started / ends. */
  start: number;
  end: number;
}

export const EMP_RADIUS = 5;
const EMP_SECONDS = 15;
const FLIGHT = 0.6;
const DART_RANGE = 23;
export const BLAST_RADIUS = 6;
const THROW_RANGE = 9;
const HIT_RADIUS = 0.45;

function fire(ctx: SimContext, from: Point, to: Point, dart: boolean, pitch?: number) {
  const length = distance(from, to);
  if (length < 0.001) return to;
  const ux = (to.x - from.x) / length,
    uz = (to.z - from.z) / length;
  let head = false;
  let hit: GuardState | undefined;
  let nearest = length;
  for (const g of ctx.guards) {
    if (g.dead || (dart && g.mood === 'down')) continue;
    const dx = g.position.x - from.x,
      dz = g.position.z - from.z;
    const along = dx * ux + dz * uz;
    if (along < 0 || along > nearest || Math.abs(dx * uz - dz * ux) > HIT_RADIUS) continue;
    if (pitch === undefined && !sameFloor(from, g.position)) continue;
    let high = false;
    if (pitch !== undefined) {
      const eye = ctx.player.stance === 'prone' ? 0.44 : ctx.player.stance === 'crouch' ? 1.08 : 1.58;
      const y = elevation(from) + eye + Math.tan(pitch) * along - elevation(g.position);
      const centre =
        g.mood === 'down'
          ? 0.23
          : (g.heavy ? 1.78 : 1.68) - (g.staggered || g.coughing ? 0.18 : g.speed > 2.6 ? 0.1 : 0);
      high = Math.hypot(y - centre, dx * uz - dz * ux) <= combat.headRadius;
      if (y < -0.1 || (!high && y > centre + 0.05)) continue;
    }
    if (!ctx.world.hasLineOfSight(from, g.position, { lowCoverBlocks: ctx.player.stance !== 'stand' })) continue;
    nearest = along;
    hit = g;
    head = high;
  }
  ctx.emitSound({
    category: 'impact',
    position: from,
    radius: dart ? 2.5 : 46,
    intensity: dart ? 0.45 : 1,
    source: 'player',
  });
  if (hit) {
    ctx.player.marker = { at: ctx.time, head };
    ctx.stimuli.push(
      dart ? { kind: 'dart', guardId: hit.id, head } : { kind: 'hit', method: 'pistol', guardId: hit.id, head },
    );
    ctx.say('system', head ? 'Headshot.' : dart ? 'Dart hit.' : 'Shot connected.');
    return { ...hit.position, x: from.x + ux * nearest, z: from.z + uz * nearest };
  }
  ctx.emitSound({ category: 'impact', position: to, radius: 3, intensity: 0.55, source: 'player' });
  ctx.say('system', dart ? 'Dart missed.' : 'Shot missed.');
  return to;
}

export function createItemSystem(level: LevelDefinition): ItemSystem {
  const charges: Charge[] = [],
    pending: Charge[] = [];
  let dungeonDestroyed = false;
  let id = 0;
  const effects: ItemEffect[] = [];
  const flights: { effect: ItemEffect; kind: ItemKind }[] = [];
  const previous = new Map<LightRuntime, boolean>();

  function effect(kind: ItemEffect['kind'], from: Point, to: Point, start: number, duration: number) {
    const fx = { id: ++id, kind, from, to, start, end: start + duration };
    effects.push(fx);
    return fx;
  }

  function pulse(ctx: SimContext, position: Point) {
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

  function noise(ctx: SimContext, position: Point) {
    ctx.emitSound({ category: 'impact', position, radius: 8, intensity: 0.8, source: 'player' });
    effect('sound', position, position, ctx.time, 0.7);
    ctx.say('system', 'Noise-maker active.');
  }

  function blast(ctx: SimContext, position: Point) {
    const within = (p: Point, r: number) =>
      sameFloor(position, p) && distance(p, position) <= r && ctx.world.hasLineOfSight(position, p);
    ctx.emitSound({ category: 'impact', position, radius: 90, intensity: 1, source: 'device' });
    effect('blast', position, position, ctx.time, 0.8);
    ctx.raiseAlert(2, 'explosion');
    for (const g of ctx.guards)
      if (within(g.position, BLAST_RADIUS)) ctx.stimuli.push({ kind: 'hit', method: 'c4', guardId: g.id });
    if (level.targets && within(level.targets.dungeon, 2.5)) {
      dungeonDestroyed = true;
      ctx.world.collapseCages(level.targets.dungeon);
      ctx.say('system', 'Dungeon supports destroyed.');
    }
    if (within(ctx.player.position, BLAST_RADIUS)) ctx.damage(combat.blast, position, 'Killed by your C4 blast');
  }

  return {
    effects,
    charges,
    get dungeonDestroyed() {
      return dungeonDestroyed;
    },
    trigger(id, action) {
      const i = charges.findIndex((c) => c.id === id && actions[c.kind] === action);
      if (i < 0) return false;
      // Consume atomically. Resolve on the next fixed step so hearing and AI
      // see the same event even when the relay fires between frames.
      pending.push(...charges.splice(i, 1));
      return true;
    },
    use({ kind, aim, place, pitch }, ctx) {
      const p = ctx.player,
        from = { ...p.position };
      if (p.action && ctx.time < p.action.until) return false;
      if (kind === 'knife' || kind === 'knuckles') {
        const target = ctx.guards
          .filter(
            (g) =>
              g.mood !== 'down' &&
              !g.crossing &&
              sameFloor(g.position, from) &&
              distance(g.position, from) <= 1.4 &&
              ctx.world.hasLineOfSight(from, g.position, { lowCoverBlocks: true }) &&
              (g.coughing ||
                (g.suspicion < 0.35 && g.mood !== 'alert' && g.mood !== 'search') ||
                Math.cos(bearing(g.position, from) - g.facing) < -0.25),
          )
          .sort((a, b) => distance(a.position, from) - distance(b.position, from))[0];
        if (!target) return false;
        p.facing = bearing(from, target.position);
        p.action = { pose: 'takedown', until: ctx.time + 0.68 };
        ctx.stimuli.push({ kind: 'hit', method: kind, guardId: target.id });
        ctx.emitSound({ category: 'impact', position: from, radius: 4, intensity: 0.58, source: 'player' });
        effect('strike', from, target.position, ctx.time, 0.28);
        return true;
      }
      if (kind === 'c4' || (place && (kind === 'emp' || kind === 'noise-maker'))) {
        charges.push({ kind, id: 'charge-' + ++id, position: from });
        p.action = { pose: 'place', until: ctx.time + 0.45 };
        effect('place', from, from, ctx.time, 0.48);
        ctx.say('system', 'Charge placed. Remote control ready.');
        return true;
      }
      if (!aim) return false;
      const dart = kind === 'tranq-pistol',
        gun = dart || kind === 'pistol';
      if (!gun && kind !== 'emp' && kind !== 'noise-maker' && kind !== 'smoke') return false;
      const to = endpoint(ctx.world, from, aim, dart ? DART_RANGE : gun ? 39 : THROW_RANGE, gun);
      if (!to) return false;
      if (gun) effect(dart ? 'dart' : 'shot', from, fire(ctx, from, to, dart, pitch), ctx.time, 0.16);
      else {
        p.action = { pose: 'throw', until: ctx.time + 0.32 };
        flights.push({ effect: effect('throw', from, to, ctx.time, FLIGHT), kind });
      }
      return true;
    },
    update(_dt, ctx) {
      const clouds = ctx.world.smoke;
      for (let i = clouds.length - 1; i >= 0; i--) if (clouds[i].until <= ctx.time) clouds.splice(i, 1);
      for (const c of pending) {
        if (c.kind === 'c4') blast(ctx, c.position);
        else if (c.kind === 'emp') pulse(ctx, c.position);
        else noise(ctx, c.position);
      }
      pending.length = 0;
      for (let i = effects.length - 1; i >= 0; i--) {
        if (ctx.time >= effects[i].end) effects.splice(i, 1);
      }
      for (let i = flights.length - 1; i >= 0; i--) {
        const { effect, kind } = flights[i];
        if (ctx.time < effect.end) continue;
        flights.splice(i, 1);
        if (kind === 'smoke')
          clouds.push({ centre: effect.to, radius: combat.smokeRadius, until: ctx.time + combat.smokeDuration });
        else if (kind === 'emp') pulse(ctx, effect.to);
        else noise(ctx, effect.to);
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
