/**
 * Signal Weave: pure graph, scoring and pulse logic (no DOM).
 * The React view lives in SignalWeave.tsx.
 */

export type WeaveNodeKind = 'entry' | 'relay' | 'security' | 'intel' | 'target';

export interface WeaveNode {
  id: string;
  kind: WeaveNodeKind;
  /** Layout in 0..1, padded so nodes stay inside a 375 px portrait screen. */
  x: number;
  y: number;
  label: string;
}

export interface WeaveEdge {
  a: string;
  b: string;
}

export interface WeaveGraph {
  seed: number;
  nodes: WeaveNode[];
  edges: WeaveEdge[];
  entryId: string;
  targetId: string;
  intelId: string | null;
  pulseStartId: string;
}

export interface PulseState {
  nodeId: string;
  prevId: string | null;
  nextId: string | null;
  /** 0..1 along the edge toward nextId. */
  t: number;
  /** Remaining grace before the pulse starts moving. */
  waitMs: number;
}

export interface ScoreInput {
  graph: WeaveGraph;
  route: string[];
  durationMs: number;
  forced: boolean;
  pulseCaught: boolean;
}

export interface WeaveScore {
  outcome: 'clean' | 'noisy' | 'partial' | 'failed';
  traceAdded: number;
  intelGained: boolean;
}

export const LINK_TRACE = 6;
export const SECURITY_TRACE = 26;
export const INTEL_TRACE = 8;
export const FORCE_TRACE = 14;
export const TIME_GRACE_MS = 7000;
export const TIME_TRACE_PER_SEC = 1.4;
export const CLEAN_TRACE_MAX = 38;
export const PULSE_HOP_MS = 2600;
export const PULSE_GRACE_MS = 4500;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nodeById(graph: WeaveGraph, id: string): WeaveNode {
  const n = graph.nodes.find((node) => node.id === id);
  if (!n) throw new Error(`unknown node ${id}`);
  return n;
}

export function findNode(graph: WeaveGraph, id: string): WeaveNode | undefined {
  return graph.nodes.find((node) => node.id === id);
}

export function edgeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function neighbors(graph: WeaveGraph, id: string): string[] {
  const out: string[] = [];
  for (const e of graph.edges) {
    if (e.a === id) out.push(e.b);
    else if (e.b === id) out.push(e.a);
  }
  return out;
}

export function isAdjacent(graph: WeaveGraph, a: string, b: string): boolean {
  return graph.edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
}

export function routeComplete(graph: WeaveGraph, route: string[]): boolean {
  return route.length >= 2 && route[0] === graph.entryId && route[route.length - 1] === graph.targetId;
}

export function intelOnRoute(graph: WeaveGraph, route: string[]): boolean {
  return graph.intelId !== null && route.includes(graph.intelId);
}

function addEdge(edges: WeaveEdge[], seen: Set<string>, a: string, b: string): void {
  if (a === b) return;
  const key = edgeKey(a, b);
  if (seen.has(key)) return;
  seen.add(key);
  edges.push({ a, b });
}

function dist(a: WeaveNode, b: WeaveNode): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function shortestPath(
  graph: WeaveGraph,
  opts: { avoidSecurity?: boolean; avoidIntel?: boolean } = {},
): string[] | null {
  const blocked = new Set<string>();
  for (const n of graph.nodes) {
    if (opts.avoidSecurity && n.kind === 'security') blocked.add(n.id);
    if (opts.avoidIntel && n.kind === 'intel') blocked.add(n.id);
  }
  const start = graph.entryId;
  const goal = graph.targetId;
  if (blocked.has(start) || blocked.has(goal)) return null;
  const prev = new Map<string, string | null>([[start, null]]);
  const q = [start];
  while (q.length) {
    const cur = q.shift()!;
    if (cur === goal) break;
    for (const nb of neighbors(graph, cur)) {
      if (blocked.has(nb) || prev.has(nb)) continue;
      prev.set(nb, cur);
      q.push(nb);
    }
  }
  if (!prev.has(goal)) return null;
  const path: string[] = [];
  let walk: string | null = goal;
  while (walk) {
    path.push(walk);
    walk = prev.get(walk) ?? null;
  }
  path.reverse();
  return path;
}

export function isSolvable(graph: WeaveGraph): boolean {
  return shortestPath(graph, { avoidSecurity: true }) !== null;
}

function clamp01(v: number, pad: number): number {
  return Math.min(1 - pad, Math.max(pad, v));
}

