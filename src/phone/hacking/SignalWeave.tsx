/**
 * Signal Weave: the phone hacking minigame (brief §17).
 * Keep `SignalWeaveProps` unchanged: the rest of the phone app depends on it.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { HackResult } from '../../shared/events';
import {
  computeTrace,
  createPulse,
  generateGraph,
  intelOnRoute,
  findNode,
  nodeById,
  pulseCaughtRoute,
  pulsePosition,
  routeComplete,
  scoreAttempt,
  stepPulse,
  tryExtendRoute,
  type PulseState,
  type WeaveNode,
} from './weave';
import './weave.css';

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

const VIEW_W = 351;
const VIEW_H = 360;
const HIT_R = 26;

function haptic(ms = 10): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore unsupported */
  }
}

function layout(node: WeaveNode): { x: number; y: number } {
  return { x: node.x * VIEW_W, y: node.y * VIEW_H };
}

function nodeGlyph(kind: WeaveNode['kind']): string {
  if (kind === 'entry') return '▶';
  if (kind === 'target') return '◎';
  if (kind === 'security') return '✕';
  if (kind === 'intel') return '◆';
  return '●';
}

function nodeFill(kind: WeaveNode['kind'], onRoute: boolean): string {
  if (kind === 'security') return onRoute ? '#3a1010' : '#1a0b0b';
  if (kind === 'intel') return onRoute ? '#3a2a10' : '#1a140b';
  if (onRoute) return '#0d2a33';
  return '#0d1a22';
}

function nodeStroke(kind: WeaveNode['kind'], onRoute: boolean): string {
  if (kind === 'security') return '#ff3b30';
  if (kind === 'intel') return '#ffa53a';
  if (onRoute || kind === 'entry' || kind === 'target') return '#2ad4ff';
  return 'rgba(42, 212, 255, 0.45)';
}

