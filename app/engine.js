/* Aura — realtime voice chain.
 *
 * mic → input gain → high-pass → hum notches → [worklet: auto-level, gate, de-esser]
 *     → EQ (mud cut, warmth, presence, air) → compressor → «Улучшить голос», «Привычный голос» → exciter
 *     → stereo doubler + room reverb → limiter → output
 *
 * Frozen: new DSP features land only in the C++ chain (native/aura_dsp.h — the module and AuraRender) from now on.
 * This JS twin is kept only for the window without the module (and «Проба» where AuraRender is missing) until the
 * native engine replaces it. With the module installed the graph is only the taps the window reads (see _build).
 */

// Runs on the audio thread. Kept as a string so it loads from a Blob URL on file://.
const WORKLET_SOURCE = `
class VoiceDynamics extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'gate',  defaultValue: -100, minValue: -100, maxValue: 0, automationRate: 'k-rate' },
      { name: 'deess', defaultValue: 0,    minValue: 0,    maxValue: 1, automationRate: 'k-rate' },
      { name: 'auto',  defaultValue: 0,    minValue: 0,    maxValue: 1, automationRate: 'k-rate' },
      { name: 'pop',   defaultValue: 0,    minValue: 0,    maxValue: 1, automationRate: 'k-rate' },
      { name: 'pitch', defaultValue: 0,    minValue: -14,  maxValue: 14, automationRate: 'k-rate' },
      { name: 'timbre', defaultValue: 0,   minValue: -5,   maxValue: 5,  automationRate: 'k-rate' },
      ...['fxring', 'fxringmix', 'fxdrive', 'fxphone', 'fxtrem', 'fxtremdepth', 'fxecho', 'fxechofb', 'fxechomix', 'fxlp'].map((name) => ({ name, defaultValue: 0, automationRate: 'k-rate' })),
    ];
  }
  constructor() {
    super();
    this.env = 0; this.open = false; this.hold = 0; this.g = 1;   // gate
    this.rms = 0.01; this.ag = 1;                                  // auto-level
    this.lp = 0; this.envHi = 0; this.dg = 1;                      // de-esser
    this.lo = 0; this.envLo = 0; this.pg = 1;                      // de-plosive
    // Pitch shifter (pitch-synchronous overlap-add), the twin of NaturalShifter in native/aura_dsp.h.
    this.nMin = (sampleRate / 400) | 0; this.nMax = (sampleRate / 80) | 0; this.nLat = ((this.nMax * 2.9) | 0) + 8;
    this.nIn = new Float32Array(16384); this.nOut = new Float32Array(16384); this.nScore = new Float32Array(this.nMax);
    this.nN = 0; this.nP = sampleRate / 150; this.nSynth = 0; this.nSrc = 0;
    this.eb = new Float32Array(32768); this.ep = 0;                 // effects: echo line
    this.rp = 0; this.tp = 0; this.f1 = 0; this.f2 = 0; this.uw = 0; // effects: oscillators and filters
  }
  correlate(lag, window, step) {
    const b = this.nIn, n = this.nN;
    let c = 0, e0 = 1e-9, e1 = 1e-9;
    for (let i = 0; i < window; i += step) {
      const x = b[(n - i) & 16383], y = b[(n - i - lag) & 16383];
      c += x * y; e0 += x * x; e1 += y * y;
    }
    return c / Math.sqrt(e0 * e1);
  }
  // The pitch period: a coarse sweep finds the neighbourhood, a fine one the period.
  measure() {
    const window = this.nMax * 2, b = this.nIn, n = this.nN, s = this.nScore;
    let e0 = 0;
    for (let i = 0; i < window; i += 4) e0 += b[(n - i) & 16383] * b[(n - i) & 16383];
    if (e0 < 5e-8 * window) return;
    let best = 0, count = 0;
    for (let lag = this.nMin; lag <= this.nMax; lag += 4, count++) {
      s[count] = this.correlate(lag, window, 4);
      if (s[count] > best) best = s[count];
    }
    if (best < 0.4) return;
    for (let j = 1; j + 1 < count; j++) {
      if (s[j] >= 0.88 * best && s[j] >= s[j - 1] && s[j] >= s[j + 1]) {
        const around = this.nMin + 4 * j, fine = [];
        for (let d = 0; d < 9; d++) fine.push(this.correlate(around + d - 4, window, 2));
        let top = 1;
        for (let d = 2; d < 8; d++) if (fine[d] > fine[top]) top = d;
        const a = fine[top - 1], m = fine[top], c = fine[top + 1];
        const shift = Math.max(-0.5, Math.min(0.5, (a - c) / (2 * (a - 2 * m + c) - 1e-9)));
        this.nP += (around + top - 4 + shift - this.nP) * 0.6;
        return;
      }
    }
  }
  // One grain, two periods long: where it is laid sets the pitch, how fast it is read sets the timbre.
  grain(ratio, formant) {
    const P = this.nP, half = P | 0, gain = 1 / Math.max(ratio, 0.5), centre = Math.round(this.nSynth);
    this.nSrc += Math.max(0, Math.floor((this.nSynth - this.nSrc) / P + 0.5)) * P;
    for (let i = -half; i <= half; i++) {
      const at = centre + i;
      if (at <= this.nN - this.nLat) continue;
      const where = this.nSrc + i * formant;
      if (where < 0 || where > this.nN - 1) continue;
      const i0 = Math.floor(where), f = where - i0;
      const v = this.nIn[i0 & 16383] * (1 - f) + this.nIn[(i0 + 1) & 16383] * f;
      this.nOut[at & 16383] += v * (0.5 + 0.5 * Math.cos(Math.PI * i / half)) * gain;
    }
    this.nSynth += P / Math.max(ratio, 0.5);
  }
  shift(x, ratio, formant) {
    this.nIn[this.nN & 16383] = x;
    if ((this.nN & 255) === 255) this.measure();
    while (this.nSynth + this.nP * (0.5 + formant) + 2 <= this.nN) this.grain(ratio, formant);
    const m = this.nN - this.nLat;
    let y = 0;
    if (m >= 0) { y = this.nOut[m & 16383]; this.nOut[m & 16383] = 0; }
    this.nN++;
    return y;
  }
  process(inputs, outputs, p) {
    const input = inputs[0][0], out = outputs[0][0];
    if (!input) return true;
    const sr = sampleRate;
    const thr = Math.pow(10, p.gate[0] / 20), thrClose = thr * 0.63; // 4 dB of hysteresis
    const de = p.deess[0], auto = p.auto[0] > 0.5, pop = p.pop[0];
    const ratio = Math.abs(p.pitch[0]) < 0.01 ? 1 : Math.pow(2, p.pitch[0] / 12), formant = Math.pow(2, p.timbre[0] / 12);
    const shifting = ratio !== 1 || Math.abs(p.timbre[0]) > 0.01;
    // Ready voices, mirrored from the module so a recorded sample can be auditioned with them.
    const ringMix = p.fxring[0] > 0 ? p.fxringmix[0] : 0, ringStep = 2 * Math.PI * p.fxring[0] / sr;
    const drive = p.fxdrive[0], phone = p.fxphone[0] > 0.5;
    const tremDepth = p.fxtrem[0] > 0 ? p.fxtremdepth[0] : 0, tremStep = 2 * Math.PI * p.fxtrem[0] / sr;
    const echoMix = p.fxecho[0] > 0 ? p.fxechomix[0] : 0, echoFb = Math.min(p.fxechofb[0], 0.85);
    const echoLen = Math.max(1, Math.min(32000, Math.round(p.fxecho[0] * 0.001 * sr)));
    const muffle = p.fxlp[0] > 0 ? 1 - Math.exp(-2 * Math.PI * p.fxlp[0] / sr) : 0;
    const hpA = 1 - Math.exp(-2 * Math.PI * 420 / sr), lpA2 = 1 - Math.exp(-2 * Math.PI * 3200 / sr);
    const fxOn = ringMix > 0 || drive > 0 || phone || tremDepth > 0 || echoMix > 0 || muffle > 0;
    const loA = 1 - Math.exp(-2 * Math.PI * 100 / sr), loRel = Math.exp(-1 / (0.06 * sr)), popThr = 0.04;
    const envRel = Math.exp(-1 / (0.05 * sr));
    const gAtt = 1 - Math.exp(-1 / (0.002 * sr)), gRel = 1 - Math.exp(-1 / (0.12 * sr));
    const holdN = 0.18 * sr, floor = 0.03;
    const speech = Math.max(thr, 0.01);            // only level-ride on actual speech
    const rmsA = 1 - Math.exp(-1 / (0.4 * sr)), agA = 1 - Math.exp(-1 / (1.5 * sr));
    const lpA = 1 - Math.exp(-2 * Math.PI * 5200 / sr);
    const hiRel = Math.exp(-1 / (0.03 * sr)), deThr = 0.02;

    for (let n = 0; n < input.length; n++) {
      let x = input[n];
      if (shifting) x = this.shift(x, ratio, formant);
      const a = Math.abs(x);
      this.env = Math.max(a, this.env * envRel);

      // A downward expander, as in the module: just under the threshold is only a little quieter.
      let tg = 1;
      if (this.env >= thr) this.hold = holdN;
      else if (this.hold > 0) this.hold--;
      else { const r = this.env / thr; tg = Math.max(floor, r * r * r); }
      this.g += (tg - this.g) * (tg > this.g ? gAtt : gRel);

      // Auto-level: ride slowly towards -20 dBFS RMS so a quiet mic still sounds full.
      if (auto) {
        if (this.env > speech) {
          this.rms += (x * x - this.rms) * rmsA;
          let want = 0.1 / (Math.sqrt(this.rms) + 1e-6);
          want = want < 0.5 ? 0.5 : want > 6 ? 6 : want;
          this.ag += (want - this.ag) * agA;
        }
      } else {
        this.ag += (1 - this.ag) * agA;
      }
      x *= this.g * this.ag;

      // De-plosive: a burst below ~100 Hz is breath on the capsule, not speech — duck that band while it lasts.
      this.lo += (x - this.lo) * loA;
      this.envLo = Math.max(Math.abs(this.lo), this.envLo * loRel);
      const tp = pop > 0 && this.envLo > popThr ? Math.pow(popThr / this.envLo, pop * 0.9) : 1;
      this.pg += (tp - this.pg) * (tp < this.pg ? 0.05 : 0.004);
      x = x - this.lo + this.lo * this.pg;

      // De-esser: split at ~5 kHz and duck only the top band when sibilance spikes.
      this.lp += (x - this.lp) * lpA;
      const hi = x - this.lp;
      this.envHi = Math.max(Math.abs(hi), this.envHi * hiRel);
      this.envAll = Math.max(Math.abs(x), (this.envAll || 0) * hiRel);
      const share = this.envHi / (this.envAll + 1e-9); // sibilance = the top band dominating the voice, at any level
      const td = de > 0 && this.envHi > 0.004 && share > 0.3 ? Math.pow(0.3 / share, de * 1.2) : 1;
      this.dg += (td - this.dg) * 0.02;
      let y = this.lp + hi * this.dg;
      if (fxOn) {
        if (drive > 0) y = Math.tanh(y * (1 + drive * 24)) / (1 + drive * 6);
        if (phone) {
          this.f1 += (y - this.f1) * hpA;            // what is below 420 Hz…
          this.f2 += (y - this.f1 - this.f2) * lpA2; // …removed, then everything above 3.2 kHz
          y = this.f2 * 1.6;
        }
        if (muffle > 0) y = this.uw += (y - this.uw) * muffle;
        if (ringMix > 0) y = y * (1 - ringMix) + y * Math.sin((this.rp += ringStep)) * ringMix * 1.4;
        if (tremDepth > 0) y *= 1 - tremDepth * (0.5 + 0.5 * Math.sin((this.tp += tremStep)));
        const delayed = this.eb[(this.ep - echoLen) & 32767];
        this.eb[this.ep] = y + delayed * echoFb;
        this.ep = (this.ep + 1) & 32767;
        y += delayed * echoMix;
      }
      out[n] = y;
    }
    return true;
  }
}
registerProcessor('voice-dynamics', VoiceDynamics);

// The microphone coach's ears: every 10 ms the level, the peak, how much sits under ~60 Hz (breath
// hitting the capsule) and in 100-300 Hz (the body that closeness gives a voice), in dB. Sent ten at a time.
class VoiceCoach extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate / 100); this.n = 0;
    this.sum = 0; this.peak = 0; this.lo1 = 0; this.lo2 = 0; this.loSum = 0; this.b1 = 0; this.b2 = 0; this.bSum = 0;
    this.aLo = 1 - Math.exp(-2 * Math.PI * 60 / sampleRate);
    this.a100 = 1 - Math.exp(-2 * Math.PI * 100 / sampleRate);
    this.a300 = 1 - Math.exp(-2 * Math.PI * 300 / sampleRate);
    this.out = new Float32Array(40); this.k = 0;
  }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    const db = (p) => 10 * Math.log10(p / this.size + 1e-12);
    for (let i = 0; i < x.length; i++) {
      const s = x[i];
      this.sum += s * s;
      const a = s < 0 ? -s : s;
      if (a > this.peak) this.peak = a;
      this.lo1 += (s - this.lo1) * this.aLo;
      this.lo2 += (this.lo1 - this.lo2) * this.aLo;
      this.loSum += this.lo2 * this.lo2;
      this.b1 += (s - this.b1) * this.a300;
      this.b2 += (s - this.b2) * this.a100;
      this.bSum += (this.b1 - this.b2) * (this.b1 - this.b2);
      if (++this.n >= this.size) {
        const o = this.out, k = this.k * 4;
        o[k] = db(this.sum); o[k + 1] = 20 * Math.log10(this.peak + 1e-9); o[k + 2] = db(this.loSum); o[k + 3] = db(this.bSum);
        this.n = 0; this.sum = 0; this.peak = 0; this.loSum = 0; this.bSum = 0;
        if (++this.k === 10) {
          this.port.postMessage(o);
          this.out = new Float32Array(40);
          this.k = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('voice-coach', VoiceCoach);

// Loudness match for the enhance and self-hear stages (state.enhance, state.selfHear), the twin of the match in Chain::process
// (native/aura_dsp.h). Input 0 is the voice with them, input 1 the same voice as it would be with both
// off; both are K-weighted, averaged over ~1 s of sound, and the difference is given back slowly. Off,
// input 0 passes untouched.
class LevelMatch extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'on', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    const sr = sampleRate;
    const shelf = (f, db) => { // RBJ high shelf, S = 1 — as Biquad::highshelf
      const A = Math.pow(10, db / 40), w = 2 * Math.PI * f / sr, cs = Math.cos(w), k = 2 * Math.sqrt(A) * (Math.sin(w) / 2 * Math.SQRT2);
      return this.norm(A * ((A + 1) + (A - 1) * cs + k), -2 * A * ((A - 1) + (A + 1) * cs), A * ((A + 1) + (A - 1) * cs - k), (A + 1) - (A - 1) * cs + k, 2 * ((A - 1) - (A + 1) * cs), (A + 1) - (A - 1) * cs - k);
    };
    const high = (f, q) => {
      const w = 2 * Math.PI * f / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q);
      return this.norm((1 + cs) / 2, -(1 + cs), (1 + cs) / 2, 1 + al, -2 * cs, 1 - al);
    };
    this.k = [shelf(1682, 4), high(38, 0.5)];
    this.z = new Float64Array(8); // two paths × two sections × two states
    this.a = 1 - Math.exp(-1 / (1.2 * sr)); this.ga = 1 - Math.exp(-1 / (0.3 * sr)); this.rel = Math.exp(-1 / (0.05 * sr));
    this.was = false;
  }
  norm(b0, b1, b2, a0, a1, a2) { return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]; }
  kw(x, at) { // K-weighting, transposed direct form II, one path's two sections
    const z = this.z;
    for (let s = 0; s < 2; s++) {
      const [b0, b1, b2, a1, a2] = this.k[s], i = at + s * 2, y = b0 * x + z[i];
      z[i] = b1 * x - a1 * y + z[i + 1];
      z[i + 1] = b2 * x - a2 * y;
      x = y;
    }
    return x;
  }
  process(inputs, outputs, p) {
    const sig = inputs[0][0], ref = inputs[1][0], out = outputs[0][0];
    if (!sig) return true;
    const on = p.on[0] > 0.5;
    if (!on) { this.was = false; out.set(sig); return true; }
    if (!this.was) { this.was = true; this.z.fill(0); this.mr = this.mo = 1e-9; this.env = 0; this.g = 1; }
    for (let n = 0; n < sig.length; n++) {
      const kr = this.kw(ref ? ref[n] : 0, 0), ky = this.kw(sig[n], 4);
      this.env = Math.max(Math.abs(kr), this.env * this.rel);
      if (this.env > 0.003) { this.mr += (kr * kr - this.mr) * this.a; this.mo += (ky * ky - this.mo) * this.a; }
      const want = Math.min(2, Math.max(0.35, Math.sqrt(this.mr / this.mo)));
      this.g += (want - this.g) * this.ga;
      out[n] = sig[n] * this.g;
    }
    return true;
  }
}
registerProcessor('level-match', LevelMatch);
`;

