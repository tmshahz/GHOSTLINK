/**
 * Shutter: the quick camera hack view. Same props shape as SignalWeave so the app can
 * treat both hacks alike. Rules live in shutter.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HackResult } from '../../shared/events';
import { buzz } from '../haptics';
import {
  createShutter,
  expire,
  gapCenter,
  gapWidth,
  INTRO_MS,
  MAX_MISSES,
  needleAngle,
  scoreShutter,
  STAGES,
  startRun,
  tap,
  TIME_LIMIT_MS,
  timedOut,
  type ShutterRun,
} from './shutter';
import './weave.css';
import './shutter.css';

export interface QuickHackProps {
  seed: number;
  /** Human name of the camera, e.g. "Loading camera". */
  targetName: string;
  /** Called once when the hack begins (the app sends PHONE_ENGAGED). */
  onStart: () => void;
  onFinish: (result: HackResult) => void;
  onAbort: () => void;
}

const SIZE = 300;
const C = SIZE / 2;
const RADII = [126, 98, 70];

const haptic = buzz;

function arc(r: number, a1: number, a2: number): string {
  const x1 = C + r * Math.cos(a1);
  const y1 = C + r * Math.sin(a1);
  const x2 = C + r * Math.cos(a2);
  const y2 = C + r * Math.sin(a2);
  const large = a2 - a1 > Math.PI ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

const OUTCOME_TEXT: Record<string, string> = {
  clean: 'BLIND',
  noisy: 'BLIND · NOISY',
  partial: 'FLICKER',
  failed: 'LOCKED OUT',
};

export function QuickHack({ seed, targetName, onStart, onFinish, onAbort }: QuickHackProps) {
  const puzzle = useMemo(() => createShutter(seed), [seed]);
  const mountedAt = useRef(performance.now());
  const [now, setNow] = useState(() => performance.now());
  const [run, setRun] = useState<ShutterRun | null>(null);
  const [flash, setFlash] = useState<{ kind: 'hit' | 'miss'; at: number } | null>(null);
  const runRef = useRef<ShutterRun | null>(null);
  runRef.current = run;
  const settled = useRef(false);
  const cbs = useRef({ onStart, onFinish, onAbort });
  cbs.current = { onStart, onFinish, onAbort };

  useEffect(() => {
    cbs.current.onStart();
    haptic([30, 40, 30]);
  }, []);

  const finish = (r: ShutterRun) => {
    if (settled.current) return;
    settled.current = true;
    const s = scoreShutter(r);
    haptic(s.outcome === 'failed' ? [60, 40, 60] : [20, 30, 20]);
    window.setTimeout(() => cbs.current.onFinish({ outcome: s.outcome, traceAdded: s.traceAdded, durationMs: s.durationMs }), 750);
  };

  useEffect(() => {
    let raf = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      setNow(t);
      const cur = runRef.current;
      if (!cur && t - mountedAt.current >= INTRO_MS) {
        const r = startRun(puzzle, t);
        runRef.current = r;
        setRun(r);
      } else if (cur && timedOut(cur, t)) {
        const r = expire(cur, t);
        runRef.current = r;
        setRun(r);
        finish(r);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);

  const doTap = () => {
    const cur = runRef.current;
    if (!cur || cur.endedMs !== null || settled.current) return;
    const t = performance.now();
    const res = tap(puzzle, cur, t);
    runRef.current = res.run;
    setRun(res.run);
    setFlash({ kind: res.hit ? 'hit' : 'miss', at: t });
    haptic(res.hit ? 18 : 45);
    if (res.run.endedMs !== null) finish(res.run);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        doTap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);

  const intro = !run;
  const ended = run?.endedMs != null;
  const elapsed = run ? (run.endedMs ?? now) - run.startedMs : 0;
  const left = Math.max(0, TIME_LIMIT_MS - elapsed);
  const result = ended && run ? scoreShutter(run) : null;
  const hits = run?.hits ?? 0;
  const flashOn = flash && now - flash.at < 220 ? flash.kind : null;
  const needle = run && !ended ? needleAngle(puzzle, run, now) : run ? run.stageStartAngle : puzzle.startAngle;
  const lens = 46 * (1 - hits / STAGES);

  return (
    <section className={`shutter panel ghost ${flashOn ?? ''}`}>
      <div className="shutter-head">
        <div>
          <div className="weave-kicker">QUICK HACK · SHUTTER</div>
          <div className="weave-target">CAMERA → {targetName}</div>
        </div>
        <div className="weave-clock">{(left / 1000).toFixed(1)}s</div>
      </div>
      <div className="shutter-time" aria-hidden>
        <span style={{ width: `${(left / TIME_LIMIT_MS) * 100}%` }} className={left < 2500 ? 'low' : ''} />
      </div>

      <button type="button" className="shutter-pad" onPointerDown={(e) => {
        e.preventDefault();
        doTap();
      }} aria-label="Tap when the sweep crosses the gap">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
          <defs>
            <radialGradient id="lens" cx="50%" cy="45%" r="60%">
              <stop offset="0%" stopColor="#2ad4ff" stopOpacity="0.55" />
              <stop offset="70%" stopColor="#0b3a48" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#05070a" />
            </radialGradient>
          </defs>
          {RADII.map((r, i) => {
            const locked = hits > i;
            const active = run && !ended && run.stage === i;
            return (
              <g key={r}>
                <circle cx={C} cy={C} r={r} className={`ring ${locked ? 'locked' : active ? 'active' : 'idle'}`} />
                {active && run && (
                  <path
                    d={arc(r, gapCenter(puzzle, run) - gapWidth(puzzle, run) / 2, gapCenter(puzzle, run) + gapWidth(puzzle, run) / 2)}
                    className="gap"
                  />
                )}
              </g>
            );
          })}
          {run && !ended && (
            <g className="sweep">
              <line
                x1={C + (RADII[run.stage] - 16) * Math.cos(needle)}
                y1={C + (RADII[run.stage] - 16) * Math.sin(needle)}
                x2={C + (RADII[run.stage] + 16) * Math.cos(needle)}
                y2={C + (RADII[run.stage] + 16) * Math.sin(needle)}
              />
              <circle cx={C + RADII[run.stage] * Math.cos(needle)} cy={C + RADII[run.stage] * Math.sin(needle)} r="5" />
            </g>
          )}
          <circle cx={C} cy={C} r="48" className="lens-ring" />
          <circle cx={C} cy={C} r={Math.max(0.1, lens)} fill="url(#lens)" className="lens" />
          {[0, 1, 2, 3, 4, 5].map((k) => {
            const a = (k / 6) * Math.PI * 2 + hits * 0.5;
            const r1 = Math.max(2, lens);
            return <line key={k} x1={C + r1 * Math.cos(a)} y1={C + r1 * Math.sin(a)} x2={C + 48 * Math.cos(a + 0.6)} y2={C + 48 * Math.sin(a + 0.6)} className="blade" />;
          })}
          <text x={C} y={C + 4} textAnchor="middle" className="lens-text">
            {intro ? 'LOCK' : result ? (result.outcome === 'failed' ? '✕' : 'OFF') : `${hits}/${STAGES}`}
          </text>
        </svg>
        {result && <span className={`shutter-end ${result.outcome}`}>{OUTCOME_TEXT[result.outcome]}<small>{result.outcome.toUpperCase()} · {result.traceAdded} TRACE</small></span>}
      </button>

      <div className="shutter-foot">
        <div className="misses" aria-label={`${run?.misses ?? 0} of ${MAX_MISSES} misses`}>
          {Array.from({ length: MAX_MISSES }, (_, i) => (
            <i key={i} className={(run?.misses ?? 0) > i ? 'x' : ''} />
          ))}
        </div>
        <p className="weave-hint">{intro ? 'Locking on…' : ended ? 'Done.' : 'Tap anywhere when the sweep crosses the bright gap.'}</p>
      </div>
      <div className="weave-actions">
        <button
          type="button"
          className="abort"
          disabled={ended}
          onClick={() => {
            if (settled.current) return;
            settled.current = true;
            cbs.current.onAbort();
          }}
        >
          ABORT
        </button>
      </div>
    </section>
  );
}
