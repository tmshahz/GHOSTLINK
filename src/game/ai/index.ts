import { sameFloor, floorOf, type Point } from '../level/types';
import type { GuardDefinition, LevelDefinition } from '../level/types';
import type { GuardMood, GuardState, GuardStimulus, GuardSystem, SimContext } from '../sim/types';
import { behavior as b, vision, combat as c } from '../stealth/config';
import { audible, bearing, distance, inCone, perceive } from '../stealth/perception';
import { clearPath, guardRadius, Pathfinder } from './pathfinding';

const lines = {
  suspicious: ['Hear that?', 'Hold on.', 'Someone there?'],
  investigate: ['Checking it out.', 'On my way.', 'Taking a look.'],
  search: ['Check the corners.', 'Where did you go?', 'Still out here somewhere.'],
  alert: ['Stop right there!', 'Contact! Move in!', 'Hey! Freeze!'],
  returning: ['Back on rounds.', 'Nothing here.', 'All clear here.'],
};

export function turnToward(current: number, target: number, maxStep: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + Math.max(-maxStep, Math.min(maxStep, delta));
}

export function hitChance(distance: number, light: number, sprint: boolean, low: boolean) {
  return (
    c.baseAccuracy *
    (1 - c.distancePenalty * Math.min(1, distance / c.range)) *
    (c.dark + (1 - c.dark) * light) *
    (sprint ? c.sprint : low ? c.low : 1)
  );
}

class Guard {
  readonly state: GuardState;
  private index = 0;
  private direction = 1;
  private wait = 0;
  private until = 0;
  private goal: Point;
  private strong = false;
  private checks: Point[] = [];
  private noticed = new Set<string>();
  private bodies = new Set<string>();
  private staggerUntil = 0;
  private darts = 0;
  private rounds = 0;
  private forgetAt = 0;
  private nextStrike = 0;
  private nextShot = 0;
  private started = 0;
  private estimate = 1;
  visible = false;
  lastSeen?: { position: Point; floor: number; at: number };

  remaining(time: number) {
    const g = this.state;
    if (g.mood === 'alert') return this.visible ? 1 : Math.max(0, (this.until - time) / b.lose);
    if (g.mood === 'search') return Math.max(0, (this.until - time) / b.search);
    if (g.mood === 'suspicious') return Math.max(g.suspicion, (this.until - time) / b.quiet);
    return Math.max(0.03, 1 - (time - this.started) / this.estimate);
  }
  private path: Point[] = [];
  private destination?: Point;
  private blockedUntil = 0;
  private variant: number;
  private random: number;
  private seesPrisoner = false;

  constructor(
    readonly def: GuardDefinition,
    private paths: Pathfinder,
    private seed: number,
  ) {
    this.variant = seed;
    this.random = (seed + 1) * 7919;
    this.goal = { ...def.spawn };
    this.state = {
      id: def.id,
      heavy: def.type === 'heavy',
      position: { ...def.spawn },
      mood: 'patrol',
      suspicion: 0,
      speed: 0,
      facing: def.route.length ? bearing(def.spawn, def.route[0]) : 0,
      flashlightOn: def.equipment.includes('flashlight'),
      visionRange: def.type === 'heavy' ? 14 : vision.range,
      visionFov: vision.fov,
    };
  }

  private change(ctx: SimContext, mood: GuardMood, text?: string) {
    const g = this.state;
    if (g.mood !== mood) {
      this.path.length = 0;
      this.blockedUntil = this.wait = this.until = 0;
      g.mood = mood;
      this.started = ctx.time;
      if (mood !== 'alert') {
        this.visible = false;
        g.aimingAt = undefined;
      }
      if (mood === 'returning' || mood === 'down') this.lastSeen = undefined;
      if (mood !== 'patrol' && mood !== 'down') {
        const choices = lines[mood];
        text ??= choices[this.variant++ % choices.length];
      }
    }
    if (text) g.bark = { text, until: ctx.time + b.bark };
  }

