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
// Alive counterparts + a different casual clip for each (Thriller page
// structure, Kyle Dec 24): alive cast casual in the intro, transform
// into skeleton selves when the groove picks up, transform back alive
// at the epic ending while the song stops. Third entry is each one's
// arguing clip (Kyle, Dec 24): the beginning cast — crew and pirates —
// argue in facing pairs, each with a different argumentative
// animation, then get along (casual clips, facing front) just before
// the transform into the dance.
const ALIVE = {
  // 4th: uncertain/lost ending clip; 5th: their own laugh (Kyle, Dec 24)
  'players/skeleton_vickie': ['players/player_vickie', 'assets/animations/clap.glb', 'assets/animations/library/gestures/standing_arguing.glb', 'assets/animations/library/double-agent/looking_around.glb', 'assets/animations/library/elaines-quest-mixamo/laughing.glb'],
  'players/skeleton_kyle': ['players/player_kyle', 'assets/animations/library/mixamo-new/standing_thumbs_up.glb', 'assets/animations/library/gestures/angry_point.glb', 'assets/animations/library/double-agent/shrugging.glb', 'assets/animations/laugh.glb'],
  'players/skeleton_rochelle': ['players/player_rochelle', 'assets/animations/wave.glb', 'assets/animations/library/gestures/annoyed_head_shake.glb', 'assets/animations/library/gestures/surprised.glb', 'assets/animations/library/gestures/excited.glb'],
  'npc/skeleton_edward': ['npc/edward', 'assets/animations/library/mixamo-new/quick_informal_bow.glb', 'assets/animations/library/gestures/yelling.glb', 'assets/animations/library/mixamo-new/looking_down.glb', 'assets/animations/library/gestures/silly_dancing.glb'],
  'npc/skeleton_pirate_1': ['npc/pirate_1', 'assets/animations/laugh.glb', 'assets/animations/library/gestures/angry.glb', 'assets/animations/library/gestures/drunk_idle_variation.glb', 'assets/animations/library/elaines-quest/laugh.glb'],
  'npc/skeleton_tribal': ['npc/tribal_1', 'assets/animations/library/mixamo-new/salute.glb', 'assets/animations/library/gestures/shaking_head_no.glb', 'assets/animations/library/double-agent/looking_around_2.glb', 'assets/animations/library/gestures/standing_cheering.glb'],
};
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

// Full original travel (Kyle, Dec 24): the reconverted clips preserve
// the source hips X/Z at full scale. With rootTravel on, each part's
// hips track is shifted by the accumulated end displacement of the
// parts before it, so Part 2 starts exactly where Part 1 ended (and
// so on) instead of snapping back to the origin at every part change.
// The Thriller page loops seamlessly with no fade to black: the cast
// transforms alive where the dance ended and glides home during the
// epic ending, so the next alive intro starts in full view, no snap.

// Cannon/Sword celebrations leave rootTravel off and their retarget
// pins hips X/Z, so those dances stay in place.

