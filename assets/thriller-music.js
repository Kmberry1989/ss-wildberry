// S.S. Wildberry — Kyle's uploaded Thrilled_Island.mid, parsed in-browser
// and rendered as piano only (Kyle, Dec 24: "All piano nothing else").
// Every MIDI note is played exactly as written on a single synthesized
// piano voice — no shakers, percussion, steel drum, marimba or bell.
// The MIDI is a single-track (format 0), single-channel arrangement at
// 120 BPM. Leading silence is trimmed so music starts on tap; the full
// piece loops.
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
  return { format, trackCount, division, bpm, notes, duration, rawDuration: tickToSec(maxTick), firstStart };
}

export function createThrillerMusic() {
  let ctx = null, master = null, analyser = null;
  let timer = null, playing = false, song = null, loadPromise = null;
  let loopStart = 0, nextIdx = 0, level = 1;
  const stats = { notes: 0, piano: 0, nodes: 0, loops: 0 };

  function ensureCtx() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 6;
    comp.attack.value = 0.003; comp.release.value = 0.18;
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp); comp.connect(analyser); analyser.connect(ctx.destination);
    return ctx;
  }
  function load() {
    if (!loadPromise) loadPromise = fetch(MIDI_URL).then(r => {
      if (!r.ok) throw new Error('MIDI fetch ' + r.status);
      return r.arrayBuffer();
    }).then(buf => { song = parseMidi(buf); return song; });
    return loadPromise;
  }
  load().catch(() => {});

  // One piano voice for every note, whatever the register: hammered
  // harmonics with slight inharmonicity, natural exponential decay
  // (low notes ring longer), upper partials dying faster, and a damper
  // that closes when the written note ends before the ring does.
  function pianoEnv(t, peak, ring, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.setTargetAtTime(0.0008, t + 0.005, Math.max(0.06, ring / 4.5));
    if (dur < ring) g.gain.setTargetAtTime(0.0008, t + dur, 0.035); // damper
    g.connect(master); stats.nodes++;
    return g;
  }
  function osc(type, freq, t, dur, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    o.connect(dest); o.start(t); o.stop(t + dur + 0.6); stats.nodes++;
    return o;
  }
  function playNote(n, t) {
    const f = midiHz(n.pitch), v = n.vel / 127;
    const dur = Math.min(Math.max(n.dur, 0.08), 8);
    const ring = Math.min(6, Math.max(0.8, 3.2 * Math.pow(2, (62 - n.pitch) / 18)));
    const peak = 0.30 * Math.pow(v, 1.3) + 0.015;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(1400 + v * 5200, t); stats.nodes++;
    lp.connect(pianoEnv(t, peak, ring, dur));
    // upper partials get their own faster-decaying envelope into the filter
    const upperEnv = ctx.createGain();
    upperEnv.gain.setValueAtTime(1, t);
    upperEnv.gain.setTargetAtTime(0.001, t + 0.005, Math.max(0.03, ring / 14));
    upperEnv.connect(lp); stats.nodes++;
    const partials = [[1, 1], [2, 0.52], [3, 0.27], [4, 0.14], [5, 0.07], [6, 0.035]];
    for (const [k, amp] of partials) {
      const pf = f * k * (1 + 0.0006 * (k - 1) * (k - 1)); // string inharmonicity
      if (pf > 16000) break;
      const g = ctx.createGain(); g.gain.value = amp; stats.nodes++;
      g.connect(k <= 2 ? lp : upperEnv);
      osc(k === 1 ? 'triangle' : 'sine', pf, t, Math.min(ring, dur + 0.4), g);
    }
    stats.piano++; stats.notes++;
  }
  function scheduler() {
    if (!song) return;
    const ahead = ctx.currentTime + 0.35;
    while (true) {
      if (nextIdx >= song.notes.length) {
        if (loopStart + song.duration > ahead) break;
        loopStart += song.duration; nextIdx = 0; stats.loops++;
      }
      const n = song.notes[nextIdx];
      const t = loopStart + n.start;
      if (t > ahead) break;
      if (t >= ctx.currentTime - 0.05) playNote(n, Math.max(t, ctx.currentTime));
      nextIdx++;
    }
  }
  async function start() {
    ensureCtx();
    if (ctx.state === 'suspended') await ctx.resume();
    await load();
    if (playing) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(0.9 * level, ctx.currentTime);
    playing = true; nextIdx = 0;
    loopStart = ctx.currentTime + 0.08;
    scheduler();
    timer = setInterval(scheduler, 90);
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
    get ctx() { return ctx; },
    get analyser() { return analyser; },
    get bpm() { return song ? song.bpm : 120; },
    get song() { return song; },
    ready: load,
  };
}
