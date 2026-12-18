/* Glyphwall engine: the shared half of every wallpaper after Crimson Eye.
 *
 * A wallpaper page supplies its settings schema, a GLSL scene and its behaviour. The engine turns the
 * scene into text: pass A samples the scene a few times per text cell and picks a glyph, pass B stamps
 * the glyphs at full resolution. It also owns the settings (and the settings panel), the hosts (the
 * Glyphwall app, Lively, Wallpaper Engine, a plain browser), input gestures, the frame loop and the
 * audio graph.
 *
 *   GW.start({
 *     id, name, tagline, schema,           // schema: { SCHEMA, DEFAULTS, VERSION, THEMES? }
 *     accent: '#rrggbb',                    // panel and HUD colour
 *     glsl,                                 // defines  vec3 world(vec2 p)  and  void prep(vec2 p0, vec2 cu),
 *                                           //          vec3 post(vec3 col, vec2 p0); may declare uniforms
 *     init(gl), resize(info),               // optional: extra GL work (own passes, textures)
 *     uniforms(gl, u, prog),                // set the scene's own uniforms before pass A
 *     update(dt), busy(),                   // simulation; busy() keeps the full frame rate
 *     gesture(name, a, b),                  // click(x,y) dbl right middle wheel(dy) holdStart holdEnd(fired) ultimate
 *                                           // and, with drag: true, dragStart(x,y) drag(x,y) dragEnd(x,y): the left button held and moved
 *     actions: { name: fn },                // menu / panel actions
 *     key(k, e), config(prev), hud(), sound,// sound: { apply(), pause(on), unlock() }, e.g. from GW.soundKit
 *   })
 *
 * A scene that #defines GW_CODE also supplies  float sceneCode(float code, float L, vec2 p0, vec2 cid, float tq)
 * to change the letter a cell shows (randCode(h, lo) picks a visible one). A scene that lists  letters: 'ABC…'
 * gets them in the font atlas after the ramp: code uLetterBase + i shows letters[i] (uLetterBase < 0 in the
 * styles without a font: blocks, dots, braille, slashes, pixels).
 *
 * Units: p is in "screen units": the screen is 2 units tall, y up, origin at the centre.
 */
