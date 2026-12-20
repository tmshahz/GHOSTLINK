/**
 * Fake Ghostlink link for UI work. Same return shape as useGhostlink.
 * Open phone.html?mock=1 — no laptop required.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompanionToGameEvent } from '../shared/events';
import { MockSession } from './mockScenario';
import type { GhostlinkState } from './useGhostlink';

export function useMockGhostlink(): GhostlinkState {
  const session = useRef(new MockSession());
  const counter = useRef(0);
  const [snap, setSnap] = useState(() => session.current.snapshot());

  useEffect(() => {
    const id = window.setInterval(() => {
      session.current.step(0.2);
      const next = session.current.snapshot();
      if (next.newComms.length) buzz(30);
      if (next.alertChanged) buzz([80, 60, 80]);
      setSnap(next);
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  return useMemo(
    () => ({
      status: 'linked' as const,
      statusDetail: 'MOCK',
      map: session.current.map,
      state: snap.state,
      comms: snap.comms,
      alert: snap.alert,
      lastResult: snap.lastResult,
      send: (e: CompanionToGameEvent) => {
        session.current.send(e);
        setSnap(session.current.snapshot());
      },
      newRequestId: () => `r${Date.now().toString(36)}${(counter.current++).toString(36)}`,
    }),
    [snap],
  );
}

function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}
