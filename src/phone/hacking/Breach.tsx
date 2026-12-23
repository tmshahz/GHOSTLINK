/**
 * The building breach: watch the signal, then tap it back in order. Rules live in signal.ts.
 * Same props shape as QuickHack so the app treats both hacks alike.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { HackResult } from '../../shared/events';
import { buzz } from '../haptics';
import { advance, createSignal, litCount, press, ROUNDS, signalResult, signalTrace, startSignal, TRACE_LIMIT, type SignalRun, type SymbolId } from './signal';
import './breach.css';

export interface BreachProps {
  seed: number;
  /** Human name of the network, e.g. "Warehouse". */
  targetName: string;
  /** The game is paused: hold everything still. */
  paused?: boolean;
  /** Called once when the breach begins (the app sends PHONE_ENGAGED). */
  onStart: () => void;
  onFinish: (result: HackResult) => void;
  /** The player backed out (the app sends PHONE_RELEASED). */
  onAbort: () => void;
}

const GLYPH: Record<SymbolId, ReactNode> = {
  triangle: <path d="M24 7 43 41H5z" fill="currentColor" stroke="none" />,
  ring: <circle cx="24" cy="24" r="15" />,
  square: <rect x="9" y="9" width="30" height="30" fill="currentColor" stroke="none" />,
  cross: <path d="M9 9l30 30M39 9 9 39" />,
  wave: <path d="M4 30c7-20 13-20 20-6s13 14 20-6" />,
  bars: <path d="M10 8v32M24 8v32M38 8v32" />,
  diamond: <path d="M24 6 42 24 24 42 6 24z" />,
  chevron: <path d="M9 8l15 16L9 40M25 8l15 16-15 16" />,
};

export function SignalGlyph({ id }: { id: SymbolId }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="miter" aria-hidden>
      {GLYPH[id]}
    </svg>
  );
}

const PROMPT: Record<SignalRun['phase'], string> = {
  show: 'WATCH',
  input: 'REPEAT',
  good: 'GOOD',
  bad: 'WRONG · AGAIN',
  done: '',
};

export function Breach({ seed, targetName, paused = false, onStart, onFinish, onAbort }: BreachProps) {
  const puzzle = useMemo(() => createSignal(seed), [seed]);
  const [run, setRun] = useState<SignalRun>(startSignal);
  const runRef = useRef(run);
  const settled = useRef(false);
  const live = useRef({ onStart, onFinish, onAbort, paused });
  live.current = { onStart, onFinish, onAbort, paused };

  const put = (next: SignalRun) => {
    if (next === runRef.current) return;
    runRef.current = next;
    setRun(next);
    if (next.phase === 'done' && !settled.current) {
      settled.current = true;
      buzz(next.outcome === 'failed' ? [60, 40, 60] : [20, 30, 20, 30, 40]);
      window.setTimeout(() => live.current.onFinish(signalResult(next)), 700);
    }
  };

  useEffect(() => {
    live.current.onStart();
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      // A long gap means the page was in the background: don't charge the player for it.
      const dt = Math.min(100, t - last);
      last = t;
      if (live.current.paused) return;
      const lit = litCount(puzzle, runRef.current);
      const next = advance(puzzle, runRef.current, dt);
      if (next.phase === 'show' && litCount(puzzle, next) !== lit) buzz(8);
      put(next);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);

  const tap = (key: number) => {
    if (live.current.paused) return;
    const res = press(puzzle, runRef.current, key);
    if (res.result === 'ignored') return;
    buzz(res.result === 'hit' ? 14 : [45, 40, 45]);
    put(res.run);
  };

  const abort = () => {
    if (settled.current) return;
    settled.current = true;
    live.current.onAbort();
  };

  // Keyboard, for the phone inside the desktop game: 1-6 are the pad, Escape backs out.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
      if (n) tap(Number(n[1]) - 1);
      else if (e.code === 'Escape') abort();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);

  const want = puzzle.rounds[run.round];
  const lit = litCount(puzzle, run);
  const trace = signalTrace(run);
  const done = run.phase === 'done';
  const tone = run.phase === 'bad' || run.outcome === 'failed' ? 'bad' : run.phase === 'good' || done ? 'good' : run.phase;

  return (
    <section className={`breach ${tone}`} aria-label={`Breach: ${targetName}`}>
      <header className="breach-head">
        <h1>{targetName}</h1>
        <div className="breach-rounds" aria-label={`Round ${run.round + 1} of ${ROUNDS.length}`}>
          {ROUNDS.map((_, i) => (
            <i key={i} className={i < run.round || (done && run.outcome !== 'failed') ? 'won' : i === run.round ? 'now' : ''} />
          ))}
        </div>
      </header>

      <div className="breach-trace" role="meter" aria-label="Trace" aria-valuenow={trace} aria-valuemin={0} aria-valuemax={TRACE_LIMIT}>
        <span>TRACE</span>
        <div>
          <i style={{ transform: `scaleX(${trace / TRACE_LIMIT})` }} />
        </div>
      </div>

      <div className="breach-signal">
        <div className="breach-word" role="status">
          {done ? (run.outcome === 'failed' ? 'TRACED' : 'NETWORK OPEN') : PROMPT[run.phase]}
        </div>
        <div className="breach-slots">
          {want.map((k, i) => {
            const entered = run.phase !== 'show' && i < run.entered;
            const wrong = run.phase === 'bad' && i === run.entered;
            const show = entered || wrong || i < lit;
            return (
              <div key={`${run.round}-${i}`} className={`slot ${entered ? 'entered' : ''} ${wrong ? 'wrong' : ''} ${show ? 'lit' : ''}`}>
                {show && <SignalGlyph id={puzzle.pad[wrong ? run.wrong! : k]} />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="breach-pad">
        {puzzle.pad.map((id, i) => (
          <button
            key={id}
            type="button"
            aria-label={id}
            disabled={done}
            onPointerDown={(e) => {
              e.preventDefault();
              tap(i);
            }}
            // Screen readers and keyboards click without a pointer.
            onClick={(e) => {
              if (e.detail === 0) tap(i);
            }}
          >
            <SignalGlyph id={id} />
          </button>
        ))}
      </div>

      <button type="button" className="breach-out" disabled={done} onClick={abort}>
        Back out
      </button>
    </section>
  );
}
