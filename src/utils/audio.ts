let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTap(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

export function playError(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.linearRampToValueAtTime(110, now + 0.16);
  gain.gain.setValueAtTime(0.07, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.2);
}

export function playUnlock(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [260, 390, 520].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const start = now + i * 0.055;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.07, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}

export function playShot(muted = false, isHeadshot = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Low punch thump
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(isHeadshot ? 190 : 145, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
  gain.gain.setValueAtTime(0.11, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.12);

  // Crisp metallic ping on headshot / critical katana cut
  if (isHeadshot) {
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1480, now + 0.015);
    ping.frequency.exponentialRampToValueAtTime(980, now + 0.16);
    pingGain.gain.setValueAtTime(0.09, now + 0.015);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    ping.connect(pingGain);
    pingGain.connect(ctx.destination);
    ping.start(now + 0.015);
    ping.stop(now + 0.2);
  }
}

export function playSamuraiSwing(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(640, now);
  osc.frequency.exponentialRampToValueAtTime(135, now + 0.14);
  gain.gain.setValueAtTime(0.065, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

export function playPlayerHit(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Heavy impact crunch when a Samurai hits the player
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(118, now);
  osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.21);

  const ring = ctx.createOscillator();
  const rGain = ctx.createGain();
  ring.type = 'sine';
  ring.frequency.setValueAtTime(420, now);
  ring.frequency.exponentialRampToValueAtTime(180, now + 0.12);
  rGain.gain.setValueAtTime(0.06, now);
  rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  ring.connect(rGain);
  rGain.connect(ctx.destination);
  ring.start(now);
  ring.stop(now + 0.14);
}

let cachedNoiseBuf: AudioBuffer | null = null;
function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuf && cachedNoiseBuf.sampleRate === ctx.sampleRate) return cachedNoiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuf = buf;
  return buf;
}

export function playKatanaCut(muted = false, connected = false, isCrit = false, isFatal = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Steel blade air whoosh
  const whoosh = ctx.createBufferSource();
  whoosh.buffer = getNoiseBuffer(ctx);
  const wFilter = ctx.createBiquadFilter();
  wFilter.type = 'bandpass';
  wFilter.frequency.setValueAtTime(1850, now);
  wFilter.frequency.exponentialRampToValueAtTime(520, now + 0.12);
  wFilter.Q.value = 1.6;
  const wGain = ctx.createGain();
  wGain.gain.setValueAtTime(0.08, now);
  wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  whoosh.connect(wFilter);
  wFilter.connect(wGain);
  wGain.connect(ctx.destination);
  whoosh.start(now);
  whoosh.stop(now + 0.14);

  if (!connected) return;

  // Wet slice impact layer
  const slice = ctx.createBufferSource();
  slice.buffer = getNoiseBuffer(ctx);
  const sFilter = ctx.createBiquadFilter();
  sFilter.type = 'lowpass';
  sFilter.frequency.setValueAtTime(isCrit ? 1200 : 880, now);
  sFilter.frequency.exponentialRampToValueAtTime(210, now + (isFatal ? 0.22 : 0.13));
  const sGain = ctx.createGain();
  sGain.gain.setValueAtTime(isFatal ? 0.2 : isCrit ? 0.16 : 0.12, now);
  sGain.gain.exponentialRampToValueAtTime(0.001, now + (isFatal ? 0.24 : 0.14));
  slice.connect(sFilter);
  sFilter.connect(sGain);
  sGain.connect(ctx.destination);
  slice.start(now);
  slice.stop(now + 0.25);

  // Heavy body thud
  const thud = ctx.createOscillator();
  const tGain = ctx.createGain();
  thud.type = 'triangle';
  thud.frequency.setValueAtTime(isFatal ? 115 : isCrit ? 160 : 138, now);
  thud.frequency.exponentialRampToValueAtTime(isFatal ? 32 : 48, now + (isFatal ? 0.22 : 0.1));
  tGain.gain.setValueAtTime(isFatal ? 0.22 : 0.13, now);
  tGain.gain.exponentialRampToValueAtTime(0.001, now + (isFatal ? 0.24 : 0.11));
  thud.connect(tGain);
  tGain.connect(ctx.destination);
  thud.start(now);
  thud.stop(now + 0.25);
}