(function () {
'use strict';
const GW = window.GW = {};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
GW.clamp = clamp;
GW.lerp = (a, b, t) => a + (b - a) * t;
GW.smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
GW.hex = h => { const n = parseInt(String(h).replace('#', ''), 16) || 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
GW.lin = h => GW.hex(h).map(v => Math.pow(v, 2.2));

// ─────────────────────────────────────────────────────────────────────────────
//  Hosts. Embedded in the Glyphwall library (an iframe), the host object arrives in the URL's hash
//  and changes go to the parent page; on the desktop the native app injects window.__CE_HOST.
// ─────────────────────────────────────────────────────────────────────────────
const qp = new URLSearchParams(location.search);
const EMBED = window.parent !== window;
let HOST = null;
if (EMBED) { try { HOST = location.hash.length > 1 ? JSON.parse(decodeURIComponent(location.hash.slice(1))) : null; } catch (e) { HOST = null; } }
else HOST = window.__CE_HOST || null;
const PREVIEW = qp.has('preview') || !!(HOST && HOST.preview);
GW.qp = qp; GW.HOST = HOST; GW.EMBED = EMBED; GW.PREVIEW = PREVIEW;
const bridge = () => {
  if (EMBED) return { postMessage: m => parent.postMessage({ glyphwall: m }, '*') };
  const wk = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.ce;   // a native window: say which wallpaper is talking
  return wk ? { postMessage: m => wk.postMessage(Object.assign({ id: window.GW_SCHEMA && window.GW_SCHEMA.id }, m)) } : null;
};

// ─────────────────────────────────────────────────────────────────────────────
//  Sound kit: the audio graph and the instruments the wallpapers share.
//    const Snd = GW.soundKit({ bed() {...}, unbed() {...}, tick() {...}, tickMs: 400 });
//  bed/unbed start and stop the ambience (keyed by cfg.ambience), tick runs the music (cfg.music).
//  "World" sounds (bed, music) pass a duck that events can pull down; one-shots go straight out.
//  One-shots are rendered sample by sample (pcm/mode/bell/burst/pluck/drop) before they are heard.
// ─────────────────────────────────────────────────────────────────────────────
GW.mtof = m => 440 * Math.pow(2, (m - 69) / 12);
GW.soundKit = function (o) {
  const C = () => GW.cfg;
  const K = {
    ctx: null, master: null, verb: null, wdry: null, wwet: null, duckA: null, duckB: null, paused: false, timer: 0, bedOn: false,
    keys: Object.assign({ bed: 'ambience', music: 'music', sfx: 'sfx' }, o.keys || {}),
    init() {
      if (this.ctx) return true;
      if (GW.HOST && GW.HOST.noAudio) return false;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { this.ctx = new AC({ latencyHint: 'playback' }); } catch (e) { try { this.ctx = new AC(); } catch (e2) { return false; } }
      const c = this.ctx;
      if (this.paused) c.suspend().catch(() => {});
      this.master = c.createGain(); this.master.gain.value = 0;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.3;
      this.master.connect(comp); comp.connect(c.destination);
      this.meter = c.createAnalyser(); this.meter.fftSize = 2048; this.meterBuf = new Float32Array(2048); comp.connect(this.meter);
      const rv = o.reverb || [5, 2.4];
      this.verb = c.createConvolver(); this.verb.buffer = this.impulse(rv[0], rv[1]);
      const vg = c.createGain(); vg.gain.value = o.verbGain || 0.8; this.verb.connect(vg); vg.connect(this.master);
      this.duckA = c.createGain(); this.duckB = c.createGain();
      this.roomA = c.createGain(); this.roomB = c.createGain(); this.roomA.gain.value = this.roomB.gain.value = this.gaveWay ? 0 : 1;
      this.wdry = c.createGain(); this.wdry.connect(this.roomA); this.roomA.connect(this.duckA); this.duckA.connect(this.master);
      this.wwet = c.createGain(); this.wwet.connect(this.roomB); this.roomB.connect(this.duckB); this.duckB.connect(this.verb);
      return true;
    },
    impulse(sec, decay) {
      const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { lp += 0.35 * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / n, decay); } }
      return b;
    },
    get live() { return !!(this.ctx && C().sound && this.ctx.state === 'running' && !this.paused); },
    ok(k) { return this.live && C()[k || this.keys.sfx] !== false; },
    apply() {
      const cf = C();
      if (!cf.sound) { if (this.ctx) { this.fade(0); this.stopBed(); this.stopMusic(); } return; }
      if (!this.init()) return;
      this.resume();
      this.fade(cf.volume);
      if (cf[this.keys.bed] !== false && o.bed) { if (!this.bedOn) { this.bedOn = true; o.bed.call(this); } } else this.stopBed();
      if (cf[this.keys.music] !== false && o.tick) this.startMusic(); else this.stopMusic();
    },
    stopBed() { if (this.bedOn) { this.bedOn = false; if (o.unbed) o.unbed.call(this); } },
    startMusic() { if (this.timer || !this.ctx) return; this.musicT = this.ctx.currentTime + (o.musicDelay || 2); this.timer = setInterval(() => { if (this.live && C()[this.keys.music] !== false) o.tick.call(this); }, o.tickMs || 400); },
    stopMusic() { clearInterval(this.timer); this.timer = 0; },
    resume() { if (this.ctx && this.ctx.state !== 'running' && !this.paused) { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } },
    unlock() { if (C().sound) this.apply(); },
    pause(on) {
      this.paused = on;
      if (!this.ctx) return;
      if (on) { const p = this.ctx.suspend(); if (p && p.catch) p.catch(() => {}); } else if (C().sound) this.resume();
    },
    fade(v) { if (this.master) this.master.gain.setTargetAtTime(v * 0.85, this.ctx.currentTime, 0.12); },
    T(d) { return this.ctx.currentTime + 0.02 + (d || 0); },
    // Other music is playing on this computer: the bed and the music make way for it, and come back after it.
    giveWay(on) {
      if (this.gaveWay === on) return;
      this.gaveWay = on;
      if (this.ctx) for (const n of [this.roomA, this.roomB]) n.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, on ? 0.25 : 1.4);
    },
    loud() {                                        // how loud the wallpaper itself is right now (rms)
      if (!this.live || !this.meter) return 0;
      this.meter.getFloatTimeDomainData(this.meterBuf);
      let e = 0; for (const v of this.meterBuf) e += v * v;
      return Math.sqrt(e / this.meterBuf.length);
    },
    // Pull the world (bed and music) down by `db` from `at` for `hold` seconds, then let it back over `rel`.
    duck(db, at, hold, rel, att = 0.012) {
      if (!this.ctx) return;
      const g = Math.pow(10, -db / 20), t = this.T(at);
      for (const n of [this.duckA, this.duckB]) {
        const p = n.gain; p.cancelScheduledValues(t); p.setTargetAtTime(g, t, att); p.setTargetAtTime(1, t + hold, rel / 3);
      }
    },
    // World voices (ducked): a node sent dry and to the reverb.
    send(node, dry, wet) {
      if (dry > 0) { const g = this.ctx.createGain(); g.gain.value = dry; node.connect(g); g.connect(this.wdry); }
      if (wet > 0) { const g = this.ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(this.wwet); }
    },
    // A one-shot voice (not ducked).
    sendFx(node, dry, wet) {
      if (dry > 0) { const g = this.ctx.createGain(); g.gain.value = dry; node.connect(g); g.connect(this.master); }
      if (wet > 0) { const g = this.ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(this.verb); }
    },
    pan(v, world, dry = 1, wet = 0.5) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, v)); (world ? this.send : this.sendFx).call(this, p, dry, wet); return p; },
    // A held glass tone: harmonic partials, the high ones fading first.
    glass(f, t, dur, g, pan, att, world = true) {
      const c = this.ctx, env = c.createGain();
      env.connect(this.pan(pan, world, 0.55, 0.9));
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(g, t + att); env.gain.setTargetAtTime(0, t + att + dur * 0.25, dur * 0.3);
      [[1, 1], [2, 0.32], [3, 0.11], [4, 0.04]].forEach(([k, a], j) => {
        const os = c.createOscillator(); os.frequency.value = f * k * (1 + (j ? 0.0007 * j : 0));
        const gg = c.createGain(); gg.gain.value = a; gg.gain.setTargetAtTime(a * 0.3, t + att, dur * 0.18 / k);
        os.connect(gg); gg.connect(env); os.start(t); os.stop(t + att + dur * 1.6);
      });
    },
    // A struck bell from oscillators (nothing to render).
    obell(f, t, amp, tau, pan, world = false, wet = 0.55) {
      const c = this.ctx, p = this.pan(pan, world, 1, wet);
      [[1, 1, 1], [2, 0.3, 0.5], [3, 0.1, 0.25]].forEach(([k, a, tk]) => {
        const os = c.createOscillator(), e = c.createGain(); os.frequency.value = f * k;
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(amp * a, t + 0.003); e.gain.setTargetAtTime(0, t + 0.003, tau * tk);
        os.connect(e); e.connect(p); os.start(t); os.stop(t + 0.01 + tau * tk * 7);
      });
    },
    // A soft electric piano note: two-operator FM, bright on the strike and mellow as it rings, plus the tine.
    ep(f, t, g, dur, pan, world = true) {
      const c = this.ctx, p = this.pan(pan, world, 0.8, 0.6);
      const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), env = c.createGain();
      car.frequency.value = f; mod.frequency.value = f;
      mg.gain.setValueAtTime(f * 1.8, t); mg.gain.setTargetAtTime(f * 0.25, t, 0.35);
      mod.connect(mg); mg.connect(car.frequency);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(g, t + 0.006); env.gain.setTargetAtTime(g * 0.45, t + 0.01, 0.4); env.gain.setTargetAtTime(0, t + dur, 0.35);
      car.connect(env); env.connect(p);
      const tine = c.createOscillator(), tg = c.createGain(); tine.frequency.value = f * 7.02;
      tg.gain.setValueAtTime(0, t); tg.gain.linearRampToValueAtTime(g * 0.12, t + 0.002); tg.gain.setTargetAtTime(0, t + 0.003, 0.06);
      tine.connect(tg); tg.connect(p);
      for (const os of [car, mod, tine]) { os.start(t); os.stop(t + dur + 2.2); }
    },
    // A chord climbing out of silence over T seconds, gone the moment T arrives.
    swell(notes, T, g, d = 0, world = false) {
      const c = this.ctx, t0 = this.T(d), curve = new Float32Array(64);
      for (let i = 0; i < 64; i++) curve[i] = g * Math.pow(i / 63, 2);
      notes.forEach((m, k) => {
        const os = c.createOscillator(), e = c.createGain(), p = this.pan((k / Math.max(1, notes.length - 1)) - 0.5, world, 1, 0.3);
        os.frequency.value = GW.mtof(m);
        e.gain.setValueAtTime(0, t0); e.gain.setValueCurveAtTime(curve, t0, T); e.gain.setTargetAtTime(0, t0 + T, 0.008);
        os.connect(e); e.connect(p); os.start(t0); os.stop(t0 + T + 0.2);
      });
    },
    // ── sample-rendered one-shots ──
    pcm(dur) { const sr = this.ctx.sampleRate, n = Math.ceil(dur * sr); return { sr, n, L: new Float32Array(n), R: new Float32Array(n) }; },
    mode(b, t0, f, amp, tau, pan = 0, bend = 0, bendT = 0.03, att = 0.0025) {
      const sr = b.sr, i0 = Math.round(t0 * sr), n = Math.min(b.n - i0, Math.ceil(tau * 6 * sr));
      if (i0 < 0 || n <= 0) return;
      const gl = amp * Math.cos((pan + 1) * Math.PI / 4), gr = amp * Math.sin((pan + 1) * Math.PI / 4), L = b.L, R = b.R;
      const dec = Math.exp(-1 / (tau * sr)), bd = Math.exp(-1 / (bendT * sr)), w = 2 * Math.PI * f / sr, aN = Math.max(1, att * sr);
      let ph = 0, e = 1, be = bend, i = 0;
      for (; i < n && Math.abs(be) > 1e-4; i++) { const v = Math.sin(ph) * e * Math.min(1, i / aN); ph += w * (1 + be); be *= bd; e *= dec; L[i0 + i] += v * gl; R[i0 + i] += v * gr; }
      const c2 = 2 * Math.cos(w); let s0 = Math.sin(ph - w), s1 = Math.sin(ph);
      for (; i < n; i++) { const v = s1 * e * (i < aN ? i / aN : 1), s2 = c2 * s1 - s0; s0 = s1; s1 = s2; e *= dec; L[i0 + i] += v * gl; R[i0 + i] += v * gr; }
    },
    bell(b, t0, f, amp, tau, pan) { this.mode(b, t0, f, amp, tau, pan); this.mode(b, t0, f * 2, amp * 0.3, tau * 0.5, pan); this.mode(b, t0, f * 3, amp * 0.1, tau * 0.25, pan); },
    burst(b, t0, op) {
      const sr = b.sr, i0 = Math.round(t0 * sr), n = Math.min(b.n - i0, Math.ceil((op.d || op.tau * 7) * sr));
      if (i0 < 0 || n <= 0) return;
      const pan = op.pan || 0, gl = op.g * Math.cos((pan + 1) * Math.PI / 4), gr = op.g * Math.sin((pan + 1) * Math.PI / 4);
      const dec = Math.exp(-1 / (op.tau * sr)), att = op.a ? Math.exp(-1 / (op.a * sr)) : 0;
      const lp0 = Math.min(op.lp || sr * 0.45, sr * 0.45), lp1 = Math.min(op.lp2 || lp0, sr * 0.45);
      const ah = op.hp ? 1 - Math.exp(-2 * Math.PI * op.hp / sr) : 0;
      let e = 1, ea = 1, y1 = 0, y2 = 0, al = 0, hs = 0;
      for (let i = 0; i < n; i++) {
        if ((i & 15) === 0) al = 1 - Math.exp(-2 * Math.PI * lp0 * Math.pow(lp1 / lp0, i / n) / sr);
        y1 += al * ((Math.random() * 2 - 1) - y1); y2 += al * (y1 - y2);
        let y = y2; if (ah) { hs += ah * (y - hs); y -= hs; }
        const v = y * e * (1 - ea); e *= dec; ea *= att;
        b.L[i0 + i] += v * gl; b.R[i0 + i] += v * gr;
      }
    },
    // A plucked string (Karplus-Strong): koto, harp. bend: a press that lifts the pitch after the pluck (semitones).
    pluck(b, t0, f, amp, dur, pan = 0, bright = 0.5, bend = 0, bendAt = 0.25) {
      const sr = b.sr, i0 = Math.round(t0 * sr), n = Math.min(b.n - i0, Math.ceil(dur * sr));
      if (i0 < 0 || n <= 0) return;
      const N = Math.max(2, Math.round(sr / f)), buf = new Float32Array(N + 2);
      let lp = 0; const al = 0.15 + 0.8 * bright;
      for (let i = 0; i < N; i++) { lp += al * ((Math.random() * 2 - 1) - lp); buf[i] = lp; }
      const gl = amp * Math.cos((pan + 1) * Math.PI / 4), gr = amp * Math.sin((pan + 1) * Math.PI / 4);
      const fade = Math.min(n, Math.round(0.05 * sr)), loss = Math.pow(0.5, 1 / (f * Math.max(0.3, dur * 0.45)));
      let pos = 0, frac = 0, prev = 0;
      const k1 = bend ? Math.pow(2, bend / 12) : 1, bN = bendAt * sr;
      for (let i = 0; i < n; i++) {
        const j = pos % N, j1 = (pos + 1) % N, v = buf[j];
        const y = (v + buf[j1]) * 0.5 * loss;
        buf[j] = y * 0.97 + prev * 0.03; prev = y;
        const e = i > n - fade ? (n - i) / fade : 1;
        b.L[i0 + i] += v * gl * e; b.R[i0 + i] += v * gr * e;
        frac += bend && i > bN ? Math.min(k1, 1 + (k1 - 1) * Math.min(1, (i - bN) / (0.08 * sr))) : 1;
        while (frac >= 1) { frac -= 1; pos++; }
      }
    },
    // A water drop: a short tone whose pitch rises as the bubble closes. Not noise.
    drop(b, t0, f, amp, pan = 0) {
      const sr = b.sr, i0 = Math.round(t0 * sr), n = Math.min(b.n - i0, Math.round(0.07 * sr));
      if (i0 < 0 || n <= 0) return;
      const gl = amp * Math.cos((pan + 1) * Math.PI / 4), gr = amp * Math.sin((pan + 1) * Math.PI / 4);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, fr = f * (1 + 1.6 * (1 - Math.exp(-t / 0.012))), e = Math.min(1, i / (0.0008 * sr)) * Math.exp(-t / 0.014);
        ph += 2 * Math.PI * fr / sr; const v = Math.sin(ph) * e;
        b.L[i0 + i] += v * gl; b.R[i0 + i] += v * gr;
      }
    },
    drive(b, k, peak) {
      let m = 1e-6; for (let i = 0; i < b.n; i++) { const v = Math.abs(b.L[i]); if (v > m) m = v; const u = Math.abs(b.R[i]); if (u > m) m = u; }
      const s = k / m, q = peak / Math.tanh(k);
      for (let i = 0; i < b.n; i++) { b.L[i] = Math.tanh(b.L[i] * s) * q; b.R[i] = Math.tanh(b.R[i] * s) * q; }
    },
    mixIn(b, x, at = 0, g = 1) { const i0 = Math.round(at * b.sr); for (let i = 0; i < x.n && i0 + i < b.n; i++) { if (i0 + i < 0) continue; b.L[i0 + i] += x.L[i] * g; b.R[i0 + i] += x.R[i] * g; } },
    reverse(x) { x.L.reverse(); x.R.reverse(); return x; },
    play(b, d, g = 1, wet = 0.5, world = false) {
      const c = this.ctx, fN = Math.min(b.n, Math.round(0.4 * b.sr));
      for (let i = 0; i < fN; i++) { const k = b.n - 1 - i, f = i / fN; b.L[k] *= f; b.R[k] *= f; }
      const ab = c.createBuffer(2, b.n, b.sr);
      ab.getChannelData(0).set(b.L); ab.getChannelData(1).set(b.R);
      const s = c.createBufferSource(); s.buffer = ab;
      const gn = c.createGain(); gn.gain.value = g; s.connect(gn);
      if (world) this.send(gn, 1, wet); else this.sendFx(gn, 1, wet);
      s.start(this.T(d));
      return s;
    },
  };
  for (const k in o) if (!(k in K) && typeof o[k] === 'function' && !['bed', 'unbed', 'tick'].includes(k)) K[k] = o[k];
  return K;
};

