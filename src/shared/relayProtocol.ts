/**
 * Envelope protocol spoken with the relay server (server/relay.ts).
 * The relay does not understand game messages; it only pairs one host (desktop)
 * with one phone per room and forwards `data` between them.
 */

export type ClientToRelay =
  /** Desktop asks for a room. Pass code+token from a previous session to reclaim it after a reload. */
  | { op: 'host'; code?: string; token?: string }
  /** Phone joins an existing room by its pairing code. */
  | { op: 'join'; code: string }
  /** Forward `data` to the other side of the room. */
  | { op: 'send'; data: unknown };

export type RelayToClient =
  | { op: 'hosted'; code: string; token: string }
  | { op: 'joined'; code: string }
  /** The other side connected (true) or disconnected (false). */
  | { op: 'peer'; present: boolean }
  | { op: 'data'; data: unknown }
  | { op: 'error'; reason: 'no-such-room' | 'bad-message' | 'bad-token' | 'replaced' };

export const RELAY_PATH = '/relay';
export const RELAY_INFO_PATH = '/relay-info';

export interface RelayInfo {
  /** Base URLs the phone can reach this machine on (LAN addresses), e.g. http://192.168.1.23:5173 */
  networkUrls: string[];
}