function separateNodes(nodes: WeaveNode[], minDist = 0.175): void {
  for (let iter = 0; iter < 10; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d < 1e-4) {
          dx = 0.02;
          dy = 0.02;
          d = Math.hypot(dx, dy);
        }
        if (d >= minDist) continue;
        const push = (minDist - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        const aFixed = a.kind === 'entry' || a.kind === 'target';
        const bFixed = b.kind === 'entry' || b.kind === 'target';
        if (!aFixed) {
          a.x = clamp01(a.x - ux * push * (bFixed ? 2 : 1), 0.1);
          a.y = clamp01(a.y - uy * push * (bFixed ? 2 : 1), 0.11);
        }
        if (!bFixed) {
          b.x = clamp01(b.x + ux * push * (aFixed ? 2 : 1), 0.1);
          b.y = clamp01(b.y + uy * push * (aFixed ? 2 : 1), 0.11);
        }
      }
    }
  }
}

function fallbackGraph(seed: number, targetName: string): WeaveGraph {
  const nodes: WeaveNode[] = [
    { id: 'entry', kind: 'entry', x: 0.12, y: 0.5, label: 'IN' },
    { id: 'r0', kind: 'relay', x: 0.34, y: 0.32, label: 'R1' },
    { id: 'r1', kind: 'relay', x: 0.34, y: 0.68, label: 'R2' },
    { id: 'r2', kind: 'relay', x: 0.52, y: 0.5, label: 'R3' },
    { id: 'r3', kind: 'relay', x: 0.7, y: 0.34, label: 'R4' },
    { id: 'r4', kind: 'relay', x: 0.7, y: 0.66, label: 'R5' },
    { id: 's0', kind: 'security', x: 0.52, y: 0.16, label: 'SEC' },
    { id: 'intel', kind: 'intel', x: 0.18, y: 0.18, label: 'INT' },
    { id: 'target', kind: 'target', x: 0.88, y: 0.5, label: targetName },
  ];
  const edges: WeaveEdge[] = [];
  const seen = new Set<string>();
  const links: [string, string][] = [
    ['entry', 'r0'],
    ['entry', 'r1'],
    ['r0', 'r2'],
    ['r1', 'r2'],
    ['r2', 'r3'],
    ['r2', 'r4'],
    ['r3', 'target'],
    ['r4', 'target'],
    ['r0', 's0'],
    ['r3', 's0'],
    ['s0', 'r2'],
    ['entry', 'intel'],
    ['intel', 'r0'],
  ];
  for (const [a, b] of links) addEdge(edges, seen, a, b);
  return {
    seed,
    nodes,
    edges,
    entryId: 'entry',
    targetId: 'target',
    intelId: 'intel',
    pulseStartId: 'r3',
  };
}

