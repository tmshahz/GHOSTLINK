/**
 * Desktop side of the phone link. Hosts a relay room, streams compact snapshots,
 * and turns phone requests into validated Simulation calls.
 */
import type { CompanionToGameEvent, GameToCompanionEvent, MapSnapshot } from '../../shared/events';
import { PROTOCOL_VERSION, SNAPSHOT_HZ } from '../../shared/events';
import { RelayClient, type LinkStatus } from '../../shared/relayClient';
import type { Simulation } from '../sim/simulation';

export class CompanionBridge {
  readonly client: RelayClient<GameToCompanionEvent, CompanionToGameEvent>;
  private sinceSnapshot = 0;
  private commsSent = 0;
  onStatus?: (s: LinkStatus) => void;
  onCode?: (code: string) => void;

  constructor(private sim: Simulation) {
    this.client = new RelayClient<GameToCompanionEvent, CompanionToGameEvent>({
      role: 'host',
      onStatus: (s) => {
        // Decision (brief §33 Q12): if the phone drops mid-hack, the uplink ends and the hack is lost.
        if (s !== 'linked') this.sim.setUplink(false);
        this.onStatus?.(s);
      },
      onCode: (c) => this.onCode?.(c),
      onPeerJoined: () => this.sendFullState(),
      onData: (e) => this.handle(e),
    });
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
      this.sinceSnapshot = 0;
      this.client.send({ type: 'SESSION_STATE', state: this.sim.snapshot() });
    }
    this.flushComms();
  }

  private sendFullState() {
    const lvl = this.sim.level;
    const map: MapSnapshot = {
      levelId: lvl.id,
      name: lvl.name,
      width: this.sim.world.width,
      height: this.sim.world.height,
      tiles: lvl.tiles,
      interiors: lvl.interiors.map(({ id, name, x, z, w, h }) => ({ id, name, x, z, w, h })),
      rooms: lvl.rooms.map(({ id, name, x, z, w, h }) => ({ id, name, x, z, w, h })),
    };
    this.client.send({ type: 'MAP', map });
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
    switch (e.type) {
      case 'HELLO':
        if (e.protocol !== PROTOCOL_VERSION) console.warn('[ghostlink] phone protocol mismatch', e.protocol);
        this.sendFullState();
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
      case 'HACK_COMPLETED': {
        const r = this.sim.completeHack(String(e.accessPointId), String(e.targetDeviceId), e.result);
        this.sim.setUplink(false);
        this.client.send({ type: 'ACTION_RESULT', requestId: String(e.requestId), ...r });
        this.client.send({ type: 'SESSION_STATE', state: this.sim.snapshot() });
        break;
      }
    }
  }
}
