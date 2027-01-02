/**
 * Procedural Web Audio sound engine for CHEESE ESCAPE.
 * Zero external audio assets required; unlocks cleanly on first user gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmMode: 'off' | 'outbound' | 'return' | 'tension' = 'off';
  private muted = false;
  private lastHeartbeatAt = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.25,
    delay = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playNoiseBurst(duration: number, filterFreq: number, gainPeak = 0.14): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  public playLaneShift(): void {
    this.playTone(260, 420, 0.085, 'sine', 0.12);
  }

  public playJump(): void {
    this.playTone(260, 590, 0.16, 'triangle', 0.22);
    this.playTone(420, 760, 0.1, 'sine', 0.1, 0.04);
  }

  public playSpring(): void {
    this.playTone(190, 780, 0.28, 'triangle', 0.28);
    this.playTone(380, 1080, 0.22, 'sine', 0.16, 0.05);
    this.playTone(540, 1280, 0.18, 'sine', 0.12, 0.1);
  }

  public playBump(): void {
    this.playTone(160, 64, 0.19, 'sawtooth', 0.22);
    this.playNoiseBurst(0.14, 340, 0.18);
  }

  public playCheeseSplash(): void {
    this.playNoiseBurst(0.18, 620, 0.12);
    this.playTone(210, 150, 0.16, 'sine', 0.14);
  }

  public playFirework(): void {
    this.playTone(135, 42, 0.34, 'sine', 0.14);
    this.playNoiseBurst(0.32, 1650 + Math.random() * 900, 0.09);
  }

  public playFanGust(): void {
    this.playNoiseBurst(0.22, 1100, 0.08);
  }

  public playSpeedBoost(): void {
    this.playTone(320, 960, 0.22, 'sawtooth', 0.14, 0);
    this.playTone(540, 1260, 0.18, 'triangle', 0.18, 0.04);
    this.playNoiseBurst(0.16, 1800, 0.08);
  }

  public playTurboCheese(): void {
    this.playTone(660, 880, 0.12, 'triangle', 0.18, 0);
    this.playTone(990, 1320, 0.16, 'sine', 0.18, 0.055);
  }

  public playGoldenCollect(): void {
    // Bright shimmering golden chime arpeggio
    const notes = [880, 1174.66, 1396.91, 1760];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.28, 'sine', 0.2, idx * 0.055);
      this.playTone(n * 0.5, n * 0.5, 0.22, 'triangle', 0.1, idx * 0.055);
    });
  }

  public playSlowTrap(): void {
    this.playTone(280, 105, 0.28, 'sawtooth', 0.18, 0);
    this.playTone(190, 82, 0.26, 'triangle', 0.16, 0.05);
    this.playNoiseBurst(0.18, 420, 0.12);
  }

  public playEquipPop(): void {
    this.playTone(460, 740, 0.09, 'sine', 0.18, 0);
    this.playTone(680, 980, 0.11, 'triangle', 0.12, 0.045);
  }

  public playGachaCrank(): void {
    // Crisp mechanical gachapon ratchet clicks
    const times = [0, 0.14, 0.28, 0.44, 0.62, 0.82];
    times.forEach((t, i) => {
      this.playTone(240 + i * 28, 180 + i * 22, 0.055, 'square', 0.11, t);
    });
  }

  public playGachaDrop(): void {
    // Capsule clunk & plastic bounce down the chute
    this.playTone(210, 92, 0.12, 'triangle', 0.22, 0);
    this.playTone(320, 180, 0.08, 'sine', 0.14, 0.18);
    this.playTone(280, 150, 0.07, 'sine', 0.09, 0.30);
  }

  public playGachaReveal(rarity: 'N' | 'R' | 'SR' | 'SSR'): void {
    if (rarity === 'SSR') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
      notes.forEach((n, idx) => {
        this.playTone(n, n * 1.01, 0.42, 'triangle', 0.22, idx * 0.065);
        this.playTone(n * 0.5, n * 0.5, 0.35, 'sine', 0.1, idx * 0.065);
      });
    } else if (rarity === 'SR') {
      const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
      notes.forEach((n, idx) => {
        this.playTone(n, n, 0.32, 'triangle', 0.2, idx * 0.07);
      });
    } else if (rarity === 'R') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.playTone(n, n, 0.24, 'triangle', 0.18, idx * 0.06);
      });
    } else {
      this.playTone(440, 554.37, 0.14, 'triangle', 0.16, 0);
      this.playTone(554.37, 659.25, 0.2, 'sine', 0.16, 0.08);
    }
  }

  public playCountdown(go: boolean): void {
    if (go) {
      this.playTone(523.25, 523.25, 0.12, 'triangle', 0.25, 0);
      this.playTone(659.25, 659.25, 0.12, 'triangle', 0.25, 0.07);
      this.playTone(1046.5, 1046.5, 0.36, 'triangle', 0.3, 0.14);
    } else {
      this.playTone(440, 440, 0.16, 'sine', 0.2);
    }
  }

  public playCheesePickup(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.24, 'triangle', 0.22, idx * 0.065);
    });
  }

  public playCatAppear(): void {
    // Ominous low black cat growl + yowl boom
    this.playTone(110, 44, 0.78, 'sawtooth', 0.32);
    this.playTone(580, 820, 0.2, 'sawtooth', 0.16, 0.06);
    this.playTone(820, 240, 0.6, 'sawtooth', 0.22, 0.26);
    this.playNoiseBurst(0.38, 860, 0.14);
  }

  public playSpiritAppear(): void {
    // Deep temple gong/taiko boom + haunting wavering Noh flute harmonic
    this.playTone(82, 48, 1.35, 'sine', 0.34, 0);
    this.playTone(164, 152, 1.1, 'triangle', 0.18, 0);
    this.playTone(246, 238, 0.9, 'sine', 0.11, 0.05);
    this.playTone(587.33, 554.37, 0.68, 'sine', 0.13, 0.18);
    this.playTone(622.25, 587.33, 0.72, 'triangle', 0.08, 0.42);
    this.playNoiseBurst(0.55, 520, 0.12);
  }

  public playSpiritSwallow(): void {
    // Eerie hollow vacuum whoosh + low resonant thud
    this.playNoiseBurst(0.28, 420, 0.24);
    this.playTone(190, 46, 0.42, 'sine', 0.3, 0);
    this.playTone(340, 120, 0.26, 'triangle', 0.16, 0.08);
  }

  public playCheeseGaugeReady(): void {
    const notes = [659.25, 880, 1174.66, 1567.98];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.015, 0.22, 'triangle', 0.19, idx * 0.05);
    });
  }

  public playCheeseGaugeBoost(): void {
    this.playTone(392, 1046.5, 0.26, 'sawtooth', 0.14, 0);
    this.playTone(523.25, 1318.5, 0.34, 'triangle', 0.22, 0.04);
    this.playTone(783.99, 1567.98, 0.28, 'sine', 0.18, 0.1);
    this.playNoiseBurst(0.26, 2100, 0.1);
  }

  public playCatChomp(): void {
    // Sharp snap + gulp
    this.playNoiseBurst(0.14, 1300, 0.28);
    this.playTone(220, 62, 0.18, 'sawtooth', 0.3, 0);
    this.playTone(140, 52, 0.22, 'triangle', 0.24, 0.12);
  }

  public playHeartbeat(intensity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = performance.now();
    const minInterval = 900 - intensity * 520;
    if (now - this.lastHeartbeatAt < minInterval) return;
    this.lastHeartbeatAt = now;
    const vol = 0.14 + intensity * 0.18;
    this.playTone(76, 48, 0.12, 'sine', vol, 0);
    this.playTone(72, 46, 0.11, 'sine', vol * 0.75, 0.15);
  }

  public playGameOver(): void {
    this.stopBgm();
    this.playTone(420, 280, 0.2, 'triangle', 0.22, 0);
    this.playTone(300, 170, 0.28, 'sawtooth', 0.2, 0.18);
    this.playTone(180, 90, 0.45, 'sawtooth', 0.22, 0.4);
  }

  public playClear(): void {
    this.stopBgm();
    const melody = [523.25, 659.25, 783.99, 659.25, 1046.5, 987.77, 1046.5];
    const times = [0, 0.1, 0.2, 0.32, 0.42, 0.62, 0.74];
    melody.forEach((freq, i) => {
      this.playTone(freq, freq, i === melody.length - 1 ? 0.55 : 0.18, 'triangle', 0.24, times[i]);
    });
  }

  public setBgmMode(mode: 'off' | 'outbound' | 'return' | 'tension'): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.stopBgm();
    if (mode === 'off') return;

    const tempoMs = mode === 'outbound' ? 210 : mode === 'return' ? 168 : 142;
    const bassOutbound = [130.81, 164.81, 196.0, 164.81, 146.83, 174.61, 196.0, 174.61];
    const leadOutbound = [523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 440.0];
    const bassReturn = [146.83, 146.83, 174.61, 196.0, 130.81, 164.81, 220.0, 196.0];
    const leadReturn = [587.33, 698.46, 587.33, 880.0, 783.99, 659.25, 587.33, 523.25];

    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % 8;
      this.bgmStep += 1;

      if (this.bgmMode === 'outbound') {
        this.playTone(bassOutbound[idx], bassOutbound[idx], 0.14, 'triangle', 0.085);
        const lead = leadOutbound[idx];
        if (lead > 0) {
          this.playTone(lead, lead, 0.12, 'sine', 0.05);
        }
      } else {
        const shift = this.bgmMode === 'tension' ? 1.06 : 1.0;
        this.playTone(bassReturn[idx] * shift, bassReturn[idx] * shift, 0.12, 'sawtooth', 0.075);
        const lead = leadReturn[idx];
        if (lead > 0) {
          this.playTone(lead * shift, lead * shift, 0.1, 'triangle', 0.052);
        }
        if (idx % 2 === 1) {
          this.playNoiseBurst(0.04, 2400, 0.032);
        }
      }
    }, tempoMs);
  }

  private stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  public dispose(): void {
    this.stopBgm();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
