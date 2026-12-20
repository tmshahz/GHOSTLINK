import { describe, expect, it } from 'vitest';
import {
  CLEAN_MS,
  MAX_MISSES,
  STAGES,
  TIME_LIMIT_MS,
  createShutter,
  expire,
  gapCenter,
  isDone,
  isInGap,
  msToGap,
  needleAngle,
  scoreShutter,
  startRun,
  tap,
  timedOut,
  type ShutterPuzzle,
  type ShutterRun,
} from './shutter';

/** Tap each ring as the sweep crosses its gap centre, starting at t0 and waiting `lag` ms extra. */
function perfectRun(p: ShutterPuzzle, t0 = 0, lag = 0): ShutterRun {
  let run = startRun(p, t0);
  let now = t0;
  for (let i = 0; i < STAGES; i++) {
    now += msToGap(p, run) + lag;
    const r = tap(p, run, now);
    expect(r.hit).toBe(true);
    run = r.run;
  }
  return run;
}

/** A time in the current stage when the sweep is far from the gap. */
function missTime(run: ShutterRun): number {
  return run.stageStartMs + 5;
}

describe('Shutter quick hack', () => {
  it('is deterministic for a seed and different across seeds', () => {
    expect(createShutter(42)).toEqual(createShutter(42));
    expect(createShutter(42)).not.toEqual(createShutter(43));
  });

  it('gets narrower and faster, and the sweep reverses each ring', () => {
    const p = createShutter(7);
    for (let i = 1; i < STAGES; i++) {
      expect(p.stages[i].width).toBeLessThan(p.stages[i - 1].width);
      expect(p.stages[i].speed).toBeGreaterThan(p.stages[i - 1].speed);
      expect(p.stages[i].dir).toBe(-p.stages[i - 1].dir);
    }
  });

  it('the sweep starts outside the gap and reaches its centre at msToGap', () => {
    for (let seed = 1; seed < 40; seed++) {
      const p = createShutter(seed);
      const run = startRun(p, 0);
      expect(isInGap(p, run, needleAngle(p, run, 0))).toBe(false);
      const a = needleAngle(p, run, msToGap(p, run));
      expect(Math.abs(Math.atan2(Math.sin(a - gapCenter(p, run)), Math.cos(a - gapCenter(p, run))))).toBeLessThan(1e-9);
    }
  });

  it('three clean taps fast is a clean result with little trace', () => {
    for (let seed = 1; seed < 30; seed++) {
      const p = createShutter(seed);
      const run = perfectRun(p);
      expect(isDone(run)).toBe(true);
      const s = scoreShutter(run);
      expect(run.endedMs!).toBeLessThan(CLEAN_MS);
      expect(s.outcome).toBe('clean');
      expect(s.traceAdded).toBeLessThanOrEqual(5);
    }
  });

  it('two misses on the way make it noisy', () => {
    const p = createShutter(11);
    let run = startRun(p, 0);
    run = tap(p, run, missTime(run)).run;
    run = tap(p, run, missTime(run)).run;
    expect(run.misses).toBe(2);
    let now = run.stageStartMs;
    for (let i = 0; i < STAGES; i++) {
      now = run.stageStartMs + msToGap(p, run);
      run = tap(p, run, now).run;
    }
    expect(run.hits).toBe(STAGES);
    const s = scoreShutter(run);
    expect(s.outcome).toBe('noisy');
    expect(s.traceAdded).toBeGreaterThan(scoreShutter(perfectRun(p)).traceAdded);
  });

  it('three misses lock you out: failed', () => {
    const p = createShutter(5);
    let run = startRun(p, 0);
    for (let i = 0; i < MAX_MISSES; i++) run = tap(p, run, missTime(run)).run;
    expect(run.lockout).toBe(true);
    expect(isDone(run)).toBe(true);
    expect(scoreShutter(run).outcome).toBe('failed');
    // Further taps do nothing.
    expect(tap(p, run, 100).run).toBe(run);
  });

  it('running out of time: partial with a ring locked, failed with none', () => {
    const p = createShutter(9);
    let run = startRun(p, 0);
    expect(timedOut(run, TIME_LIMIT_MS - 1)).toBe(false);
    expect(timedOut(run, TIME_LIMIT_MS)).toBe(true);
    expect(scoreShutter(expire(run, TIME_LIMIT_MS)).outcome).toBe('failed');

    run = tap(p, run, msToGap(p, run)).run;
    expect(run.hits).toBe(1);
    const s = scoreShutter(expire(run, TIME_LIMIT_MS));
    expect(s.outcome).toBe('partial');
    expect(s.durationMs).toBe(TIME_LIMIT_MS);
  });
});
