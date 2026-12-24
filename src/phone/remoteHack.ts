/**
 * The remote camera hack (contract 014): one tap switches a camera off for a few seconds, one
 * camera at a time, then a short wait. This works out what the button should say. The game decides:
 * "ready" only ever means the camera lists 'disable' right now.
 */
import type { CompanionSnapshot, DeviceSnapshot } from '../shared/events';
import { REMOTE_HACK_COOLDOWN } from '../shared/events';

export type RemoteHack =
  | { kind: 'ready' }
  /** This camera is off, for this many more seconds. */
  | { kind: 'off'; seconds: number }
  /** The hack is holding another camera. Seconds until it is ready again. */
  | { kind: 'in-use'; seconds: number }
  | { kind: 'recharging'; seconds: number }
  | { kind: 'locked' }
  | { kind: 'paused' }
  | { kind: 'unavailable' }
  /** An older game without the remote hack: show nothing. */
  | { kind: 'hidden' };

export function remoteHack(s: CompanionSnapshot, cam: DeviceSnapshot): RemoteHack {
  if (cam.type !== 'camera') return { kind: 'hidden' };
  if (!s.zones.includes(cam.zone)) return { kind: 'locked' };
  if (String(cam.state.mode ?? 'online') !== 'online') return { kind: 'off', seconds: Number(cam.state.secondsLeft ?? 0) };
  if (s.mission.paused) return { kind: 'paused' };
  if (cam.actions.includes('disable')) return { kind: 'ready' };
  const wait = s.remoteHackReadyIn;
  if (wait === undefined) return { kind: 'hidden' };
  if (wait > REMOTE_HACK_COOLDOWN) return { kind: 'in-use', seconds: wait };
  if (wait > 0) return { kind: 'recharging', seconds: wait };
  return { kind: 'unavailable' };
}
