// S.S. Wildberry — original pirate-island funk loop for the skeleton dance.
// Thriller-inspired groove only: 118 BPM, syncopated minor-key bass, tight
// kick/snare/hats and synth stabs, re-dressed with steel-drum plucks,
// marimba, congas, shaker and ship's-bell clave. No borrowed melody —
// the bass line, riff and chord movement below are written for Wildberry.
const BPM = 118;
const STEPS_PER_BAR = 16;
const BARS = 8;
// One chord per bar: D minor funk with a pirate swagger turnaround.
const CHORDS = [
  { root: 38, tones: [62, 65, 69] }, // Dm
  { root: 38, tones: [62, 65, 69] }, // Dm
  { root: 34, tones: [58, 62, 65] }, // Bb
  { root: 34, tones: [58, 62, 65] }, // Bb
  { root: 31, tones: [55, 58, 62] }, // Gm
  { root: 31, tones: [55, 58, 62] }, // Gm
  { root: 33, tones: [57, 61, 64] }, // A
  { root: 33, tones: [57, 61, 67] }, // A7
];
// Syncopated bass: [step, semitone offset from root]. Bar B adds a fill.
const BASS_A = [[0, 0], [3, 0], [6, 12], [8, 0], [11, 10], [14, 7]];
const BASS_B = [[0, 0], [3, 12], [6, 10], [8, 0], [10, 7], [12, 12], [14, 15], [15, 14]];
// Steel-drum riff: [step, chord-tone index, octave lift]. Original line.
const STEEL = [[0, 2, 0], [3, 1, 0], [6, 2, 0], [8, 0, 1], [11, 2, 0], [14, 1, 0]];
const STEEL_B = [[0, 1, 0], [3, 2, 0], [6, 0, 1], [10, 2, 0], [12, 1, 0], [14, 2, 0], [15, 0, 1]];
const CONGA = [[3, 196], [6, 165], [11, 220], [14, 165]];
const CLAVE = [0, 3, 6, 10, 12];

const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