GW.start = function (spec) {
const S = spec.schema, ITEM = {};
for (const g of S.SCHEMA) for (const it of g.items) ITEM[it.k] = it;
const STORE_KEY = 'glyphwall.' + spec.id + '.v1';
let hosted = !!HOST || !!(window.chrome && window.chrome.webview) || typeof window.wallpaperRegisterAudioListener === 'function';

function coerce(k, v) {
  const d = S.DEFAULTS[k];
  if (typeof d === 'number') { const n = parseFloat(v); return Number.isFinite(n) ? n : d; }
  if (typeof d === 'boolean') return v === true || v === 1 || v === 'true' || v === '1';
  return String(v);
}
const cfg = GW.cfg = Object.assign({}, S.DEFAULTS);
if (!HOST && !qp.has('fresh')) {
  try { const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); if (s) for (const k in s) if (k in S.DEFAULTS) cfg[k] = coerce(k, s[k]); } catch (e) { /* private mode */ }
}
if (HOST && HOST.config) for (const k in HOST.config) if (k in S.DEFAULTS) cfg[k] = coerce(k, HOST.config[k]);
for (const [k, v] of qp) if (k in S.DEFAULTS) cfg[k] = coerce(k, v);

// Colour themes: a select with `presets` names a table in the schema; while it isn't "custom",
// the colours it lists come from the table, not from the settings.
const presetItems = Object.values(ITEM).filter(it => it.presets);
function palette() {
  const out = {};
  for (const it of Object.values(ITEM)) if (it.t === 'color') out[it.k] = cfg[it.k];
  for (const it of presetItems) {
    const tab = S[it.presets], row = tab && tab[cfg[it.k]];
    if (row) for (const ck of it.colors) if (row[ck]) out[ck] = row[ck];
  }
  return out;
}
GW.color = k => palette()[k] || cfg[k];
GW.palette = palette;

// ─────────────────────────────────────────────────────────────────────────────
//  Page
// ─────────────────────────────────────────────────────────────────────────────
const ACC = spec.accent || '#9ec5ff';
const [ar, ag, ab] = GW.hex(ACC).map(v => Math.round(v * 255));
const css = document.createElement('style');
css.textContent = `
  :root { --acc: ${ACC}; --accr: ${ar}, ${ag}, ${ab}; --bg: rgba(6, 7, 10, .9); --line: rgba(var(--accr), .2); --txt: #e2e6ee; --dim: #7f8796; }
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; user-select: none; -webkit-user-select: none; }
  canvas { position: fixed; top: 0; left: 0; width: 100%; height: 100%; display: block; }
  body.preview canvas { width: calc(100% - 340px); }
  #hud { position: fixed; top: 14px; right: 20px; pointer-events: none; white-space: pre; text-align: right;
    font: 11px/1.45 Menlo, Consolas, "DejaVu Sans Mono", monospace; letter-spacing: .8px; color: var(--acc); opacity: .7; }
  body.preview #hud { right: 360px; }
  #err { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; color: var(--acc);
    font: 14px Menlo, Consolas, monospace; text-align: center; white-space: pre; }
  #gear { position: fixed; right: 18px; bottom: 18px; width: 40px; height: 40px; border-radius: 50%; display: none;
    border: 1px solid var(--line); background: var(--bg); color: var(--acc); font: 20px/38px sans-serif; text-align: center;
    cursor: pointer; opacity: 0; transition: opacity .35s; padding: 0; }
  #gear.show { opacity: .9; }
  #panel { position: fixed; top: 0; right: 0; bottom: 0; width: 340px; max-width: 92vw; box-sizing: border-box; z-index: 10;
    background: var(--bg); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); border-left: 1px solid var(--line);
    color: var(--txt); font: 12px/1.4 -apple-system, "Segoe UI", system-ui, sans-serif; overflow-y: auto;
    transform: translateX(105%); transition: transform .3s cubic-bezier(.2, .8, .2, 1); }
  #panel.open { transform: none; }
  #panel header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between;
    padding: 16px 16px 12px; background: linear-gradient(rgba(6, 7, 10, .97) 75%, rgba(6, 7, 10, 0)); }
  #panel h1 { margin: 0; font: 700 14px/1 Menlo, Consolas, monospace; letter-spacing: 4px; color: var(--acc); }
  #panel small { color: var(--dim); font: 10px Menlo, Consolas, monospace; letter-spacing: 1px; }
  #panel .x { background: none; border: 0; color: var(--dim); font-size: 16px; cursor: pointer; padding: 4px 6px; }
  #panel .x:hover { color: var(--acc); }
  body.preview #panel .x { display: none; }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 0 16px 12px; }
  .acts button, .foot button { background: rgba(var(--accr), .08); color: var(--txt); border: 1px solid var(--line); border-radius: 6px;
    padding: 7px 6px; font: 600 10.5px Menlo, Consolas, monospace; letter-spacing: 1px; cursor: pointer; text-transform: uppercase; }
  .acts button:hover, .foot button:hover { background: rgba(var(--accr), .2); color: #fff; }
  .acts button.big { grid-column: span 2; color: #fff; background: rgba(var(--accr), .22); }
  details.grp { border-top: 1px solid var(--line); }
  details.grp summary { cursor: pointer; list-style: none; padding: 11px 16px; font: 700 10.5px Menlo, Consolas, monospace; letter-spacing: 2.5px;
    color: var(--txt); text-transform: uppercase; }
  details.grp summary::-webkit-details-marker { display: none; }
  details.grp summary::before { content: '\\25B8'; display: inline-block; width: 14px; color: var(--acc); transition: transform .2s; }
  details.grp[open] summary::before { transform: rotate(90deg); }
  .row { display: grid; grid-template-columns: 1fr 150px; align-items: center; gap: 10px; padding: 4px 16px 4px 30px; min-height: 26px; }
  .row output { color: var(--dim); font: 10px Menlo, Consolas, monospace; margin-left: 4px; }
  .row select { width: 100%; background: #0f1218; color: var(--txt); border: 1px solid var(--line); border-radius: 5px; padding: 4px 6px; font: inherit; }
  .row input[type=range] { width: 100%; accent-color: var(--acc); }
  .row input[type=color] { width: 44px; height: 22px; justify-self: end; border: 1px solid var(--line); border-radius: 4px; background: none; padding: 0; cursor: pointer; }
  .sw { justify-self: end; position: relative; width: 34px; height: 18px; cursor: pointer; }
  .sw input { position: absolute; opacity: 0; width: 0; height: 0; }
  .sw i { position: absolute; inset: 0; border-radius: 10px; background: #1a1e26; border: 1px solid var(--line); transition: background .2s; }
  .sw i::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--dim); transition: transform .2s, background .2s; }
  .sw input:checked + i { background: rgba(var(--accr), .45); }
  .sw input:checked + i::after { transform: translateX(16px); background: #fff; }
  .foot { border-top: 1px solid var(--line); padding: 12px 16px 24px; }
  .foot button { width: 100%; }
  .foot p { color: var(--dim); font-size: 10.5px; line-height: 1.6; margin: 12px 0 0; }`;
document.head.appendChild(css);
document.body.insertAdjacentHTML('beforeend', '<canvas id="c"></canvas><div id="hud"></div><div id="err"></div><button id="gear" title="Settings (P)">&#9881;</button><aside id="panel"></aside>');
const canvas = document.getElementById('c'), hudEl = document.getElementById('hud'), errEl = document.getElementById('err');
const panelEl = document.getElementById('panel'), gearEl = document.getElementById('gear');
function fail(msg) { errEl.textContent = msg; errEl.style.display = 'flex'; }

