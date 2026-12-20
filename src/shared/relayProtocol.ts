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

/**
 * Largest relay message, in characters of the JSON envelope. The estate MAP (ground plus every
 * floor of every building) is around 100 KB and a CAMERA_FRAME JPEG around 20–40 KB, so 64 KB
 * was too small. Server and client both use this: the client drops (and warns about) anything
 * bigger rather than have the socket closed under it.
 */
export const RELAY_MAX_MESSAGE_BYTES = 1024 * 1024;
export const RELAY_INFO_PATH = '/relay-info';

export interface RelayInfo {
  /** Base URLs the phone can reach this machine on (LAN addresses), e.g. http://192.168.1.23:5173 */
  networkUrls: string[];
}
