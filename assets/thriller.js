// S.S. Wildberry — full Thriller dance celebration.
// Skeleton Mom, Son and Bonus Daughter perform Thriller Idle + Parts 1-4
// (Mixamo, from Kyle's Drive) in sequence. Tap the banner to skip.
const PARTS = [
  ['thriller_idle', 'Thriller Idle'],
  ['thriller_part_1', 'Thriller Part 1'],
  ['thriller_part_2', 'Thriller Part 2'],
  ['thriller_part_3', 'Thriller Part 3'],
  ['thriller_part_4', 'Thriller Part 4'],
];
const SKELETONS = [
  ['skeleton_vickie', -1.7, 1.62],
  ['skeleton_kyle', 0, 1.78],
  ['skeleton_rochelle', 1.7, 1.66],
];
// Background dancers (Thriller page): file, x, height, seconds of phase
// offset into each part. Kyle: no real delay, very slight at most, and
// they fill the space between the main three — Edward in the Mom/Son
// gap, pirate in the Son/Bonus Daughter gap, tribal closing the row,
// so all six sit evenly spaced (front/back alternating) across the dock.
const BACKGROUND = [
  ['npc/skeleton_edward', -0.85, 1.74, 0.02],
  ['npc/skeleton_pirate_1', 0.85, 1.72, 0.04],
  ['npc/skeleton_tribal', 2.55, 1.70, 0.06],
];

// Simulated root travel: the converted clips are in-place (hips XZ was
// stripped), so the wrapper steps forward/sideways/back in short beat-length
// pulses with holds between, returning to formation before each part ends.
// Waypoints: [fraction of part, sideways x, forward z] (forward = +z, to camera).
const TRAVEL = {
  thriller_idle:  [[0,0,0],[.30,.14,.10],[.58,-.14,.10],[.82,0,0]],
  thriller_part_1:[[0,0,0],[.14,0,.48],[.32,.38,.48],[.50,.38,0],[.68,-.38,0],[.84,0,0]],
  thriller_part_2:[[0,0,0],[.16,-.42,.12],[.34,-.42,.52],[.52,.42,.52],[.70,.42,0],[.86,0,0]],
  thriller_part_3:[[0,0,0],[.15,0,.58],[.33,-.36,.58],[.51,-.36,.05],[.69,.36,.05],[.85,0,0]],
  thriller_part_4:[[0,0,0],[.14,.40,.15],[.30,.40,.60],[.46,-.40,.60],[.62,-.40,.10],[.78,0,0]],
};
const smooth01 = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
// Two half-steps with a hold between, so travel reads as steps, not sliding.
function stepped(u) {
  if (u <= 0) return 0; if (u >= 1) return 1;
  if (u < .38) return .5 * smooth01(u / .38);
  if (u < .62) return .5;
  return .5 + .5 * smooth01((u - .62) / .38);
}
function travelOffset(name, t, dur) {
  const pts = TRAVEL[name]; if (!pts || !dur) return [0, 0];
  const f = Math.max(0, Math.min(1, t / dur));
  let i = 0; while (i + 1 < pts.length && f >= pts[i + 1][0]) i++;
  if (i === 0) return [pts[0][1], pts[0][2]];
  const [f1, x1, z1] = pts[i], [f0, x0, z0] = pts[i - 1];
  // Move in a ~1s stepped pulse starting at the waypoint, then hold.
  const u = stepped((f - f1) * dur / 1.0);
  return [x0 + (x1 - x0) * u, z0 + (z1 - z0) * u];
}

