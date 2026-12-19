/**
 * CODEX LANE — perception, security cameras, Ghostlink tracking.
 *
 * PLACEHOLDER for Step 0: cameras see nothing and Ghostlink tracks nobody.
 * Replace per docs/tasks/codex-01-guard-brain.md. Keep the exported signature.
 */
import type { LevelDefinition } from '../level/types';
import type { StealthSystem } from '../sim/types';

export function createStealthSystem(_level: LevelDefinition): StealthSystem {
  return {
    update() {},
    trackedEnemies() {
      return [];
    },
  };
}
