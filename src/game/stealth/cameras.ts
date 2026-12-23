import type { CameraRuntime, GuardState, SimContext } from '../sim/types';
import { elevation } from '../level/types';
import { vision } from './config';
import { bearing, distance, inCone, perceive } from './perception';

export const FEED_PITCH = -0.28;

/** Reject subjects outside the pitched 16:9 lens as well as through walls. */
export function onFeed(ctx: Pick<SimContext, 'world'>, camera: CameraRuntime, g: GuardState) {
  const { def, facing } = camera;
  const eye = { ...def, facing, alertness: 1 };
  if (camera.mode !== 'online' || !inCone(eye, g.position)) return false;
  const d = distance(def.position, g.position),
    off = bearing(def.position, g.position) - facing;
  const y = elevation(g.position) + (g.mood === 'down' ? 0.24 : 1.1) - elevation(def.position) - def.height;
  const depth = d * Math.cos(off) * Math.cos(FEED_PITCH) + y * Math.sin(FEED_PITCH);
  const up = y * Math.cos(FEED_PITCH) - d * Math.cos(off) * Math.sin(FEED_PITCH);
  const width = depth * Math.tan(def.fov / 2);
  return (
    Math.abs(up) <= (width * 9) / 16 &&
    Math.abs(d * Math.sin(off)) <= width &&
    !ctx.world.obscured(def.position, g.position) &&
    ctx.world.hasLineOfSight(def.position, g.position, { lowCoverBlocks: g.mood === 'down' })
  );
}

export class CameraNetwork {
  private suspicion = new Map<string, number>();
  update(dt: number, ctx: SimContext) {
    for (const camera of ctx.devices.cameras) {
      const { def, facing } = camera;
      if (camera.mode !== 'online') {
        this.suspicion.delete(def.id);
        continue;
      }
      const sight = perceive({ ...def, facing, alertness: 1 }, ctx);
      const previous = this.suspicion.get(def.id) ?? 0;
      const next = Math.max(0, Math.min(1, previous + dt * (sight.visible ? sight.rate : -vision.decay)));
      this.suspicion.set(def.id, next);
      if (next === 1 && previous < 1) {
        ctx.stats.timesSpotted++;
        ctx.raiseAlert(1, 'camera');
        ctx.stimuli.push({ kind: 'camera', position: { ...ctx.player.position } });
        ctx.say('intercept', def.name + ' has movement. Check it out.');
      }
    }
  }
}
