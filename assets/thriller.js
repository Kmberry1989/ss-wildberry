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

export function createThriller({ THREE, loader, scene, retargetClip, snapshotRest, normalize, forceOpaque, loadClip, clipPath = n => 'assets/animations/library/thriller/' + n + '.glb', z = 0.6, y = 0, heightScale = 1, spread = 1.7, banner: showBanner = true }) {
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
      for (const [file, x0, h0] of SKELETONS) { const x = x0 / 1.7 * spread, height = h0 * heightScale;
        const gltf = await loader.loadAsync('./assets/library/characters/players/' + file + '.glb');
        const model = gltf.scene;
        forceOpaque(model);
        model.traverse(o => { if (o.isMesh) o.castShadow = true; });
        const wrap = normalize(model, height);
        wrap.position.set(x, y + height * 0.025, z);
        group.add(wrap);
        list.push({ wrap, model, mixer: new THREE.AnimationMixer(model), rest: snapshotRest(model), actions: {}, active: null });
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

  function playPart(actor, name, speed = 1) {
    const action = actor.actions[name];
    if (!action) return 0;
    action.reset();
    action.timeScale = speed;
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.fadeIn(0.35).play();
    if (actor.active && actor.active !== action) actor.active.fadeOut(0.35);
    actor.active = action;
    return action.getClip().duration / speed;
  }

  function finish() {
    if (!active) return;
    active = false;
    token++;
    group.visible = false;
    if (banner) banner.style.display = 'none';
    for (const a of actors || []) { a.mixer.stopAllAction(); a.active = null; }
    if (resolveDone) { const r = resolveDone; resolveDone = null; r(); }
  }
  function skip() { finish(); }

  // Plays Idle + Parts 1-4 back to back (~115s). Resolves when done or skipped.
  async function play({ only = null, speed = 1, onPart = null } = {}) {
    const list = await build();
    if (!list.length || !list[0].actions.thriller_part_1) return;
    active = true;
    const my = ++token;
    group.visible = true;
    if (showBanner) ensureBanner().style.display = 'block';
    const done = new Promise(r => { resolveDone = r; });
    (async () => {
      const parts = PARTS.filter(p => !only || p[0] === only);
      for (let pi = 0; pi < parts.length; pi++) {
        const [name, label] = parts[pi];
        if (!active || token !== my) return;
        if (banner) banner.textContent = 'Skeleton ' + label + ' — tap to skip';
        let dur = 0;
        for (const actor of list) dur = Math.max(dur, playPart(actor, name, speed));
        if (onPart) onPart({ name, label, dur, index: pi, total: parts.length, last: pi === parts.length - 1 });
        await new Promise(r => setTimeout(r, Math.max(0, dur * 1000 - 300)));
      }
      if (active && token === my) finish();
    })();
    return done;
  }

  function update(dt) {
    if (!active || !actors) return;
    for (const a of actors) a.mixer.update(dt);
  }

  return { play, skip, update, setY(v){group.position.y=v-y;}, preload: build, get active() { return active; }, parts: PARTS.map(p => p[1]) };
}
