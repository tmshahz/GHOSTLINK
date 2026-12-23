import * as THREE from 'three';
import { combat } from '../stealth/config';
import { elevation } from '../level/types';
import type { GuardState, PlayerState } from '../sim/types';
import { createCharacter, type CharacterKind, type HeldItem, type PoseName } from './models';

export class Actor {
  readonly rig;
  private pose?: PoseName;
  private since = 0;
  private held?: HeldItem;
  constructor(kind: CharacterKind) {
    this.rig = createCharacter(kind);
  }
  animate(name: PoseName, time: number, speed: number, item: HeldItem = 'none') {
    if (this.pose !== name) {
      this.pose = name;
      this.since = time;
    }
    if (this.held !== item) {
      this.held = item;
      this.rig.hold(item);
    }
    this.rig.pose(name, time - this.since, Math.min(1, speed));
  }
  player(p: PlayerState, time: number, escort = false) {
    const root = this.rig.root,
      speed = Math.hypot(p.velocity.x, p.velocity.z);
    const moving = speed > 0.05;
    root.position.set(p.position.x, elevation(p.position), p.position.z);
    root.rotation.y = -p.facing;
    if (p.travel) {
      const {
          link: { to, kind },
          start,
          duration,
        } = p.travel,
        t = THREE.MathUtils.smoothstep(time, start, start + duration);
      root.position.lerp(new THREE.Vector3(to.x, elevation(to), to.z), t);
      if (kind === 'window') root.position.y += Math.sin(t * Math.PI);
      this.animate(kind === 'stairs' ? 'walk' : 'climb', time, 1);
      return;
    }
    if (escort) {
      this.animate('hold-hand', time, speed / 3);
      return;
    }
    if (p.action) {
      this.animate(p.action.pose, time, 0, (p.equipped ?? 'none') as HeldItem);
      return;
    }
    const pose = p.uplink
      ? 'use-phone'
      : p.stance === 'prone'
        ? moving
          ? 'prone-crawl'
          : 'prone-idle'
        : p.stance === 'crouch'
          ? moving
            ? 'crouch-walk'
            : 'crouch-idle'
          : p.aiming
            ? p.equipped === 'binoculars'
              ? 'aim-binoculars'
              : 'aim-pistol'
            : moving
              ? p.sprinting
                ? 'run'
                : 'walk'
              : 'idle';
    this.animate(pose, time, speed / 5, p.uplink ? 'phone' : ((p.equipped ?? 'none') as HeldItem));
  }
  guard(g: GuardState, time: number) {
    this.rig.root.position.set(g.position.x, elevation(g.position), g.position.z);
    this.rig.root.rotation.y = -g.facing;
    this.rig.root.rotation.x = g.wakes && g.wakes - time < combat.stir ? Math.sin(time * 6) * 0.09 : 0;
    if (g.crossing) {
      const { to, start, end } = g.crossing;
      this.rig.root.position.lerp(
        new THREE.Vector3(to.x, elevation(to), to.z),
        THREE.MathUtils.smoothstep(time, start, end),
      );
    }
    this.animate(
      g.aimingAt !== undefined
        ? 'aim-pistol'
        : g.coughing
          ? 'stagger'
          : g.dead
            ? 'down-dead'
            : g.crossing
              ? 'climb'
              : g.staggered
                ? 'stagger'
                : g.mood === 'down'
                  ? 'down-unconscious'
                  : g.speed > 2.6
                    ? 'run'
                    : g.speed > 0.01
                      ? 'walk'
                      : 'idle',
      time,
      g.speed / 3.4,
      g.mood === 'down' ? 'none' : 'pistol',
    );
  }
}
