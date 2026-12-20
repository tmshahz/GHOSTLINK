/**
 * Shutter: the quick camera hack (vision §3, §6). Pure rules, no DOM; the view is QuickHack.tsx.
 *
 * Three rings, outside in. A sweep runs round the active ring; tap while it crosses the gap to
 * lock that ring and close the camera's shutter a third. Each ring is narrower and faster, and
 * the sweep reverses. 8 seconds in all; three misses lock you out.
 *
 *   clean    all 3 rings, at most 1 miss, within 6 s   -> camera off 25 s
 *   noisy    all 3 rings otherwise                     -> 15 s
 *   partial  time ran out with 1-2 rings locked        -> 8 s
 *   failed   3 misses, or time ran out with none       -> alert
 */
import { mulberry32 } from './weave';

export const STAGES = 3;
export const TIME_LIMIT_MS = 8000;
export const INTRO_MS = 650;
export const MAX_MISSES = 3;
export const CLEAN_MS = 6000;
/** A little forgiveness either side of the gap, so a tap on the edge counts. */
export const GRACE_DEG = 4;

const WIDTHS = [58, 46, 36];
const SPEEDS = [200, 255, 320];

export interface ShutterStage {
  /** Gap width, degrees. */
  width: number;
  /** Sweep speed, degrees per second. */
  speed: number;
  dir: 1 | -1;
  /** How far ahead of the sweep the gap starts, degrees. */
  offset: number;
}

export interface ShutterPuzzle {
  seed: number;
  stages: ShutterStage[];
  /** Radians, where the first sweep starts. */
  startAngle: number;
}

export interface ShutterRun {
  stage: number;
  hits: number;
  misses: number;
  startedMs: number;
  stageStartMs: number;
  /** Radians: the sweep's angle when this stage began (the last hit, or the start). */
  stageStartAngle: number;
  endedMs: number | null;
  lockout: boolean;
}

export type ShutterOutcome = 'clean' | 'noisy' | 'partial' | 'failed';

const rad = (d: number) => (d * Math.PI) / 180;

export function createShutter(seed: number): ShutterPuzzle {
  const r = mulberry32(seed);
  let dir: 1 | -1 = r() < 0.5 ? 1 : -1;
  const stages: ShutterStage[] = [];
  for (let i = 0; i < STAGES; i++) {
    stages.push({ width: WIDTHS[i], speed: SPEEDS[i], dir, offset: 130 + r() * 100 });
    dir = dir === 1 ? -1 : 1;
  }
  return { seed, stages, startAngle: r() * Math.PI * 2 };
}

export function startRun(p: ShutterPuzzle, nowMs: number): ShutterRun {
  return { stage: 0, hits: 0, misses: 0, startedMs: nowMs, stageStartMs: nowMs, stageStartAngle: p.startAngle, endedMs: null, lockout: false };
}

export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function stageOf(p: ShutterPuzzle, run: ShutterRun): ShutterStage {
  return p.stages[Math.min(run.stage, p.stages.length - 1)];
}

/** The sweep's angle (radians) at nowMs. */
export function needleAngle(p: ShutterPuzzle, run: ShutterRun, nowMs: number): number {
  const st = stageOf(p, run);
  const t = Math.max(0, nowMs - run.stageStartMs) / 1000;
  return run.stageStartAngle + st.dir * rad(st.speed) * t;
}

/** Centre of the active gap (radians). */
export function gapCenter(p: ShutterPuzzle, run: ShutterRun): number {
  const st = stageOf(p, run);
  return run.stageStartAngle + st.dir * rad(st.offset);
}

export function gapWidth(p: ShutterPuzzle, run: ShutterRun): number {
  return rad(stageOf(p, run).width);
}

export function isInGap(p: ShutterPuzzle, run: ShutterRun, angle: number): boolean {
  return Math.abs(angleDiff(angle, gapCenter(p, run))) <= gapWidth(p, run) / 2 + rad(GRACE_DEG);
}

export function isDone(run: ShutterRun): boolean {
  return run.endedMs !== null;
}

export function timedOut(run: ShutterRun, nowMs: number): boolean {
  return run.endedMs === null && nowMs - run.startedMs >= TIME_LIMIT_MS;
}

/** A tap at nowMs. Returns the next run and whether it hit. */
export function tap(p: ShutterPuzzle, run: ShutterRun, nowMs: number): { run: ShutterRun; hit: boolean } {
  if (run.endedMs !== null) return { run, hit: false };
  const a = needleAngle(p, run, nowMs);
  if (isInGap(p, run, a)) {
    const stage = run.stage + 1;
    const next: ShutterRun = { ...run, stage, hits: run.hits + 1, stageStartMs: nowMs, stageStartAngle: a };
    if (stage >= STAGES) next.endedMs = nowMs;
    return { run: next, hit: true };
  }
  const misses = run.misses + 1;
  const next: ShutterRun = { ...run, misses };
  if (misses >= MAX_MISSES) {
    next.lockout = true;
    next.endedMs = nowMs;
  }
  return { run: next, hit: false };
}

/** End the run because time ran out. */
export function expire(run: ShutterRun, nowMs: number): ShutterRun {
  if (run.endedMs !== null) return run;
  return { ...run, endedMs: nowMs };
}

export function scoreShutter(run: ShutterRun): { outcome: ShutterOutcome; traceAdded: number; durationMs: number } {
  const end = run.endedMs ?? run.startedMs + TIME_LIMIT_MS;
  const durationMs = Math.max(0, end - run.startedMs);
  if (run.lockout) return { outcome: 'failed', traceAdded: clampTrace(18 + 6 * run.misses), durationMs };
  if (run.hits >= STAGES) {
    const slow = Math.max(0, (durationMs - 4500) / 1000) * 3;
    const traceAdded = clampTrace(2 + 7 * run.misses + slow);
    const outcome: ShutterOutcome = run.misses <= 1 && durationMs <= CLEAN_MS ? 'clean' : 'noisy';
    return { outcome, traceAdded, durationMs };
  }
  if (run.hits === 0) return { outcome: 'failed', traceAdded: clampTrace(16 + 6 * run.misses), durationMs };
  return { outcome: 'partial', traceAdded: clampTrace(8 + 7 * run.misses), durationMs };
}

function clampTrace(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Time (ms after the stage starts) when the sweep reaches the gap centre. Used by tests and the demo. */
export function msToGap(p: ShutterPuzzle, run: ShutterRun): number {
  const st = stageOf(p, run);
  return (st.offset / st.speed) * 1000;
}