export function SignalWeave({ seed, targetName, onStart, onFinish, onAbort }: SignalWeaveProps) {
  // App currently passes Date.now() on every render. Freeze the seed for this breach
  // so the graph (and pulse node ids) cannot change under the player's route.
  const frozenSeed = useRef(seed);
  const graph = useMemo(() => generateGraph(frozenSeed.current, targetName), [targetName]);
  const [route, setRoute] = useState<string[]>([graph.entryId]);
  const [pulse, setPulse] = useState<PulseState>(() => createPulse(graph));
  const [now, setNow] = useState(() => Date.now());
  const [intelBadge, setIntelBadge] = useState(false);
  const [ending, setEnding] = useState<HackResult['outcome'] | null>(null);
  const [endTrace, setEndTrace] = useState(0);
  const startedAt = useRef(Date.now());
  const endedAt = useRef<number | null>(null);
  const settled = useRef(false);
  const started = useRef(false);
  const routeRef = useRef(route);
  const pulseRef = useRef(pulse);
  const graphRef = useRef(graph);
  const onFinishRef = useRef(onFinish);
  const onAbortRef = useRef(onAbort);
  const onStartRef = useRef(onStart);
  onFinishRef.current = onFinish;
  onAbortRef.current = onAbort;
  onStartRef.current = onStart;
  const dragFrom = useRef<string | null>(null);
  const hoverId = useRef<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [, setHoverTick] = useState(0);

  routeRef.current = route;
  pulseRef.current = pulse;
  graphRef.current = graph;

  useEffect(() => {
    startedAt.current = Date.now();
    settled.current = false;
    setRoute([graph.entryId]);
    setPulse(createPulse(graph));
    setIntelBadge(false);
    setEnding(null);
    setEndTrace(0);
    endedAt.current = null;
    if (!started.current) {
      started.current = true;
      onStartRef.current();
    }
    // onStart is intentionally omitted: fire once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph]);

  const finish = (result: HackResult) => {
    if (settled.current) return;
    settled.current = true;
    endedAt.current = Date.now();
    setEnding(result.outcome);
    setEndTrace(result.traceAdded);
    haptic(result.outcome === 'failed' ? 40 : 18);
    window.setTimeout(() => onFinishRef.current(result), 820);
  };

  const abort = () => {
    if (settled.current) return;
    settled.current = true;
    onAbortRef.current();
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(48, t - last);
      last = t;
      setNow(Date.now());
      if (!settled.current) {
        const g = graphRef.current;
        const r = routeRef.current;
        const p = { ...pulseRef.current };
        const caught = stepPulse(g, p, r, dt);
        pulseRef.current = p;
        setPulse(p);
        if (caught || pulseCaughtRoute(g, p, r)) {
          const durationMs = Date.now() - startedAt.current;
          const scored = scoreAttempt({ graph: g, route: r, durationMs, forced: false, pulseCaught: true });
          finish({ outcome: scored.outcome, traceAdded: scored.traceAdded, durationMs });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // finish closes over latest callbacks via settled ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const durationMs = Math.max(0, (endedAt.current ?? now) - startedAt.current);
  const liveTrace = computeTrace(graph, route, durationMs, false);
  const complete = routeComplete(graph, route);

  const commitRoute = (next: string[]) => {
    if (settled.current) return;
    const grew = next.length > routeRef.current.length;
    setRoute(next);
    routeRef.current = next;
    if (grew) haptic(10);
    if (intelOnRoute(graph, next) && !intelBadge) {
      setIntelBadge(true);
      console.info('Signal Weave: intel gained');
    }
    if (routeComplete(graph, next)) {
      const duration = Date.now() - startedAt.current;
      const scored = scoreAttempt({
        graph,
        route: next,
        durationMs: duration,
        forced: false,
        pulseCaught: false,
      });
      finish({ outcome: scored.outcome, traceAdded: scored.traceAdded, durationMs: duration });
    }
  };

  const nearestNode = (clientX: number, clientY: number): WeaveNode | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * VIEW_W;
    const y = ((clientY - rect.top) / rect.height) * VIEW_H;
    let best: WeaveNode | null = null;
    let bestD = HIT_R;
    for (const n of graph.nodes) {
      const p = layout(n);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (settled.current) return;
    const node = nearestNode(e.clientX, e.clientY);
    if (!node) return;
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    dragFrom.current = node.id;
    hoverId.current = node.id;
    setHoverTick((n) => n + 1);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragFrom.current || settled.current) return;
    const node = nearestNode(e.clientX, e.clientY);
    hoverId.current = node?.id ?? null;
    setHoverTick((n) => n + 1);
  };

  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (settled.current) {
      dragFrom.current = null;
      return;
    }
    const node = nearestNode(e.clientX, e.clientY);
    const tip = routeRef.current[routeRef.current.length - 1];
    const tapped = node?.id ?? hoverId.current;
    dragFrom.current = null;
    hoverId.current = null;
    setHoverTick((n) => n + 1);
    if (!tapped || !tip) return;
    const next = tryExtendRoute(graph, routeRef.current, tapped);
    if (next) commitRoute(next);
  };

  const force = () => {
    if (settled.current || complete) return;
    const duration = Date.now() - startedAt.current;
    const scored = scoreAttempt({
      graph,
      route: routeRef.current,
      durationMs: duration,
      forced: true,
      pulseCaught: false,
    });
    finish({ outcome: scored.outcome, traceAdded: scored.traceAdded, durationMs: duration });
  };

  const pulsePos = pulsePosition(graph, pulse);
  const routeSet = new Set(route);
  const hover = hoverId.current;
  const traceTone = liveTrace >= 60 ? 'crit' : liveTrace >= 36 ? 'hot' : '';

  return (
    <section className="panel ghost weave">
      <div className="weave-head">
        <div>
          <div className="weave-kicker">SIGNAL WEAVE</div>
          <div className="weave-target">BREACH → {targetName}</div>
        </div>
        <div className="weave-clock">{(durationMs / 1000).toFixed(1)}s</div>
      </div>

      <div className="weave-meters">
        <div className={`weave-trace ${traceTone}`} aria-label={`Trace ${liveTrace}`}>
          <span style={{ width: `${liveTrace}%` }} />
        </div>
        <div className="weave-clock">{liveTrace}</div>
      </div>

      {intelBadge && (
        <div className="weave-badge">
          <span aria-hidden>◆</span> INTEL GAINED
        </div>
      )}

      <div className="weave-stage">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="application"
          aria-label="Signal Weave network graph"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragFrom.current = null;
            hoverId.current = null;
          }}
        >
          <defs>
            <pattern id="weave-sec" width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M0 6 L6 0" stroke="#ff3b30" strokeWidth="1" />
            </pattern>
            <pattern id="weave-intel" width="7" height="7" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="#ffa53a" />
            </pattern>
          </defs>

          {graph.edges.map((e) => {
            const a = layout(nodeById(graph, e.a));
            const b = layout(nodeById(graph, e.b));
            const onRoute =
              routeSet.has(e.a) &&
              routeSet.has(e.b) &&
              Math.abs(route.indexOf(e.a) - route.indexOf(e.b)) === 1;
            return (
              <line
                key={`${e.a}-${e.b}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={onRoute ? '#2ad4ff' : 'rgba(109, 122, 134, 0.55)'}
                strokeWidth={onRoute ? 3.5 : 1.5}
                strokeDasharray={onRoute ? undefined : '4 5'}
              />
            );
          })}

          {pulse.nextId && findNode(graph, pulse.nodeId) && findNode(graph, pulse.nextId) && (
            <line
              x1={layout(nodeById(graph, pulse.nodeId)).x}
              y1={layout(nodeById(graph, pulse.nodeId)).y}
              x2={layout(nodeById(graph, pulse.nextId)).x}
              y2={layout(nodeById(graph, pulse.nextId)).y}
              stroke="#ff3b30"
              strokeWidth="2"
              strokeDasharray="2 4"
              opacity="0.85"
            />
          )}

          {graph.nodes.map((n) => {
            const p = layout(n);
            const onRoute = routeSet.has(n.id);
            const isTip = route[route.length - 1] === n.id;
            const hot = hover === n.id;
            return (
              <g key={n.id} transform={`translate(${p.x} ${p.y})`}>
                <circle r={HIT_R} fill="transparent" />
                {n.kind === 'security' && <circle r="20" fill="url(#weave-sec)" opacity="0.55" />}
                {n.kind === 'intel' && <circle r="20" fill="url(#weave-intel)" opacity="0.7" />}
                <circle
                  r={isTip || hot ? 20 : 18}
                  fill={nodeFill(n.kind, onRoute)}
                  stroke={nodeStroke(n.kind, onRoute)}
                  strokeWidth={isTip ? 2.6 : 1.6}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={n.kind === 'security' ? '#ff3b30' : n.kind === 'intel' ? '#ffa53a' : '#2ad4ff'}
                  fontSize="13"
                  fontFamily="ui-monospace, Menlo, monospace"
                >
                  {nodeGlyph(n.kind)}
                </text>
                <text
                  y="30"
                  textAnchor="middle"
                  fill={n.kind === 'security' ? '#ff3b30' : n.kind === 'intel' ? '#ffa53a' : '#6d7a86'}
                  fontSize="8"
                  fontFamily="ui-monospace, Menlo, monospace"
                >
                  {n.kind === 'target' ? 'TGT' : n.label}
                </text>
              </g>
            );
          })}

          <g transform={`translate(${pulsePos.x * VIEW_W} ${pulsePos.y * VIEW_H})`}>
            <circle r="7" fill="#ff3b30" opacity="0.9" />
            <circle r="12" fill="none" stroke="#ff3b30" strokeWidth="1.4" opacity="0.7" />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fill="#05070a"
              fontSize="8"
              fontFamily="ui-monospace, Menlo, monospace"
            >
              !
            </text>
          </g>
        </svg>

        {ending && (
          <div className={`weave-end ${ending}`}>
            {ending === 'failed' ? 'TRACE LOCK' : ending === 'partial' ? 'FORCED' : 'BREACH'}
            <small>
              {ending.toUpperCase()} · {endTrace} TRACE
              {intelBadge ? ' · INTEL' : ''}
            </small>
          </div>
        )}
      </div>

      <div className="weave-legend">
        <span>
          <b>▶ IN</b> entry
        </span>
        <span>
          <b>● R</b> relay
        </span>
        <span>
          <b>✕ SEC</b> security
        </span>
        <span>
          <b>◆ INT</b> intel
        </span>
        <span>
          <b>◎ TGT</b> target
        </span>
        <span>
          <b>!</b> trace pulse
        </span>
      </div>

      <p className="weave-hint">
        {complete
          ? 'Route locked. Completing breach…'
          : 'Drag or tap adjacent nodes from IN to the target. Force cuts a broken route short.'}
      </p>

      <div className="weave-actions">
        <button type="button" className="force" onClick={force} disabled={!!ending || complete}>
          FORCE
        </button>
        <button type="button" className="abort" onClick={abort} disabled={!!ending}>
          ABORT
        </button>
      </div>
    </section>
  );
}
