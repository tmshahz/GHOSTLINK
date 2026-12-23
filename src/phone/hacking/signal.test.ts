import { describe, expect, it } from 'vitest';
import {
  advance,
  arriveMs,
  ASSIST_AFTER,
  BAD_MS,
  createSignal,
  GOOD_MS,
  litCount,
  PAD_SIZE,
  press,
  ROUNDS,
  showMs,
  signalResult,
  signalTrace,
  startSignal,
  TRACE_LIMIT,
  TRACE_PER_MISTAKE,
  type SignalPuzzle,
  type SignalRun,
} from './signal';

const TICK = 16;

function until(p: SignalPuzzle, run: SignalRun, phase: SignalRun['phase'], maxMs = 10_000): SignalRun {
  let r = run;
  for (let t = 0; r.phase !== phase && t < maxMs; t += TICK) r = advance(p, r, TICK);
  expect(r.phase).toBe(phase);
  return r;
}

const wrongKey = (p: SignalPuzzle, r: SignalRun) => (p.rounds[r.round][r.entered] + 1) % PAD_SIZE;

/** Plays with a given pace per tap; `slips` wrong taps are made at the start of the given rounds. */
function play(seed: number, tapMs = 430, slips: number[] = []): SignalRun {
  const p = createSignal(seed);
  let r = startSignal();
  const left = [...slips];
  while (r.phase !== 'done') {
    r = until(p, r, 'input');
    for (let t = 0; t < tapMs; t += TICK) r = advance(p, r, TICK);
    if (r.phase !== 'input') continue;
    const slip = left.indexOf(r.round);
    if (slip >= 0) {
      left.splice(slip, 1);
      r = press(p, r, wrongKey(p, r)).run;
      if (r.phase === 'bad') r = until(p, r, 'show');
      continue;
    }
    r = press(p, r, p.rounds[r.round][r.entered]).run;
    if (r.phase === 'good') for (let t = 0; t <= GOOD_MS; t += TICK) r = advance(p, r, TICK);
  }
  return r;
}

describe('Signal (building breach)', () => {
  it('is deterministic: the same seed gives the same signal, other seeds differ', () => {
    expect(createSignal(42)).toEqual(createSignal(42));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(createSignal(i))));
    expect(seen.size).toBe(40);
  });

  it('has three rounds, each a little longer, with no symbol twice in a round', () => {
    for (let seed = 0; seed < 50; seed++) {
      const p = createSignal(seed);
      expect(new Set(p.pad).size).toBe(PAD_SIZE);
      expect(p.rounds.map((r) => r.length)).toEqual([...ROUNDS]);
      for (const r of p.rounds) {
        expect(new Set(r).size).toBe(r.length);
        expect(r.every((k) => k >= 0 && k < PAD_SIZE)).toBe(true);
      }
    }
  });

  it('a normal clean run takes 8 to 12 seconds and leaves almost no trace', () => {
    for (const seed of [1, 2, 3, 99]) {
      const res = signalResult(play(seed));
      expect(res.outcome).toBe('clean');
      expect(res.traceAdded).toBeLessThanOrEqual(3);
      expect(res.durationMs).toBeGreaterThan(8000);
      expect(res.durationMs).toBeLessThan(12_500);
    }
  });

  it('lights symbols one by one, then goes dark for the taps', () => {
    const p = createSignal(7);
    let r = startSignal();
    expect(litCount(p, r)).toBe(1);
    r = advance(p, r, arriveMs(3));
    expect(litCount(p, r)).toBe(3);
    expect(litCount(p, until(p, r, 'input'))).toBe(0);
  });

  it('a mistake costs trace and replays the same round, keeping earlier rounds', () => {
    const p = createSignal(5);
    let r = until(p, startSignal(), 'input');
    for (const k of p.rounds[0]) r = press(p, r, k).run;
    r = until(p, r, 'input');
    expect(r.round).toBe(1);
    r = press(p, r, p.rounds[1][0]).run;
    const before = signalTrace(r);
    const miss = press(p, r, wrongKey(p, r));
    expect(miss.result).toBe('miss');
    expect(signalTrace(miss.run)).toBe(before + TRACE_PER_MISTAKE);
    r = advance(p, miss.run, BAD_MS);
    expect(r).toMatchObject({ phase: 'show', round: 1, entered: 0 });
  });

  it('after two slips in a round the signal stays lit, and the next round is dark again', () => {
    const p = createSignal(11);
    let r = startSignal();
    for (let i = 0; i < ASSIST_AFTER; i++) {
      r = until(p, r, 'input');
      expect(litCount(p, r)).toBe(0);
      r = press(p, r, wrongKey(p, r)).run;
    }
    r = until(p, r, 'input');
    expect(litCount(p, r)).toBe(ROUNDS[0]);
    for (const k of p.rounds[0]) r = press(p, r, k).run;
    r = until(p, r, 'input');
    expect(r.round).toBe(1);
    expect(litCount(p, r)).toBe(0);
  });

  it('is finishable after several mistakes: noisy, not failed', () => {
    const res = signalResult(play(21, 430, [0, 1, 1, 2, 2]));
    expect(res.outcome).toBe('noisy');
    expect(res.traceAdded).toBeGreaterThan(5 * TRACE_PER_MISTAKE);
    expect(res.traceAdded).toBeLessThan(TRACE_LIMIT);
  });

  it('only a full trace bar fails it', () => {
    const p = createSignal(3);
    let r = startSignal();
    let misses = 0;
    while (r.phase !== 'done') {
      r = until(p, r, 'input');
      r = press(p, r, wrongKey(p, r)).run;
      misses++;
      if (r.phase === 'bad') r = until(p, r, 'show');
    }
    expect(r.outcome).toBe('failed');
    expect(misses).toBeGreaterThanOrEqual(6);
    expect(signalResult(r)).toMatchObject({ outcome: 'failed', traceAdded: TRACE_LIMIT });
  });

  it('ignores taps while the signal is arriving, and lets quick players start early', () => {
    const p = createSignal(9);
    let r = startSignal();
    expect(press(p, r, p.rounds[0][0]).result).toBe('ignored');
    r = advance(p, r, arriveMs(3));
    expect(r.phase).toBe('show');
    expect(press(p, r, p.rounds[0][0])).toMatchObject({ result: 'hit', run: { phase: 'input', entered: 1 } });
  });

  it('holds still when time does not advance (paused), and shows replays for longer', () => {
    const p = createSignal(13);
    const r = advance(p, startSignal(), 200);
    expect(advance(p, r, 0)).toEqual(r);
    expect(showMs(3, true)).toBeGreaterThan(showMs(3, false));
  });
});