// ─────────────────────────────────────────────────────────────────────────────
//  Shaders
// ─────────────────────────────────────────────────────────────────────────────
const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const PRELUDE = `
#define PI 3.14159265
#define TAU 6.28318531
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3) { p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return s / 0.9375;
}
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float lumOf(vec3 c) { return max(c.r, max(c.g, c.b)) * 0.72 + dot(c, vec3(0.3333)) * 0.28; }
`;
const FS_A = `#version 300 es
precision highp float;
precision highp int;
out vec4 fragOut;
uniform vec2 uGrid, uCell, uRes, uOff, uCursor;
uniform float uUnit, uTime;
uniform float uSat, uBright, uGamma;
uniform int uStyle, uSamples;
uniform float uRampN, uDirBase, uEdges, uShadeMin, uDirOK;
uniform vec4 uRiffle;                              // a band of letters riffling: centre (units), radius, width (0 = off)
uniform float uLetterBase;                         // code of spec.letters[0] in the atlas, or -1
${PRELUDE}
const float BAYER[8] = float[8](0.0, 4.0, 6.0, 2.0, 1.0, 5.0, 7.0, 3.0);
float randCode(float h, float lo) {               // a visible letter picked by h, from the lo..1 part of the ramp
  if (uStyle <= 4) { float a = max(2.0, floor(lo * uRampN)); return min(uRampN - 1.0, a + floor(h * max(uRampN - a, 1.0))); }
  if (uStyle == 6) return 1.0 + floor(h * 254.0);
  if (uStyle == 7) return floor(h * 8.0) * 32.0 + 8.0 + floor(fract(h * 37.0) * 14.0);
  return 80.0 + floor(h * 170.0);
}
${spec.glsl}
vec3 grade(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  return pow(max(c, 0.0), vec3(uGamma)) * uBright;
}
void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  float rowTop = uGrid.y - 1.0 - cell.y;
  vec2 cid = vec2(cell.x, rowTop);
  float tq = floor(uTime * 16.0);
  vec2 px = uOff + (cid + 0.5) * uCell;
  vec2 p0 = vec2(px.x - 0.5 * uRes.x, 0.5 * uRes.y - px.y) / uUnit;
  vec2 cu = uCell / uUnit;
  prep(p0, cu);
  float rows = float(uSamples / 2);
  vec3 acc = vec3(0.0);
  float ls[8];
  float lmax = 0.0;
  for (int i = 0; i < uSamples; i++) {
    vec2 o = vec2((float(i % 2) - 0.5) * 0.5, 0.5 - (float(i / 2) + 0.5) / rows) * cu;
    vec3 c = grade(world(p0 + o));
    acc += c;
    ls[i] = lumOf(c);
    lmax = max(lmax, ls[i]);
  }
  vec3 col = post(acc / float(uSamples), p0);
  float L = clamp(lumOf(col), 0.0, 1.0);
  float ph = hash12(cell * 0.73 + 5.1);
  float dither = (hash12(cell + floor(uTime * (0.4 + 1.2 * ph) + ph * 13.0)) - 0.5) * 0.04;
  float code = 0.0;
  if (uStyle <= 4) {                             // font-atlas styles
    float g = floor(clamp(pow(L, 0.9) + dither, 0.0, 0.999) * uRampN);
    if (uStyle == 3) g = L < 0.06 ? 0.0 : (L < 0.16 ? 1.0 : 2.0 + step(0.5, hash12(cell + floor(uTime * 0.7 + ph * 9.0))));
    if (L < 0.07) g = 0.0;
    if (uEdges > 0.5 && uSamples == 4) {         // edges get directional glyphs
      float ex = 0.5 * ((ls[1] + ls[3]) - (ls[0] + ls[2]));
      float ey = 0.5 * ((ls[0] + ls[1]) - (ls[2] + ls[3]));
      if (length(vec2(ex, ey)) > 0.16 + 0.14 * L && lmax > 0.16 && L > 0.07) {
        float ang = atan(ey / (0.5 * uCell.y), ex / (0.5 * uCell.x));
        float ea = mod(degrees(ang) + 90.0, 180.0);
        g = uDirBase + ((ea < 22.5 || ea >= 157.5) ? 0.0 : (ea < 67.5 ? 1.0 : (ea < 112.5 ? 2.0 : 3.0)));
      }
    }
    code = g;
  } else if (uStyle == 6) {                      // braille: one bit per sub-sample, ordered dither
    for (int i = 0; i < 8; i++) if (ls[i] > (BAYER[i] + 0.5) / 8.0 * 0.85 + 0.06) code += exp2(float(i));
  } else if (uStyle == 7) {                      // slashes: line angle follows the local edge
    float ex = 0.5 * ((ls[1] + ls[3]) - (ls[0] + ls[2]));
    float ey = 0.5 * ((ls[0] + ls[1]) - (ls[2] + ls[3]));
    float bin = 2.0;
    if (length(vec2(ex, ey)) > 0.05) {
      float ea = mod(degrees(atan(ey / uCell.y, ex / uCell.x)) + 90.0, 180.0);
      bin = mod(floor((ea + 11.25) / 22.5), 8.0);
    }
    code = bin * 32.0 + floor(clamp(L + dither * 0.5, 0.0, 0.999) * 32.0);
  } else {                                       // dots and pixels: just the level
    code = floor(clamp(L + dither * 0.5, 0.0, 1.0) * 255.0);
  }
  float mx = max(col.r, max(col.g, col.b));
  vec3 hue = mx > 0.004 ? col / mx : vec3(1.0);
  float shadeK = mix(uShadeMin, 1.0, smoothstep(0.0, 0.85, L));
  if (uRiffle.w > 0.0 && L > 0.05) {             // a passing front turns over the letters it runs through (never draws in the dark)
    float rr = length(p0 - uRiffle.xy) - uRiffle.z + uRiffle.w * 0.6 * (hash12(cid * 1.31) - 0.5);
    if (abs(rr) < uRiffle.w * 0.5 && hash12(cid * 1.7 + vec2(tq, 4.0)) < 0.75) {
      code = randCode(hash12(cid * 0.71 + vec2(tq * 3.1, 2.9)), 0.3);
      shadeK = max(shadeK, 0.5);
    }
  }
#ifdef GW_CODE
  code = sceneCode(code, L, p0, cid, tq);         // the scene may turn letters over itself (debris, flips)
#endif
  fragOut = vec4(hue * shadeK, (code + 0.25) / 255.0);
}`;
const FS_B = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uCells, uCellsL, uAtlas;
uniform vec2 uGrid, uCell, uRes, uOff;
uniform float uAtlasCols, uBloom, uTime, uScan, uGap, uUnit;
uniform vec4 uWave;                               // the type itself bends: centre (px), radius (px), strength (px)
uniform vec3 uTint;
uniform int uStyle;
out vec4 fragOut;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 shade(vec2 fc) {
  vec2 cell = floor(fc / uCell);
  if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uGrid.x || cell.y >= uGrid.y) return vec3(0.0);
  vec4 c = texelFetch(uCells, ivec2(int(cell.x), int(uGrid.y - 1.0 - cell.y)), 0);
  int code = int(c.a * 255.0 + 0.5);
  ivec2 cs = ivec2(uCell);
  vec2 csz = uCell;
  vec2 lp = fc - cell * uCell;
  float m = 0.0;
  if (uStyle <= 4) {
    int cols = int(uAtlasCols);
    ivec2 l = clamp(ivec2(floor(lp)), ivec2(0), cs - 1);
    // Opt in to antialiased coverage for small, densely packed lettering.
    m = texelFetch(uAtlas, ivec2((code % cols) * cs.x + l.x, (code / cols) * cs.y + l.y), 0).${spec.softType ? 'a' : 'r'};
  } else if (uStyle == 5) {
    float R = 0.5 * min(csz.x, csz.y);
    m = clamp(sqrt(float(code) / 255.0) * R * 1.06 - length(lp - 0.5 * csz) + 0.5, 0.0, 1.0);
  } else if (uStyle == 6) {
    vec2 sub = vec2(csz.x * 0.5, csz.y * 0.25);
    ivec2 ij = clamp(ivec2(lp / sub), ivec2(0), ivec2(1, 3));
    float bit = float((code >> (ij.y * 2 + ij.x)) & 1);
    m = bit * clamp(min(sub.x, sub.y) * 0.36 - length(lp - (vec2(ij) + 0.5) * sub) + 0.5, 0.0, 1.0);
  } else if (uStyle == 7) {
    float ang = float(code / 32) * 0.39269908;
    float L = float(code % 32) / 31.0;
    vec2 dir = vec2(cos(ang), -sin(ang));
    vec2 d = lp - 0.5 * csz;
    float w = mix(0.3, 0.2 * min(csz.x, csz.y), L);
    m = L < 0.07 ? 0.0 : clamp(w - abs(dot(d, vec2(-dir.y, dir.x))) + 0.5, 0.0, 1.0);
    if (L > 0.72) m = max(m, clamp(w * 0.7 - abs(dot(d, dir)) + 0.5, 0.0, 1.0));
  } else {
    m = (lp.x > uGap && lp.y > uGap) ? 1.0 : 0.0;
  }
  return c.rgb * m;
}
void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uOff;
  if (uWave.w > 0.01) {                          // a wave front moving through the grid of type
    vec2 d = fc + uOff - uWave.xy;
    float r = length(d), x = (r - uWave.z) / (0.09 * uUnit);
    fc -= d / max(r, 1.0) * uWave.w * x * exp(-x * x);
  }
  vec3 col = shade(fc);
  vec2 uv = vec2(fc.x / (uGrid.x * uCell.x), 1.0 - fc.y / (uGrid.y * uCell.y));
  vec3 bl = texture(uCellsL, uv).rgb;
  col += bl * bl * uBloom * 0.22;
  col *= uTint;
  if (uScan > 0.001) col *= 1.0 - uScan * 0.45 * step(1.0, mod(gl_FragCoord.y, 3.0));
  fragOut = vec4(col, 1.0);
}`;

// ─────────────────────────────────────────────────────────────────────────────
//  WebGL
// ─────────────────────────────────────────────────────────────────────────────
let gl, progA, progB, uA, uB, vao, cellTex, fbo, atlasTex, linSampler, ready = false;
let W = 1, H = 1, dpr = 1, U = 1;
const grid = GW.grid = { cols: 1, rows: 1, cw: 8, ch: 14, ox: 0, oy: 0, rampN: 1, dirBase: 1, atlasCols: 16, shade: 0.3, edges: 0, samples: 4, gap: 0, dirOK: 0, letterBase: -1 };
function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
  return [p, u];
}
GW.program = (fs, vs = VS) => program(vs, fs);
GW.VS = VS; GW.PRELUDE = PRELUDE;
function texParams(nearest) {
  const f = nearest ? gl.NEAREST : gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
GW.texParams = texParams;
function initGL() {
  gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
  ready = false;
  if (!gl) { fail('WebGL2 is not available on this system.'); return false; }
  GW.gl = gl;
  try {
    [progA, uA] = program(VS, FS_A);
    [progB, uB] = program(VS, FS_B);
    vao = gl.createVertexArray();
    if (spec.init && spec.init(gl) === false) return false;
  } catch (e) { console.error(e); fail('Shader error:\n' + e.message); return false; }
  cellTex = gl.createTexture(); fbo = gl.createFramebuffer(); atlasTex = gl.createTexture();
  linSampler = gl.createSampler();
  gl.samplerParameteri(linSampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.samplerParameteri(linSampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.samplerParameteri(linSampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(linSampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  ready = true;
  return true;
}
GW.drawQuad = () => { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); };

const STYLE_ID = { ascii: 0, dense: 1, shinobi: 2, binary: 3, blocks: 4, dots: 5, braille: 6, slashes: 7, pixels: 8 };
const CHARSETS = {
  ascii:   { chars: " .`'-:;~=+*<>ixoIXHM#", n: 16, edges: true, shade: 0.3 },
  dense:   { chars: " .'`^\",:;Il!i><~+_-?][}{1)(|tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$", n: 26, edges: true, shade: 0.3 },
  shinobi: { chars: " .:ｰｨｯｼﾂﾐﾆｦｱｲｳｴｵｶｷｸｹｺｻｽｾｿﾀﾁﾃﾄﾅﾇﾈﾉﾊﾋﾌﾍﾎﾏﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789", n: 16, edges: false, shade: 0.2 },
  binary:  { fixed: [' ', '.', '0', '1'], edges: false, shade: 0.14 },
  blocks:  { blocks: true, edges: false, shade: 0.3 },
};
const FONT_STACK = 'Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "MS Gothic", "Courier New", monospace';
function uploadAtlas(cv) {
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  texParams(true);
}
function buildGrid(cssW) {
  const style = STYLE_ID[cfg.style] != null ? cfg.style : 'ascii';
  const cols = clamp(Math.round(cfg.detail || 600), 60, 1150);
  const cellCss = cssW / cols;
  const cs = CHARSETS[style];
  grid.samples = style === 'braille' ? 8 : 4;
  grid.gap = 0;
  grid.letterBase = -1;
  if (cs) {
    const fontPx = Math.max(4, Math.round(cellCss / 0.6 * dpr));
    const font = `600 ${fontPx}px ${FONT_STACK}`;
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.font = font;
    const cw = Math.max(2, Math.round(Math.max(ctx.measureText('M').width, cellCss * dpr * 0.95)));
    const ch = Math.max(4, Math.round(fontPx * 1.04));
    const draw = (chars, perRow) => {
      cv.width = cw * perRow; cv.height = ch * Math.ceil(chars.length / perRow);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.font = font; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      chars.forEach((c, i) => {
        const x = (i % perRow) * cw + cw / 2, y = Math.floor(i / perRow) * ch + ch / 2 + fontPx * 0.03;
        const w = ctx.measureText(c).width;
        const sx = w > cw * 0.98 ? cw * 0.98 / w : 1;
        ctx.setTransform(sx, 0, 0, 1, x, y);
        ctx.fillText(c, 0, 0);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      });
    };
    let glyphs;
    if (cs.blocks) {
      cv.width = cw * grid.atlasCols; cv.height = ch;
      const img = ctx.createImageData(cv.width, cv.height);
      const lv = [0, 0.25, 0.5, 0.75, 1];
      for (let i = 0; i < 5; i++) for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const on = lv[i] === 1 || (lv[i] === 0.25 && x % 2 === 0 && y % 2 === 0) || (lv[i] === 0.5 && (x + y) % 2 === 0) || (lv[i] === 0.75 && !(x % 2 === 1 && y % 2 === 1));
        const o = (y * cv.width + i * cw + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = img.data[o + 3] = on ? 255 : 0;
      }
      ctx.putImageData(img, 0, 0);
      uploadAtlas(cv);
      grid.rampN = 5;
    } else if (cs.fixed) {
      glyphs = cs.fixed;
      grid.rampN = glyphs.length;
    } else {
      const cand = [...cs.chars];
      draw(cand, cand.length);
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const cov = cand.map((c, i) => {
        let s = 0;
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) s += data[((y * cv.width) + i * cw + x) * 4 + 3];
        return { c, v: s / (cw * ch * 255) };
      }).sort((a, b) => a.v - b.v);
      const maxV = cov[cov.length - 1].v;
      const ramp = [], used = new Set();
      for (let i = 0; i < cs.n; i++) {
        const target = maxV * Math.pow(i / (cs.n - 1), 1.15);
        let best = null, bd = 1e9;
        for (const o of cov) { if (used.has(o.c)) continue; const d = Math.abs(o.v - target); if (d < bd) { bd = d; best = o; } }
        if (best) { used.add(best.c); ramp.push(best); }
      }
      ramp.sort((a, b) => a.v - b.v);
      glyphs = ramp.map(o => o.c);
      grid.rampN = glyphs.length;
    }
    if (glyphs) {
      if (cs.edges) glyphs = glyphs.concat(['-', '/', '|', '\\']);
      if (spec.letters) { grid.letterBase = glyphs.length; glyphs = glyphs.concat([...spec.letters]); }
      draw(glyphs, grid.atlasCols);
      uploadAtlas(cv);
    }
    grid.cw = cw; grid.ch = ch; grid.dirBase = grid.rampN; grid.dirOK = glyphs && cs.edges ? 1 : 0;
    grid.edges = cs.edges && cfg.edges !== false ? 1 : 0;
    grid.shade = cs.shade;
  } else {
    const base = cellCss * dpr;
    let cw, ch;
    if (style === 'dots') { cw = ch = Math.max(4, Math.round(base * 1.3)); grid.shade = 0.35; }
    else if (style === 'braille') { cw = Math.max(4, Math.round(base * 1.15)); ch = cw * 2; grid.shade = 0.4; }
    else if (style === 'slashes') { cw = ch = Math.max(4, Math.round(base * 1.25)); grid.shade = 0.3; }
    else { cw = ch = Math.max(2, Math.round(base * 1.05)); grid.shade = 0.0; grid.gap = cw >= 5 ? 1 : 0; }
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    uploadAtlas(cv);
    grid.cw = cw; grid.ch = ch; grid.rampN = 1; grid.dirBase = 0; grid.edges = 0; grid.dirOK = 0;
  }
  grid.style = STYLE_ID[style];
}
function resize() {
  const cap = { eco: 1, balanced: 1.5, sharp: 2 }[cfg.quality] || 1.5;
  dpr = Math.min(window.devicePixelRatio || 1, cap);
  const r = canvas.getBoundingClientRect();
  const cssW = Math.max(1, r.width || innerWidth), cssH = Math.max(1, r.height || innerHeight);
  W = Math.round(cssW * dpr); H = Math.round(cssH * dpr);
  canvas.width = W; canvas.height = H;
  U = H / 2;
  buildGrid(cssW);
  grid.cols = Math.ceil(W / grid.cw); grid.rows = Math.ceil(H / grid.ch);
  grid.ox = (W - grid.cols * grid.cw) / 2; grid.oy = (H - grid.rows * grid.ch) / 2;
  gl.bindTexture(gl.TEXTURE_2D, cellTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, grid.cols, grid.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  texParams(true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cellTex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  GW.view = { W, H, U, dpr, aspect: W / H, cssW, cssH };
  if (spec.resize) spec.resize(GW.view);
  placeHud();
  needsDraw = true;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Engine state, input and gestures
// ─────────────────────────────────────────────────────────────────────────────
const st = GW.st = { time: 0, lastMove: -99, cursor: [0, 0], cursorPx: [0, 0], cursorOn: false, hold: 0, holding: false,
  riffle: [0, 0, 0, 0], wave: [0, 0, 0, 0], tint: [1, 1, 1] };
const inp = { downT: -1, downX: 0, downY: 0, fired: false, clicks: [], lastUp: -9, dragging: false };
const ULT_HOLD = 0.45, ULT_CHARGE = 1.3;
const ultMode = () => cfg.ultimate || 'both';
function toUnits(x, y) { return [(x * dpr - W / 2) / U, (H / 2 - y * dpr) / U]; }
GW.toUnits = toUnits;
GW.toPx = (ux, uy) => [(ux * U + W / 2) / dpr, (H / 2 - uy * U) / dpr];
function onPointer(x, y) {
  const [ux, uy] = toUnits(x, y);
  if (Math.hypot(ux - st.cursor[0], uy - st.cursor[1]) > 0.002) st.lastMove = st.time;
  st.cursor = [ux, uy]; st.cursorPx = [x, y]; st.cursorOn = true;
  needsDraw = true;
  if (spec.drag && inp.downT >= 0) {               // the left button held and moved: a drag, not a click or a hold
    if (!inp.dragging && Math.hypot(ux - inp.downX, uy - inp.downY) > 0.03) {
      inp.dragging = true; st.dragging = true;
      if (st.holding) { st.holding = false; st.hold = 0; G('holdEnd', false); }
      G('dragStart', inp.downX, inp.downY);
    }
    if (inp.dragging) G('drag', ux, uy);
  }
}
const G = (name, a, b) => { if (spec.gesture) spec.gesture(name, a, b); needsDraw = true; };
function inputDown(b, x, y) {
  if (spec.primaryOnly && b !== 0) return;
  if (x != null) onPointer(x, y);
  unlock();
  if (b === 2) { G('right', st.cursor[0], st.cursor[1]); return; }
  if (b === 1) { G('middle', st.cursor[0], st.cursor[1]); return; }
  inp.downT = st.time; inp.downX = st.cursor[0]; inp.downY = st.cursor[1]; inp.fired = false; st.holding = false; inp.dragging = false;
}
function inputUp(b) {
  if (b !== 0 || inp.downT < 0) return;
  const held = st.time - inp.downT;
  inp.downT = -1;
  if (inp.dragging) { inp.dragging = false; st.dragging = false; G('dragEnd', st.cursor[0], st.cursor[1]); return; }
  if (st.holding) { st.holding = false; G('holdEnd', inp.fired); st.hold = 0; if (inp.fired) return; }
  if (held > 0.6) return;
  const now = st.time;
  inp.clicks = inp.clicks.filter(t => now - t < 0.5);
  inp.clicks.push(now);
  const n = inp.clicks.length;
  if (n >= 3 && (ultMode() === 'both' || ultMode() === 'triple')) { inp.clicks = []; G('ultimate', st.cursor[0], st.cursor[1]); return; }
  if (n === 2) { G('dbl', st.cursor[0], st.cursor[1]); return; }
  G('click', st.cursor[0], st.cursor[1]);
}
function stepHold(dt) {
  if (inp.downT < 0 || inp.fired || inp.dragging) return;
  const held = st.time - inp.downT;
  if (held < ULT_HOLD || !(ultMode() === 'both' || ultMode() === 'hold')) return;
  if (!st.holding) { st.holding = true; G('holdStart', st.cursor[0], st.cursor[1]); }
  st.hold = clamp((held - ULT_HOLD) / ULT_CHARGE, 0, 1);
  if (st.hold >= 1) { inp.fired = true; G('ultimate', st.cursor[0], st.cursor[1]); }
}
function onWheel(dy, mode) {
  const d = mode === 1 ? dy * 16 : mode === 2 ? dy * 400 : dy;
  G('wheel', clamp(d / 100, -3, 3));
}

// ─────────────────────────────────────────────────────────────────────────────
//  Frame loop: capped, calmer when still, fully stopped when paused or hidden.
// ─────────────────────────────────────────────────────────────────────────────
const pauseReasons = new Set();
let raf = 0, lastFrame = 0, nextFrame = 0, needsDraw = true;
const fpsMeter = GW.fpsMeter = { fps: 0, ms: 0, n: 0, t0: 0, acc: 0 };
// ─────────────────────────────────────────────────────────────────────────────
//  Hearing: what this computer is playing, as the host hears it
//  A host calls hear([rms, 32 bands]) about 50 times a second: the bands run from 40 Hz to 14 kHz in even musical
//  steps, 0 to 255 for -72 to -6 dB. A wallpaper that listens names the setting that turns it on (spec.hears), reads
//  GW.heard, and can be told of each beat (spec.beat), snare or hat (spec.snap) and drop (spec.drop).
// ─────────────────────────────────────────────────────────────────────────────
const NB = 32;
const heard = GW.heard = { playing: 0, level: 0, bass: 0, mid: 0, treble: 0, beats: 0, bands: new Float32Array(NB) };
const ear = { t: -9, sound: -9, own: 0, raw: new Float32Array(NB), env: new Float32Array(NB), top: new Float32Array(NB).fill(0.3), max: 0.3,
  low: [], mid: [], high: [], lowTop: 0.1, midTop: 0.1, highTop: 0.1, beat: -9, drum: -9, snap: -9, drop: -99, since: -9, fast: 0, slow: 0 };
const hearing = () => !!(spec.hears && cfg[spec.hears]);
// Is this rise an attack? It has to stand out from the last second or so, and be a good part of the biggest lately.
function attack(hist, v, top, dt, least) {
  let m = 0; for (const h of hist) m += h;
  m /= Math.max(1, hist.length);
  hist.push(v); if (hist.length > 60) hist.shift();
  top = Math.max(Math.min(v, top * 1.6), top * Math.exp(-dt / 3.5), least * 1.4);      // one huge hit after a break does not deafen it to the next
  return [v > least && v > m * 1.7 + least / 3 && v > top * 0.42 ? Math.min(1, v / top) : 0, top];
}
function hear(f, clean) {                           // clean: the host has left the wallpaper's own sounds out already
  if (!hearing() || !f || f.length < NB + 1) return;
  const now = performance.now() / 1000, dt = clamp(now - ear.t, 0.004, 0.2), fresh = now - ear.t > 0.6;
  ear.t = now;
  // otherwise the wallpaper's own sounds are in there too: leave them out, or it would dance to itself
  ear.own = clean ? 0 : Math.max(spec.sound && spec.sound.loud ? spec.sound.loud() : 0, ear.own * Math.exp(-dt / 0.35));
  const other = Math.sqrt(Math.max(0, f[0] * f[0] - 1.3 * ear.own * ear.own));
  if (other < 0.0012 || other < ear.own * 0.4) return;
  if (now - ear.sound > 1.5) ear.since = now;
  ear.sound = now;
  let low = 0, mid = 0, high = 0, mx = 0, bassRaw = 0, lowPeak = 0;
  for (let i = 0; i < NB; i++) {
    const v = clamp(f[i + 1] / 255, 0, 1), rise = fresh ? 0 : Math.max(0, v - ear.env[i]);
    ear.raw[i] = v;
    ear.env[i] = Math.max(v, ear.env[i] - dt * 1.5);          // falls slower than the sound does, so a wobble is not an attack
    if (i < 7) { low += rise / 7; bassRaw += v / 7; lowPeak = Math.max(lowPeak, v); } else if (i < 19) mid += rise / 12; else high += rise / 13;
    mx = Math.max(mx, v);
    ear.top[i] = Math.max(v, ear.top[i] - dt * 0.022);
  }
  ear.max = Math.max(mx, ear.max - dt * 0.022);
  let hit;
  [hit, ear.lowTop] = attack(ear.low, low, ear.lowTop, dt, 0.035);
  let note; [note, ear.midTop] = attack(ear.mid, mid, ear.midTop, dt, 0.012);
  let tick; [tick, ear.highTop] = attack(ear.high, high, ear.highTop, dt, 0.035);
  if (lowPeak < ear.max - 0.25) hit = 0;                       // a hat, a hiss or a piano reaches down here too, but faintly
  if (hit) ear.drum = now;
  else if (note && mid > high * 2 && now - ear.drum > 1.6) hit = note * 0.6;      // no drum in it: the notes themselves carry the beat
  if (hit && now - ear.beat > 0.21) { ear.beat = now; heard.beats++; if (spec.beat) spec.beat(Math.min(1, hit)); needsDraw = true; }
  if (tick && now - ear.snap > 0.1) { ear.snap = now; if (spec.snap) spec.snap(Math.min(1, tick)); }
  // the low end coming back after a break is the drop
  ear.fast += (bassRaw - ear.fast) * Math.min(1, dt / 0.22); ear.slow += (bassRaw - ear.slow) * Math.min(1, dt / 4);
  if (now - ear.since > 4 && now - ear.drop > 10 && ear.fast > ear.slow + 0.25 * ear.max) { ear.drop = now; if (spec.drop) spec.drop(); }
}
function stepHeard(dt) {
  const now = performance.now() / 1000, on = hearing() && now - ear.sound < 1.2;
  heard.playing += ((on ? 1 : 0) - heard.playing) * Math.min(1, dt / (on ? 0.25 : 0.7));
  if (heard.playing < 0.002) heard.playing = 0;
  if (spec.sound && spec.sound.giveWay) spec.sound.giveWay(on && now - ear.since > 0.5);
  const live = on && now - ear.t < 0.15;
  let b = 0, m = 0, t = 0;
  for (let i = 0; i < NB; i++) {
    // each band against the loudest it has been lately, so quiet highs move as much as loud lows
    const top = Math.max(ear.top[i], ear.max - 0.3, 0.16), v = live ? clamp((ear.raw[i] - top + 0.36) / 0.36, 0, 1) : 0;
    const k = v > heard.bands[i] ? 1 - Math.exp(-dt / 0.012) : 1 - Math.exp(-dt / 0.11);
    heard.bands[i] += (v - heard.bands[i]) * k;
    if (i < 7) b += heard.bands[i] / 7; else if (i < 19) m += heard.bands[i] / 12; else t += heard.bands[i] / 13;
  }
  heard.bass = b; heard.mid = m; heard.treble = t;
  heard.level += ((b * 0.45 + m * 0.35 + t * 0.2) - heard.level) * Math.min(1, dt / 0.35);
}
// Lively and Wallpaper Engine hear for themselves: 64 bands for the left ear, then 64 for the right, 0 to 1.
function hear128(a) {
  if (!a || a.length < 128) return;
  const f = [0]; let e = 0;
  for (let i = 0; i < NB; i++) {
    const v = Math.max(a[2 * i], a[2 * i + 1], a[64 + 2 * i], a[65 + 2 * i]) || 0;
    e += v * v; f.push(v > 0 ? clamp(1 + 20 * Math.log10(v) / 60, 0, 1) * 255 : 0);
  }
  f[0] = Math.sqrt(e / NB) * 0.5;
  hear(f);
}

const busy = () => inp.downT >= 0 || heard.playing > 0.05 || (spec.busy && spec.busy());
function update(dt) {
  st.time += dt;
  stepHold(dt);
  if (spec.hears) stepHeard(dt);
  if (spec.update) spec.update(dt);
}
function draw() {
  if (!ready) return;
  gl.bindVertexArray(vao);
  if (spec.prepass) spec.prepass(gl);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.viewport(0, 0, grid.cols, grid.rows);
  gl.useProgram(progA);
  gl.uniform2f(uA.uGrid, grid.cols, grid.rows);
  gl.uniform2f(uA.uCell, grid.cw, grid.ch);
  gl.uniform2f(uA.uRes, W, H);
  gl.uniform2f(uA.uOff, grid.ox, grid.oy);
  gl.uniform2f(uA.uCursor, st.cursor[0], st.cursor[1]);
  gl.uniform1f(uA.uUnit, U);
  gl.uniform1f(uA.uTime, st.time);
  gl.uniform1f(uA.uSat, cfg.saturation != null ? cfg.saturation : 1);
  gl.uniform1f(uA.uBright, cfg.brightness != null ? cfg.brightness : 1);
  gl.uniform1f(uA.uGamma, cfg.contrast != null ? cfg.contrast : 1);
  gl.uniform1i(uA.uStyle, grid.style);
  gl.uniform1i(uA.uSamples, grid.samples);
  gl.uniform1f(uA.uRampN, grid.rampN);
  gl.uniform1f(uA.uDirBase, grid.dirBase);
  gl.uniform1f(uA.uEdges, grid.edges);
  gl.uniform1f(uA.uShadeMin, grid.shade);
  gl.uniform1f(uA.uDirOK, grid.dirOK);
  gl.uniform4fv(uA.uRiffle, st.riffle);
  gl.uniform1f(uA.uLetterBase, grid.letterBase);
  if (spec.uniforms) spec.uniforms(gl, uA, progA);
  GW.drawQuad();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, W, H);
  gl.useProgram(progB);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cellTex); gl.bindSampler(0, null);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cellTex); gl.bindSampler(1, linSampler);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.bindSampler(2, null);
  gl.uniform1i(uB.uCells, 0); gl.uniform1i(uB.uCellsL, 1); gl.uniform1i(uB.uAtlas, 2);
  gl.uniform2f(uB.uGrid, grid.cols, grid.rows);
  gl.uniform2f(uB.uCell, grid.cw, grid.ch);
  gl.uniform2f(uB.uRes, W, H);
  gl.uniform2f(uB.uOff, grid.ox, grid.oy);
  gl.uniform1f(uB.uAtlasCols, grid.atlasCols);
  gl.uniform1f(uB.uBloom, cfg.bloom != null ? cfg.bloom : 0.6);
  gl.uniform1f(uB.uTime, st.time);
  gl.uniform1f(uB.uScan, cfg.scanlines || 0);
  gl.uniform1f(uB.uGap, grid.gap);
  gl.uniform1f(uB.uUnit, U);
  gl.uniform4f(uB.uWave, st.wave[0] * U + W / 2, H / 2 - st.wave[1] * U, st.wave[2] * U, st.wave[3] * U);
  gl.uniform3fv(uB.uTint, st.tint);
  gl.uniform1i(uB.uStyle, grid.style);
  GW.drawQuad();
  gl.bindSampler(1, null);
  if (cfg.hud && spec.hud) { const t = spec.hud(); if (t !== hudLast) { hudEl.textContent = t; hudLast = t; } }
}
let hudLast = '';
function frame(now) {
  raf = requestAnimationFrame(frame);
  let fps = clamp(cfg.fps || 60, 10, 120);
  if (cfg.saver !== false && !busy()) {
    const still = st.time - st.lastMove;
    if (still > 30) fps = Math.min(fps, 20); else if (still > 2.5) fps = Math.min(fps, 30);
  }
  const interval = 1000 / fps, elapsed = now - lastFrame;
  // A 30 Hz WebView can deliver its callbacks a few milliseconds early.
  // Carry short timing errors to the next deadline instead of losing a frame.
  if (spec.paced) {
    if (!needsDraw && now < nextFrame - 3 && elapsed < interval - 3) return;
    const drift = now - nextFrame;
    nextFrame = now + interval - (Math.abs(drift) < interval * .45 ? drift : 0);
  } else if (elapsed < interval - 2 && !needsDraw) return;
  const dt = Math.min(0.1, Math.max(0, elapsed) / 1000);
  lastFrame = now; needsDraw = false;
  const t0 = performance.now();
  update(dt);
  draw();
  fpsMeter.acc += performance.now() - t0; fpsMeter.n++;
  if (now - fpsMeter.t0 > 1000) { fpsMeter.fps = fpsMeter.n * 1000 / (now - fpsMeter.t0); fpsMeter.ms = fpsMeter.acc / fpsMeter.n; fpsMeter.n = 0; fpsMeter.acc = 0; fpsMeter.t0 = now; }
}
function startLoop() {
  if (raf || pauseReasons.size || !ready) return;
  lastFrame = performance.now(); needsDraw = true;
  raf = requestAnimationFrame(frame);
}
function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
let muted = false;                                // the library's preview is silent until asked
function setPaused(on, reason = 'host') {
  on ? pauseReasons.add(reason) : pauseReasons.delete(reason);
  if (pauseReasons.size) { stopLoop(); if (spec.sound) spec.sound.pause(true); }
  else { if (spec.sound) spec.sound.pause(muted); startLoop(); }
}
GW.redraw = () => { needsDraw = true; };
function unlock() { if (spec.sound && cfg.sound) spec.sound.unlock(); }

