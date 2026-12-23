import type { Simulation } from '../sim/simulation';
import { parseQualityTier } from '../render/quality';
import type { Overlay } from './overlay';

const defaults = { brightness: 110, volume: 80, sensitivity: 100, invert: false, reduced: false };
export const settings = { ...defaults };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('ghost-options') ?? '{}'));
} catch {
  /* private browsing */
}
const $ = (id: string) => document.getElementById(id)!;
const qualityOverride = new URLSearchParams(location.search).has('quality');
const controls = [
  ['W A S D  /  Shift', 'Move  /  Sprint'],
  ['C  /  Z  /  F', 'Crouch  /  Prone  /  Torch'],
  ['E  /  Hold E', 'Interact  /  Copy evidence or escort'],
  ['Space', 'Door or stairs while escorting'],
  ['Right  /  Left click', 'Aim  /  Fire or throw'],
  ['T  /  H', 'Tag in sights  /  Hack nearby camera'],
  ['Wheel  /  Q  /  1–9', 'Change equipment'],
  ['G', 'Plant charge'],
  ['P  /  M  /  Esc', 'Phone  /  Mute  /  Pause'],
];
const home = 'Start mission',
  resume = 'Resume',
  restart = 'Restart mission',
  quit = 'Quit to title',
  link = 'Link phone',
  options = 'Options';