  investigate(ctx: SimContext, point: Point, strong: boolean, text?: string) {
    const g = this.state;
    if (ctx.world.level.targets && floorOf(point) < 0) return;
    if (this.staggerUntil || g.mood === 'down' || g.mood === 'alert') return;
    if (
      this.def.type === 'commander' &&
      ctx.alertLevel === 0 &&
      ctx.world.roomAt(point)?.id !== ctx.world.roomAt(this.def.spawn)?.id
    ) {
      this.resume(ctx);
      return;
    }
    this.change(ctx, 'investigate', text);
    this.goal = { ...point };
    this.strong = strong;
    this.started = ctx.time;
    this.estimate = distance(g.position, point) / (strong ? b.run : b.investigate) + b.inspect;
    this.until = 0;
  }

  private down(ctx: SimContext, dead: boolean) {
    const g = this.state;
    ctx.score(g.id, dead);
    if (dead) ctx.stats.kills++;
    else ctx.stats.knockouts++;
    this.change(ctx, 'down');
    g.tagged = false;
    g.dead = dead;
    g.crossing = undefined;
    g.staggered = false;
    delete g.bark;
    g.flashlightOn = false;
    g.suspicion = 0;
    this.until = dead ? Infinity : ctx.time + c.sleep;
    g.wakes = dead ? undefined : this.until;
    g.coughing = false;
    this.darts = this.staggerUntil = 0;
  }

  react(ctx: SimContext, event: Exclude<GuardStimulus, { kind: 'camera' }>) {
    const g = this.state;
    if (g.dead) return;
    if (event.kind === 'emp') {
      if (
        !this.staggerUntil &&
        g.mood !== 'down' &&
        g.mood !== 'alert' &&
        sameFloor(g.position, event.position) &&
        distance(g.position, event.position) <= event.radius
      )
        this.notice(ctx, event.position, 'Lights just died…');
      return;
    }
    if (event.guardId !== g.id) return;
    const method = event.kind === 'dart' ? 'dart' : event.method;
    if (method === 'dart' || method === 'pistol') {
      if (g.mood === 'down' && method === 'dart') return;
      if (ctx.time >= this.forgetAt) this.darts = 0;
      if (method === 'dart') this.forgetAt = ctx.time + c.dartMemory;
      const count = method === 'dart' ? ++this.darts : ++this.rounds;
      if (!event.head && g.mood !== 'down' && count < (g.heavy ? c.heavy : c.body)) {
        this.staggerUntil = 0;
        this.investigate(ctx, ctx.player.position, true, 'Hit! Find the shooter!');
        this.staggerUntil = ctx.time + c.stagger;
        g.staggered = true;
        g.aimingAt = undefined;
        return;
      }
    }
    this.down(ctx, method !== 'knuckles' && method !== 'dart');
  }

  private radio(ctx: SimContext, team: Guard[], point: Point) {
    for (const guard of team) {
      if (guard === this) continue;
      const d = distance(guard.state.position, this.state.position);
      const sameNet = guard.def.networkZone === this.def.networkZone && this.def.networkZone !== 'exterior';
      if (d <= b.radio || (sameNet && d <= 42)) guard.investigate(ctx, point, true);
    }
  }

  private incapacitated(ctx: SimContext) {
    const g = this.state;
    if (g.mood === 'down') {
      if (ctx.time + 1e-7 < this.until) return true;
      g.wakes = undefined;
      this.search(ctx);
      g.bark = { text: 'Ugh… who…?', until: ctx.time + b.bark };
      g.flashlightOn = this.def.equipment.includes('flashlight');
      return true;
    }
    if (ctx.world.obscured(g.position)) {
      if (!g.coughing) {
        this.search(ctx);
        g.bark = { text: '[coughing] Smoke!', until: ctx.time + c.smokeDuration };
      }
      g.coughing = true;
      g.flashlightOn = false;
      return true;
    }
    if (g.coughing) {
      g.coughing = false;
      delete g.bark;
      this.search(ctx);
    }
    g.staggered = ctx.time < this.staggerUntil;
    if (!g.staggered) this.staggerUntil = 0;
    return g.staggered;
  }

