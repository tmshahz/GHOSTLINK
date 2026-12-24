/**
 * Countdowns that move smoothly although the game only reports five times a second, often in whole
 * seconds. The clock runs on its own and is only pulled back when the game disagrees with it.
 */
import type { CompanionSnapshot } from '../shared/events';

export interface Clock {
  value: number;
  /** Local ms when `value` was true. */
  at: number;
  /** Game seconds per real second. */
  rate: number;
}

/** The world runs at a quarter speed while the operative is hacking, and not at all when paused. */
export function gameRate(s: Pick<CompanionSnapshot, 'mission' | 'player'>): number {
  if (s.mission.paused) return 0;
  return s.player.uplink ? 0.25 : 1;
}

export function readClock(c: Clock, now: number): number {
  return Math.max(0, c.value - ((now - c.at) / 1000) * c.rate);
}

export function syncClock(prev: Clock | null, reported: number, now: number, rate: number): Clock {
  if (prev && reported > 0) {
    const guess = readClock(prev, now);
    // Whole seconds are rounded up, so "4" means anything from 3 to 4. Allow a little lag on top.
    const slack = Number.isInteger(reported) ? 1 : 0;
    if (guess <= reported + 0.35 && guess >= reported - slack - 0.35) return { value: guess, at: now, rate };
  }
  return { value: Math.max(0, reported), at: now, rate };
}
