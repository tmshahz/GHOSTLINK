import type { Simulation } from '../sim/simulation';
import type { ItemKind } from '../../shared/events';
const icons: Record<ItemKind, string> = {
  'tranq-pistol': 'M2 10H24V17H15L11 29H4L8 17H2ZM24 11H39V15H24M13 17V21H19V17',
  pistol: 'M3 9H34V16H16L12 29H4L8 16H3ZM16 16V21H23V16M8 9V14M12 9V14',
  binoculars:
    'M3 24L8 7H16L18 24M22 24L24 7H32L37 24M16 13H24M3 24a7.5 6 0 1 0 15 0a7.5 6 0 1 0-15 0M22 24a7.5 6 0 1 0 15 0a7.5 6 0 1 0-15 0',
  smoke: 'M13 11H27V30H13ZM16 11V6H25L32 13M14 18H26M14 22H26M10 10Q4 7 11 2',
  c4: 'M4 9H36V27H4ZM10 9V27M30 9V27M16 16H24V22H16ZM19 16Q10 0 25 6V10',
  emp: 'M10 10H30V29H10ZM23 9L16 20H23L19 27M4 8Q0 17 5 23M36 8Q40 17 35 23',
  'noise-maker': 'M13 9H24V29H13ZM16 9V4H22V9M28 12Q35 16 28 21M33 8Q44 16 33 25',
  knife: 'M2 16H15V21H2ZM15 11V25M15 14H38Q31 22 15 21',
  knuckles: 'M3 10H37V22L29 27H11L3 22ZM8 14V20M16 14V20M24 14V20M32 14V20',
  medkit: 'M16 5H24V13H32V21H24V29H16V21H8V13H16Z',
  'tranq-darts': 'M4 12H35M4 18H35M4 24H35',
  'pistol-ammo': 'M8 26V8H15V26ZM23 26V8H30V26Z',
  'night-vision': 'M4 12H17V26H4ZM23 12H36V26H23ZM17 17H23M1 15H4M36 15H39M8 16H13V22H8ZM27 16H32V22H27Z',
  thermal: 'M4 10H36V26H24L20 21L16 26H4ZM1 15H4M36 15H39M20 12Q15 17 20 18Q25 17 20 12',
};
const $ = (id: string) => document.getElementById(id)!;
export class Hud {
  private phase = 'clear';
  private clearAt = -10;
  private hp = 0;
  private healthUntil = 0;
  private kit = '';
  private kitUntil = 0;
  private objective = '';
  private objectiveUntil = 0;
  private points = 0;
  private earned = 0;
  private earnedUntil = 0;
  update(sim: Simulation, yaw: number, scroll: number) {
    const {
      time: t,
      score,
      player: p,
      guards: { threat },
    } = sim;
    const ring = $('ring');
    if (this.phase !== threat.phase) {
      this.phase = threat.phase;
      this.clearAt = t;
      ring.dataset.phase = this.phase;
      $('phase').textContent = this.phase;
    }
    ring.classList.toggle('on', this.phase !== 'clear' || t - this.clearAt < 1.8);
    $('arc').style.strokeDashoffset = String(100 * (1 - threat.remaining));
    if (this.hp !== p.health) {
      this.hp = p.health;
      this.healthUntil = t + 3;
      $('health').innerHTML = Array.from(
        { length: p.maxHealth },
        (_, i) => '<i class="' + (i < p.health ? 'full' : '') + '"></i>',
      ).join('');
      $('health').classList.toggle('critical', p.health <= 2);
    }
    const health = t < this.healthUntil || p.health <= 2;
    $('health').classList.toggle('on', health);
    const list = p.inventory,
      i = list.findIndex((a) => a.kind === p.equipped),
      current = list[i];
    const key = [p.equipped, current?.count, list.length].join('/');
    if (key !== this.kit || scroll) {
      this.kit = key;
      this.kitUntil = t + 2;
      const wheel = $('wheel');
      wheel.innerHTML =
        (current
          ? [-1, 0, 1]
              .map((offset) => {
                const item = list[(i + offset + list.length) % list.length];
                return '<svg viewBox="0 0 40 34"><path d="' + icons[item.kind] + '"/></svg>';
              })
              .join('')
          : '') +
        '<span>' +
        (current ? current.name + '<b> / ' + current.count + '</b>' : 'Hands free') +
        '</span>';
      wheel.animate([{ transform: 'translateY(' + (scroll < 0 ? -14 : 14) + 'px)' }, { transform: 'none' }], {
        duration: 170,
      });
    }
    $('wheel').classList.toggle('on', t < this.kitUntil);
    if (this.points !== score) {
      this.earned = score - this.points;
      this.points = score;
      this.earnedUntil = t + 2;
    }
    if (this.objective !== sim.objective) {
      this.objective = sim.objective;
      this.objectiveUntil = t + 5;
    }
    const objective = $('objective');
    objective.classList.toggle('on', health || t < Math.max(this.kitUntil, this.objectiveUntil, this.earnedUntil));
    const label = this.objective + '   /   ' + score + ' PTS' + (t < this.earnedUntil ? '   +' + this.earned : '');
    if (objective.textContent !== label) objective.textContent = label;
    const edge = $('edge');
    if (p.hit) {
      const a = Math.atan2(p.hit.from.z - p.position.z, p.hit.from.x - p.position.x) - yaw;
      edge.style.transform = 'rotate(' + a + 'rad)';
    }
    edge.style.opacity = String(p.hit ? Math.max(0, 1 - (t - p.hit.at) * 1.6) : 0);
    const reticle = $('reticle');
    const hit = p.marker && t - p.marker.at < 0.32;
    reticle.hidden = !hit && !p.aiming;
    reticle.textContent = hit ? (p.marker?.head ? '◎' : '×') : '·';
    reticle.classList.toggle('head', !!hit && !!p.marker?.head);
  }
}