function buildGraph(seed: number, targetName: string, attempt: number): WeaveGraph {
  const rng = mulberry32((seed + attempt * 0x9e3779b9) >>> 0);
  const relayCount = 4 + Math.floor(rng() * 5);
  const securityCount = rng() < 0.42 ? 2 : 1;
  const hasIntel = rng() < 0.74;
  const cols = 3;
  const colCounts = [0, 0, 0];
  for (let i = 0; i < relayCount; i++) colCounts[i % cols]++;
  // Shuffle column assignment a little so seeds differ.
  if (rng() < 0.5 && relayCount >= 5) {
    colCounts[0] = Math.max(1, colCounts[0] - 1);
    colCounts[2] += 1;
  }

  const nodes: WeaveNode[] = [];
  const entry: WeaveNode = { id: 'entry', kind: 'entry', x: 0.11, y: 0.5 + (rng() - 0.5) * 0.08, label: 'IN' };
  const target: WeaveNode = {
    id: 'target',
    kind: 'target',
    x: 0.89,
    y: 0.5 + (rng() - 0.5) * 0.08,
    label: targetName,
  };
  nodes.push(entry);

  const relays: WeaveNode[] = [];
  let relayIndex = 0;
  const colX = [0.32, 0.51, 0.7];
  for (let c = 0; c < cols; c++) {
    const count = Math.max(1, colCounts[c]);
    for (let i = 0; i < count && relayIndex < relayCount; i++) {
      const y = count === 1 ? 0.5 : 0.22 + (i * 0.56) / (count - 1);
      const node: WeaveNode = {
        id: `r${relayIndex}`,
        kind: 'relay',
        x: clamp01(colX[c] + (rng() - 0.5) * 0.04, 0.1),
        y: clamp01(y + (rng() - 0.5) * 0.05, 0.12),
        label: `R${relayIndex + 1}`,
      };
      relays.push(node);
      nodes.push(node);
      relayIndex++;
    }
  }

  const security: WeaveNode[] = [];
  for (let i = 0; i < securityCount; i++) {
    const top = i === 0 ? rng() < 0.5 : security[0].y > 0.5;
    const node: WeaveNode = {
      id: `s${i}`,
      kind: 'security',
      x: clamp01(0.48 + (rng() - 0.5) * 0.16, 0.12),
      y: top ? 0.13 + rng() * 0.05 : 0.87 - rng() * 0.05,
      label: 'SEC',
    };
    security.push(node);
    nodes.push(node);
  }

  let intel: WeaveNode | null = null;
  if (hasIntel) {
    intel = {
      id: 'intel',
      kind: 'intel',
      x: 0.2 + rng() * 0.08,
      y: rng() < 0.5 ? 0.14 : 0.86,
      label: 'INT',
    };
    nodes.push(intel);
  }
  nodes.push(target);
  separateNodes(nodes);

  const edges: WeaveEdge[] = [];
  const seen = new Set<string>();

  const byCol: WeaveNode[][] = [[], [], []];
  for (const r of relays) {
    const c = r.x < 0.42 ? 0 : r.x < 0.61 ? 1 : 2;
    byCol[c].push(r);
  }
  for (const col of byCol) col.sort((a, b) => a.y - b.y);

  // Backbone: entry → one relay per column → target, preferring mid-height nodes.
  const backbone: WeaveNode[] = [entry];
  for (const col of byCol) {
    if (!col.length) continue;
    const mid = col[Math.floor(col.length / 2)];
    backbone.push(mid);
  }
  backbone.push(target);
  for (let i = 0; i < backbone.length - 1; i++) addEdge(edges, seen, backbone[i].id, backbone[i + 1].id);

  // Column internals and forward links so every relay sits on some route.
  for (let c = 0; c < cols; c++) {
    const col = byCol[c];
    for (let i = 0; i < col.length - 1; i++) addEdge(edges, seen, col[i].id, col[i + 1].id);
    const next = c === cols - 1 ? [target] : byCol[c + 1];
    const prev = c === 0 ? [entry] : byCol[c - 1];
    for (const n of col) {
      const nearestNext = [...next].sort((a, b) => dist(n, a) - dist(n, b))[0];
      const nearestPrev = [...prev].sort((a, b) => dist(n, a) - dist(n, b))[0];
      if (nearestNext) addEdge(edges, seen, n.id, nearestNext.id);
      if (nearestPrev) addEdge(edges, seen, n.id, nearestPrev.id);
      if (next.length > 1 && rng() < 0.45) {
        const other = next[Math.floor(rng() * next.length)];
        addEdge(edges, seen, n.id, other.id);
      }
    }
  }

  // Security nodes: tempting shortcuts, never required.
  for (const s of security) {
    const near = [...relays, entry, target].sort((a, b) => dist(s, a) - dist(s, b));
    addEdge(edges, seen, s.id, near[0].id);
    addEdge(edges, seen, s.id, near[1].id);
    if (near[2] && rng() < 0.7) addEdge(edges, seen, s.id, near[2].id);
  }
  if (security.length === 2) addEdge(edges, seen, security[0].id, security[1].id);

  if (intel) {
    const near = [...relays, entry].sort((a, b) => dist(intel, a) - dist(intel, b));
    addEdge(edges, seen, intel.id, near[0].id);
    if (near[1]) addEdge(edges, seen, intel.id, near[1].id);
  }

  const pulseCandidates = nodes.filter((n) => n.kind !== 'entry' && n.kind !== 'target');
  const corners = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ];
  const corner = corners[Math.floor(rng() * corners.length)];
  pulseCandidates.sort((a, b) => {
    const cornerDelta = Math.hypot(a.x - corner.x, a.y - corner.y) - Math.hypot(b.x - corner.x, b.y - corner.y);
    if (Math.abs(cornerDelta) > 0.04) return cornerDelta;
    return dist(b, entry) - dist(a, entry);
  });
  // Prefer a corner node that is not sitting on the first hop out of entry.
  const far = pulseCandidates.filter((n) => dist(n, entry) > 0.38);
  const pulseStartId = (far[0] ?? pulseCandidates[0] ?? security[0]).id;

  return {
    seed,
    nodes,
    edges,
    entryId: entry.id,
    targetId: target.id,
    intelId: intel?.id ?? null,
    pulseStartId,
  };
}

export function generateGraph(seed: number, targetName = 'TARGET'): WeaveGraph {
  for (let attempt = 0; attempt < 24; attempt++) {
    const graph = buildGraph(seed, targetName, attempt);
    const relays = graph.nodes.filter((n) => n.kind === 'relay').length;
    const secs = graph.nodes.filter((n) => n.kind === 'security').length;
    if (relays < 4 || relays > 8 || secs < 1 || secs > 2) continue;
    if (!isSolvable(graph)) continue;
    if (shortestPath(graph) === null) continue;
    if (graph.pulseStartId === graph.entryId) continue;
    return graph;
  }
  return fallbackGraph(seed, targetName);
}

