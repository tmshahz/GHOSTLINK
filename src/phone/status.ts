/**
 * The status strip's words: the live alert ring (contract 014 `threat`), matching the ring on the
 * laptop. Every phase has its own word and icon, so it never depends on colour alone.
 */
import type { CompanionSnapshot, Threat } from '../shared/events';

export interface AlertView {
  phase: Threat['phase'];
  word: string;
  /** How full the ring is, 1..0. */
  remaining: number;
}

const WORD: Record<Threat['phase'], string> = {
  alert: 'Hunted',
  evasion: 'They lost you',
  caution: 'Suspicious',
  clear: 'Clear',
};

/** The ring to draw, or null when the game is too old to send one. */
export function alertView(s: Pick<CompanionSnapshot, 'threat'>): AlertView | null {
  if (!s.threat) return null;
  const { phase, remaining } = s.threat;
  const full = phase === 'alert' || phase === 'clear';
  return { phase, word: WORD[phase], remaining: full ? 1 : Math.max(0, Math.min(1, remaining)) };
}

/**
 * Dash pattern for a ring that starts at twelve o'clock and runs clockwise: as `remaining` falls,
 * its end draws back counterclockwise until nothing is left.
 */
export function ringDash(remaining: number, radius: number): string {
  const c = 2 * Math.PI * radius;
  return `${(c * remaining).toFixed(2)} ${c.toFixed(2)}`;
}

/** Health as filled segments, or null when the game doesn't send it. */
export function healthView(s: Pick<CompanionSnapshot, 'player'>): { now: number; max: number; low: boolean } | null {
  const { health, maxHealth } = s.player;
  if (health === undefined || !maxHealth) return null;
  const now = Math.max(0, Math.min(maxHealth, Math.ceil(health)));
  return { now, max: maxHealth, low: now <= 2 };
}

export function currentObjective(s: Pick<CompanionSnapshot, 'mission'>): string {
  return s.mission.objectives?.find((o) => !o.done && !o.optional)?.text ?? s.mission.objective;
}
