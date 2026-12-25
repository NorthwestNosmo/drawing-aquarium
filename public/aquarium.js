// Live aquarium view. URL options:
//   ?ambient=4    number of built-in fish (fewer once drawings arrive, never below 2)
//   ?jelly=3      number of jellyfish
//   ?fill=12      drawn creatures kept on screen (copies at other sizes fill gaps)
//   ?rotate=25    seconds between one drawing swimming off and another swimming on
//   ?hint=0       hide the "add your fish" label
//   ?size=1       scale all fish
(function () {
  const params = new URLSearchParams(location.search);
  const AMBIENT = +(params.get('ambient') ?? 4);
  const JELLIES = +(params.get('jelly') ?? 3);
  const FILL = +(params.get('fill') ?? params.get('max') ?? 12);
  const ROTATE = +(params.get('rotate') ?? 25);
  const SIZE = +(params.get('size') ?? 1);

  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  let sandCanvas = null, waterGrad = null;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ------------------------------------------------------------------ built-in fish sprites
  const PALETTES = [
    ['#ff8a2a', '#ffffff', '#222'], ['#ffd23a', '#2a7bff', '#222'], ['#ff4f7b', '#ffd0dc', '#222'],
    ['#38d6c4', '#0b6f8c', '#222'], ['#9b6bff', '#ffe066', '#222'], ['#5ad16b', '#fff27a', '#222'],
    ['#ff6d3a', '#1d1d1d', '#111'], ['#4fc3ff', '#ffffff', '#123'],
  ];
  function makeAmbientSprite(i) {
    const [body, accent, eye] = PALETTES[i % PALETTES.length];
    const shape = i % 3; // 0 = round, 1 = long, 2 = tall
    const c = document.createElement('canvas');
    c.width = 320; c.height = shape === 2 ? 240 : 170;
    const g = c.getContext('2d');
    const cy = c.height / 2;
    const bodyW = shape === 1 ? 120 : 100, bodyH = shape === 2 ? 85 : shape === 1 ? 45 : 60;
    const cx = 190;
    g.lineJoin = 'round';
    // tail
    g.fillStyle = accent;
    g.beginPath();
    g.moveTo(cx - bodyW + 20, cy);
    g.quadraticCurveTo(cx - bodyW - 40, cy - bodyH * 1.1, cx - bodyW - 60, cy - bodyH * 0.95);
    g.quadraticCurveTo(cx - bodyW - 35, cy, cx - bodyW - 60, cy + bodyH * 0.95);
    g.quadraticCurveTo(cx - bodyW - 40, cy + bodyH * 1.1, cx - bodyW + 20, cy);
    g.fill();
    // dorsal & belly fins
    g.beginPath();
    g.moveTo(cx - 50, cy - bodyH * 0.8);
    g.quadraticCurveTo(cx - 20, cy - bodyH * 1.5, cx + 30, cy - bodyH * 0.85);
    g.fill();
    g.beginPath();
    g.moveTo(cx - 30, cy + bodyH * 0.8);
    g.quadraticCurveTo(cx - 10, cy + bodyH * 1.3, cx + 15, cy + bodyH * 0.85);
    g.fill();
    // body
    const grad = g.createLinearGradient(0, cy - bodyH, 0, cy + bodyH);
    grad.addColorStop(0, body); grad.addColorStop(1, shade(body, -0.25));
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(cx, cy, bodyW, bodyH, 0, 0, Math.PI * 2); g.fill();
    // stripes / spots
    g.save();
    g.beginPath(); g.ellipse(cx, cy, bodyW, bodyH, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = accent;
    if (i % 2 === 0) {
      for (const sx of [-45, 15]) { g.beginPath(); g.ellipse(cx + sx, cy, 11, bodyH * 1.1, 0, 0, Math.PI * 2); g.fill(); }
    } else {
      for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(cx - 60 + k * 18, cy + Math.sin(k * 2) * bodyH * 0.45, 6, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
    // outline
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(cx, cy, bodyW, bodyH, 0, 0, Math.PI * 2); g.stroke();
    // eye
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + bodyW * 0.6, cy - bodyH * 0.2, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = eye; g.beginPath(); g.arc(cx + bodyW * 0.63, cy - bodyH * 0.2, 7, 0, Math.PI * 2); g.fill();
    return c;
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => clamp(Math.round(v + (amt < 0 ? v * amt : (255 - v) * amt)), 0, 255);
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  const ambientSprites = Array.from({ length: PALETTES.length }, (_, i) => makeAmbientSprite(i));

  // ------------------------------------------------------------------ fish model
  const fishes = [];   // all swimming things

  function newFish(sprite, opts = {}) {
    const z = opts.z ?? rand(0.55, 1);
    const dir = Math.random() < 0.5 ? -1 : 1;
    const f = {
      sprite, z, dir, facing: dir,
      x: opts.x ?? rand(0.1, 0.9) * W,
      baseY: opts.y ?? rand(0.15, 0.75) * H,
      y: 0, phase: rand(0, 6.28), bob: rand(0, 6.28),
      speed: rand(0.05, 0.09),        // screen-heights per second
      sizeH: opts.sizeH ?? rand(0.16, 0.24), // width as fraction of screen height
      boost: 0, turnTimer: rand(6, 20), age: 0,
      appear: opts.appear ? 0 : 1,    // 0..1 entry animation
      leaving: false, alpha: 1,
      name: opts.name || '', drawn: !!opts.drawn, id: opts.id,
      kind: opts.kind || 'fish', rig: opts.rig || null,
      pause: 0, step: 0, snap: 0,     // crab walking state
    };
    if (f.kind === 'turtle') { f.speed = rand(0.025, 0.04); f.baseY = opts.y ?? rand(0.15, 0.6) * H; }
    if (f.kind === 'crab') f.speed = rand(0.05, 0.08);
    if (f.kind === 'seahorse') { f.speed = rand(0.012, 0.02); f.baseY = opts.y ?? rand(0.25, 0.6) * H; }
    if (f.kind === 'jelly') { f.vx = 0; f.vy = 0; f.rate = rand(1.6, 2.2); f.targetY = rand(0.2, 0.55); f.squeeze = 0; }
    f.y = f.baseY;
    fishes.push(f);
    fishes.sort((a, b) => a.z - b.z);
    return f;
  }

  // copies of one drawing: normal, small, big
  const SIZE_OF_SLOT = [1, 0.68, 1.35];
  const SIZE_RANGE = { turtle: [0.3, 0.42], crab: [0.17, 0.26], seahorse: [0.13, 0.18], jelly: [0.16, 0.23] };
  function spawnDrawn(d, slot, how) {
    const item = d.item, kind = item.type || 'fish';
    // wide size range: some little ones, some big ones (fixed per drawing, so copies differ only by slot)
    if (!d.base) {
      const r = SIZE_RANGE[kind];
      d.base = r ? rand(r[0], r[1]) : Math.random() < 0.2 ? rand(0.3, 0.38) : rand(0.15, 0.3);
      if (kind === 'fish' && d.base > 0.3) d.base = Math.min(d.base, 0.33); // leave room for the big copy
    }
    const sizeH = d.base * SIZE_OF_SLOT[slot];
    const enter = !!how.side;
    const f = newFish(d.img, {
      drawn: true, id: item.id, name: item.name, appear: !!how.fresh, kind, rig: kind === 'fish' ? null : d.rig, sizeH,
      z: how.fresh || kind === 'crab' ? 1 : rand(0.8, 1),
      x: how.fresh ? rand(0.2, 0.8) * W : undefined, y: how.fresh ? rand(0.25, 0.6) * H : undefined,
    });
    if (enter) {
      // swim (or scuttle) in from the given edge
      const fw = sizeH * H * f.z * SIZE;
      f.x = how.side < 0 ? -fw * 0.7 : W + fw * 0.7;
      f.dir = f.facing = -how.side;
      f.entering = true; f.showName = 7;
      if (kind === 'jelly') f.vx = -how.side * H * 0.04;
    }
    if (how.fresh) { splash(f.x, f.kind === 'crab' ? H * 0.88 : f.baseY); f.showName = 7; }
    rebalanceAmbient();
    return f;
  }
  const cast = Cast({
    fill: FILL, rotate: ROTATE,
    prepare: (item, img) => (item.type && item.type !== 'fish' ? Creatures.buildRig(img, Creatures.rigType(item)) : null),   // the rig of the sheet it was drawn on
    spawn: spawnDrawn,
    exit: (f, side) => { f.exiting = side; f.entering = false; f.dir = side; f.pause = 0; },
    fade: (f) => { f.leaving = true; },
    xOf: (f) => f.x, width: () => W,
  });
  // creatures swimming on or off hurry a little (seahorses a lot, they are very slow)
  const hurry = (f) => (f.exiting || f.entering ? (f.kind === 'seahorse' ? 5 : f.kind === 'turtle' ? 2 : 1.6) : 1);
  // past the edge on the way out: remove
  function offscreen(f, w) { return f.exiting && ((f.exiting > 0 && f.x > W + w * 0.7) || (f.exiting < 0 && f.x < -w * 0.7)); }

  // fewer built-in fish once the tank fills up with drawings
  function rebalanceAmbient() {
    const drawn = fishes.filter((f) => f.drawn && !f.leaving).length;
    const want = Math.max(Math.min(2, AMBIENT), AMBIENT - Math.floor(drawn / 3));
    const amb = fishes.filter((f) => !f.drawn && !f.leaving);
    for (let i = amb.length; i < want; i++) newFish(ambientSprites[(Math.random() * ambientSprites.length) | 0], { appear: true, sizeH: rand(0.06, 0.17) });
    for (let i = want; i < amb.length; i++) amb[i].leaving = true;
  }

  // ------------------------------------------------------------------ effects
  const bubbles = [], particles = [], ripples = [];
  function splash(x, y) {
    ripples.push({ x, y, t: 0 });
    for (let i = 0; i < 30; i++) bubbles.push({ x: x + rand(-40, 40), y: y + rand(-20, 30), r: rand(2, 7), vy: rand(40, 120), w: rand(0, 6), life: 1 });
  }

  // ------------------------------------------------------------------ jellyfish
  // Pulse to swim up, drift down slowly between pulses; tentacles trail with a lag.
  const jellies = [];
  const JELLY_HUES = [300, 330, 270, 195, 20];
  function newJelly() {
    const size = rand(0.045, 0.085); // bell width as fraction of screen height
    jellies.push({
      x: rand(0.05, 0.95) * W, y: rand(0.2, 0.75) * H, vx: 0, vy: 0,
      size, hue: JELLY_HUES[(Math.random() * JELLY_HUES.length) | 0],
      phase: rand(0, 6.28), rate: rand(1.6, 2.4), drift: rand(0, 6.28),
      targetY: rand(0.2, 0.65), nTent: 7 + ((Math.random() * 4) | 0),
      trail: [], // past positions so tentacles lag behind movement
    });
  }
  function updateJellies(dt, t) {
    for (const j of jellies) {
      j.phase += dt * j.rate;
      const squeeze = Math.pow(Math.max(0, Math.sin(j.phase)), 2);   // 0..1 contraction
      const thrustOn = j.y > j.targetY * H ? 1 : 0.15;
      j.vy += (-squeeze * H * 0.16 * thrustOn + H * 0.012) * dt;
      j.vy *= Math.pow(0.35, dt);
      j.vx += Math.sin(t * 0.1 + j.drift) * H * 0.004 * dt;
      j.vx *= Math.pow(0.5, dt);
      j.x += j.vx * dt; j.y += j.vy * dt;
      if (Math.random() < dt * 0.05) j.targetY = rand(0.2, 0.65);
      const bw = j.size * H;
      if (j.x < -bw * 2) j.x = W + bw; if (j.x > W + bw * 2) j.x = -bw;
      j.y = clamp(j.y, H * 0.08, H * 0.82);
      j.squeeze = squeeze;
      j.trail.unshift([j.x, j.y]); if (j.trail.length > 40) j.trail.pop();
    }
  }
  function drawJelly(j, t) {
    const bw = j.size * H * SIZE;
    const sq = j.squeeze;
    const w = bw * (1 - 0.18 * sq), h = bw * 0.62 * (1 + 0.15 * sq);
    const top = j.y - h * 0.6, rim = j.y + h * 0.4;
    ctx.save();
    // tentacles: each point follows the jelly's past positions + a wave
    ctx.lineCap = 'round';
    for (let k = 0; k < j.nTent; k++) {
      const u = k / (j.nTent - 1) - 0.5;
      const len = bw * (1.6 + 0.8 * Math.sin(k * 7.3 + j.hue));
      ctx.strokeStyle = `hsla(${j.hue},80%,85%,0.35)`;
      ctx.lineWidth = Math.max(1, bw * 0.025);
      ctx.beginPath();
      const segs = 14;
      for (let s = 0; s <= segs; s++) {
        const p = j.trail[Math.min(j.trail.length - 1, s * 2)] || [j.x, j.y];
        const dx = p[0] - j.x, dy = p[1] - j.y;
        const sx = j.x + u * w * 0.9 + dx * 0.6 + Math.sin(t * 2 + s * 0.6 + k) * bw * 0.06 * (s / segs);
        const sy = rim + (s / segs) * len + dy * 0.6 * (s / segs);
        s ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      }
      ctx.stroke();
    }
    // oral arms: frilly ribbons in the middle
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `hsla(${j.hue},70%,75%,0.45)`;
      ctx.lineWidth = bw * 0.07;
      ctx.beginPath();
      for (let s = 0; s <= 10; s++) {
        const p = j.trail[Math.min(j.trail.length - 1, s * 2)] || [j.x, j.y];
        const sx = j.x + (k - 1) * w * 0.12 + (p[0] - j.x) * 0.5 + Math.sin(t * 3 + s + k * 2) * bw * 0.05;
        const sy = rim + s * bw * 0.09 + (p[1] - j.y) * 0.4 * (s / 10);
        s ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      }
      ctx.stroke();
    }
    // glow
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(j.x, j.y, 0, j.x, j.y, bw * 1.3);
    glow.addColorStop(0, `hsla(${j.hue},90%,70%,0.25)`); glow.addColorStop(1, `hsla(${j.hue},90%,70%,0)`);
    ctx.fillStyle = glow; ctx.fillRect(j.x - bw * 1.3, j.y - bw * 1.3, bw * 2.6, bw * 2.6);
    ctx.globalCompositeOperation = 'source-over';
    // bell: dome with a scalloped rim
    const g = ctx.createRadialGradient(j.x, top + h * 0.3, 0, j.x, top + h * 0.3, w * 0.7);
    g.addColorStop(0, `hsla(${j.hue},90%,92%,0.75)`);
    g.addColorStop(0.6, `hsla(${j.hue},80%,72%,0.5)`);
    g.addColorStop(1, `hsla(${j.hue},80%,60%,0.3)`);
    ctx.fillStyle = g;
    ctx.strokeStyle = `hsla(${j.hue},90%,90%,0.7)`;
    ctx.lineWidth = Math.max(1, bw * 0.02);
    ctx.beginPath();
    ctx.moveTo(j.x - w / 2, rim);
    ctx.bezierCurveTo(j.x - w / 2, top - h * 0.1, j.x + w / 2, top - h * 0.1, j.x + w / 2, rim);
    const scallops = 6;
    for (let s = scallops; s > 0; s--) {
      const x0 = j.x - w / 2 + (s / scallops) * w, x1 = j.x - w / 2 + ((s - 1) / scallops) * w;
      ctx.quadraticCurveTo((x0 + x1) / 2, rim + h * 0.16, x1, rim);
    }
    ctx.fill(); ctx.stroke();
    // inner pattern (four petals)
    ctx.strokeStyle = `hsla(${j.hue},90%,85%,0.55)`;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(j.x + (k - 1.5) * w * 0.13, j.y - h * 0.05, w * 0.06, h * 0.16, 0, 0, 6.28);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ scene
  const weeds = [];
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    waterGrad = ctx.createLinearGradient(0, 0, 0, H);
    waterGrad.addColorStop(0, '#1f8fc9'); waterGrad.addColorStop(0.45, '#0d5f95'); waterGrad.addColorStop(1, '#062c4d');
    // sand
    sandCanvas = document.createElement('canvas');
    sandCanvas.width = W * dpr; sandCanvas.height = H * 0.2 * dpr;
    const s = sandCanvas.getContext('2d');
    s.scale(dpr, dpr);
    const sh = H * 0.2;
    const sg = s.createLinearGradient(0, 0, 0, sh);
    sg.addColorStop(0, '#c9b37a'); sg.addColorStop(1, '#8a7445');
    s.fillStyle = sg;
    s.beginPath(); s.moveTo(0, sh);
    for (let x = 0; x <= W; x += 20) s.lineTo(x, sh * 0.45 + Math.sin(x * 0.006) * sh * 0.12 + Math.sin(x * 0.017) * sh * 0.05);
    s.lineTo(W, sh); s.fill();
    s.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < W * 0.6; i++) { s.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,200' : '90,70,40'},.35)`; s.fillRect(rand(0, W), rand(0, sh), 2, 2); }
    for (let i = 0; i < 7; i++) { s.fillStyle = `hsl(${rand(20, 40)},15%,${rand(35, 60)}%)`; s.beginPath(); s.ellipse(rand(0, W), sh * rand(0.65, 0.95), rand(12, 40), rand(8, 20), 0, 0, Math.PI * 2); s.fill(); }
    // seaweed
    weeds.length = 0;
    const n = Math.max(6, Math.round(W / 120));
    for (let i = 0; i < n; i++) weeds.push({ x: rand(0, W), h: rand(0.18, 0.42) * H, w: rand(8, 18), hue: rand(95, 150), ph: rand(0, 6.28), sp: rand(0.6, 1.2) });
    particles.length = 0;
    for (let i = 0; i < 70; i++) particles.push({ x: rand(0, W), y: rand(0, H), r: rand(0.6, 2), vx: rand(-4, 4), vy: rand(-3, 3) });
  }
  addEventListener('resize', resize);

  function drawBackground(t) {
    ctx.fillStyle = waterGrad; ctx.fillRect(0, 0, W, H);
    // light rays
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const cx = W * (i / 5) + Math.sin(t * 0.15 + i * 1.7) * W * 0.06;
      const spread = W * (0.05 + 0.03 * Math.sin(t * 0.2 + i));
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.85);
      g.addColorStop(0, `rgba(190,235,255,${0.10 + 0.05 * Math.sin(t * 0.5 + i * 2)})`);
      g.addColorStop(1, 'rgba(190,235,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - W * 0.02, 0); ctx.lineTo(cx + W * 0.02, 0);
      ctx.lineTo(cx + spread + W * 0.08, H * 0.85); ctx.lineTo(cx - spread + W * 0.08, H * 0.85);
      ctx.fill();
    }
    ctx.restore();
    // surface shimmer
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 10 + Math.sin(x * 0.02 + t * 1.5) * 5 + Math.sin(x * 0.007 - t) * 6);
    ctx.lineTo(W, 0); ctx.fill();
  }

  function drawWeeds(t, front) {
    for (let i = 0; i < weeds.length; i++) {
      if ((i % 3 === 0) !== front) continue;
      const wd = weeds[i];
      const base = H * (front ? 1.0 : 0.93);
      ctx.strokeStyle = `hsla(${wd.hue},55%,${front ? 32 : 24}%,${front ? 0.95 : 0.8})`;
      ctx.lineWidth = wd.w * (front ? 1.2 : 0.9); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(wd.x, base);
      const segs = 6;
      for (let s = 1; s <= segs; s++) {
        const u = s / segs;
        const sway = Math.sin(t * wd.sp + wd.ph + u * 2.2) * 30 * u;
        ctx.lineTo(wd.x + sway, base - wd.h * u);
      }
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------------ simulation
  const SAND_FEET = 0.93; // where crabs' feet touch the sand (fraction of screen height)
  function crabSize(f) { const w = f.sizeH * H * SIZE, r = f.rig || f.sprite; return [w, w * r.height / r.width]; }
  // Crabs scuttle sideways along the sand, stop now and then, and snap their claws.
  function updateCrab(f, dt) {
    const [cw, ch] = crabSize(f);
    f.boost = Math.max(0, f.boost - dt * 0.8);
    if (f.entering && f.x > cw * 0.5 && f.x < W - cw * 0.5) f.entering = false;
    if (f.exiting) f.dir = f.exiting;
    if (f.pause > 0) f.pause -= dt;
    else {
      f.x += f.dir * f.speed * H * (1 + f.boost * 2.5) * hurry(f) * dt;
      f.step += dt * 14 * (1 + f.boost) * Math.min(hurry(f), 1.6);
      if (!f.exiting && !f.entering) {
        if (f.x > W - cw * 0.5) f.dir = -1;
        if (f.x < cw * 0.5) f.dir = 1;
      }
      if (offscreen(f, cw)) f.alpha = 0;
      if (!f.exiting && !f.entering && f.boost <= 0 && Math.random() < dt * 0.2) {
        f.pause = rand(1.5, 5);
        if (Math.random() < 0.5) f.snap = 1.2;
        if (Math.random() < 0.4) f.dir = -f.dir;
      }
    }
    f.snap = Math.max(0, f.snap - dt);
    f.walking = f.pause <= 0;
    f.y = H * SAND_FEET - ch * 0.45 - (f.walking ? Math.abs(Math.sin(f.step)) * H * 0.007 : 0);
  }

  // Drawn jellyfish: same physics as the built-in ones (pulse to rise, drift down between pulses).
  function updateDrawnJelly(f, dt) {
    f.phase += dt * f.rate * (1 + f.boost);
    f.boost = Math.max(0, f.boost - dt * 0.8);
    const sq = Math.pow(Math.max(0, Math.sin(f.phase)), 2);
    const thrust = f.y > f.targetY * H ? 1 : 0.15;
    f.vy += (-sq * H * 0.14 * thrust * (1 + f.boost) + H * 0.011) * dt;
    f.vy *= Math.pow(0.35, dt);
    f.vx += (Math.sin(f.age * 0.1 + f.bob) * H * 0.004 + f.dir * f.boost * H * 0.05) * dt;
    // drifting on or off screen: a steady sideways current
    if (f.exiting || f.entering) f.vx += f.dir * H * 0.05 * dt;
    f.vx *= Math.pow(0.5, dt);
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (Math.random() < dt * 0.05) f.targetY = rand(0.2, 0.55);
    const w = f.sizeH * H * SIZE;
    if (f.entering && f.x > w * 0.4 && f.x < W - w * 0.4) f.entering = false;
    if (offscreen(f, w)) f.alpha = 0;
    if (!f.exiting && !f.entering) f.x = clamp(f.x, w * 0.4, W - w * 0.4);
    f.y = clamp(f.y, H * 0.12, H * 0.7);
    f.squeeze = sq;
  }

  function update(dt, t) {
    for (const f of fishes) {
      f.age += dt;
      if (f.appear < 1) f.appear = Math.min(1, f.appear + dt * 0.8);
      if (f.leaving) f.alpha -= dt * 0.6;
      if (f.showName) f.showName = Math.max(0, f.showName - dt);
      if (f.kind === 'crab') { updateCrab(f, dt); continue; }
      if (f.kind === 'jelly') { updateDrawnJelly(f, dt); continue; }
      const fw = f.sizeH * H * f.z * SIZE;
      const margin = fw * 0.4;
      f.turnTimer -= dt;
      if (f.entering && f.x > margin && f.x < W - margin) f.entering = false;
      if (f.exiting) { f.dir = f.exiting; if (offscreen(f, fw)) f.alpha = 0; }
      else if (f.entering) { /* keep swimming in */ }
      else if ((f.x > W - margin && f.dir > 0) || (f.x < margin && f.dir < 0)) f.dir = -f.dir;
      else if (f.turnTimer <= 0) { if (Math.random() < 0.35) f.dir = -f.dir; f.turnTimer = rand(6, 20); }
      f.facing += clamp(f.dir - f.facing, -dt * 2.2, dt * 2.2);
      f.boost = Math.max(0, f.boost - dt * 1.2);
      let speed = f.speed * H * (0.6 + 0.4 * f.z) * (1 + f.boost * 3) * hurry(f);
      if (f.kind === 'turtle') speed *= 0.7 + 0.6 * Math.max(0, -Math.cos(f.phase)); // surges on each flipper stroke
      f.x += f.facing * speed * dt;
      if (f.kind === 'seahorse') f.baseY += Math.sin(f.age * 0.9 + f.bob) * dt * H * 0.03; // gentle up-and-down hover
      // slow random wander in depth
      f.baseY += Math.sin(t * 0.13 + f.bob * 3) * dt * H * 0.012;
      f.baseY = clamp(f.baseY, H * 0.12, H * 0.78);
      const prevY = f.y;
      f.y = f.baseY + Math.sin(t * 0.7 + f.bob) * H * 0.025;
      f.tilt = clamp(((f.y - prevY) / Math.max(dt, 0.001)) / (speed + 1) * 0.6, -0.25, 0.25);
      f.phase += f.kind === 'turtle' ? dt * (1.4 + f.boost * 3) : f.kind === 'seahorse' ? dt * (1 + f.boost * 3) : dt * (5 + f.boost * 10);
      if (f.kind === 'turtle') f.tilt *= 0.4;
      if (f.kind === 'seahorse') f.tilt = Math.sin(f.age * 0.8 + f.bob) * 0.07; // upright with a slight sway
    }
    for (let i = fishes.length - 1; i >= 0; i--) if (fishes[i].alpha <= 0) { if (fishes[i].drawn) { cast.gone(fishes[i]); fishes.splice(i, 1); rebalanceAmbient(); } else fishes.splice(i, 1); }
    cast.tick(dt);
    updateJellies(dt, t);

    for (const b of bubbles) { b.y -= b.vy * dt; b.x += Math.sin(t * 3 + b.w) * 0.4; if (b.y < 0) b.life = 0; }
    for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].life <= 0) bubbles.splice(i, 1);
    if (Math.random() < dt * 1.5) { // ambient bubble streams from the floor
      const x = rand(0, W);
      for (let k = 0; k < 4; k++) bubbles.push({ x: x + rand(-5, 5), y: H * 0.95 + k * 18, r: rand(2, 5), vy: rand(50, 90), w: rand(0, 6), life: 1 });
    }
    for (const p of particles) { p.x = (p.x + p.vx * dt + W) % W; p.y = (p.y + p.vy * dt + H) % H; }
    for (const r of ripples) r.t += dt;
    while (ripples.length && ripples[0].t > 2) ripples.shift();
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackground(t);
    // floating specks
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (const p of particles) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); }
    drawWeeds(t, false);
    ctx.drawImage(sandCanvas, 0, H * 0.8, W, H * 0.2);
    for (const j of jellies) drawJelly(j, t); // behind the fish so drawings stay in front

    for (const f of fishes) {
      const s = f.sprite;
      const fw = f.sizeH * H * (f.kind === 'crab' ? 1 : f.z) * SIZE;
      const fh = fw * (s.height / s.width);
      const pop = f.appear < 1 ? easeOutBack(f.appear) : 1;
      // depth haze: far built-in fish are fainter; drawn fish always stay solid
      const haze = f.drawn ? 1 : 0.55 + 0.45 * f.z;
      ctx.globalAlpha = clamp(f.alpha, 0, 1) * haze * Math.min(1, f.appear * 2);
      if (f.appear < 1 && f.drawn) { // glow while arriving
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, fw);
        g.addColorStop(0, `rgba(255,255,220,${0.5 * (1 - f.appear)})`); g.addColorStop(1, 'rgba(255,255,220,0)');
        ctx.fillStyle = g; ctx.fillRect(f.x - fw, f.y - fw, fw * 2, fw * 2);
        ctx.restore();
      }
      if (f.kind !== 'fish' && !f.rig) {
        ctx.drawImage(s, f.x - fw * pop / 2, f.y - fh * pop / 2, fw * pop, fh * pop); // fallback if a rig couldn't be built
      } else if (f.kind === 'turtle') {
        Creatures.drawRig(ctx, f.rig, f.x, f.y, fw * pop, f.facing, Creatures.turtlePose(f.phase), f.tilt + Math.cos(t * 0.7 + f.bob) * 0.05 * Math.sign(f.facing));
      } else if (f.kind === 'seahorse') {
        Creatures.drawRig(ctx, f.rig, f.x, f.y, fw * pop, f.facing, Creatures.seahorsePose(t, f.phase), f.tilt);
      } else if (f.kind === 'jelly') {
        Creatures.drawRig(ctx, f.rig, f.x, f.y, fw * pop, 1, Creatures.jellyPose(t, f.squeeze), 0, 1, Creatures.jellySquash(f.squeeze));
      } else if (f.kind === 'crab') {
        Creatures.drawRig(ctx, f.rig, f.x, f.y + fh * (1 - pop) * 0.5, fw * pop, 1, Creatures.crabPose(f.step, f.walking, f.snap, t), f.walking ? Math.sin(f.step) * 0.025 : 0);
      } else {
        FishRender.drawSwimmingFish(ctx, s, f.x, f.y, fw * pop, fh * pop, f.phase, f.facing, { tilt: f.tilt, amp: f.drawn ? 0.08 : 0.06 });
      }
      if (f.showName && f.name) {
        // artist's name: fades in, stays ~5s, then fades away for good
        ctx.globalAlpha = Math.min(1, f.showName / 1.5, (7 - f.showName) / 0.6);
        ctx.font = `700 ${Math.round(H * 0.028)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,30,60,.7)'; ctx.fillStyle = '#fff';
        ctx.strokeText(f.name, f.x, f.y - fh / 2 - 12);
        ctx.fillText(f.name, f.x, f.y - fh / 2 - 12);
      }
    }
    ctx.globalAlpha = 1;

    // bubbles
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.2;
    for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.28); ctx.fill(); ctx.stroke(); }
    // ripples
    for (const r of ripples) {
      ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - r.t / 2)})`; ctx.lineWidth = 3;
      for (let k = 0; k < 3; k++) { const rr = (r.t - k * 0.2) * H * 0.18; if (rr > 0) { ctx.beginPath(); ctx.ellipse(r.x, r.y, rr, rr * 0.6, 0, 0, 6.28); ctx.stroke(); } }
    }
    drawWeeds(t, true);
  }
  const easeOutBack = (x) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);

  // ------------------------------------------------------------------ interaction: tap to scatter
  cv.addEventListener('pointerdown', (e) => {
    ripples.push({ x: e.clientX, y: e.clientY, t: 0.6 });
    for (const f of fishes) {
      const d = Math.hypot(f.x - e.clientX, f.y - e.clientY);
      if (d < H * 0.35 && !f.exiting && !f.entering) {
        f.dir = f.x < e.clientX ? -1 : 1; f.boost = 1 - d / (H * 0.35) + 0.3;
        if (f.kind === 'crab') { f.snap = 1.2; f.pause = 0; }
      }
    }
  });
  addEventListener('keydown', (e) => { if (e.key === 'f' || e.key === 'F') toggleFs(); });
  cv.addEventListener('dblclick', toggleFs);
  function toggleFs() { const d = top.document; d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen().catch(() => {}); } // the whole window, sound page included
  let idleT;
  addEventListener('pointermove', () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2500); });

  // ------------------------------------------------------------------ data
  const isOcean = (item) => !Creatures.LAND.includes(item.type);
  async function sync() {
    try { cast.sync((await (await fetch('/api/fish')).json()).filter(isOcean)); } catch (e) { console.warn('sync failed', e); }
  }
  const es = new EventSource('/events');
  es.addEventListener('open', sync);
  es.addEventListener('fish', (e) => { const item = JSON.parse(e.data); if (isOcean(item)) cast.add(item); });
  es.addEventListener('remove', (e) => cast.remove(JSON.parse(e.data).id));
  // switch to the countryside when it's turned on from the upload page
  es.addEventListener('scene', (e) => { if (!window.SCENE_FORCED && JSON.parse(e.data) !== 'ocean') location.reload(); });
  window.__ocean = { fishes, cast, tick: (dt) => update(dt, performance.now() / 1000) }; // debugging
  let codeVer = null; // reload when the aquarium's code is updated on the server
  es.addEventListener('version', (e) => {
    const v = JSON.parse(e.data);
    if (codeVer && v !== codeVer) top.location.reload();
    codeVer = v;
  });

  if (params.get('hint') !== '0') {
    fetch('/api/info').then((r) => r.json()).then((info) => {
      const local = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
      // opened on the server itself (localhost): show its network address instead, which phones can reach
      const host = info.publicUrl || (local && info.lan[0] ? `${info.lan[0]}:${location.port || 80}` : location.host);
      const el = document.getElementById('hint'), b = document.createElement('b');
      b.textContent = `${host}/upload`; el.replaceChildren('Add your drawing: ', b);
    }).catch(() => {});
  }

  // ------------------------------------------------------------------ go
  resize();
  rebalanceAmbient();
  for (let i = 0; i < JELLIES; i++) newJelly();
  for (const f of fishes) f.appear = 1;
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    update(dt, t); draw(t);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