// ─────────────────────────────────────────────────────────────────────────────
//  Settings
// ─────────────────────────────────────────────────────────────────────────────
const REBUILD = ['style', 'detail', 'quality', 'edges'];
let saveTimer = 0, lastSent = Object.assign({}, cfg);
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const out = {};
    for (const k in S.DEFAULTS) if (cfg[k] !== S.DEFAULTS[k]) out[k] = cfg[k];
    const nb = bridge();
    if (nb) {
      const changed = {};
      for (const k in S.DEFAULTS) if (cfg[k] !== lastSent[k]) changed[k] = cfg[k];
      lastSent = Object.assign({}, cfg);
      nb.postMessage({ type: 'config', config: out, changed });
    } else if (!HOST) { try { localStorage.setItem(STORE_KEY, JSON.stringify(out)); } catch (e) { /* ignore */ } }
  }, 150);
}
function applyConfig(o, src) {
  if (!o) return;
  const prev = Object.assign({}, cfg);
  for (const k in o) if (k in S.DEFAULTS) cfg[k] = coerce(k, o[k]);
  if (ready && REBUILD.some(k => cfg[k] !== prev[k])) resize();
  if (cfg.hud !== prev.hud) placeHud();
  if (spec.config) spec.config(prev);
  if (spec.sound && ['sound', 'volume'].concat(spec.soundKeys || []).some(k => cfg[k] !== prev[k])) spec.sound.apply();
  if (EMBED && spec.hears && cfg[spec.hears] !== prev[spec.hears]) parent.postMessage({ glyphwall: { type: 'hears', on: hearing() } }, '*');
  if (src !== 'host' && src !== 'boot') persist();
  syncPanel(src === 'panel');
  needsDraw = true;
}
GW.set = o => applyConfig(o, 'app');
function resetAll() { const o = Object.assign({}, S.DEFAULTS); applyConfig(o, 'panel'); }

