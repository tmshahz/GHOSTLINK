import { describe, expect, it } from 'vitest';
import { annexYard } from '../level/annexYard';
import { World } from './world';
import { Simulation } from './simulation';

describe('annex-yard level data', () => {
  it('has rectangular rows', () => {
    const widths = new Set(annexYard.tiles.map((r) => r.length));
    expect([...widths]).toEqual([32]);
  });

  it('places every device and guard waypoint on a sensible tile', () => {
    const w = new World(annexYard);
    for (const g of annexYard.guards) {
      expect(w.isWalkable(g.spawn)).toBe(true);
      for (const p of g.route) expect(w.isWalkable(p), `${g.id} waypoint ${p.x},${p.z}`).toBe(true);
    }
    expect(w.findChar('P')).toHaveLength(1);
  });
});

describe('World', () => {
  const w = new World(annexYard);

  it('knows indoor from outdoor', () => {
    expect(w.isIndoor({ x: 5.5, z: 19.5 })).toBe(false);
    expect(w.isIndoor({ x: 20.5, z: 4.5 })).toBe(true);
  });

  it('blocks sight through walls but not through fences', () => {
    // Yard -> security room through the building wall
    expect(w.hasLineOfSight({ x: 5.5, z: 3.5 }, { x: 15.5, z: 3.5 })).toBe(false);
    // Across open yard
    expect(w.hasLineOfSight({ x: 5.5, z: 19.5 }, { x: 25.5, z: 19.5 })).toBe(true);
    // Through the loading door into the bay
    expect(w.hasLineOfSight({ x: 15.5, z: 16.5 }, { x: 15.5, z: 10.5 })).toBe(true);
  });

  it('low cover hides crouched targets only', () => {
    const from = { x: 11.5, z: 8.5 };
    const to = { x: 14.5, z: 9.5 }; // crates at cols 12-13 between
    const eye = { x: 11.5, z: 9.5 };
    expect(w.hasLineOfSight(eye, to)).toBe(true);
    expect(w.hasLineOfSight(eye, to, { lowCoverBlocks: true })).toBe(false);
    expect(from).toBeDefined();
  });

  it('stops a moving circle at a wall and slides along it', () => {
    // Walk north into the building's south wall (row 12) at x = 12.5 (solid wall section)
    const end = w.moveCircle({ x: 12.5, z: 13.6 }, { x: 0.3, z: -2 }, 0.3);
    expect(end.z).toBeCloseTo(13.3, 5);
    expect(end.x).toBeGreaterThan(12.5);
  });

  it('lets the player walk through the loading door', () => {
    const end = w.moveCircle({ x: 15.9, z: 13.5 }, { x: 0, z: -3 }, 0.3);
    expect(end.z).toBeCloseTo(10.5, 5);
  });
});

describe('Simulation', () => {
  it('is darker indoors with the bay light off', () => {
    const sim = new Simulation(annexYard);
    sim.start();
    const spot = { x: 20.5, z: 9.8 };
    const lit = sim.lightAt(spot);
    expect(sim.requestDeviceAction('lamp-bay', 'toggle').accepted).toBe(true);
    expect(sim.lightAt(spot)).toBeLessThan(lit);
  });

  it('rejects devices on networks Ghostlink does not own', () => {
    const sim = new Simulation(annexYard);
    sim.start();
    expect(sim.requestDeviceAction('cam-exit', 'disable')).toEqual({ accepted: false, reason: 'no-access' });
  });

  it('only accepts a hack from the terminal the player is standing at', () => {
    const sim = new Simulation(annexYard);
    sim.start();
    const result = { outcome: 'clean' as const, traceAdded: 10, durationMs: 12000 };
    expect(sim.completeHack('term-sec', 'cam-exit', result).reason).toBe('out-of-range');

    sim.player.position = { x: 12.5, z: 5.5 };
    sim.step(1 / 60, { move: { x: 0, z: 0 }, sprint: false, crouch: false });
    expect(sim.player.accessPoint).toBe('term-sec');
    expect(sim.completeHack('term-sec', 'cam-exit', result).accepted).toBe(true);
    expect(sim.snapshot().devices.find((d) => d.id === 'cam-exit')?.state.mode).toBe('disabled');
  });

  it('completes the mission at the exit door', () => {
    const sim = new Simulation(annexYard);
    sim.start();
    sim.player.position = { x: 25.5, z: 1.3 };
    for (let i = 0; i < 30; i++) sim.step(1 / 60, { move: { x: 0, z: -1 }, sprint: false, crouch: false });
    expect(sim.mission.status).toBe('complete');
  });
});
