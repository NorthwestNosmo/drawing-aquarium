// Paper cutout: turns a photo/scan of a drawing on white paper into a transparent sprite.
//
// Steps:
//  1. Estimate the local paper brightness (handles shadows / uneven phone lighting).
//  2. Find the sheet of paper itself (ignores the table around it if visible).
//  3. "Ink" = pixels noticeably darker than the local paper, or colourful.
//  4. Flood-fill the paper background from the outside; everything enclosed by the
//     drawing's outline is kept (so white parts inside the fish stay white).
//     A tilted / keystoned photo of the sheet is first flattened back to a rectangle.
//  5. Drop small specks, flat-field the colours (paper -> pure white), crop, soften edges.
(function () {
  const WORK_MAX = 1000;   // processing resolution (longest side)
  const OUT_MAX = 600;     // output sprite resolution (longest side)

  function toCanvas(src, rotation, max = WORK_MAX) {
    const sw = src.width, sh = src.height;
    const s = Math.min(1, max / Math.max(sw, sh));
    let w = Math.round(sw * s), h = Math.round(sh * s);
    const rot = ((rotation % 360) + 360) % 360;
    const c = document.createElement('canvas');
    if (rot === 90 || rot === 270) { c.width = h; c.height = w; } else { c.width = w; c.height = h; }
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(src, -w / 2, -h / 2, w, h);
    return c;
  }

  // Local paper brightness. Image is split into blocks; each block's value is a high
  // percentile of its neutral (unsaturated) pixels. Blocks that are mostly drawing
  // (colourful or much darker than the paper) are filled in from their neighbours.
  // Returns { raw, bg }: raw = unfilled map (used to find the sheet), bg = filled map.
  function backgroundMap(lum, sat, w, h) {
    const B = Math.max(16, Math.round(Math.max(w, h) / 24));
    const bw = Math.ceil(w / B), bh = Math.ceil(h / B), NB = bw * bh;
    const rawB = new Float32Array(NB), neutralB = new Float32Array(NB), neutralFrac = new Float32Array(NB), neutralLo = new Float32Array(NB);
    const hist = new Uint32Array(256), histN = new Uint32Array(256);
    const pct = (hs, n, q = 0.9) => { let acc = 0; const t = n * q; for (let i = 0; i < 256; i++) { acc += hs[i]; if (acc >= t) return i; } return 255; };
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      hist.fill(0); histN.fill(0); let n = 0, nn = 0;
      for (let y = by * B; y < Math.min(h, (by + 1) * B); y += 2)
        for (let x = bx * B; x < Math.min(w, (bx + 1) * B); x += 2) {
          const i = y * w + x, l = lum[i] | 0;
          hist[l]++; n++;
          if (sat[i] < 0.16 * lum[i] + 8) { histN[l]++; nn++; }
        }
      const b = by * bw + bx;
      rawB[b] = pct(hist, n);
      neutralFrac[b] = nn / n;
      neutralB[b] = nn ? pct(histN, nn) : 0;
      neutralLo[b] = nn ? pct(histN, nn, 0.1) : 0;
    }
    const sortedRaw = Float32Array.from(rawB).sort();
    const paperLevel = sortedRaw[Math.floor(NB * 0.85)];
    // fill invalid blocks by diffusion from valid ones
    const blocks = new Float32Array(NB), valid = new Uint8Array(NB);
    for (let b = 0; b < NB; b++) {
      if (neutralFrac[b] > 0.15 && neutralB[b] > paperLevel * 0.62) { valid[b] = 1; blocks[b] = neutralB[b]; }
    }
    // Shadows (a phone or a hand over the sheet): grey, even blocks darker than the cut-off above.
    // A solid grey marker fill is even too, so the difference is the edge: a shadow fades in, block
    // by block, from the lit paper; marker starts abruptly at its outline. Grow from lit paper
    // through even grey blocks, allowing only gentle steps down.
    const even = (b) => neutralFrac[b] > 0.8 && neutralB[b] > paperLevel * 0.3 && neutralLo[b] > neutralB[b] * 0.82;
    for (let grew = true; grew;) {
      grew = false;
      for (let b = 0; b < NB; b++) {
        if (valid[b] || !even(b)) continue;
        const x = b % bw, y = (b / bw) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
          const n = yy * bw + xx;
          if (valid[n] && neutralB[b] >= blocks[n] * 0.8) { valid[b] = 1; blocks[b] = neutralB[b]; grew = true; break; }
        }
      }
    }
    let anyValid = valid.some((v) => v);
    if (!anyValid) { valid.fill(1); blocks.set(rawB); }
    for (let iter = 0; iter < bw + bh; iter++) {
      let changed = false;
      const nextValid = valid.slice();
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        const b = y * bw + x; if (valid[b]) continue;
        let s = 0, c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= bw || yy >= bh || !valid[yy * bw + xx]) continue;
          s += blocks[yy * bw + xx]; c++;
        }
        if (c) { blocks[b] = s / c; nextValid[b] = 1; changed = true; }
      }
      valid.set(nextValid);
      if (!changed) break;
    }
    // light 3x3 smoothing
    const smooth = (src) => {
      const out = new Float32Array(NB);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        let s = 0, c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
          s += src[yy * bw + xx]; c++;
        }
        out[y * bw + x] = s / c;
      }
      return out;
    };
    return { raw: upsample(smooth(rawB), bw, bh, B, w, h), bg: upsample(smooth(blocks), bw, bh, B, w, h), paperLevel };
  }

  function upsample(blocks, bw, bh, B, w, h) {
    const bg = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const fy = Math.min(bh - 1, Math.max(0, (y + 0.5) / B - 0.5));
      const y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < w; x++) {
        const fx = Math.min(bw - 1, Math.max(0, (x + 0.5) / B - 0.5));
        const x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), tx = fx - x0;
        const a = blocks[y0 * bw + x0], b = blocks[y0 * bw + x1], c = blocks[y1 * bw + x0], d = blocks[y1 * bw + x1];
        bg[y * w + x] = Math.max(1, (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty);
      }
    }
    return bg;
  }

  // Flood fill from given seed indices over pixels where passable[i] is 1. Returns visited mask.
  function flood(passable, w, h, seeds) {
    const seen = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let sp = 0;
    for (const s of seeds) if (passable[s] && !seen[s]) { seen[s] = 1; stack[sp++] = s; }
    while (sp) {
      const i = stack[--sp], x = i % w;
      if (x > 0 && passable[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack[sp++] = i - 1; }
      if (x < w - 1 && passable[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack[sp++] = i + 1; }
      if (i >= w && passable[i - w] && !seen[i - w]) { seen[i - w] = 1; stack[sp++] = i - w; }
      if (i < w * (h - 1) && passable[i + w] && !seen[i + w]) { seen[i + w] = 1; stack[sp++] = i + w; }
    }
    return seen;
  }

  function borderSeeds(w, h) {
    const s = [];
    for (let x = 0; x < w; x++) s.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) s.push(y * w, y * w + w - 1);
    return s;
  }

  // Square max-filter (dilation) of radius r, separable.
  function dilate(mask, w, h, r) {
    if (r <= 0) return mask;
    const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      let run = -1e9;
      for (let x = 0; x < w; x++) { if (mask[y * w + x]) run = x; tmp[y * w + x] = x - run <= r ? 1 : 0; }
      run = 1e9;
      for (let x = w - 1; x >= 0; x--) { if (mask[y * w + x]) run = x; if (run - x <= r) tmp[y * w + x] = 1; }
    }
    for (let x = 0; x < w; x++) {
      let run = -1e9;
      for (let y = 0; y < h; y++) { if (tmp[y * w + x]) run = y; out[y * w + x] = y - run <= r ? 1 : 0; }
      run = 1e9;
      for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) run = y; if (run - y <= r) out[y * w + x] = 1; }
    }
    return out;
  }
  const erode = (mask, w, h, r) => {
    const inv = new Uint8Array(w * h);
    for (let i = 0; i < inv.length; i++) inv[i] = mask[i] ? 0 : 1;
    const d = dilate(inv, w, h, r);
    for (let i = 0; i < d.length; i++) d[i] = d[i] ? 0 : 1;
    return d;
  };

  // Connected components (4-neighbour). Returns { labels, sizes }
  function components(mask, w, h) {
    const labels = new Int32Array(w * h);
    const sizes = [0];
    const stack = new Int32Array(w * h);
    let next = 1;
    for (let s = 0; s < w * h; s++) {
      if (!mask[s] || labels[s]) continue;
      let sp = 0, size = 0;
      stack[sp++] = s; labels[s] = next;
      while (sp) {
        const i = stack[--sp], x = i % w; size++;
        const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
        for (const j of nb) if (j >= 0 && j < w * h && mask[j] && !labels[j]) { labels[j] = next; stack[sp++] = j; }
      }
      sizes.push(size); next++;
    }
    return { labels, sizes };
  }

  // The sheet's four corners from the paper mask: the extreme points along the diagonals.
  // Returns null unless the mask really is a convex four-sided sheet.
  function paperCorners(paper, w, h) {
    const best = [[-1e9, 0], [-1e9, 0], [-1e9, 0], [-1e9, 0]];   // TL, TR, BR, BL
    let count = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!paper[y * w + x]) continue;
      count++;
      const sc = [-x - y, x - y, x + y, y - x];
      for (let k = 0; k < 4; k++) if (sc[k] > best[k][0]) best[k] = [sc[k], y * w + x];
    }
    const q = best.map(([, i]) => [i % w, (i / w) | 0]);
    let area = 0;
    for (let k = 0; k < 4; k++) { const [x0, y0] = q[k], [x1, y1] = q[(k + 1) % 4]; area += x0 * y1 - x1 * y0; }
    area /= 2;
    // a real sheet: big, and the mask fills its quad (a hand or a bent corner breaks this)
    if (area < w * h * 0.12 || count / area < 0.93 || count / area > 1.04) return null;
    return q;
  }

  // Homography mapping the unit square (0,0)(1,0)(1,1)(0,1) onto quad q, as a function.
  function squareToQuad(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / den, hh = (dx1 * dy3 - dx3 * dy1) / den;
    const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
    return (u, v) => { const z = g * u + hh * v + 1; return [(a * u + b * v + x0) / z, (d * u + e * v + y0) / z]; };
  }

  // Flatten a photographed sheet: warp the quad back to a rectangle (like a scanner app).
  // Samples a higher-resolution copy of the photo so the result stays sharp.
  function flatten(src, rotation, q, workW) {
    const hi = toCanvas(src, rotation, 2400);
    const k = hi.width / workW;
    const Q = q.map(([x, y]) => [x * k, y * k]);
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let qw = (len(Q[0], Q[1]) + len(Q[3], Q[2])) / 2;
    let qh = (len(Q[0], Q[3]) + len(Q[1], Q[2])) / 2;
    // Keystone shortens the far edge, so the measured shape is a little off. Printed sheets are
    // US Letter or A4: snap to the nearer one when close.
    let qwh = qw / qh;
    const flip = qwh < 1 ? 1 / qwh : qwh;
    const paperAspect = Math.abs(flip - 11 / 8.5) < Math.abs(flip - Math.SQRT2) ? 11 / 8.5 : Math.SQRT2;
    if (Math.abs(flip / paperAspect - 1) < 0.07) qwh = qwh < 1 ? 1 / paperAspect : paperAspect;
    if (qwh >= 1) { qw = qh * qwh; } else { qh = qw / qwh; }
    const s = Math.min(1, WORK_MAX / Math.max(qw, qh));
    const ow = Math.round(qw * s), oh = Math.round(qh * s);
    const sd = hi.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, hi.width, hi.height).data;
    const out = document.createElement('canvas'); out.width = ow; out.height = oh;
    const oc = out.getContext('2d', { willReadFrequently: true });
    const od = oc.createImageData(ow, oh), o = od.data;
    const map = squareToQuad(Q), HW = hi.width, HH = hi.height;
    // trim a sliver off each side so the paper's own edge isn't in the picture
    const m = 0.006;
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const [sx, sy] = map(m + (x + 0.5) / ow * (1 - 2 * m), m + (y + 0.5) / oh * (1 - 2 * m));
      const x0 = Math.max(0, Math.min(HW - 2, sx | 0)), y0 = Math.max(0, Math.min(HH - 2, sy | 0));
      const tx = Math.min(1, Math.max(0, sx - x0)), ty = Math.min(1, Math.max(0, sy - y0));
      const p = (y * ow + x) * 4, i00 = (y0 * HW + x0) * 4, i10 = i00 + 4, i01 = i00 + HW * 4, i11 = i01 + 4;
      for (let c = 0; c < 3; c++)
        o[p + c] = (sd[i00 + c] * (1 - tx) + sd[i10 + c] * tx) * (1 - ty) + (sd[i01 + c] * (1 - tx) + sd[i11 + c] * tx) * ty;
      o[p + 3] = 255;
    }
    oc.putImageData(od, 0, 0);
    return out;
  }

  /**
   * @param src  HTMLImageElement / ImageBitmap
   * @param opt  { rotation, flip, sensitivity (0..1), gap (px), keepInside (bool) }
   * @returns { canvas, debug } or throws if nothing found
   */
  function cutout(src, opt = {}) {
    const sensitivity = opt.sensitivity ?? 0.5;
    const gap = opt.gap ?? 2;
    const keepInside = opt.keepInside ?? true;
    const work = toCanvas(src, opt.rotation || 0);
    const w = work.width, h = work.height, N = w * h;
    const wctx = work.getContext('2d', { willReadFrequently: true });
    const img = wctx.getImageData(0, 0, w, h);
    const px = img.data;

    const lum = new Float32Array(N), sat = new Float32Array(N);
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      const r = px[p], g = px[p + 1], b = px[p + 2];
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      sat[i] = Math.max(r, g, b) - Math.min(r, g, b);
    }
    const { raw, bg, paperLevel } = backgroundMap(lum, sat, w, h);

    // --- 2. Find the sheet of paper: bright region not connected to the photo border.
    // Pixel-level test (the block map is too coarse near the paper's edge): not paper if the
    // pixel is clearly darker than the paper or tinted (wood, fabric). Drawing pixels inside the
    // sheet fail this test too, but they are enclosed by paper so the border flood can't reach them.
    // Both the pixel AND its coarse area must look like non-paper, so shadows on the sheet survive.
    const notBright = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      // Tinted (wood, fabric) or really dark (black desk). A phone's shadow on the paper is
      // grey and only moderately dark, so it must not count, or the flood leaks into the sheet.
      const tinted = sat[i] > 0.18 * lum[i] + 12 && lum[i] < paperLevel * 0.9;
      const dark = lum[i] < paperLevel * 0.42;
      notBright[i] = (tinted || dark) && (raw[i] < paperLevel * 0.85 || lum[i] < paperLevel * 0.42) ? 1 : 0;
    }
    // region outside the paper = non-paper reachable from the image border
    const outsidePaper = flood(notBright, w, h, borderSeeds(w, h));
    let outsideCount = 0;
    for (let i = 0; i < N; i++) outsideCount += outsidePaper[i];
    const usePaperMask = outsideCount > N * 0.03 && outsideCount < N * 0.85;
    const paper = new Uint8Array(N);
    for (let i = 0; i < N; i++) paper[i] = usePaperMask ? (outsidePaper[i] ? 0 : 1) : 1;
    // A photographed sheet that is tilted or seen at an angle: straighten it and start again,
    // so template body parts line up with the drawing.
    if (usePaperMask && !opt.flat) {
      const q = paperCorners(paper, w, h);
      if (q) {
        const tilt = Math.max(Math.abs(q[1][1] - q[0][1]), Math.abs(q[2][1] - q[3][1]), Math.abs(q[3][0] - q[0][0]), Math.abs(q[2][0] - q[1][0]));
        if (tilt > Math.max(w, h) * 0.004) {
          const res = cutout(flatten(src, opt.rotation || 0, q, w), { ...opt, rotation: 0, flat: true });
          res.flattened = q;
          return res;
        }
      }
    }
    // shrink paper slightly so the paper's own edge/shadow isn't picked up as ink
    const paperIn = usePaperMask ? erode(paper, w, h, Math.round(Math.max(w, h) * 0.015)) : paper;

    // Flash photo? The flash lights the middle of the sheet much harder than the rest, so the
    // paper's brightness peaks well inside the sheet (room light peaks at an edge or corner).
    // A bright lamp straight overhead looks the same, and gets the same treatment.
    let flash = false, hotLevel = Infinity;
    {
      let px0 = w, py0 = h, px1 = 0, py1 = 0, best = 0, bi = 0;
      const vals = [];
      for (let i = 0; i < N; i += 7) {
        if (!paperIn[i]) continue;
        const x = i % w, y = (i / w) | 0;
        if (x < px0) px0 = x; if (x > px1) px1 = x; if (y < py0) py0 = y; if (y > py1) py1 = y;
        vals.push(bg[i]);
        if (bg[i] > best) { best = bg[i]; bi = i; }
      }
      if (vals.length > 100) {
        vals.sort((a, b) => a - b);
        const low = vals[Math.floor(vals.length * 0.25)];
        const bx = bi % w, by = (bi / w) | 0, mw = (px1 - px0) * 0.15, mh = (py1 - py0) * 0.15;
        flash = best / low > 1.2 && bx > px0 + mw && bx < px1 - mw && by > py0 + mh && by < py1 - mh;
        hotLevel = flash ? low + 0.75 * (best - low) : Infinity;
      }
    }

    // --- 3. Ink detection, relative to the local paper brightness
    const darkT = 0.32 - sensitivity * 0.24;      // 0.32 (strict) .. 0.08 (sensitive)
    const satT = 70 - sensitivity * 45;            // 70 .. 25
    const ink = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (!paperIn[i]) continue;
      const rel = lum[i] / bg[i];
      const satRel = sat[i] * (255 / bg[i]);
      if (rel < 1 - darkT || satRel > satT) ink[i] = 1;
    }
    // clear a thin frame at the image border (photo edges often have dark vignettes)
    const fr = Math.round(Math.max(w, h) * 0.006);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (x < fr || y < fr || x >= w - fr || y >= h - fr) ink[y * w + x] = 0;

    // White balance: the paper's average tint (warm lamps, cool daylight) is divided out.
    let wr = 0, wg = 0, wb = 0, wn = 0;
    for (let i = 0; i < N; i += 3) {
      if (!paperIn[i] || ink[i] || lum[i] < bg[i] * 0.85) continue;
      const p = i * 4; wr += px[p] / lum[i]; wg += px[p + 1] / lum[i]; wb += px[p + 2] / lum[i]; wn++;
    }
    const WB = wn > 500 ? [wn / wr, wn / wg, wn / wb].map((v) => Math.min(1.35, Math.max(0.75, v))) : [1, 1, 1];

    // --- 4. Shape = ink plus (optionally) everything the outline encloses
    let shape;
    const inkClosed = dilate(ink, w, h, gap);
    // A known outline (from the printed sheet, lined up by SheetCheck) closes gaps that flash
    // glare punched in the drawn outline, so the inside can't leak away.
    const barrier = opt.barrier && opt.barrier.w === w && opt.barrier.h === h ? opt.barrier.mask : null;
    if (barrier) for (let i = 0; i < N; i++) if (barrier[i]) inkClosed[i] = 1;
    if (keepInside) {
      const passable = new Uint8Array(N);
      for (let i = 0; i < N; i++) passable[i] = inkClosed[i] ? 0 : 1;
      const outside = flood(passable, w, h, borderSeeds(w, h));
      shape = new Uint8Array(N);
      for (let i = 0; i < N; i++) shape[i] = outside[i] ? 0 : 1;
      shape = erode(shape, w, h, gap); // undo the dilation on the outer edge
      for (let i = 0; i < N; i++) if (ink[i]) shape[i] = 1;
    } else {
      shape = ink;
    }

    // --- 5a. Keep the big pieces, drop specks / dust / stray marks
    const { labels, sizes } = components(shape, w, h);
    let biggest = 0;
    for (let k = 1; k < sizes.length; k++) biggest = Math.max(biggest, sizes[k]);
    if (biggest < N * 0.002) throw new Error('No drawing found. Try a higher sensitivity or a closer photo.');
    // Pieces count only if they are near the drawing: printed words on the sheet (the title)
    // are big enough to pass the size test, but they sit well away from the picture.
    const nc = sizes.length, bx0 = new Int32Array(nc).fill(w), by0 = new Int32Array(nc).fill(h), bx1 = new Int32Array(nc), by1 = new Int32Array(nc);
    for (let i = 0; i < N; i++) {
      const k = labels[i]; if (!k) continue;
      const x = i % w, y = (i / w) | 0;
      if (x < bx0[k]) bx0[k] = x; if (x > bx1[k]) bx1[k] = x; if (y < by0[k]) by0[k] = y; if (y > by1[k]) by1[k] = y;
    }
    const keep = new Uint8Array(nc);
    const main = sizes.indexOf(biggest);
    keep[main] = 1;
    let ux0 = bx0[main], uy0 = by0[main], ux1 = bx1[main], uy1 = by1[main];
    const near = Math.max(w, h) * 0.035;
    for (let grew = true; grew;) {
      grew = false;
      for (let k = 1; k < nc; k++) {
        if (keep[k] || sizes[k] < biggest * 0.04) continue;
        const gx = Math.max(0, bx0[k] - ux1, ux0 - bx1[k]), gy = Math.max(0, by0[k] - uy1, uy0 - by1[k]);
        if (Math.max(gx, gy) > near) continue;
        keep[k] = 1; grew = true;
        ux0 = Math.min(ux0, bx0[k]); uy0 = Math.min(uy0, by0[k]); ux1 = Math.max(ux1, bx1[k]); uy1 = Math.max(uy1, by1[k]);
      }
    }
    let minX = w, minY = h, maxX = 0, maxY = 0;
    const final = new Uint8Array(N);
    // a repaired printed sheet: nothing outside the sheet's own silhouette belongs to the drawing
    const sheetShape = barrier && opt.barrier.shape;
    for (let i = 0; i < N; i++) if (keep[labels[i]] && (!sheetShape || sheetShape[i])) {
      final[i] = 1;
      const x = i % w, y = (i / w) | 0;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }

    // --- 5a'. Flash glare: shiny wax and marker reflect the flash as white blotches inside the
    // colouring. Inside the drawing, near the flash's hotspot, a paper-white patch that is
    // surrounded by colour (not by the outline) is glare: fill it in from the colour around it.
    let glareFilled = 0;
    if (flash) {
      const cand = new Uint8Array(N);
      // (a fitted sheet outline keeps a glare patch apart from white parts like the legs)
      for (let i = 0; i < N; i++) if (final[i] && !ink[i] && !(barrier && barrier[i]) && bg[i] >= hotLevel) cand[i] = 1;
      const cc = components(cand, w, h);
      const colourful = (i) => ink[i] && sat[i] * (255 / bg[i]) > satT;
      const ncc = cc.sizes.length, colN = new Float32Array(ncc), allN = new Float32Array(ncc);
      for (let i = 0; i < N; i++) {
        const k = cc.labels[i]; if (!k) continue;
        const x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j < 0 || j >= N || cc.labels[j] === k || (barrier && barrier[j])) continue;   // the sheet outline doesn't count
          allN[k]++; if (colourful(j)) colN[k]++;
        }
      }
      let shapeArea = 0; for (let i = 0; i < N; i++) shapeArea += final[i];
      // without a known outline only small patches are filled (a big white area may be meant);
      // with the sheet's outline fitted, a patch is clearly inside one coloured part
      const maxPatch = barrier ? 0.4 : 0.05;
      const glare = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const k = cc.labels[i];
        if (k && allN[k] > 0 && colN[k] / allN[k] > 0.6 && cc.sizes[k] < shapeArea * maxPatch) { glare[i] = 1; glareFilled++; }
      }
      // fill each patch with the average of the strongest colour around it (the crayon where the
      // flash didn't wash it out), with a little grain so it doesn't look painted on
      const sumR = new Float32Array(ncc), sumG = new Float32Array(ncc), sumB = new Float32Array(ncc), sumL = new Float32Array(ncc), cnt = new Float32Array(ncc);
      for (let i = 0; i < N; i++) {
        const k = cc.labels[i]; if (!k || !glare[i]) continue;
        const x = i % w;
        for (const j of [x > 1 ? i - 2 : -1, x < w - 2 ? i + 2 : -1, i - 2 * w, i + 2 * w]) {
          if (j < 0 || j >= N || cc.labels[j] === k || !colourful(j)) continue;
          const p = j * 4; sumR[k] += px[p]; sumG[k] += px[p + 1]; sumB[k] += px[p + 2]; sumL[k] += bg[j]; cnt[k]++;
        }
      }
      for (let i = 0; i < N; i++) {
        if (!glare[i]) continue;
        const k = cc.labels[i], c = cnt[k]; if (!c) continue;
        const p = i * 4, n = (Math.random() - 0.5) * 14;
        px[p] = sumR[k] / c + n; px[p + 1] = sumG[k] / c + n; px[p + 2] = sumB[k] / c + n; bg[i] = sumL[k] / c;
      }
    }
    // where the known outline bridged a gap, draw it in the outline's grey
    if (barrier) for (let i = 0; i < N; i++) if (barrier[i] && final[i] && !ink[i]) { const p = i * 4; px[p] = px[p + 1] = px[p + 2] = bg[i] * 0.3; }

    // --- 5b. Soft alpha (3x3 box blur of the mask) + flat-field colours
    // flat-field (paper -> white), then make crayon look vivid on a projector:
    // deepen colours away from white (white stays white) and lift saturation.
    const colour = (i, od, o) => {
      const p = i * 4, k = 255 / bg[i];
      let r = Math.min(255, px[p] * k * WB[0]), g = Math.min(255, px[p + 1] * k * WB[1]), b = Math.min(255, px[p + 2] * k * WB[2]);
      const D = 1.35;
      r = 255 - (255 - r) * D; g = 255 - (255 - g) * D; b = 255 - (255 - b) * D;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      const S = 1.6;
      od[o] = l + (r - l) * S; od[o + 1] = l + (g - l) * S; od[o + 2] = l + (b - l) * S;
    };
    // A printed sheet lined up by SheetCheck: the sheet's own silhouette is the mask. The photo is
    // sampled straight into sheet coordinates (the sheet's bounding box), so every drawing of a
    // sheet comes out the same shape and each part lands exactly on its piece of the rig.
    // Anything outside the silhouette is ignored, whatever the paper flood found.
    const sheet = barrier && opt.barrier.sheet;
    let crop, cw, ch;
    if (sheet) {
      const b = sheet.bbox, [ma, mb, mc, md, me, mf] = sheet.M, k = Math.sqrt(Math.abs(ma * md - mb * mc));
      cw = Math.max(1, Math.round((b.x1 - b.x0) * k)); ch = Math.max(1, Math.round((b.y1 - b.y0) * k));
      const sc = document.createElement('canvas'); sc.width = cw; sc.height = ch;
      const sg = sc.getContext('2d', { willReadFrequently: true });
      sg.setTransform(k, 0, 0, k, -b.x0 * k, -b.y0 * k);
      sg.drawImage(sheet.sil.img, sheet.sil.vx, sheet.sil.vy, sheet.sil.vw, sheet.sil.vh);
      const out = sg.getImageData(0, 0, cw, ch), od = out.data;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const o = (y * cw + x) * 4, a = od[o + 3];
        if (!a) continue;
        const X = b.x0 + (x + 0.5) / k, Y = b.y0 + (y + 0.5) / k;
        const sx = Math.round(ma * X + mc * Y + me), sy = Math.round(mb * X + md * Y + mf);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) { od[o + 3] = 0; continue; }
        colour(sy * w + sx, od, o);
        od[o + 3] = a;
      }
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.putImageData(out, 0, 0);
      crop = sc;
      const cs = [[b.x0, b.y0], [b.x1, b.y1]].map(([X, Y]) => [ma * X + mc * Y + me, mb * X + md * Y + mf]);
      minX = Math.round(Math.min(cs[0][0], cs[1][0])); minY = Math.round(Math.min(cs[0][1], cs[1][1]));
    } else {
    const pad = 3;
    // a repaired printed sheet: crop to where the sheet's box was fitted (see SheetCheck.repair)
    const box = barrier && opt.barrier.box;
    if (box) { minX = Math.max(0, box.x0); minY = Math.max(0, box.y0); maxX = Math.min(w - 1, box.x1); maxY = Math.min(h - 1, box.y1); }
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    cw = maxX - minX + 1; ch = maxY - minY + 1;
    const out = new ImageData(cw, ch);
    const od = out.data;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const sx = x + minX, sy = y + minY, i = sy * w + sx;
      let a = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = sx + dx, yy = sy + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        a += final[yy * w + xx]; n++;
      }
      const alpha = final[i] ? a / n : a / n * 0.5;
      const o = (y * cw + x) * 4;
      colour(i, od, o);
      od[o + 3] = Math.round(Math.min(1, alpha * 1.6) * 255);
    }
    crop = document.createElement('canvas');
    crop.width = cw; crop.height = ch;
    crop.getContext('2d').putImageData(out, 0, 0);
    }

    // --- scale & flip into final sprite (always stored facing right)
    const s = Math.min(1, OUT_MAX / Math.max(cw, ch));
    const result = document.createElement('canvas');
    result.width = Math.max(1, Math.round(cw * s));
    result.height = Math.max(1, Math.round(ch * s));
    const rctx = result.getContext('2d');
    rctx.imageSmoothingQuality = 'high';
    if (opt.flip) { rctx.translate(result.width, 0); rctx.scale(-1, 1); }
    rctx.drawImage(crop, 0, 0, result.width, result.height);
    // work: the (straightened) working image; rect: where the sprite came from in it (SheetCheck
    // uses both to line a sheet outline up with the drawing); workScale: working px per source px.
    // flash / glareFilled: what the flash check found, so the upload page can give a tip.
    return { canvas: result, work, rect: { x: minX, y: minY, w: cw, h: ch }, workScale: work.width / src.width, flash, glareFilled };
  }

  window.Cutout = { cutout };
})();
