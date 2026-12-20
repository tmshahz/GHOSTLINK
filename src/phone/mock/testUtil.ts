/** Helpers for the phone's headless tests (not shipped: only *.test.ts import this). */
import type { CompanionSnapshot, GameToCompanionEvent } from '../../shared/events';
import type { MockSession } from './session';

/** Step the session for `seconds` of wall time and collect what it sent. */
export function run(s: MockSession, seconds: number, dt = 0.05): GameToCompanionEvent[] {
  const out: GameToCompanionEvent[] = [];
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    s.step(dt);
    out.push(...s.drain());
  }
  return out;
}

/** Step until `until` holds for the latest SESSION_STATE (or give up after `max` seconds). */
export function runUntil(s: MockSession, until: (st: CompanionSnapshot) => boolean, max = 300, dt = 0.05): CompanionSnapshot | null {
  const n = Math.round(max / dt);
  for (let i = 0; i < n; i++) {
    s.step(dt);
    const st = latestState(s.drain());
    if (st && until(st)) return st;
  }
  return null;
}

export function latestState(events: GameToCompanionEvent[]): CompanionSnapshot | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type === 'SESSION_STATE') return e.state;
  }
  return null;
}

export function ofType<T extends GameToCompanionEvent['type']>(events: GameToCompanionEvent[], type: T): Extract<GameToCompanionEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameToCompanionEvent, { type: T }> => e.type === type);
}

/** Send a phone event and return what came straight back. */
export function send(s: MockSession, e: Parameters<MockSession['receive']>[0]): GameToCompanionEvent[] {
  s.receive(e);
  return s.drain();
}
