import { describe, expect, it } from 'vitest';
import { MockSession } from './mockScenario';

describe('MockSession', () => {
  it('starts linked-ready with annex rooms and a walking operative', () => {
    const s = new MockSession();
    s.step(0.2);
    const a = s.snapshot().state;
    expect(s.map.rooms.length).toBeGreaterThan(3);
    expect(a.player.inventory[0]?.kind).toBe('noise-maker');
    s.step(4);
    const b = s.snapshot().state;
    expect(b.mission.status).toBe('active');
    expect(b.player.position.x).not.toBe(a.player.position.x);
  });

  it('plays confirmed then stale enemy tracks', () => {
    const s = new MockSession();
    s.startMission();
    s.time = 7;
    s.step(0.2);
    const confirmed = s.snapshot().state.enemies.find((e) => e.id === 'g2');
    expect(confirmed?.confidence).toBe('confirmed');
    s.time = 13;
    s.step(0.2);
    const stale = s.snapshot().state.enemies.find((e) => e.id === 'g2');
    expect(stale?.confidence).toBe('stale');
  });

  it('lets the phone toggle a utilities light and unlock the storage door', () => {
    const s = new MockSession();
    s.startMission();
    s.send({ type: 'REQUEST_DEVICE_ACTION', requestId: '1', deviceId: 'lamp-yard', action: 'toggle' });
    expect(s.snapshot().lastResult?.accepted).toBe(true);
    const lamp = s.snapshot().state.devices.find((d) => d.id === 'lamp-yard');
    expect(lamp?.state.on).toBe(false);
    s.send({ type: 'REQUEST_DEVICE_ACTION', requestId: '2', deviceId: 'door-storage', action: 'unlock' });
    expect(s.snapshot().state.devices.find((d) => d.id === 'door-storage')?.state.locked).toBe(false);
  });
});
