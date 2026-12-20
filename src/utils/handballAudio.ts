/**
 * Procedural Handball Cauldron Soundscape (Zero external MP3s, 100% Web Audio API).
 * Safely no-ops in SSR/Node or when muted. Lazily activates on user interaction.
 */

const STORAGE_KEY = 'hms_arena_audio_enabled';

let audioCtx: AudioContext | null = null;
let enabledCache: boolean | null = null;
const listeners = new Set<(enabled: boolean) => void>();

export function isArenaAudioEnabled(): boolean {
  if (enabledCache !== null) return enabledCache;
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    enabledCache = raw === null ? true : raw === '1';
  } catch {
    enabledCache = true;
  }
  return enabledCache;
}

export function setArenaAudioEnabled(next: boolean): boolean {
  enabledCache = Boolean(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, enabledCache ? '1' : '0');
    } catch {
      // Ignore storage quota / privacy errors
    }
  }
  listeners.forEach((fn) => {
    try {
      fn(enabledCache as boolean);
    } catch {
      // Ignore listener error
    }
  });
  return enabledCache;
}

export function toggleArenaAudio(): boolean {
  const next = !isArenaAudioEnabled();
  setArenaAudioEnabled(next);
  if (next) {
    // Crisp soft confirmation ping when user unmutes
    playCrowdClap(0.35);
  }
  return next;
}

export function subscribeArenaAudio(cb: (enabled: boolean) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getAudioContext(): AudioContext | null {
  if (!isArenaAudioEnabled()) return null;
  if (typeof window === 'undefined') return null;
  const Ctx = (window.AudioContext || (window as any).webkitAudioContext) as
    | (new () => AudioContext)
    | undefined;
  if (!Ctx) return null;
  try {
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Indoor handball arena goal horn / custom goal song + filtered crowd roar swell.
 */
export function playGoalHorn(
  intensity = 0.65,
  songStyle: 'brass_horn' | 'euro_anthem' | 'rock_riff' | 'nordic_chant' = 'brass_horn'
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(0.28, intensity * 0.22));

    if (songStyle === 'euro_anthem') {
      // Bright Champions League upbeat synth-brass arpeggio hook (C4 -> E4 -> G4 -> C5)
      const notes = [261.63, 329.63, 392.0, 523.25];
      notes.forEach((f, idx) => {
        const t0 = now + idx * 0.11;
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t0);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(1600, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(vol * 0.62, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
        osc.connect(flt);
        flt.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.28);
      });
    } else if (songStyle === 'rock_riff') {
      // Punchy cauldron power-chord stabs (E3 -> G3 -> A3)
      const stabs = [
        { t: 0, f: 164.81 },
        { t: 0.16, f: 196.0 },
        { t: 0.34, f: 220.0 },
      ];
      stabs.forEach(({ t, f }) => {
        const t0 = now + t;
        [f, f * 1.498].forEach((hz) => {
          const osc = ctx.createOscillator();
          const flt = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(hz, t0);
          flt.type = 'lowpass';
          flt.frequency.setValueAtTime(1150, t0);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(vol * 0.44, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.19);
          osc.connect(flt);
          flt.connect(g);
          g.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.21);
        });
      });
    } else if (songStyle === 'nordic_chant') {
      // Deep Viking bass-drum stomp + rhythmic horn call
      [0, 0.2, 0.42].forEach((offset, idx) => {
        const t0 = now + offset;
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(idx === 2 ? 125 : 95, t0);
        kick.frequency.exponentialRampToValueAtTime(42, t0 + 0.16);
        kg.gain.setValueAtTime(vol * 0.95, t0);
        kg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
        kick.connect(kg);
        kg.connect(ctx.destination);
        kick.start(t0);
        kick.stop(t0 + 0.19);
      });
    } else {
      // Classic HBL Dual detuned sawtooth brass horn (F3 + C4 power fifth)
      const freqs = [174.61, 176.2, 261.63];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.65);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(vol, now + 0.035);
      masterGain.gain.setValueAtTime(vol * 0.85, now + 0.42);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + 0.74);
      });
    }

    // Brief crowd roar swell
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.9);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(750, now);
    band.Q.setValueAtTime(0.9, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(vol * 0.65, now + 0.14);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    noise.connect(band);
    band.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.9);
  } catch {
    // Never crash UI on Web Audio restrictions
  }
}

/**
 * Rhythmic fan-section bass drum double-thump for defense stands & derby calls.
 */
export function playDefenseDrumPulse(intensity = 0.6): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const vol = Math.max(0.04, Math.min(0.22, intensity * 0.18));
    [0, 0.18, 0.36].forEach((offset) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(108, t0);
      osc.frequency.exponentialRampToValueAtTime(44, t0 + 0.14);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    });
  } catch {
    // Ignore audio error
  }
}

/**
 * Sharp referee pea-whistle trill for 7-meter penalties and throw-offs.
 */
export function playRefereeWhistle(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const carrier = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(2850, now);

    // Pea-whistle warble at 32 Hz
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(32, now);
    lfoGain.gain.setValueAtTime(140, now);

    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.setValueAtTime(0.1, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    carrier.connect(gain);
    gain.connect(ctx.destination);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + 0.36);
    lfo.stop(now + 0.36);
  } catch {
    // Ignore audio error
  }
}

/**
 * Authentic handball scorer's table buzzer for Team Timeouts & Final Horn.
 */
export function playTimeoutBuzzer(longFinal = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const dur = longFinal ? 0.85 : 0.42;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.setValueAtTime(0.12, now + dur - 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    filter.connect(gain);
    gain.connect(ctx.destination);

    [155, 232, 310].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    });
  } catch {
    // Ignore audio error
  }
}

/**
 * Rhythmic indoor arena clapper burst when rallying fans or activating Derby calls.
 */
export function playCrowdClap(volume = 0.5): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const vol = Math.max(0.03, Math.min(0.16, volume * 0.16));
    const offsets = [0, 0.14, 0.28];
    offsets.forEach((offset) => {
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.09);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1350, now + offset);
      hp.Q.setValueAtTime(1.1, now + offset);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(vol, now + offset + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);

      noise.connect(hp);
      hp.connect(g);
      g.connect(ctx.destination);
      noise.start(now + offset);
      noise.stop(now + offset + 0.09);
    });
  } catch {
    // Ignore audio error
  }
}

/**
 * Celebratory arena fanfare chord when lifting silverware or winning a Key Match.
 */
export function playTrophyFanfare(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.95);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.98);
    });
  } catch {
    // Ignore audio error
  }
}
