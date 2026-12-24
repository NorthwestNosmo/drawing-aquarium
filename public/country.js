// Countryside scene: drawn farm animals walk around a meadow and stop to graze.
// Loaded by aquarium.html when the countryside is switched on. URL options:
//   ?butterflies=4   number of butterflies     ?fill=9    animals kept on screen (copies at other sizes fill gaps)
//   ?rotate=25       seconds between one animal leaving and another arriving
//   ?size=1          scale all animals          ?hint=0    hide the "add your drawing" label
(function () {
  const params = new URLSearchParams(location.search);
  const FILL = +(params.get('fill') ?? params.get('max') ?? 9);
  const ROTATE = +(params.get('rotate') ?? 25);
  const SIZE = +(params.get('size') ?? 1);
  const BUTTERFLIES = +(params.get('butterflies') ?? 4);
  const cv = document.getElementById('c'), ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ground band where feet can be: far (small, high up) .. near (big, bottom of screen)
  const HORIZON = 0.43, FAR = 0.63, NEAR = 0.95;
  const depthScale = (feetY) => 0.55 + 0.45 * (feetY / H - FAR) / (NEAR - FAR);

  // ------------------------------------------------------------------ static scenery (redrawn on resize)
  let backdrop = null, clouds = [], tufts = [], flowers = [];
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const oldW = W, oldH = H;
    W = innerWidth; H = innerHeight;
    // keep animals spread over the meadow when the window changes size (e.g. going fullscreen)
    if (oldW && window.__country) for (const a of window.__country.animals) {
      a.x *= W / oldW; a.feetY *= H / oldH; a.targetY *= H / oldH;
    }
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    backdrop = paintBackdrop();
    tufts = [];
    for (let i = 0; i < Math.round(W / 38); i++) tufts.push({ x: rand(0, W), y: rand(FAR, 1.02) * H, s: rand(0.7, 1.3), ph: rand(0, 6.28) });
    for (const a of animals) a.feetY = clamp(a.feetY, FAR * H, NEAR * H);
  }

  function hillPath(g, base, amp, waves, seed) {
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, base - amp * (0.6 * Math.sin(x / W * Math.PI * waves + seed) + 0.4 * Math.sin(x / W * Math.PI * waves * 2.3 + seed * 2)));
    g.lineTo(W, H); g.closePath();
  }
  const hillY = (x, base, amp, waves, seed) => base - amp * (0.6 * Math.sin(x / W * Math.PI * waves + seed) + 0.4 * Math.sin(x / W * Math.PI * waves * 2.3 + seed * 2));

  function paintBackdrop() {
    const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sky
    let gr = g.createLinearGradient(0, 0, 0, H * HORIZON);
    gr.addColorStop(0, '#5fb6f0'); gr.addColorStop(1, '#cdebff');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // sun
    const sx = W * 0.84, sy = H * 0.12, sr = H * 0.06;
    gr = g.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 3);
    gr.addColorStop(0, 'rgba(255,245,190,.9)'); gr.addColorStop(1, 'rgba(255,245,190,0)');
    g.fillStyle = gr; g.fillRect(sx - sr * 3, sy - sr * 3, sr * 6, sr * 6);
    g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(sx, sy, sr, 0, 6.28); g.fill();
    // far hills, with little trees and a barn
    g.fillStyle = '#9fcf86'; hillPath(g, H * HORIZON, H * 0.05, 2.2, 1.3); g.fill();
    for (let i = 0; i < 9; i++) {
      const x = ((i * 0.137 + 0.05) % 1) * W, y = hillY(x, H * HORIZON, H * 0.05, 2.2, 1.3) + H * 0.01, r = H * (0.014 + (i % 3) * 0.004);
      g.fillStyle = '#6f9a58'; g.fillRect(x - r * 0.15, y - r, r * 0.3, r);
      g.fillStyle = i % 2 ? '#5e8f4c' : '#6aa055'; g.beginPath(); g.arc(x, y - r * 1.5, r, 0, 6.28); g.fill();
    }
    const bx = W * 0.2, by = hillY(bx, H * HORIZON, H * 0.05, 2.2, 1.3) + H * 0.012, bw = H * 0.07, bh = H * 0.05;
    g.fillStyle = '#b8473c'; g.fillRect(bx, by - bh, bw, bh);
    g.beginPath(); g.moveTo(bx - bw * 0.08, by - bh); g.lineTo(bx + bw / 2, by - bh * 1.7); g.lineTo(bx + bw * 1.08, by - bh); g.fillStyle = '#8e3029'; g.fill();
    g.fillStyle = '#f4e9d8'; g.fillRect(bx + bw * 0.36, by - bh * 0.62, bw * 0.28, bh * 0.62);
    g.strokeStyle = '#b8473c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bx + bw * 0.36, by - bh * 0.62); g.lineTo(bx + bw * 0.64, by); g.moveTo(bx + bw * 0.64, by - bh * 0.62); g.lineTo(bx + bw * 0.36, by); g.stroke();
    // nearer hills
    g.fillStyle = '#86c06b'; hillPath(g, H * (HORIZON + 0.06), H * 0.035, 1.6, 4.1); g.fill();
    // meadow
    gr = g.createLinearGradient(0, H * 0.5, 0, H);
    gr.addColorStop(0, '#7dbb5c'); gr.addColorStop(1, '#5c9e3f');
    g.fillStyle = gr; hillPath(g, H * (HORIZON + 0.11), H * 0.012, 1.2, 0.4); g.fill();
    // fence along the back of the meadow
    const fy = H * 0.585, ph = H * 0.05;
    g.strokeStyle = '#a07a52'; g.lineWidth = Math.max(2, H * 0.006); g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, fy - ph * 0.75); g.lineTo(W, fy - ph * 0.75); g.moveTo(0, fy - ph * 0.35); g.lineTo(W, fy - ph * 0.35); g.stroke();
    g.lineWidth = Math.max(3, H * 0.009);
    for (let x = H * 0.03; x < W; x += H * 0.12) { g.beginPath(); g.moveTo(x, fy); g.lineTo(x, fy - ph); g.stroke(); }
    // texture: grass strokes and flowers
    for (let i = 0; i < W * H / 900; i++) {
      const x = rand(0, W), y = rand(0.6, 1) * H, k = depthScaleStatic(y);
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(40,90,30,.35)' : 'rgba(170,220,120,.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-2, 2) * k, y - rand(4, 9) * k); g.stroke();
    }
    const fc = ['#fff', '#ffe066', '#ff8fb1', '#c9a0ff'];
    for (let i = 0; i < W / 9; i++) {
      const x = rand(0, W), y = rand(0.6, 1) * H, r = 2.2 * depthScaleStatic(y);
      g.fillStyle = fc[i % fc.length]; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
      g.fillStyle = '#f6c945'; g.beginPath(); g.arc(x, y, r * 0.4, 0, 6.28); g.fill();
    }
    return c;
  }
  function depthScaleStatic(y) { return 0.6 + 0.9 * (y / H - 0.6) / 0.4; }

  // clouds drift across the sky
  function newCloud(x) {
    const puffs = [];
    for (let i = 0; i < 5; i++) puffs.push([rand(-1, 1), rand(-0.3, 0.2), rand(0.45, 0.8)]);
    clouds.push({ x: x ?? -0.3, y: rand(0.05, 0.27), s: rand(0.05, 0.09), v: rand(0.004, 0.009), puffs });
  }
  for (let i = 0; i < 4; i++) newCloud(rand(0, 1));

  function drawCloud(c) {
    const r = c.s * H;
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    for (const [dx, dy, k] of c.puffs) { ctx.beginPath(); ctx.arc(c.x * W + dx * r * 1.4, c.y * H + dy * r, r * k, 0, 6.28); ctx.fill(); }
  }

  // ------------------------------------------------------------------ butterflies (built-in critters)
  const butterflies = [];
  const BCOL = ['#ffb347', '#ff7eb6', '#7ec8ff', '#fff176', '#b39ddb'];
  for (let i = 0; i < BUTTERFLIES; i++) butterflies.push({ x: rand(0.1, 0.9), y: rand(0.45, 0.85), vx: 0, vy: 0, ph: rand(0, 6.28), c: BCOL[i % BCOL.length], tx: rand(0.1, 0.9), ty: rand(0.45, 0.85) });
  function updateButterflies(dt) {
    for (const b of butterflies) {
      b.ph += dt * 18;
      if (Math.hypot(b.tx - b.x, b.ty - b.y) < 0.03 || Math.random() < dt * 0.2) { b.tx = rand(0.05, 0.95); b.ty = rand(0.45, 0.9); }
      b.vx += ((b.tx - b.x) * 0.25 + rand(-0.4, 0.4) * 0.2) * dt; b.vy += ((b.ty - b.y) * 0.25 + Math.sin(b.ph * 0.13) * 0.08) * dt;
      b.vx *= Math.pow(0.4, dt); b.vy *= Math.pow(0.4, dt);
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
  }
  function drawButterfly(b) {
    const s = H * 0.014 * depthScaleStatic(clamp(b.y * H, 0.6 * H, H)) * 0.8, flap = Math.abs(Math.sin(b.ph));
    ctx.save(); ctx.translate(b.x * W, b.y * H); ctx.scale(b.vx >= 0 ? 1 : -1, 1);
    ctx.fillStyle = b.c;
    for (const sgn of [-1, 1]) {
      ctx.save(); ctx.scale(1, 0.25 + 0.75 * flap * (sgn > 0 ? 1 : 0.85));
      ctx.beginPath(); ctx.ellipse(-s * 0.3, sgn * -s * 0.7, s * 0.6, s * 0.75, -0.4 * sgn, 0, 6.28); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.35, sgn * -s * 0.55, s * 0.4, s * 0.5, 0.4 * sgn, 0, 6.28); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#3b2a20'; ctx.fillRect(-s * 0.6, -s * 0.1, s * 1.2, s * 0.2);
    ctx.restore();
  }

  // birds glide across the sky now and then
  const birds = [];
  function updateBirds(dt) {
    if (Math.random() < dt * 0.04 && birds.length < 3) {
      const dir = Math.random() < 0.5 ? 1 : -1, n = 2 + Math.floor(rand(0, 3)), y = rand(0.08, 0.3);
      for (let i = 0; i < n; i++) birds.push({ x: dir > 0 ? -0.05 - i * 0.03 : 1.05 + i * 0.03, y: y + i * 0.02 * (i % 2 ? 1 : -1), dir, ph: rand(0, 6) });
    }
    for (const b of birds) { b.x += b.dir * dt * 0.05; b.ph += dt * 7; }
    for (let i = birds.length - 1; i >= 0; i--) if (birds[i].x < -0.2 || birds[i].x > 1.2) birds.splice(i, 1);
  }
  function drawBirds() {
    ctx.strokeStyle = 'rgba(50,60,80,.75)'; ctx.lineWidth = Math.max(1.5, H * 0.003); ctx.lineCap = 'round';
    for (const b of birds) {
      const x = b.x * W, y = b.y * H, s = H * 0.012, f = Math.sin(b.ph) * s * 0.6;
      ctx.beginPath(); ctx.moveTo(x - s, y - f); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.4, x, y); ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.4, x + s, y - f); ctx.stroke();
    }
  }

  // ------------------------------------------------------------------ drawn animals
  const animals = [];
  const KIND = {   // width at the front of the meadow (fraction of screen height), walking speed (screen heights / s)
    cow: { size: 0.44, speed: 0.045 }, horse: { size: 0.4, speed: 0.07 }, prince: { size: 0.42, speed: 0.07 }, princess: { size: 0.42, speed: 0.07 }, sheep: { size: 0.34, speed: 0.05 },
    pig: { size: 0.34, speed: 0.05 }, animal: { size: 0.32, speed: 0.06 },
  };

  const SIZE_OF_SLOT = [1, 0.72, 1.28];   // copies of one drawing: normal, small, big
  function spawnAnimal(d, slot, how) {
    const item = d.item, kind = KIND[item.type] ? item.type : 'animal';
    const dir = Math.random() < 0.5 ? 1 : -1;
    const a = {
      id: item.id, name: item.name, kind, sprite: d.img, rig: d.rig,
      sizeH: KIND[kind].size * d.rnd * SIZE_OF_SLOT[slot], speed: KIND[kind].speed * rand(0.8, 1.2),
      x: rand(0.1, 0.9) * W, feetY: rand(FAR + 0.03, NEAR) * H, targetY: 0,
      dir, facing: dir, state: 'walk', timer: rand(3, 8), step: rand(0, 6.28), walk: 1, graze: 0,
      hop: 0, hopV: 0, boost: 0, seed: rand(0, 100), alpha: 1, leaving: false, showName: 0, appear: 1,
    };
    a.targetY = a.feetY;
    if (!how.place) {
      // trots in from a side: the given one, or for a new upload the emptier side of the screen
      let side = how.side;
      if (!side) { const leftCount = animals.filter((o) => o.x < W / 2).length; side = leftCount * 2 === animals.length ? (Math.random() < 0.5 ? -1 : 1) : leftCount * 2 < animals.length ? -1 : 1; }
      a.dir = a.facing = -side;
      const w = animalWidth(a);
      a.x = side < 0 ? -w * 0.6 : W + w * 0.6;
      a.feetY = a.targetY = rand(FAR + 0.05, 0.9) * H;
      a.state = 'arrive'; a.timer = 99; a.boost = 0.6; a.showName = 7;
    }
    animals.push(a);
    return a;
  }
  const cast = Cast({
    fill: FILL, rotate: ROTATE,
    prepare: (item, img) => (KIND[item.type] && item.type !== 'animal' ? Creatures.buildRig(img, Creatures.rigType(item)) : null),   // the rig of the sheet it was drawn on
    spawn: spawnAnimal,
    // walk off the edge; ridden horses sometimes gallop away
    exit: (a, side) => { if (a.state === 'rear') { a.exitAfterRear = side; return; } a.state = 'exit'; a.dir = side; a.timer = 99; a.hop = 0; a.hopV = 0; a.exitRun = RIDDEN.has(a.kind) && Math.random() < 0.5; },
    fade: (a) => { a.leaving = true; },
    xOf: (a) => a.x, width: () => W,
  });

  const dust = [];
  const animalWidth = (a) => a.sizeH * H * SIZE * depthScale(a.feetY);
  const spriteOf = (a) => a.rig || a.sprite;

  // Horses with a rider now and then rear up, then gallop across the field and settle back to a walk.
  const RIDDEN = new Set(['prince', 'princess']);
  const REAR_TIME = 1.8, REAR_TILT = 0.5;
  function startRear(a) { a.state = 'rear'; a.timer = REAR_TIME; a.hop = 0; a.hopV = 0; }
  function startGallop(a) {
    const w = animalWidth(a);
    a.state = 'gallop'; a.timer = rand(4, 6);
    a.dir = a.x < W / 2 ? 1 : -1;                      // run towards the far side of the field
    a.galloped = false;
    a.targetY = clamp(a.feetY + rand(-0.08, 0.08) * H, (FAR + 0.02) * H, NEAR * H);
    if (w > W * 0.5) a.timer = 2;
  }
  function chooseNext(a) {
    if (a.state === 'rear' && a.exitAfterRear) { a.state = 'exit'; a.dir = a.exitAfterRear; a.timer = 99; a.exitRun = true; return; }
    if (a.state === 'rear') { startGallop(a); return; }
    if (a.state === 'gallop') { a.state = 'walk'; a.timer = rand(3, 6); return; }
    if (a.state === 'walk' || a.state === 'arrive') {
      const r = Math.random();
      if (RIDDEN.has(a.kind) && a.rig && a.state === 'walk' && r < 0.18) startRear(a);
      else if (r < 0.6) { a.state = 'graze'; a.timer = rand(4, 10); }
      else { a.state = 'idle'; a.timer = rand(1.5, 4); }
    } else {
      a.state = 'walk'; a.timer = rand(3, 9);
      if (Math.random() < 0.4) a.dir = -a.dir;
      if (Math.random() < 0.6) a.targetY = rand(FAR + 0.02, NEAR) * H; // wander nearer or further away
    }
  }

  function update(dt, t) {
    for (const a of animals) {
      if (a.leaving) a.alpha -= dt * 0.7;
      if (a.showName) a.showName = Math.max(0, a.showName - dt);
      a.timer -= dt;
      a.boost = Math.max(0, a.boost - dt * 0.25);
      const w = animalWidth(a);
      if (a.state === 'arrive') {
        if ((a.dir > 0 && a.x > w * 0.8) || (a.dir < 0 && a.x < W - w * 0.8)) { a.state = 'walk'; a.timer = rand(1.5, 4); }
      } else if (a.state === 'exit') {
        if ((a.dir > 0 && a.x > W + w * 0.7) || (a.dir < 0 && a.x < -w * 0.7)) a.alpha = 0;   // gone: removed below
      } else if (a.timer <= 0) chooseNext(a);
      const moving = a.state === 'walk' || a.state === 'arrive' || a.state === 'gallop' || a.state === 'exit';
      a.walk += ((moving ? 1 : 0) - a.walk) * Math.min(1, dt * 4);
      // run: 0 walking .. 1 full gallop (eases in fast, slows down gradually)
      a.run = a.run || 0;
      a.run += ((a.state === 'gallop' || (a.state === 'exit' && a.exitRun) ? 1 : 0) - a.run) * Math.min(1, dt * (a.state === 'gallop' ? 2.5 : 0.9));
      // rear: rises quickly, holds while the front hooves paw the air, then comes down
      if (a.state === 'rear') {
        const p = 1 - a.timer / REAR_TIME, ease = (x) => x * x * (3 - 2 * x);
        a.rear = p < 0.28 ? ease(p / 0.28) : p < 0.78 ? 1 : 1 - ease((p - 0.78) / 0.22);
      } else a.rear = 0;
      if (a.state === 'gallop') {
        // slow down once across the field
        if ((a.dir > 0 && a.x > W - w * 0.7) || (a.dir < 0 && a.x < w * 0.7)) { a.state = 'walk'; a.timer = rand(3, 6); a.dir = -a.dir; }

      }
      if (a.run > 0.4 && Math.random() < dt * 22 * a.run) {
        // dust kicked up behind the hooves
        dust.push({ x: a.x - a.dir * w * rand(0.2, 0.45), y: a.feetY - rand(0, w * 0.04), r: w * rand(0.03, 0.06), vx: -a.dir * w * rand(0.1, 0.4), life: 1 });
      }
      a.graze += ((a.state === 'graze' ? 1 : 0) - a.graze) * Math.min(1, dt * 2.2);
      if (moving) {
        // turn around before walking off screen
        if (a.state !== 'arrive' && a.state !== 'gallop' && a.state !== 'exit' && ((a.x < w * 0.55 && a.dir < 0) || (a.x > W - w * 0.55 && a.dir > 0))) a.dir = -a.dir;
        const v = a.speed * H * depthScale(a.feetY) * (1 + a.boost * 2.5 + a.run * 4.5 + (a.state === 'exit' ? 0.8 : 0)) * a.walk;
        a.x += a.dir * v * dt;
        a.step += dt * (v / (w * 0.42)) * Math.PI * 2 * 0.5 + dt * 0.5;
        a.feetY += clamp(a.targetY - a.feetY, -H * 0.03 * dt, H * 0.03 * dt);
      }
      a.facing += clamp(a.dir - a.facing, -dt * 5, dt * 5);
      // hop when tapped
      if (a.hop > 0 || a.hopV) { a.hopV -= H * 3 * dt; a.hop += a.hopV * dt; if (a.hop <= 0) { a.hop = 0; a.hopV = 0; } }
    }
    for (let i = animals.length - 1; i >= 0; i--) if (animals[i].alpha <= 0) { cast.gone(animals[i]); animals.splice(i, 1); }
    cast.tick(dt);
    for (const d of dust) { d.life -= dt * 1.3; d.x += d.vx * dt; d.y -= d.r * 0.6 * dt; d.r += d.r * 0.9 * dt; }
    for (let i = dust.length - 1; i >= 0; i--) if (dust[i].life <= 0) dust.splice(i, 1);
    for (const c of clouds) c.x += c.v * dt;
    for (let i = clouds.length - 1; i >= 0; i--) if (clouds[i].x > 1.4) { clouds.splice(i, 1); newCloud(); }
    updateButterflies(dt);
    updateBirds(dt);
  }

  // ------------------------------------------------------------------ drawing
  function drawTuft(tf, t) {
    const k = depthScaleStatic(tf.y) * tf.s, sway = Math.sin(t * 1.3 + tf.ph) * 2.5 * k;
    ctx.strokeStyle = '#4f8f35'; ctx.lineWidth = Math.max(1.5, 2.2 * k); ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) { ctx.moveTo(tf.x + i * 3 * k, tf.y); ctx.quadraticCurveTo(tf.x + i * 4 * k, tf.y - 8 * k, tf.x + i * 6 * k + sway, tf.y - (14 - Math.abs(i) * 2) * k); }
    ctx.stroke();
  }

  function drawAnimal(a, t) {
    const s = spriteOf(a), w = animalWidth(a), h = w * s.height / s.width;
    ctx.globalAlpha = clamp(a.alpha, 0, 1);
    // soft shadow on the grass
    ctx.fillStyle = 'rgba(30,60,20,.22)';
    const rearK = a.rear || 0;   // while rearing the weight is on the back legs
    ctx.beginPath(); ctx.ellipse(a.x - Math.sign(a.facing || 1) * w * 0.2 * rearK, a.feetY - h * 0.02, w * 0.42 * (1 - a.hop / (H * 0.5)) * (1 - 0.4 * rearK), h * 0.07, 0, 0, 6.28); ctx.fill();
    const cy = a.feetY - h / 2 - a.hop;
    if (a.rig && (a.rear > 0 || a.run > 0.01)) {
      const pose = Creatures.farmPose(a.rig.type, a.step, a.walk, a.graze, t, a.seed);
      const r = a.run, k = a.rear, st = a.step;
      // gallop: front legs together, back legs together, half a stride apart
      const g = { fF: Math.sin(st) * 0.62, fN: Math.sin(st + 0.35) * 0.62, bF: Math.sin(st + 2.7) * 0.55, bN: Math.sin(st + 3.05) * 0.55 };
      for (const n of ['fF', 'fN', 'bF', 'bN']) pose[n] = pose[n] * (1 - r) + g[n] * r;
      pose.head += r * (0.12 + Math.sin(st) * 0.09);
      pose.rider += r * (0.1 + Math.sin(st) * 0.04);
      pose.tail += r * 0.5;
      // rear: front legs tuck and paw, back legs brace, head up, rider leans forward to stay on
      if (k > 0) {
        // (the body tips back REAR_TILT, so a leg angle of +REAR_TILT keeps a leg vertical on the ground)
        pose.fF = pose.fF * (1 - k) + k * (-0.2 + Math.sin(t * 10) * 0.32);
        pose.fN = pose.fN * (1 - k) + k * (0.05 + Math.sin(t * 10 + 1.6) * 0.32);
        pose.bF = pose.bF * (1 - k) + k * (REAR_TILT + 0.08); pose.bN = pose.bN * (1 - k) + k * (REAR_TILT - 0.1);
        pose.head -= k * 0.3; pose.rider += k * 0.38; pose.tail += k * 0.4;
      }
      const bounce = Math.abs(Math.sin(st)) * h * 0.05 * r;
      const rock = Math.sin(st) * 0.05 * r;
      // pivot on the back hooves (about 30% of the width behind the centre)
      const px = a.x - Math.sign(a.facing || 1) * w * 0.29, py = a.feetY;
      ctx.save();
      ctx.translate(px, py); ctx.rotate(-Math.sign(a.facing || 1) * (REAR_TILT * k + rock)); ctx.translate(-px, -py);
      Creatures.drawRig(ctx, a.rig, a.x, cy - bounce, w, a.facing, pose);
      ctx.restore();
    } else if (a.rig) {
      Creatures.drawRig(ctx, a.rig, a.x, cy, w, a.facing, Creatures.farmPose(a.rig.type, a.step, a.walk, a.graze, t, a.seed));
    } else {
      // freehand animal: bouncy walk, leans down to "graze"
      const bob = Math.abs(Math.sin(a.step)) * h * 0.06 * a.walk;
      const tilt = Math.sin(a.step) * 0.05 * a.walk + a.graze * 0.14 * Math.sign(a.facing) + (a.graze > 0.85 ? Math.sin(t * 7 + a.seed) * 0.015 : 0);
      ctx.save(); ctx.translate(a.x, a.feetY - a.hop - bob); ctx.rotate(tilt); ctx.scale(a.facing || 0.001, 1);
      ctx.drawImage(s, -w / 2, -h, w, h);
      ctx.restore();
    }
    if (a.showName && a.name) {
      ctx.globalAlpha = Math.min(1, a.showName / 1.5, (7 - a.showName) / 0.6) * clamp(a.alpha, 0, 1);
      ctx.font = `700 ${Math.round(H * 0.03)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,50,20,.7)'; ctx.fillStyle = '#fff';
      ctx.strokeText(a.name, a.x, cy - h / 2 - 12);
      ctx.fillText(a.name, a.x, cy - h / 2 - 12);
    }
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    ctx.drawImage(backdrop, 0, 0, W, H);
    for (const c of clouds) drawCloud(c);
    drawBirds();
    // animals and grass tufts, back to front so nearer things overlap farther ones
    const items = [...animals.map((a) => ({ y: a.feetY, a })), ...tufts.map((tf) => ({ y: tf.y, tf }))].sort((p, q) => p.y - q.y);
    for (const d of dust) {
      ctx.fillStyle = `rgba(190,160,105,${(0.5 * d.life).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.28); ctx.fill();
    }
    for (const it of items) it.a ? drawAnimal(it.a, t) : drawTuft(it.tf, t);
    for (const b of butterflies) drawButterfly(b);
  }

  // ------------------------------------------------------------------ interaction: tap to make animals hop and trot off
  cv.addEventListener('pointerdown', (e) => {
    for (const a of animals) {
      if (a.state === 'exit') continue;
      const d = Math.hypot(a.x - e.clientX, a.feetY - animalWidth(a) * 0.3 - e.clientY);
      if (d < H * 0.3 && RIDDEN.has(a.kind) && a.rig && a.state !== 'rear' && a.state !== 'gallop') { startRear(a); continue; }
      if (d < H * 0.3 && a.state !== 'rear') {
        a.hopV = H * 0.7; a.hop = 0.01;
        a.dir = a.x < e.clientX ? -1 : 1; a.state = 'walk'; a.timer = rand(2, 4); a.boost = 1;
      }
    }
    for (const b of butterflies) if (Math.hypot(b.x * W - e.clientX, b.y * H - e.clientY) < H * 0.2) { b.ty = rand(0.4, 0.55); b.vy -= 0.3; }
  });
  addEventListener('keydown', (e) => { if (e.key === 'f' || e.key === 'F') toggleFs(); });
  cv.addEventListener('dblclick', toggleFs);
  function toggleFs() { const d = top.document; d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen().catch(() => {}); } // the whole window, sound page included
  let idleT;
  addEventListener('pointermove', () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2500); });
  addEventListener('resize', resize);

  // ------------------------------------------------------------------ data
  const isLand = (item) => Creatures.LAND.includes(item.type);
  async function sync() {
    try { cast.sync((await (await fetch('/api/fish')).json()).filter(isLand)); } catch (e) { console.warn('sync failed', e); }
  }
  const es = new EventSource('/events');
  es.addEventListener('open', sync);
  es.addEventListener('fish', (e) => { const item = JSON.parse(e.data); if (isLand(item)) cast.add(item); });
  es.addEventListener('remove', (e) => cast.remove(JSON.parse(e.data).id));
  es.addEventListener('scene', (e) => { if (!window.SCENE_FORCED && JSON.parse(e.data) !== 'country') location.reload(); });
  let codeVer = null;
  es.addEventListener('version', (e) => { const v = JSON.parse(e.data); if (codeVer && v !== codeVer) top.location.reload(); codeVer = v; });

  if (params.get('hint') !== '0') {
    fetch('/api/info').then((r) => r.json()).then((info) => {
      const local = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
      // opened on the server itself (localhost): show its network address instead, which phones can reach
      const host = info.publicUrl || (local && info.lan[0] ? `${info.lan[0]}:${location.port || 80}` : location.host);
      const el = document.getElementById('hint');
      const b = document.createElement('b'); b.textContent = `${host}/upload`; el.replaceChildren('Add your drawing: ', b);
      el.style.color = 'rgba(255,255,255,.9)'; el.style.textShadow = '0 1px 4px rgba(0,40,0,.8)';
    }).catch(() => {});
  }

  // ------------------------------------------------------------------ go
  resize();
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (innerWidth !== W || innerHeight !== H) resize();   // some kiosk browsers miss the resize event
    update(dt, now / 1000);
    draw(now / 1000);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.__country = { animals, cast, startRear, tick: (dt) => update(dt, performance.now() / 1000) }; // debugging // handy for debugging in the console
})();
