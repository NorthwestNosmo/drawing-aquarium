// Sheet check: which printed sheet does a cut-out drawing come from?
//
// Every printed sheet has a known outline. We cut each blank sheet out with the same Cutout code
// (so it sees exactly what a coloured one would give), squash the silhouette into a small grid,
// and compare the child's cut-out with each one: overlap of the two shapes, and how close their
// proportions are. A coloured-in sheet matches its own outline almost perfectly, so this tells a
// horse from a fish reliably and keeps horses out of the aquarium.
//
// It also tries the drawing turned a quarter / half turn, for photos taken sideways.
// For freehand drawings (no sheet) it looks for legs: separate narrow strips along the bottom.
(function () {
  const G = 32;                                  // comparison grid
  let sigs = null, building = null;

  function grid(canvas, rotation = 0) {
    const c = document.createElement('canvas'); c.width = G; c.height = G;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.translate(G / 2, G / 2); g.rotate(rotation * Math.PI / 180);
    const sideways = rotation % 180 !== 0;
    g.drawImage(canvas, -G / 2, -G / 2, G, G);   // stretched to the square: compares shape, not size
    const a = g.getImageData(0, 0, G, G).data, m = new Uint8Array(G * G);
    for (let i = 0; i < G * G; i++) m[i] = a[i * 4 + 3] > 127 ? 1 : 0;
    const ratio = sideways ? canvas.height / canvas.width : canvas.width / canvas.height;
    return { m, ratio };
  }

  async function svgToCanvas(svg) {
    svg = svg.replace(/<svg\b/, '<svg width="1200" height="800"');
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas'); c.width = 1300; c.height = 900;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 50, 50, 1200, 800);
    return c;
  }

  // Outline signatures for every printed sheet, built once.
  function build() {
    if (sigs) return Promise.resolve(sigs);
    if (building) return building;
    building = (async () => {
      const out = [];
      // every sheet design, old ones included: a horse coloured on an old printout still gets the old horse's rig
      for (const k of Creatures.SHEETS) {
        try { out.push({ kind: Creatures.kindOf(k), sheet: k, ...grid(Cutout.cutout(await svgToCanvas(Creatures.templateSVG(k)), {}).canvas) }); }
        catch (e) { console.warn('sheet signature failed', k, e); }
      }
      // the fish outline sheet lives in the template page
      try {
        const html = await (await fetch('/template')).text();
        const t = new DOMParser().parseFromString(html, 'text/html').querySelector('template#fish');
        const svg = t && t.innerHTML.match(/<svg[\s\S]*<\/svg>/);
        if (svg) out.push({ kind: 'fish', sheet: 'fish', ...grid(Cutout.cutout(await svgToCanvas(svg[0]), {}).canvas) });
      } catch (e) { console.warn('fish signature failed', e); }
      sigs = out;
      return out;
    })();
    return building;
  }

  function score(a, b) {
    let inter = 0, uni = 0;
    for (let i = 0; i < G * G; i++) { inter += a.m[i] & b.m[i]; uni += a.m[i] | b.m[i]; }
    const iou = uni ? inter / uni : 0;
    return iou * Math.exp(-Math.abs(Math.log(a.ratio / b.ratio)) * 3);
  }

  // Legs: in the bottom part of the silhouette, 3+ separate narrow strips side by side.
  function hasLegs(canvas) {
    const W = 120, H = Math.max(20, Math.round(120 * canvas.height / canvas.width));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(canvas, 0, 0, W, H);
    const a = g.getImageData(0, 0, W, H).data;
    let rowsWithLegs = 0, rows = 0;
    for (let y = Math.round(H * 0.8); y < Math.round(H * 0.95); y++) {
      rows++;
      let runs = 0, len = 0, narrow = 0;
      for (let x = 0; x <= W; x++) {
        const on = x < W && a[(y * W + x) * 4 + 3] > 127;
        if (on) len++;
        else if (len) { runs++; if (len < W * 0.18) narrow++; len = 0; }
      }
      if (runs >= 3 && narrow >= 3) rowsWithLegs++;
    }
    return rows > 0 && rowsWithLegs / rows > 0.5;
  }

  /**
   * @param canvas  the cut-out sprite
   * @returns {Promise<{ best: {kind, sheet, score, rotation}, ranked: [...], legs: boolean }>}  (sheet: which design of the kind)
   */
  async function check(canvas) {
    const list = await build();
    const ranked = [];
    for (const rotation of [0, 90, 270, 180]) {
      const d = grid(canvas, rotation);
      for (const s of list) ranked.push({ kind: s.kind, sheet: s.sheet, rotation, score: score(d, s) });
    }
    ranked.sort((x, y) => y.score - x.score);
    return { best: ranked[0], ranked, legs: hasLegs(canvas) };
  }

  // ---- Repair: line the printed outline up with the photo and use it to plug gaps.
  // Flash glare on a shiny marker outline breaks it, and then the paper flood leaks inside and
  // eats white areas (a cow's body). We know where the lines should be: render the sheet's
  // outline, fit it onto the dark lines in the straightened photo (scale + shift, by distance
  // to the nearest dark pixel), and hand it to Cutout as a barrier.
  const outlineCache = {};
  let lastFits = [];
  async function outlinePixels(kind) {
    if (outlineCache[kind]) return outlineCache[kind];
    const svg = Creatures.templateSVG(kind);
    const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1];
    if (!vb) return null;
    const [vx, vy, vw, vh] = vb.split(/[\s,]+/).map(Number);
    const S = 1.5;                                  // render a little larger than sheet units
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/<svg\b/, `<svg width="${vw * S}" height="${vh * S}"`));
    await img.decode();
    const c = document.createElement('canvas'); c.width = Math.round(vw * S); c.height = Math.round(vh * S);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, all = [];
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4] < 200) all.push(vx + x / S, vy + y / S);
    const pts = new Float32Array(all);
    const step = Math.max(1, Math.floor(pts.length / 2 / 1500));   // ~1500 points for fitting
    const fit = []; for (let i = 0; i < pts.length; i += 2 * step) fit.push(pts[i], pts[i + 1]);
    return (outlineCache[kind] = { all: pts, fit: new Float32Array(fit) });
  }

  // The sheet's filled silhouette (every part solid), for trimming a repaired drawing to the sheet.
  const silhouetteCache = {};
  async function silhouette(kind) {
    if (silhouetteCache[kind]) return silhouetteCache[kind];
    const svg = Creatures.templateSVG(kind).replace(/fill="#(fff|ffffff)"/gi, 'fill="#000"').replace(/stroke="#[0-9a-fA-F]{3,6}"/g, 'stroke="#000"');
    const [vx, vy, vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(/[\s,]+/).map(Number);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/<svg\b/, `<svg width="${vw * 2}" height="${vh * 2}"`));
    await img.decode();
    return (silhouetteCache[kind] = { img, vx, vy, vw, vh });
  }

  // Distance (px) from each pixel to the nearest dark line in the working image (chamfer 3-4).
  function darkDistance(work) {
    const w = work.width, h = work.height, N = w * h;
    const d = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const lum = new Float32Array(N), sat = new Float32Array(N);
    for (let i = 0; i < N; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; lum[i] = 0.299 * r + 0.587 * g + 0.114 * b; sat[i] = Math.max(r, g, b) - Math.min(r, g, b); }
    // local paper level: bright percentile per block, so the flash hotspot doesn't matter
    const B = 32, bw = Math.ceil(w / B), bh = Math.ceil(h / B), lev = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      const v = [];
      for (let y = by * B; y < Math.min(h, by * B + B); y += 2) for (let x = bx * B; x < Math.min(w, bx * B + B); x += 2) v.push(lum[y * w + x]);
      v.sort((a, b) => a - b); lev[by * bw + bx] = v[Math.floor(v.length * 0.9)];
    }
    const INF = 1e6, dist = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = i % w, y = (i / w) | 0, L = lev[((y / B) | 0) * bw + ((x / B) | 0)];
      dist[i] = lum[i] < L * 0.62 && sat[i] < lum[i] * 0.35 + 20 ? 0 : INF;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + 3);
      if (y > 0) { v = Math.min(v, dist[i - w] + 3); if (x > 0) v = Math.min(v, dist[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, dist[i - w + 1] + 4); }
      dist[i] = v;
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x; let v = dist[i];
      if (x < w - 1) v = Math.min(v, dist[i + 1] + 3);
      if (y < h - 1) { v = Math.min(v, dist[i + w] + 3); if (x < w - 1) v = Math.min(v, dist[i + w + 1] + 4); if (x > 0) v = Math.min(v, dist[i + w - 1] + 4); }
      dist[i] = v;
    }
    for (let i = 0; i < N; i++) dist[i] /= 3;
    return { dist, w, h };
  }

  // Fit one sheet's outline onto the dark lines: scale + shift around each starting box.
  // Returns { on, kx, ky, cx, cy }: on = share of outline points that land on a drawn line.
  function fitOutline(ol, bb, dist, w, h, starts) {
    const mxs = (bb.x0 + bb.x1) / 2, mys = (bb.y0 + bb.y1) / 2;
    // sheet point -> photo: scale (kx, ky), a small rotation r, then shift to (cx, cy)
    const cost = (P, step, kx, ky, cx, cy, r = 0) => {
      const co = Math.cos(r), si = Math.sin(r);
      let s = 0, n = 0;
      for (let i = 0; i < P.length; i += 2 * step) {
        const u = (P[i] - mxs) * kx, v = (P[i + 1] - mys) * ky;
        const x = Math.round(cx + u * co - v * si), y = Math.round(cy + u * si + v * co);
        s += x < 0 || y < 0 || x >= w || y >= h ? 8 : Math.min(8, dist[y * w + x]); n++;
      }
      return s / n;
    };
    const P = ol.fit, T = Math.max(w, h) * 0.03;
    let best = { c: Infinity };
    const tryAt = (step, kx, ky, cx, cy, r = 0) => { const c = cost(P, step, kx, ky, cx, cy, r); if (c < best.c) best = { c, kx, ky, cx, cy, r }; };
    // coarse: ~190 points, 4% scale steps, shifts of T/3
    for (const st of starts) {
      const kx0 = st.w / (bb.x1 - bb.x0), ky0 = st.h / (bb.y1 - bb.y0), cx0 = st.x + st.w / 2, cy0 = st.y + st.h / 2;
      for (let mx = 0.88; mx <= 1.121; mx += 0.04) for (let my = 0.88; my <= 1.121; my += 0.04)
        for (let tx = -T; tx <= T + 0.01; tx += T / 3) for (let ty = -T; ty <= T + 0.01; ty += T / 3) tryAt(8, kx0 * mx, ky0 * my, cx0 + tx, cy0 + ty);
    }
    if (best.c > 5) return { on: 0 };                // nowhere near: not this sheet
    // medium grid, then settle step by step (scale, shift and a slight turn) using every point,
    // so the outline sits on the drawn line at both ends of the animal
    const b = { ...best };
    for (let mx = 0.97; mx <= 1.031; mx += 0.015) for (let my = 0.97; my <= 1.031; my += 0.015)
      for (let tx = -6; tx <= 6; tx += 2) for (let ty = -6; ty <= 6; ty += 2) tryAt(3, b.kx * mx, b.ky * my, b.cx + tx, b.cy + ty);
    best.c = cost(P, 1, best.kx, best.ky, best.cx, best.cy, best.r);
    for (const [ds, dt, dr] of [[0.01, 2, 0.006], [0.004, 1, 0.003], [0.002, 0.5, 0.0015]]) {
      for (let round = 0, moved = true; moved && round < 40; round++) {
        moved = false;
        const c0 = best.c, q = { ...best };
        for (const [kx, ky, cx, cy, r] of [
          [q.kx * (1 + ds), q.ky, q.cx, q.cy, q.r], [q.kx * (1 - ds), q.ky, q.cx, q.cy, q.r],
          [q.kx, q.ky * (1 + ds), q.cx, q.cy, q.r], [q.kx, q.ky * (1 - ds), q.cx, q.cy, q.r],
          [q.kx, q.ky, q.cx + dt, q.cy, q.r], [q.kx, q.ky, q.cx - dt, q.cy, q.r],
          [q.kx, q.ky, q.cx, q.cy + dt, q.r], [q.kx, q.ky, q.cx, q.cy - dt, q.r],
          [q.kx, q.ky, q.cx, q.cy, q.r + dr], [q.kx, q.ky, q.cx, q.cy, q.r - dr],
        ]) if (Math.abs(r) < 0.035) tryAt(1, kx, ky, cx, cy, r);
        if (best.c < c0 - 1e-6) moved = true;
      }
    }
    const co = Math.cos(best.r), si = Math.sin(best.r);
    best.place = (x, y) => { const u = (x - mxs) * best.kx, v = (y - mys) * best.ky; return [Math.round(best.cx + u * co - v * si), Math.round(best.cy + u * si + v * co)]; };
    let on = 0;
    for (let i = 0; i < P.length; i += 2) {
      const [x, y] = best.place(P[i], P[i + 1]);
      if (x >= 0 && y >= 0 && x < w && y < h && dist[y * w + x] <= 2.5) on++;
    }
    best.on = on / (P.length / 2);
    return best;
  }


  /**
   * Rebuild a cutout of a printed sheet whose outline was broken (flash glare on marker).
   * Fits every candidate sheet's outline to the drawn lines and keeps the one that explains
   * them best: its lines are drawn (on) AND the drawn lines are its lines (explained), so the
   * horse outline doesn't win on a prince sheet just because the horse is part of it, and the
   * prince outline can't add a rider to a horse.
   * @returns {Promise<null | { res, kind, sheet, barrier, on, explained }>}
   */
  async function repair(src, opt, res, kinds = Creatures.SHEETS) {
    if (!res || !res.work) return null;
    lastFits = [];
    const tD = performance.now();
    const { dist, w, h } = darkDistance(res.work);
    lastFits.push({ kind: 'distance map', ms: Math.round(performance.now() - tD) });
    // starting boxes: what the cutout found, and the spread of dark lines below the title
    const starts = [{ x: res.rect.x + 3, y: res.rect.y + 3, w: res.rect.w - 6, h: res.rect.h - 6 }];
    {
      const xs = [], ys = [], top = res.flattened || res.work.height < res.work.width ? h * 0.16 : 0;
      for (let y = Math.ceil(top); y < h; y += 2) for (let x = 0; x < w; x += 2) if (dist[y * w + x] === 0) { xs.push(x); ys.push(y); }
      if (xs.length > 200) {
        xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
        const q = (v, p) => v[Math.floor(v.length * p)];
        const x0 = q(xs, 0.005), x1 = q(xs, 0.995), y0 = q(ys, 0.005), y1 = q(ys, 0.995);
        starts.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      }
    }
    // dark pixels near the drawing, to measure how much of them an outline explains
    let best = null;
    for (const kind of kinds) {
      const def = Creatures.DEFS[kind];
      if (!def) continue;
      const ol = await outlinePixels(kind);
      if (!ol) continue;
      const tF = performance.now();
      const fit = fitOutline(ol, def.bbox, dist, w, h, starts);
      if (fit.on < 0.4) { lastFits.push({ kind, on: +fit.on.toFixed(2), ms: Math.round(performance.now() - tF) }); continue; }
      // explained: of the dark line pixels inside the fitted box (grown 4%), how many lie on the outline
      const near = new Uint8Array(w * h), A = ol.all;
      let bx0 = w, by0 = h, bx1 = 0, by1 = 0;
      for (let i = 0; i < A.length; i += 2) {
        const [x, y] = fit.place(A[i], A[i + 1]);
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) near[yy * w + xx] = 1;
        }
      }
      const gx = (bx1 - bx0) * 0.04, gy = (by1 - by0) * 0.04;
      let dk = 0, ex = 0;
      for (let y = Math.max(0, Math.round(by0 - gy)); y < Math.min(h, by1 + gy); y++)
        for (let x = Math.max(0, Math.round(bx0 - gx)); x < Math.min(w, bx1 + gx); x++) {
          const i = y * w + x;
          // thin line pixels only (a filled black spot is all dark, not a line)
          if (dist[i] === 0 && !(x > 2 && x < w - 3 && dist[i - 3] === 0 && dist[i + 3] === 0 && dist[i - 3 * w] === 0 && dist[i + 3 * w] === 0)) { dk++; if (near[i]) ex++; }
        }
      const explained = dk ? ex / dk : 0;
      const score = fit.on * explained;
      lastFits.push({ kind, on: +fit.on.toFixed(2), explained: +explained.toFixed(2), ms: Math.round(performance.now() - tF) });
      if (!best || score > best.score) best = { kind, fit, ol, score, explained };
    }
    if (!best) return null;
    const mask = new Uint8Array(w * h), A = best.ol.all;
    for (let i = 0; i < A.length; i += 2) {
      const [x, y] = best.fit.place(A[i], A[i + 1]);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) mask[yy * w + xx] = 1;
      }
    }
    // the sheet's silhouette at the fitted place, grown 2px: anything outside it (a stray bit of the
    // child's own line beside the fitted one) is trimmed, so the moving parts cut cleanly
    const sil = await silhouette(best.kind);
    const sc = document.createElement('canvas'); sc.width = w; sc.height = h;
    const sg = sc.getContext('2d', { willReadFrequently: true });
    const fp = best.fit, mxs = (Creatures.DEFS[best.kind].bbox.x0 + Creatures.DEFS[best.kind].bbox.x1) / 2, mys = (Creatures.DEFS[best.kind].bbox.y0 + Creatures.DEFS[best.kind].bbox.y1) / 2;
    const co = Math.cos(fp.r), si = Math.sin(fp.r);
    // x' = cx + (x-mxs)kx·cos - (y-mys)ky·sin ;  y' = cy + (x-mxs)kx·sin + (y-mys)ky·cos
    const M = [fp.kx * co, fp.kx * si, -fp.ky * si, fp.ky * co, fp.cx - mxs * fp.kx * co + mys * fp.ky * si, fp.cy - mxs * fp.kx * si - mys * fp.ky * co];
    sg.setTransform(...M);
    sg.drawImage(sil.img, sil.vx, sil.vy, sil.vw, sil.vh);
    const sd = sg.getImageData(0, 0, w, h).data;
    let shape = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) shape[i] = sd[i * 4 + 3] > 60 ? 1 : 0;
    for (let r = 0; r < 2; r++) {
      const g2 = shape.slice();
      for (let i = 0; i < w * h; i++) if (!shape[i]) { const x = i % w; if ((x > 0 && shape[i - 1]) || (x < w - 1 && shape[i + 1]) || (i >= w && shape[i - w]) || (i < w * h - w && shape[i + w])) g2[i] = 1; }
      shape = g2;
    }
    // where the sheet's bounding box lands: the cutout crops to exactly this, so the animation's
    // cut lines (placed by that box) fall on the fitted outline, not on a stray line beside it
    const bbx = Creatures.DEFS[best.kind].bbox, cs = [[bbx.x0, bbx.y0], [bbx.x1, bbx.y0], [bbx.x0, bbx.y1], [bbx.x1, bbx.y1]].map(([x, y]) => best.fit.place(x, y));
    const box = { x0: Math.min(...cs.map((c) => c[0])), y0: Math.min(...cs.map((c) => c[1])), x1: Math.max(...cs.map((c) => c[0])), y1: Math.max(...cs.map((c) => c[1])) };
    // sheet: sheet -> photo transform and silhouette, so Cutout masks with the sheet and outputs in sheet coordinates
    const barrier = { mask, shape, box, w, h, sheet: { M, bbox: Creatures.DEFS[best.kind].bbox, sil } };
    return { res: Cutout.cutout(src, { ...opt, barrier }), kind: Creatures.kindOf(best.kind), sheet: best.kind, barrier, on: best.fit.on, explained: best.explained };
  }

  window.SheetCheck = { check, repair, warm: build, get lastFits() { return lastFits; } };
})();
