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
// Alive counterparts for the very end (Kyle, Dec 24): the whole cast
// transforms back to life, the song stops, and each one idles
// casually with a different animation. Order matches the cast:
// Mom, Son, Bonus Daughter, Edward, Pirate, Tribal.
const ALIVE = [
  ['players/player_vickie', 'assets/animations/clap.glb', 'clap'],
  ['players/player_kyle', 'assets/animations/library/mixamo-new/standing_thumbs_up.glb', 'thumbs up'],
  ['players/player_rochelle', 'assets/animations/wave.glb', 'wave'],
  ['npc/edward', 'assets/animations/library/mixamo-new/quick_informal_bow.glb', 'bow'],
  ['npc/pirate_1', 'assets/animations/laugh.glb', 'laugh'],
  ['npc/tribal_1', 'assets/animations/library/mixamo-new/salute.glb', 'salute'],
];

// Full original travel (Kyle, Dec 24): the reconverted clips preserve
// the source hips X/Z at full scale. With rootTravel on, each part's
// hips track is shifted by the accumulated end displacement of the
// parts before it, so Part 2 starts exactly where Part 1 ended (and
// so on) instead of snapping back to the origin at every part change.
// The cycle reset back to formation happens at the loop point,
// under the finale mist and animal celebration (no fade to black).
// Cannon/Sword celebrations leave rootTravel off and their retarget
// pins hips X/Z, so those dances stay in place.

