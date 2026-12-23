import * as T from 'three';
import type { Simulation } from '../sim/simulation';
import { elevation } from '../level/types';
import { combat } from '../stealth/config';
import { softBlobTexture } from './materials';
import { Actor } from './characters';

function badge(word: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.font = 'bold 48px monospace';
  g.textAlign = 'center';
  g.lineWidth = 6;
  g.strokeText(word, 64, 49);
  g.fillStyle = color;
  g.fillText(word, 64, 49);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.SpriteMaterial({ map, depthWrite: false, toneMapped: false });
}

export class Signals {
  readonly root = new T.Group();
  private ghost = new Actor('operative');
  private warning = badge('!', '#ff514a');
  private sleep = badge('Zzz', '#c9dfdc');
  private waking = badge('Z…', '#ffb254');
  private labels: T.Sprite[] = [];
  private puffs: T.Sprite[] = [];
  constructor(private sim: Simulation) {
    const outline = new T.MeshBasicMaterial({
      color: 0xa7d5dd,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      side: T.BackSide,
    });
    this.ghost.rig.root.traverse((o) => {
      if (o instanceof T.Mesh) o.material = outline;
    });
    this.ghost.animate('idle', 0, 0);
    this.root.add(this.ghost.rig.root);
    this.labels = sim.guards.guards.map(() => {
      const label = new T.Sprite(this.warning);
      this.root.add(label);
      return label;
    });
  }
  update(feed: boolean) {
    const { guards, time, world, player } = this.sim;
    const fix = guards.lastKnown,
      ghost = this.ghost.rig.root;
    ghost.visible = !!fix && !feed;
    if (fix) ghost.position.set(fix.position.x, elevation({ ...fix.position, floor: fix.floor }), fix.position.z);
    guards.guards.forEach((g, i) => {
      const sprite = this.labels[i],
        stir = g.wakes !== undefined && g.wakes - time < combat.stir;
      sprite.visible =
        !feed && (g.aimingAt !== undefined || g.wakes !== undefined) && !world.obscured(player.position, g.position);
      if (!sprite.visible) return;
      sprite.material = g.wakes ? (stir ? this.waking : this.sleep) : this.warning;
      sprite.position.set(
        g.position.x,
        elevation(g.position) + (g.wakes ? 0.8 : 2.2) + (stir ? 0.09 * Math.sin(time * 8) : 0),
        g.position.z,
      );
      sprite.scale.set(1, 0.5, 1);
    });
    let n = 0;
    for (const { centre: p, until, radius } of world.smoke) {
      const age = combat.smokeDuration - (until - time);
      const light = this.sim.lightAt(p);
      for (let i = 0; i < 26; i++, n++) {
        if (!this.puffs[n]) {
          const s = new T.Sprite(
            new T.SpriteMaterial({ map: softBlobTexture(), transparent: true, depthWrite: false }),
          );
          this.root.add(s);
          this.puffs.push(s);
        }
        const s = this.puffs[n],
          a = i * 2.4 + age * 0.18,
          d = radius * 0.72 * Math.sqrt(i / 26);
        const x = p.x + d * Math.cos(a),
          z = p.z + d * Math.sin(a);
        s.visible = world.hasLineOfSight(p, { ...p, x, z });
        s.position.set(x, elevation(p) + 1 + 0.7 * Math.sin(i * 17 + age), z);
        s.scale.setScalar(4.7 + 0.5 * Math.sin(i + age));
        s.material.opacity = 0.88 * Math.min(1, age * 6, (until - time) * 2);
        const torch =
          player.flashlight &&
          Math.cos(Math.atan2(z - player.position.z, x - player.position.x) - player.facing) > 0.91 &&
          Math.hypot(x - player.position.x, z - player.position.z) < 12;
        s.material.color
          .setRGB(0.09 + light * 0.55, 0.13 + light * 0.42, 0.17 + light * 0.29)
          .multiplyScalar(torch ? 2.5 : 1);
      }
    }
    for (; n < this.puffs.length; n++) this.puffs[n].visible = false;
  }
}
