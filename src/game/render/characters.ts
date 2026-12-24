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
        link: { from, to, kind },
        start,
        duration,
      } = p.travel;
      const progress = THREE.MathUtils.clamp((time - start) / duration, 0, 1);
      const stage = (a: number, b: number) => THREE.MathUtils.smoothstep(progress, a, b);
      root.position.lerp(new THREE.Vector3(from.x, elevation(from), from.z), stage(0, 0.19));
      const origin = root.position.clone();
      const rise = elevation(to) - elevation(from);
      let advance = stage(0.16, 0.92),
        lift = rise * advance;
      let pose: PoseName = 'walk';
      if (kind === 'window') {
        pose = progress < 0.2 ? 'walk' : progress < 0.76 ? 'climb' : 'crouch-idle';
        advance = 0.19 * stage(0.12, 0.32) + 0.64 * stage(0.29, 0.7) + 0.17 * stage(0.68, 0.98);
        lift = 0.95 * (stage(0.19, 0.42) - stage(0.62, 0.9));
      } else if (kind === 'drain') {
        pose = 'prone-crawl';
        lift = rise * stage(0.25, 0.87);
      } else if (kind === 'climb' || kind === 'ladder' || kind === 'drop') {
        pose = progress < 0.15 ? 'walk' : progress < 0.86 ? 'climb' : 'crouch-idle';
        const down = rise < 0;
        const pull = down ? 1 - progress : progress;
        const push = THREE.MathUtils.smoothstep(pull, 0.61, 0.94);
        if (kind !== 'ladder') advance = down ? 1 - push : push;
        lift = rise * stage(down ? 0.18 : 0.2, down ? 0.86 : 0.81) + 0.17 * Math.sin(push * Math.PI);
      }
      root.position.x = THREE.MathUtils.lerp(origin.x, to.x, advance);
      root.position.z = THREE.MathUtils.lerp(origin.z, to.z, advance);
      root.position.y = origin.y + lift;
      this.animate(pose, time, 1);
      const j = this.rig.joints;
      if (pose === 'climb') {
        const phase = (progress - 0.18) * Math.PI * 6;
        for (const side of [-1, 1]) {
          const arm = side < 0 ? j.armL : j.armR,
            leg = side < 0 ? j.legL : j.legR;
          const reach = side * Math.sin(phase);
          if (kind === 'window') {
            arm.rotation.z = 0.46 + 1.25 * stage(0.18, 0.4) - 1.32 * stage(0.42, 0.62);
            leg.rotation.z = 1.52 + side * 0.33;
          } else {
            arm.rotation.z = 2.07 + 0.5 * reach;
            arm.rotation.x = side * 0.26;
            leg.rotation.z = 0.85 - 0.51 * reach;
          }
        }
      }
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
