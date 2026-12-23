/**
 * Fake Ghostlink link for UI work: phone.html?mock=1, no laptop required.
 * Add &legacy=1 to play an older game that sends none of the 014 fields.
 * A MockSession plays a v3 game and its events go through the same reducer as the real link.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { CompanionToGameEvent, GameToCompanionEvent } from '../shared/events';
import { EMPTY_LINK, reduceLink, type LinkData, type LocalAction } from './linkState';
import { paintFeed } from './mock/feedCanvas';
import { MOCK_ACTIONS, MockSession } from './mock/session';
import { buzz, useLinkApi, type GhostlinkState, type MockControls } from './useGhostlink';

const TICK_MS = 50;
const legacy = () => new URLSearchParams(location.search).get('legacy') === '1';

export function useMockGhostlink(): GhostlinkState {
  const [data, dispatch] = useReducer((d: LinkData, e: GameToCompanionEvent | LocalAction) => reduceLink(d, e), EMPTY_LINK);
  const sessionRef = useRef<MockSession | null>(null);
  const [epoch, setEpoch] = useState(0);

  const flush = useCallback((s: MockSession) => {
    for (const e of s.drain()) {
      dispatch(e);
      if (e.type === 'COMMS') buzz(30);
      else if (e.type === 'ALERT_LEVEL_CHANGED') buzz([80, 60, 80]);
      else if (e.type === 'HACK_PROMPT') buzz([40, 40, 40]);
    }
  }, []);

  useEffect(() => {
    const s = new MockSession({ renderFeed: paintFeed, legacy: legacy() });
    sessionRef.current = s;
    dispatch({ type: 'LOCAL_RESET' });
    flush(s);
    const id = window.setInterval(() => {
      s.step(TICK_MS / 1000);
      flush(s);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [epoch, flush]);

  const rawSend = useCallback(
    (e: CompanionToGameEvent) => {
      const s = sessionRef.current;
      if (!s) return;
      s.receive(e);
      flush(s);
    },
    [flush],
  );

  const time = data.state?.time ?? 0;
  const mock = useMemo<MockControls>(
    () => ({
      time,
      actions: [...MOCK_ACTIONS, { id: 'restart', label: 'Restart the mock' }],
      run: (id: string) => {
        if (id === 'restart') {
          setEpoch((n) => n + 1);
          return;
        }
        const s = sessionRef.current;
        if (!s) return;
        s.runMock(id);
        flush(s);
      },
    }),
    // Rebuild only every whole second: the menu shows the time, nothing else changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Math.floor(time), flush],
  );

  return useLinkApi(data, dispatch, rawSend, 'linked', 'MOCK', mock);
}