  private fight(ctx: SimContext, dt: number, team: Guard[]) {
    const g = this.state,
      p = ctx.player,
      d = distance(g.position, p.position);
    const angle = bearing(g.position, p.position);
    if (!this.visible || d > c.range) {
      g.aimingAt = undefined;
      if (ctx.time >= this.until) this.search(ctx);
      else if (this.move(ctx, dt, this.goal, b.run) === 'arrived') g.facing += dt;
      return;
    }
    this.face(angle, dt);
    if (sameFloor(g.position, p.position) && d <= b.catch) {
      g.aimingAt = undefined;
      if (ctx.time >= this.nextStrike) {
        this.nextStrike = ctx.time + c.meleeDelay;
        this.nextShot = this.nextStrike;
        if (ctx.damage(1, g.position, 'Struck down by ' + this.def.name) && !p.travel)
          p.position = ctx.world.moveCircle(
            p.position,
            { x: c.shove * Math.cos(angle), z: c.shove * Math.sin(angle) },
            p.radius,
            p.stance === 'prone',
          );
      }
      return;
    }
    if (ctx.time < this.nextShot) return;
    if (g.aimingAt === undefined) {
      if (
        team.filter((o) => o.state.aimingAt !== undefined || (o.state.fired && ctx.time - o.state.fired.at < 0.15))
          .length >= c.shooters
      )
        return;
      g.aimingAt = ctx.time;
      g.bark = { text: 'Freeze! Opening fire!', until: ctx.time + c.windup };
      return;
    }
    if (ctx.time - g.aimingAt < c.windup) return;
    g.aimingAt = undefined;
    this.nextShot = ctx.time + c.interval - c.windup;
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    const light = Math.max(
      ctx.lightAt(p.position),
      p.flashlight ? vision.personalLight : 0,
      g.flashlightOn && d <= vision.lampRange ? vision.lampLight : 0,
    );
    const hit = this.random / 4294967296 < hitChance(d, light, p.sprinting, p.stance !== 'stand');
    const miss = hit ? 0 : this.random & 1 ? 1 : -1;
    g.fired = {
      at: ctx.time,
      target: { ...p.position, x: p.position.x + miss * Math.sin(angle), z: p.position.z - miss * Math.cos(angle) },
    };
    if (hit) ctx.damage(1, g.position, 'Shot by ' + this.def.name);
  }

  private notice(ctx: SimContext, point: Point, text?: string) {
    this.change(ctx, 'suspicious', text);
    this.goal = { ...point };
    this.until = ctx.time + b.quiet;
  }

  private search(ctx: SimContext) {
    this.change(ctx, 'search');
    this.until = ctx.time + b.search;
    const origin = this.state.position;
    const room = ctx.world.roomAt(origin);
    const local: Point[] = [],
      other: Point[] = [];
    // Check several directions, shortening each ray to fit narrow rooms.
    for (let i = 0; i < 8; i++) {
      const a = this.state.facing + i * Math.PI * 0.75;
      for (let r = b.radius; r >= 1; r--) {
        const p = { floor: origin.floor, x: origin.x + r * Math.cos(a), z: origin.z + r * Math.sin(a) };
        if (!clearPath(ctx.world, origin, p)) continue;
        (ctx.world.roomAt(p) === room ? local : other).push(p);
        break;
      }
    }
    const exits = ctx.world.searchPoints
      .filter((p) => sameFloor(origin, p) && distance(origin, p) < 9 && ctx.world.isWalkable(p))
      .sort((a, b) => distance(origin, a) - distance(origin, b));
    this.checks = exits.slice(0, 2).concat(local, other).slice(0, 3);
  }

  private resume(ctx: SimContext) {
    this.change(ctx, 'returning');
    const { position } = this.state;
    const route = this.def.route;
    this.index = route.reduce((best, p, i) => (distance(position, p) < distance(position, route[best]) ? i : best), 0);
  }

