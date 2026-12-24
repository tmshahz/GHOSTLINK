import { floorOf, sameFloor, type Point } from '../level/types';
import type { Simulation } from '../sim/simulation';
import type { GuardState, PlayerState } from '../sim/types';
import type { ItemEffect } from '../items';
import { ClipPlayer, clipNames, type ClipMix } from './clips';

const environments = ['dock', 'grounds', 'house', 'warehouse', 'pumps', 'duct'];
const score = ['score-bed', 'score-pulse', 'score-pressure'];
const effectMix: Record<ItemEffect['kind'], { clip: string; gain: number; range: number }> = {
  dart: { clip: 'dart', gain: 0.48, range: 12 },
  shot: { clip: 'shot', gain: 0.72, range: 64 },
  throw: { clip: 'throw', gain: 0.49, range: 10 },
  emp: { clip: 'emp', gain: 0.62, range: 35 },
  blast: { clip: 'blast', gain: 0.92, range: 108 },
  sound: { clip: 'decoy', gain: 0.71, range: 25 },
  strike: { clip: 'strike', gain: 0.58, range: 10 },
  place: { clip: 'place', gain: 0.54, range: 10 },
};

interface GuardMotion {
  position: Point;
  stride: number;
  mood: GuardState['mood'];
  bark: GuardState['bark'];
}

function voiceTone(mood: GuardState['mood']) {
  if (mood === 'alert') return 'urgent';
  if (mood === 'suspicious') return 'question';
  if (mood === 'search' || mood === 'investigate') return 'search';
  return 'low';
}

export class EstateAudio {
  private player?: ClipPlayer;
  private readonly loops = new Map<string, GainNode>();
  private readonly motion = new Map<string, GuardMotion>();
  private readonly doors = new Map<string, boolean>();
  private readonly cameras = new Map<string, string>();
  private previousEffect = 0;
  private thunderAt = 14;
  private rumble?: AudioBuffer;

  // Filter a noise transient twice for a distant, rolling report.
  private thunder() {
    if (!this.player) return;
    const c = this.player.context;
    if (!this.rumble) {
      const buffer = c.createBuffer(1, Math.floor(c.sampleRate * 4), c.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 184,
        low = 0,
        bass = 0;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        low += (seed / 2147483648 - 1 - low) * 0.04;
        bass += (low - bass) * 0.022;
        const t = i / c.sampleRate;
        data[i] = bass * Math.min(1, t * 9) * Math.exp(-t * 1.1) * (2 + 0.9 * Math.cos(9 * t));
      }
      this.rumble = buffer;
    }
    const source = c.createBufferSource();
    source.buffer = this.rumble;
    source.connect(this.player.master);
    source.start();
    source.onended = () => source.disconnect();
  }
  private previousMix = '';
  private stepVariant = 0;
  private nextVoice = 0;
  private voicePriority = 0;
  private equipment: PlayerState['equipped'];
  private flashlight: boolean;
  private uplink = false;
  private travelling = false;
  private pickup: Simulation['lastPickup'] = null;
  private zones: number;
  private alert = 0;
  private muted = false;
  private mission: Simulation['mission']['status'] = 'briefing';

  constructor(private readonly sim: Simulation) {
    this.equipment = sim.player.equipped;
    this.flashlight = sim.player.flashlight;
    this.zones = sim.zones.size;
    for (const { def, locked } of sim.devices.doors) this.doors.set(def.id, locked);
    for (const { def, mode } of sim.devices.cameras) this.cameras.set(def.id, mode);
  }

  /** Call directly from a user gesture so the browser allows audio. */
  async enable() {
    try {
      this.player ??= new ClipPlayer();
      await this.player.resume();
      // Decode immediate feedback independently of the longer ambience and music files.
      void this.player
        .load(clipNames.filter((name) => !environments.includes(name) && !score.includes(name)))
        .catch((error: unknown) => console.warn('[ghostlink audio]', error));
      await this.player.load([...environments, ...score]);
      if (this.loops.size) return;
      const at = this.player.context.currentTime + 0.06;
      for (const name of [...environments, ...score]) {
        const loop = this.player.loop(name, at);
        if (loop) this.loops.set(name, loop);
      }
    } catch (error) {
      console.warn('[ghostlink audio]', error);
    }
  }

  volume = 0.8;
  private lastGain = -1;
  reset() {
    this.thunderAt = 14;
    this.previousEffect = this.nextVoice = 0;
    this.motion.clear();
    this.previousMix = '';
    this.alert = 0;
  }
  toggleMute() {
    this.muted = !this.muted;
    this.player?.mute(this.muted);
    if (!this.muted) void this.enable();
    return this.muted;
  }