export function createThriller({ THREE, loader, scene, retargetClip, snapshotRest, normalize, forceOpaque, loadClip, clipPath = n => 'assets/animations/library/thriller/' + n + '.glb', z = 0.6, y = 0, heightScale = 1, spread = 1.7, banner: showBanner = true, background = false, travel = false }) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  let actors = null, building = null, active = false, token = 0, resolveDone = null;
  let banner = null;

  function ensureBanner() {
    if (banner) return banner;
    banner = document.createElement('div');
    banner.id = 'thrillerBanner';
    banner.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:60;' +
      'background:rgba(16,32,44,.88);color:#f4ecd8;border:2px solid #e8a33d;border-radius:999px;' +
      'padding:10px 22px;font:600 17px Georgia,serif;cursor:pointer;display:none;text-align:center;' +
      'box-shadow:0 6px 24px rgba(0,0,0,.35);user-select:none;-webkit-user-select:none';
    banner.textContent = 'Skeleton Thriller — tap to skip';
    banner.addEventListener('pointerdown', e => { e.stopPropagation(); skip(); });
    document.body.appendChild(banner);
    return banner;
  }

  async function build() {
    if (actors) return actors;
    if (building) return building;
    building = (async () => {
      const list = [];
      const cast = SKELETONS.map(([file, x0, h0]) => ({ file: 'players/' + file, x0, h0, dz: 0, offset: 0 }));
      if (background) for (const [file, x0, h0, offset] of BACKGROUND)
        cast.push({ file, x0, h0, dz: -1.25, offset });
      for (const { file, x0, h0, dz, offset } of cast) { const x = x0 / 1.7 * spread, height = h0 * heightScale;
        const gltf = await loader.loadAsync('./assets/library/characters/' + file + '.glb');
        const model = gltf.scene;
        forceOpaque(model);
        // No swords in the dance: pirate models carry a separate sword
        // mesh (skeleton Edward / skeleton pirate) — hide it here only,
        // the library models keep their swords everywhere else.
        model.traverse(o => { if (/sword/i.test(o.name || '')) o.visible = false; });
        if (offset) model.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) if (m.color) m.color.multiply(new THREE.Color(0.70, 0.77, 0.94)); } }); // night-fog tint, back row
        model.traverse(o => { if (o.isMesh) o.castShadow = true; });
        const wrap = normalize(model, height);
        wrap.position.set(x, y + height * 0.025, z + dz);
        group.add(wrap);
        list.push({ wrap, model, mixer: new THREE.AnimationMixer(model), rest: snapshotRest(model), actions: {}, active: null, offset, home: wrap.position.clone(), part: null, partDur: 0 });
      }
      // Preload + retarget every part for every skeleton (no T-pose, no hitch mid-dance).
      for (const actor of list) {
        for (const [name] of PARTS) {
          const entry = await loadClip(clipPath(name));
          const clip = entry && retargetClip(actor.model, actor.rest, entry);
          if (clip) actor.actions[name] = actor.mixer.clipAction(clip);
        }
      }
      actors = list;
      return list;
    })();
    return building;
  }

  function playPart(actor, name, speed = 1, { loop = false, fade = 0.35 } = {}) {
    actor.part = name;
    const action = actor.actions[name];
    if (!action) return 0;
    action.reset();
    action.paused = false;
    action.timeScale = speed;
    if (loop || actor.offset) { // Idle hold loops; back row phase-shifted, wraps inside the part
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      if (actor.offset) action.time = actor.offset % action.getClip().duration;
    } else {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    action.fadeIn(fade).play();
    if (actor.active && actor.active !== action) actor.active.fadeOut(fade);
    actor.active = action;
    actor.partDur = action.getClip().duration / speed;
    return actor.partDur;
  }

  function finish() {
    if (!active) return;
    active = false;
    token++;
    group.visible = false;
    if (banner) banner.style.display = 'none';
    for (const a of actors || []) { a.mixer.stopAllAction(); a.active = null; a.wrap.position.copy(a.home); }
    if (resolveDone) { const r = resolveDone; resolveDone = null; r(); }
  }
  function skip() { finish(); }

  // Plays Idle + Parts 1-4 back to back (~115s). Resolves when done or skipped.
  // Music-sync options: idleSeconds loops the Idle clip for exactly that
  // long (idleLoops passes, gently time-scaled) so Part 1 can land on a
  // musical cue; beatCounts + bpm time-scale each dance part to an exact
  // number of beats so every part starts on the beat.
  async function play({ only = null, speed = 1, idleSeconds = 0, idleLoops = 4, bpm = 0, beatCounts = null, onPart = null, syncNow = null } = {}) {
    const list = await build();
    if (!list.length || !list[0].actions.thriller_part_1) return;
    active = true;
    const my = ++token;
    group.visible = true;
    if (showBanner) ensureBanner().style.display = 'block';
    const done = new Promise(r => { resolveDone = r; });
    const syncStart = syncNow ? syncNow() : 0;
    const perfStart = performance.now();
    let elapsedTarget = 0;
    const waitUntil = async target => {
      let lastSync = -Infinity, lastSyncPerf = 0;
      while (active && token === my) {
        const perfElapsed = (performance.now() - perfStart) / 1000;
        const syncElapsed = syncNow ? syncNow() - syncStart : 0;
        if (syncElapsed > lastSync + 0.001) { lastSync = syncElapsed; lastSyncPerf = perfElapsed; }
        // Follow the music clock while it advances, even if page timers
        // run ahead of it. Only fall back to real time if the music
        // clock stalls (stopped) or wraps at its loop point.
        let elapsed = syncElapsed;
        if (!syncNow || syncElapsed < 0) elapsed = perfElapsed;
        else if (perfElapsed - lastSyncPerf > 1.5) elapsed = syncElapsed + (perfElapsed - lastSyncPerf);
        const remaining = target - elapsed;
        if (remaining <= 0) return;
        await new Promise(r => setTimeout(r, Math.min(50, Math.max(5, remaining * 1000))));
      }
    };
    (async () => {
      const sequence = PARTS.map((p, i) => [...p, i]).filter(p => !only || p[0] === only);
      for (let pi = 0; pi < sequence.length; pi++) {
        const [name, label, index] = sequence[pi];
        if (!active || token !== my) return;
        if (banner) banner.textContent = 'Skeleton ' + label + ' — tap to skip';

        const clipDur = list[0].actions[name] ? list[0].actions[name].getClip().duration : 0;
        let dur = 0, partSpeed = speed, loop = false;
        const synced = idleSeconds > 0 || (bpm > 0 && beatCounts);
        if (name === 'thriller_idle' && idleSeconds > 0 && clipDur > 0) {
          // Hold in Idle for as long as the music needs: loop it
          // idleLoops times, time-scaled to fill idleSeconds exactly.
          partSpeed = clipDur / (idleSeconds / Math.max(1, idleLoops));
          loop = true;
          dur = idleSeconds;
        } else if (bpm > 0 && beatCounts && beatCounts[index] && clipDur > 0) {
          dur = beatCounts[index] * 60 / bpm;
          partSpeed = clipDur / dur;
        }
        for (const actor of list) {
          const played = playPart(actor, name, partSpeed, { loop, fade: synced ? 0.18 : 0.35 });
          if (!dur) dur = Math.max(dur, played);
        }
        if (onPart) onPart({ name, label, dur, index: pi, total: sequence.length, last: pi === sequence.length - 1 });
        // Synced playback waits until the music clock reaches the
        // cumulative beat target, so the next part starts exactly on
        // its beat even if timers drift; unsynced keeps the old
        // 300ms crossfade overlap.
        elapsedTarget += dur;
        if (synced && syncNow) await waitUntil(elapsedTarget);
        else await new Promise(r => setTimeout(r, Math.max(0, dur * 1000 - (synced ? 0 : 300))));
      }
      if (active && token === my) finish();
    })();
    return done;
  }

  function update(dt) {
    if (!active || !actors) return;
    for (const a of actors) {
      a.mixer.update(dt);
      if (travel && a.active && a.part) {
        // Back row steps with the main three: barely delayed, near-full size.
        const delay = a.offset ? .04 : 0, amp = a.offset ? .9 : 1;
        const t = Math.max(0, a.active.time / (a.active.timeScale || 1) - delay);
        const [ox, oz] = travelOffset(a.part, t, a.partDur);
        a.wrap.position.set(a.home.x + ox * amp, a.home.y, a.home.z + oz * amp);
      }
    }
  }

  // Show the crew frozen in the opening Thriller Idle pose, waiting to
  // start (no T-pose). play() takes over from here.
  async function pose() {
    const list = await build();
    if (!list.length) return;
    group.visible = true;
    for (const actor of list) {
      const action = actor.actions.thriller_idle;
      if (!action) continue;
      action.reset();
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.paused = true;
      action.play();
      actor.mixer.update(0);
      actor.active = action;
    }
  }

  return { play, skip, update, pose, setY(v){group.position.y=v-y;}, preload: build, get active() { return active; }, positions() { return (actors || []).map(a => ({ part: a.part, offset: a.offset, x: +a.wrap.position.x.toFixed(3), z: +a.wrap.position.z.toFixed(3), homeX: +a.home.x.toFixed(3), homeZ: +a.home.z.toFixed(3) })); }, parts: PARTS.map(p => p[1]) };
}
