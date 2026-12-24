import { expect, it, vi } from 'vitest';
import type { RelayClientOptions } from '../../shared/relayClient';
import { PROTOCOL_VERSION, type CompanionToGameEvent, type GameToCompanionEvent } from '../../shared/events';
import { testMap } from '../level/testMap';
import { centre } from '../level/types';
import { Simulation } from '../sim/simulation';
import { CompanionBridge } from './companionBridge';

let peer: RelayClientOptions<CompanionToGameEvent>;
vi.mock('../../shared/relayClient', () => ({
  RelayClient: class {
    linked = true;
    send = vi.fn();
    constructor(options: typeof peer) {
      peer = options;
    }
  },
}));

function connect() {
  const sim = new Simulation(testMap);
  sim.start();
  const bridge = new CompanionBridge(sim);
  peer.onPeerJoined!();
  return { sim, bridge };
}

it('cannot reset a pending quick hack with a late HELLO', () => {
  const { sim, bridge } = connect();
  sim.player.position = centre(13, 18);
  sim.step(0.01, { move: { x: 0, z: 0 }, sprint: false, crouch: false, hack: true, yaw: -Math.PI / 2, pitch: 0.45 });
  peer.onData!({ type: 'HELLO', protocol: PROTOCOL_VERSION });
  const events = vi.mocked(bridge.client.send).mock.calls.map(([event]) => event.type);
  expect(events.filter((type) => type === 'MAP' || type === 'HACK_PROMPT')).toEqual(['MAP', 'HACK_PROMPT']);
  peer.onData!({ type: 'PHONE_ENGAGED', mode: 'hack' });
  expect(sim.timeScale).toBe(0.25);
  peer.onStatus!('waiting');
  expect(sim.timeScale).toBe(1);
});

it('renders only the subscribed camera at feed cadence and stops immediately on release', () => {
  const { bridge } = connect();
  const frame: GameToCompanionEvent = {
    type: 'CAMERA_FRAME',
    cameraId: 'cam0',
    time: 0,
    image: 'jpeg',
    width: 320,
    height: 180,
    targets: [],
  };
  const render = vi.fn(() => frame);
  bridge.renderFeed = render;
  peer.onData!({ type: 'WATCH_CAMERA', cameraId: 'cam0' });
  for (let i = 0; i < 8; i++) bridge.update(0.125);
  expect(render).toHaveBeenCalledTimes(4);
  expect(bridge.client.send).toHaveBeenCalledWith(frame);
  peer.onData!({ type: 'WATCH_CAMERA', cameraId: null });
  bridge.update(0.5);
  expect(render).toHaveBeenCalledTimes(4);
});

it('holds simulation and rejects requests while streaming, preserving the channel on reset', () => {
  const { sim, bridge } = connect();
  const client = bridge.client;
  sim.hold('menu', true);
  sim.hold('another', true);
  sim.hold('another', false);
  const before = sim.snapshot();
  sim.step(4, { move: { x: 1, z: 0 }, sprint: true, crouch: false });
  peer.onData!({ type: 'REQUEST_DEVICE_ACTION', requestId: '1', deviceId: 'cam0', action: 'disable' });
  expect(client.send).toHaveBeenCalledWith({
    type: 'ACTION_RESULT',
    requestId: '1',
    accepted: false,
    reason: 'paused',
  });
  bridge.update(0.25);
  expect(before.mission.paused).toBe(true);
  expect(sim.snapshot()).toEqual(before);
  expect(client.send).toHaveBeenCalledWith({ type: 'SESSION_STATE', state: before });
  bridge.reset();
  expect(bridge.client).toBe(client);
  expect(sim.paused).toBe(false);
  expect(sim.mission.status).toBe('briefing');
  sim.start();
  expect(sim.requestDeviceAction('cam0', 'disable').accepted).toBe(true);
  bridge.reset();
  expect(sim.devices.cameras[0].mode).toBe('online');
});

it('defers a phone release until the last hold ends', () => {
  const { sim } = connect();
  peer.onData!({ type: 'PHONE_ENGAGED', mode: 'hack' });
  sim.hold('menu', true);
  sim.hold('other', true);
  const frozen = sim.snapshot();
  peer.onData!({ type: 'PHONE_RELEASED' });
  sim.hold('menu', false);
  expect(sim.snapshot()).toEqual(frozen);
  sim.hold('other', false);
  expect(sim.player.uplink).toBe(false);
  expect(sim.timeScale).toBe(1);
});
