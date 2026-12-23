// Shared fish renderer: draws a (right-facing) fish sprite with a swimming body wave.
// The sprite is cut into vertical slices; slices toward the tail swing more than the head.
(function () {
  const SLICES = 28;

  /**
   * @param ctx   2D context
   * @param img   right-facing sprite (Image / Canvas / ImageBitmap)
   * @param x,y   center position
   * @param w,h   drawn size
   * @param phase swim phase (radians, increase over time; faster = more vigorous)
   * @param facing  1 = right, -1 = left. Values in between squash the fish (used for turning).
   * @param opts  { amp, tilt, alpha }
   */
  function drawSwimmingFish(ctx, img, x, y, w, h, phase, facing, opts = {}) {
    const amp = opts.amp ?? 0.09;      // tail swing as fraction of height
    const tilt = opts.tilt ?? 0;        // body pitch in radians
    const iw = img.width, ih = img.height;
    if (!iw || !ih) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt * Math.sign(facing || 1));
    ctx.scale(facing === 0 ? 0.001 : facing, 1);
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    const sw = iw / SLICES, dw = w / SLICES;
    for (let i = 0; i < SLICES; i++) {
      const u = i / (SLICES - 1);           // 0 = tail (left side of sprite), 1 = head
      const tailness = Math.pow(1 - u, 1.6);
      const off = Math.sin(phase - u * 2.6) * amp * h * (0.15 + tailness);
      // tiny horizontal compression where the body bends, keeps it feeling fluid
      const dx = -w / 2 + i * dw;
      ctx.drawImage(img, i * sw, 0, sw + 0.5, ih, dx, -h / 2 + off, dw + 0.8, h);
    }
    ctx.restore();
  }

  window.FishRender = { drawSwimmingFish };
})();
