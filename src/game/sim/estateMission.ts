import type { Objective } from '../../shared/events';
import { sameFloor, type Point } from '../level/types';
import { bearing, distance } from '../stealth/perception';
import type { SimInput, Simulation } from './simulation';
import type { Prisoner } from './types';

const COPY_SECONDS = 2;
const near = (a: Point, b: Point, r: number) => sameFloor(a, b) && distance(a, b) <= r;

/** The mission owns progress, never the static target definitions. */
export class EstateMission {
  readonly prisoner: Prisoner;
  private trail: Point[] = [];
  private hold = 0;
  private copy = 0;
  key = false;
  seenCage = false;
  get cage() {
    return this.sim.devices.doors.find((d) => d.def.id === 'warehouse-cage');
  }
  private get colonel() {
    const s = this.sim;
    const g = s.guards.guards.find((g, i) => s.level.guards[i].type === 'commander' && g.mood === 'down');
    return !this.key && g && this.close(g.position);
  }
  stolen = false;
  discovered = false;

  constructor(private sim: Simulation) {
    this.prisoner = {
      position: { ...this.targets.prisoner },
      facing: 0,
      freed: false,
      following: false,
      rescued: false,
    };
  }
  private get targets() {
    return this.sim.level.targets!;
  }
  private get dock() {
    return this.sim.level.extraction!;
  }

  objectives(): Objective[] {
    const all = [
      {
        id: 'data',
        text: 'Steal the data in the main house vault on the top floor',
        optional: false,
        done: this.stolen,
      },
      {
        id: 'extract',
        text: 'Return to the centre dock with the data',
        optional: false,
        done: this.sim.mission.status === 'complete',
      },
      {
        id: 'rescue',
        text: this.cage?.locked
          ? this.seenCage || this.key
            ? 'Open the cage with the colonel’s key or breach the warehouse'
            : 'Find the prisoner upstairs in the warehouse'
          : 'Bring the prisoner to the dock',
        optional: true,
        done: this.prisoner.rescued,
      },
    ];
    if (this.discovered)
      all.push({
        id: 'dungeon',
        text: 'Destroy the dungeon supports with C4 from warehouse stores',
        optional: true,
        done: this.sim.items.dungeonDestroyed,
      });
    return all;
  }

  private close(p: Point) {
    const player = this.sim.player.position;
    return near(player, p, 1.65) && this.sim.world.hasLineOfSight(player, p, { lowCoverBlocks: true });
  }
  prompt() {
    const s = this.sim,
      q = this.prisoner;
    if (q.following) {
      if (s.nearbyLink()?.kind === 'stairs') return 'Space · Take stairs together';
      if (s.nearbyDoor()?.locked) return 'Space · Open door';
      return null;
    }
    if (this.colonel) return 'E · Take cage key';
    if (this.cage?.locked && this.close(this.cage.def.position))
      return this.key ? 'E · Unlock cage' : 'Locked · Take the colonel’s key or breach warehouse';
    if (!this.cage?.locked && !q.rescued && this.close(q.position)) return 'Hold E · Take her hand';
    if (!this.stolen && this.close(this.targets.data))
      return 'Hold E · Copy data ' + Math.floor((100 * this.copy) / COPY_SECONDS) + '%';
    if (!s.items.dungeonDestroyed && this.close(this.targets.dungeon))
      return 'C4 · Place at the supports, then get clear';
    return null;
  }

  /** Resolve held actions before ordinary interactions, so one press cannot also close a door. */
  holdAction(dt: number, input: SimInput) {
    const s = this.sim,
      p = s.player,
      q = this.prisoner;
    if (input.interact && !p.uplink && !p.travel && this.colonel) {
      this.key = true;
      s.lastPickup = { text: 'Cage key acquired', time: s.time };
      return true;
    }
    const held = !!(input.held ?? input.interact) && !p.uplink && !p.action;
    if (!held) {
      q.following = false;
      this.hold = this.copy = 0;
      this.trail.length = 0;
      return false;
    }
    if (q.following) return false;
    if (p.travel) return false;
    if (!this.cage?.locked && !q.rescued && this.close(q.position)) {
      this.hold += dt;
      if (this.hold >= 0.32) {
        q.following = q.freed = true;
        this.trail = [{ ...p.position }];
        s.say('handler', 'Keep hold of her. Use Space at stairs and doors. Let go to leave her in cover.');
      }
      return true;
    }
    this.hold = 0;
    if (!this.stolen && this.close(this.targets.data)) {
      this.copy += dt;
      if (this.copy >= COPY_SECONDS - 1e-6) {
        this.stolen = true;
        s.say('system', 'Copy verified. Return to the centre jetty.');
      }
      return true;
    }
    this.copy = 0;
    return false;
  }

  /** Replay the actual collision-resolved route with a short delay. A shortcut
   * straight toward the player would cut corners and wedge her in doorways. */
  follow(dt: number) {
    const s = this.sim,
      q = this.prisoner,
      p = s.player;
    if (!q.following) return;
    if (!sameFloor(q.position, p.position)) {
      // Only a held, authored stair traversal transfers both actors.
      q.following = false;
      return;
    }
    if (!this.trail.length || distance(this.trail.at(-1)!, p.position) > 0.045) this.trail.push({ ...p.position });
    let budget = dt * 3.6;
    while (this.trail.length && budget > 0 && distance(q.position, p.position) > 0.72) {
      const next = this.trail[0],
        d = distance(next, q.position);
      if (d < 0.025) {
        this.trail.shift();
        continue;
      }
      const step = Math.min(d, budget);
      q.facing = bearing(q.position, next);
      const moved = s.world.moveCircle(
        q.position,
        { x: step * Math.cos(q.facing), z: step * Math.sin(q.facing) },
        0.24,
      );
      if (distance(moved, q.position) < 0.00001) break;
      q.position = moved;
      budget -= step;
    }
    if (distance(q.position, p.position) > 2.8) {
      q.following = false;
      this.trail.length = 0;
    }
  }

  arrive() {
    if (!this.prisoner.following) return;
    this.prisoner.position = { ...this.sim.player.position };
    this.trail.length = 0;
  }

  check(input: SimInput) {
    const s = this.sim,
      p = s.player,
      q = this.prisoner,
      target = this.targets.dungeon;
    if (s.mission.status !== 'active') return;
    if (!this.seenCage && near(p.position, q.position, 12) && s.world.hasLineOfSight(p.position, q.position))
      this.seenCage = true;
    if (
      !this.discovered &&
      (s.items.dungeonDestroyed ||
        (near(p.position, target, 12) &&
          (distance(p.position, target) < 1.7 ||
            Math.cos(bearing(p.position, target) - (input.yaw ?? p.facing)) > 0.45) &&
          s.world.hasLineOfSight(p.position, target)))
    ) {
      this.discovered = true;
      s.say('system', 'Operative — Empty cages. Someone was held down here. I can bring this place down.');
    }
    if (!near(p.position, this.dock, 2) || p.travel) return;
    if (q.freed && !q.rescued && near(q.position, this.dock, 2.8)) {
      q.rescued = true;
      q.following = false;
      s.say('handler', 'She’s aboard. We have her.');
    }
    if (this.stolen) {
      s.mission = { status: 'complete' };
      p.uplink = false;
    }
  }
}
