import { describe, expect, it } from 'vitest';
import {
  createPulse,
  generateGraph,
  isSolvable,
  scoreAttempt,
  shortestPath,
  stepPulse,
  type WeaveGraph,
} from './weave';

function securityRoute(graph: WeaveGraph): string[] | null {
  const withSec = shortestPath(graph);
  if (withSec?.some((id) => graph.nodes.find((n) => n.id === id)?.kind === 'security')) return withSec;
  for (const n of graph.nodes) {
    if (n.kind !== 'security') continue;
    const toSec = shortestPath(
      {
        ...graph,
        targetId: n.id,
      },
      { avoidIntel: true },
    );
    const fromSec = shortestPath(
      {
        ...graph,
        entryId: n.id,
      },
      { avoidIntel: true },
    );
    if (toSec && fromSec) return [...toSec, ...fromSec.slice(1)];
  }
  return null;
}

describe('generateGraph', () => {
  it('is always solvable for 200 seeds, with the required node mix', () => {
    for (let seed = 0; seed < 200; seed++) {
      const g = generateGraph(seed, 'Stairwell camera');
      expect(isSolvable(g), `seed ${seed} solvable`).toBe(true);
      expect(g.nodes.filter((n) => n.kind === 'entry')).toHaveLength(1);
      expect(g.nodes.filter((n) => n.kind === 'target')).toHaveLength(1);
      const relays = g.nodes.filter((n) => n.kind === 'relay').length;
      const security = g.nodes.filter((n) => n.kind === 'security').length;
      expect(relays, `seed ${seed} relays`).toBeGreaterThanOrEqual(4);
      expect(relays, `seed ${seed} relays`).toBeLessThanOrEqual(8);
      expect(security, `seed ${seed} security`).toBeGreaterThanOrEqual(1);
      expect(security, `seed ${seed} security`).toBeLessThanOrEqual(2);
      expect(g.nodes.find((n) => n.id === g.targetId)?.label).toBe('Stairwell camera');
      for (const n of g.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0.08);
        expect(n.x).toBeLessThanOrEqual(0.92);
        expect(n.y).toBeGreaterThanOrEqual(0.08);
        expect(n.y).toBeLessThanOrEqual(0.92);
      }
      for (let i = 0; i < g.nodes.length; i++) {
        for (let j = i + 1; j < g.nodes.length; j++) {
          const a = g.nodes[i];
          const b = g.nodes[j];
          expect(Math.hypot(a.x - b.x, a.y - b.y), `seed ${seed} ${a.id}/${b.id}`).toBeGreaterThan(0.12);
        }
      }
      const direct = shortestPath(g, { avoidSecurity: true, avoidIntel: true });
      expect(direct, `seed ${seed} direct`).not.toBeNull();
      expect(
        scoreAttempt({ graph: g, route: direct!, durationMs: 9000, forced: false, pulseCaught: false }).outcome,
        `seed ${seed} direct clean`,
      ).toBe('clean');
    }
  });

  it('changes with the seed', () => {
    const a = generateGraph(1);
    const b = generateGraph(2);
    const sig = (g: WeaveGraph) =>
      `${g.nodes.length}:${g.edges.length}:${g.nodes.map((n) => `${n.id}@${n.x.toFixed(2)},${n.y.toFixed(2)}`).join(';')}`;
    expect(sig(a)).not.toBe(sig(b));
  });
});

describe('scoreAttempt', () => {
  it('scores a direct route as clean', () => {
    const g = generateGraph(7, 'Stairwell camera');
    const route = shortestPath(g, { avoidSecurity: true, avoidIntel: true });
    expect(route).not.toBeNull();
    const result = scoreAttempt({
      graph: g,
      route: route!,
      durationMs: 9000,
      forced: false,
      pulseCaught: false,
    });
    expect(result.outcome).toBe('clean');
    expect(result.traceAdded).toBeGreaterThanOrEqual(0);
    expect(result.traceAdded).toBeLessThanOrEqual(100);
  });

  it('scores a route through security as noisy', () => {
    let found = false;
    for (let seed = 0; seed < 40; seed++) {
      const g = generateGraph(seed, 'Stairwell camera');
      const route = securityRoute(g);
      if (!route) continue;
      found = true;
      const result = scoreAttempt({
        graph: g,
        route,
        durationMs: 8000,
        forced: false,
        pulseCaught: false,
      });
      expect(result.outcome, `seed ${seed}`).toBe('noisy');
      break;
    }
    expect(found).toBe(true);
  });

  it('fails when the pulse reaches the unfinished route', () => {
    const g = generateGraph(3, 'Stairwell camera');
    const route = [g.entryId];
    const pulse = createPulse(g);
    let caught = false;
    for (let i = 0; i < 400; i++) {
      if (stepPulse(g, pulse, route, 100)) {
        caught = true;
        break;
      }
    }
    expect(caught).toBe(true);
    const result = scoreAttempt({
      graph: g,
      route,
      durationMs: 12000,
      forced: false,
      pulseCaught: true,
    });
    expect(result.outcome).toBe('failed');
  });

  it('scores a forced incomplete route as partial', () => {
    const g = generateGraph(11);
    const result = scoreAttempt({
      graph: g,
      route: [g.entryId],
      durationMs: 5000,
      forced: true,
      pulseCaught: false,
    });
    expect(result.outcome).toBe('partial');
  });
});
