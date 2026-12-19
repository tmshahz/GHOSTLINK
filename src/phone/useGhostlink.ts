/**
 * Phone-side link to the desktop game. Owns the relay connection and the latest
 * synchronized state. UI components read from this hook; they never talk to the relay.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AlertLevel,
  CommsMessage,
  CompanionSnapshot,
  CompanionToGameEvent,
  GameToCompanionEvent,
  MapSnapshot,
} from '../shared/events';
import { PROTOCOL_VERSION } from '../shared/events';
import { RelayClient, type LinkStatus } from '../shared/relayClient';

export interface ActionFeedback {
  requestId: string;
  accepted: boolean;
  reason?: string;
}

export interface GhostlinkState {
  status: LinkStatus;
  statusDetail?: string;
  map: MapSnapshot | null;
  state: CompanionSnapshot | null;
  comms: CommsMessage[];
  alert: { level: AlertLevel; reason: string } | null;
  lastResult: ActionFeedback | null;
  send: (e: CompanionToGameEvent) => void;
  newRequestId: () => string;
}

export function useGhostlink(code: string | null): GhostlinkState {
  const [status, setStatus] = useState<LinkStatus>('connecting');
  const [statusDetail, setStatusDetail] = useState<string>();
  const [map, setMap] = useState<MapSnapshot | null>(null);
  const [state, setState] = useState<CompanionSnapshot | null>(null);
  const [comms, setComms] = useState<CommsMessage[]>([]);
  const [alert, setAlert] = useState<GhostlinkState['alert']>(null);
  const [lastResult, setLastResult] = useState<ActionFeedback | null>(null);
  const clientRef = useRef<RelayClient<CompanionToGameEvent, GameToCompanionEvent> | null>(null);
  const counter = useRef(0);

  useEffect(() => {
    if (!code) return;
    const client = new RelayClient<CompanionToGameEvent, GameToCompanionEvent>({
      role: 'phone',
      code,
      onStatus: (s, d) => {
        setStatus(s);
        setStatusDetail(d);
      },
      onPeerJoined: () => client.send({ type: 'HELLO', protocol: PROTOCOL_VERSION }),
      onData: (e) => {
        switch (e.type) {
          case 'MAP':
            setMap(e.map);
            setComms([]);
            break;
          case 'SESSION_STATE':
            setState(e.state);
            break;
          case 'COMMS':
            setComms((c) => (c.some((m) => m.id === e.message.id) ? c : [...c, e.message]));
            buzz(30);
            break;
          case 'ALERT_LEVEL_CHANGED':
            setAlert({ level: e.level, reason: e.reason });
            buzz([80, 60, 80]);
            break;
          case 'ACTION_RESULT':
            setLastResult({ requestId: e.requestId, accepted: e.accepted, reason: e.reason });
            break;
        }
      },
    });
    clientRef.current = client;
    return () => client.close();
  }, [code]);

  return useMemo(
    () => ({
      status,
      statusDetail,
      map,
      state,
      comms,
      alert,
      lastResult,
      send: (e: CompanionToGameEvent) => clientRef.current?.send(e),
      newRequestId: () => `r${Date.now().toString(36)}${(counter.current++).toString(36)}`,
    }),
    [status, statusDetail, map, state, comms, alert, lastResult],
  );
}

function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}