const dbToGain = (db) => Math.pow(10, db / 20);
const gainToDb = (g) => 20 * Math.log10(Math.max(g, 1e-6));

// «Улучшить голос» at amount e (0..1) — the twin of EnhanceShape in native/aura_dsp.h. No pitch shift
// (it would add 25-36 ms of delay): lower and denser come from the tone and the compressor. The level
// is held by LevelMatch, so the slider changes the sound, not the volume.
function enhanceShape(e) {
  e = Math.max(0, Math.min(1, e || 0));
  const smile = Math.max(0, Math.min(1, (e - 0.7) / 0.3));
  const t = Math.pow(e, 0.75); // front-loaded: 30 is already heard
  // body 130 Hz (Q 1), box 450 Hz (Q 1.4), harshness 3.5 kHz (Q 1.4), air: high shelf 8 kHz
  return { bodyDb: 6 * t, mudDb: -4.5 * t, harshDb: -5 * t, airDb: 1.5 * t + 4.5 * smile, density: 0.35 * e };
}
// «Привычный голос» — the twin of kSelf… in native/aura_dsp.h: the lows and low mids that bone
// conduction adds to one's own voice, a little less upper presence. [type, Hz, Q, dB]
const SELF_HEAR = [['lowshelf', 250, 0.707, 3], ['peaking', 450, 0.8, 2.5], ['peaking', 3000, 0.9, -2.5]];

