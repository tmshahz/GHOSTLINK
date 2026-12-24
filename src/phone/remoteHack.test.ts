import { describe, expect, it } from 'vitest';
import { REMOTE_HACK_COOLDOWN, REMOTE_HACK_SECONDS } from '../shared/events';
import { readClock, gameRate, syncClock } from './clock';
import { MockSession } from './mock/session';
import { latestState, run, send } from './mock/testUtil';
import { remoteHack } from './remoteHack';
import { alertView, currentObjective, healthView, ringDash } from './status';

function game(legacy = false) {
  const s = new MockSession({ legacy });
  s.drain();
  run(s, 2);
  const state = () => latestState(run(s, 0.2))!;
  return { s, state, hack: (id: string) => { const st = state(); return remoteHack(st, st.devices.find((d) => d.id === id)!); } };
}
const disable = (s: MockSession, deviceId: string) => send(s, { type: 'REQUEST_DEVICE_ACTION', requestId: 'x', deviceId, action: 'disable' });

describe('remote camera hack', () => {
  it('ready, off with a countdown, in use elsewhere, recharging, then ready again', () => {
    const { s, hack } = game();
    expect(hack('cam-dock')).toEqual({ kind: 'ready' });
    disable(s, 'cam-dock');
    expect(hack('cam-dock')).toMatchObject({ kind: 'off', seconds: REMOTE_HACK_SECONDS });
    expect(hack('cam-gate').kind).toBe('in-use');
    run(s, REMOTE_HACK_SECONDS);
    const wait = hack('cam-dock');
    expect(wait.kind).toBe('recharging');
    expect((wait as { seconds: number }).seconds).toBeLessThanOrEqual(REMOTE_HACK_COOLDOWN);
    run(s, REMOTE_HACK_COOLDOWN);
    expect(hack('cam-dock')).toEqual({ kind: 'ready' });
  });

  it('says why when it cannot be used: locked network, or paused', () => {
    const { s, hack } = game();
    expect(hack('cam-wh-hall')).toEqual({ kind: 'locked' });
    s.runMock('pause');
    expect(hack('cam-dock')).toEqual({ kind: 'paused' });
  });

  it('hides on an older game that has no remote hack', () => {
    expect(game(true).hack('cam-dock')).toEqual({ kind: 'hidden' });
  });
});

describe('smooth countdowns', () => {
  it('runs between reports and does not jump on whole-second ones', () => {
    let c = syncClock(null, 6, 0, 1);
    expect(readClock(c, 500)).toBeCloseTo(5.5);
    let last = 6;
    for (let t = 200; t <= 5800; t += 200) {
      c = syncClock(c, Math.ceil(6 - t / 1000), t, 1);
      const v = readClock(c, t);
      expect(last - v).toBeCloseTo(0.2, 5);
      last = v;
    }
    expect(readClock(syncClock(c, 0, 6000, 1), 6000)).toBe(0);
  });

  it('follows the game when it disagrees, and stops while paused', () => {
    const c = syncClock(null, 6, 0, 1);
    expect(readClock(syncClock(c, 3.5, 100, 1), 100)).toBe(3.5);
    expect(readClock(syncClock(c, 6, 100, 0), 9000)).toBeCloseTo(5.9);
  });

  it('knows the game speed', () => {
    const { s, state } = game();
    expect(gameRate(state())).toBe(1);
    s.receive({ type: 'PHONE_ENGAGED', mode: 'hack' });
    expect(gameRate(state())).toBe(0.25);
    s.runMock('pause');
    expect(gameRate(state())).toBe(0);
  });
});

describe('status strip', () => {
  it('has a different word for every phase, and only evasion and caution drain', () => {
    const phases = (['alert', 'evasion', 'caution', 'clear'] as const).map((phase) => alertView({ threat: { phase, remaining: 0.4 } })!);
    expect(new Set(phases.map((p) => p.word)).size).toBe(4);
    expect(phases.map((p) => p.remaining)).toEqual([1, 0.4, 0.4, 1]);
    expect(ringDash(0.5, 10).split(' ').map(Number)).toEqual([31.42, 62.83]);
  });

  it('shows health and the first open main objective', () => {
    const { s, state } = game();
    s.runMock('hit');
    expect(healthView(state())).toEqual({ now: 4, max: 5, low: false });
    s.runMock('hit');
    s.runMock('hit');
    expect(healthView(state())).toMatchObject({ now: 2, low: true });
    expect(currentObjective(state())).toMatch(/steal the data/i);
  });

  it('hides everything an older game does not send', () => {
    const st = game(true).state();
    expect(alertView(st)).toBeNull();
    expect(healthView(st)).toBeNull();
    expect(currentObjective(st)).toBeTruthy();
  });
});
