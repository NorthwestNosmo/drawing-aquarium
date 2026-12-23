// Cast: decides which drawings are on the big screen, shared by the ocean and the countryside.
//
// - Keeps the scene filled to `fill` creatures. When there aren't enough drawings, the same drawing can
//   appear up to 3 times, each copy a different size (normal, small, big).
// - Every `rotate` seconds one creature leaves off the nearest edge and a different drawing (or a copy at
//   a size not on screen) comes in from the opposite side, so every drawing gets its turn.
// - A new upload comes in straight away. If that overfills the scene, the longest-shown creature leaves.
//
// The scene supplies:
//   prepare(item, img) -> rig or null       build whatever the scene needs once per drawing
//   spawn(d, slot, how) -> creature          how: { place: true } | { side: -1|1 } (enter from that edge) | { fresh: true } (new upload)
//   exit(creature, side)                     walk/swim off that edge (-1 left, 1 right), then call cast.gone(creature)
//   fade(creature)                           drawing deleted: fade out, then call cast.gone(creature)
//   xOf(creature), width()                   to find the nearest edge
window.Cast = function (o) {
  const SLOTS = 3;                       // copies per drawing; slot 0 normal, 1 small, 2 big
  const drawings = new Map();            // id -> { item, img, rig, rnd, lastShown, ready }
  const live = new Set();                // creatures on screen (including ones on their way out)
  let rotateT = o.rotate, refillT = 0;
  let clock = 0;                         // scene time (advances with tick, so a paused tab doesn't count)
  const now = () => clock;

  const active = () => [...live].filter((c) => !c._cast.out);
  const target = () => Math.min(o.fill, [...drawings.values()].filter((d) => d.ready).length * SLOTS);

  function load(item, then) {
    if (drawings.has(item.id)) return;
    const d = { item, img: new Image(), rig: null, rnd: 0.9 + Math.random() * 0.2, lastShown: -1, ready: false };
    drawings.set(item.id, d);
    d.img.onload = () => {
      if (drawings.get(item.id) !== d) return; // deleted while loading
      try { d.rig = o.prepare(item, d.img); } catch (e) { console.warn(e); }
      d.ready = true;
      then(d);
    };
    d.img.src = item.src;
  }

  // slots of a drawing that are on screen (or still leaving)
  const busySlots = (id) => new Set([...live].filter((c) => c._cast.id === id).map((c) => c._cast.slot));

  // the best drawing + size to bring on next: drawings not on screen first, then the longest unseen
  function nextCandidate() {
    let best = null;
    for (const d of drawings.values()) {
      if (!d.ready) continue;
      const busy = busySlots(d.item.id);
      if (busy.size >= SLOTS) continue;
      const slot = [0, 1, 2].find((s) => !busy.has(s));
      const score = busy.size * 1e6 + d.lastShown + Math.random();
      if (!best || score < best.score) best = { d, slot, score };
    }
    return best;
  }

  function put(d, slot, how) {
    const c = o.spawn(d, slot, how);
    c._cast = { id: d.item.id, slot, born: now(), out: false };
    d.lastShown = now();
    live.add(c);
    return c;
  }

  // the creature that has been on screen longest (not one that only just arrived)
  function longestShown(minAge) {
    let pick = null;
    for (const c of active()) if (now() - c._cast.born >= minAge && (!pick || c._cast.born < pick._cast.born)) pick = c;
    return pick;
  }
  function sendOff(c) {
    c._cast.out = true;
    const side = o.xOf(c) < o.width() / 2 ? -1 : 1;
    o.exit(c, side);
    return side;
  }

  const cast = {
    /** Full list of this scene's drawings (oldest first). Fills the scene in place, no entrances. */
    sync(items) {
      const ids = new Set(items.map((i) => i.id));
      for (const id of [...drawings.keys()]) if (!ids.has(id)) cast.remove(id);
      const pending = items.filter((i) => !drawings.has(i.id));
      let left = pending.length;
      const fillUp = () => {
        // newest drawings first, then copies at other sizes
        const ready = [...drawings.values()].filter((d) => d.ready).reverse();
        for (let slot = 0; slot < SLOTS; slot++) for (const d of ready) {
          if (active().length >= target()) return;
          if (!busySlots(d.item.id).has(slot)) put(d, slot, { place: true });
        }
      };
      if (!left) fillUp();
      for (const item of pending) load(item, () => { if (--left === 0) fillUp(); });
    },
    /** A brand-new upload: show it now. */
    add(item) {
      load(item, (d) => {
        put(d, 0, { fresh: true });
        if (active().length > target()) { const old = longestShown(0); if (old && old._cast.id !== d.item.id) sendOff(old); }
      });
    },
    /** A drawing was deleted: every copy fades out. */
    remove(id) {
      drawings.delete(id);
      for (const c of live) if (c._cast.id === id && !c._cast.faded) { c._cast.faded = true; c._cast.out = true; o.fade(c); }
    },
    /** The scene calls this when a creature has left the screen or faded away. */
    gone(c) { live.delete(c); },
    tick(dt) {
      clock += dt; rotateT -= dt; refillT -= dt;
      // top up (after a delete, or when copies are allowed again): one entrance every few seconds
      if (refillT <= 0 && active().length < target()) {
        refillT = 3;
        const n = nextCandidate();
        if (n) put(n.d, n.slot, { side: Math.random() < 0.5 ? -1 : 1 });
      }
      // rotation: one leaves, another comes in from the opposite side
      if (rotateT <= 0) {
        rotateT = o.rotate * (0.8 + Math.random() * 0.4);
        const out = longestShown(o.rotate);
        if (!out) return;
        const outDrawing = drawings.get(out._cast.id);
        out._cast.out = true;                       // so its size counts as taken while it walks off
        const n = nextCandidate();
        out._cast.out = false;
        if (!n || (n.d === outDrawing && busySlots(n.d.item.id).size === 1 && n.slot === out._cast.slot)) return;
        const side = sendOff(out);
        put(n.d, n.slot, { side: -side });
      }
    },
    get count() { return active().length; },
    get live() { return live; },
  };
  return cast;
};
