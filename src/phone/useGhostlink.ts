/**
 * Phone-side link to the desktop game. Owns the relay connection and the latest
 * synchronized state. UI components read from this hook; they never talk to the relay.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { CompanionSnapshot, CompanionToGameEvent, GameToCompanionEvent } from '../shared/events';
import { PROTOCOL_VERSION } from '../shared/events';
import { RelayClient, type LinkStatus } from '../shared/relayClient';
import { EMPTY_LINK, reduceLink, shouldRewatch, type LinkData, type LocalAction } from './linkState';
import { buzz } from './haptics';

export type { ActionFeedback } from './linkState';

/** Extra controls the mock exposes for testing (null on the real link). */
export interface MockControls {
  /** Seconds of mock mission time, for the menu. */
  time: number;
  actions: { id: string; label: string }[];
  run: (id: string) => void;
}

export interface GhostlinkState extends LinkData {
  status: LinkStatus;
  statusDetail?: string;
  mock: MockControls | null;
  send: (e: CompanionToGameEvent) => void;
  newRequestId: () => string;
  /** REQUEST_DEVICE_ACTION; returns the request id so the caller can show its result. */
  act: (deviceId: string, action: string) => string;
  /** TAG_ENEMY from a feed; returns the request id. */
  tag: (enemyId: string, viaCameraId: string) => string;
  /** Start or stop a camera feed (WATCH_CAMERA). */
  watch: (cameraId: string | null) => void;
  clearHackPrompt: (hackId?: string) => void;
}

type Dispatch = (e: GameToCompanionEvent | LocalAction) => void;

/** Builds the GhostlinkState methods around a raw `send`. Shared with the mock hook. */
export function useLinkApi(
  data: LinkData,
  dispatch: Dispatch,
  rawSend: (e: CompanionToGameEvent) => void,
  status: LinkStatus,
  statusDetail: string | undefined,
  mock: MockControls | null,
): GhostlinkState {
  const counter = useRef(0);
  const sendRef = useRef(rawSend);
  sendRef.current = rawSend;

  // The game drops a feed whose camera goes dark: ask again once it is back.
  const lastState = useRef<CompanionSnapshot | null>(null);
  const { state, watching } = data;
  useEffect(() => {
    if (state && shouldRewatch(watching, lastState.current, state)) sendRef.current({ type: 'WATCH_CAMERA', cameraId: watching });
    lastState.current = state;
  }, [state, watching]);

  // Rendering a feed costs the laptop frames, so don't ask for one nobody is looking at.
  useEffect(() => {
    if (!watching) return;
    const onVisible = () => sendRef.current({ type: 'WATCH_CAMERA', cameraId: document.hidden ? null : watching });
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [watching]);

  const newRequestId = useCallback(() => `r${Date.now().toString(36)}${(counter.current++).toString(36)}`, []);
  const send = useCallback((e: CompanionToGameEvent) => sendRef.current(e), []);
  const act = useCallback(
    (deviceId: string, action: string) => {
      const requestId = newRequestId();
      sendRef.current({ type: 'REQUEST_DEVICE_ACTION', requestId, deviceId, action });
      return requestId;
    },
    [newRequestId],
  );
  const tag = useCallback(
    (enemyId: string, viaCameraId: string) => {
      const requestId = newRequestId();
      sendRef.current({ type: 'TAG_ENEMY', requestId, enemyId, viaCameraId });
      return requestId;
    },
    [newRequestId],
  );
  const watch = useCallback(
    (cameraId: string | null) => {
      dispatch({ type: 'LOCAL_WATCH', cameraId });
      sendRef.current({ type: 'WATCH_CAMERA', cameraId });
    },
    [dispatch],
  );
  const clearHackPrompt = useCallback((hackId?: string) => dispatch({ type: 'LOCAL_CLEAR_PROMPT', hackId }), [dispatch]);

  return useMemo(
    () => ({ ...data, status, statusDetail, mock, send, newRequestId, act, tag, watch, clearHackPrompt }),
    [data, status, statusDetail, mock, send, newRequestId, act, tag, watch, clearHackPrompt],
  );
}

export function useGhostlink(code: string | null): GhostlinkState {
  const [status, setStatus] = useState<LinkStatus>('connecting');
  const [statusDetail, setStatusDetail] = useState<string>();
  const [data, dispatch] = useReducer((d: LinkData, e: GameToCompanionEvent | LocalAction) => reduceLink(d, e), EMPTY_LINK);
  const clientRef = useRef<RelayClient<CompanionToGameEvent, GameToCompanionEvent> | null>(null);
  const watchingRef = useRef<string | null>(null);
  watchingRef.current = data.watching;

  useEffect(() => {
    if (!code) return;
    const client = new RelayClient<CompanionToGameEvent, GameToCompanionEvent>({
      role: 'phone',
      code,
      onStatus: (s, d) => {
        setStatus(s);
        setStatusDetail(d);
      },
      onPeerJoined: () => {
        client.send({ type: 'HELLO', protocol: PROTOCOL_VERSION });
        // The game forgets the feed when either side reloads: ask again.
        if (watchingRef.current) client.send({ type: 'WATCH_CAMERA', cameraId: watchingRef.current });
      },
      onData: (e) => {
        dispatch(e);
        // A new MAP is a (re)started mission, maybe without a reconnect (the game's retry):
        // the game has forgotten the feed, so ask again. If the camera is gone or not
        // watchable any more, the next SESSION_STATE clears it.
        if (e.type === 'MAP' && watchingRef.current) client.send({ type: 'WATCH_CAMERA', cameraId: watchingRef.current });
        if (e.type === 'COMMS') buzz(30);
        else if (e.type === 'ALERT_LEVEL_CHANGED') buzz([80, 60, 80]);
        else if (e.type === 'HACK_PROMPT') buzz([40, 40, 40]);
      },
    });
    clientRef.current = client;
    return () => {
      client.close();
      clientRef.current = null;
    };
  }, [code]);

  const rawSend = useCallback((e: CompanionToGameEvent) => clientRef.current?.send(e), []);
  return useLinkApi(data, dispatch, rawSend, status, statusDetail, null);
}

export { buzz };