export function createThrillerMusic() {
  let ctx = null, master = null, analyser = null, noiseBuf = null;
  let timer = null, step = 0, nextTime = 0, playing = false;
  const stats = { steps: 0, kick: 0, snare: 0, hat: 0, bass: 0, stab: 0, steel: 0, marimba: 0, conga: 0, shaker: 0, bell: 0, nodes: 0 };

  function ensureCtx() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 6;
    comp.attack.value = 0.003; comp.release.value = 0.18;
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp); comp.connect(analyser); analyser.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function env(t, peak, decay) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
    g.connect(master); stats.nodes++;
    return g;
  }
  function osc(type, freq, t, dur, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    o.connect(dest); o.start(t); o.stop(t + dur + 0.05); stats.nodes++;
    return o;
  }
  function noise(t, dur, filterType, freq, q, peak) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    src.connect(f); f.connect(env(t, peak, dur));
    src.start(t, Math.random()); src.stop(t + dur + 0.05); stats.nodes += 2;
  }

  function kick(t) {
    const g = env(t, 0.95, 0.24);
    const o = osc('sine', 150, t, 0.24, g);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    noise(t, 0.03, 'highpass', 1200, 0.7, 0.10);
    stats.kick++;
  }
  function snare(t) {
    noise(t, 0.16, 'bandpass', 1900, 0.8, 0.42);
    noise(t, 0.09, 'highpass', 5200, 0.7, 0.16);
    osc('triangle', 196, t, 0.09, env(t, 0.22, 0.09));
    stats.snare++;
  }
  function hat(t, open, accent) {
    noise(t, open ? 0.28 : 0.05, 'highpass', 8200, 0.7, accent ? 0.16 : 0.09);
    stats.hat++;
  }
  function shaker(t, accent) {
    noise(t, 0.045, 'bandpass', 6400, 1.4, accent ? 0.055 : 0.032);
    stats.shaker++;
  }
  function conga(t, freq) {
    const g = env(t, 0.20, 0.17);
    const o = osc('sine', freq * 1.35, t, 0.17, g);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
    noise(t, 0.025, 'bandpass', 900, 1, 0.05);
    stats.conga++;
  }
  function bell(t) { // ship's bell / woodblock clave tick
    osc('sine', 1568, t, 0.14, env(t, 0.075, 0.14));
    osc('sine', 2349, t, 0.08, env(t, 0.035, 0.08));
    stats.bell++;
  }
  function bass(t, midi, len) {
    const f = midiHz(midi);
    const g = env(t, 0.42, len);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 7;
    lp.frequency.setValueAtTime(1150, t);
    lp.frequency.exponentialRampToValueAtTime(320, t + len);
    lp.connect(g); stats.nodes++;
    osc('sawtooth', f, t, len, lp);
    osc('square', f, t, len, lp);
    osc('sine', f / 2, t, len, env(t, 0.20, len));
    stats.bass++;
  }
  function stab(t, tones) {
    for (const m of tones) {
      for (const det of [-6, 6]) {
        const o = osc('sawtooth', midiHz(m + 12), t, 0.16, env(t, 0.055, 0.16));
        o.detune.value = det;
      }
    }
    noise(t, 0.05, 'bandpass', 3200, 1, 0.04);
    stats.stab++;
  }
  function steel(t, midi) { // steel-drum pluck: bright partials, fast decay
    const f = midiHz(midi);
    osc('sine', f, t, 0.55, env(t, 0.20, 0.55));
    osc('sine', f * 2.01, t, 0.30, env(t, 0.085, 0.30));
    osc('sine', f * 2.99, t, 0.16, env(t, 0.045, 0.16));
    osc('sine', f * 4.16, t, 0.09, env(t, 0.022, 0.09));
    stats.steel++;
  }
  function marimba(t, midi) {
    const f = midiHz(midi);
    osc('sine', f, t, 0.32, env(t, 0.14, 0.32));
    osc('sine', f * 3.9, t, 0.07, env(t, 0.035, 0.07));
    stats.marimba++;
  }

  function scheduleStep(s, t) {
    const bar = Math.floor(s / STEPS_PER_BAR) % BARS;
    const st = s % STEPS_PER_BAR;
    const chord = CHORDS[bar];
    const stepDur = 60 / BPM / 4;
    stats.steps++;

    if (st === 0 || st === 8 || (bar % 2 === 1 && st === 10)) kick(t);
    if (st === 4 || st === 12) snare(t);
    if (st % 2 === 0) hat(t, st === 14, st % 4 === 2);
    shaker(t, st % 4 === 0);
    for (const [cs, cf] of CONGA) if (cs === st) conga(t, cf);
    if (bar >= 4 && CLAVE.includes(st)) bell(t);

    const bassLine = bar % 2 === 1 ? BASS_B : BASS_A;
    for (const [bs, off] of bassLine) if (bs === st) bass(t, chord.root + off, stepDur * 2.6);

    if (st === 7 || (bar % 2 === 1 && st === 15)) stab(t, chord.tones);

    const riff = bar % 2 === 1 ? STEEL_B : STEEL;
    for (const [rs, idx, lift] of riff) if (rs === st) steel(t, chord.tones[idx] + 12 + lift * 12);

    if (st === 2 || st === 10) marimba(t, chord.root + 24);
    if (st === 6 || st === 14) marimba(t, chord.root + 31);
  }

  function scheduler() {
    const stepDur = 60 / BPM / 4;
    while (nextTime < ctx.currentTime + 0.14) {
      scheduleStep(step, nextTime);
      nextTime += stepDur;
      step++;
    }
  }

  async function start() {
    ensureCtx();
    if (ctx.state === 'suspended') await ctx.resume();
    if (playing) return;
    playing = true;
    step = 0;
    nextTime = ctx.currentTime + 0.06;
    scheduler();
    timer = setInterval(scheduler, 27);
  }
  function stop() {
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
  }
  function rms() {
    if (!analyser) return 0;
    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    return Math.sqrt(sum / buf.length);
  }

  return {
    start, stop, rms, stats, bpm: BPM,
    get playing() { return playing; },
    get ctx() { return ctx; },
    get analyser() { return analyser; },
  };
}