export function createThriller({ THREE, loader, scene, retargetClip, snapshotRest, normalize, forceOpaque, loadClip, clipPath = n => 'assets/animations/library/thriller/' + n + '.glb', z = 0.6, y = 0, heightScale = 1, spread = 1.7, banner: showBanner = true, background = false, rootTravel = false, aliveCast = false }) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  let actors = null, building = null, active = false, waiting = false, token = 0, resolveDone = null;
  const bursts = [];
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
      async function loadForm(file, x, height, dz, offset) {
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
        return { file, wrap, model, hips, homeHips, mixer: new THREE.AnimationMixer(model), rest: snapshotRest(model), actions: {}, active: null, home: wrap.position.clone() };
      }
      for (const { file, x0, h0, dz, offset } of cast) { const x = x0 / 1.7 * spread, height = h0 * heightScale;
        const skel = await loadForm(file, x, height, dz, offset);
        const actor = { ...skel, skeleton: skel, alive: null, form: 'skeleton', offset, part: null, partDur: 0, carryEnds: {}, transformT: 1, flicker: null, argueYaw: 0, yawTarget: 0, resetFrom: null, resetStart: 0, resetDelay: 0, resetDur: 0 };
        if (aliveCast && ALIVE[file]) {
          actor.alive = await loadForm(ALIVE[file][0], x, height, dz, offset);
          actor.alive.casualPath = ALIVE[file][1];
          actor.alive.arguePath = ALIVE[file][2];
          actor.alive.endingPath = ALIVE[file][3];
          actor.alive.laughPath = ALIVE[file][4];
          actor.alive.wrap.visible = false;
        }
        list.push(actor);
      }
      // Arguing pairs (Kyle, Dec 24): front-row crew face the pirate/
      // tribal behind them and vice versa. Yaw is clamped so nobody
      // turns their back fully to the camera — profile-ish arguing
      // reads better than a turned back.
      if (aliveCast && list.length >= 6) {
        for (const [a, b] of [[0, 3], [1, 4], [2, 5]]) {
          for (const [me, other] of [[a, b], [b, a]]) {
            const dx = list[other].home.x - list[me].home.x;
            const dz = list[other].home.z - list[me].home.z;
            list[me].argueYaw = Math.max(-1.15, Math.min(1.15, Math.atan2(dx, dz)));
          }
        }
      }
      // Preload + retarget every part for every skeleton (no T-pose, no hitch mid-dance).
      for (const actor of list) {
        for (const [name] of PARTS) {
          const entry = await loadClip(clipPath(name));
          const clip = entry && retargetClip(actor.model, actor.rest, entry);
          if (clip) actor.actions[name] = actor.mixer.clipAction(clip);
        }
      }
      if (aliveCast) for (const actor of list) {
        if (!actor.alive) continue;
        for (const [key, path] of [['casual', actor.alive.casualPath], ['argue', actor.alive.arguePath], ['ending', actor.alive.endingPath], ['laugh', actor.alive.laughPath]]) {
          if (!path) continue;
          const entry = await loadClip(path);
          const clip = entry && retargetClip(actor.alive.model, actor.alive.rest, entry);
          if (!clip) continue;
          // Casual/arguing clips stay in place: pin hips X/Z to frame one.
          const track = clip.tracks.find(t => /hips\.position$/i.test(t.name));
          if (track) for (let k = 0; k < track.values.length; k += 3) {
            track.values[k] = track.values[0]; track.values[k + 2] = track.values[2];
          }
          actor.alive.actions[key] = actor.alive.mixer.clipAction(clip);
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
      actors = list;
      return list;
    })();
    return building;
  }

  function playPart(actor, name, speed = 1, { loop = false, fade = 0.35 } = {}) {
    actor.part = name;
    if (actor.alive) { actor.form = 'skeleton'; if (!actor.flicker) { actor.skeleton.wrap.visible = true; actor.alive.wrap.visible = false; } }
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
    // No previous action to blend from (first part / after a reset):
    // full weight immediately so nobody flashes a rest/T pose.
    if (!actor.active || actor.active === action) { action.setEffectiveWeight(1); action.play(); }
    else action.fadeIn(fade).play();
    if (actor.active && actor.active !== action) actor.active.fadeOut(fade);
    actor.active = action;
    actor.partDur = action.getClip().duration / speed;
    return actor.partDur;
  }

  function burstAt(pos, color = 0xffe2a8) {
    // Soft mist/glow burst covering the swap — no fade to black.
    if (!burstAt.tex) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d');
      const rg = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      rg.addColorStop(0, 'rgba(255,244,214,1)'); rg.addColorStop(.4, 'rgba(230,235,255,.55)'); rg.addColorStop(1, 'rgba(230,235,255,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
      burstAt.tex = new THREE.CanvasTexture(c);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: burstAt.tex, color, transparent: true, opacity: .72, depthWrite: false }));
    sp.position.copy(pos); sp.position.y = Math.max(.8, pos.y);
    sp.scale.set(.6, .6, 1); group.add(sp);
    bursts.push({ sp, t: 0 });
  }
  function playCasual(actor, index = 0, mode = 'casual') {
    if (!actor.alive) return 0;
    actor.part = mode;
    actor.form = 'alive';
    actor.yawTarget = mode === 'argue' ? actor.argueYaw : 0;
    if (!actor.flicker) { actor.skeleton.wrap.visible = false; actor.alive.wrap.visible = true; }
    const action = actor.alive.actions[mode] || actor.alive.actions.casual;
    if (!action) return 0;
    action.reset(); action.paused = false; action.timeScale = 1;
    action.setLoop(THREE.LoopRepeat, Infinity); action.clampWhenFinished = false;
    const dur = action.getClip().duration;
    action.time = (index * 0.83 + actor.offset) % dur; // desync the cast
    if (!actor.alive.active || actor.alive.active === action) { action.setEffectiveWeight(1); action.play(); }
    else action.fadeIn(.3).play();
    if (actor.alive.active && actor.alive.active !== action) actor.alive.active.fadeOut(.3);
    actor.alive.active = action;
    return dur;
  }
  // Swap every cast member between alive and skeleton form in place.
  // Ending swap carries the dance travel into the alive wrap so nobody
  // snaps back to formation; intro swap starts the dance from home.
  // Kyle, Dec 24: the transform flickers — alive and skeleton versions
  // strobe back and forth, faster and faster, settling on the new
  // form (update() drives the toggling; both mixers keep running so
  // neither pose freezes mid-flicker). Instant only for the posed
  // waiting state behind the play button.
  function transform(form, { instant = false } = {}) {
    for (const actor of actors || []) {
      if (!actor.alive || actor.form === form) continue;
      const from = form === 'alive' ? actor.skeleton : actor.alive;
      const to = form === 'alive' ? actor.alive : actor.skeleton;
      group.updateMatrixWorld(true);
      const hipsPos = from.hips ? from.hips.getWorldPosition(new THREE.Vector3()) : from.wrap.position.clone();
      if (form === 'alive') {
        to.wrap.position.set(
          to.home.x + (hipsPos.x - from.homeHips.x),
          to.home.y,
          to.home.z + (hipsPos.z - from.homeHips.z));
        to.wrap.rotation.y = 0;
        actor.yawTarget = 0;
      } else {
        to.wrap.position.copy(to.home);
      }
      actor.form = form;
      actor.transformT = 0;
      if (instant) {
        actor.flicker = null;
        from.wrap.visible = false;
        to.wrap.visible = true;
      } else {
        // Start on the old form; update() strobes to the new one.
        actor.flicker = { start: performance.now(), dur: 950, form };
        from.wrap.visible = true;
        to.wrap.visible = false;
      }
      burstAt(hipsPos, form === 'alive' ? 0xffd98a : 0xbdd2f2);
    }
  }

  function finish() {
    if (!active) return;
    active = false;
    token++;
    group.visible = false;
    if (banner) banner.style.display = 'none';
    waiting = false;
    for (const a of actors || []) {
      a.resetFrom = null; a.mixer.stopAllAction(); a.active = null; a.wrap.position.copy(a.home); a.wrap.scale.setScalar(1);
      a.flicker = null; a.yawTarget = 0;
      if (a.alive) { a.alive.mixer.stopAllAction(); a.alive.active = null; a.alive.wrap.position.copy(a.alive.home); a.alive.wrap.rotation.y = 0; a.alive.wrap.scale.setScalar(1); a.alive.wrap.visible = false; a.skeleton.wrap.visible = true; a.form = 'skeleton'; }
    }
    if (resolveDone) { const r = resolveDone; resolveDone = null; r(); }
  }
  function skip() { finish(); }

  // Plays Idle + Parts 1-4 back to back (~115s). Resolves when done or skipped.
  // Music-sync options: idleSeconds loops the Idle clip for exactly that
  // long (idleLoops passes, gently time-scaled) so Part 1 can land on a
  // musical cue; beatCounts + bpm time-scale each dance part to an exact
  // number of beats so every part starts on the beat.
  async function play({ only = null, speed = 1, idleSeconds = 0, idleLoops = 4, bpm = 0, beatCounts = null, onPart = null, syncNow = null, endingSeconds = 12, onTransform = null, onEnding = null, seamlessLoop = false } = {}) {
    const list = await build();
    if (!list.length || !list[0].actions.thriller_part_1) return;
    active = true; waiting = false;
    const my = ++token;
    group.visible = true;
    if (showBanner) ensureBanner().style.display = 'block';
    const done = new Promise(r => { resolveDone = r; });
    if (seamlessLoop && rootTravel && !aliveCast) {
      // No black frame and no snap: place each wrapper where the last
      // part actually ended, crossfade into Idle there, then glide the
      // wrapper home over the intro. On the first cycle travel is zero,
      // so this is a no-op. The camera follows hips world position, so
      // the actors stay centered throughout the glide.
      for (const actor of list) {
        const h = hipsWorld(actor);
        const dx = h.x - actor.homeHips.x, dz = h.z - actor.homeHips.z;
        if (Math.hypot(dx, dz) > 0.01) {
          actor.wrap.position.set(actor.home.x + dx, actor.home.y, actor.home.z + dz);
          actor.resetFrom = actor.wrap.position.clone();
          actor.resetStart = performance.now() / 1000;
          actor.resetDelay = 0.75;
          actor.resetDur = Math.max(4, (idleSeconds || 10) - 1.5);
        } else {
          actor.wrap.position.copy(actor.home);
          actor.resetFrom = null;
        }
      }
    }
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
      const structured = aliveCast && !only;
      if (structured) {
        // Alive intro (Kyle, Dec 24): crew and pirates start out
        // arguing in facing pairs, each with a different
        // argumentative animation, then get along — casual clips,
        // turning back to face front together — for the last few
        // seconds of the music intro. When the groove picks up they
        // flicker-transform into their skeleton selves and Part 1
        // lands on the beat.
        for (const actor of list) { actor.alive.wrap.position.copy(actor.alive.home); actor.alive.wrap.rotation.y = actor.argueYaw; }
        transform('alive', { instant: true });
        list.forEach((actor, i) => playCasual(actor, i, 'argue'));
        const introDur = idleSeconds > 0 ? idleSeconds : 8;
        if (onPart) onPart({ name: 'alive_intro', label: 'Alive Intro', dur: introDur, index: 0, total: 6, last: false });
        const getAlong = Math.min(3.4, introDur * 0.32);
        elapsedTarget += introDur;
        if (syncNow) await waitUntil(elapsedTarget - getAlong);
        else await new Promise(r => setTimeout(r, Math.max(0, (introDur - getAlong) * 1000)));
        if (!active || token !== my) return;
        list.forEach((actor, i) => playCasual(actor, i, 'casual')); // friends again
        if (syncNow) await waitUntil(elapsedTarget);
        else await new Promise(r => setTimeout(r, getAlong * 1000));
        if (!active || token !== my) return;
        transform('skeleton');
        if (onTransform) onTransform('skeleton');
      }
      const sequence = PARTS.map((p, i) => [...p, i]).filter(p => structured ? p[2] > 0 : (!only || p[0] === only));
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
      if (structured && active && token === my) {
        // Epic ending, no fade: transform back alive where the dance
        // ended, song stops (page callback), casual different
        // animations each while the finale ambience plays out.
        transform('alive');
        if (seamlessLoop) {
          // Seamless loop reset in full view: alive cast glides home
          // during the epic ending casual animations, finishing before
          // the next alive intro. Wall-clock timing in update().
          for (const actor of list) {
            if (!actor.alive) continue;
            actor.resetFrom = actor.alive.wrap.position.clone();
            actor.resetStart = performance.now() / 1000;
            actor.resetDelay = 1;
            actor.resetDur = Math.max(3, endingSeconds - 2.5);
          }
        }
        if (onTransform) onTransform('alive');
        if (onEnding) onEnding();
        // Uncertain/lost first — what just happened? — then everyone
        // laughs differently once it lands (Kyle, Dec 24).
        list.forEach((actor, i) => playCasual(actor, i, 'ending'));
        setTimeout(() => {
          if (active && token === my) list.forEach((actor, i) => playCasual(actor, i, 'laugh'));
        }, 4200);
        if (onPart) onPart({ name: 'alive_ending', label: 'Alive Ending', dur: endingSeconds, index: 5, total: 6, last: false });
        const endAt = performance.now() + endingSeconds * 1000;
        while (active && token === my && performance.now() < endAt)
          await new Promise(r => setTimeout(r, Math.min(100, Math.max(5, endAt - performance.now()))));
      }
      if (active && token === my) {
        if (seamlessLoop) {
          // Stay visible: next play() starts the alive intro at home.
          if (resolveDone) { const r = resolveDone; resolveDone = null; r(); }
        } else finish();
      }
    })();
    return done;
  }

  function update(dt) {
    if ((!active && !waiting) || !actors) return;
    for (const a of actors) {
      const cur = a.form === 'alive' && a.alive ? a.alive : a.skeleton;
      cur.mixer.update(dt);
      if (a.alive) {
        // Ease the alive wrap toward its facing (arguing partner or
        // front); during a transform flicker the other form's mixer
        // keeps running too so neither pose freezes mid-strobe.
        const dy = a.yawTarget - a.alive.wrap.rotation.y;
        if (Math.abs(dy) > 0.001) a.alive.wrap.rotation.y += dy * Math.min(1, dt * 3.4);
        if (a.flicker) {
          const other = a.flicker.form === 'alive' ? a.skeleton : a.alive;
          other.mixer.update(dt);
          const u = (performance.now() - a.flicker.start) / a.flicker.dur;
          const to = a.flicker.form === 'alive' ? a.alive : a.skeleton;
          const from = a.flicker.form === 'alive' ? a.skeleton : a.alive;
          if (u >= 1) {
            a.flicker = null;
            from.wrap.visible = false;
            to.wrap.visible = true;
            to.wrap.scale.setScalar(1);
          } else {
            // Strobe old/new, accelerating: phase grows quadratically.
            const showTo = Math.floor(u * u * 14 + u * 2) % 2 === 1 || u > 0.9;
            to.wrap.visible = showTo;
            from.wrap.visible = !showTo;
          }
        }
      }
      if (a.resetFrom) {
        const elapsed = performance.now() / 1000 - a.resetStart;
        const u = Math.max(0, Math.min(1, (elapsed - a.resetDelay) / Math.max(0.001, a.resetDur)));
        const k = u * u * (3 - 2 * u);
        cur.wrap.position.lerpVectors(a.resetFrom, cur.home, k);
        if (u >= 1) { cur.wrap.position.copy(cur.home); a.resetFrom = null; }
      }
      if (a.transformT < 1) {
        a.transformT = Math.min(1, a.transformT + dt / .55);
        cur.wrap.scale.setScalar(1 + .16 * Math.sin(Math.PI * a.transformT));
        if (a.transformT >= 1) cur.wrap.scale.setScalar(1);
      }
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.t += dt / .9;
      const k = Math.min(1, b.t);
      const sc = .6 + 2.1 * k;
      b.sp.scale.set(sc, sc * 1.25, 1);
      b.sp.material.opacity = .72 * (1 - k);
      if (b.t >= 1) { group.remove(b.sp); b.sp.material.dispose(); bursts.splice(i, 1); }
    }
  }

  // Waiting to start (no T-pose): alive cast casual behind the play
  // button on the Thriller page; skeleton Idle pose in celebrations.
  async function pose() {
    const list = await build();
    if (!list.length) return;
    group.visible = true;
    if (aliveCast) {
      waiting = true;
      transform('alive', { instant: true });
      list.forEach((actor, i) => playCasual(actor, i));
      return;
    }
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

  function current(actor) { return actor.form === 'alive' && actor.alive ? actor.alive : actor.skeleton; }
  function hipsWorld(actor) {
    group.updateMatrixWorld(true);
    const cur = current(actor);
    return cur.hips ? cur.hips.getWorldPosition(new THREE.Vector3()) : cur.wrap.position.clone();
  }
  // How far the formation has travelled from its home spots, in world
  // units — the camera director follows this so framing holds while
  // the dancers cross the dock.
  function travelOffset() {
    if (!actors || !actors.length) return { x: 0, z: 0 };
    let x = 0, z = 0;
    for (const a of actors) { const h = hipsWorld(a), cur = current(a); x += h.x - cur.homeHips.x; z += h.z - cur.homeHips.z; }
    return { x: x / actors.length, z: z / actors.length };
  }
  function actorTravel(i) {
    const a = actors && actors[i];
    if (!a) return { x: 0, z: 0 };
    const h = hipsWorld(a), cur = current(a);
    return { x: h.x - cur.homeHips.x, z: h.z - cur.homeHips.z };
  }

  return { play, skip, update, pose, transform, travelOffset, actorTravel, setY(v){group.position.y=v-y;}, preload: build, get active() { return active; }, positions() { return (actors || []).map(a => { const h = hipsWorld(a), cur = current(a); return { part: a.part, form: a.form, flickering: !!a.flicker, yaw: a.alive ? +a.alive.wrap.rotation.y.toFixed(3) : 0, file: cur.file, offset: a.offset, x: +cur.wrap.position.x.toFixed(3), z: +cur.wrap.position.z.toFixed(3), homeX: +cur.home.x.toFixed(3), homeZ: +cur.home.z.toFixed(3), hipsX: +h.x.toFixed(3), hipsY: +h.y.toFixed(3), hipsZ: +h.z.toFixed(3), travelX: +(h.x - cur.homeHips.x).toFixed(3), travelZ: +(h.z - cur.homeHips.z).toFixed(3), resetting: !!a.resetFrom }; }); }, parts: PARTS.map(p => p[1]) };
}
