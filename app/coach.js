/* aura.txt — the microphone coach.
 *
 * While the voice is on, it listens to the microphone and, when something is plainly wrong with how
 * the microphone is used, says so in one short line: one hint at a time, only after the problem has
 * lasted a while, gone again a few seconds after the problem is, and not back for a minute after.
 * The thresholds lean towards silence — a hint that is wrong once is a hint nobody reads again.
 *
 * It gets 10 ms frames from the audio thread (VoiceCoach in engine.js): level, peak, the energy under
 * ~60 Hz and in 100-300 Hz, all in dB. Nothing here touches the sound. Pure logic, so it runs in node
 * too: scripts/coach-test.js feeds it made-up frames.
 */
(function (root) {
  'use strict';

  const HINTS = {
    clip: { text: 'Микрофон перегружен — убавьте усиление' },
    quiet: { text: 'Вас тихо слышно — сядьте ближе или прибавьте усиление' },
    noise: { text: 'Вокруг шумно — включите шумоподавление', action: 'Включить' },
    plosive: { text: 'Вы дуете в микрофон — поверните его чуть в сторону' },
    far: { text: 'Похоже, вы далеко от микрофона — 5–10 см дают самый «радийный» звук' },
    echo: { text: 'В комнате эхо — ковёр, шторы или мягкая мебель рядом помогут', action: 'Включить «Эхо комнаты»' },
  };
  const ORDER = ['clip', 'quiet', 'noise', 'plosive', 'far', 'echo']; // the more urgent first

  // Counts are in 10 ms frames unless said otherwise.
  const T = {
    warmup: 500, // nothing in the first 5 s
    window: 1000, // levels, clipping and noise look at the last 10 s
    long: 3000, // plosives and the room, the last 30 s
    clipPeak: -0.5, // dBFS: a sample this close to full scale is a clipped one
    clipFrames: 8, // …this many of them within 10 s
    loudSpeech: -9, // median speech level, dBFS: driven into the ceiling
    quietSpeech: -44, // median speech level under this: quiet…
    quietClear: -40, // …and it has to come back above this to count as fixed
    minSpeech: 200, // 2 s of speech within the 10 s before its level is judged
    speechOver: 12, // a frame is speech when it is this far above the room…
    speechMin: -62, // …and above this absolute level
    noiseFloor: -50, // the room's level (10th percentile), dBFS, above which it is loud
    noiseSteady: 5, // and steady: the quieter 30 % of frames within this many dB
    plosiveLow: 5, // a frame where the energy under 60 Hz is within this of the whole: breath on the capsule
    plosiveLevel: -40, // …and loud enough to hear
    plosiveFrames: [2, 15], // a burst, 20-150 ms; longer is a steady rumble, not a "p"
    plosives: 3, // bursts within 30 s
    decayStart: 28, // a decay is measured from a peak this far above the room…
    decayDrop: 20, // …until it is this much lower
    decays: 8, // measurements needed before the room is judged
    echoMs: 170, // median time for those 20 dB: a dry close voice needs well under 100 ms
    farMs: 110, // some room…
    farBody: -14, // …and little body (100-300 Hz against the whole) in the voice: far from the microphone
    minFarSpeech: 500, // 5 s of speech before the body is judged
    on: { clip: 3, quiet: 30, noise: 50, plosive: 1, far: 50, echo: 50 }, // evaluations (100 ms each) the problem has to hold
    off: 40, // 4 s without the problem hides the hint…
    minShow: 600, // …but not before it has been up 6 s
    cooldown: 6000, // and the same hint does not come back within 60 s
  };

  const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const median = (xs) => {
    const s = Float64Array.from(xs).sort();
    return s.length ? pct(s, 0.5) : NaN;
  };

  function create() {
    const L = T.long;
    const rms = new Float32Array(L), peak = new Float32Array(L), low = new Float32Array(L), body = new Float32Array(L);
    let n = 0; // frames seen
    let floor = -100;
    let clips = []; // frame numbers of clipped frames (and module readings)
    let bursts = []; // frame numbers of plosive bursts
    let decays = []; // [frame number, ms]
    let run = 0; // current run of low-dominated frames
    let track = null; // a decay being measured: { start, t, min }
    let state = {};
    const snoozed = {};
    let last = {}; // the measures of the latest evaluation, for tests and debugging

    function reset() {
      n = 0;
      floor = -100;
      clips = [];
      bursts = [];
      decays = [];
      run = 0;
      track = null;
      state = {};
      for (const id of ORDER) state[id] = { hold: 0, miss: 0, active: false, since: 0, until: 0 };
      last = {};
    }
    reset();

    const at = (i) => (i % L + L) % L;

    function frame(r, p, lo, b) {
      if (!(r > -200)) r = -200; // silence and NaN alike
      const i = at(n);
      rms[i] = r;
      peak[i] = p;
      low[i] = lo;
      body[i] = b;
      if (p >= T.clipPeak) clips.push(n);
      // Plosives: short bursts carried by the band under 60 Hz, which a voice itself hardly reaches.
      if (lo >= r - T.plosiveLow && r >= T.plosiveLevel && r >= floor + 20) run++;
      else {
        if (run >= T.plosiveFrames[0] && run <= T.plosiveFrames[1]) bursts.push(n);
        run = 0;
      }
      // Room: how long the end of a sound takes to fall by 20 dB. A new sound or a too long wait ends the try.
      if (n >= 6) {
        const prev = rms[at(n - 1)];
        if (track) {
          track.t++;
          if (r > track.min + 4 || track.t > 80) track = null;
          else {
            track.min = Math.min(track.min, r);
            if (r <= track.start - T.decayDrop) {
              decays.push([n, track.t * 10]);
              track = null;
            }
          }
        } else if (prev >= floor + T.decayStart && r < prev) { // falling from a local top
          let top = true;
          for (let k = 2; k <= 5; k++) if (rms[at(n - k)] > prev) top = false;
          if (top) {
            track = { start: prev, t: 1, min: r };
            if (r <= prev - T.decayDrop) {
              decays.push([n, 10]);
              track = null;
            }
          }
        }
      }
      n++;
    }

    // `frames`: 4 numbers per frame, as VoiceCoach sends them.
    function push(frames) {
      for (let k = 0; k + 3 < frames.length; k += 4) frame(frames[k], frames[k + 1], frames[k + 2], frames[k + 3]);
    }

    // A peak reading of the raw microphone from the module (with it, the window hears the processed voice).
    function modulePeak(db) {
      if (db >= T.clipPeak) clips.push(n);
    }

    function measure(ctx) {
      const w = Math.min(n, T.window);
      const recent = new Float32Array(w);
      for (let k = 0; k < w; k++) recent[k] = rms[at(n - 1 - k)];
      recent.sort();
      floor = w ? pct(recent, 0.1) : -100;
      const steady = w ? pct(recent, 0.3) - pct(recent, 0.05) : 99;
      const speechAt = Math.max(floor + T.speechOver, T.speechMin);
      const speech = [];
      for (let k = 0; k < w; k++) if (rms[at(n - 1 - k)] > speechAt) speech.push(rms[at(n - 1 - k)]);
      const shares = [];
      for (let k = 0; k < Math.min(n, L); k++) {
        const r = rms[at(n - 1 - k)];
        if (r > speechAt) shares.push(body[at(n - 1 - k)] - r);
      }
      clips = clips.filter((f) => f > n - T.window);
      bursts = bursts.filter((f) => f > n - L);
      decays = decays.filter(([f]) => f > n - L);
      const level = speech.length ? median(speech) : NaN;
      const decay = decays.length >= T.decays ? median(decays.map(([, ms]) => ms)) : NaN;
      const bodyShare = shares.length >= T.minFarSpeech ? median(shares) : NaN;
      last = { floor, steady, level, speech: speech.length, clips: clips.length, bursts: bursts.length, decay, decays: decays.length, body: bodyShare };

      const judged = speech.length >= T.minSpeech;
      const has = {};
      has.clip = clips.length >= T.clipFrames || (judged && level > T.loudSpeech);
      has.quiet = !has.clip && judged && level < (state.quiet.active ? T.quietClear : T.quietSpeech);
      has.noise = !(ctx.ns > 0) && floor > T.noiseFloor && steady < T.noiseSteady;
      has.plosive = bursts.length >= T.plosives;
      has.far = decay >= T.farMs && bodyShare < T.farBody;
      has.echo = !has.far && decay >= T.echoMs;
      return has;
    }

    // Once per batch of frames. `ctx`: { ns, dereverb, off: { id: true } } — the current settings and
    // the hints switched off for good. Returns the hint to show, or null.
    function update(ctx = {}) {
      const has = measure(ctx);
      for (const id of ORDER) {
        const s = state[id];
        if (has[id]) {
          s.hold++;
          s.miss = 0;
          if (!s.active && s.hold >= T.on[id] && n >= T.warmup && n >= s.until) {
            s.active = true;
            s.since = n;
          }
        } else {
          s.hold = 0;
          s.miss++;
          if (s.active && s.miss >= T.off && n - s.since >= T.minShow) {
            s.active = false;
            s.until = n + T.cooldown;
          }
        }
      }
      const off = ctx.off || {};
      const id = ORDER.find((h) => state[h].active && !off[h] && !(snoozed[h] > n));
      if (!id) return null;
      const hint = HINTS[id];
      const action = id === 'noise' ? hint.action : id === 'echo' && !(ctx.dereverb > 0) ? hint.action : null;
      return { id, text: hint.text, action };
    }

    // Hide one hint for a while (the × button).
    function snooze(id, seconds) {
      snoozed[id] = n + seconds * 100;
    }

    return { push, frame, modulePeak, update, snooze, reset, get measures() { return last; }, get frames() { return n; } };
  }

  const api = { create, HINTS, ORDER, T };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AuraCoach = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
