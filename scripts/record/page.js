// DEV ONLY — the preload of the recording window (npx electron . --record=<folder>, see scripts/record/main.js).
// Not packaged: only the files listed in "files" in package.json go into the installer.
//
// Instead of preload.js. The page gets no IPC at all: everything it would ask the main process for — the module,
// sounds on disk, the catalogue, the hub, updates — is answered here with made-up data, and the microphone, the
// device list and every audio output are replaced too. So a recording run cannot open the real microphone, play a
// sound, touch the module's settings, the disk, the registry or the network, whatever the page does.
const { contextBridge } = require('electron');

const scene = (process.argv.find((a) => a.startsWith('--aura-record=')) || '').slice('--aura-record='.length) || 'hero';

contextBridge.executeInMainWorld({ func: setup, args: [scene] });

// Runs in the page's own world, before app.js. Self-contained: it is passed over as source text.
function setup(scene) {
  // ───── Made-up data ─────
  const PADS = [
    ['Аплодисменты', 'F7'], ['Барабанная дробь'], ['Сверчки'], ['Фанфары'], ['Смех зала'],
    ['Ба-дум-тсс'], ['Удивлённое «о-о»'], ['Звонок'], ['Победа'], ['Ветер в поле', 'F8'],
  ].map(([name, key], i) => ({ id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}.wav`, name, ...(key ? { key } : {}) }));
  const CATALOG = [
    ['Аплодисменты в зале', 4, 18400], ['Барабанная дробь', 3, 12900], ['Тишина и сверчки', 5, 9700], ['Фанфары победителю', 4, 8800],
    ['Смех за кадром', 3, 7600], ['Ба-дум-тсс', 2, 7100], ['Удивлённое «о-о-о»', 2, 5400], ['Звонок на урок', 3, 4900],
    ['Свист судьи', 1, 3800], ['Кассовый аппарат', 2, 3300], ['Тревожная музыка', 6, 2700], ['Хлопок двери', 1, 2100],
  ].map(([title, duration, likes], i) => ({ id: 9000 + i, file: 9000 + i, ext: 'mp3', title, duration, likes, explicit: false, loud: false }));
  const INPUTS = [['audioinput', 'Микрофон (USB)'], ['audioinput', 'Микрофон гарнитуры']];
  const OUTPUTS = [['audiooutput', 'Наушники (USB)'], ['audiooutput', 'Динамики']];
  const CAPTURE = [
    { guid: '{0a0a0a0a-1111-4111-8111-000000000001}', name: 'Микрофон — USB', current: true },
    { guid: '{0a0a0a0a-1111-4111-8111-000000000002}', name: 'Микрофон гарнитуры — USB', current: false },
  ];

  // What a person who has used Aura for a while would have: the module in the microphone, the voice on.
  const seed = {
    on: true, onboarded: true, tuned: true, preset: 'studio', eqTab: 'simple', autoUpdate: false, party: false,
    pads: PADS, clipGain: 70, fx: 'none', mic: 'none', inputId: 'rec-in-0', monitorId: '', outputId: '',
  };
  try {
    localStorage.clear();
    localStorage.setItem('aura.state.v1', JSON.stringify(seed));
  } catch {}

  // ───── Audio: nothing reaches a device ─────
  // Every context plays into no device at all; media elements never start. The window itself is muted too (main.js).
  const NONE = { type: 'none' };
  const RealAudioContext = window.AudioContext;
  class SilentAudioContext extends RealAudioContext {
    constructor(options = {}) {
      super({ ...options, sinkId: NONE });
    }
    setSinkId() {
      return super.setSinkId(NONE);
    }
  }
  window.AudioContext = SilentAudioContext;
  window.webkitAudioContext = SilentAudioContext;
  HTMLMediaElement.prototype.play = function () {
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.setSinkId = function () {
    return Promise.resolve();
  };

  // ───── A made-up voice for the microphone ─────
  // Phrases with pauses between them, syllables at about four a second; the same envelope drives the module's meters.
  const SR = 48000;
  const PERIOD = 12; // seconds, then it repeats
  const PHRASES = [[0.15, 1.9], [2.55, 1.35], [4.4, 2.5], [7.35, 1.15], [9.0, 2.3]];
  let s = 0x9e3779b9;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const syllables = PHRASES.map(([at, len]) => {
    const list = [];
    for (let x = at; x < at + len - 0.08; ) {
      const d = 0.16 + rnd() * 0.12;
      list.push({ at: x, d: Math.min(d, at + len - x), loud: 0.6 + rnd() * 0.4, vowel: Math.floor(rnd() * 4) });
      x += d;
    }
    return list;
  });
  const ramp = (x, a) => Math.max(0, Math.min(1, x / a));
  function voiceAt(t) {
    t = ((t % PERIOD) + PERIOD) % PERIOD;
    for (let p = 0; p < PHRASES.length; p++) {
      const [at, len] = PHRASES[p];
      if (t < at || t >= at + len) continue;
      const shape = Math.min(ramp(t - at, 0.05), ramp(at + len - t, 0.12));
      for (const syl of syllables[p]) {
        if (t < syl.at || t >= syl.at + syl.d) continue;
        const u = (t - syl.at) / syl.d;
        const arc = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.6);
        return { env: shape * syl.loud * (0.35 + 0.65 * arc), vowel: syl.vowel, u, phrase: (t - at) / len };
      }
      return { env: shape * 0.3, vowel: 0, u: 0, phrase: (t - at) / len };
    }
    return { env: 0, vowel: 0, u: 0, phrase: 0 };
  }
  const VOWELS = [[730, 1150], [520, 880], [460, 1850], [320, 2150]]; // а, о, э, и — first two formants
  function speechBuffer(ctx) {
    const n = SR * PERIOD;
    const buf = ctx.createBuffer(1, n, SR);
    const out = buf.getChannelData(0);
    const H = 28;
    const w = new Float32Array(H + 1);
    let phase = 0;
    let hiss = 0;
    const gauss = (f, c, bw) => Math.exp(-((f - c) * (f - c)) / (2 * bw * bw));
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const v = voiceAt(t);
      if (i % 240 === 0) {
        // every 5 ms: the pitch and the vowel's colour
        const f0 = 128 * (1 + 0.1 * Math.sin(2 * Math.PI * 0.35 * t) - 0.08 * v.phrase + 0.05 * Math.sin(Math.PI * v.u));
        w.f0 = f0;
        const [f1, f2] = VOWELS[v.vowel];
        for (let h = 1; h <= H; h++) {
          const f = h * f0;
          w[h] = f > 9000 ? 0 : (gauss(f, f1, 110) + 0.7 * gauss(f, f2, 150) + 0.3 * gauss(f, 2700, 260) + 0.06) / Math.pow(h, 0.5);
        }
      }
      phase += (2 * Math.PI * w.f0) / SR;
      if (phase > 2 * Math.PI * 1000) phase -= 2 * Math.PI * 1000;
      let x = 0;
      if (v.env > 0) for (let h = 1; h <= H; h++) if (w[h]) x += w[h] * Math.sin(h * phase);
      // a consonant at the start of a syllable: a short burst of hiss
      const noise = rnd() * 2 - 1;
      const edge = v.env > 0 && v.u < 0.12 ? 1 - v.u / 0.12 : 0;
      hiss = noise - hiss * 0.6;
      out[i] = 0.11 * v.env * x + 0.05 * edge * v.env * hiss + 0.0006 * noise;
    }
    return buf;
  }

  // A sound for a pad: a few seconds of something, different for each one. Returned as a WAV file, like the disk would.
  function padWav(index) {
    let k = 0x1234567 + index * 7919;
    const r = () => ((k = (Math.imul(k, 1103515245) + 12345) >>> 0) / 4294967296);
    const seconds = 1.6 + (index % 4) * 0.4;
    const n = Math.round(SR * seconds);
    const pcm = new Int16Array(n);
    const base = 180 + (index * 67) % 420;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.02) * Math.exp(-t * (0.8 + (index % 3) * 0.5));
      const pulse = 0.6 + 0.4 * Math.sin(2 * Math.PI * (3 + (index % 5)) * t);
      const tone = Math.sin(2 * Math.PI * base * t) + 0.5 * Math.sin(2 * Math.PI * base * 1.5 * t) + 0.25 * Math.sin(2 * Math.PI * base * 2 * t);
      const x = env * pulse * (0.55 * tone + 0.45 * (r() * 2 - 1));
      pcm[i] = Math.max(-32767, Math.min(32767, Math.round(x * 12000)));
    }
    const bytes = new Uint8Array(44 + n * 2);
    const dv = new DataView(bytes.buffer);
    const str = (o, text) => [...text].forEach((c, j) => dv.setUint8(o + j, c.charCodeAt(0)));
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
    bytes.set(new Uint8Array(pcm.buffer), 44);
    return bytes;
  }

  // The microphone: the voice above, plus the sounds of pads the module mixes in (writeClip), like the real one does.
  let mic = null;
  function microphone() {
    if (mic) return mic;
    const ctx = new SilentAudioContext({ sampleRate: SR });
    const dest = ctx.createMediaStreamDestination();
    const voice = ctx.createBufferSource();
    voice.buffer = speechBuffer(ctx);
    voice.loop = true;
    voice.connect(dest);
    const start = ctx.currentTime + 0.05;
    voice.start(start);
    mic = { ctx, dest, start, clips: [] };
    return mic;
  }
  function micStream() {
    const m = microphone();
    if (m.ctx.state !== 'running') m.ctx.resume().catch(() => {});
    return new MediaStream(m.dest.stream.getAudioTracks().map((t) => t.clone()));
  }
  function mixClip(samples, gain) {
    const m = microphone();
    const buf = m.ctx.createBuffer(1, samples.length, SR);
    buf.copyToChannel(samples, 0);
    const src = m.ctx.createBufferSource();
    src.buffer = buf;
    const g = m.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(m.dest);
    src.start();
    // its loudness over time, for the meters: 50 ms steps
    const step = SR / 20;
    const env = [];
    for (let i = 0; i < samples.length; i += step) {
      let peak = 0;
      for (let j = i; j < Math.min(samples.length, i + step); j++) peak = Math.max(peak, Math.abs(samples[j]));
      env.push(peak * gain);
    }
    m.clips.push({ at: m.ctx.currentTime, env });
  }

  // The module's meters, as status.txt would give them: before the chain, after it, the compressor, loudness.
  let lufs = -40;
  function levels() {
    const m = microphone();
    const now = m.ctx.currentTime;
    const v = voiceAt(now - m.start);
    let clip = 0;
    m.clips = m.clips.filter((c) => now - c.at < c.env.length / 20 + 0.1);
    for (const c of m.clips) clip = Math.max(clip, c.env[Math.floor((now - c.at) * 20)] || 0);
    const raw = 0.0012 + 0.2 * v.env + 0.5 * clip;
    const input = 20 * Math.log10(raw);
    const loud = v.env > 0.05 || clip > 0.02;
    const output = loud ? -11 + (input + 14) * 0.45 : -72;
    const gr = loud ? -Math.max(0, Math.min(9, (input + 28) * 0.4)) : 0;
    lufs += ((loud ? -17.5 + (input + 16) * 0.15 : -45) - lufs) * (loud ? 0.12 : 0.03);
    return { in: input, out: output, gr, lufs, voice: loud ? 1 : 0, deep: 0, engine: 0 };
  }

  // ───── The device list and the microphone ─────
  const list = [...INPUTS, ...OUTPUTS].map(([kind, label], i) => ({ kind, label, deviceId: `rec-${kind === 'audioinput' ? 'in' : 'out'}-${i}`, groupId: `rec-group-${i}`, toJSON() { return this; } }));
  const media = navigator.mediaDevices;
  const fakes = {
    getUserMedia: async (constraints) => {
      if (!constraints?.audio || constraints.video) throw new DOMException('Нет такого устройства', 'NotFoundError');
      return micStream();
    },
    enumerateDevices: async () => list.map((d) => ({ ...d })),
    getDisplayMedia: async () => {
      throw new DOMException('Недоступно при записи', 'NotAllowedError');
    },
  };
  for (const [name, fn] of Object.entries(fakes)) {
    try {
      Object.defineProperty(MediaDevices.prototype, name, { value: fn, configurable: true, writable: true });
      Object.defineProperty(media, name, { value: fn, configurable: true, writable: true });
    } catch {}
  }

  // ───── The main process, as the page sees it (preload.js) ─────
  const no = () => {};
  const yes = (v) => () => Promise.resolve(v);
  const sys = {
    status: yes({ available: true, installed: true, alive: true, visible: true, detached: false, outdated: false }),
    levels: () => Promise.resolve(levels()),
    resetDeep: yes(true),
    addSounds: yes([]),
    readSound: (id) => {
      const i = PADS.findIndex((p) => p.id === id);
      return Promise.resolve(i < 0 ? null : padWav(i));
    },
    importClownfish: yes(null),
    removeSound: yes(true),
    writeClip: (samples) => {
      if (samples instanceof Float32Array) mixClip(samples, (JSON.parse(localStorage.getItem('aura.state.v1') || '{}').clipGain ?? 70) / 100);
      return Promise.resolve(true);
    },
    catalog: (q) => Promise.resolve(q?.offset ? { total: CATALOG.length, items: [] } : { total: CATALOG.length, items: CATALOG.map((c) => ({ ...c })) }),
    catalogSound: yes(null),
    catalogAdd: yes(null),
    openCatalogSite: yes(undefined),
    coreInfo: yes({ online: false, installed: false, quitHere: false }),
    coreGo: yes(undefined),
    quit: yes(true),
    exportPreset: yes(false),
    aiStatus: yes({ encoder: false, megabytes: 378, downloading: null, converting: null, live: null, voices: [], base: { present: false, megabytes: 111, downloading: null, speakers: 109 } }),
    aiDownload: yes(false),
    aiAdd: yes(null),
    aiRemove: yes(false),
    aiConvert: yes({ error: 'Недоступно при записи.' }),
    aiBase: yes(false),
    aiLive: (on) => Promise.resolve(on ? { error: 'Недоступно при записи.' } : { ok: true }),
    aiLiveSet: yes(true),
    partyOpen: yes({ error: 'Недоступно при записи.' }),
    partyClose: yes(true),
    partyState: yes({ open: false }),
    partyForget: yes(true),
    partyDiscordMode: (on, where, cable) => Promise.resolve({ available: false, on: !!on, where: where === 'browser' ? 'browser' : 'window', cable: !!cable, site: false, found: false, hearing: false }),
    partyDiscordState: yes({ available: false, on: false, where: 'window', cable: false, site: false, found: false, hearing: false }),
    onPartyCablePcm: no,
    openCableSite: yes(undefined),
    partyBeep: yes(true),
    partyMix: no,
    partyApps: yes(null),
    partyCapture: yes(false),
    partyCaptureStop: yes(true),
    onPartyPcm: no,
    partyHost: yes({ error: 'Недоступно при записи.' }),
    partyJoin: yes({ error: 'Недоступно при записи.' }),
    partyAnswer: yes(false),
    partyKick: yes(undefined),
    partySignal: no,
    partyAudio: no,
    partyCheck: yes({ directory: false, ms: 0, symmetric: false, stun: 0, stunAll: 4 }),
    partyLeave: yes(true),
    onParty: no,
    getAutostart: yes(false),
    setAutostart: yes(false),
    checkUpdate: yes(null),
    installUpdate: yes(false),
    saveTake: yes(true),
    loadTake: yes(null),
    renderAvailable: yes(false),
    renderSample: yes(null),
    renderBegin: yes(null),
    renderChunk: yes(false),
    renderFinish: yes({ ok: false }),
    importPreset: yes(null),
    write: yes(true), // the module's settings: written nowhere
    setup: yes({ ok: false, cancelled: true, lines: [] }),
    captureDevices: () => Promise.resolve(CAPTURE.map((d) => ({ ...d }))),
    setHotkeys: yes([]),
    report: no,
    onCommand: no,
    hubSettings: no,
    onHubCommand: no,
    hubResult: no,
    hubState: no,
    hubTheme: yes(null),
    onHubTheme: no,
  };
  Object.defineProperty(window, 'auraSystem', { value: Object.freeze(sys), configurable: false, writable: false });

  // ───── The pointer ─────
  // Drawn into the page: the usual Windows arrow, following the mouse events the recorder sends, a little smaller
  // while the button is down. It never takes events itself.
  const SVG = 'http://www.w3.org/2000/svg';
  const pointer = document.createElementNS(SVG, 'svg');
  pointer.setAttribute('width', '24');
  pointer.setAttribute('height', '30');
  pointer.setAttribute('viewBox', '-1 -1 16 22');
  pointer.setAttribute('aria-hidden', 'true');
  const arrow = document.createElementNS(SVG, 'path');
  arrow.setAttribute('d', 'M0,0 L0,17 L4.1,13.1 L7,19.6 L9.8,18.4 L6.9,12 L12.4,12 Z');
  arrow.setAttribute('fill', '#fff');
  arrow.setAttribute('stroke', '#000');
  arrow.setAttribute('stroke-width', '1.1');
  arrow.setAttribute('stroke-linejoin', 'round');
  pointer.append(arrow);
  Object.assign(pointer.style, {
    position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', overflow: 'visible',
    transformOrigin: '1.5px 1.5px', filter: 'drop-shadow(0 1.5px 2px rgba(0, 0, 0, 0.45))', visibility: 'hidden',
  });
  let at = [0, 0];
  let down = false;
  const place = () => {
    pointer.style.transform = `translate(${at[0] - 1.5}px, ${at[1] - 1.5}px) scale(${down ? 0.86 : 1})`;
  };
  const follow = (e) => {
    at = [e.clientX, e.clientY];
    if (e.type === 'mousedown') down = true;
    if (e.type === 'mouseup') down = false;
    pointer.style.visibility = 'visible';
    place();
  };
  for (const type of ['mousemove', 'mousedown', 'mouseup']) addEventListener(type, follow, true);
  addEventListener('DOMContentLoaded', () => document.documentElement.append(pointer));

  // For the recorder: is the page ready, and where things are.
  window.__auraRecord = {
    scene,
    ready: () => !document.getElementById('intro') && document.body.classList.contains('on'),
    rect(selector) {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
  };
}