  private sense(ctx: SimContext, dt: number, team: Guard[]) {
    const g = this.state;
    const eye = {
      position: g.position,
      height: vision.eyeHeight,
      facing: g.facing,
      fov: g.visionFov,
      range: g.mood === 'alert' ? (this.visible ? c.range : c.reacquire) : g.visionRange,
      flashlight: g.flashlightOn,
      alertness: g.mood === 'patrol' || g.mood === 'returning' ? 1 : vision.focused,
    };
    const q = ctx.prisoner;
    const escaped =
      q?.freed &&
      !q.rescued &&
      !ctx.world.obscured(g.position, q.position) &&
      inCone(eye, q.position) &&
      ctx.world.hasLineOfSight(g.position, q.position, { lowCoverBlocks: !q.following });
    if (escaped && !this.seesPrisoner) {
      ctx.raiseAlert(2, 'prisoner');
      this.investigate(ctx, q.position, true, 'The prisoner is out!');
      ctx.say('intercept', 'The prisoner is out. Seal the exits.');
      this.radio(ctx, team, q.position);
    }
    this.seesPrisoner = !!escaped;
    const sight = perceive(eye, ctx);
    if (ctx.world.level.targets && floorOf(ctx.player.position) < 0) {
      this.visible = false;
      g.suspicion = Math.max(0, g.suspicion - dt * vision.decay);
      return;
    }
    g.suspicion = Math.max(0, Math.min(1, g.suspicion + dt * (sight.visible ? sight.rate : -vision.decay)));
    if (g.suspicion >= 1 && g.mood !== 'alert') {
      ctx.stats.timesSpotted++;
      this.change(ctx, 'alert');
      ctx.raiseAlert(2, g.id);
      ctx.say('intercept', this.def.name + ' has visual. Close in.');
      this.radio(ctx, team, ctx.player.position);
    }
    if (g.mood === 'alert') {
      this.visible = sight.visible;
      if (sight.visible) {
        this.lastSeen = { position: { ...ctx.player.position }, floor: floorOf(ctx.player.position), at: ctx.time };
        this.goal = { ...ctx.player.position };
        this.until = ctx.time + b.lose;
      }
      return;
    }
    for (const other of ctx.guards) {
      if (other.mood !== 'down') this.bodies.delete(other.id);
      else if (
        !this.bodies.has(other.id) &&
        !ctx.world.obscured(g.position, other.position) &&
        inCone(eye, other.position) &&
        ctx.world.hasLineOfSight(g.position, other.position, { lowCoverBlocks: true })
      ) {
        this.bodies.add(other.id);
        ctx.raiseAlert(other.dead ? 2 : 1, other.dead ? 'fatality' : 'body');
        if (other.dead) {
          ctx.say('intercept', 'Man down. Seal the exits.');
          this.radio(ctx, team, other.position);
        }
        this.investigate(ctx, other.position, true, other.dead ? 'He’s dead. Seal the exits!' : 'Man down!');
        return;
      }
    }
    if (sight.visible && (sight.glare || g.suspicion >= b.notice || g.mood === 'suspicious')) {
      this.notice(ctx, ctx.player.position);
      return;
    }
    let heard;
    for (const sound of ctx.sounds) {
      if (sound.source !== 'guard' && (!heard || sound.intensity > heard.intensity) && audible(ctx, g.position, sound))
        heard = sound;
    }
    if (heard && heard.intensity >= b.loud && (heard.category === 'sprint' || heard.category === 'impact')) {
      this.investigate(ctx, heard.position, true);
      return;
    }
    if (g.mood === 'investigate' || g.mood === 'search') return;
    if (heard) {
      this.notice(ctx, heard.position);
      return;
    }
    for (const light of ctx.devices.lights) {
      if (
        !light.on &&
        light.sinceToggle <= dt &&
        sameFloor(light.def.position, g.position) &&
        distance(light.def.position, g.position) <= c.outageRange &&
        ctx.world.hasLineOfSight(g.position, light.def.position)
      ) {
        this.notice(ctx, light.def.position, 'Lights just died…');
        return;
      }
    }
    for (const { def, mode } of ctx.devices.cameras) {
      if (mode !== 'disabled') this.noticed.delete(def.id);
      else if (
        !this.noticed.has(def.id) &&
        distance(g.position, def.position) <= b.camera &&
        inCone(eye, def.position) &&
        ctx.world.hasLineOfSight(g.position, def.position)
      ) {
        this.noticed.add(def.id);
        this.notice(ctx, def.position, "Camera's dead…");
        break;
      }
    }
  }

