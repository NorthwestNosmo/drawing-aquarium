// Soft background sound for the big screen, made on the fly with the Web Audio API (no audio files).
//   ocean:       a low, slowly swelling underwater hum, drifting water and the odd cluster of bubbles
//   countryside: a light breeze in the grass, rustling leaves and birds singing now and then
// Browsers only allow sound after someone clicks or presses a key on the page, so start() waits for that.
window.Ambience = (() => {
  let ctx = null, master = null, reverb = null, muted = false, volume = 0.6;
  let scene = null, started = false, timers = [];
  const buses = {};
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // ---- building blocks
  function noiseBuffer(kind, seconds = 6) {
    const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        else { // pink (Paul Kellet's filter)
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
        }
      }
      // fade the ends into each other so the loop has no click
      const f = Math.floor(ctx.sampleRate * 0.05);
      for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
    }
    return buf;
  }
  function loop(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = buf.duration - 0.05; s.start(0, rand(0, 3)); return s; }
  function filter(type, freq, q = 0.7) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; }
  function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  // slowly wobble an AudioParam: value = centre ± depth, at hz
  function lfo(param, hz, depth) { const o = ctx.createOscillator(); o.frequency.value = hz; const g = gain(depth); o.connect(g).connect(param); o.start(0); }
  function impulse(seconds) {
    const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    return buf;
  }
  function later(fn, ms) { const t = setTimeout(fn, ms); timers.push(t); }
  function out(node, bus, pan, wet) {        // to the speakers, with a little stereo placement and echo
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    node.connect(p); p.connect(bus);
    const w = gain(wet); p.connect(w); w.connect(reverb);
  }

  // ---- ocean
  function buildOcean(bus) {
    const brown = noiseBuffer('brown'), pink = noiseBuffer('pink');
    const deep = gain(0.55); lfo(deep.gain, 0.06, 0.2);                     // slow swell
    loop(brown).connect(filter('lowpass', 320)).connect(deep).connect(bus);
    const drift = filter('bandpass', 450, 0.8); lfo(drift.frequency, 0.035, 200);
    const driftG = gain(0.1); lfo(driftG.gain, 0.09, 0.05);
    loop(pink).connect(drift).connect(driftG).connect(bus);
  }
  function bubbles() {
    if (scene !== 'ocean') return;
    const n = Math.floor(rand(1, 6)), pan = rand(-0.7, 0.7), bus = buses.ocean;
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = gain(0), f0 = rand(320, 900), d = rand(0.03, 0.08), peak = rand(0.025, 0.07);
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * rand(1.8, 3), t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
      o.connect(g); out(g.connect(filter('lowpass', 2200)), bus, pan + rand(-0.1, 0.1), 0.5);
      o.start(t); o.stop(t + d + 0.1);
      t += rand(0.06, 0.3);
    }
    later(bubbles, rand(1800, 6500));
  }

  // ---- countryside
  function buildMeadow(bus) {
    const pink = noiseBuffer('pink');
    const wind = gain(0.3); lfo(wind.gain, 0.05, 0.14); lfo(wind.gain, 0.13, 0.07);   // gusts
    const windF = filter('bandpass', 650, 0.4); lfo(windF.frequency, 0.04, 250);
    loop(pink).connect(windF).connect(wind).connect(bus);
    const leaves = gain(0.03); lfo(leaves.gain, 0.11, 0.022);
    loop(noiseBuffer('pink')).connect(filter('highpass', 3500)).connect(leaves).connect(bus);
  }
  // one bird note: a short sine sweep with a soft start and a little flutter
  function note(t, f0, f1, d, peak, pan, flutter) {
    const o = ctx.createOscillator(), g = gain(0);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    if (flutter) { const v = ctx.createOscillator(), vg = gain(flutter); v.frequency.value = rand(22, 38); v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + d + 0.05); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + Math.min(0.02, d / 3));
    g.gain.setValueAtTime(peak, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.03);
    o.connect(g); out(g.connect(filter('lowpass', 6500)), buses.country, pan, 0.35);
    o.start(t); o.stop(t + d + 0.06);
  }
  const SONGS = {
    warble(t, pan, peak) {                     // a quick, wandering little tune
      const n = Math.floor(rand(4, 9)); let f = rand(2800, 3800);
      for (let i = 0; i < n; i++) { const d = rand(0.06, 0.12), f1 = f * rand(0.92, 1.15); note(t, f, f1, d, peak, pan, rand(60, 160)); t += d + rand(0.03, 0.07); f = Math.min(4800, Math.max(2400, f1 * rand(0.9, 1.12))); }
    },
    whistle(t, pan, peak) {                    // a clear "tee-yoo"
      const f = rand(2100, 2700);
      note(t, f, f * 1.3, 0.22, peak, pan, 0); note(t + 0.3, f * 1.3, f * 0.95, 0.32, peak, pan, 0);
      if (Math.random() < 0.5) note(t + 0.75, f, f * 1.3, 0.22, peak * 0.9, pan, 0);
    },
    chirps(t, pan, peak) {                     // a few bright chirps
      const n = Math.floor(rand(2, 5)), f = rand(4200, 5200);
      for (let i = 0; i < n; i++) { note(t, f, f * 0.6, 0.05, peak, pan, 0); t += rand(0.09, 0.14); }
    },
  };
  function bird() {
    if (scene !== 'country') return;
    const pan = rand(-0.8, 0.8), peak = rand(0.025, 0.055), song = pick(Object.keys(SONGS));
    SONGS[song](ctx.currentTime + 0.05, pan, peak);
    if (Math.random() < 0.35) later(() => scene === 'country' && SONGS[song](ctx.currentTime + 0.05, pan, peak * 0.9), rand(1200, 2200)); // sings again
    later(bird, rand(2500, 9000));
  }

  // ---- control
  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = gain(0); master.connect(ctx.destination);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(2.8);
    const rv = gain(0.5); reverb.connect(rv).connect(master);
    buses.ocean = gain(0); buses.ocean.connect(master); buildOcean(buses.ocean);
    buses.country = gain(0); buses.country.connect(master); buildMeadow(buses.country);
  }
  function apply(fade = 2) {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const k of Object.keys(buses)) { const p = buses[k].gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(k === scene ? 1 : 0, t + fade); }
    const m = master.gain; m.cancelScheduledValues(t); m.setValueAtTime(m.value, t); m.linearRampToValueAtTime(muted ? 0 : volume, t + (started ? 0.6 : 3));
  }
  function setScene(s) {
    if (s === scene) return;
    scene = s; timers.forEach(clearTimeout); timers = [];
    if (!started) return;
    apply();
    if (s === 'ocean') later(bubbles, 2500); else later(bird, 1500);
  }
  // call from a click or key press: browsers block sound until then
  function start() {
    if (started) return true;
    try { ensure(); ctx.resume(); } catch { return false; }
    if (ctx.state !== 'running') { ctx.resume().then(() => start()); return false; }
    started = true;
    const s = scene; scene = null; apply(0.1); setScene(s);
    return true;
  }
  function tryAutostart() {                  // works when the browser allows sound without a click (e.g. kiosk mode)
    try { ensure(); } catch { return; }
    ctx.resume().then(() => { if (ctx.state === 'running') start(); }).catch(() => {});
  }
  return {
    init(o = {}) { volume = o.volume ?? volume; tryAutostart(); },
    setScene, start,
    toggleMute() { muted = !muted; apply(); return muted; },
    get running() { return started && ctx && ctx.state === 'running'; },
    // for checking in the console: Ambience.debug() -> state, scene, fades and loudness (peak and RMS)
    debug() {
      if (!ctx) return null;
      if (!this._an) { this._an = ctx.createAnalyser(); this._an.fftSize = 4096; master.connect(this._an); }
      const d = new Float32Array(this._an.fftSize); this._an.getFloatTimeDomainData(d);
      let pk = 0, sq = 0; for (const v of d) { pk = Math.max(pk, Math.abs(v)); sq += v * v; }
      return { state: ctx.state, scene, muted, master: +master.gain.value.toFixed(2), ocean: +buses.ocean.gain.value.toFixed(2),
        country: +buses.country.gain.value.toFixed(2), peak: +pk.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(4) };
    },
  };
})();
