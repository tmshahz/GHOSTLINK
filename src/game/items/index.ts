/**
 * CODEX LANE — using items (tranq pistol, noise-maker, EMP).
 *
 * PLACEHOLDER: picking items up, the inventory and equipping already work (Simulation).
 * Using them does nothing yet. Replace per agents/tasks/003-codex-guard-brain-and-items.md.
 * Keep the exported signature.
 */
import type { ItemKind, Vec2 } from '../../shared/events';
import type { LevelDefinition } from '../level/types';
import type { SimContext } from '../sim/types';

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

export function createItemSystem(_level: LevelDefinition): ItemSystem {
  return {
    effects: [],
    use() {
      return false;
    },
    update() {},
  };
}
