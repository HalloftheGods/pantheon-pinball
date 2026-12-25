export interface Voice {
  freq: number;
  to?: number;
  type?: OscillatorType;
  at?: number;
  dur: number;
  gain: number;
  pan?: number;
  cutoff?: number;
}

export interface Hiss {
  at?: number;
  dur: number;
  gain: number;
  from: number;
  to: number;
  q?: number;
  pan?: number;
  type?: BiquadFilterType;
}

/** A tiny synthesiser on WebAudio. Two buses (effects and music) share a reverb and a limiter. */
export class Synth {
  readonly ctx: AudioContext;
  readonly sfx: GainNode;
  readonly music: GainNode;
  private readonly noise: AudioBuffer;

  constructor() {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    limiter.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.music = ctx.createGain();
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    const hall = ctx.createConvolver();
    hall.buffer = this.makeHall(1.6);
    this.sfx.connect(limiter);
    this.music.connect(limiter);
    this.sfx.connect(wet);
    this.music.connect(wet);
    wet.connect(hall);
    hall.connect(limiter);
    this.noise = this.makeNoise(1);
  }

  private makeNoise(seconds: number): AudioBuffer {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private makeHall(seconds: number): AudioBuffer {
    const { sampleRate } = this.ctx;
    const buffer = this.ctx.createBuffer(2, sampleRate * seconds, sampleRate);
    [0, 1].forEach((channel) => {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    });
    return buffer;
  }

  private route(pan: number, bus: GainNode): AudioNode {
    if (!pan) return bus;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    panner.connect(bus);
    return panner;
  }

  tone(v: Voice, bus: GainNode = this.sfx, when = this.ctx.currentTime): void {
    const start = when + (v.at ?? 0);
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = v.type ?? 'square';
    osc.frequency.setValueAtTime(v.freq, start);
    if (v.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, v.to), start + v.dur);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(v.gain, start + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, start + v.dur);
    let node: AudioNode = osc;
    if (v.cutoff) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = v.cutoff;
      node = osc.connect(filter);
    }
    node.connect(env).connect(this.route(v.pan ?? 0, bus));
    osc.start(start);
    osc.stop(start + v.dur + 0.03);
  }

  hiss(h: Hiss, bus: GainNode = this.sfx, when = this.ctx.currentTime): void {
    const start = when + (h.at ?? 0);
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = h.type ?? 'bandpass';
    filter.Q.value = h.q ?? 1;
    filter.frequency.setValueAtTime(h.from, start);
    filter.frequency.exponentialRampToValueAtTime(h.to, start + h.dur);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(h.gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + h.dur);
    source.connect(filter).connect(env).connect(this.route(h.pan ?? 0, bus));
    source.start(start, Math.random() * 0.5);
    source.stop(start + h.dur + 0.03);
  }
}