  private face(angle: number, dt: number) {
    this.state.facing = turnToward(this.state.facing, angle, b.turn * dt);
  }

  private move(ctx: SimContext, dt: number, target: Point, speed: number): 'arrived' | 'moving' | 'blocked' {
    const g = this.state;
    if (this.def.type === 'heavy') speed *= 0.78;
    if (ctx.time < this.blockedUntil) return 'moving';
    if (sameFloor(g.position, target) && distance(g.position, target) < 0.001) return 'arrived';
    if (
      !this.path.length ||
      !this.destination ||
      !sameFloor(this.destination, target) ||
      distance(this.destination, target) > 0.35
    ) {
      const path = this.paths.find(ctx.world, g.position, target);
      if (path === undefined) return 'moving';
      if (!path) {
        if (this.blockedUntil) {
          this.blockedUntil = 0;
          return 'blocked';
        }
        return this.locked(ctx);
      }
      this.path = path;
      this.destination = { ...target };
      this.blockedUntil = 0;
    }
    const p = this.path[0];
    if (!sameFloor(g.position, p)) {
      if (!ctx.world.isWalkable(p)) return this.locked(ctx);
      g.crossing = { from: g.position, to: p, start: ctx.time, end: ctx.time + 1 };
      this.path.shift();
      return 'moving';
    }
    const d = distance(g.position, p);
    const step = Math.min(d, dt * speed);
    if (d > 0) {
      // The rig, debug cone and perception all read the same gaze direction.
      const scan = g.mood === 'patrol' ? b.scan * Math.sin((ctx.time * 2 * Math.PI) / b.scanPeriod + this.seed * 2) : 0;
      this.face(bearing(g.position, p) + scan, dt);
      const delta = { x: ((p.x - g.position.x) * step) / d, z: ((p.z - g.position.z) * step) / d };
      const next = ctx.world.moveCircle(g.position, delta, guardRadius);
      if (!ctx.world.isWalkable(next) || distance(next, p) >= d) return this.locked(ctx);
      g.speed = distance(next, g.position) / dt;
      g.position = next;
    }
    if (distance(g.position, p) < 0.001) this.path.shift();
    return this.path.length ? 'moving' : 'arrived';
  }

  private locked(ctx: SimContext) {
    this.path.length = 0;
    this.blockedUntil = ctx.time + b.blocked;
    this.state.bark = { text: "Locked. I'll go around.", until: ctx.time + b.bark };
    return 'moving' as const;
  }

  private advance() {
    const n = this.def.route.length;
    if (n < 2) return;
    if (!this.def.loop && (this.index + this.direction === n || this.index + this.direction < 0)) this.direction *= -1;
    this.index = (this.index + this.direction + n) % n;
  }