function placeHud() { hudEl.style.display = cfg.hud && spec.hud ? 'block' : 'none'; }

// Settings panel ────────────────────────────────────────────────────────────
let panelOpen = false, gearTimer = 0;
function rowHtml(it) {
  const id = 'gw_' + it.k;
  if (it.t === 'select') return `<div class="row"><label for="${id}">${it.label}</label><select id="${id}" data-k="${it.k}">${it.opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></div>`;
  if (it.t === 'range') return `<div class="row"><label for="${id}">${it.label}<output data-o="${it.k}"></output></label><input type="range" id="${id}" data-k="${it.k}" min="${it.min}" max="${it.max}" step="${it.step}"></div>`;
  if (it.t === 'bool') return `<div class="row"><label for="${id}">${it.label}</label><label class="sw"><input type="checkbox" id="${id}" data-k="${it.k}"><i></i></label></div>`;
  if (it.t === 'color') return `<div class="row"><label for="${id}">${it.label}</label><input type="color" id="${id}" data-k="${it.k}"></div>`;
  return '';
}
function buildPanel() {
  const ag = S.SCHEMA.find(g => g.group === 'Actions');
  const acts = ag ? ag.items.filter(a => a.act !== 'reset') : [];
  let h = `<header><div><h1>${spec.name.toUpperCase().replace(/ /g, '&nbsp;')}</h1><small>GLYPHWALL &middot; v${S.VERSION}</small></div><button class="x" data-close title="Close (Esc)">&#10005;</button></header>`;
  h += `<div class="acts">${acts.map((a, i) => `<button data-act="${a.act}"${a.big || (acts.length % 2 === 1 && i === acts.length - 1) ? ' class="big"' : ''}>${a.label}</button>`).join('')}</div>`;
  S.SCHEMA.forEach((g, gi) => {
    if (g.group === 'Actions') return;
    h += `<details class="grp"${gi < 3 ? ' open' : ''}><summary>${g.group}</summary>${g.items.map(rowHtml).join('')}</details>`;
  });
  h += `<div class="foot"><button data-act="reset">Reset all settings</button>${spec.help ? `<p>${spec.help}</p>` : ''}</div>`;
  panelEl.innerHTML = h;
  panelEl.addEventListener('input', onPanelInput);
  panelEl.addEventListener('change', onPanelInput);
  panelEl.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-close')) openPanel(false);
    const act = b.getAttribute('data-act');
    if (act) { unlock(); runAction(act, true); }
  });
  syncPanel();
}
function fmtVal(it, v) { return it.step >= 1 ? String(Math.round(v)) : (+v).toFixed(2).replace(/\.?0+$/, '') || '0'; }
function onPanelInput(e) {
  const el = e.target, k = el.dataset && el.dataset.k;
  if (!k || !ITEM[k]) return;
  const it = ITEM[k];
  const v = it.t === 'bool' ? el.checked : el.value;
  let o = { [k]: coerce(k, v) };
  if (it.t === 'color') {                         // editing a colour switches its theme to Custom, starting from the theme's colours
    for (const p of presetItems) if (p.colors.includes(k) && cfg[p.k] !== 'custom') {
      const pal = palette();
      for (const ck of p.colors) if (ck !== k) o[ck] = pal[ck];
      o[p.k] = 'custom';
    }
  }
  if (it.t === 'range') { const out = panelEl.querySelector(`output[data-o="${k}"]`); if (out) out.textContent = fmtVal(it, v); }
  unlock();
  applyConfig(o, 'panel');
}
function syncPanel(light) {
  if (!panelEl.firstChild) return;
  const pal = palette();
  panelEl.querySelectorAll('[data-k]').forEach(el => {
    const k = el.dataset.k, it = ITEM[k];
    if (!it || (light && document.activeElement === el)) return;
    const v = it.t === 'color' ? pal[k] : cfg[k];
    if (it.t === 'bool') el.checked = !!v; else el.value = String(v);
  });
  panelEl.querySelectorAll('output[data-o]').forEach(o => { const it = ITEM[o.dataset.o]; o.textContent = fmtVal(it, cfg[it.k]); });
}
function openPanel(on) {
  if (on && !panelEl.firstChild) buildPanel();
  panelOpen = on == null ? !panelOpen : !!on;
  if (PREVIEW) panelOpen = true;
  if (panelOpen && !panelEl.firstChild) buildPanel();
  panelEl.classList.toggle('open', panelOpen);
  if (panelOpen) syncPanel();
}
function showGear() {
  if (hosted || PREVIEW || panelOpen) return;
  gearEl.style.display = 'block';
  requestAnimationFrame(() => gearEl.classList.add('show'));
  clearTimeout(gearTimer);
  gearTimer = setTimeout(() => gearEl.classList.remove('show'), 2500);
}
gearEl.addEventListener('click', e => { e.stopPropagation(); openPanel(true); });
function runAction(name, fromPanel) {
  if (name === 'reset') { resetAll(); return; }
  const f = spec.actions && spec.actions[name];
  if (f) f();
  needsDraw = true;
  const nb = fromPanel && bridge();
  if (nb) nb.postMessage({ type: 'action', name });
}
GW.action = name => runAction(name);