class Engine {
  constructor() {
    this.ctx = null;
    this.n = null;
    this.stream = null;
    this.micSrc = null;
    this.sampleBuf = null;
    this.sampleSrc = null;
    this.monitor = false;
    this.audio = new Audio();
    this._time = new Float32Array(1024);
    this._freq = new Uint8Array(512);
    this.generation = 0; // grows on every start and stop: a stream taken from the graph (voiceStream) belongs to one of them
    this.onchange = null; // called after start and stop
    this.oncoach = null; // gets the microphone coach's measurements: 10 frames × [level, peak, under 60 Hz, 100-300 Hz] dB
    this.lean = false; // module mode: no processing chain until a fallback «Проба» asks for one (see _build)
    this.parked = false; // the microphone let go and the graph suspended, the voice still on (park, unpark)
    this._micToken = 0; // every openMic and park() takes a new one: a microphone that arrives for an older one is let go
    this.bypassed = false; // what setBypass last asked for: a chain built later starts from it
    this.state = null; // the settings apply() last had, for a chain built later
  }

  get running() { return !!this.ctx; }
  get sampleMode() { return !!this.sampleSrc; }
  // Parked with the graph suspended: its analysers keep the last moment they heard (a take playing wakes it, see _wake).
  get asleep() { return this.parked && !!this.ctx && this.ctx.state !== 'running'; }