export class Menus {
  private screen = '';
  private root = $('menu');
  private choices = $('choices');
  private info = $('info');
  private selected = 0;
  private parent = 'Title';
  get open() {
    return !this.root.hidden;
  }
  constructor(
    private sim: Simulation,
    private overlay: Overlay,
    private command: (cmd: 'start' | 'pause' | 'resume' | 'restart' | 'quit' | 'apply') => void,
  ) {
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.open) {
          if (e.code === 'Escape' && !e.repeat) {
            if (overlay.fallbackVisible) void overlay.toggleFallback();
            else this.pause();
          }
          return;
        }
        if (!['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Enter', 'Space', 'Escape', 'KeyR'].includes(e.code))
          return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat && !e.code.startsWith('Arrow')) return;
        if (e.code === 'Escape') this.back();
        else if (e.code === 'KeyR' && this.screen === 'Debrief') this.command('restart');
        else if (e.code === 'ArrowUp' || e.code === 'ArrowDown')
          this.select(this.selected + (e.code === 'ArrowUp' ? -1 : 1));
        else if (e.code === 'Enter' || e.code === 'Space' || this.screen === options)
          this.buttons[this.selected]?.dispatchEvent(new MouseEvent('click', { shiftKey: e.code === 'ArrowLeft' }));
      },
      true,
    );
    this.show('Title');
  }
  private get buttons() {
    return Array.from(this.choices.querySelectorAll('button'));
  }
  private select(i: number) {
    const a = this.buttons;
    this.selected = (i + a.length) % a.length;
    a.forEach((b, j) => b.classList.toggle('selected', j === this.selected));
    a[this.selected]?.focus({ preventScroll: true });
    a[this.selected]?.scrollIntoView({ block: 'nearest' });
  }
  pause() {
    if (this.sim.mission.status !== 'active' || this.open) return;
    this.command('pause');
    this.show('Paused');
  }
  close() {
    this.root.hidden = true;
    this.overlay.hidePairing();
  }
  private back() {
    if (this.screen === 'Paused') this.command('resume');
    else if (this.screen !== this.parent) {
      if (this.screen === options) this.command('apply');
      this.show(this.parent);
    }
  }
  private row(label: string, action: (delta: number) => void, value?: string) {
    const button = document.createElement('button');
    button.textContent = label;
    if (value !== undefined) {
      const v = document.createElement('b');
      v.textContent = value;
      button.append(v);
    }
    button.onmousemove = () => {
      const i = this.buttons.indexOf(button);
      if (i !== this.selected) this.select(i);
    };
    button.onclick = (e) => action(e.shiftKey ? -1 : 1);
    button.onfocus = () => {
      const i = this.buttons.indexOf(button);
      if (i !== this.selected) this.select(i);
    };
    this.choices.append(button);
  }
  private configure() {
    this.row(
      'Graphics',
      (d) => {
        if (qualityOverride) return;
        const tiers = ['low', 'medium', 'high'];
        localStorage.setItem('ghost-quality', tiers[(tiers.indexOf(parseQualityTier()) + d + 3) % 3]);
        this.show(options, this.selected);
      },
      parseQualityTier() + (qualityOverride ? ' · URL' : ''),
    );
    const keys = Object.keys(defaults) as (keyof typeof defaults)[];
    keys.forEach((key, i) => {
      const val = settings[key];
      this.row(
        ['Brightness', 'Master volume', 'Mouse sensitivity', 'Invert look', 'Reduce flashing'][i],
        (d) => {
          if (key === 'invert' || key === 'reduced') settings[key] = !settings[key];
          else {
            const min = key === 'volume' ? 0 : key === 'brightness' ? 60 : 20,
              max = key === 'volume' ? 100 : 200;
            const n = settings[key] + 10 * d;
            settings[key] = n > max ? min : n < min ? max : n;
          }
          localStorage.setItem('ghost-options', JSON.stringify(settings));
          this.show(options, this.selected);
        },
        typeof val === 'number' ? val + '%' : val ? 'On' : 'Off',
      );
    });
    this.info.textContent = '← →   Adjust   /   Graphics apply on return';
  }
  show(page: string, index = 0) {
    this.root.hidden = false;
    const title = page === 'Title',
      end = page === 'Debrief',
      pause = page === 'Paused';
    if (title || end || pause) this.parent = page;
    this.screen = page;
    this.root.dataset.page = page;
    this.info.replaceChildren();
    this.choices.replaceChildren();
    $('pairing').hidden = page !== link;
    $('brand').toggleAttribute('hidden', !title);
    $('heading').textContent = title
      ? ''
      : end
        ? this.sim.mission.status === 'complete'
          ? 'Mission complete'
          : 'Mission failed'
        : page;
    $('heading').hidden = title;
    if (end) {
      const { stats, mission, score, time } = this.sim;
      this.info.textContent = [
        mission.reason ?? 'Evidence extracted',
        Math.floor(time / 60) + 'm ' + Math.floor(time % 60) + 's   /   ' + score + ' PTS',
        stats.knockouts + ' KO    ' + stats.kills + ' KILLS    ' + stats.timesSpotted + ' SIGHTINGS',
        ...(this.sim.operation
          ?.objectives()
          .filter((o) => o.optional)
          .map((o) => (o.done ? '✓ ' : '· ') + o.text) ?? []),
      ].join('\n');
      this.row(restart, () => this.command('restart'));
      this.row(quit, () => this.command('quit'));
    } else if (title || pause) {
      this.row(title ? home : resume, () => this.command(title ? 'start' : 'resume'));
      for (const name of [title ? link : 'Objectives', options, 'Controls', ...(pause ? [restart, quit] : [])])
        this.row(name, () => this.show(name));
    } else {
      if (page === options) this.configure();
      if (page === 'Controls')
        for (const [key, desc] of controls) {
          const line = document.createElement('div');
          const k = document.createElement('strong');
          k.textContent = key;
          line.append(k, desc);
          this.info.append(line);
        }
      if (page === 'Objectives')
        this.info.textContent =
          this.sim.operation
            ?.objectives()
            .map((o) => (o.done ? '✓ ' : o.optional ? '◇ ' : '◆ ') + o.text)
            .join('\n\n') ?? this.sim.objective;
      if (page === restart || page === quit) this.info.textContent = 'Current mission progress will be lost.';
      this.row('Back', () => this.back());
      if (page === restart || page === quit)
        this.row('Confirm', () => this.command(page === restart ? 'restart' : 'quit'));
    }
    this.select(index);
  }
}
