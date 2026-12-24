// S.S. Wildberry — Kyle's uploaded Thrilled_Island.mid, parsed in-browser
// and rendered with pirate-island WebAudio instruments. The MIDI is a
// single-track (format 0), single-channel arrangement at 120 BPM; notes
// are voiced by register: low = synth bass, low-mid = marimba, mid =
// steel drum, high = ship's bell / steel. A lead piano doubles every
// note prominently on top of the island instruments, and a fast
// sixteenth-note shaker + conga layer rides the beat. Leading silence
// is trimmed so music starts on tap;
// the full piece loops.
const MIDI_URL = new URL('./thrilled-island.mid', import.meta.url).href;
const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

function parseMidi(buf) {
  const b = new Uint8Array(buf);
  const dv = new DataView(buf);
  let pos = 0;
  const tag = () => { const t = String.fromCharCode(b[pos], b[pos+1], b[pos+2], b[pos+3]); pos += 4; return t; };
  if (tag() !== 'MThd') throw new Error('not a MIDI file');
  const headerLen = dv.getUint32(pos); pos += 4;
  const format = dv.getUint16(pos), trackCount = dv.getUint16(pos + 2), division = dv.getUint16(pos + 4);
  pos += headerLen;
  const tempoEvents = [{ tick: 0, usPerBeat: 500000 }];
  const rawNotes = [];
  let maxTick = 0;
  for (let tr = 0; tr < trackCount; tr++) {
    if (tag() !== 'MTrk') throw new Error('missing track');
    const len = dv.getUint32(pos); pos += 4;
    const end = pos + len;
    let tick = 0, status = 0;
    const active = new Map();
    const vlq = () => { let v = 0; while (pos < end) { const c = b[pos++]; v = (v << 7) | (c & 0x7f); if (!(c & 0x80)) break; } return v; };
    while (pos < end) {
      tick += vlq();
      let c = b[pos];
      if (c & 0x80) { status = c; pos++; }
      if (status === 0xff) {
        const type = b[pos++]; const l = vlq();
        if (type === 0x51 && l === 3) tempoEvents.push({ tick, usPerBeat: (b[pos] << 16) | (b[pos+1] << 8) | b[pos+2] });
        pos += l;
      } else if (status === 0xf0 || status === 0xf7) {
        pos += vlq();
      } else {
        const hi = status & 0xf0, ch = status & 0x0f;
        const n = (hi === 0xc0 || hi === 0xd0) ? 1 : 2;
        const d0 = b[pos], d1 = n > 1 ? b[pos+1] : 0; pos += n;
        if (hi === 0x90 && d1 > 0) {
          const k = ch * 128 + d0;
          if (!active.has(k)) active.set(k, []);
          active.get(k).push({ tick, vel: d1, ch, pitch: d0 });
        } else if (hi === 0x80 || (hi === 0x90 && d1 === 0)) {
          const k = ch * 128 + d0, q = active.get(k);
          if (q && q.length) { const s = q.shift(); rawNotes.push({ ...s, endTick: tick }); }
        }
      }
      if (tick > maxTick) maxTick = tick;
    }
    pos = end;
  }
  tempoEvents.sort((a, b2) => a.tick - b2.tick);
  const tickToSec = tick => {
    let sec = 0, last = 0, tempo = 500000;
    for (const e of tempoEvents) {
      if (e.tick > tick) break;
      sec += (e.tick - last) * tempo / division / 1e6; last = e.tick; tempo = e.usPerBeat;
    }
    return sec + (tick - last) * tempo / division / 1e6;
  };
  const notes = rawNotes.map(n => ({
    start: tickToSec(n.tick), dur: Math.max(0.05, tickToSec(n.endTick) - tickToSec(n.tick)),
    pitch: n.pitch, vel: n.vel, ch: n.ch,
  })).sort((a, b2) => a.start - b2.start);
  const firstStart = notes.length ? notes[0].start : 0;
  for (const n of notes) n.start -= firstStart;
  const duration = tickToSec(maxTick) - firstStart;
  const bpm = Math.round(60e6 / tempoEvents[tempoEvents.length - 1].usPerBeat);
  // Accent hits for the camera director (Kyle, Dec 24: cuts should hit
  // with the music). The MIDI is humanized, so real hits are onset
  // clusters, not a strict grid: group notes starting within 70ms,
  // score by velocity with a bonus for low (bass) notes and cluster
  // size, keep the strong ones. Times are in the same trimmed
  // music-position seconds the dance syncs to.
  const accents = [];
  for (const n of notes) {
    const last = accents[accents.length - 1];
    if (last && n.start - last.t <= 0.07) {
      last.score += n.vel + (n.pitch < 45 ? 40 : 0) + 10;
      last.count++;
      if (n.pitch < last.low) last.low = n.pitch;
    } else {
      accents.push({ t: n.start, score: n.vel + (n.pitch < 45 ? 40 : 0) + 10, count: 1, low: n.pitch });
    }
  }
  const strongAccents = accents.filter(a => a.score >= 230);
  return { format, trackCount, division, bpm, notes, duration, rawDuration: tickToSec(maxTick), firstStart, accents: strongAccents };
}