  // `system`: the voice is already processed inside the microphone by the APO module,
  // so nothing is sent to a virtual cable — the graph only meters and monitors.
  // `parked` (system mode only): start without the microphone; unpark() opens it.
  async start(state, { test = false, system = false, parked = false } = {}) {
    this.system = system;
    this.lean = system;
    this.parked = system && parked && !test; // set first: nothing opens the microphone of a parked start meanwhile (openMic)
    this.bypassed = false;
    this._sink = undefined;
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }));
    const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }));
    await c.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    this._build();
    this.apply(state, true);

    if (test) {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 150;
      const g = c.createGain();
      g.gain.value = 0.2;
      osc.connect(g);
      osc.start();
      this.micSrc = g;
      g.connect(this.n.inGain);
    } else if (!this.parked) {
      await this.openMic(state);
    }
    // In system mode the context's own output is the monitor path (see _route): low latency, no <audio> element —
    // it is not even started there.
    if (system) this._route();
    else {
      await this.setOutput(test ? null : state.outputId || null);
      this.audio.srcObject = this.n.msDest.stream;
      await this.setMonitorDevice(state.monitorId);
      this.audio.play().catch(() => {});
    }
    if (this.parked) await c.suspend();
    else if (c.state !== 'running') await c.resume();
    this.generation++;
    this.onchange?.();
  }

  async stop() {
    this.stopSample();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.micSrc = null;
    this.parked = false;
    this.audio.pause();
    this.audio.srcObject = null;
    const c = this.ctx;
    this.ctx = null;
    this.n = null;
    if (c) await c.close();
    if (c) {
      this.generation++;
      this.onchange?.();
    }
  }

  /** System mode, window in the tray: let go of the microphone and suspend the graph. The module needs neither — it
   *  runs inside whichever program records from the microphone and reads settings.txt itself; this capture only feeds
   *  the window's meters and the module's heartbeat. `running` stays true: the voice is still on. */
  async park() {
    if (!this.ctx || !this.system) return;
    this._micToken++; // a microphone still on its way (unpark, another one picked) is let go when it arrives
    if (this.parked) return;
    this.parked = true;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.micSrc?.disconnect();
    this.micSrc = null;
    if (!this.sampleMode) await this.ctx.suspend().catch(() => {});
  }

  /** Back from the tray: the microphone first, then the graph. Parked until the microphone is really open: nothing else
   *  opens one meanwhile (openMic waits for this), and a failure, park() or stop() meanwhile leaves it parked, with no
   *  stream. Throws what getUserMedia throws. */
  async unpark(state) {
    const c = this.ctx;
    if (!c || !this.parked) return;
    if (!(await this.openMic(state, true))) return; // let go meanwhile: parked on purpose again, or stopped
    this.parked = false;
    // Even when it reads running: a suspend still on its way (stopSample) must not win. Closed meanwhile (stop): not ours.
    await c.resume().catch((err) => {
      if (this.ctx === c) throw err;
    });
  }

  /** The processed voice exactly as it goes to the "output to apps" device (silent while a sample plays), as a
   *  stream — for the party cable (app/party-cable.js). Only without the module: with it the graph carries no voice out. */
  voiceStream() {
    if (!this.n || this.system) return null;
    if (!this.n.voiceDest) {
      this.n.voiceDest = this.ctx.createMediaStreamDestination();
      this.n.mainOut.connect(this.n.voiceDest);
    }
    return this.n.voiceDest.stream;
  }

  releaseVoiceStream() {
    const d = this.n?.voiceDest;
    if (!d) return;
    this.n.voiceDest = null;
    try { this.n.mainOut.disconnect(d); } catch {}
  }

  _biquad(type, freq, q = 0.707) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = freq;
    b.Q.value = q;
    return b;
  }

  _gain(v = 1) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  _analyser(smooth) {
    const a = this.ctx.createAnalyser();
    a.fftSize = 1024;
    a.smoothingTimeConstant = smooth;
    return a;
  }

  // What the window reads and where the sound goes, with or without the chain: the microphone's level (anIn) and the
  // coach right after the input gain, the outgoing level and spectrum (anOut) on `post`, and the output (mainOut: the
  // virtual cable, or with the module the headphones of «Слышать себя» and «Проба»). The chain (_buildChain) runs from
  // inGain to `post` through `wet`; `dry` is the untouched microphone beside it — «Оригинал», and with the module, where
  // the voice is already processed in the microphone, the whole of the live path. So module mode builds no chain at all:
  // the 1.1 s convolver, the pitch worklet, the compressors cost the window's audio thread nothing there.
  _build() {
    const c = this.ctx;
    const n = (this.n = {});
    n.inGain = this._gain();
    n.anIn = this._analyser(0.5);
    n.coach = new AudioWorkletNode(c, 'voice-coach', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
    n.coach.port.onmessage = (e) => this.oncoach?.(e.data);
    n.coachSink = this._gain(0); // the coach only listens; this keeps the browser pulling it
    n.dry = this._gain(this.lean ? 1 : 0);
    n.post = this._gain();
    n.anOut = this._analyser(0.82);
    n.mainOut = this._gain(1);

    n.inGain.connect(n.anIn);
    n.inGain.connect(n.coach).connect(n.coachSink).connect(c.destination);
    n.inGain.connect(n.dry).connect(n.post);
    n.post.connect(n.anOut);
    n.post.connect(n.mainOut).connect(c.destination);
    if (!this.system) {
      // Without the module the context plays into the virtual cable, so the monitor has a way of its own: an <audio> element.
      n.monOut = this._gain(0);
      n.msDest = c.createMediaStreamDestination();
      n.post.connect(n.monOut).connect(n.msDest);
    }
    if (!this.lean) this._buildChain();
  }

  // The JS twin of the module's chain, inGain → … → wet → post. Frozen: see the top of the file.
  _buildChain() {
    const c = this.ctx;
    const n = this.n;
    const biquad = (type, freq, q) => this._biquad(type, freq, q);
    const gain = (v) => this._gain(v);

    n.hpf = biquad('highpass', 85);
    // Mains hum, as in the module: three notches (the mains frequency and two harmonics) right after the
    // low cut. Switched by a crossfade between the notched and the untouched path, so off is exactly off.
    n.hum = [1, 2, 3].map((k) => biquad('notch', 50 * k, 18));
    n.humWet = gain(0);
    n.humDry = gain(1);
    n.humSum = gain(1);
    // «Улучшить голос» and «Привычный голос»: flat (0 dB) until used.
    n.enh = [biquad('peaking', 130, 1), biquad('peaking', 450, 1.4), biquad('peaking', 3500, 1.4), biquad('highshelf', 8000)];
    n.self = SELF_HEAR.map(([type, f, q]) => biquad(type, f, q));
    // …and their loudness match: the voice through the compressor as it would be with both off, for reference.
    n.match = new AudioWorkletNode(c, 'level-match', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
    n.compRef = c.createDynamicsCompressor();
    n.compRef.knee.value = 10;
    n.compRef.attack.value = 0.008;
    n.compRef.release.value = 0.25;
    n.makeupRef = gain();
    n.mic = Array.from({ length: 14 }, () => biquad('peaking', 1000, 1)); // microphone profile + the user's frequency equalizer, flat until used
    n.dyn = new AudioWorkletNode(c, 'voice-dynamics', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
    });

    // Tone
    n.mud = biquad('peaking', 300, 1.1);
    n.low = biquad('lowshelf', 150);
    n.pres = biquad('peaking', 3600, 0.9);
    n.air = biquad('highshelf', 10500);

    n.comp = c.createDynamicsCompressor();
    n.comp.knee.value = 10;
    n.comp.attack.value = 0.008;
    n.comp.release.value = 0.25;
    n.makeup = gain();

    // Exciter: harmonics generated from the top of the voice, blended back in.
    n.exIn = biquad('highpass', 3000);
    n.exShape = c.createWaveShaper();
    n.exShape.curve = Float32Array.from({ length: 2048 }, (_, i) => Math.tanh(((i / 2047) * 2 - 1) * 6));
    n.exShape.oversample = '2x';
    n.exOut = biquad('highpass', 3000);
    n.exGain = gain(0);
    n.tone = gain();

    // Doubler: two slowly drifting short delays, panned apart. Adds width without an audible echo.
    n.dl1 = c.createDelay(0.05);
    n.dl2 = c.createDelay(0.05);
    n.dl1.delayTime.value = 0.013;
    n.dl2.delayTime.value = 0.021;
    const drift = (hz, depth, target) => {
      const osc = c.createOscillator();
      osc.frequency.value = hz;
      const g = gain(depth);
      osc.connect(g).connect(target);
      osc.start();
    };
    drift(0.31, 0.0012, n.dl1.delayTime);
    drift(0.43, 0.0016, n.dl2.delayTime);
    // Sides only (left plus, right minus): folded to mono by a voice chat, the taps cancel exactly.
    n.side = gain(0.75);
    n.dl2inv = gain(-1);
    n.sideInv = gain(-1);
    n.sides = c.createChannelMerger(2);
    n.widthGain = gain(0);

    // Room
    n.revIn = biquad('highpass', 280);
    n.revLp = biquad('lowpass', 6500);
    n.conv = c.createConvolver();
    n.conv.buffer = this._impulse(1.1);
    n.revGain = gain(0);

    n.master = gain();
    n.limiter = c.createDynamicsCompressor();
    n.limiter.threshold.value = -6;
    n.limiter.knee.value = 0;
    n.limiter.ratio.value = 20;
    n.limiter.attack.value = 0.001;
    n.limiter.release.value = 0.06;
    n.outGain = gain();
    n.wet = gain(this.bypassed ? 0 : 1);

    n.inGain.connect(n.hpf);
    n.hpf.connect(n.humDry).connect(n.humSum);
    n.hpf.connect(n.hum[0]).connect(n.hum[1]).connect(n.hum[2]).connect(n.humWet).connect(n.humSum);
    let head = n.humSum;
    for (const band of n.mic) head = head.connect(band);
    head = head.connect(n.dyn).connect(n.mud).connect(n.low).connect(n.pres)
      .connect(n.air).connect(n.comp).connect(n.makeup);
    for (const band of [...n.enh, ...n.self]) head = head.connect(band); // tone behind the compressor and the de-esser, as in the module
    head.connect(n.match, 0, 0);
    n.air.connect(n.compRef).connect(n.makeupRef).connect(n.match, 0, 1);
    n.match.connect(n.tone);
    n.makeup.connect(n.exIn).connect(n.exShape).connect(n.exOut).connect(n.exGain).connect(n.tone);

    n.tone.connect(n.master);
    n.tone.connect(n.dl1).connect(n.side);
    n.tone.connect(n.dl2).connect(n.dl2inv).connect(n.side);
    n.side.connect(n.sides, 0, 0);
    n.side.connect(n.sideInv).connect(n.sides, 0, 1);
    n.sides.connect(n.widthGain);
    n.widthGain.connect(n.master);
    n.tone.connect(n.revIn).connect(n.revLp).connect(n.conv).connect(n.revGain).connect(n.master);

    n.master.connect(n.limiter).connect(n.outGain).connect(n.wet).connect(n.post);
    // The untouched microphone beside the chain is open only while bypassed (it was the whole path until now in module mode).
    n.dry.gain.cancelScheduledValues(0);
    n.dry.gain.setValueAtTime(this.bypassed ? 1 : 0, c.currentTime);
  }

  _impulse(seconds) {
    const c = this.ctx;
    const len = Math.floor(seconds * c.sampleRate);
    const buf = c.createBuffer(2, len, c.sampleRate);
    const pre = Math.floor(0.012 * c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        lp += (Math.random() * 2 - 1 - lp) * 0.35;
        d[i] = lp * Math.exp((-(i - pre) / c.sampleRate) * 5.5);
      }
    }
    return buf;
  }

  /** Push every user-facing setting into the graph. */
  apply(state, instant = false, fx = null) {
    if (fx) this.fx = fx; // remembered: callers that only change a device do not have to know about voices
    this.state = state;
    if (!this.n) return;
    const n = this.n;
    const t = this.ctx.currentTime;
    const set = (param, value) => (instant ? param.setValueAtTime(value, t) : param.setTargetAtTime(value, t, 0.03));
    set(n.inGain.gain, dbToGain(state.inGain));
    if (n.wet) this._applyChain(state, set, t);
    this.monitor = state.monitor;
    this.monitorId = state.monitorId || '';
    this._route();
  }

  _applyChain(state, set, t) {
    const voice = this.fx || {};
    const n = this.n;
    const v = Object.fromEntries(Object.entries({ ...state.v, clean: state.g.clean }).map(([k, x]) => [k, x / 100]));

    set(n.outGain.gain, dbToGain(state.outGain));

    const mic = globalThis.eqBands?.() || { hp: 85, bands: [] }; // microphone profile + frequency equalizer, resolved in app.js
    set(n.hpf.frequency, Math.max(40, Math.min(200, mic.hp || 85)));
    n.mic.forEach((node, i) => {
      const [f, g, q] = mic.bands[i] || [1000, 0, 1];
      node.type = q > 0 ? 'peaking' : f < 1000 ? 'lowshelf' : 'highshelf';
      node.frequency.setValueAtTime(f, t);
      node.Q.setValueAtTime(q > 0 ? q : 0.707, t);
      set(node.gain, g);
    });
    // The old macro tone filters stay flat: the frequency bands above do the tone now.
    set(n.low.gain, 0);
    set(n.mud.gain, 0);
    set(n.pres.gain, 0);
    set(n.air.gain, 0);
    set(n.exGain.gain, (v.excite ?? 0.3) * 0.34);

    const humHz = state.humHz === 60 ? 60 : 50;
    n.hum.forEach((node, i) => node.frequency.setValueAtTime(humHz * (i + 1), t));
    set(n.humWet.gain, state.dehum ? 1 : 0);
    set(n.humDry.gain, state.dehum ? 0 : 1);
    const enh = enhanceShape((state.enhance || 0) / 100);
    set(n.enh[0].gain, enh.bodyDb);
    set(n.enh[1].gain, enh.mudDb);
    set(n.enh[2].gain, enh.harshDb);
    set(n.enh[3].gain, enh.airDb);
    n.self.forEach((node, i) => set(node.gain, state.selfHear ? SELF_HEAR[i][3] : 0));
    n.match.parameters.get('on').setValueAtTime(state.enhance > 0 || state.selfHear ? 1 : 0, t);

    // The browser's compressor adds its own make-up gain (~0.6 × the full-scale reduction);
    // take half of it back so "density" thickens the voice instead of just making it louder.
    const compress = (comp, makeup, d) => {
      const thr = -14 - 20 * d, ratio = 1.8 + 2.4 * d;
      set(comp.threshold, thr);
      set(comp.ratio, ratio);
      set(makeup.gain, dbToGain(-0.6 * -thr * (1 - 1 / ratio) * 0.5));
    };
    compress(n.comp, n.makeup, Math.min(1, v.density + (1 - v.density) * enh.density));
    compress(n.compRef, n.makeupRef, v.density); // what the loudness match aims at: the density the user set

    set(n.widthGain.gain, v.width * 0.55);
    set(n.revGain.gain, Math.min(v.space + (voice.fxspace || 0) / 100, 1.6) * 0.45);

    const p = n.dyn.parameters;
    p.get('gate').setValueAtTime(v.clean > 0.01 ? -65 + v.clean * 40 : -100, t);
    p.get('deess').setValueAtTime(v.deess, t);
    p.get('auto').setValueAtTime(state.auto ? 1 : 0, t);
    p.get('pop').setValueAtTime(state.g.pop / 100, t);
    const semitones = Math.max(-14, Math.min(14, (state.v.pitch || 0) + (voice.fxpitch || 0)));
    p.get('pitch').setValueAtTime(semitones, t);
    // As in the module: "another person" voices keep the timbre (plus their own shift), the rest move it about half as far as the pitch.
    p.get('timbre').setValueAtTime(Math.max(-5, Math.min(5, voice.fxnatural ? voice.fxformant || 0 : 0.55 * semitones)), t);
    for (const [name, scale] of [['fxring', 1], ['fxringmix', 0.01], ['fxdrive', 0.01], ['fxphone', 1], ['fxtrem', 1], ['fxtremdepth', 0.01], ['fxecho', 1], ['fxechofb', 0.01], ['fxechomix', 0.01], ['fxlp', 1]]) {
      p.get(name).setValueAtTime((voice[name] || 0) * scale, t);
    }
  }

  _route() {
    if (!this.n) return;
    const t = this.ctx.currentTime;
    const listen = this.sampleMode || this.monitor;
    if (this.system) {
      // Nothing goes to a cable here, so the context plays straight into the headphones — the
      // shortest path the browser has — and is pointed at no device at all when nobody listens.
      this.n.mainOut.gain.setTargetAtTime(listen ? 1 : 0, t, 0.02);
      const want = listen ? this.monitorId || '' : null;
      if (want !== this._sink) {
        this._sink = want;
        this.setOutput(want);
      }
      return;
    }
    // While a recorded sample loops, keep it out of the virtual cable — it is for the user's ears only.
    this.n.mainOut.gain.setTargetAtTime(this.sampleMode ? 0 : 1, t, 0.02);
    this.n.monOut.gain.setTargetAtTime(listen ? 1 : 0, t, 0.02);
  }

  /** Hold-to-compare: crossfade to the untouched microphone. */
  setBypass(on) {
    this.bypassed = on;
    if (!this.n?.wet) return; // no chain (module mode): the untouched microphone is the only path, and it stays open
    const t = this.ctx.currentTime;
    this.n.wet.gain.setTargetAtTime(on ? 0 : 1, t, 0.015);
    this.n.dry.gain.setTargetAtTime(on ? 1 : 0, t, 0.015);
  }

  // True once the new microphone is the one the graph hears; false when this call was let go (see `stale`).
  // `unparking`: unpark() asks, the only one that opens a microphone while parked.
  async openMic(state, unparking = false) {
    const c = this.ctx;
    if (!c || (this.parked && !unparking)) return false; // parked: unpark() opens it
    const token = ++this._micToken;
    // Stopped, parked or asked again while Windows was opening it: the answer belongs to nobody now.
    const stale = () => this.ctx !== c || token !== this._micToken;
    const constraints = (id) => ({
      audio: {
        deviceId: id ? { exact: id } : undefined,
        echoCancellation: false,
        autoGainControl: false,
        // In system mode the module's own neural denoiser does this for every program.
        noiseSuppression: state.g.ns > 0 && !this.system,
        channelCount: 1,
      },
    });
    let stream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints(state.inputId));
      } catch (err) {
        if (!state.inputId || stale()) throw err;
        stream = await navigator.mediaDevices.getUserMedia(constraints(null)); // saved mic is gone
      }
    } catch (err) {
      if (stale()) return false; // nobody waits for this one any more
      throw err;
    }
    // Let go at once, or the microphone stays lit with nothing reading it.
    if (stale()) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.micSrc?.disconnect();
    this.stream = stream;
    this.micSrc = this.ctx.createMediaStreamSource(stream);
    if (!this.sampleMode) this.micSrc.connect(this.n.inGain);
    return true;
  }

  /** Where the processed voice goes (the virtual cable). No device → silent sink, never the speakers. */
  async setOutput(deviceId) {
    if (!this.ctx) return;
    try {
      await this.ctx.setSinkId(deviceId == null ? { type: 'none' } : deviceId); // '' is the system default
    } catch {
      await this.ctx.setSinkId({ type: 'none' });
    }
  }

  async setMonitorDevice(deviceId) {
    try {
      await this.audio.setSinkId(deviceId || '');
    } catch {
      await this.audio.setSinkId('');
    }
  }

  async recordSample(seconds, onTick) {
    const rec = new MediaRecorder(this.stream);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    rec.start();
    for (let s = seconds; s > 0; s--) {
      onTick?.(s);
      await new Promise((r) => setTimeout(r, 1000));
    }
    rec.stop();
    await done;
    const data = await new Blob(chunks, { type: rec.mimeType }).arrayBuffer();
    this.sampleBuf = await this.ctx.decodeAudioData(data);
  }

  playSample() {
    if (!this.sampleBuf || !this.n) return;
    // The take through the window's own chain (AuraRender is missing): module mode builds it now, at the settings of the moment.
    if (!this.n.wet) {
      this._buildChain();
      this.apply(this.state, true);
    }
    this.micSrc?.disconnect();
    const s = this.ctx.createBufferSource();
    s.buffer = this.sampleBuf;
    s.loop = true;
    s.connect(this.n.inGain);
    s.start();
    this._sampleT0 = this.ctx.currentTime;
    this.sampleSrc = s;
    this._route();
    this._wake();
  }

  // A take needs no microphone: parked (the microphone would not come back), it wakes the graph to be heard at all.
  // stopSample puts it back to sleep.
  _wake() {
    if (this.parked || this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  // A buffer that is already processed (rendered by the module's own chain): straight to the
  // output, keeping the place in the loop when it replaces another one.
  playBuffer(buf) {
    if (!this.n) return;
    let offset = 0;
    if (this.sampleSrc) {
      offset = (this.ctx.currentTime - (this._sampleT0 || 0)) % this.sampleSrc.buffer.duration;
      this.sampleSrc.stop();
      this.sampleSrc.disconnect();
    } else {
      this.micSrc?.disconnect();
    }
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.connect(this.n.post);
    offset %= buf.duration;
    s.start(0, offset);
    this._sampleT0 = this.ctx.currentTime - offset;
    this.sampleSrc = s;
    this._route();
    this._wake();
  }

  stopSample() {
    if (!this.sampleSrc) return;
    this.sampleSrc.stop();
    this.sampleSrc.disconnect();
    this.sampleSrc = null;
    if (this.n) {
      this.micSrc?.connect(this.n.inGain);
      this._route();
      if (this.parked) this.ctx.suspend().catch(() => {}); // no microphone to go back to: asleep again, as park() left it
    }
  }

  _level(an) {
    an.getFloatTimeDomainData(this._time);
    let sum = 0;
    for (let i = 0; i < this._time.length; i++) sum += this._time[i] * this._time[i];
    return gainToDb(Math.sqrt(sum / this._time.length));
  }

  meters() {
    if (!this.n) return null;
    if (this.asleep) { // what the analysers still hold is from before: report the silence it really is
      this._freq.fill(0);
      return { in: gainToDb(0), out: gainToDb(0), reduction: 0, spectrum: this._freq };
    }
    this.n.anOut.getByteFrequencyData(this._freq);
    return {
      in: this._level(this.n.anIn),
      out: this._level(this.n.anOut),
      reduction: this.n.comp ? this.n.comp.reduction : 0, // no chain, no compressor: module mode
      spectrum: this._freq,
    };
  }
}