  /** Read each fixed step, since lastSounds is replaced by the next one. */
  consumeStep(yaw: number) {
    if (!this.player) return;
    const { sim } = this;
    if (sim.player.marker?.at === sim.time && sim.player.marker.head)
      this.player.play('strike', { gain: 0.75, rate: 1.7 });
    if (sim.player.hit?.at === sim.time) this.play('strike', 0.88);
    for (const sound of sim.lastSounds) {
      if (sound.source === 'player' && (sound.category === 'footstep' || sound.category === 'sprint')) {
        const stance = sim.player.stance;
        const running = sound.category === 'sprint';
        if (stance === 'prone') this.play('cloth', 0.18);
        else
          this.footstep(sound.position, {
            gain: running ? 0.74 : stance === 'crouch' ? 0.26 : 0.51,
            rate: running ? 0.92 : stance === 'crouch' ? 1.08 : 1,
          });
      }
    }

    for (const effect of sim.items.effects) {
      if (effect.id <= this.previousEffect) continue;
      this.previousEffect = effect.id;
      const { clip, gain, range } = effectMix[effect.kind];
      this.at(clip, effect.from, gain, range, yaw);
    }

    let heard: { mix: ClipMix; mood: GuardState['mood']; index: number; priority: number } | undefined;
    for (let index = 0; index < sim.guards.guards.length; index++) {
      const guard = sim.guards.guards[index];
      if (guard.fired?.at === sim.time) this.at('shot', guard.position, 0.95, 55, yaw);
      if (guard.aimingAt === sim.time) this.at('place', guard.position, 1, 40, yaw);
      const previous = this.motion.get(guard.id);
      const state = {
        position: guard.position,
        stride: previous?.stride ?? (index % 4) * 0.16,
        mood: guard.mood,
        bark: guard.bark,
      };
      this.motion.set(guard.id, state);
      if (previous && (guard.mood === 'down' || !sameFloor(previous.position, guard.position))) state.stride = 0;
      if (previous && guard.mood !== 'down') {
        const moved = Math.hypot(guard.position.x - previous.position.x, guard.position.z - previous.position.z);
        if (moved < 1 && sameFloor(previous.position, guard.position)) state.stride += moved;
        const running = guard.speed >= 2.5;
        const stride = running ? 1.04 : 0.84;
        if (state.stride >= stride) {
          state.stride %= stride;
          const mix = this.position(guard.position, running ? 0.68 : 0.56, 16, yaw);
          if (mix) this.footstep(guard.position, { ...mix, rate: running ? 0.9 : 0.83 });
        }
      }
      if (guard.mood === 'down' && previous && previous.mood !== 'down') {
        this.at('drop', guard.position, 0.63, 15, yaw);
      }
      if (!guard.bark || guard.bark === previous?.bark || guard.bark.until <= sim.time) continue;
      const mix = this.position(guard.position, guard.mood === 'alert' ? 0.93 : 0.82, 22, yaw);
      if (!mix) continue;
      const priority = guard.mood === 'alert' ? 2 : 1;
      if (!heard || priority > heard.priority || (priority === heard.priority && mix.gain > heard.mix.gain)) {
        heard = { mix, mood: guard.mood, index, priority };
      }
    }
    const now = this.player.context.currentTime;
    if (heard && (heard.priority > this.voicePriority || now >= this.nextVoice)) {
      this.player.play(`voice-${voiceTone(heard.mood)}-${(heard.index % 2) + 1}`, heard.mix);
      this.nextVoice = now + 0.8;
      this.voicePriority = heard.priority;
    }
  }

