/**
 * Signal Weave: the phone hacking minigame (brief §17).
 *
 * PLACEHOLDER: tap four nodes in order. The real minigame replaces the INSIDE of this
 * component (agents/tasks/005-grok-signal-weave.md). Keep the props: the rest of the
 * phone app depends on them.
 */
import { useEffect, useState } from 'react';
import type { HackResult } from '../../shared/events';

export interface SignalWeaveProps {
  /** Seed for generating the network graph (same seed = same puzzle). */
  seed: number;
  /** Human name of the device being breached, e.g. "Stairwell camera". */
  targetName: string;
  /** Called once when the breach begins (the app sends PHONE_ENGAGED). */
  onStart: () => void;
  /** Called when the player finishes: clean / noisy / partial / failed, with the trace generated. */
  onFinish: (result: HackResult) => void;
  /** Called if the player backs out (the app sends PHONE_RELEASED). */
  onAbort: () => void;
}

export function SignalWeave({ targetName, onStart, onFinish, onAbort }: SignalWeaveProps) {
  const [step, setStep] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [startedAt] = useState(() => Date.now());
  const order = [2, 0, 3, 1];
  useEffect(() => {
    onStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className="panel ghost">
      <div className="panel-title">
        BREACH → {targetName} (placeholder) · tap {order.map((n) => n + 1).join(' → ')}
      </div>
      <div className="nodes">
        {[0, 1, 2, 3].map((n) => (
          <button
            key={n}
            className={`node ${order.indexOf(n) < step ? 'done' : ''}`}
            onClick={() => {
              if (order[step] !== n) return setMistakes((m) => m + 1);
              const next = step + 1;
              setStep(next);
              if (next === order.length) {
                const clean = mistakes === 0;
                onFinish({ outcome: clean ? 'clean' : 'noisy', traceAdded: clean ? 12 : 30, durationMs: Date.now() - startedAt });
              }
            }}
          >
            {n + 1}
          </button>
        ))}
      </div>
      <button className="btn" onClick={onAbort}>
        Abort
      </button>
    </section>
  );
}