export function createThriller({ THREE, loader, scene, retargetClip, snapshotRest, normalize, forceOpaque, loadClip, clipPath = n => 'assets/animations/library/thriller/' + n + '.glb', z = 0.6, y = 0, heightScale = 1, spread = 1.7, banner: showBanner = true, background = false, rootTravel = false, aliveEnding = false }) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  let actors = null, aliveActors = null, building = null, active = false, token = 0, resolveDone = null;
  let aliveActive = false, transformT = 99; const transformFx = [];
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
        let hips = null;
        model.traverse(o => { if (!hips && o.isBone && /hips$/i.test(o.name)) hips = o; });
        group.updateMatrixWorld(true);
        const homeHips = hips ? hips.getWorldPosition(new THREE.Vector3()) : wrap.position.clone();
        list.push({ wrap, model, hips, homeHips, mixer: new THREE.AnimationMixer(model), rest: snapshotRest(model), actions: {}, active: null, offset, home: wrap.position.clone(), part: null, partDur: 0, carryEnds: {} });
      }
      // Preload + retarget every part for every skeleton (no T-pose, no hitch mid-dance).
      for (const actor of list) {
        for (const [name] of PARTS) {
          const entry = await loadClip(clipPath(name));
          const clip = entry && retargetClip(actor.model, actor.rest, entry);
          if (clip) actor.actions[name] = actor.mixer.clipAction(clip);
        }
      }
      if (rootTravel) {
        // Carry offsets: bake the accumulated travel into each part's
        // hips track (local units, so each dancer travels at their own
        // full scale). All three local components are carried: some
        // rigs (Skeleton Mom) have a rotated armature, so world-forward
        // travel lives in the track's local Y, not Z. Crossfades then
        // blend between identical world positions at part boundaries —
        // no snap, no wrapper jump.
        for (const actor of list) {
          const carry = [0, 0, 0];
          for (const [name] of PARTS) {
            const action = actor.actions[name];
            const track = action && action.getClip().tracks.find(t => /hips\.position$/i.test(t.name));
            if (track && track.values.length >= 6) {
              const v = track.values, n = v.length;
              const endD = [v[n - 3] - v[0], v[n - 2] - v[1], v[n - 1] - v[2]];
              for (let i = 0; i < n; i += 3) { v[i] += carry[0]; v[i + 1] += carry[1]; v[i + 2] += carry[2]; }
              carry[0] += endD[0]; carry[1] += endD[1]; carry[2] += endD[2];
            }
            actor.carryEnds[name] = { x: carry[0], y: carry[1], z: carry[2] };
          }
        }
      }
      if (aliveEnding) {
        // Preload the alive cast hidden, standing at the same home
        // spots; transformAlive() moves each one to wherever their
        // skeleton finished the dance and swaps them in.
        aliveActors = [];
        for (let i = 0; i < list.length && i < ALIVE.length; i++) {
          const [file, clipFile, clipName] = ALIVE[i];
          const home = list[i].home;
          const gltf = await loader.loadAsync('./assets/library/characters/' + file + '.glb');
          const model = gltf.scene;
          forceOpaque(model);
          model.traverse(o => { if (/sword/i.test(o.name || '')) o.visible = false; });
          if (list[i].offset) model.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of ms) if (m.color) m.color.multiply(new THREE.Color(0.82, 0.86, 1.0)); } });
          model.traverse(o => { if (o.isMesh) o.castShadow = true; });
          const height = (i < SKELETONS.length ? SKELETONS[i][2] : BACKGROUND[i - SKELETONS.length][2]) * heightScale;
          const wrap = normalize(model, height);
          wrap.position.copy(home);
          wrap.visible = false;
          group.add(wrap);
          const entry = await loadClip(clipFile);
          const clip = entry && retargetClip(model, snapshotRest(model), entry);
          const mixer = new THREE.AnimationMixer(model);
          let action = null;
          if (clip) {
            // Casual clips stay in place: pin hips X/Z to the first
            // frame so nobody drifts off their spot while idling.
            const track = clip.tracks.find(t => /hips\.position$/i.test(t.name));
            if (track) for (let k = 0; k < track.values.length; k += 3) {
              track.values[k] = track.values[0]; track.values[k + 2] = track.values[2];
            }
            action = mixer.clipAction(clip);
            action.setLoop(THREE.LoopRepeat, Infinity);
          }
          aliveActors.push({ wrap, model, mixer, action, clipName, file, home: home.clone() });
        }
        // Golden burst rings + flash for the transformation moment.
        for (let i = 0; i < aliveActors.length; i++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 40),
            new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0 }));
          ring.rotation.x = Math.PI / 2;
          ring.visible = false;
          group.add(ring);
          transformFx.push(ring);
        }
        const flash = new THREE.PointLight(0xffe2a8, 0, 14, 1.6);
        flash.position.set(0.4, 2.2, z + 2.5);
        group.add(flash);
        transformFx.flash = flash;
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
    if (loop) { // Idle hold loops for the music intro
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    } else {
      // Parts play once and clamp on the end pose. The back row's tiny
      // phase offset must not wrap them back to the part's start (that
      // would snap their travel home for the last few hundredths).
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    if (actor.offset) action.time = actor.offset % action.getClip().duration;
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
    aliveActive = false;
    for (const a of actors || []) { a.mixer.stopAllAction(); a.active = null; a.wrap.position.copy(a.home); a.wrap.visible = true; }
    for (const a of aliveActors || []) { a.mixer.stopAllAction(); a.wrap.visible = false; a.wrap.scale.setScalar(1); }
    for (const ring of transformFx) ring.visible = false;
    if (transformFx.flash) transformFx.flash.intensity = 0;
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
    aliveActive = false;
    for (const a of list) a.wrap.visible = true;
    for (const a of aliveActors || []) { a.mixer.stopAllAction(); a.wrap.visible = false; }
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
    if (aliveActive) {
      transformT += dt;
      const k = Math.min(1, transformT / 0.55);
      const pop = 0.82 + 0.26 * Math.sin(k * Math.PI * 0.72) + 0.10 * k; // overshoot, settle at 1
      (aliveActors || []).forEach((a, i) => {
        a.mixer.update(dt);
        a.wrap.scale.setScalar(transformT < 0.55 ? pop : 1);
        const ring = transformFx[i];
        if (ring) {
          const rk = Math.min(1, Math.max(0, (transformT - i * 0.05) / 0.9));
          ring.visible = rk > 0 && rk < 1;
          ring.position.set(a.wrap.position.x, 0.06 + rk * 1.5, a.wrap.position.z);
          const rs = 0.5 + rk * 1.7;
          ring.scale.set(rs, rs, 1);
          ring.material.opacity = 0.95 * (1 - rk);
        }
      });
      if (transformFx.flash) transformFx.flash.intensity = 60 * Math.max(0, 1 - transformT / 0.8);
      return;
    }
    for (const a of actors) a.mixer.update(dt);
  }

  // The very end: skeletons transform into their alive counterparts
  // right where the dance finished, each settling into a different
  // casual animation. The caller stops the song; this holds until
  // skip()/play() resets the cast for the next cycle.
  async function transformAlive() {
    const list = await build();
    if (!aliveActors || !aliveActors.length) return false;
    group.visible = true;
    active = true;
    aliveActive = true;
    transformT = 0;
    list.forEach((skel, i) => {
      const alive = aliveActors[i];
      if (!alive) return;
      const h = hipsWorld(skel);
      alive.wrap.position.set(
        alive.home.x + (h.x - skel.homeHips.x),
        alive.home.y,
        alive.home.z + (h.z - skel.homeHips.z));
      skel.mixer.stopAllAction();
      skel.active = null;
      skel.wrap.visible = false;
      alive.wrap.visible = true;
      if (alive.action) {
        alive.action.reset();
        alive.action.time = (i * 0.37) % Math.max(0.1, alive.action.getClip().duration);
        alive.action.fadeIn(0.25).play();
      }
      alive.mixer.update(0);
    });
    return true;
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

  function hipsWorld(actor) {
    group.updateMatrixWorld(true);
    return actor.hips ? actor.hips.getWorldPosition(new THREE.Vector3()) : actor.wrap.position.clone();
  }
  // How far the formation has travelled from its home spots, in world
  // units — the camera director follows this so framing holds while
  // the dancers cross the dock.
  function travelOffset() {
    if (!actors || !actors.length) return { x: 0, z: 0 };
    let x = 0, z = 0;
    for (const a of actors) { const h = hipsWorld(a); x += h.x - a.homeHips.x; z += h.z - a.homeHips.z; }
    return { x: x / actors.length, z: z / actors.length };
  }
  function actorTravel(i) {
    const a = actors && actors[i];
    if (!a) return { x: 0, z: 0 };
    const h = hipsWorld(a);
    return { x: h.x - a.homeHips.x, z: h.z - a.homeHips.z };
  }

  return { play, skip, update, pose, transformAlive, travelOffset, actorTravel, get aliveActive() { return aliveActive; }, aliveState() { return (aliveActors || []).map(a => ({ file: a.file, clip: a.clipName, visible: a.wrap.visible, x: +a.wrap.position.x.toFixed(3), z: +a.wrap.position.z.toFixed(3), time: a.action ? +a.action.time.toFixed(3) : null })); }, setY(v){group.position.y=v-y;}, preload: build, get active() { return active; }, positions() { if (aliveActive && aliveActors) return aliveActors.map(a => ({ part: 'alive_ending', offset: 0, x: +a.wrap.position.x.toFixed(3), z: +a.wrap.position.z.toFixed(3), homeX: +a.home.x.toFixed(3), homeZ: +a.home.z.toFixed(3), hipsX: +a.wrap.position.x.toFixed(3), hipsY: 0.85, hipsZ: +a.wrap.position.z.toFixed(3), travelX: +(a.wrap.position.x - a.home.x).toFixed(3), travelZ: +(a.wrap.position.z - a.home.z).toFixed(3) })); return (actors || []).map(a => { const h = hipsWorld(a); return { part: a.part, offset: a.offset, x: +a.wrap.position.x.toFixed(3), z: +a.wrap.position.z.toFixed(3), homeX: +a.home.x.toFixed(3), homeZ: +a.home.z.toFixed(3), hipsX: +h.x.toFixed(3), hipsY: +h.y.toFixed(3), hipsZ: +h.z.toFixed(3), travelX: +(h.x - a.homeHips.x).toFixed(3), travelZ: +(h.z - a.homeHips.z).toFixed(3) }; }); }, parts: PARTS.map(p => p[1]) };
}