/**
 * Synthesizes a realistic human samurai grunt, pain shout, or weakening death scream
 * using a pitch-swept glottal wave filtered through dual vocal tract formants + breath grit.
 */
export function playSamuraiPain(muted = false, isCrit = false, isFatal = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const dur = isFatal ? 0.96 : isCrit ? 0.44 : 0.26;
  const delay = 0.035; // Slight human reaction delay right after blade impact
  const t0 = now + delay;

  // Individual pitch variation so each samurai voice sounds distinct
  const basePitch = (isFatal ? 168 : isCrit ? 215 : 172) * (0.88 + Math.random() * 0.26);
  const peakPitch = isFatal ? basePitch * 1.48 : isCrit ? basePitch * 1.38 : basePitch * 1.2;
  const endPitch = isFatal ? basePitch * 0.44 : basePitch * 0.72;

  const glottal = ctx.createOscillator();
  glottal.type = 'sawtooth';
  glottal.frequency.setValueAtTime(basePitch, t0);
  glottal.frequency.linearRampToValueAtTime(peakPitch, t0 + (isFatal ? 0.14 : 0.06));
  glottal.frequency.exponentialRampToValueAtTime(Math.max(48, endPitch), t0 + dur);

  // Subtle vocal vibrato/strain tremor
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.setValueAtTime(isFatal ? 22 : 16, t0);
  lfoGain.gain.setValueAtTime(isFatal ? 12 : 7, t0);
  lfo.connect(lfoGain);
  lfoGain.connect(glottal.frequency);

  // Dual vowel formants ("AAH / GHH / UAAH" open-mouth shout!)
  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.setValueAtTime(isFatal ? 760 : isCrit ? 820 : 620, t0);
  f1.frequency.exponentialRampToValueAtTime(isFatal ? 410 : 520, t0 + dur);
  f1.Q.value = 3.2;

  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.setValueAtTime(isFatal ? 1320 : 1480, t0);
  f2.frequency.exponentialRampToValueAtTime(isFatal ? 860 : 1120, t0 + dur);
  f2.Q.value = 4.2;

  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.001, t0);
  voiceGain.gain.linearRampToValueAtTime(isFatal ? 0.22 : isCrit ? 0.19 : 0.15, t0 + 0.035);
  voiceGain.gain.setValueAtTime(isFatal ? 0.18 : 0.13, t0 + dur * 0.45);
  voiceGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

  glottal.connect(f1);
  glottal.connect(f2);
  f1.connect(voiceGain);
  f2.connect(voiceGain);
  voiceGain.connect(ctx.destination);

  // Breathy throat rasp / air gasp layer
  const rasp = ctx.createBufferSource();
  rasp.buffer = getNoiseBuffer(ctx);
  rasp.loop = isFatal;
  const rFilter = ctx.createBiquadFilter();
  rFilter.type = 'bandpass';
  rFilter.frequency.setValueAtTime(isFatal ? 1100 : 1350, t0);
  rFilter.frequency.exponentialRampToValueAtTime(520, t0 + dur);
  rFilter.Q.value = 1.8;
  const rGain = ctx.createGain();
  rGain.gain.setValueAtTime(0.001, t0);
  rGain.gain.linearRampToValueAtTime(isFatal ? 0.11 : 0.075, t0 + 0.03);
  rGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  rasp.connect(rFilter);
  rFilter.connect(rGain);
  rGain.connect(ctx.destination);

  glottal.start(t0);
  lfo.start(t0);
  rasp.start(t0);
  glottal.stop(t0 + dur + 0.04);
  lfo.stop(t0 + dur + 0.04);
  rasp.stop(t0 + dur + 0.04);
}

export function playCivilianCry(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  const base = 340 + Math.random() * 140;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.linearRampToValueAtTime(base * 1.28, now + 0.07);
  osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.24);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1180;
  f.Q.value = 2.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.07, now + 0.025);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
  osc.connect(f);
  f.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.28);
}

export function playHoofStep(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(160 + Math.random() * 45, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + 0.05);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.032, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}


