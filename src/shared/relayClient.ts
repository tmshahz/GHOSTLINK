/**
 * Browser client for the relay. Used by both the desktop game (role 'host')
 * and the phone companion (role 'phone').
 *
 * This is the ONE place that knows how messages travel. To move to a hosted
 * realtime service later, replace this class and keep its public surface.
 */
import type { ClientToRelay, RelayToClient } from './relayProtocol';
import { RELAY_MAX_MESSAGE_BYTES, RELAY_PATH } from './relayProtocol';

export type LinkStatus =
  | 'connecting' // opening socket to relay
  | 'waiting' // in a room, other side not present
  | 'linked' // both sides present
  | 'offline' // socket dropped, retrying
  | 'error'; // unrecoverable (e.g. bad pairing code)

export interface RelayClientOptions<In> {
  role: 'host' | 'phone';
  /** Required for phones. */
  code?: string;
  onStatus?: (status: LinkStatus, detail?: string) => void;
  onCode?: (code: string) => void;
  onData?: (data: In) => void;
  /** Called whenever the other side (re)appears. Hosts use it to resend the full state. */
  onPeerJoined?: () => void;
}

const HOST_STORAGE_KEY = 'ghostlink.host';

export class RelayClient<Out, In> {
  private ws: WebSocket | null = null;
  private retry = 0;
  private closed = false;
  private peerPresent = false;
  private inRoom = false;
  code: string | null;
  status: LinkStatus = 'connecting';

  constructor(private opts: RelayClientOptions<In>) {
    this.code = opts.code ?? null;
    this.open();
  }

  get linked(): boolean {
    return this.status === 'linked';
  }

  send(data: Out): void {
    if (this.ws?.readyState === WebSocket.OPEN && this.inRoom) {
      const text = JSON.stringify({ op: 'send', data } satisfies ClientToRelay);
      if (text.length > RELAY_MAX_MESSAGE_BYTES) {
        const type = (data as { type?: unknown } | null)?.type;
        console.warn(`[relay] dropped ${String(type ?? 'message')}: ${text.length} chars is over the ${RELAY_MAX_MESSAGE_BYTES} limit`);
        return;
      }
      this.ws.send(text);
    }
  }

  close(): void {
    this.closed = true;
    this.ws?.close();
  }

  private setStatus(s: LinkStatus, detail?: string) {
    this.status = s;
    this.opts.onStatus?.(s, detail);
  }

  private open() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}${RELAY_PATH}`);
    this.ws = ws;
    this.setStatus(this.retry === 0 ? 'connecting' : 'offline');

    ws.onopen = () => {
      this.retry = 0;
      if (this.opts.role === 'host') {
        const saved = readSaved();
        ws.send(JSON.stringify({ op: 'host', code: saved?.code, token: saved?.token } satisfies ClientToRelay));
      } else {
        ws.send(JSON.stringify({ op: 'join', code: this.code ?? '' } satisfies ClientToRelay));
      }
    };

    ws.onmessage = (ev) => {
      let msg: RelayToClient;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      switch (msg.op) {
        case 'hosted':
          this.code = msg.code;
          this.inRoom = true;
          try {
            sessionStorage.setItem(HOST_STORAGE_KEY, JSON.stringify({ code: msg.code, token: msg.token }));
          } catch {
            /* private mode */
          }
          this.opts.onCode?.(msg.code);
          this.setStatus(this.peerPresent ? 'linked' : 'waiting');
          break;
        case 'joined':
          this.inRoom = true;
          this.setStatus('waiting');
          break;
        case 'peer':
          this.peerPresent = msg.present;
          this.setStatus(msg.present ? 'linked' : 'waiting');
          if (msg.present) this.opts.onPeerJoined?.();
          break;
        case 'data':
          this.opts.onData?.(msg.data as In);
          break;
        case 'error':
          if (msg.reason === 'no-such-room') {
            this.closed = true;
            this.setStatus('error', 'No session with that code. Check the code on the game screen.');
            ws.close();
          } else if (msg.reason === 'replaced') {
            this.closed = true;
            this.setStatus('error', 'Another device took over this link.');
          } else if (msg.reason === 'bad-message') {
            console.warn('[relay] the relay rejected a message (too big or not JSON)');
          }
          break;
      }
    };

    ws.onclose = () => {
      this.inRoom = false;
      this.peerPresent = false;
      if (this.closed) return;
      this.setStatus('offline');
      const delay = Math.min(5000, 400 * 2 ** this.retry++);
      setTimeout(() => !this.closed && this.open(), delay);
    };
  }
}

function readSaved(): { code: string; token: string } | null {
  try {
    const raw = sessionStorage.getItem(HOST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