export function createThrillerMusic() {
  let ctx = null, master = null, analyser = null, noiseBuf = null;
  let timer = null, playing = false, song = null, loadPromise = null;
  let loopStart = 0, nextIdx = 0, nextBeat = 0, level = 1;
  const stats = { notes: 0, piano: 0, bass: 0, marimba: 0, steel: 0, bell: 0, shaker: 0, conga: 0, nodes: 0, loops: 0 };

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
  function load() {
    if (song) return Promise.resolve(song);
    if (!loadPromise) loadPromise = fetch(MIDI_URL).then(r => {
      if (!r.ok) throw new Error('MIDI fetch ' + r.status);
      return r.arrayBuffer();
    }).then(buf => { song = parseMidi(buf); return song; })
      .catch(e => { loadPromise = null; throw e; }); // failed load stays retryable
    return loadPromise;
  }
  load().catch(() => {});

  function voice(t, peak, dur, release = 0.18) {
    const g = ctx.createGain();
    const hold = Math.max(0.03, dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.setTargetAtTime(peak * 0.55, t + 0.01, Math.max(0.05, hold / 3));
    g.gain.setTargetAtTime(0.0008, t + hold, release / 3);
    g.connect(master); stats.nodes++;
    return g;
  }
  function osc(type, freq, t, dur, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    o.connect(dest); o.start(t); o.stop(t + dur + 0.6); stats.nodes++;
    return o;
  }

  function pianoNote(n, t) {
    // Lead piano following every note of the piece, in front of the
    // island instruments: hammer attack, decaying harmonics.
    const f = midiHz(n.pitch), v = n.vel / 127;
    let decay = Math.min(Math.max(n.dur * 1.25, 0.85), 3.6);
    if (n.pitch < 45) decay *= 1.3; else if (n.pitch >= 74) decay *= 0.72;
    const peak = (n.pitch < 45 ? 0.24 : 0.30) * v + 0.045;
    const partial = (type, freq, level, dec) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.005);
      g.gain.exponentialRampToValueAtTime(Math.max(level * 0.32, 0.0009), t + Math.min(0.28, dec * 0.4));
      g.gain.exponentialRampToValueAtTime(0.0008, t + dec);
      g.connect(master); stats.nodes++;
      osc(type, freq, t, dec, g);
    };
    partial('triangle', f, peak, decay);
    partial('sine', f * 2, peak * 0.46, decay * 0.62);
    partial('sine', f * 3.01, peak * 0.18, decay * 0.36);
    partial('sine', f * 4.2, peak * 0.07, Math.min(decay * 0.2, 0.35));
    if (n.pitch >= 45) noiseHit(t, 0.025, 'highpass', 3200, 0.7, 0.014 * v + 0.003); // hammer
    stats.piano++;
  }
  function playNote(n, t) {
    pianoNote(n, t);
    const f = midiHz(n.pitch), v = n.vel / 127, dur = Math.min(n.dur, 6);
    if (n.pitch < 45) { // synth bass
      const g = voice(t, 0.28 * v + 0.04, dur, 0.22);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 5;
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(280, t + Math.min(dur, 0.8));
      lp.connect(g); stats.nodes++;
      osc('sawtooth', f, t, dur, lp); osc('sine', f, t, dur, voice(t, 0.20 * v, dur, 0.2));
      stats.bass++;
    } else if (n.pitch < 60) { // marimba
      osc('sine', f, t, dur, voice(t, 0.16 * v + 0.015, Math.min(dur, 1.2), 0.25));
      osc('sine', f * 3.9, t, 0.1, voice(t, 0.045 * v, 0.08, 0.05));
      stats.marimba++;
    } else if (n.pitch < 74) { // steel drum
      const d = Math.min(Math.max(dur, 0.35), 2.2);
      osc('sine', f, t, d, voice(t, 0.14 * v + 0.015, d, 0.3));
      osc('sine', f * 2.01, t, d * 0.6, voice(t, 0.07 * v, d * 0.6, 0.2));
      osc('sine', f * 2.99, t, 0.25, voice(t, 0.035 * v, 0.22, 0.12));
      stats.steel++;
    } else { // ship's bell / bright steel
      const d = Math.min(Math.max(dur, 0.4), 2.5);
      osc('sine', f, t, d, voice(t, 0.11 * v + 0.012, d, 0.4));
      osc('sine', f * 2.76, t, d * 0.5, voice(t, 0.04 * v, d * 0.5, 0.25));
      osc('sine', f * 5.4, t, 0.18, voice(t, 0.018 * v, 0.16, 0.1));
      stats.bell++;
    }
    stats.notes++;
  }
  function noiseHit(t, dur, type, freq, q, peak) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    src.connect(f); f.connect(voice(t, peak, dur, dur));
    src.start(t, Math.random()); src.stop(t + dur + 0.1); stats.nodes += 2;
  }
  function percussion(step, t) {
    // Fast shaker: sixteenth notes, accented on the beat, medium on
    // eighths, ghosted in between.
    const peak = step % 4 === 0 ? 0.036 : step % 2 === 0 ? 0.026 : 0.016;
    noiseHit(t, 0.035, 'bandpass', 6800, 1.4, peak); stats.shaker++;
    if (step % 16 === 6 || step % 16 === 12) { // conga offbeats
      const freq = step % 16 === 6 ? 196 : 165;
      const o = osc('sine', freq * 1.35, t, 0.16, voice(t, 0.07, 0.16, 0.1));
      o.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
      stats.conga++;
    }
  }
  function scheduler() {
    if (!song) return;
    const ahead = ctx.currentTime + 0.35;
    const beatDur = 60 / song.bpm / 4; // sixteenth notes (fast shaker)
    while (true) {
      if (nextIdx >= song.notes.length) {
        if (loopStart + song.duration > ahead) break;
        loopStart += song.duration; nextIdx = 0; nextBeat = 0; stats.loops++;
      }
      const n = song.notes[nextIdx];
      const t = loopStart + n.start;
      if (t > ahead) break;
      if (t >= ctx.currentTime - 0.05) playNote(n, Math.max(t, ctx.currentTime));
      nextIdx++;
    }
    while (loopStart + nextBeat * beatDur <= ahead) {
      const t = loopStart + nextBeat * beatDur;
      if (t >= ctx.currentTime - 0.05 && t < loopStart + song.duration) percussion(nextBeat, Math.max(t, ctx.currentTime));
      nextBeat++;
      if (nextBeat * beatDur >= song.duration && nextIdx >= song.notes.length) break;
    }
  }
  // Kyle, Dec 24: the dance must only ever play with the music loaded
  // and actually audible — never before it, never muted. So start()
  // gates hard: the MIDI must be fetched and parsed first, and the
  // AudioContext must be verified 'running' before `playing` is set.
  // `playing === true` therefore always means loaded + running +
  // scheduled. Concurrent starts share one attempt (a tap during a
  // blocked autoplay attempt nudges resume() again inside the
  // gesture instead of double-scheduling).
  let startPromise = null;
  function start() {
    if (playing && ctx && ctx.state === 'running' && song) return Promise.resolve(true);
    if (startPromise) { if (ctx) ctx.resume().catch(() => {}); return startPromise; }
    startPromise = (async () => {
      ensureCtx();
      await load(); // MIDI loaded + parsed before any audio clock runs
      if (ctx.state !== 'running') {
        // Never await one resume() promise: a blocked autoplay resume
        // can hang forever even after a later tap unlocks audio.
        // Poll the state instead, so a gesture nudge (the dedupe
        // branch above) unblocks this same attempt, and a still-
        // blocked attempt fails cleanly for the next tap to retry.
        ctx.resume().catch(() => {});
        const t0 = Date.now();
        while (ctx.state !== 'running' && Date.now() - t0 < 2500)
          await new Promise(r => setTimeout(r, 50));
      }
      if (ctx.state !== 'running') throw new Error('audio context not running: ' + ctx.state);
      if (playing) return true;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.9 * level, ctx.currentTime);
      playing = true; nextIdx = 0; nextBeat = 0;
      loopStart = ctx.currentTime + 0.08;
      scheduler();
      if (timer) clearInterval(timer);
      timer = setInterval(scheduler, 90);
      return true;
    })();
    const p = startPromise;
    p.catch(() => {}).then(() => { if (startPromise === p) startPromise = null; });
    return p;
  }
  function stop() {
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (ctx && master) { // silence already-scheduled voices
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
  }
  function rms() {
    if (!analyser) return 0;
    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    let sum = 0; for (const v of buf) sum += v * v;
    return Math.sqrt(sum / buf.length);
  }
  function setLevel(v) { // ending fade: 1 = full, 0 = silent
    level = Math.max(0, Math.min(1, v));
    if (ctx && master && playing) master.gain.setTargetAtTime(0.9 * level, ctx.currentTime, 0.12);
  }
  return {
    start, stop, rms, stats, setLevel,
    get level() { return level; },
    get playing() { return playing; },
    get loaded() { return !!song; },
    // The one gate the dance checks: MIDI loaded, context running,
    // notes scheduled. Anything less and the video does not play.
    get audible() { return !!(playing && song && ctx && ctx.state === 'running' && level > 0); },
    get ctx() { return ctx; },
    get analyser() { return analyser; },
    get bpm() { return song ? song.bpm : 120; },
    // Strong MIDI accent hits [{t, score, count, low}] in music-position
    // seconds, for beat/accent-synced camera cuts. Empty until loaded.
    get accents() { return song ? song.accents : []; },
    // Seconds since the first note's scheduled start (negative during
    // the short lead-in), so the dance can line its Idle hold and
    // Part 1 entrance up with the music.
    get position() { return ctx && playing ? ctx.currentTime - loopStart : 0; },
    get startedAt() { return loopStart; },
    get song() { return song; },
    ready: load,
  };
}