// ─────────────────────────────────────────────────────────────────────────────
//  Browser input
// ─────────────────────────────────────────────────────────────────────────────
const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const inUi = e => panelEl.contains(e.target) || e.target === gearEl;
addEventListener('pointermove', e => { if (inUi(e)) return; const [x, y] = local(e); onPointer(x, y); showGear(); }, { passive: true });
addEventListener('pointerdown', e => { if (inUi(e)) return; const [x, y] = local(e); inputDown(e.button, x, y); });
addEventListener('pointerup', e => inputUp(e.button));
addEventListener('pointercancel', () => inputUp(0));
addEventListener('pointerleave', () => { st.cursorOn = false; });
addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
addEventListener('contextmenu', e => { if (!panelEl.contains(e.target)) e.preventDefault(); });
addEventListener('wheel', e => { if (inUi(e)) return; onWheel(e.deltaY, e.deltaMode); }, { passive: true });
addEventListener('keydown', e => {
  if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const k = e.key;
  unlock();
  if (k === 'p' || k === 'P' || k === ',') openPanel();
  else if (k === 'Escape') { if (EMBED) parent.postMessage({ glyphwall: { type: 'key', key: 'Escape' } }, '*'); else openPanel(false); }
  else if (k === 's' || k === 'S') applyConfig({ sound: !cfg.sound }, 'key');
  else if (k === 'h' || k === 'H') applyConfig({ hud: !cfg.hud }, 'key');
  else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
  else if (spec.key) spec.key(k, e);
  needsDraw = true;
});
document.addEventListener('visibilitychange', () => setPaused(document.hidden, 'hidden'));
let resizeTimer = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => ready && resize(), 120); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stopLoop(); });
canvas.addEventListener('webglcontextrestored', () => { if (initGL()) { resize(); startLoop(); } });