  update(ctx: SimContext, dt: number, team: Guard[]) {
    const g = this.state;
    g.speed = 0;
    if (g.bark && g.bark.until <= ctx.time) delete g.bark;
    if (g.crossing) {
      if (ctx.time < g.crossing.end) return;
      if (ctx.world.isWalkable(g.crossing.to)) g.position = { ...g.crossing.to };
      else this.path.length = 0;
      g.crossing = undefined;
    }
    if (this.incapacitated(ctx)) return;
    if (this.def.equipment.includes('flashlight'))
      g.flashlightOn = ctx.lightAt(g.position) < 0.82 || g.mood !== 'patrol';
    this.sense(ctx, dt, team);
    switch (g.mood) {
      case 'patrol':
      case 'returning': {
        const point = this.def.route[this.index];
        if (!point) return;
        if (this.wait > 0.000001) {
          if (point.look !== undefined) this.face(point.look, dt);
          this.wait -= dt;
          if (this.wait <= 0.000001) this.advance();
          return;
        }
        const result = this.move(ctx, dt, point, b.walk);
        if (result === 'moving') return;
        this.change(ctx, 'patrol');
        if (result === 'arrived' && point.wait) this.wait = point.wait;
        else this.advance();
        return;
      }
      case 'suspicious':
        this.face(bearing(g.position, this.goal), dt);
        if (ctx.time >= this.until) this.investigate(ctx, this.goal, false);
        return;
      case 'investigate':
        if (!this.until) {
          const result = this.move(ctx, dt, this.goal, this.strong ? b.run : b.investigate);
          if (result === 'blocked') this.resume(ctx);
          else if (result === 'arrived') this.until = ctx.time + b.inspect;
        } else if (ctx.time >= this.until) {
          if (this.strong) this.search(ctx);
          else this.resume(ctx);
        } else g.facing += (dt * 2 * Math.PI) / b.inspect;
        return;
      case 'search':
        if (ctx.time >= this.until) this.resume(ctx);
        else if (!this.checks.length) g.facing += dt;
        else if (this.move(ctx, dt, this.checks[0], b.investigate) !== 'moving') this.checks.shift();
        return;
      case 'alert':
        this.fight(ctx, dt, team);
    }
  }
}

export function createGuardSystem(level: LevelDefinition): GuardSystem {
  const paths = new Pathfinder(Math.max(...level.tiles.map((row) => row.length)), level.tiles.length);
  const team = level.guards.map((def, i) => new Guard(def, paths, i));
  return {
    threat: { phase: 'clear', remaining: 0 },
    lastKnown: null,
    guards: team.map((guard) => guard.state),
    update(dt, ctx) {
      paths.beginTick();
      for (const report of ctx.stimuli) {
        if (report.kind !== 'camera') {
          for (const guard of team) guard.react(ctx, report);
          continue;
        }
        let nearest: Guard | undefined;
        const score = (g: Guard) =>
          distance(g.state.position, report.position) +
          12 * Math.abs(floorOf(g.state.position) - floorOf(report.position)) +
          (ctx.world.interiorAt(g.state.position)?.id === ctx.world.interiorAt(report.position)?.id ? 0 : 16);
        for (const guard of team) {
          if (guard.state.mood === 'down' || guard.state.mood === 'alert') continue;
          if (!nearest || score(guard) < score(nearest)) nearest = guard;
        }
        nearest?.investigate(ctx, report.position, true);
      }
      let warning = false;
      for (const guard of team) {
        guard.update(ctx, dt, team);
        if (guard.state.mood === 'alert' && guard.state.bark) warning = true;
      }
      let rank = 0,
        remaining = 0;
      let latest: Guard['lastSeen'];
      for (const guard of team) {
        const mood = guard.state.mood;
        const priority =
          mood === 'alert' ? (guard.visible ? 3 : 2) : ['suspicious', 'investigate', 'search'].includes(mood) ? 1 : 0;
        if (!priority) continue;
        if (guard.lastSeen && (!latest || latest.at < guard.lastSeen.at)) latest = guard.lastSeen;
        if (priority > rank) {
          rank = priority;
          remaining = 0;
        }
        if (priority === rank) remaining = Math.max(remaining, guard.remaining(ctx.time));
      }
      this.threat = {
        phase: (['clear', 'caution', 'evasion', 'alert'] as const)[rank],
        remaining: Math.min(1, remaining),
      };
      this.lastKnown = rank === 3 ? null : (latest ?? null);
      // The desktop has one subtitle slot. Don't let a radio reply mask the alert.
      if (warning)
        for (const { state } of team) {
          if (state.mood !== 'alert' && state.bark) delete state.bark;
        }
    },
  };
}
