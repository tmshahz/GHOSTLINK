import type { GuardState, SimContext } from '../sim/types';
import type { TrackedEnemy } from '../../shared/events';
import { vision } from './config';
import { inCone, perceive } from './perception';

export class CameraNetwork {
  private suspicion = new Map<string, number>();
  private fixes = new Map<string, TrackedEnemy>();

  update(dt: number, ctx: SimContext, guards: readonly GuardState[]) {
    for (const fix of this.fixes.values()) fix.confidence = 'stale';
    for (const camera of ctx.devices.cameras) {
      const { def, facing } = camera;
      if (camera.mode !== 'online') {
        this.suspicion.delete(def.id);
        continue;
      }
      const eye = { position: def.position, height: def.height, facing, fov: def.fov, range: def.range, alertness: 1 };
      const sight = perceive(eye, ctx);
      const previous = this.suspicion.get(def.id) ?? 0;
      const next = Math.max(0, Math.min(1, previous + dt * (sight.visible ? sight.rate : -vision.decay)));
      this.suspicion.set(def.id, next);
      if (next === 1 && previous < 1) {
        ctx.raiseAlert(1, 'camera');
        ctx.stimuli.push({ kind: 'camera', position: { ...ctx.player.position } });
        ctx.say('intercept', def.name + ' has movement. Check it out.');
      }

      if (!ctx.zones.has(def.networkZone)) continue;
      for (const g of guards) {
        if (!inCone(eye, g.position) || !ctx.world.hasLineOfSight(def.position, g.position)) continue;
        let fix = this.fixes.get(g.id);
        if (!fix) {
          fix = { id: g.id, position: { ...g.position }, facing: g.facing, lastSeenAt: ctx.time, confidence: 'confirmed', source: 'camera' };
          this.fixes.set(g.id, fix);
        }
        Object.assign(fix.position, g.position);
        fix.facing = g.facing;
        fix.lastSeenAt = ctx.time;
        fix.confidence = 'confirmed';
      }
    }
    for (const [id, fix] of this.fixes) if (ctx.time - fix.lastSeenAt >= vision.stale) this.fixes.delete(id);
  }

  trackedEnemies(time: number): TrackedEnemy[] {
    const result: TrackedEnemy[] = [];
    for (const fix of this.fixes.values()) {
      if (time - fix.lastSeenAt < vision.stale) result.push({ ...fix, position: { ...fix.position } });
    }
    return result;
  }
}