// ─────────────────────────────────────────────────────────────────────────────
//  Hosts: the Glyphwall app, scripts, Lively, Wallpaper Engine
// ─────────────────────────────────────────────────────────────────────────────
const api = {
  version: S.VERSION, id: spec.id, name: spec.name,
  pointer: (x, y) => onPointer(x, y),
  input: ev => {
    if (!ev) return;
    if (ev.t === 'move') onPointer(ev.x, ev.y);
    else if (ev.t === 'down') inputDown(ev.b | 0, ev.x, ev.y);
    else if (ev.t === 'up') inputUp(ev.b | 0);
    else if (ev.t === 'wheel') onWheel(+ev.dy || 0, ev.mode | 0);
  },
  action: name => { unlock(); runAction(name); },
  actions: () => { const ag = S.SCHEMA.find(g => g.group === 'Actions'); return ag ? ag.items.filter(a => a.act !== 'reset').map(a => [a.act, a.label]) : []; },
  set: o => applyConfig(typeof o === 'string' ? JSON.parse(o) : o, 'host'),
  get: () => Object.assign({}, cfg),
  pause: on => setPaused(!!on, 'host'),
  hear: (f, clean) => hear(f, clean),                          // what the computer is playing (see Hearing, above)
  hears: () => hearing(),                          // whether this wallpaper wants to be told
  mute: on => { muted = !!on; if (spec.sound) spec.sound.pause(muted || pauseReasons.size > 0); },
  openPanel: () => openPanel(true),
  state: () => Object.assign({ fps: +fpsMeter.fps.toFixed(1), ms: +fpsMeter.ms.toFixed(2), grid: [grid.cols, grid.rows], paused: pauseReasons.size > 0 }, spec.state ? spec.state() : {}),
};
GW.muted = () => muted;
window.Glyphwall = api;
if (EMBED) addEventListener('message', e => {      // the library talks to the wallpaper it shows
  const m = e.source === parent && e.data && e.data.glyphwallHost;
  if (!m) return;
  if (m.cmd === 'hear') hear(m.f, m.clean);
  else if (m.cmd === 'mute') api.mute(m.on);
  else if (m.cmd === 'set') api.set(m.config);
  else if (m.cmd === 'action') api.action(m.name);
  else if (m.cmd === 'pause') api.pause(m.on);
  else if (m.cmd === 'panel') openPanel(m.on);
});

let hostT0 = 0;
function hostApply(o) {                           // hosts send every property at start-up; a colour changed later is the user picking it
  const now = performance.now();
  if (!hostT0) hostT0 = now;
  if (now - hostT0 > 1500) for (const p of presetItems) {
    if (cfg[p.k] === 'custom' || (p.k in o && o[p.k] !== cfg[p.k])) continue;
    const cur = palette();
    if (p.colors.some(k => k in o && String(o[k]).toLowerCase() !== String(cur[k]).toLowerCase())) o = Object.assign({}, cur, o, { [p.k]: 'custom' });
  }
  applyConfig(o, 'host');
}
window.livelyPropertyListener = (name, val) => {
  hosted = true; gearEl.style.display = 'none';
  const it = ITEM[name];
  if (!it) return;
  if (it.t === 'action') { runAction(it.act); return; }
  let v = val;
  if (it.t === 'select') { const o = it.opts[val | 0]; if (!o) return; v = o[0]; }
  hostApply({ [name]: v });
};
window.livelyAudioListener = hear128;
if (spec.hears && typeof window.wallpaperRegisterAudioListener === 'function') window.wallpaperRegisterAudioListener(hear128);
window.livelyWallpaperPlaybackChanged = data => { try { setPaused(!!JSON.parse(data).IsPaused, 'lively'); } catch (e) { /* ignore */ } };
window.wallpaperPropertyListener = {
  applyUserProperties: p => {
    hosted = true;
    const o = {};
    for (const k in p) {
      const it = ITEM[k];
      if (!it || p[k] == null || !('value' in p[k])) continue;
      let v = p[k].value;
      if (it.t === 'color') { const c = String(v).split(' ').map(x => Math.round(clamp(+x, 0, 1) * 255)); v = '#' + c.map(x => x.toString(16).padStart(2, '0')).join(''); }
      if (it.t === 'action') { if (v) runAction(it.act); continue; }
      if (it.t === 'select') { const opt = it.opts.find(x => String(x[0]) === String(v)); if (!opt) continue; v = opt[0]; }
      o[k] = v;
    }
    hostApply(o);
  },
  setPaused: on => setPaused(!!on, 'we'),
};

// ─────────────────────────────────────────────────────────────────────────────
//  Boot
// ─────────────────────────────────────────────────────────────────────────────
document.title = spec.name + ' · Glyphwall';
if (PREVIEW) document.body.classList.add('preview');
if (HOST && HOST.insetTop) hudEl.style.top = (14 + (+HOST.insetTop || 0)) + 'px';   // below the menu bar on the desktop
if (EMBED) hosted = true;
if (!initGL()) return;
resize();
if (PREVIEW || qp.has('panel')) openPanel(true);
if (HOST && HOST.muted) api.mute(true);
if (spec.sound && cfg.sound && !(HOST && HOST.noAudio)) spec.sound.apply();
if (EMBED) parent.postMessage({ glyphwall: { type: 'ready', id: spec.id, actions: api.actions(), hears: hearing() } }, '*');
if (document.hidden) pauseReasons.add('hidden');
if (HOST && HOST.paused) pauseReasons.add('host');
if (qp.has('debug')) window.__gw = { st, cfg, grid, fpsMeter, spec, ear, heard };
if (qp.has('at')) {                               // deterministic still frame for previews and tests
  const T = +qp.get('at') || 0;
  const acts = (qp.get('act') || '').split(',').filter(Boolean).map(s => { const [n, t] = s.split('@'); return { n, t: +t || 0 }; });
  const cur = qp.get('cur') ? qp.get('cur').split(',').map(Number) : null;
  if (cur) { const [px, py] = GW.toPx(cur[0], cur[1]); onPointer(px, py); }
  for (let k = 0; k < T * 30; k++) {
    for (const a of acts) if (!a.done && st.time >= a.t) {
      a.done = true;
      if (a.n === 'hold') { inputDown(0); } else if (a.n === 'up') inputUp(0);
      else if (['click', 'dbl', 'right', 'middle', 'ultimate', 'holdStart'].includes(a.n)) G(a.n, st.cursor[0], st.cursor[1]);
      else if (a.n === 'wheel') G('wheel', 1);
      else runAction(a.n);
    }
    update(1 / 30);
  }
  draw();
  window.__frameReady = true;
} else startLoop();
};
})();
