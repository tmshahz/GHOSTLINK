import { describe, expect, it } from 'vitest';
import { annex } from '../level/annex';
import { World } from './world';
import { Simulation } from './simulation';

const still = { move: { x: 0, z: 0 }, sprint: false, crouch: false };

describe('annex level data', () => {
  it('has rectangular rows', () => {
    expect([...new Set(annex.tiles.map((r) => r.length))]).toEqual([48]);
  });

  it('places guard spawns, waypoints and items on walkable tiles', () => {
    const w = new World(annex);
    for (const g of annex.guards) {
      expect(w.isWalkable(g.spawn), `${g.id} spawn`).toBe(true);
      for (const p of g.route) expect(w.isWalkable(p), `${g.id} waypoint ${p.x},${p.z}`).toBe(true);
    }
    for (const it of annex.items) expect(w.isWalkable(it.position), it.id).toBe(true);
    expect(w.findChar('P')).toHaveLength(1);
  });

  it('room rectangles contain only indoor floor (no walls)', () => {
    const w = new World(annex);
    for (const r of annex.rooms) {
      for (let z = r.z; z < r.z + r.h; z++) {
        for (let x = r.x; x < r.x + r.w; x++) expect(w.tile(x, z).char, `${r.id} ${x},${z}`).not.toBe('#');
      }
    }
  });
});

describe('World', () => {
  const w = new World(annex);

  it('knows rooms, indoor and outdoor', () => {
    expect(w.isIndoor({ x: 2.5, z: 35.5 })).toBe(false);
    expect(w.roomAt({ x: 28.5, z: 6.5 })?.id).toBe('security');
    expect(w.roomAt({ x: 28.5, z: 11.5 })).toBeNull(); // doorway
  });

  it('blocks sight through walls but not through fences', () => {
    expect(w.hasLineOfSight({ x: 5.5, z: 6.5 }, { x: 16.5, z: 6.5 })).toBe(false);
    expect(w.hasLineOfSight({ x: 2.5, z: 35.5 }, { x: 40.5, z: 35.5 })).toBe(true);
    expect(w.hasLineOfSight({ x: 27.5, z: 30.5 }, { x: 27.5, z: 20.5 })).toBe(true); // through the loading door
  });

  it('low cover hides crouched targets only', () => {
    const eye = { x: 15.5, z: 17.5 };
    const target = { x: 15.5, z: 19.5 }; // crates at (16..17, 18) are beside, so use bay crates
    expect(w.hasLineOfSight(eye, target)).toBe(true);
    const e2 = { x: 21.5, z: 16.5 };
    const t2 = { x: 24.5, z: 18.5 }; // crates at (22..23, 17..18) between
    expect(w.hasLineOfSight(e2, t2, { lowCoverBlocks: true })).toBe(false);
  });

  it('stops a moving circle at a wall and slides along it', () => {
    const end = w.moveCircle({ x: 22.5, z: 26.6 }, { x: 0.3, z: -2 }, 0.3);
    expect(end.z).toBeCloseTo(26.3, 5);
    expect(end.x).toBeGreaterThan(22.5);
  });

  it('lets the player walk through the loading door', () => {
    const end = w.moveCircle({ x: 27.5, z: 27.5 }, { x: 0, z: -4 }, 0.3);
    expect(end.z).toBeCloseTo(23.5, 5);
  });
});

describe('Simulation', () => {
  it('is darker in the bay with its light off', () => {
    const sim = new Simulation(annex);
    sim.start();
    const spot = { x: 27.5, z: 20.5 };
    const lit = sim.lightAt(spot);
    expect(sim.requestDeviceAction('lamp-bay', 'toggle').accepted).toBe(true);
    expect(sim.lightAt(spot)).toBeLessThan(lit);
  });

  it('rejects devices on networks Ghostlink does not own', () => {
    const sim = new Simulation(annex);
    sim.start();
    expect(sim.requestDeviceAction('cam-exit', 'disable')).toEqual({ accepted: false, reason: 'no-access' });
  });

  it('locked doors block movement until unlocked from the phone', () => {
    const sim = new Simulation(annex);
    sim.start();
    const door = { x: 12.5, z: 22.5 };
    expect(sim.world.isWalkable(door)).toBe(false);
    expect(sim.requestDeviceAction('door-storage', 'unlock').accepted).toBe(true);
    expect(sim.world.isWalkable(door)).toBe(true);
    expect(sim.requestDeviceAction('door-server', 'unlock').reason).toBe('no-access');
  });

  it('only accepts a hack from the terminal the player is standing at', () => {
    const sim = new Simulation(annex);
    sim.start();
    const result = { outcome: 'clean' as const, traceAdded: 10, durationMs: 12000 };
    expect(sim.completeHack('term-office', 'cam-exit', result).reason).toBe('out-of-range');
    sim.player.position = { x: 14.5, z: 8.5 };
    sim.step(1 / 60, still);
    expect(sim.player.accessPoint).toBe('term-office');
    expect(sim.completeHack('term-office', 'cam-exit', result).accepted).toBe(true);
    expect(sim.snapshot().devices.find((d) => d.id === 'cam-exit')?.state.mode).toBe('disabled');
    expect(sim.requestDeviceAction('door-server', 'unlock').accepted).toBe(true);
  });

  it('picks up items and merges darts into the pistol', () => {
    const sim = new Simulation(annex);
    sim.start();
    sim.player.position = { x: 40.5, z: 17.5 }; // darts first
    sim.step(1 / 60, still);
    expect(sim.player.inventory.find((i) => i.kind === 'tranq-pistol')).toBeUndefined();
    sim.player.position = { x: 19.5, z: 9.5 }; // then the pistol
    sim.step(1 / 60, still);
    expect(sim.player.inventory.find((i) => i.kind === 'tranq-pistol')?.count).toBe(6);
    expect(sim.player.equipped).toBe('tranq-pistol');
    sim.cycleEquip();
    expect(sim.player.equipped).toBe('noise-maker');
  });

  it('completes the mission at the stairwell', () => {
    const sim = new Simulation(annex);
    sim.start();
    sim.player.position = { x: 30.5, z: 3.4 };
    for (let i = 0; i < 30; i++) sim.step(1 / 60, { ...still, move: { x: 0, z: -1 } });
    expect(sim.mission.status).toBe('complete');
  });
});
