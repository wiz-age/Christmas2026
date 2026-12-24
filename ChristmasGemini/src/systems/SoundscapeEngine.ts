import * as THREE from 'three';
import { LANDMARKS } from '../config/sceneConfig';

/**
 * 100% Web Audio API procedural soundscape:
 * - Arctic wind ambiance (modulated bandpass pink noise)
 * - Crackling outdoor fireplace (distance-attenuated rumble + random wood pops)
 * - Footstep snow crunch triggered in sync with player strides
 * - Gentle Christmas celesta / sleigh-bell music box near the Christmas tree
 */
export class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private chimeGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private isMuted = false;
  private isStarted = false;
  private crackleTimer = 0;
  private chimeTimer = 0;
  private melodyIndex = 0;

  // Calm festive music-box motif (We Wish You / Nordic wintry bell phrasing in Hz)
  private readonly melodyNotes = [
    587.33, // D5
    783.99, // G5
    783.99, // G5
    880.0,  // A5
    783.99, // G5
    739.99, // F#5
    659.25, // E5
    659.25, // E5
    659.25, // E5
    880.0,  // A5
    880.0,  // A5
    987.77, // B5
    880.0,  // A5
    783.99, // G5
    739.99, // F#5
    587.33, // D5
  ];

  public unlock(): void {
    if (this.isStarted) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : 0.72, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);

    this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 3.0);
    this.setupArcticWind();
    this.setupFireplaceBed();

    this.chimeGain = this.ctx.createGain();
    this.chimeGain.gain.setValueAtTime(0.14, this.ctx.currentTime);
    this.chimeGain.connect(this.masterGain);

    this.isStarted = true;
  }

  public get muted(): boolean {
    return this.isMuted;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : 0.72, now, 0.08);
    }
    return this.isMuted;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private setupArcticWind(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.8;

    // Gentle LFO sweeps the wind frequency slowly
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 135;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.22;

    src.connect(filter);
    filter.connect(windGain);
    windGain.connect(this.masterGain);
    src.start();
  }

  private setupFireplaceBed(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 210;

    this.fireGain = this.ctx.createGain();
    this.fireGain.gain.value = 0.22;

    src.connect(lowpass);
    lowpass.connect(this.fireGain);
    this.fireGain.connect(this.masterGain);
    src.start();
  }

  private triggerWoodCrackle(intensity: number): void {
    if (!this.ctx || !this.fireGain || !this.noiseBuffer || this.isMuted) return;
    if (intensity < 0.05) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400 + Math.random() * 2600;
    bp.Q.value = 4.5 + Math.random() * 3.5;

    const env = this.ctx.createGain();
    const peak = (0.18 + Math.random() * 0.26) * intensity;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.035 + Math.random() * 0.045);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.fireGain);

    src.start(now, Math.random() * 2.0, 0.1);
  }

  private triggerMusicBoxBell(freq: number): void {
    if (!this.ctx || !this.chimeGain || this.isMuted) return;

    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.18;

    osc1.connect(env);
    osc2.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.chimeGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.95);
    osc2.stop(now + 1.95);
  }

  /**
   * Tactile packed-snow crunch sound synced to every player step.
   */
  public playStepCrunch(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.isMuted) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1050 + Math.random() * 480, now);
    hp.frequency.exponentialRampToValueAtTime(1850 + Math.random() * 500, now + 0.09);
    hp.Q.value = 1.6;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.018);
    env.gain.exponentialRampToValueAtTime(0.08, now + 0.075);
    env.gain.linearRampToValueAtTime(0.19, now + 0.105);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(hp);
    hp.connect(env);
    env.connect(this.masterGain);

    src.start(now, Math.random() * 2.1, 0.22);
  }

  public update(delta: number, listenerPos: THREE.Vector3): void {
    if (!this.isStarted || !this.ctx || this.ctx.state !== 'running') return;

    // 1. Spatial attenuation for fireplace crackle
    const fireDist = Math.hypot(
      listenerPos.x - LANDMARKS.fireplace.x,
      listenerPos.z - LANDMARKS.fireplace.z
    );
    const fireProximity = Math.max(0.08, 1.0 - Math.min(fireDist / 16.0, 1.0));
    if (this.fireGain) {
      this.fireGain.gain.setTargetAtTime(0.06 + fireProximity * 0.45, this.ctx.currentTime, 0.12);
    }

    this.crackleTimer -= delta;
    if (this.crackleTimer <= 0) {
      this.crackleTimer = 0.09 + Math.random() * 0.34;
      this.triggerWoodCrackle(fireProximity);
    }

    // 2. Spatial attenuation for Christmas tree celesta music box
    const treeDist = Math.hypot(
      listenerPos.x - LANDMARKS.tree.x,
      listenerPos.z - LANDMARKS.tree.z
    );
    const treeProximity = Math.max(0.18, 1.0 - Math.min(treeDist / 18.0, 1.0));
    if (this.chimeGain) {
      this.chimeGain.gain.setTargetAtTime(0.05 + treeProximity * 0.16, this.ctx.currentTime, 0.15);
    }

    this.chimeTimer -= delta;
    if (this.chimeTimer <= 0) {
      const note = this.melodyNotes[this.melodyIndex % this.melodyNotes.length];
      this.melodyIndex++;
      // Slight gentle pause at phrase ends
      const isPhraseEnd = this.melodyIndex % 8 === 0;
      this.chimeTimer = isPhraseEnd ? 1.55 : 0.68;
      this.triggerMusicBoxBell(note);
    }
  }
}
