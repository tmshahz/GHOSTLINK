import { describe, expect, it } from 'vitest';
import { FEED_HZ, REMOTE_HACK_COOLDOWN, REMOTE_HACK_SECONDS, SNAPSHOT_HZ, type HackResult } from '../../shared/events';
import { RELAY_MAX_MESSAGE_BYTES } from '../../shared/relayProtocol';
import { MockSession } from './session';
import { latestState, ofType, run, runUntil, send } from './testUtil';

const CLEAN: HackResult = { outcome: 'clean', traceAdded: 2, durationMs: 4000 };
const FAILED: HackResult = { outcome: 'failed', traceAdded: 20, durationMs: 8000 };
const ABORTED: HackResult = { outcome: 'aborted', traceAdded: 0, durationMs: 1000 };

function started(): MockSession {
  const s = new MockSession();
  s.drain();
  run(s, 2);
  return s;
}

describe('MockSession (v3 mock game)', () => {
  it('opens with a MAP of the estate: buildings, floors, extraction, and small enough for the relay', () => {
    const s = new MockSession();
    const events = s.drain();
    expect(events[0].type).toBe('MAP');
    const map = ofType(events, 'MAP')[0].map;
    expect(map.width).toBe(240);
    expect(map.tiles).toHaveLength(map.height);
    expect(map.tiles.every((row) => row.length === map.width)).toBe(true);
    expect(map.buildings?.map((b) => b.id)).toEqual(['main', 'warehouse', 'third']);
    const third = map.buildings!.find((b) => b.id === 'third')!;
    expect(third.floors.map((f) => f.index).sort()).toEqual([-1, 0, 1]);
    for (const b of map.buildings!) {
      for (const f of b.floors) {
        expect(f.tiles).toHaveLength(b.h);
        expect(f.tiles.every((row) => row.length === b.w)).toBe(true);
      }
    }
    expect(map.extraction).toBeDefined();
    const size = JSON.stringify({ op: 'send', data: events[0] }).length;
    expect(size).toBeGreaterThan(64 * 1024); // why the relay limit went up
    expect(size).toBeLessThan(RELAY_MAX_MESSAGE_BYTES / 4);
  });

  it('goes active after the briefing and sends SESSION_STATE at SNAPSHOT_HZ', () => {
    const s = new MockSession();
    s.drain();
    const first = run(s, 1);
    expect(latestState(first)?.mission.status).toBe('briefing');
    const second = run(s, 1);
    expect(latestState(second)?.mission.status).toBe('active');
    expect(ofType(second, 'SESSION_STATE').length).toBe(SNAPSHOT_HZ);
  });

  it('owns only the exterior at the start: outside cameras watchable, building ones locked', () => {
    const st = latestState(run(started(), 0.2))!;
    expect(st.zones).toEqual(['exterior']);
    const cams = st.devices.filter((d) => d.type === 'camera');
    expect(cams.filter((c) => c.zone === 'exterior').every((c) => c.actions.includes('watch'))).toBe(true);
    expect(cams.filter((c) => c.zone !== 'exterior').every((c) => c.actions.length === 0)).toBe(true);
    expect(cams.every((c) => typeof c.facing === 'number' && typeof c.range === 'number')).toBe(true);
  });

  it('the operative waits at the locked gate until the phone unlocks it', () => {
    const s = started();
    const atGate = runUntil(s, (st) => st.player.position.z < 153, 60);
    expect(atGate).not.toBeNull();
    run(s, 3);
    const waiting = latestState(run(s, 0.2))!;
    expect(waiting.player.position.z).toBeGreaterThan(151.5);
    const gate = waiting.devices.find((d) => d.id === 'dr-gate')!;
    expect(gate.state.locked).toBe(true);
    expect(gate.actions).toEqual(['unlock']);

    const back = send(s, { type: 'REQUEST_DEVICE_ACTION', requestId: 'r1', deviceId: 'dr-gate', action: 'unlock' });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ requestId: 'r1', accepted: true });
    const moved = runUntil(s, (st) => st.player.position.z < 149, 10);
    expect(moved).not.toBeNull();
  });

  it('rejects actions on a network the phone does not own', () => {
    const s = started();
    const back = send(s, { type: 'REQUEST_DEVICE_ACTION', requestId: 'r2', deviceId: 'dr-mb-data', action: 'unlock' });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'no-access' });
  });

  it('breach: needs the operative inside; clean takes the network, failed raises the alert', () => {
    const s = started();
    let back = send(s, { type: 'HACK_FINISHED', requestId: 'b0', kind: 'breach', targetId: 'warehouse', result: CLEAN });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'not-inside' });

    s.runMock('jump-breach');
    const inside = runUntil(s, (st) => st.player.breachable === 'warehouse', 30);
    expect(inside?.player.building).toBe('warehouse');

    back = send(s, { type: 'HACK_FINISHED', requestId: 'b1', kind: 'breach', targetId: 'warehouse', result: FAILED });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'breach-failed' });
    expect(ofType(back, 'ALERT_LEVEL_CHANGED')[0]).toMatchObject({ level: 1 });

    back = send(s, { type: 'HACK_FINISHED', requestId: 'b2', kind: 'breach', targetId: 'warehouse', result: CLEAN });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: true });
    expect(ofType(back, 'INTEL_DISCOVERED').map((e) => e.intel.id)).toContain('intel-colonel');
    const st = latestState(back)!;
    expect(st.zones).toContain('warehouse');
    expect(st.player.breachable).toBeNull();
    const inner = st.devices.filter((d) => d.zone === 'warehouse' && d.type === 'camera');
    expect(inner.length).toBeGreaterThan(0);
    expect(inner.every((c) => c.actions.includes('watch'))).toBe(true);
    expect(st.mission.objectives?.some((o) => o.id === 'dungeon')).toBe(true);

    back = send(s, { type: 'HACK_FINISHED', requestId: 'b3', kind: 'breach', targetId: 'warehouse', result: CLEAN });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'already-owned' });
  });

  it('quick hack: HACK_PROMPT, then the matching hackId blinds the camera for the outcome time', () => {
    const s = started();
    s.runMock('prompt');
    const prompt = ofType(s.drain(), 'HACK_PROMPT')[0];
    expect(prompt).toMatchObject({ kind: 'camera' });
    expect(prompt.targetName.length).toBeGreaterThan(0);

    let back = send(s, { type: 'HACK_FINISHED', requestId: 'q1', kind: 'camera', targetId: prompt.targetId, hackId: 'nope', result: CLEAN });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'hack-expired' });

    back = send(s, { type: 'HACK_FINISHED', requestId: 'q2', kind: 'camera', targetId: prompt.targetId, hackId: prompt.hackId, result: CLEAN });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: true });
    const cam = () => latestState(run(s, 0.2))!.devices.find((d) => d.id === prompt.targetId)!;
    expect(cam().state.mode).toBe('disabled');
    run(s, 26);
    expect(cam().state.mode).toBe('online');
  });

  it('quick hack: a failed run raises the alert, an aborted one changes nothing', () => {
    const s = started();
    s.runMock('prompt');
    let p = ofType(s.drain(), 'HACK_PROMPT')[0];
    let back = send(s, { type: 'HACK_FINISHED', requestId: 'a1', kind: 'camera', targetId: p.targetId, hackId: p.hackId, result: ABORTED });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'aborted' });
    expect(ofType(back, 'ALERT_LEVEL_CHANGED')).toHaveLength(0);

    s.runMock('prompt');
    p = ofType(s.drain(), 'HACK_PROMPT')[0];
    back = send(s, { type: 'HACK_FINISHED', requestId: 'f1', kind: 'camera', targetId: p.targetId, hackId: p.hackId, result: FAILED });
    expect(ofType(back, 'ALERT_LEVEL_CHANGED')[0]).toMatchObject({ level: 1, reason: 'camera-tamper' });
  });

  it('feeds: frames at FEED_HZ for a watched camera, guards in view as targets, tag from the feed', () => {
    const s = started();
    s.placeGuard('g1', 92.5, 166.5);
    expect(s.visibleTo('cam-dock')).toContain('g1');
    send(s, { type: 'WATCH_CAMERA', cameraId: 'cam-dock' });
    const events = run(s, 1);
    const frames = ofType(events, 'CAMERA_FRAME');
    expect(frames.length).toBeGreaterThanOrEqual(FEED_HZ);
    expect(frames.length).toBeLessThanOrEqual(FEED_HZ + 1);
    const f = frames[frames.length - 1];
    expect(f).toMatchObject({ cameraId: 'cam-dock', width: 320, height: 180 });
    const target = f.targets.find((t) => t.enemyId === 'g1')!;
    expect(target).toBeDefined();
    const [u, v, w, h] = target.box;
    for (const n of [u, v, w, h]) expect(n).toBeGreaterThanOrEqual(0);
    expect(u + w).toBeLessThanOrEqual(1.0001);
    expect(v + h).toBeLessThanOrEqual(1.0001);
    // Seen on a watched camera = on the map, from the camera.
    expect(latestState(events)!.enemies.find((e) => e.id === 'g1')).toMatchObject({ source: 'camera', confidence: 'confirmed' });

    let back = send(s, { type: 'TAG_ENEMY', requestId: 't1', enemyId: 'g2', viaCameraId: 'cam-dock' });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'not-visible' });
    back = send(s, { type: 'TAG_ENEMY', requestId: 't2', enemyId: 'g1', viaCameraId: 'cam-dock' });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: true });
    send(s, { type: 'WATCH_CAMERA', cameraId: null });
    const after = run(s, 1);
    expect(ofType(after, 'CAMERA_FRAME')).toHaveLength(0);
    expect(latestState(after)!.enemies.find((e) => e.id === 'g1')).toMatchObject({ tagged: true });
  });

  it('will not stream a camera on a network the phone does not own', () => {
    const s = started();
    send(s, { type: 'WATCH_CAMERA', cameraId: 'cam-mb-data' });
    expect(ofType(run(s, 1), 'CAMERA_FRAME')).toHaveLength(0);
  });

  it('charges: placed ones are devices with one fire action; C4 is loud', () => {
    const s = started();
    s.runMock('place-c4');
    s.runMock('place-emp');
    s.runMock('place-noise');
    const st = latestState(s.drain())!;
    const charges = st.devices.filter((d) => d.type === 'charge');
    expect(charges.map((c) => c.actions)).toEqual([['detonate'], ['trigger'], ['activate']]);
    expect(charges.every((c) => c.zone === 'kit')).toBe(true);

    const c4 = charges[0];
    const back = send(s, { type: 'REQUEST_DEVICE_ACTION', requestId: 'c1', deviceId: c4.id, action: 'detonate' });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: true });
    expect(ofType(back, 'ALERT_LEVEL_CHANGED')[0]).toMatchObject({ level: 2, reason: 'explosion' });
    expect(latestState(back)!.devices.some((d) => d.id === c4.id)).toBe(false);

    const emp = charges[1];
    const empBack = send(s, { type: 'REQUEST_DEVICE_ACTION', requestId: 'c2', deviceId: emp.id, action: 'trigger' });
    expect(ofType(empBack, 'ACTION_RESULT')[0]).toMatchObject({ accepted: true });
  });

  it('equips only what the operative carries', () => {
    const s = started();
    send(s, { type: 'EQUIP_ITEM', kind: 'knuckles' });
    expect(latestState(s.drain().concat(run(s, 0.2)))!.player.equipped).toBe('knuckles');
    send(s, { type: 'EQUIP_ITEM', kind: 'c4' });
    expect(latestState(run(s, 0.2))!.player.equipped).toBe('knuckles');
  });

  it('014 fields: health, score, pause, a hunt that calms down and a last known spot', () => {
    const s = started();
    let st = latestState(run(s, 0.2))!;
    expect(st.player).toMatchObject({ health: 5, maxHealth: 5 });
    expect(st).toMatchObject({ threat: { phase: 'clear' }, lastKnown: null, remoteHackReadyIn: 0 });
    expect(st.player.inventory.find((i) => i.kind === 'smoke')?.count).toBe(3);

    s.runMock('hit');
    s.runMock('knockout');
    s.runMock('spotted');
    st = latestState(run(s, 0.2))!;
    expect(st.player.health).toBe(4);
    expect(st.mission.score).toBe(100);
    expect(st.threat).toEqual({ phase: 'alert', remaining: 1 });
    const lost = runUntil(s, (x) => x.threat?.phase === 'evasion', 20)!;
    expect(lost.lastKnown).not.toBeNull();
    expect(runUntil(s, (x) => x.threat?.phase === 'caution', 30)).not.toBeNull();
    const calm = runUntil(s, (x) => x.threat?.phase === 'clear', 30)!;
    expect(calm.lastKnown).toBeNull();
  });

  it('pausing freezes time, keeps snapshots coming and refuses requests', () => {
    const s = started();
    s.runMock('pause');
    s.drain();
    const t = s.time;
    const events = run(s, 1);
    expect(s.time).toBe(t);
    expect(ofType(events, 'SESSION_STATE').length).toBe(SNAPSHOT_HZ);
    expect(latestState(events)!.mission.paused).toBe(true);
    const back = send(s, { type: 'REQUEST_DEVICE_ACTION', requestId: 'p1', deviceId: 'lt-dock', action: 'toggle' });
    expect(ofType(back, 'ACTION_RESULT')[0]).toMatchObject({ accepted: false, reason: 'paused' });
  });

  it('remote hack: one camera at a time, back after 6 s, then a cooldown', () => {
    const s = started();
    const cam = (id: string) => latestState(run(s, 0.2))!.devices.find((d) => d.id === id)!;
    const disable = (requestId: string, deviceId: string) => ofType(send(s, { type: 'REQUEST_DEVICE_ACTION', requestId, deviceId, action: 'disable' }), 'ACTION_RESULT')[0];
    expect(cam('cam-dock').actions).toEqual(['watch', 'disable']);
    expect(cam('cam-wh-hall').actions).toEqual([]);
    expect(disable('d0', 'cam-wh-hall')).toMatchObject({ accepted: false, reason: 'no-access' });
    expect(disable('d1', 'cam-dock')).toMatchObject({ accepted: true });
    expect(cam('cam-dock')).toMatchObject({ actions: [], state: { mode: 'disabled' } });
    expect(cam('cam-gate').actions).toEqual(['watch']);
    expect(disable('d2', 'cam-gate')).toMatchObject({ accepted: false, reason: 'cooldown' });
    run(s, REMOTE_HACK_SECONDS);
    expect(cam('cam-dock').actions).toEqual(['watch']);
    run(s, REMOTE_HACK_COOLDOWN);
    expect(cam('cam-gate').actions).toEqual(['watch', 'disable']);
  });

  it('legacy: an older game sends none of the new fields or actions', () => {
    const s = new MockSession({ legacy: true });
    s.drain();
    const st = latestState(run(s, 2))!;
    expect(st).not.toHaveProperty('threat');
    expect(st).not.toHaveProperty('lastKnown');
    expect(st).not.toHaveProperty('remoteHackReadyIn');
    expect(st.player).not.toHaveProperty('health');
    expect(st.mission).not.toHaveProperty('score');
    expect(st.devices.find((d) => d.id === 'cam-dock')!.actions).toEqual(['watch']);
  });

  it('runs the whole route to the data on its own (waits time out) and the uplink slows time', () => {
    const s = started();
    send(s, { type: 'PHONE_ENGAGED', mode: 'hack' });
    const t0 = s.time;
    run(s, 4);
    expect(s.time - t0).toBeCloseTo(1, 5);
    send(s, { type: 'PHONE_RELEASED' });
    const done = runUntil(s, (st) => st.mission.objectives?.find((o) => o.id === 'data')?.done === true, 900, 0.1);
    expect(done).not.toBeNull();
    expect(done!.zones).toEqual(expect.arrayContaining(['exterior', 'warehouse', 'main']));
  });
});
