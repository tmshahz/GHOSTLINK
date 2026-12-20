/**
 * Ghostlink local relay.
 *
 * A tiny "post office" that pairs one desktop (host) with one phone per room and
 * forwards messages between them. It knows nothing about game rules.
 *
 * Used in development through the Vite plugin (server/vitePlugin.ts), so it shares
 * the Vite port and the phone only needs one address. In production this is meant
 * to be replaced by a hosted realtime service (e.g. Supabase Realtime) behind the
 * same client interface (src/shared/relayClient.ts).
 */
import { randomBytes, randomInt } from 'node:crypto';
import { RELAY_MAX_MESSAGE_BYTES, type ClientToRelay, type RelayToClient } from '../src/shared/relayProtocol';

/** Minimal socket shape, so the hub can be unit-tested without real sockets. */
export interface RelaySocket {
  send(text: string): void;
  close(): void;
}

interface Room {
  code: string;
  token: string;
  host: RelaySocket | null;
  phone: RelaySocket | null;
  /** When nobody is connected, the room is deleted at this time (ms). */
  expiresAt: number | null;
}

interface Membership {
  room: Room;
  role: 'host' | 'phone';
}

const MAX_MESSAGE_BYTES = RELAY_MAX_MESSAGE_BYTES;

export interface RelayHubOptions {
  /** How long an empty room survives so a reloaded desktop/phone can reconnect. */
  emptyRoomTtlMs?: number;
  now?: () => number;
}

export class RelayHub {
  private rooms = new Map<string, Room>();
  private members = new Map<RelaySocket, Membership>();
  private ttl: number;
  private now: () => number;

  constructor(opts: RelayHubOptions = {}) {
    this.ttl = opts.emptyRoomTtlMs ?? 5 * 60_000;
    this.now = opts.now ?? Date.now;
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  handleMessage(socket: RelaySocket, raw: string): void {
    if (raw.length > MAX_MESSAGE_BYTES) return this.reply(socket, { op: 'error', reason: 'bad-message' });
    let msg: ClientToRelay;
    try {
      msg = JSON.parse(raw) as ClientToRelay;
    } catch {
      return this.reply(socket, { op: 'error', reason: 'bad-message' });
    }
    this.sweep();

    switch (msg.op) {
      case 'host':
        return this.host(socket, msg.code, msg.token);
      case 'join':
        return this.join(socket, String(msg.code ?? ''));
      case 'send':
        return this.forward(socket, msg.data);
      default:
        return this.reply(socket, { op: 'error', reason: 'bad-message' });
    }
  }

  handleClose(socket: RelaySocket): void {
    const m = this.members.get(socket);
    if (!m) return;
    this.members.delete(socket);
    const { room, role } = m;
    if (room[role] !== socket) return; // already replaced
    room[role] = null;
    const other = role === 'host' ? room.phone : room.host;
    if (other) this.reply(other, { op: 'peer', present: false });
    if (!room.host && !room.phone) room.expiresAt = this.now() + this.ttl;
  }

  private host(socket: RelaySocket, code?: string, token?: string): void {
    this.leave(socket);
    let room: Room | undefined;
    if (code && token) {
      const existing = this.rooms.get(code);
      if (existing && existing.token === token) room = existing;
    }
    if (!room) {
      room = { code: this.newCode(), token: randomBytes(16).toString('hex'), host: null, phone: null, expiresAt: null };
      this.rooms.set(room.code, room);
    }
    if (room.host && room.host !== socket) {
      this.reply(room.host, { op: 'error', reason: 'replaced' });
      this.members.delete(room.host);
      room.host.close();
    }
    room.host = socket;
    room.expiresAt = null;
    this.members.set(socket, { room, role: 'host' });
    this.reply(socket, { op: 'hosted', code: room.code, token: room.token });
    if (room.phone) {
      this.reply(socket, { op: 'peer', present: true });
      this.reply(room.phone, { op: 'peer', present: true });
    }
  }

  private join(socket: RelaySocket, code: string): void {
    this.leave(socket);
    const room = this.rooms.get(code);
    if (!room) return this.reply(socket, { op: 'error', reason: 'no-such-room' });
    if (room.phone && room.phone !== socket) {
      // A new phone (or the same phone after a reload) takes over the slot.
      this.reply(room.phone, { op: 'error', reason: 'replaced' });
      this.members.delete(room.phone);
      room.phone.close();
    }
    room.phone = socket;
    room.expiresAt = null;
    this.members.set(socket, { room, role: 'phone' });
    this.reply(socket, { op: 'joined', code });
    this.reply(socket, { op: 'peer', present: !!room.host });
    if (room.host) this.reply(room.host, { op: 'peer', present: true });
  }

  private forward(socket: RelaySocket, data: unknown): void {
    const m = this.members.get(socket);
    if (!m) return;
    const other = m.role === 'host' ? m.room.phone : m.room.host;
    if (other) this.reply(other, { op: 'data', data });
  }

  private leave(socket: RelaySocket): void {
    if (this.members.has(socket)) this.handleClose(socket);
  }

  private sweep(): void {
    const t = this.now();
    for (const [code, room] of this.rooms) {
      if (room.expiresAt !== null && room.expiresAt <= t) this.rooms.delete(code);
    }
  }

  private newCode(): string {
    for (let i = 0; i < 1000; i++) {
      const code = String(randomInt(1000, 10000));
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('relay: out of room codes');
  }

  private reply(socket: RelaySocket, msg: RelayToClient): void {
    try {
      socket.send(JSON.stringify(msg));
    } catch {
      /* socket already gone */
    }
  }
}
