// Soft background sound for the big screen: a looping recording per scene, crossfaded when the scene
// changes. The recordings are in public/sounds (credits in the README):
//   ocean.mp3    "Underwater Ambience" by Tim_Verberne, CC0            https://freesound.org/s/482167/
//   country.mp3  "Benasque Ambience" by emilijoan, CC BY 4.0           https://freesound.org/s/506958/
// Each recording is turned into a seamless loop when it loads: its last few seconds are blended into its
// first few, so there is no jump or gap where it starts over. Both are evened out to the same loudness.
// Browsers only allow sound after someone clicks or presses a key on the page, so start() waits for that.
window.Ambience = (() => {
  const FILES = { ocean: '/sounds/ocean.mp3', country: '/sounds/country.mp3' };
  const XFADE = 4;         // seconds blended at the loop point
  const LOUDNESS = 0.12;   // target RMS of each recording before the master volume
  const MIX = { ocean: 1, country: 0.25 };   // per-scene adjustment on top of that
  let ctx = null, master = null, muted = false, volume = 0.6, scene = null, started = false;
  const buses = {}, loading = {}, playing = {};

  function makeLoop(buf) {
    const x = Math.min(Math.floor(XFADE * buf.sampleRate), Math.floor(buf.length / 3)), n = buf.length - x;
    const out = ctx.createBuffer(buf.numberOfChannels, n, buf.sampleRate);
    let sq = 0, peak = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const src = buf.getChannelData(ch), dst = out.getChannelData(ch);
      for (let i = 0; i < n; i++) {
        let v = src[i];
        if (i < x) { const k = i / x; v = src[i] * Math.sin(k * Math.PI / 2) + src[n + i] * Math.cos(k * Math.PI / 2); } // equal-power blend
        dst[i] = v; sq += v * v; if (Math.abs(v) > peak) peak = Math.abs(v);
      }
    }
    const rms = Math.sqrt(sq / (n * buf.numberOfChannels)) || 1;
    return { buffer: out, level: Math.min(LOUDNESS / rms, 0.95 / (peak || 1)) };
  }
  function load(s) {
    if (!loading[s]) loading[s] = fetch(FILES[s]).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((ab) => ctx.decodeAudioData(ab)).then(makeLoop)
      .catch((e) => { console.warn('ambience: could not load', FILES[s], e); delete loading[s]; return null; });
    return loading[s];
  }
  async function play(s) {
    if (playing[s]) return;
    playing[s] = true;
    const snd = await load(s);
    if (!snd) { playing[s] = false; return; }
    const src = ctx.createBufferSource(); src.buffer = snd.buffer; src.loop = true;
    const lvl = ctx.createGain(); lvl.gain.value = snd.level * MIX[s];
    src.connect(lvl).connect(buses[s]);
    src.start(0, Math.random() * snd.buffer.duration);   // start somewhere different each time
  }

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    for (const s of Object.keys(FILES)) { buses[s] = ctx.createGain(); buses[s].gain.value = 0; buses[s].connect(master); }
  }
  function ramp(param, to, secs) { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(to, t + secs); }
  function apply(fade = 2.5) {
    if (!ctx) return;
    for (const s of Object.keys(buses)) ramp(buses[s].gain, s === scene ? 1 : 0, fade);
    ramp(master.gain, muted ? 0 : volume, started ? 0.6 : 3);
  }
  function setScene(s) {
    if (!FILES[s] || s === scene) return;
    scene = s;
    if (!ctx) return;
    load(s);                                    // fetch early, even before sound is allowed
    if (!started) return;
    play(s); apply();
    for (const o of Object.keys(FILES)) if (o !== s) load(o);   // have the other one ready for a switch
  }
  // call from a click or key press: browsers block sound until then
  function start() {
    if (started) return true;
    try { ensure(); ctx.resume(); } catch { return false; }
    if (ctx.state !== 'running') { ctx.resume().then(() => start()); return false; }
    started = true;
    const s = scene; scene = null; setScene(s); apply(0.1);
    return true;
  }
  return {
    init(o = {}) {
      volume = o.volume ?? volume;
      try { ensure(); } catch { return; }
      if (scene) load(scene);
      ctx.resume().then(() => { if (ctx.state === 'running') start(); }).catch(() => {}); // kiosk mode: no click needed
    },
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
