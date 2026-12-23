/**
 * Desktop side of the phone link. Hosts a relay room, streams compact snapshots,
 * and turns phone requests into validated Simulation calls.
 */
import type { CompanionToGameEvent, GameToCompanionEvent } from '../../shared/events';
import { FEED_HZ, PROTOCOL_VERSION, SNAPSHOT_HZ } from '../../shared/events';
import { RelayClient, type LinkStatus } from '../../shared/relayClient';
import type { Simulation } from '../sim/simulation';

export class CompanionBridge {
  readonly client: RelayClient<GameToCompanionEvent, CompanionToGameEvent>;
  private sinceSnapshot = 0;
  private sinceFeed = 0;
  renderFeed?: () => Extract<GameToCompanionEvent, { type: 'CAMERA_FRAME' }> | null;
  private commsSent = 0;
  onStatus?: (s: LinkStatus) => void;
  onCode?: (code: string) => void;

  constructor(private sim: Simulation) {
    this.client = new RelayClient<GameToCompanionEvent, CompanionToGameEvent>({
      role: 'host',
      onStatus: (s) => {
        // Decision (brief §33 Q12): if the phone drops mid-hack, the uplink ends and the hack is lost.
        if (s !== 'linked') this.sim.disconnect();
        this.onStatus?.(s);
      },
      onCode: (c) => this.onCode?.(c),
      onPeerJoined: () => {
        this.sim.disconnect();
        this.sendFullState();
      },
      onData: (e) => this.handle(e),
    });
    sim.onPrompt = (event) => this.client.send(event);
    sim.onAlertChanged = (level, reason) => this.client.send({ type: 'ALERT_LEVEL_CHANGED', level, reason });
  }

  get code(): string | null {
    return this.client.code;
  }

  /** Call every frame with REAL seconds. */
  update(realDt: number) {
    if (!this.client.linked) return;
    this.sinceSnapshot += realDt;
    if (this.sinceSnapshot >= 1 / SNAPSHOT_HZ) {
      this.sinceSnapshot %= 1 / SNAPSHOT_HZ;
      this.client.send({ type: 'SESSION_STATE', state: this.sim.snapshot() });
    }
    this.sinceFeed += realDt;
    if (this.sinceFeed >= 1 / FEED_HZ && this.sim.watched) {
      this.sinceFeed %= 1 / FEED_HZ;
      const frame = this.renderFeed?.();
      if (frame) this.client.send(frame);
    }
    this.flushComms();
  }

  reset() {
    this.sim.reset();
    if (this.client.linked) this.sendFullState();
  }

  private sendFullState() {
    this.client.send({ type: 'MAP', map: this.sim.mapSnapshot() });
    this.client.send({ type: 'SESSION_STATE', state: this.sim.snapshot() });
    this.commsSent = 0;
    this.flushComms();
  }

  private flushComms() {
    while (this.commsSent < this.sim.comms.length) {
      this.client.send({ type: 'COMMS', message: this.sim.comms[this.commsSent++] });
    }
  }

  private handle(e: CompanionToGameEvent) {
    if (!e || typeof e !== 'object' || !('type' in e)) return;
    if (this.sim.paused) {
      if ('requestId' in e)
        this.client.send({ type: 'ACTION_RESULT', requestId: e.requestId, accepted: false, reason: 'paused' });
      if (e.type === 'PHONE_RELEASED' || e.type === 'HACK_FINISHED') this.sim.setUplink(false);
      return;
    }
    switch (e.type) {
      case 'HELLO':
        if (e.protocol !== PROTOCOL_VERSION) console.warn('[ghostlink] phone protocol mismatch', e.protocol);
        // The relay already announced this peer. A second MAP resets
        // the phone reducer and can discard an in-flight HACK_PROMPT.
        break;
      case 'PHONE_ENGAGED':
        if (e.mode === 'hack' || e.mode === 'device') this.sim.setUplink(true);
        break;
      case 'PHONE_RELEASED':
        this.sim.setUplink(false);
        break;
      case 'EQUIP_ITEM':
        this.sim.equip(e.kind ?? null);
        break;
      case 'REQUEST_DEVICE_ACTION': {
        const r = this.sim.requestDeviceAction(String(e.deviceId), String(e.action));
        this.client.send({ type: 'ACTION_RESULT', requestId: String(e.requestId), ...r });
        this.client.send({ type: 'SESSION_STATE', state: this.sim.snapshot() });
        break;
      }
      case 'WATCH_CAMERA':
        this.sim.watchCamera(e.cameraId);
        break;
      case 'TAG_ENEMY': {
        const r = this.sim.tagFromFeed(e.enemyId, e.viaCameraId);
        this.client.send({ type: 'ACTION_RESULT', requestId: e.requestId, ...r });
        break;
      }
      case 'HACK_FINISHED': {
        const r = this.sim.completeHack(e.kind, e.targetId, e.result, e.hackId);
        this.sim.setUplink(false);
        this.client.send({ type: 'ACTION_RESULT', requestId: String(e.requestId), ...r });
        this.client.send({ type: 'SESSION_STATE', state: this.sim.snapshot() });
        break;
      }
    }
  }
}