export function computeTrace(graph: WeaveGraph, route: string[], durationMs: number, forced: boolean): number {
  const links = Math.max(0, route.length - 1);
  let trace = links * LINK_TRACE;
  for (const id of route) {
    const kind = nodeById(graph, id).kind;
    if (kind === 'security') trace += SECURITY_TRACE;
    if (kind === 'intel') trace += INTEL_TRACE;
  }
  const extraSec = Math.max(0, durationMs - TIME_GRACE_MS) / 1000;
  trace += extraSec * TIME_TRACE_PER_SEC;
  if (forced) trace += FORCE_TRACE;
  return Math.max(0, Math.min(100, Math.round(trace)));
}

export function scoreAttempt(input: ScoreInput): WeaveScore {
  const { graph, route, durationMs, forced, pulseCaught } = input;
  const intelGained = intelOnRoute(graph, route);
  if (pulseCaught) {
    return { outcome: 'failed', traceAdded: computeTrace(graph, route, durationMs, false), intelGained };
  }
  const complete = routeComplete(graph, route);
  if (forced || !complete) {
    return { outcome: 'partial', traceAdded: computeTrace(graph, route, durationMs, true), intelGained };
  }
  const traceAdded = computeTrace(graph, route, durationMs, false);
  const safe = shortestPath(graph, { avoidSecurity: true, avoidIntel: true });
  const safeHops = safe ? safe.length - 1 : 99;
  const hops = route.length - 1;
  const throughSecurity = route.some((id) => nodeById(graph, id).kind === 'security');
  const short = hops <= safeHops + 1;
  const clean = !throughSecurity && short && traceAdded <= CLEAN_TRACE_MAX;
  return { outcome: clean ? 'clean' : 'noisy', traceAdded, intelGained };
}

function distToRoute(graph: WeaveGraph, fromId: string, route: string[]): number {
  const from = nodeById(graph, fromId);
  let best = Infinity;
  for (const id of route) {
    best = Math.min(best, dist(from, nodeById(graph, id)));
  }
  return best;
}

export function createPulse(graph: WeaveGraph): PulseState {
  const pulse: PulseState = { nodeId: graph.pulseStartId, prevId: null, nextId: null, t: 0, waitMs: PULSE_GRACE_MS };
  pulse.nextId = choosePulseNext(graph, pulse, [graph.entryId]);
  return pulse;
}

export function choosePulseNext(graph: WeaveGraph, pulse: PulseState, route: string[]): string | null {
  const opts = neighbors(graph, pulse.nodeId);
  if (!opts.length) return null;
  const ranked = [...opts].sort((a, b) => {
    const da = distToRoute(graph, a, route);
    const db = distToRoute(graph, b, route);
    if (da !== db) return da - db;
    return a.localeCompare(b);
  });
  const forward = ranked.filter((id) => id !== pulse.prevId);
  return (forward[0] ?? ranked[0]) ?? null;
}

export function pulseCaughtRoute(graph: WeaveGraph, pulse: PulseState, route: string[]): boolean {
  if (routeComplete(graph, route)) return false;
  return route.includes(pulse.nodeId);
}

/** Advance the pulse by dtMs. Returns true if it newly arrived on the unfinished route. */
export function stepPulse(graph: WeaveGraph, pulse: PulseState, route: string[], dtMs: number): boolean {
  if (routeComplete(graph, route)) return false;
  if (pulse.waitMs > 0) {
    pulse.waitMs = Math.max(0, pulse.waitMs - dtMs);
    return false;
  }
  if (!pulse.nextId) pulse.nextId = choosePulseNext(graph, pulse, route);
  if (!pulse.nextId) return pulseCaughtRoute(graph, pulse, route);
  pulse.t += dtMs / PULSE_HOP_MS;
  while (pulse.t >= 1) {
    pulse.t -= 1;
    pulse.prevId = pulse.nodeId;
    pulse.nodeId = pulse.nextId;
    pulse.nextId = choosePulseNext(graph, pulse, route);
    if (pulseCaughtRoute(graph, pulse, route)) return true;
    if (!pulse.nextId) break;
  }
  return pulseCaughtRoute(graph, pulse, route);
}

export function pulsePosition(graph: WeaveGraph, pulse: PulseState): { x: number; y: number } {
  const a = findNode(graph, pulse.nodeId) ?? graph.nodes[0];
  if (!pulse.nextId || pulse.t <= 0) return { x: a.x, y: a.y };
  const b = findNode(graph, pulse.nextId) ?? a;
  return { x: a.x + (b.x - a.x) * pulse.t, y: a.y + (b.y - a.y) * pulse.t };
}

export function tryExtendRoute(graph: WeaveGraph, route: string[], nextId: string): string[] | null {
  if (routeComplete(graph, route)) return null;
  const tip = route[route.length - 1];
  if (!tip || !isAdjacent(graph, tip, nextId)) return null;
  if (route.includes(nextId)) {
    // Retract one step when tapping the previous node.
    if (route.length >= 2 && route[route.length - 2] === nextId) return route.slice(0, -1);
    return null;
  }
  return [...route, nextId];
}
