/**
 * Signal: the building breach. A short codec signal lights up, goes dark, and you tap it back in
 * order. Three quick rounds, each one symbol longer. Pure and seeded; the view is Breach.tsx.
 *
 * Forgiving on purpose: a wrong tap costs a little time and trace and replays the round, and after
 * two slips in a round the signal stays lit while you tap. Only a full trace bar fails it.
 */
import type { HackResult } from '../../shared/events';
import { mulberry32 } from './rng';

export const SYMBOLS = ['triangle', 'ring', 'square', 'cross', 'wave', 'bars', 'diamond', 'chevron'] as const;
export type SymbolId = (typeof SYMBOLS)[number];

/** Symbols per round. */
export const ROUNDS = [3, 4, 5] as const;
export const PAD_SIZE = 6;

/** Each symbol arrives this long after the one before it. */
export const ARRIVE_MS = 170;
/** How long the whole signal stays lit once the last symbol is in: base plus a bit per symbol. */
export const HOLD_BASE_MS = 450;
export const HOLD_PER_SYMBOL_MS = 170;
/** Replays hold longer. */
export const REPLAY_EXTRA_MS = 500;
export const GOOD_MS = 380;
export const BAD_MS = 650;
/** Slips in one round before the signal stays lit while you tap. */
export const ASSIST_AFTER = 2;

export const TRACE_BASE = 2;
export const TRACE_PER_MISTAKE = 8;
/** After this long, the trace creeps up by one a second. */
export const TRACE_GRACE_MS = 15_000;
/** The breach fails when the trace it made reaches this. */
export const TRACE_LIMIT = 60;

export interface SignalPuzzle {
  /** What each key on the pad shows. It stays put for the whole breach. */
  pad: SymbolId[];
  /** Pad indexes to repeat, per round. */
  rounds: number[][];
}

export type SignalPhase = 'show' | 'input' | 'good' | 'bad' | 'done';

export interface SignalRun {
  round: number;
  phase: SignalPhase;
  /** Time spent in this phase. */
  phaseMs: number;
  /** Correct taps so far this round. */
  entered: number;
  /** The wrong key, while phase is 'bad'. */
  wrong: number | null;
  mistakes: number;
  roundMistakes: number;
  elapsedMs: number;
  outcome: 'clean' | 'noisy' | 'failed' | null;
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function createSignal(seed: number): SignalPuzzle {
  const next = mulberry32(seed);
  const pad = shuffled(SYMBOLS, next).slice(0, PAD_SIZE);
  // Every symbol in a round is different, so a round reads as one shape sequence.
  const rounds = ROUNDS.map((n) => shuffled(pad.map((_, i) => i), next).slice(0, n));
  return { pad, rounds };
}

export function startSignal(): SignalRun {
  return { round: 0, phase: 'show', phaseMs: 0, entered: 0, wrong: null, mistakes: 0, roundMistakes: 0, elapsedMs: 0, outcome: null };
}

export function arriveMs(length: number): number {
  return ARRIVE_MS * length;
}

export function showMs(length: number, replay: boolean): number {
  return arriveMs(length) + HOLD_BASE_MS + HOLD_PER_SYMBOL_MS * length + (replay ? REPLAY_EXTRA_MS : 0);
}

/** Trace made so far, 0..TRACE_LIMIT. */
export function signalTrace(run: SignalRun): number {
  const slow = Math.max(0, run.elapsedMs - TRACE_GRACE_MS) / 1000;
  return Math.min(TRACE_LIMIT, Math.round(TRACE_BASE + run.mistakes * TRACE_PER_MISTAKE + slow));
}

/** Symbols of the current round lit right now: all of them, some (arriving), or none (dark). */
export function litCount(p: SignalPuzzle, run: SignalRun): number {
  const n = p.rounds[run.round].length;
  if (run.phase === 'show') return Math.min(n, Math.floor(run.phaseMs / ARRIVE_MS) + 1);
  if (run.phase === 'input') return run.roundMistakes >= ASSIST_AFTER ? n : 0;
  return run.phase === 'bad' ? 0 : n;
}

function enter(run: SignalRun, phase: SignalPhase, patch: Partial<SignalRun> = {}): SignalRun {
  return { ...run, phase, phaseMs: 0, wrong: null, ...patch };
}

function finishIfTraced(run: SignalRun): SignalRun {
  return run.phase !== 'done' && signalTrace(run) >= TRACE_LIMIT ? enter(run, 'done', { outcome: 'failed' }) : run;
}

/** Let `dtMs` pass. Not calling this holds the whole breach still (a paused game). */
export function advance(p: SignalPuzzle, run: SignalRun, dtMs: number): SignalRun {
  if (run.phase === 'done') return run;
  const cur: SignalRun = { ...run, phaseMs: run.phaseMs + dtMs, elapsedMs: run.elapsedMs + dtMs };
  const traced = finishIfTraced(cur);
  if (traced !== cur) return traced;
  switch (cur.phase) {
    case 'show':
      return cur.phaseMs >= showMs(p.rounds[cur.round].length, cur.roundMistakes > 0) ? enter(cur, 'input') : cur;
    case 'bad':
      return cur.phaseMs >= BAD_MS ? enter(cur, 'show', { entered: 0 }) : cur;
    case 'good':
      if (cur.phaseMs < GOOD_MS) return cur;
      if (cur.round + 1 < p.rounds.length) return enter(cur, 'show', { round: cur.round + 1, entered: 0, roundMistakes: 0 });
      return enter(cur, 'done', { outcome: cur.mistakes === 0 ? 'clean' : 'noisy' });
    default:
      return cur;
  }
}

/** Tap a key. Quick players may start as soon as the whole signal is in. */
export function press(p: SignalPuzzle, run: SignalRun, key: number): { run: SignalRun; result: 'hit' | 'miss' | 'ignored' } {
  const want = p.rounds[run.round];
  const early = run.phase === 'show' && run.phaseMs >= arriveMs(want.length);
  if (run.phase !== 'input' && !early) return { run, result: 'ignored' };
  const cur = early ? enter(run, 'input') : run;
  if (key !== want[cur.entered]) {
    const bad = enter(cur, 'bad', { wrong: key, mistakes: cur.mistakes + 1, roundMistakes: cur.roundMistakes + 1 });
    return { run: finishIfTraced(bad), result: 'miss' };
  }
  const entered = cur.entered + 1;
  return { run: entered === want.length ? enter(cur, 'good', { entered }) : { ...cur, entered }, result: 'hit' };
}

export function signalResult(run: SignalRun): HackResult {
  return { outcome: run.outcome ?? 'aborted', traceAdded: run.outcome ? signalTrace(run) : 0, durationMs: Math.round(run.elapsedMs) };
}
