/**
 * CODEX LANE — guard AI.
 *
 * This is a PLACEHOLDER so the Step 0 build has a moving guard: it walks the authored
 * route and never notices anything. Replace it with the real guard brain described in
 * agents/tasks/003-codex-guard-brain-and-items.md. Keep the exported signature.
 */
import type { LevelDefinition } from '../level/types';
import type { GuardState, GuardSystem, SimContext } from '../sim/types';

const WALK_SPEED = 1.35;
const TURN_SPEED = 4;

export function createGuardSystem(level: LevelDefinition): GuardSystem {
  const guards: GuardState[] = level.guards.map((g) => ({
    id: g.id,
    position: { ...g.spawn },
    facing: 0,
    mood: 'patrol',
    suspicion: 0,
    speed: 0,
    flashlightOn: g.equipment.includes('flashlight'),
    visionRange: 9,
    visionFov: 1.6,
  }));
  const progress = level.guards.map(() => ({ index: 0, waitLeft: 0 }));

  return {
    guards,
    update(dt: number, _ctx: SimContext) {
      level.guards.forEach((def, i) => {
        const g = guards[i];
        const p = progress[i];
        const target = def.route[p.index];
        if (!target) return;

        if (p.waitLeft > 0) {
          p.waitLeft -= dt;
          g.speed = 0;
          if (target.look !== undefined) g.facing = turnToward(g.facing, target.look, TURN_SPEED * dt);
          if (p.waitLeft <= 0) p.index = (p.index + 1) % def.route.length;
          return;
        }

        const dx = target.x - g.position.x;
        const dz = target.z - g.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.05) {
          if (target.wait) p.waitLeft = target.wait;
          else p.index = (p.index + 1) % def.route.length;
          return;
        }
        const step = Math.min(dist, WALK_SPEED * dt);
        g.position.x += (dx / dist) * step;
        g.position.z += (dz / dist) * step;
        g.speed = WALK_SPEED;
        g.facing = turnToward(g.facing, Math.atan2(dz, dx), TURN_SPEED * dt);
      });
    },
  };
}

export function turnToward(current: number, target: number, maxStep: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}
