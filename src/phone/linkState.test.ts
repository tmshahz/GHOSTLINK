import { describe, expect, it } from 'vitest';
import type { CompanionSnapshot, GameToCompanionEvent } from '../shared/events';
import { EMPTY_LINK, reduceLink, shouldRewatch, type LinkData } from './linkState';
import { MockSession } from './mock/session';
import { latestState, run } from './mock/testUtil';

function linked(): { d: LinkData; state: CompanionSnapshot } {
  const s = new MockSession();
  const events = [...s.drain(), ...run(s, 2)];
  const d = events.reduce((acc, e) => reduceLink(acc, e, 0), EMPTY_LINK);
  return { d, state: latestState(events)! };
}

const frame = (cameraId: string): GameToCompanionEvent => ({
  type: 'CAMERA_FRAME',
  cameraId,
  time: 10,
  image: 'data:,',
  width: 320,
  height: 180,
  targets: [],
});

describe('reduceLink', () => {
  it('builds map, state and comms from the event stream', () => {
    const { d } = linked();
    expect(d.map?.levelId).toBe('mock-estate');
    expect(d.state?.mission.status).toBe('active');
    expect(d.comms.length).toBeGreaterThanOrEqual(2);
  });

  it('ignores duplicate comms and intel (a reconnect replays them)', () => {
    const { d } = linked();
    const again = d.comms.reduce((acc, m) => reduceLink(acc, { type: 'COMMS', message: m }), d);
    expect(again.comms).toHaveLength(d.comms.length);
    const intel = { id: 'i1', title: 'T', category: 'evidence', body: 'B' } as const;
    const once = reduceLink(d, { type: 'INTEL_DISCOVERED', intel });
    expect(reduceLink(once, { type: 'INTEL_DISCOVERED', intel }).intel).toHaveLength(1);
  });

  it('keeps frames only from the camera being watched', () => {
    let { d } = linked();
    d = reduceLink(d, frame('cam-dock'));
    expect(d.frame).toBeNull();
    d = reduceLink(d, { type: 'LOCAL_WATCH', cameraId: 'cam-dock' });
    d = reduceLink(d, frame('cam-gate'));
    expect(d.frame).toBeNull();
    d = reduceLink(d, frame('cam-dock'), 1234);
    expect(d.frame).toMatchObject({ cameraId: 'cam-dock', receivedAt: 1234 });
    // Switching cameras clears the old picture.
    d = reduceLink(d, { type: 'LOCAL_WATCH', cameraId: 'cam-gate' });
    expect(d.frame).toBeNull();
  });

  it('keeps the feed open while its camera is off, and asks for it again when it is back', () => {
    let { d, state } = linked();
    d = reduceLink(d, { type: 'LOCAL_WATCH', cameraId: 'cam-dock' });
    const off: CompanionSnapshot = {
      ...state,
      devices: state.devices.map((x) => (x.id === 'cam-dock' ? { ...x, actions: [], state: { mode: 'disabled', secondsLeft: 6 } } : x)),
    };
    d = reduceLink(d, { type: 'SESSION_STATE', state: off });
    expect(d.watching).toBe('cam-dock');
    expect(shouldRewatch(d.watching, state, off)).toBe(false);
    expect(shouldRewatch(d.watching, off, state)).toBe(true);
    expect(shouldRewatch(d.watching, state, state)).toBe(false);
    expect(shouldRewatch(null, off, state)).toBe(false);
  });

  it('closes the feed when its network is lost, and a new MAP keeps the choice', () => {
    let { d, state } = linked();
    d = reduceLink(d, { type: 'LOCAL_WATCH', cameraId: 'cam-dock' });
    d = reduceLink(d, { type: 'MAP', map: d.map! });
    expect(d.watching).toBe('cam-dock');
    expect(d.state).toBeNull();
    d = reduceLink(d, { type: 'SESSION_STATE', state: { ...state, zones: [] } });
    expect(d.watching).toBeNull();
  });

  it('keeps the last 24 action results by request id', () => {
    let d = EMPTY_LINK;
    for (let i = 0; i < 30; i++) d = reduceLink(d, { type: 'ACTION_RESULT', requestId: `r${i}`, accepted: i % 2 === 0 }, i);
    expect(Object.keys(d.results)).toHaveLength(24);
    expect(d.results.r29).toMatchObject({ accepted: false, at: 29 });
    expect(d.results.r0).toBeUndefined();
    expect(d.lastResult?.requestId).toBe('r29');
  });

  it('holds a hack prompt until that hack is cleared', () => {
    let d = reduceLink(EMPTY_LINK, { type: 'HACK_PROMPT', hackId: 'h1', kind: 'camera', targetId: 'cam-x', targetName: 'X', seed: 5 }, 50);
    expect(d.hackPrompt).toMatchObject({ hackId: 'h1', receivedAt: 50 });
    d = reduceLink(d, { type: 'LOCAL_CLEAR_PROMPT', hackId: 'other' });
    expect(d.hackPrompt).not.toBeNull();
    d = reduceLink(d, { type: 'LOCAL_CLEAR_PROMPT', hackId: 'h1' });
    expect(d.hackPrompt).toBeNull();
  });
});
