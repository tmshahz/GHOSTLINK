const urls = import.meta.glob<string>('./clips/*.mp3', { eager: true, query: '?url&no-inline', import: 'default' });
export const clipNames = Object.keys(urls).map((path) => path.slice('./clips/'.length, -'.mp3'.length));

export interface ClipMix {
  gain: number;
  pan?: number;
  cutoff?: number;
  rate?: number;
}

export class ClipPlayer {
  readonly context = new AudioContext();
  readonly master = this.context.createGain();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loads = new Map<string, Promise<void>>();
  private playing = 0;

  constructor() {
    const compressor = this.context.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.ratio.value = 6;
    this.master.connect(compressor).connect(this.context.destination);
  }

  async resume() {
    if (this.context.state !== 'running') await this.context.resume();
  }

  mute(muted: boolean) {
    this.master.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.025);
  }

  async load(names: readonly string[]) {
    await Promise.all(names.map((name) => {
      let load = this.loads.get(name);
      if (!load) {
        load = this.loadClip(name).finally(() => this.loads.delete(name));
        this.loads.set(name, load);
      }
      return load;
    }));
  }

  private async loadClip(name: string) {
    if (this.buffers.has(name)) return;
    const url = urls[`./clips/${name}.mp3`];
    if (!url) throw new Error(`Missing audio clip ${name}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${name} (${response.status})`);
    const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
    this.buffers.set(name, buffer);
  }

  loop(name: string, at: number): GainNode | undefined {
    const buffer = this.buffers.get(name);
    if (!buffer) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(this.master);
    source.start(at);
    return gain;
  }

  play(name: string, mix: ClipMix, delay = 0) {
    const buffer = this.buffers.get(name);
    if (!buffer || this.context.state !== 'running' || mix.gain <= 0 || this.playing >= 24) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = mix.rate ?? 1;
    gain.gain.value = mix.gain;
    let tail: AudioNode = source;
    const nodes: AudioNode[] = [source, gain];
    if (mix.cutoff !== undefined) {
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mix.cutoff;
      filter.Q.value = 0.4;
      tail = tail.connect(filter);
      nodes.push(filter);
    }
    if (mix.pan) {
      const pan = this.context.createStereoPanner();
      pan.pan.value = mix.pan;
      tail = tail.connect(pan);
      nodes.push(pan);
    }
    tail.connect(gain).connect(this.master);
    this.playing++;
    source.onended = () => {
      this.playing--;
      for (const node of nodes) node.disconnect();
    };
    source.start(this.context.currentTime + delay);
  }
}