  update(yaw: number) {
    if (!this.player) return;
    const { sim } = this;
    const gain = this.muted ? 0 : this.volume * (sim.paused ? 0.18 : 1);
    if (gain !== this.lastGain) {
      this.player.master.gain.setTargetAtTime(gain, this.player.context.currentTime, 0.035);
      this.lastGain = gain;
    }
    const p = sim.player;
    const status = sim.mission.status;
    if (sim.time >= this.thunderAt) {
      if (floorOf(p.position) >= 0) this.thunder();
      this.thunderAt += this.thunderAt % 37 === 14 ? 11 : 26;
    }
    if (this.mission !== status && status === 'complete') this.play('extract', 0.72);
    if (this.mission !== status && status === 'failed') this.play('warning', 0.59);
    this.mission = status;
    if (status === 'active') {
      if (this.equipment !== p.equipped && p.equipped) this.play('cloth', 0.29);
      if (this.flashlight !== p.flashlight) this.play('door', 0.16);
      if (p.travel && !this.travelling) this.play('cloth', 0.4);
      if (this.pickup !== sim.lastPickup && sim.lastPickup) this.play('pickup', 0.4);
      if (p.uplink && !this.uplink) this.play('uplink', 0.4);
      if (sim.zones.size > this.zones) this.play('success', 0.51);
      if (sim.alertLevel >= 2 && this.alert < 2) this.play('warning', 0.47);
      for (const { def, locked } of sim.devices.doors) {
        if (this.doors.get(def.id) !== locked) this.at('door', def.position, 0.67, 14, yaw);
        this.doors.set(def.id, locked);
      }
      for (const { def, mode } of sim.devices.cameras) {
        if (this.cameras.get(def.id) === mode) continue;
        this.cameras.set(def.id, mode);
        this.at(mode === 'online' ? 'uplink' : 'squelch', def.position, 0.38, 9, yaw);
      }
    }
    this.equipment = p.equipped;
    this.flashlight = p.flashlight;
    this.pickup = sim.lastPickup;
    this.uplink = p.uplink;
    this.travelling = !!p.travel;
    this.zones = sim.zones.size;
    this.alert = sim.alertLevel;

    if (!this.loops.size) return;
    const dungeon = floorOf(p.position) < 0;
    const environment = this.environment(p.position);
    const phase = sim.guards.threat.phase;
    const mix = [environment, status, phase, p.uplink, dungeon].join('/');
    if (mix === this.previousMix) return;
    this.previousMix = mix;
    const active = status === 'active';
    const level = phase === 'clear' ? 0 : phase === 'caution' ? 1 : 2;
    const duck = dungeon ? 0.28 : p.uplink ? 0.58 : 1;
    const now = this.player.context.currentTime;
    for (const name of environments) {
      const gain =
        status === 'briefing' && name === 'dock'
          ? 0.48
          : active && name === environment
            ? (name === 'dock' ? 0.6 : 0.42) * duck
            : 0;
      this.loops.get(name)?.gain.setTargetAtTime(gain, now, 0.45);
    }
    const layers = active && !dungeon ? [0.11, level >= 1 ? 0.24 : 0, level >= 2 ? 0.31 : 0] : [0, 0, 0];
    score.forEach((name, index) => {
      this.loops.get(name)?.gain.setTargetAtTime(layers[index] * duck, now, level >= 2 ? 0.26 : 0.8);
    });
  }

  private environment(position: Point) {
    const tile = this.sim.world.tileAt(position);
    if (tile.char === 'v') return 'duct';
    const building = this.sim.world.interiorAt(position)?.id;
    if (this.sim.world.isIndoor(position)) {
      if (building === 'warehouse' || building === 'pumps') return building;
      return 'house';
    }
    return this.sim.level.id === 'estate' && position.z >= 157 ? 'dock' : 'grounds';
  }

  private play(name: string, gain: number) {
    this.player?.play(name, { gain });
  }

  private at(name: string, point: Point, gain: number, range: number, yaw: number) {
    const mix = this.position(point, gain, range, yaw);
    if (mix) this.player?.play(name, mix);
  }

  private footstep(point: Point, mix: ClipMix) {
    const tile = this.sim.world.tileAt(point);
    const dock = this.sim.level.id === 'estate' && point.z >= 157 && tile.char === 'P';
    const surface = tile.char === 'b' || dock ? 'wood' : tile.surface === 'none' ? 'asphalt' : tile.surface;
    const variant = this.stepVariant++ % 3;
    this.player?.play(`step-${surface}-${variant + 1}`, { ...mix, rate: (mix.rate ?? 1) * (0.94 + variant * 0.055) });
  }

  private position(point: Point, gain: number, range: number, yaw: number): ClipMix | undefined {
    const listener = this.sim.player.position;
    const dx = point.x - listener.x;
    const dz = point.z - listener.z;
    const floors = Math.abs(floorOf(listener) - floorOf(point));
    const distance = Math.hypot(dx, dz, 3.2 * floors);
    if (distance >= range) return;
    if (distance < 0.65) return { gain };
    const blocked = floors > 0 || !this.sim.world.hasLineOfSight(listener, point);
    const pan = ((dz * Math.cos(yaw) - dx * Math.sin(yaw)) / Math.max(2, Math.hypot(dx, dz))) * 0.85;
    const volume = gain * (1 - distance / range) ** 1.65 * (blocked ? 0.47 : 1) * 0.68 ** floors;
    return {
      gain: volume,
      pan,
      cutoff: blocked ? 780 : 12000 - (6900 * distance) / range,
    };
  }
}
