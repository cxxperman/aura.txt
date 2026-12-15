const $ = (s) => document.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const TEST = new URLSearchParams(location.search).has('test');
const PROBE = new URLSearchParams(location.search).has('probe');
const DATA = new URLSearchParams(location.search).get('data'); // dev only: worst-case fixtures, see dev-fixtures.js
const LAUNCHED_HIDDEN = new URLSearchParams(location.search).has('hidden'); // started with Windows, straight into the tray
// Windows 11 draws Mica behind the window: the page leaves its own background off (see «Windows 11» in style.css)
if (new URLSearchParams(location.search).has('mica')) document.documentElement.classList.add('mica');
let fixture = null;
// Calm: the system's reduced motion (Windows «Эффекты анимации», read live) or core.txt's «less motion»
// (data-reduced-motion from the hub theme). aura.txt has no switch of its own.
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => motionQuery.matches || document.documentElement.hasAttribute('data-reduced-motion');
// The view (sfera/view.js) draws the frame; app.js tells it what happened. Before the first render.
AuraView.init({ calm, onEnhance: (v) => setEnhance(v), onSheetOpened: () => queueEq() });
AuraView.visible(!LAUNCHED_HIDDEN); // = windowVisible's first value

const PARAMS = [
  // `short` is the band's name above its knob in the equalizer; the full name shows in the head on hover.
  // Processing: everything about the voice that is not its frequency balance.
  { id: 'density', name: 'Плотность', short: 'Плотность', hint: 'Компрессор: тихое громче, громкое тише — ровный «дикторский» голос' },
  { id: 'excite', name: 'Блеск', short: 'Блеск', hint: 'Добавляет гармоники поверх голоса: звучит чётче и «дороже» даже в маленьких колонках' },
  { id: 'multiband', name: 'Вещание', short: 'Вещание', hint: 'Сжимает низ, середину и верх по отдельности: бас не плавает от расстояния до микрофона, верх не режет' },
  { id: 'sat', name: 'Сочность', short: 'Сочность', hint: 'Гармоники от баса: голос кажется гуще даже в телефоне и ноутбуке, где сам бас не слышен' },
  { id: 'deess', name: 'Мягкие «с» и «ш»', short: 'Свист', hint: 'Приглушает резкие свистящие' },
  { id: 'space', name: 'Комната', short: 'Комната', hint: 'Лёгкая реверберация вокруг голоса' },
  { id: 'width', name: 'Объём', short: 'Объём', hint: 'Ширина в стерео. В звонках не слышна: там микрофон сводят в моно' },
  { id: 'pitch', name: 'Тон голоса', short: 'Тон', hint: 'Ниже или выше, в полутонах', min: -12, max: 12, format: (v) => (v > 0 ? `+${v}` : String(v)) },
  // These describe your room and your microphone technique, not a character, so presets leave them alone.
  { id: 'clean', name: 'Тишина в паузах', short: 'Паузы', hint: 'Глушит фон, пока вы молчите', global: true },
  { id: 'ns', name: 'Шумоподавление', short: 'Шум', hint: 'Нейросеть: до 60 чистит фон, выше — глушит всё, кроме голоса', global: true },
  { id: 'pop', name: 'Антихлопок', short: 'Хлопки', hint: 'Смягчает удары «п» и «б» в микрофон', global: true },
  { id: 'dereverb', name: 'Эхо комнаты', short: 'Эхо', hint: 'Убирает гулкость помещения', global: true },
];
// The frequency equalizer: real bands in decibels — the one place the tone of the voice is set.
// Presets move these bands; moving one by hand makes the preset «Свой».
const dbFormat = (v) => (v > 0 ? `+${v} дБ` : v < 0 ? `−${-v} дБ` : '0 дБ');
const FREQS = [
  { id: 'f100', f: 100, q: 0, name: 'Бас · 100 Гц', short: 'Бас', hint: 'Глубина и «радийный» низ. Вверх — голос басистее и крупнее' },
  { id: 'f200', f: 200, q: 1, name: 'Тело · 200 Гц', short: 'Тело', hint: 'Плотность и грудной тон. Слишком много — бубнит' },
  { id: 'f400', f: 400, q: 1.2, name: 'Коробка · 400 Гц', short: 'Коробка', hint: 'Обычно убавляют: уходит «картонный», комнатный призвук' },
  { id: 'f800', f: 800, q: 1.2, name: 'Нос · 800 Гц', short: 'Нос', hint: 'Гнусавость. Чуть убавить — голос чище' },
  { id: 'f1600', f: 1600, q: 1, name: 'Середина · 1,6 кГц', short: 'Середина', hint: 'Выводит голос вперёд; много — звучит как телефон' },
  { id: 'f3200', f: 3200, q: 1, name: 'Разборчивость · 3,2 кГц', short: 'Чёткость', hint: 'Чёткость согласных, слова читаются сквозь игру и музыку' },
  { id: 'f6000', f: 6000, q: 1.2, name: 'Яркость · 6 кГц', short: 'Яркость', hint: 'Блеск и резкость «с». Убавьте, если режет ухо' },
  { id: 'f11000', f: 11000, q: 0, name: 'Воздух · 11 кГц', short: 'Воздух', hint: 'Дорогой «студийный» верх и дыхание' },
].map((p) => ({ ...p, eq: true, min: -12, max: 12, format: dbFormat }));
PARAMS.push(...FREQS);
// Bass and treble: the two-knob tone control, for those who want nothing more. Each knob moves a
// few of the frequency bands together, so the two views always agree.
const TONE = [
  { id: 'bass', name: 'Бас', short: 'Бас', hint: 'Весь низ голоса: вверх — глубже и крупнее, вниз — легче' },
  { id: 'treble', name: 'Верх', short: 'Верх', hint: 'Вся яркость и чёткость: вверх — звонче, вниз — мягче' },
].map((p) => ({ ...p, tone: true, min: -12, max: 12, format: dbFormat }));
PARAMS.push(...TONE);

// A preset is a frequency curve (the eight bands, dB) plus processing. Bands left out are flat.
const PRESETS = {
  // Built by auto-setup from the user's own voice (state.autoPreset): the one meant to be used.
  auto: { name: 'Под вас', hue: 262, desc: 'Собран по вашему голосу', v: null, eq: null },
  // Close and natural: a little body, the box taken out, light control. Nothing calls attention to itself.
  studio: { name: 'Подкаст', hue: 212, desc: 'Близко и естественно', v: { density: 55, multiband: 40, sat: 25, excite: 15, deess: 55, space: 0, width: 0, pitch: 0 }, eq: { f100: 3, f400: -3, f3200: 2, f11000: 2 } },
  // The FM announcer: big lows, scooped lower middle, bright top, held firmly in place.
  radio: { name: 'Эфир', hue: 28, desc: 'Как диктор на радио', v: { density: 78, multiband: 80, sat: 50, excite: 35, deess: 65, space: 0, width: 0, pitch: 0 }, eq: { f100: 5, f200: 2, f400: -4, f800: -2, f3200: 3, f6000: 2, f11000: 4 } },
  // Cuts through game sound and music: lean lows, a lot of presence, dense.
  crystal: { name: 'Стрим', hue: 176, desc: 'Пробивается сквозь игру и музыку', v: { density: 80, multiband: 60, sat: 20, excite: 40, deess: 70, space: 0, width: 0, pitch: 0 }, eq: { f100: 2, f400: -3, f1600: 1, f3200: 5, f6000: 3, f11000: 3 } },
  // Late-night voice-over: deep and soft, the top rounded off, thick with low harmonics.
  velvet: { name: 'Бархат', hue: 278, desc: 'Глубоко и мягко, для ночного эфира', v: { density: 65, multiband: 55, sat: 70, excite: 10, deess: 70, space: 0, width: 0, pitch: 0 }, eq: { f100: 6, f200: 3, f400: -4, f3200: -1, f6000: -2, f11000: 2 } },
  // The trailer: large, squeezed hard, with a room around it.
  cinema: { name: 'Кино', hue: 348, desc: 'Большой голос, как в трейлере', v: { density: 85, multiband: 70, sat: 60, excite: 25, deess: 60, space: 18, width: 40, pitch: 0 }, eq: { f100: 6, f200: 2, f400: -3, f3200: 3, f11000: 4 } },
  // Almost untouched: for calls where the voice should simply be clear.
  whisper: { name: 'Чистый', hue: 140, desc: 'Почти без обработки — просто чисто', v: { density: 35, multiband: 20, sat: 0, excite: 10, deess: 50, space: 0, width: 0, pitch: 0 }, eq: { f100: 1, f400: -2, f3200: 2, f11000: 1 } },
  custom: { name: 'Свой', hue: 44, desc: 'Собран вашими руками', v: null, eq: null }, // whatever the user last dialled in by hand
};
// The moons around the orb, in this order; «Под вас» last, as in the concept. PRESETS keeps its own order (tray, hub).
const MOON_ORDER = ['studio', 'radio', 'crystal', 'velvet', 'cinema', 'whisper', 'custom', 'auto'];

// Microphone profiles: a corrective EQ for the capsule, applied before everything else.
// Almost nobody publishes measured EQ for these microphones, so these are starting points built
// from what reviews and measurements say about each one's response (thin lows, a presence peak,
// boxiness); the measured profile that «Автонастройка» builds from your own voice is the exact one.
// A band is [frequency Hz, gain dB, Q]; Q 0 = a shelf.
const MIC_PROFILES = [
  { id: 'quadcast', name: 'HyperX QuadCast / QuadCast S', match: /quadcast/i, hp: 80, bands: [[120, 2.5, 0], [300, -1.5, 1], [1000, 1, 1.2], [7000, -1.5, 2]] },
  { id: 'solocast', name: 'HyperX SoloCast / DuoCast', match: /solocast|duocast/i, hp: 90, bands: [[130, 2, 0], [300, -2, 1], [3200, 1.5, 0.9], [7000, -1, 2]] },
  { id: 'yeti', name: 'Blue Yeti / Yeti X / Snowball', match: /yeti|snowball|blue micro/i, hp: 100, bands: [[350, -2.5, 1], [3500, 1.5, 1], [7500, -2, 2]] },
  { id: 'at2020', name: 'Audio-Technica AT2020', match: /at2020|at2040|audio-technica/i, hp: 80, bands: [[150, 2.5, 0], [300, -1.5, 1], [6000, -3, 1.2]] },
  { id: 'am8', name: 'Fifine AM8 / K688', match: /am8|k688/i, hp: 90, bands: [[500, -2.5, 1.2], [3000, 1.5, 0.9], [8000, 3, 0]] },
  { id: 'fifine', name: 'Fifine K669 / A6 и похожие', match: /fifine|k669|a6v|ampligame/i, hp: 90, bands: [[300, -2.5, 1], [3200, 1.5, 0.9], [7000, -1, 2]] },
  { id: 'podmic', name: 'Rode PodMic / PodMic USB', match: /podmic/i, hp: 70, bands: [[130, 2.5, 0], [320, -2, 1], [6000, -1.5, 1], [11000, 3, 0]] },
  { id: 'ntusb', name: 'Rode NT-USB / NT-USB Mini', match: /nt-?usb|rode/i, hp: 85, bands: [[300, -2, 1], [3200, 1, 0.9], [8000, -1.5, 2]] },
  { id: 'sm7b', name: 'Shure SM7B / MV7', match: /sm7|mv7|shure/i, hp: 80, bands: [[350, -2, 1], [3500, 2.5, 0.8], [10000, 3, 0]] },
  { id: 'wave3', name: 'Elgato Wave:1 / Wave:3', match: /wave:?\s?[13]|elgato/i, hp: 80, bands: [[130, 3, 0], [300, -1.5, 1], [3200, 1.5, 0.9]] },
  { id: 'seiren', name: 'Razer Seiren Mini / X', match: /seiren/i, hp: 90, bands: [[130, 2, 0], [300, -2, 1], [3200, 1.5, 0.9], [7500, -1, 2]] },
  { id: 'q2u', name: 'Samson Q2U / динамический USB', match: /q2u|samson|atr2100/i, hp: 80, bands: [[350, -2, 1], [3500, 2.5, 0.8], [10000, 3, 0]] },
  { id: 'maono', name: 'Maono', match: /maono/i, hp: 90, bands: [[300, -2.5, 1], [3200, 1.5, 0.9], [7000, -1, 2]] },
  { id: 'headset', name: 'Гарнитура (Cloud, Arctis, G Pro, Kraken)', match: /headset|гарнитур|cloud|arctis|g pro|g\d{3}\b|kraken|blackshark|hs\d{2}|void|virtuoso/i, hp: 110, bands: [[250, -3, 1], [600, -2, 1.4], [3000, 3, 0.9], [6500, 4, 0]] },
  { id: 'builtin', name: 'Встроенный в ноутбук или веб-камеру', match: /realtek|array|webcam|веб-кам|встроен|internal|c9\d\d|brio/i, hp: 120, bands: [[400, -3, 1], [3000, 2, 0.9], [7000, 2, 0]] },
  { id: 'condenser', name: 'Конденсаторный USB (общий)', hp: 90, bands: [[300, -2.5, 1], [3200, 1.5, 0.9], [7000, -1, 2]] },
  { id: 'dynamic', name: 'Динамический (общий)', hp: 80, bands: [[350, -2, 1], [3500, 2.5, 0.8], [10000, 3, 0]] },
];
const MIC_FLAT = { hp: 85, bands: [] };

// «Цвет сферы» in Settings: follow the preset (null) or one of these hues, named in ORB_HUE_NAMES
const ORB_HUES = [212, 262, 330, 28, 150, 190];
const ORB_HUE_NAMES = ['Синий', 'Фиолетовый', 'Розовый', 'Оранжевый', 'Зелёный', 'Бирюзовый'];

const STORE_KEY = 'aura.state.v1';
const DEFAULTS = {
  on: false,
  preset: 'studio',
  v: { ...PRESETS.studio.v },
  inGain: 0,
  outGain: 0,
  auto: true,
  g: { ns: 0, pop: 50, clean: 45, dereverb: 0 },
  custom: null,
  mute: false,
  nsEngine: 0, // 0 = fast (RNNoise), 1 = high quality (DeepFilterNet)
  mic: 'auto', // microphone profile: 'auto' (by the device's name), 'none', 'measured', or an id from MIC_PROFILES
  micMeasured: null, // { hp, bands } built by auto-setup from the user's own voice
  eq: { ...PRESETS.studio.eq }, // frequency equalizer: band id → dB
  eqTab: 'simple', // which bank the equalizer shows: 'simple' (bass and treble), 'freq' or 'tone' (processing)
  loud: 0, // output loudness to hold, LUFS; 0 = leave it
  dehum: false, // notch out mains hum
  humHz: 50, // the mains frequency: 50 (Russia, Europe) or 60 (the Americas, part of Asia)
  enhance: 0, // «Улучшить голос», 0..100: on top of the preset and the bands, never instead of them
  selfHear: false, // «Привычный голос»: the voice as its owner hears it from inside
  coachOff: {}, // microphone hints switched off for good: id → true
  autoUpdate: true, // ask GitHub for a newer release at start
  party: false, // the party section, off until switched on in Settings
  partyUrl: '', // the last site opened in the party window (the hub's party.site opens it again)
  partyName: '',
  partyDiscord: false, // «Пати через Discord»: the site hears the Discord call (mixed inside its page, party-preload.js)
  partyDiscordWhere: 'window', // …where the site is: 'window' (the party window) | 'browser' (own browser, through a virtual cable)
  partyCableId: undefined, // the cable's playback device for 'browser'; undefined = never chosen → auto-detect VB-Cable
  aiVoice: '', // the chosen AI voice (id of an imported model)
  aiPitch: 0, // semitones for AI conversion
  aiSpeaker: 50, // which of the open model's timbres
  voiceLevels: null, // third-octave spectrum of the user's own voice (dB), measured by auto-setup
  autoPreset: null, // { v, eq, about } — the sound auto-setup designed for this voice
  voiceF0: 0, // the user's speaking pitch, Hz, measured by auto-setup: voices that mean "another person" aim from it
  fx: 'none', // ready voice, see VOICES
  fxCustom: { pitch: 0, formant: 0, robot: 0, drive: 0, echo: 0, space: 0, trem: 0, phone: 0 },
  fxKeys: {}, // voice id → global hotkey
  pads: [], // soundboard: [{ id: stored file name, name, source?, key? }]
  hotkeys: { power: 'Ctrl+Shift+F9', mute: 'Ctrl+Shift+F10' },
  onboarded: false,
  tuned: false,
  playId: 0,
  playStop: 0,
  clipGain: 70,
  monitor: false,
  inputId: '',
  outputId: undefined, // undefined = never chosen → auto-detect a virtual cable
  monitorId: '',
  orbHue: null, // «Цвет сферы»: null = the preset's hue, else one of ORB_HUES (aura.txt only, not in the hub)
};

// Before 0.15 the tone was three macro knobs (warmth, clarity, air) inside the preset. They are
// now frequency bands: a named preset simply takes its new curve, a hand-made one is converted.
function migrateTone(s, saved) {
  const old = saved?.v;
  if (old && 'warmth' in old) {
    const named = s.preset !== 'custom' && PRESETS[s.preset]?.v;
    if (named) {
      s.v = { ...PRESETS[s.preset].v, pitch: old.pitch || 0 };
      s.eq = { ...PRESETS[s.preset].eq };
    } else {
      const add = (id, db) => (s.eq[id] = clamp(Math.round((s.eq[id] || 0) + db), -12, 12));
      add('f100', old.warmth * 0.075 - 1);
      add('f400', -old.warmth * 0.035);
      add('f3200', old.clarity * 0.06);
      add('f11000', old.air * 0.09);
      s.v = { density: old.density, excite: Math.round((old.clarity * 0.22 + old.air * 0.12) / 0.34), deess: old.deess, space: old.space, width: old.width, pitch: old.pitch || 0 };
      s.custom = { v: { ...s.v }, eq: { ...s.eq } };
    }
    s.eqTab = 'freq';
  }
  for (const k of ['warmth', 'clarity', 'air', 'clean']) delete s.v[k];
  if (s.custom && !s.custom.v) s.custom = null; // the old flat shape
  return s;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    const g = { ...DEFAULTS.g, ...saved?.g };
    if (saved?.ns === true && !saved.g) g.ns = 60; // older builds had an on/off switch
    const merged = { ...DEFAULTS, ...saved, eq: { ...(saved?.eq || DEFAULTS.eq) }, g, v: { ...DEFAULTS.v, ...saved?.v }, hotkeys: { ...DEFAULTS.hotkeys, ...saved?.hotkeys }, fxCustom: { ...DEFAULTS.fxCustom, ...saved?.fxCustom }, fxKeys: { ...saved?.fxKeys }, coachOff: { ...saved?.coachOff } };
    merged.humHz = merged.humHz === 60 ? 60 : 50;
    merged.enhance = clamp(Math.round(Number(merged.enhance) || 0), 0, 100);
    merged.selfHear = !!merged.selfHear;
    merged.orbHue = ORB_HUES.includes(merged.orbHue) ? merged.orbHue : null;
    return migrateTone(merged, saved);
  } catch {
    return structuredClone(DEFAULTS);
  }
}
const state = loadState();
if (TEST || PROBE) state.on = true;
if (state.partyDiscordWhere !== 'browser') state.partyDiscordWhere = 'window';
// Debounced: a slider drag fires dozens of changes a second, and each save serialises the whole state.
let saveTimer = 0;
const flushSave = () => {
  clearTimeout(saveTimer);
  saveTimer = 0;
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
  queueMirror();
};
const save = () => {
  if (TEST || PROBE || DATA) return;
  if (!saveTimer) saveTimer = setTimeout(flushSave, 300);
};
addEventListener('pagehide', () => {
  if (saveTimer) flushSave();
  if (mirrorTimer) mirrorNow(); // best effort: the app may be on its way out
});

const engine = new Engine();
let devices = [];
let busy = false;
// Up here, not in «The microphone in the tray»: tellPartyDiscord() reads them, and it first runs before that section does.
let namesLocked = false; // device names still hidden: launched into the tray with the module (boot)
let namesUnlocked = null; // namesNow() in progress or done

/* ───────── Settings mirror ─────────
 * aura.txt is moving to a new shell, and localStorage stays behind with Chromium. So every save is also handed to the
 * main process, which keeps state.json in the profile folder (%APPDATA%\Aura) for the next version to carry over: the
 * state, every other localStorage key, and the devices by name — their ids are salted per origin and mean nothing
 * there, the labels are what it matches by. Debounced: a slider drag saves many times a second. */
const MIRROR_DEVICES = { input: ['inputId', 'audioinput'], output: ['outputId', 'audiooutput'], monitor: ['monitorId', 'audiooutput'], partyCable: ['partyCableId', 'audiooutput'] };
let mirrorTimer = 0;
let mirrorReady = false; // boot() sets it once the device list is in: before that every label would be missing
function mirrorNow() {
  clearTimeout(mirrorTimer);
  mirrorTimer = 0;
  if (!mirrorReady || TEST || PROBE || DATA || !window.auraSystem?.mirrorState) return;
  const other = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key !== STORE_KEY) other[key] = localStorage.getItem(key);
    }
  } catch {}
  const named = {};
  for (const [name, [key, kind]] of Object.entries(MIRROR_DEVICES)) {
    const id = state[key] ?? null;
    named[name] = { id, label: (id && devices.find((d) => d.kind === kind && d.deviceId === id)?.label) || '' };
  }
  window.auraSystem.mirrorState(JSON.stringify({ state, other, devices: named })).catch(() => {});
}
function queueMirror() {
  if (!mirrorTimer) mirrorTimer = setTimeout(mirrorNow, 1000);
}

/* ───────── System module (APO inside the microphone) ─────────
 * When it is installed, Windows itself runs the voice chain inside the microphone,
 * so every program hears the processed voice. This window then only sends settings. */
let sys = { available: false, installed: false, alive: false };
let captureDevices = [];
let sysMessage = '';
let sysBusy = false;
let holdingOriginal = false;
let recording = false;
let onSince = 0;
let startFailed = false; // the microphone would not open while the module is installed
let powerError = ''; // the start error, shown on the island with «Повторить» until the next start or «off»
let moduleAttention = false; // the module card on «Настройки» needs the user (renderSystem)
let moduleTitle = '';
let verdictOn = null; // the auto-setup result card under the orb: { playing } or null
let verdictTimer = 0;
let building = false; // auto-setup is building the sound after listening
let tuneAbort = false; // «Отменить» during auto-setup
let tuneStartedAt = 0;
let recStartedAt = 0;
let sparkNext = false; // the next preset change came from a pointer click on a moon
const muteOn = () => !!state.mute && sys.installed;

// The microphone the profile is for: the one the module sits in, else the one the window records.
function micName() {
  return captureDevices.find((d) => d.current)?.name || $('#inputId').selectedOptions[0]?.textContent || '';
}
function micProfile() {
  if (state.mic === 'none') return null;
  if (state.mic === 'measured') return state.micMeasured ? { name: 'По замеру вашего голоса', ...state.micMeasured } : null;
  if (state.mic === 'auto') return MIC_PROFILES.find((p) => p.match && p.match.test(micName())) || null;
  return MIC_PROFILES.find((p) => p.id === state.mic) || null;
}
function micEq() {
  return micProfile() || MIC_FLAT;
}
// Everything the corrective bank carries: the microphone profile, then the user's own frequency bands.
function eqBands() {
  const mic = micEq();
  const own = FREQS.filter((p) => state.eq[p.id]).map((p) => [p.f, state.eq[p.id], p.q]);
  // Fixed places: the profile in 0-5, your bands from 6 on — the module puts boosts among those behind the compressor.
  const profile = Array.from({ length: 6 }, (_, i) => mic.bands[i] || [0, 0, 0]);
  return { hp: mic.hp, bands: [...profile, ...own] };
}
const hzText = (f) => (f >= 1000 ? `${String(f / 1000).replace('.', ',')} кГц` : `${f} Гц`);
const dbText = (g) => `${g > 0 ? '+' : '−'}${String(Math.abs(g)).replace('.', ',')} дБ`;

// Everything the module (or the file renderer, which is the same chain) needs to know.
// `clean`: for the neural voice. The network re-synthesises the timbre, so tone shaping ahead of it
// is lost; what does reach the listener is a clean, even input. With `clean`, only that is kept —
// noise suppression, the low cut, hum filter, pause threshold, levelling — and the equalizer,
// harmonics, room, width and effects are left out.
function systemLines(enabled, live = true, clean = false) {
  const v = state.v;
  return [
    `enabled=${enabled ? 1 : 0}`,
    'warmth=0', 'clarity=0', 'air=0', // the tone is in the frequency bands (m…) now
    ...['density', 'multiband', 'sat', 'excite', 'deess', 'space', 'width', 'pitch'].map((k) => `${k}=${clean && k !== 'density' ? 0 : v[k] ?? 0}`),
    `auto=${state.auto ? 1 : 0}`,
    `clean=${state.g.clean}`,
    `ns=${state.g.ns}`,
    `nsengine=${state.nsEngine}`,
    ...(live ? [`playid=${state.playId}`, `playstop=${state.playStop}`, `clipgain=${state.clipGain}`, `mute=${state.mute ? 1 : 0}`] : []),
    `pop=${state.g.pop}`,
    `dereverb=${state.g.dereverb}`,
    `loud=${state.loud || 0}`,
    `dehum=${state.dehum ? 1 : 0}`,
    `humhz=${state.humHz === 60 ? 60 : 50}`,
    `enhance=${clean ? 0 : state.enhance || 0}`, // tone, lost on the neural voice like the equalizer
    `selfhear=${!clean && state.selfHear ? 1 : 0}`,
    ...(live ? [`ailive=${aiLiveOn ? 1 : 0}`, `party=${state.party ? 1 : 0}`] : []), // the module plays the voice the window converts
    ...Object.entries(clean ? FX_ZERO : fxValues()).map(([k, value]) => `${k}=${value}`),
    `ingain=${state.inGain}`,
    `outgain=${state.outGain}`,
    `michp=${eqBands().hp}`,
    ...Array.from({ length: 14 }, (_, i) => (clean ? null : eqBands().bands[i]) || [0, 0, 0]).flatMap(([f, g, q], i) => {
      const k = '123456789abcde'[i];
      return [`m${k}f=${f}`, `m${k}g=${g}`, `m${k}q=${q}`];
    }),
  ].join('\r\n') + '\r\n';
}
function pushSystem() {
  if (!sys.installed || TEST) return;
  // Off, "hold to compare" and sample recording all want the untouched microphone.
  window.auraSystem.write(systemLines(state.on && !holdingOriginal && !recording, true, aiLiveOn)); // live AI voice: the module feeds the network the clean voice
}

function applyAll() {
  engine.apply(state, false, fxValues()); // the in-app chain mirrors the effects, so «Проба» lets you hear them
  pushSystem();
  queueSampleRender();
}

// In system mode the live path must pass the microphone through untouched (it is already processed);
// the in-app chain is only used to audition a recorded sample.
function syncBypass() {
  if (sys.installed) engine.setBypass(!engine.sampleMode);
}

async function pollSystem() {
  if (!window.auraSystem || TEST) return;
  const before = sys.installed;
  sys = await window.auraSystem.status();
  if (fixture?.sys) sys = { ...sys, ...fixture.sys }; // dev only
  // Shot windows are never shown: with --data the page behaves like a visible window (the orb and meters keep moving)
  setWindowVisible(DATA ? true : sys.visible !== false);
  if (sys.installed !== before) {
    $('#outputId').disabled = sys.installed;
    $('#mute').disabled = !sys.installed; // only the module can silence the microphone for every program
    renderMuteTitle();
    renderMute();
    if (engine.running) await restartEngine();
    pushSystem();
    renderRoute();
    partyCableSync(); // голос для кабеля пати: свой микрофон или голос движка
    publishHubState(); // mic / canHost
  }
  renderSystem();
  if (engine.running && !recording && !tuning && performance.now() > statusHold) liveStatus();
  syncMic(); // whatever needs the microphone in the tray may have started or ended since (see «The microphone in the tray»)
}

async function restartEngine() {
  await engine.stop();
  await setPower(true);
}

function renderSystem() {
  const card = $('#systemCard');
  const btn = $('#sysBtn');
  const alt = $('#sysAlt');
  card.hidden = !sys.available && !sys.installed;
  if (card.hidden) {
    moduleAttention = false;
    AuraView.attention({ setup: false });
    return;
  }

  // Give Windows a few seconds to load the module before calling it a failure. Parked in the tray, Aura holds no capture
  // of its own: with no other program on the microphone the module is not running, and that is no failure.
  const silent = sys.installed && (startFailed || (engine.running && !engine.parked && !engine.sampleMode && !sys.alive && Date.now() - onSince > 6000));
  // An older install in the legacy slot of a microphone with the maker's own effects: Windows skips it.
  const misplaced = !!sys.misplaced && !sys.alive;
  let title, text, action, alternative = false;
  if (misplaced && !sys.detached) {
    title = 'Windows пропускает модуль';
    text = 'У этого микрофона свои эффекты от производителя, и модуль стоит не там, где Windows его ищет. Встройте заново — aura.txt встанет рядом с ними, их эффекты останутся.';
    action = 'Встроить заново';
  } else if (sys.outdated && !sys.detached) {
    title = 'Модуль в микрофоне нужно обновить';
    text = 'aura.txt обновилась, а в микрофоне ещё работает прежний модуль. Windows спросит права администратора, звук прервётся на пару секунд.';
    action = 'Обновить модуль';
  } else if (sys.detached) {
    title = 'Windows отключила модуль';
    text = sys.ghub
      ? 'Эффекты микрофона перезаписали — так делают обновления Windows и драйвера, а ещё Logitech G HUB, он сейчас открыт. Встройте модуль заново — настройки сохранятся.'
      : 'Так бывает после обновления Windows или драйвера микрофона. Встройте модуль заново — настройки сохранятся.';
    action = 'Встроить заново';
  } else if (!sys.installed) {
    title = 'Встроить aura.txt в микрофон';
    text = 'Обработанный голос услышат все программы — без виртуального кабеля. Windows спросит права администратора, звук в системе прервётся на пару секунд.';
    action = 'Встроить';
  } else if (silent) {
    title = 'Windows не запустила модуль';
    text = (sys.ghub ? 'Открыт Logitech G HUB — он может перезаписывать эффекты микрофона. Встройте модуль заново, когда G HUB уже загрузился. ' : 'Встройте модуль заново — он встанет туда, где Windows его запускает. ')
      + 'Если не поможет, «Убрать» вернёт микрофон как был.';
    action = 'Встроить заново';
    alternative = true;
  } else {
    title = 'aura.txt встроена в микрофон';
    text = micLost() ? 'Микрофон сейчас не открывается этому окну — проверьте, что он подключён и не занят другой программой.'
      : sys.alive ? 'Модуль работает. Голос остаётся обработанным, даже когда это окно закрыто.' : 'Включите сферу, чтобы проверить, что модуль работает.';
    action = 'Убрать';
  }
  renderVoices();
  moduleAttention = silent || misplaced || !!sys.detached || !!sys.outdated;
  moduleTitle = title;
  card.classList.toggle('warn', moduleAttention);
  // The card lives on the Settings page: flag the tab when it needs attention.
  AuraView.attention({ setup: moduleAttention });
  $('#sysTitle').textContent = title;
  $('#sysText').textContent = sysMessage || text;
  btn.textContent = sysBusy ? 'Подождите…' : action;
  btn.disabled = alt.disabled = sysBusy;
  alt.hidden = !alternative || sysBusy;
  btn.dataset.action = sys.installed && !sys.detached && !sys.outdated && !misplaced && !silent ? 'uninstall' : 'install';
  // Picking another microphone in the list turns the button into "move the module there".
  const select = $('#sysDevice');
  const current = captureDevices.find((d) => d.current);
  $('#sysDeviceRow').hidden = captureDevices.length === 0;
  if (sys.installed && !sys.detached && !silent && current && select.value && select.value !== current.guid && !sysBusy) {
    btn.textContent = 'Перенести сюда';
    btn.dataset.action = 'install';
  }
  // The state chip and the art's colour; a working module shows a quiet «Убрать», anything to install is filled
  const [chip, tone] = moduleAttention ? ['Нужно действие', 'warn'] : !sys.installed ? ['Не встроена', 'off'] : sys.alive ? ['Работает', 'ok'] : ['Встроена', 'off'];
  $('#sysStateText').textContent = chip;
  $('#sysState').className = 'mod-state ' + tone;
  card.dataset.state = tone;
  btn.classList.toggle('prominent', btn.dataset.action === 'install');
  renderGuide();
}

async function runSetup(action) {
  if (sysBusy) return;
  sysBusy = true;
  sysMessage = 'Подтвердите запрос Windows…';
  renderSystem();
  const wasOn = engine.running;
  if (wasOn) await engine.stop(); // the audio service is about to restart under us
  const res = await window.auraSystem.setup(action === 'uninstall' ? 'uninstall' : 'install', action === 'unprotect', $('#sysDevice').value || null);
  sysMessage = res.cancelled ? 'Отменено — ничего не изменилось.' : res.lines.join(' ') || (res.ok ? '' : 'Установщик не ответил.');
  sysBusy = false;
  startFailed = false;
  await new Promise((r) => setTimeout(r, 1500)); // let the audio service come back
  await pollSystem();
  await loadCaptureDevices();
  if (wasOn) await setPower(true);
  renderPower();
  setTimeout(() => {
    sysMessage = '';
    renderSystem();
  }, 9000);
}
$('#sysBtn').addEventListener('click', (e) => runSetup(e.currentTarget.dataset.action));
$('#sysAlt').addEventListener('click', () => runSetup('uninstall'));

/* ───────── Status ───────── */
// The island at the top is the app's only status line (AuraView.status draws it).
const statusEl = $('#status');
let flashTimer = 0;
let statusHold = 0; // until then the 2-second poll leaves the line alone
let statusKind = false;
// kind: false (plain) | true (error) | 'warn'; opts: { tone, count, act: { label, run, prime }, big }
function setStatus(text, kind = false, opts = {}) {
  clearTimeout(flashTimer);
  statusHold = 0;
  statusKind = kind;
  const tone = opts.tone || (kind === true ? 'error' : kind === 'warn' ? 'warn' : 'info');
  AuraView.status({ text, tone, count: opts.count ?? null, act: opts.act || null, big: !!opts.big });
  statusEl.title = text; // the island truncates; the tooltip always has all of it
}
// A message that stays long enough to be read, then gives the line back to the live status.
function flash(text, kind = false, ms = kind ? 7000 : 4000, opts = {}) {
  setStatus(text, kind, opts);
  statusHold = performance.now() + ms;
  flashTimer = setTimeout(liveStatus, ms);
}
// What the optional stages cost: each one has to look a little way ahead.
function latencyText() {
  const deep = state.nsEngine === 1 && moduleLevels?.engine === 1;
  const fx = fxValues();
  const shifted = (state.v.pitch || 0) + fx.fxpitch !== 0 || (fx.fxnatural && fx.fxformant !== 0);
  const ms = (state.g.ns > 0 ? (deep ? 30 : 10) : 0) + (state.g.dereverb > 0 ? 5 : 0) + (shifted ? 25 : 0);
  return ms ? `задержка около ${ms} мс` : 'без задержки';
}
// The resting text of the island: the first row that matches wins.
const turnOn = { label: 'Включить', run: () => setPower(true), prime: true };
let take = null; // a take being recorded on «Записи»: { rec, timer, started }
const clockText = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
function liveStatus() {
  // The start error first: it says why the orb shows «Повторить»; the mute stays visible on the red well
  if (!engine.running && powerError) return setStatus(powerError, true, { tone: 'error', act: { label: 'Повторить', run: () => setPower(true), prime: true } });
  if (muteOn()) return setStatus('Микрофон заглушён · вас не слышит ни одна программа', false, { tone: 'muted', act: { label: 'Вернуть', run: unmute } });
  // A take records the microphone whatever page is open: the island says so, keeps the time and stops it
  if (take) return setStatus('Идёт запись дубля', false, { tone: 'rec', count: clockText(performance.now() - take.started), act: { label: 'Остановить', run: () => take?.rec.stop() } });
  if (!engine.running) return setStatus(sys.installed ? 'Выключено · голос идёт без обработки' : 'Нажмите на сферу, чтобы включить', false, { tone: 'off', act: turnOn });
  if (engine.sampleMode) return setStatus('Играет проба · настраивайте звук — удерживайте «Оригинал», чтобы сравнить', false, { tone: 'live' });
  const c = engine.ctx;
  // Parked (see «The microphone in the tray»): with the window open the microphone would not come back to it; in the tray
  // with no program on the microphone the module is idle, not broken. Shown and on its way back: as usual below.
  if (sys.installed && engine.parked) {
    if (micLost()) return setStatus(sys.alive ? 'В эфире · модуль работает, но микрофон не открывается этому окну' : 'В эфире · микрофон не открывается этому окну', 'warn', { tone: 'warn' });
    if (!sys.alive && !micWanted()) return setStatus('В эфире · модуль включится, как только микрофон возьмёт программа', false, { tone: 'live' });
  }
  if (sys.installed && moduleAttention) {
    // On «Настройки» the card is right there: no pointer to it, and «Исправить» does what the card's button does
    if (document.documentElement.dataset.route === 'setup') return setStatus(moduleTitle, 'warn', { tone: 'warn', act: { label: 'Исправить', run: () => $('#sysBtn').click() } });
    return setStatus(`${moduleTitle} · подробности в «Настройках»`, 'warn', { tone: 'warn', act: { label: 'Исправить', run: () => { showTab('setup'); $('#sysBtn').focus(); } } });
  }
  // +12 ms: look-ahead of the compressor and the limiter.
  if (sys.installed) return setStatus(sys.alive ? `В эфире · встроено в микрофон, ${latencyText()}` : 'В эфире · жду ответа модуля…', false, { tone: 'live' });
  if (!devices.some((d) => d.kind === 'audiooutput' && d.deviceId === state.outputId)) {
    // The module is the way the app recommends; the cable stays explained under «Выход в приложения» (#route)
    if (sys.available) return setStatus('Голос не уходит в программы · встройте aura.txt в микрофон', 'warn', { tone: 'warn', act: { label: 'Встроить', run: () => { showTab('setup'); $('#sysBtn').focus(); } } });
    return setStatus('Голос не уходит в программы · выберите «Выход в приложения»', 'warn', { tone: 'warn', act: { label: 'Выбрать', run: () => { showTab('setup'); $('#outputId').focus(); } } });
  }
  const ms = Math.round((c.baseLatency + (c.outputLatency || 0)) * 1000 + 12);
  setStatus(`В эфире · задержка около ${ms} мс`, false, { tone: 'live' });
}

// What went wrong, in words a person can act on — never a raw exception.
function friendlyError(err) {
  const known = {
    NotReadableError: 'Микрофон занят другой программой или отключён.',
    AbortError: 'Windows не дала открыть микрофон. Попробуйте ещё раз.',
    OverconstrainedError: 'Этот микрофон не поддерживает нужный режим. Выберите другой в настройках.',
  };
  return known[err?.name] || `Не удалось запустить звук: ${String(err?.message || err).slice(0, 110)}`;
}

/* ───────── Power ───────── */
const powerBtn = $('#power');
async function setPower(on) {
  if (busy) return;
  busy = true;
  try {
    if (on && !engine.running) {
      powerError = '';
      AuraView.power({ on: false, starting: true, muted: muteOn(), key: state.hotkeys?.power || '' });
      setStatus('Запускаю…', false, { tone: 'off' });
      // Switched on in the tray with the module (autostart, a hotkey): the microphone waits for the window (see micWanted).
      const parked = sys.installed && !TEST && !micWanted();
      await engine.start(state, { test: TEST, system: sys.installed, parked });
      onSince = Date.now();
      startFailed = false;
      syncBypass();
      await refreshDevices();
    } else if (!on && engine.running) {
      await engine.stop();
    }
    if (!on) {
      powerError = '';
      hideVerdict();
    }
    state.on = on;
  } catch (err) {
    console.error('engine start failed:', err?.name, err?.message);
    await engine.stop().catch(() => {});
    state.on = false;
    const denied = err?.name === 'NotAllowedError' || err?.name === 'NotFoundError';
    startFailed = sys.installed && !denied;
    powerError = startFailed ? 'Микрофон не открывается: Windows не смогла запустить модуль aura.txt.' : denied ? 'Нет доступа к микрофону. Проверьте, что он подключён и разрешён в Windows.' : friendlyError(err);
    setStatus(powerError, true, { tone: 'error', act: { label: 'Повторить', run: () => setPower(true), prime: true } });
  }
  busy = false;
  save();
  pushSystem();
  renderPower();
  renderSystem();
  syncMic(); // the window may have been shown or hidden while this was starting
}
/* ───────── core.txt: the shared settings page ─────────
 * The dev.txt launcher shows the everyday settings of every app on one page. Aura describes its
 * own to the launcher's hub and takes changes back (kit.txt, hub/PROTOCOL.md, "Настройки
 * приложения"). Labels and values are read from this window's own controls, and a change is made
 * by operating the same control — so the launcher and the window can never disagree. */
const HUB_SWITCHES = ['auto', 'monitor', 'dehum', 'autostart', 'autoUpdate'];
const HUB_SELECTS = ['nsEngine', 'loudTarget'];
// section — общая страница core.txt, где показать пункт вместо страницы aura.txt («startup» — «Запуск и обновления»)
const hubSwitch = (id, section) => {
  const el = $('#' + id);
  const label = el?.closest('label');
  if (!el || !label || el.disabled) return null;
  const item = { key: id, type: 'switch', label: label.querySelector('b')?.textContent || id, hint: label.querySelector('small')?.textContent || '', value: el.checked };
  if (section) item.section = section;
  return item;
};
const hubSelect = (id) => {
  const el = $('#' + id);
  if (!el || el.disabled || !el.options.length) return null;
  const short = (text) => text.split(' — ')[0].trim(); // "Обычный — RNNoise, 10 мс" → "Обычный"
  return {
    key: id, type: 'choice', label: el.closest('label')?.querySelector('span')?.textContent || id, value: el.value,
    options: [...el.options].map((o) => ({ value: o.value, label: short(o.textContent) })),
  };
};
function hubSettingsNow() {
  const only = (items) => items.filter(Boolean);
  return {
    groups: [
      { title: '', items: only([
        { key: 'power', type: 'switch', label: 'Обработка голоса', hint: 'Включает и выключает aura.txt', value: engine.running },
        { key: 'preset', type: 'choice', label: 'Готовый звук', value: state.preset, options: Object.entries(PRESETS).map(([id, p]) => ({ value: id, label: p.name })) },
        sys.installed ? { key: 'mute', type: 'switch', label: 'Заглушить микрофон', hint: 'Тишина для всех программ', value: !!state.mute } : null,
        hubSwitch('auto'),
        hubSwitch('monitor'),
      ]) },
      { title: 'Звук', items: only([hubSelect('nsEngine'), hubSelect('loudTarget'), hubSwitch('dehum')]) },
      { title: 'Запуск и обновления', items: only([hubSwitch('autostart', 'startup'), hubSwitch('autoUpdate', 'startup')]) },
    ],
  };
}
let hubTimer = 0;
let hubLast = '';
// Debounced, and sent only when something really changed
function publishHubSettings() {
  if (!window.auraSystem?.hubSettings || TEST || PROBE || DATA) return;
  clearTimeout(hubTimer);
  hubTimer = setTimeout(() => {
    const now = hubSettingsNow();
    const text = JSON.stringify(now);
    if (text === hubLast) return;
    hubLast = text;
    window.auraSystem.hubSettings(now);
  }, 120);
}
// Звуки, эффекты и пати для других приложений (поповер Maska, например): каждая тема целиком, только когда изменилась.
function hubStatesNow() {
  const host = partyRole === 'host';
  const people = [...partyPeople];
  return {
    'aura.sounds': { mic: !!sys.installed, pads: state.pads.map((p) => ({ id: String(p.id), name: String(p.name) })), playing: [...new Set(padPlaying.values())] },
    'aura.effects': { mic: !!sys.installed, active: state.fx === 'none' ? null : state.fx, items: Object.entries(VOICES).filter(([id]) => id !== 'none').map(([id, v]) => ({ id, name: v.name })) },
    'aura.party': {
      enabled: !!state.party, canHost: !!sys.installed, role: partyRole || null, code: host ? partyCodeNow : null,
      direct: true, // пати по коду: компьютеры соединяются напрямую, участники видят IP-адреса друг друга
      people: people.filter(([, p]) => p.state === 'in' || p.state === 'on').length,
      asking: host ? people.filter(([, p]) => p.state === 'asking').map(([id, p]) => ({ id, name: p.name })) : [],
      // пати через Discord: возможен ли режим, включён ли, открыто ли окно пати, слышит ли сайт звонок сейчас;
      // где сайт (окно пати или свой браузер) и есть ли устройство кабеля
      discord: { available: !!partyDiscordNow.available, on: !!state.partyDiscord, site: !!partyDiscordNow.site, hearing: partyDiscordHearing(), where: state.partyDiscordWhere, cable: !!partyCableNow.id },
    },
  };
}
let hubStateTimer = 0;
const hubStateLast = {};
function publishHubState() {
  if (!window.auraSystem?.hubState || TEST || PROBE || DATA) return;
  clearTimeout(hubStateTimer);
  hubStateTimer = setTimeout(() => {
    for (const [topic, data] of Object.entries(hubStatesNow())) {
      const text = JSON.stringify(data);
      if (text === hubStateLast[topic]) continue;
      hubStateLast[topic] = text;
      window.auraSystem.hubState(topic, data);
    }
  }, 120);
}
// Команды хаба к звукам, эффектам и пати — то же, что кнопки в окне; окно при этом не показывается.
async function runHubCommand(name, args) {
  if (name === 'sounds.play') {
    const pad = args.id != null && state.pads.find((p) => String(p.id) === String(args.id));
    if (!pad) throw new Error('такого звука нет');
    const error = await playPad(pad);
    if (error) throw new Error(error);
    return null;
  }
  if (name === 'sounds.stop') return stopPads(), null;
  if (name === 'effects.set') {
    const id = args.id ?? 'none';
    if (typeof id !== 'string' || !VOICES[id]) throw new Error('такого эффекта нет');
    return selectVoice(id), null;
  }
  if (name === 'effects.off') return selectVoice('none'), null;
  if (name === 'party.start') {
    if (partyRole) throw new Error('пати уже идёт');
    if (state.partyDiscord) throw new Error('сначала выключите пати через Discord');
    if (!sys.installed) throw new Error('aura.txt не встроена в микрофон');
    if (!state.party) await setPartyOn(true);
    const res = await startPartyHost();
    if (res.error) throw new Error(res.error);
    return { code: res.code };
  }
  if (name === 'party.stop') {
    if (!partyRole) throw new Error('пати не идёт');
    await leaveParty();
    return null;
  }
  if (name === 'party.answer') {
    if (partyRole !== 'host' || partyPeople.get(args.id)?.state !== 'asking') throw new Error('такого человека нет');
    answerGuest(args.id, !!args.ok);
    return null;
  }
  if (name === 'party.discord') {
    const on = !!args.on;
    if (args.where !== undefined && !PARTY_WHERE.includes(args.where)) throw new Error('такого варианта нет');
    const where = args.where ?? state.partyDiscordWhere; // без where — сохранённый
    if (on) { // проверки — те же, что у переключателя; плюс кабель для своего браузера, и всё это до того, как что-то включится
      if (partyRole) throw new Error('сначала выйдите из пати по коду');
      if (!partyDiscordNow.available) throw new Error('режим недоступен');
      if (where === 'browser') {
        await namesNow(); // launched into the tray: the cable is found by its name
        await partyCableFind();
        if (!partyCableNow.id) throw new Error('нет виртуального кабеля');
      }
    }
    if (where !== state.partyDiscordWhere) {
      state.partyDiscordWhere = where;
      save();
    }
    if (on && !state.party) await setPartyOn(true); // выключенный раздел включается, как в party.start
    await setPartyDiscord(on);
    return null;
  }
  if (name === 'party.site') {
    if (!args.open) {
      await window.auraSystem.partyClose();
      renderParty();
      return null;
    }
    const url = typeof args.url === 'string' && args.url.trim() ? args.url.trim() : state.partyUrl;
    if (!url) throw new Error('адрес сайта не задан');
    const wasOff = !state.party; // раздел выключен — включается до окна: иначе режим Discord пересоздал бы окно сразу же
    if (wasOff) await setPartyOn(true);
    const res = await window.auraSystem.partyOpen(url);
    if (res.error) {
      if (wasOff) await setPartyOn(false);
      throw new Error(res.error.charAt(0).toLowerCase() + res.error.slice(1).replace(/\.$/, '')); // тексты main.js — строчными, без точки
    }
    if (url !== state.partyUrl) {
      state.partyUrl = url;
      $('#partyUrl').value = url;
      save();
    }
    setTimeout(renderParty, 800);
    return null;
  }
  throw new Error('такой команды нет');
}
async function applyHubSetting(key, value) {
  if (key === 'power') return setPower(!!value);
  if (key === 'preset') {
    if (!PRESETS[value]) throw new Error('такого звука нет');
    return selectPreset(value);
  }
  if (key === 'mute') {
    if (!sys.installed) throw new Error('aura.txt не встроена в микрофон');
    $('#mute').checked = state.mute = !!value;
    save();
    pushSystem();
    renderMute();
    return reportToTray();
  }
  const el = HUB_SWITCHES.includes(key) || HUB_SELECTS.includes(key) ? $('#' + key) : null;
  if (!el || el.disabled) throw new Error('такой настройки нет');
  if (el.type === 'checkbox') el.checked = !!value;
  else {
    if (![...el.options].some((o) => o.value === String(value))) throw new Error('такого варианта нет');
    el.value = String(value);
  }
  el.dispatchEvent(new Event('change', { bubbles: true })); // the control's own handler does the rest
}
// The shared look: one accent colour for every dev.txt app (or Aura's own, by the character), and
// "less motion" switched on for the whole ecosystem.
function applyHubTheme(theme) {
  const root = document.documentElement;
  const accent = theme && /^#[0-9a-f]{6}$/i.test(theme.accent || '') ? theme.accent : null;
  const vars = [
    ['--accent', accent],
    ['--accent-solid', accent && 'color-mix(in srgb, ' + accent + ', black 12%)'],
    ['--accent-tint', accent && 'color-mix(in srgb, ' + accent + ' 22%, transparent)'],
  ];
  for (const [name, value] of vars) {
    if (value) root.style.setProperty(name, value); else root.style.removeProperty(name);
  }
  // Filled buttons carry dark ink on the light default; a dark family accent needs white ink instead (WCAG contrast)
  if (accent) root.style.setProperty('--sf-act-ink', contrast(accent, '#0B1622') >= contrast(accent, '#ffffff') ? '#0B1622' : '#ffffff');
  else root.style.removeProperty('--sf-act-ink');
  root.toggleAttribute('data-reduced-motion', !!theme?.reducedMotion);
}
function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function startHubSettings() {
  const bridge = window.auraSystem;
  if (!bridge?.onHubCommand) return;
  bridge.onHubCommand(async (id, kind, key, value) => {
    if (kind === 'cmd') {
      try {
        bridge.hubResult(id, true, null, await runHubCommand(key, value || {}));
      } catch (e) {
        bridge.hubResult(id, false, String(e?.message || e));
      }
      return publishHubState();
    }
    try {
      if (kind !== 'set') throw new Error('такой команды нет');
      await applyHubSetting(key, value);
      bridge.hubResult(id, true);
    } catch (e) {
      bridge.hubResult(id, false, String(e?.message || e));
    }
    hubLast = ''; // answer with the full picture even if nothing changed: the launcher is waiting for it
    publishHubSettings();
  });
  bridge.onHubTheme(applyHubTheme);
  // Dev runs never start the hub: its null theme would wipe the fixture's accent and «less motion»
  if (!DATA) bridge.hubTheme().then(applyHubTheme, () => {});
  // Anything changed in this window by hand reaches the launcher too
  document.addEventListener('change', publishHubSettings);
  setInterval(publishHubSettings, 3000); // and what changes without a click: the module appearing, a select being filled
  setInterval(publishHubState, 3000);
  publishHubSettings();
  publishHubState();
}

// Keep the tray icon and its menu in step with the window.
function reportToTray() {
  publishHubSettings();
  window.auraSystem?.report({
    mute: state.mute && sys.installed,
    system: sys.installed,
    on: engine.running,
    preset: state.preset,
    presetName: PRESETS[state.preset]?.name || '',
    presets: Object.entries(PRESETS).map(([id, p]) => ({ id, name: p.name })),
    voice: state.fx,
    voices: Object.entries(VOICES).map(([id, v]) => ({ id, name: v.name })),
  });
}
function renderPower() {
  const on = engine.running;
  reportToTray();
  document.body.classList.toggle('on', on);
  if (!on) holdCompare(false);
  for (const id of ['#compare', '#compare2', '#compareFit', '#compareCustom', '#sample', '#sample2', '#tune']) $(id).disabled = !on;
  AuraView.power({ on, starting: false, error: !!powerError && !on, muted: muteOn(), key: state.hotkeys?.power || '' });
  renderSample();
  liveStatus();
  renderChain();
}
// The orb on «Голос» and the puck in the nest are the same power switch
const powerClick = () => (powerError ? setPower(true) : setPower(!engine.running));
powerBtn.addEventListener('click', powerClick);
$('#puck').addEventListener('click', powerClick);
// «Заглушить»: the well, the hotkey, the tray and the hub all end up here
function renderMute() {
  AuraView.power({ on: engine.running, starting: false, error: !!powerError && !engine.running, muted: muteOn(), key: state.hotkeys?.power || '' });
  if (performance.now() > statusHold) liveStatus();
}
function renderMuteTitle() {
  const key = state.hotkeys?.mute;
  $('#qMute').title = $('#mute').disabled ? 'Нужен модуль в микрофоне: встройте его в «Настройках».' : `Тишина для всех программ${key ? ` · ${key}` : ''}`;
}
$('#qMon').title = 'Ваш голос в наушниках. Только в наушниках, иначе будет эхо';
// «Вернуть» on the island: the same path as the hub's mute
function unmute() {
  if (!sys.installed) return;
  $('#mute').checked = state.mute = false;
  save();
  pushSystem();
  renderMute();
  reportToTray();
}

/* ───────── Presets: the moons around the orb ───────── */
const presetsEl = $('#presets');
presetsEl.addEventListener('click', (e) => {
  const m = e.target.closest('.moon');
  if (!m) return;
  if (m.classList.contains('locked')) return startAutoMoon();
  // Keyboard (arrows, Enter, Space) gives detail 0: a quiet change, no spark
  sparkNext = e.detail > 0;
  selectPreset(m.dataset.id);
  sparkNext = false;
});
// The locked «Под вас» moon starts auto-setup (tray and hub only ever select presets, never measure)
function startAutoMoon() {
  if (!engine.running) return flash('Сначала включите сферу · автонастройка слушает микрофон', 'warn', 5000, { act: turnOn });
  if (!tuning && !recording && !building) tuneBtn.click();
}
function selectPreset(id) {
  if (!PRESETS[id]) return;
  if (id === 'auto' && !state.autoPreset) return flash('Нажмите «Автонастройка» — она соберёт звук под ваш голос', true, 6000);
  if (id !== state.preset) hideVerdict();
  state.preset = id;
  const from = id === 'custom' ? state.custom || { v: state.v, eq: state.eq } : id === 'auto' ? state.autoPreset : PRESETS[id];
  state.v = { pitch: 0, ...from.v };
  state.eq = { ...from.eq };
  renderPreset();
  renderSliders(true);
  applyAll();
  save();
  reportToTray();
}
// The orb's colour: «Цвет сферы» when one is picked in Settings, else the preset's own
const orbHue = () => state.orbHue ?? (PRESETS[state.preset] || PRESETS.studio).hue;
function renderPreset() {
  const p = PRESETS[state.preset] || PRESETS.studio;
  AuraView.moons(MOON_ORDER.map((id) => ({ id, name: PRESETS[id].name, hue: PRESETS[id].hue, desc: PRESETS[id].desc, locked: id === 'auto' && !state.autoPreset })), state.preset);
  $('#presetSub').textContent = p.desc;
  const title = $('#presetTitle');
  if (title.textContent !== p.name) {
    title.textContent = p.name;
    if (!calm() && windowVisible && !document.body.classList.contains('intro-on')) {
      for (const a of title.getAnimations()) a.cancel();
      title.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 167, easing: 'cubic-bezier(0, 0, 0, 1)' });
    }
  }
  document.documentElement.style.setProperty('--hue', orbHue());
  AuraView.preset({ id: state.preset, name: p.name, hue: orbHue() }, { spark: sparkNext });
}
// Windows «Эффекты анимации» switched while the app runs: the orb and the view read calm() each time, one redraw is enough
motionQuery.addEventListener('change', () => renderPreset());

/* ───────── «Цвет сферы» (Settings): follow the preset, or one of six fixed hues ───────── */
const orbHueEl = $('#orbHue');
function renderOrbHue() {
  if (!orbHueEl.children.length) {
    const swatch = (hue, name) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.hue = hue === null ? '' : String(hue);
      b.title = name;
      b.setAttribute('aria-label', name);
      if (hue === null) b.className = 'follow';
      else b.style.setProperty('--h', String(hue));
      return b;
    };
    orbHueEl.append(swatch(null, 'Как у звука'), ...ORB_HUES.map((h, i) => swatch(h, ORB_HUE_NAMES[i])));
  }
  for (const b of orbHueEl.children) b.setAttribute('aria-checked', String((b.dataset.hue === '' ? null : Number(b.dataset.hue)) === state.orbHue));
  rovingTabs(orbHueEl);
  $('#orbHueNote').textContent = state.orbHue === null ? 'Как у звука — меняется вместе с готовым звуком' : ORB_HUE_NAMES[ORB_HUES.indexOf(state.orbHue)];
}
orbHueEl.addEventListener('click', (e) => {
  const b = e.target.closest('[role=radio]');
  if (!b) return;
  state.orbHue = Number(b.dataset.hue) || null;
  save();
  renderPreset();
  renderOrbHue();
});

/* ───────── Preset files ───────── */
$('#presetSave').addEventListener('click', async () => {
  const saved = await window.auraSystem.exportPreset({ app: 'aura', version: 2, name: PRESETS[state.preset]?.name || 'Свой', v: state.v, eq: state.eq });
  if (saved) flash('Пресет сохранён в файл');
});
$('#presetLoad').addEventListener('click', async () => {
  const data = await window.auraSystem.importPreset();
  if (!data) return;
  if (data.error) return flash('Это не файл пресета aura.txt', true);
  // Only the sound travels in a file; room settings (noise, echo, gate) stay yours.
  const v = {};
  const eq = {};
  for (const p of PARAMS.filter((q) => !q.global && !q.tone)) {
    const n = Number((p.eq ? data.eq : data.v)?.[p.id]);
    const value = Number.isFinite(n) ? clamp(Math.round(n), p.min ?? 0, p.max ?? 100) : p.eq ? 0 : PRESETS.studio.v[p.id];
    if (p.eq) { if (value) eq[p.id] = value; } else v[p.id] = value;
  }
  state.custom = { v, eq };
  selectPreset('custom');
  flash('Пресет загружен в «Свой»');
});

/* ───────── Sliders ───────── */
const fill = (input) => {
  const p = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty('--p', `${p}%`);
  if (!input._eq) return;
  input.classList.toggle('zero', Number(input.value) === 0); // an empty amount bar shows no stray thumb (sfera.css)
  queueEq(); // the curve follows its handles
};
const slidersEl = $('#sliders');
const sliderInputs = {};
const toneBank = {
  get bass() { return state.eq.f100 || 0; },
  set bass(v) { state.eq.f100 = v; state.eq.f200 = Math.round(v / 2); },
  get treble() { return state.eq.f11000 || 0; },
  set treble(v) { state.eq.f11000 = v; state.eq.f6000 = Math.round(v * 0.6); state.eq.f3200 = Math.round(v * 0.3); },
};
const bank = (p) => (p.tone ? toneBank : p.eq ? state.eq : p.global ? state.g : state.v);
const show = (p, v) => (p.format ? p.format(Number(v)) : String(v));
// One instrument instead of a column of sliders: every setting is a band of an equalizer, and a
// glowing curve runs through the handles, so a character reads as a shape. Two banks: what the
// voice is like (presets move these) and what the room needs (they stay yours).
const EQ_IDLE = ['Эквалайзер голоса', 'Две ручки — «Бас и верх». Тоньше — во вкладке «Частоты». Наведите на полосу — здесь появится, что она меняет'];
const EQ_IDLE_HOVER = 'Наведите на полосу — здесь появится, что она меняет'; // «Частоты» and «Обработка»: only the last sentence fits them
slidersEl.innerHTML = `<div class="eq-head"><b id="eqName"></b><em id="eqValue"></em><small id="eqHint"></small></div>
<div class="eq-tools"><div class="segmented eq-tabs" id="eqTabs" role="radiogroup" aria-label="Что показывает эквалайзер"><button type="button" role="radio" data-bank="simple">Бас и верх</button><button type="button" role="radio" data-bank="freq">Частоты</button><button type="button" role="radio" data-bank="tone">Обработка</button></div><button type="button" class="link" id="eqReset">Сбросить частоты</button></div>
<div class="eq-body"><svg class="eq-curve" aria-hidden="true"><defs><linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="eq-stop-a"/><stop offset="1" class="eq-stop-b"/></linearGradient></defs></svg>
<div class="eq-bank simple" data-bank="simple" data-title="Бас и верх, дБ"></div><div class="eq-bank" data-bank="tone" data-title="Обработка"></div><div class="eq-bank" data-bank="freq" data-title="Частоты, дБ"></div><div class="eq-bank room" data-title="Комната и микрофон"></div></div>`;
const eqSvg = slidersEl.querySelector('svg');
const eqBody = slidersEl.querySelector('.eq-body');
const eqBanks = [...slidersEl.querySelectorAll('.eq-bank')].map((el) => {
  const make = (cls, tag = 'path') => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', tag);
    path.setAttribute('class', cls);
    eqSvg.append(path);
    return path;
  };
  // The decibel banks get a scale: ±6 dB lines and a dashed 0 dB line with its label. Amount banks have no curve.
  const db = el.dataset.bank === 'simple' || el.dataset.bank === 'freq';
  const scale = db ? { grid: make('eq-grid'), zero: make('eq-zero'), label: make('eq-zero-label', 'text') } : {};
  if (db) scale.label.textContent = '0 дБ';
  const bankEls = { el, inputs: [], db, ...scale, area: make('eq-area'), line: make('eq-line') };
  if (db) eqSvg.append(scale.label); // over the curve, with a halo: the curve may pass right through it
  return bankEls;
});
let eqShown = null; // the band the head describes, or null (idle)
const eqShow = (p, input) => {
  eqShown = p;
  slidersEl.querySelector('.eq-head').classList.toggle('idle', !p);
  $('#eqName').textContent = p ? p.name : EQ_IDLE[0];
  $('#eqHint').textContent = p ? p.hint : state.eqTab === 'freq' || state.eqTab === 'tone' ? EQ_IDLE_HOVER : EQ_IDLE[1];
  $('#eqValue').textContent = p ? show(p, Math.round(input.value)) : '';
};
eqShow(null);
let eqQueued = 0;
function drawEq() {
  eqQueued = 0;
  const box = eqBody.getBoundingClientRect();
  if (!box.width) return; // the page is hidden; the resize observer redraws when it comes back
  eqSvg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  for (const b of eqBanks) {
    if (!b.el.offsetParent || !b.db) { // the bank is switched away, or it holds amounts, not decibels
      b.line.setAttribute('d', '');
      b.area.setAttribute('d', '');
      if (b.db) {
        b.grid.setAttribute('d', '');
        b.zero.setAttribute('d', '');
        b.label.textContent = '';
      }
      continue;
    }
    let floor = 0;
    const pts = b.inputs.map((input) => {
      const r = input.parentElement.getBoundingClientRect(); // the upright fader box; the input inside is rotated
      const f = (input.value - input.min) / (input.max - input.min);
      floor = r.bottom - box.top;
      return [r.left + r.width / 2 - box.left, floor - 8 - f * (r.height - 16)]; // 8 = the handle's radius
    });
    const edge = b.el.getBoundingClientRect();
    const GUTTER = 34; // the dB banks keep a strip on the right for the scale's label (pages.css), nothing else is drawn there
    const x0 = edge.left - box.left;
    const x1 = edge.right - box.left - GUTTER;
    const all = [[x0, pts[0][1]], ...pts, [x1, pts[pts.length - 1][1]]];
    let d = `M${all[0][0]},${all[0][1]}`;
    for (let i = 1; i < all.length; i++) {
      const [ax, ay] = all[i - 1];
      const [bx, by] = all[i];
      const mx = (ax + bx) / 2;
      d += `C${mx},${ay} ${mx},${by} ${bx},${by}`; // level tangents at every handle: the classic EQ curve
    }
    b.line.setAttribute('d', d);
    b.area.setAttribute('d', `${d}L${x1},${floor}L${x0},${floor}Z`);
    // The scale, with the same maths as the handles: 0 dB in the middle of the travel, ±6 dB at the quarters
    const fr = b.inputs[0].parentElement.getBoundingClientRect();
    const yAt = (q) => (floor - 8 - q * (fr.height - 16)).toFixed(1);
    const line = (y) => `M${x0.toFixed(1)},${y}L${x1.toFixed(1)},${y}`;
    b.grid.setAttribute('d', line(yAt(0.25)) + line(yAt(0.75)));
    b.zero.setAttribute('d', line(yAt(0.5)));
    b.label.textContent = '0 дБ';
    b.label.setAttribute('x', (edge.right - box.left).toFixed(1)); // in the gutter right of the curve, centred on the dashed line
    b.label.setAttribute('y', (Number(yAt(0.5)) + 4).toFixed(1));
  }
}
const queueEq = () => {
  if (!eqQueued) eqQueued = requestAnimationFrame(drawEq);
};
new ResizeObserver(queueEq).observe(eqBody);
eqBody.addEventListener('pointerleave', () => {
  if (!eqBody.contains(document.activeElement)) eqShow(null);
});
for (const p of PARAMS) {
  const label = document.createElement('label');
  label.className = p.min < 0 && !p.eq && !p.tone ? 'band mid' : 'band'; // «Тон» goes both ways: its bar fills from the middle
  label.title = p.hint;
  // Evolution: the name and the value together above the knob column, the name on top
  label.innerHTML = `<span class="band-top"><b>${p.short}</b><em></em></span><span class="fader"><input type="range" min="${p.min ?? 0}" max="${p.max ?? 100}" step="1" aria-orientation="vertical"></span>`;
  const input = label.querySelector('input');
  const value = label.querySelector('em');
  input._eq = true;
  input.setAttribute('aria-label', `${p.name}. ${p.hint}`);
  const eqBank = eqBanks.find((b) => (p.global ? b.el.classList.contains('room') : b.el.dataset.bank === (p.tone ? 'simple' : p.eq ? 'freq' : 'tone')));
  eqBank.inputs.push(input);
  label.addEventListener('pointerenter', () => eqShow(p, input));
  input.addEventListener('focus', () => eqShow(p, input));
  input.addEventListener('blur', () => eqShow(null));
  input.addEventListener('input', () => eqShow(p, input));
  input.addEventListener('input', () => {
    bank(p)[p.id] = Number(input.value);
    value.textContent = show(p, input.value);
    fill(input);
    if (p.tone || p.eq) renderSliders(); // the two-knob view and the bands are the same thing seen twice
    if (!p.global) {
      // Hand-tuning a sound turns it into the user's own preset, so it is never lost.
      state.custom = { v: { ...state.v }, eq: { ...state.eq } };
      if (state.preset !== 'custom') {
        hideVerdict();
        state.preset = 'custom';
        renderPreset();
        reportToTray();
      }
    }
    applyAll();
    save();
    if (p.id === 'ns' || p.id === 'dereverb' || p.id === 'pitch') liveStatus();
    renderChain(); // every band, so «Шум» in the room bank reaches the chain too
  });
  // Without the module, noise suppression is the browser's own and belongs to the capture: reopen the microphone.
  if (p.id === 'ns') {
    input.addEventListener('change', () => {
      if (engine.running && !TEST && !sys.installed) engine.openMic(state).catch(() => {});
    });
  }
  sliderInputs[p.id] = { input, value };
  eqBank.el.append(label);
}
/* Radio groups of buttons (role=radiogroup): one Tab stop on the chosen one, arrows and Home/End move and choose,
 * as in Windows. The page tabs and the presets keep their own handler (they also move the view). */
const RADIO_GROUPS = ['#eqTabs', '#humHz', '#partyWhere', '#partySrc', '#catalogFeeds', '#orbHue'];
function radiosOf(group) {
  return [...group.querySelectorAll('[role=radio]')].filter((b) => !b.hidden && !b.disabled);
}
function rovingTabs(group) {
  const items = [...group.querySelectorAll('[role=radio]')];
  const on = items.find((b) => b.getAttribute('aria-checked') === 'true') || radiosOf(group)[0];
  for (const b of items) b.tabIndex = b === on ? 0 : -1;
}
for (const sel of RADIO_GROUPS) {
  rovingTabs($(sel)); // one Tab stop from the start; each group's own render moves it to the chosen button
  $(sel).addEventListener('keydown', (e) => {
    const items = radiosOf(e.currentTarget);
    const at = items.indexOf(document.activeElement);
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined || at < 0) return;
    e.preventDefault();
    const next = items[(to + items.length) % items.length];
    next.focus();
    next.click();
  });
}

// «Характер» and «Частоты» share the left side of the card; the room bank stays.
function showEqTab(tab) {
  state.eqTab = ['simple', 'freq', 'tone'].includes(tab) ? tab : 'simple';
  for (const b of $('#eqTabs').children) b.setAttribute('aria-checked', String(b.dataset.bank === state.eqTab));
  rovingTabs($('#eqTabs'));
  for (const b of eqBanks) if (b.el.dataset.bank) b.el.hidden = b.el.dataset.bank !== state.eqTab;
  $('#eqReset').hidden = state.eqTab === 'tone' || !FREQS.some((p) => state.eq[p.id]);
  if (!eqShown) eqShow(null); // the idle line belongs to the tab
  queueEq();
}
$('#eqTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  showEqTab(b.dataset.bank);
  save();
});
$('#eqReset').addEventListener('click', () => {
  state.eq = {};
  state.custom = { v: { ...state.v }, eq: {} };
  if (state.preset !== 'custom') hideVerdict();
  state.preset = 'custom';
  renderPreset();
  reportToTray();
  renderSliders(true);
  showEqTab(state.eqTab);
  applyAll();
  save();
});
slidersEl.addEventListener('input', () => showEqTab(state.eqTab)); // keeps «Сбросить» in step
// With `animate`, thumbs and fills glide to the new values together (a preset moved them, and the
// eye should see which ones and how far). The numbers and the sound switch at once.
let sliderTween = 0;
function renderSliders(animate = false) {
  cancelAnimationFrame(sliderTween);
  const rows = PARAMS.map((p) => {
    const { input, value } = sliderInputs[p.id];
    const to = bank(p)[p.id] ?? 0;
    value.textContent = show(p, to);
    return { input, from: Number(input.value), to };
  });
  renderChain();
  const settle = () => {
    for (const r of rows) {
      r.input.step = '1';
      r.input.value = r.to;
      fill(r.input);
    }
  };
  if (!animate || calm() || !windowVisible || !slidersEl.offsetParent) return settle();
  for (const r of rows) r.input.step = 'any'; // fractional positions, for the length of the glide only
  const t0 = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / 250);
    const e = 1 - Math.pow(1 - t, 4);
    for (const r of rows) {
      r.input.value = r.from + (r.to - r.from) * e;
      fill(r.input);
    }
    if (t < 1) sliderTween = requestAnimationFrame(tick);
    else settle();
  };
  sliderTween = requestAnimationFrame(tick);
}
slidersEl.addEventListener('pointerdown', () => renderSliders(), true); // grabbing a thumb mid-glide settles it first

const signed = (db) => `${db > 0 ? '+' : db < 0 ? '−' : ''}${Math.abs(db)} дБ`;
for (const id of ['inGain', 'outGain']) {
  const input = $(`#${id}`);
  const render = () => {
    $(`#${id}Val`).textContent = signed(state[id]);
    fill(input);
  };
  input.value = state[id];
  render();
  input.addEventListener('input', () => {
    state[id] = Number(input.value);
    render();
    applyAll();
    save();
  });
}

/* ───────── Switches ───────── */
for (const id of ['auto', 'mute', 'monitor']) {
  const box = $(`#${id}`);
  box.checked = state[id];
  box.addEventListener('change', (e) => {
    state[id] = box.checked;
    save();
    applyAll();
    if (id === 'auto') renderChain();
    if (id === 'mute') {
      reportToTray();
      renderMute();
    }
    // Hearing oneself needs the capture even in the tray (the hub can switch it there); switched on, a person is asking.
    if (id === 'monitor') {
      syncMic(box.checked);
      // The user's own click (the hub dispatches an untrusted event): a word about the echo
      if (box.checked && e.isTrusted) flash('Слышите себя · только в наушниках, иначе будет эхо', false, 3500);
    }
  });
}

/* ───────── Devices ───────── */
const VIRTUAL = [
  { re: /cable input/i, mic: 'CABLE Output' },
  { re: /voicemeeter input/i, mic: 'VoiceMeeter Output' },
  { re: /steam streaming speakers/i, mic: 'Steam Streaming Microphone' },
];
const real = (d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications';
const cleanLabel = (d) => d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '') || 'Устройство без названия';

// A select's tooltip: the chosen option and its detail, if it has one (RNNoise, LUFS…); the closed select may cut it
function optionTip(el) {
  const o = el.selectedOptions[0];
  return o ? (o.title ? `${o.textContent} · ${o.title}` : o.textContent) : '';
}
function fillSelect(el, items, selected, firstLabel) {
  el.replaceChildren(new Option(firstLabel, ''), ...items.map((d) => new Option(cleanLabel(d), d.deviceId)));
  el.value = items.some((d) => d.deviceId === selected) ? selected : '';
  el.title = optionTip(el);
}

async function refreshDevices() {
  devices = fixture ? fixture.devices() : (await navigator.mediaDevices.enumerateDevices()).filter(real);
  const inputs = devices.filter((d) => d.kind === 'audioinput');
  const outputs = devices.filter((d) => d.kind === 'audiooutput');

  if (state.outputId === undefined && outputs.some((d) => d.label)) {
    const found = VIRTUAL.map((v) => outputs.find((d) => v.re.test(d.label))).find(Boolean);
    state.outputId = found ? found.deviceId : '';
    save();
    if (engine.running && !TEST && !sys.installed) await engine.setOutput(state.outputId || null);
  }

  fillSelect($('#inputId'), inputs, state.inputId, 'Системный по умолчанию');
  fillSelect($('#outputId'), outputs, state.outputId, 'Не выбран');
  fillSelect($('#monitorId'), outputs, state.monitorId, 'Системные по умолчанию');
  renderRoute();
  queueMirror(); // the names the next version matches devices by may be new
}

function renderRoute() {
  const el = $('#route');
  const out = devices.find((d) => d.kind === 'audiooutput' && d.deviceId === state.outputId);
  // Without the module the voice needs an output device: its row is marked until one that exists is chosen. With the
  // module none is needed, and the select says so rather than showing a greyed «Не выбран»
  const outSel = $('#outputId');
  outSel.closest('.field').classList.toggle('need', !sys.installed && !out);
  outSel.options[0].textContent = sys.installed ? 'Не нужен' : 'Не выбран';
  outSel.value = !sys.installed && out ? state.outputId : '';
  outSel.title = optionTip(outSel);
  $('#outputNote').hidden = !sys.installed;
  if (sys.installed) {
    el.classList.remove('warn');
    el.textContent = 'aura.txt встроена в микрофон: в Discord, OBS и играх ничего переключать не нужно, выбирайте свой обычный микрофон.';
    return;
  }
  el.classList.toggle('warn', !out);
  if (!out) {
    el.textContent = 'Выберите «Выход в приложения» — виртуальное аудиоустройство, через которое голос попадёт в Discord, OBS и игры. Если такого нет, установите бесплатный VB-Cable и выберите здесь «CABLE Input».';
    return;
  }
  const virtual = VIRTUAL.find((v) => v.re.test(out.label));
  el.textContent = virtual
    ? `Готово: в Discord, OBS или игре выберите микрофон «${virtual.mic}» — туда идёт уже обработанный голос.`
    : `Голос идёт в «${cleanLabel(out)}». Если это колонки или наушники, собеседники его не услышат — нужен виртуальный кабель (например, VB-Cable).`;
}

$('#inputId').addEventListener('change', async (e) => {
  state.inputId = e.target.value;
  save();
  // With the module the microphone opens in turn with the tray's own opening and letting go (micSwitch), never beside it.
  if (engine.running && !TEST) await (sys.installed ? micSwitch() : engine.openMic(state)).catch(() => setStatus('Не удалось открыть этот микрофон', true));
  partyDevices();
  partyCableSync(); // кабель пати берёт тот же микрофон
});
$('#outputId').addEventListener('change', async (e) => {
  state.outputId = e.target.value;
  save();
  if (!sys.installed) await engine.setOutput(state.outputId || null);
  renderRoute();
  liveStatus();
  partyCableSync(); // совпал ли «Выход в приложения» с кабелем пати
});
$('#monitorId').addEventListener('change', async (e) => {
  state.monitorId = e.target.value;
  save();
  await engine.setMonitorDevice(state.monitorId);
  engine.apply(state);
  partyDevices();
});
navigator.mediaDevices.addEventListener('devicechange', () => {
  refreshDevices();
  micPlugged();
});

document.addEventListener('change', (e) => {
  if (e.target.tagName === 'SELECT') e.target.title = optionTip(e.target);
});

/* ───────── Compare (hold) ───────── */
// «Оригинал» is on the stage, in «Тонкая настройка», in «Примерка» and in «Свой голос»: four buttons, one hold
const HOLD_BTNS = ['#compare', '#compare2', '#compareFit', '#compareCustom'].map((s) => $(s));
let held = false;
const holdCompare = (on, btn = null) => {
  if (on === held) return; // releases that were never presses change nothing
  held = on;
  for (const b of HOLD_BTNS) b.classList.toggle('held', on && b === btn);
  AuraView.compare(on);
  if (!tuning && !recording) {
    if (on) {
      setStatus('Оригинал · так звучит микрофон без обработки', false, { tone: 'tune' });
      statusHold = Infinity; // the 2-second poll leaves it alone while held
    } else if (statusHold === Infinity) {
      statusHold = 0;
      liveStatus();
    }
  }
  if (on) {
    // The processing lives in the microphone: switch it off there for as long as the button is held.
    if (sys.installed && !engine.sampleMode) holdingOriginal = true;
    else if (sampleRaw) engine.playBuffer(sampleRaw.matched || sampleRaw.buffer);
    else engine.setBypass(true);
  } else {
    // Undo both ways of bypassing, whichever one the press used: the mode may have changed meanwhile.
    holdingOriginal = false;
    if (sampleRaw && engine.sampleMode && sampleRendered) engine.playBuffer(sampleRendered);
    if (sys.installed) syncBypass();
    else engine.setBypass(false);
  }
  pushSystem();
};
for (const compareBtn of HOLD_BTNS) {
  compareBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || tuning) return; // auto-setup is measuring the raw microphone right now
    compareBtn.setPointerCapture(e.pointerId);
    holdCompare(true, compareBtn);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) compareBtn.addEventListener(ev, () => holdCompare(false));
  compareBtn.addEventListener('keydown', (e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && !tuning && holdCompare(true, compareBtn));
  compareBtn.addEventListener('keyup', () => holdCompare(false));
  compareBtn.addEventListener('blur', () => holdCompare(false));
}
addEventListener('blur', () => holdCompare(false)); // Alt+Tab while holding

/* ───────── Sample loop ─────────
 * With the module installed, the recorded sample is rendered by the module's own chain (the
 * AuraRender tool) on every change, so what loops is exactly what goes on air — denoiser,
 * broadcast compressor and all. Without the tool, the in-app chain plays it instead. */
let sampleRaw = null; // { mono: Float32Array, buffer: AudioBuffer }
let sampleRendered = null;
let sampleTimer = 0;
let sampleBusy = false;
let sampleAgain = false;
const toBuffer = (interleaved, channels) => {
  const frames = interleaved.length / channels;
  const buf = engine.ctx.createBuffer(2, frames, 48000);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    const from = Math.min(c, channels - 1);
    for (let i = 0; i < frames; i++) d[i] = interleaved[i * channels + from];
  }
  return buf;
};
async function renderSampleNow() {
  if (!sampleRaw || !engine.sampleMode) return;
  if (sampleBusy) return (sampleAgain = true);
  sampleBusy = true;
  const out = await window.auraSystem.renderSample(sampleRaw.mono.slice().buffer, systemLines(true, false));
  sampleBusy = false;
  if (out && sampleRaw && engine.sampleMode) {
    sampleRendered = toBuffer(new Float32Array(out), 2);
    // Louder always sounds better, so the untouched take is played as loud as the processed one:
    // what is compared is the tone and the cleanliness, not the volume.
    const power = (d) => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return s / d.length; };
    const lift = Math.min(10, Math.sqrt(power(sampleRendered.getChannelData(0)) / (power(sampleRaw.mono) + 1e-12)));
    let peak = 0;
    for (const s of sampleRaw.mono) peak = Math.max(peak, Math.abs(s));
    const g = Math.min(lift, 0.98 / (peak + 1e-9));
    sampleRaw.matched = toBuffer(sampleRaw.mono.map((s) => s * g), 1);
    if (!held) engine.playBuffer(sampleRendered);
  }
  if (sampleAgain) {
    sampleAgain = false;
    renderSampleNow();
  }
}
function queueSampleRender() {
  if (!sampleRaw || !engine.sampleMode) return;
  clearTimeout(sampleTimer);
  sampleTimer = setTimeout(renderSampleNow, 90);
}
// Loops a take through the module's own chain: used by «Проба» and by auto-setup's before/after.
function startSample(mono) {
  sampleRaw = { mono, buffer: toBuffer(mono, 1) };
  sampleRendered = null;
  engine.playBuffer(sampleRaw.buffer); // the raw take for the moment the first render takes
  renderSampleNow();
  syncBypass();
  pushSystem();
  renderSample();
}
const sampleBtn = $('#sample');
// «Записать пробу» is on the stage and in «Тонкая настройка»
const SAMPLE_BTNS = ['#sample', '#sample2'].map((s) => $(s));
let recLeft = 0; // seconds left of the take being recorded
// The fitting room: the user's own phrase loops, and every voice clicked is heard on it at once —
// no talking, no hearing oneself late through the headphones.
function renderFit() {
  const on = engine.sampleMode;
  // «Примерить» on the page and in the head of «Свой голос» (the page is out of reach while the sheet is open)
  for (const btn of [$('#fitBtn'), $('#fitCustom')]) {
    btn.textContent = on ? 'Закончить' : 'Примерить';
    btn.classList.toggle('live', on);
  }
  $('#fitCard').classList.toggle('on', on);
  $('#fitText').textContent = on
    ? 'Играет ваша запись. Нажимайте голоса — она сразу зазвучит по-новому. «Оригинал» возвращает ваш настоящий голос, пока его держите.'
    : `Ваша запись заиграет по кругу, а голоса будут меняться на ней по нажатию.${state.voiceF0 ? ` Девушка, Парень, Ребёнок, Великан и Демон подстроены под высоту вашего голоса (${state.voiceF0} Гц).` : ' После «Автонастройки» голоса подстроятся под высоту вашего голоса.'}`;
}
$('#fitBtn').addEventListener('click', async () => {
  if (recording || tuning) return;
  if (!engine.running) return flash('Сначала включите сферу', true);
  if (engine.sampleMode) {
    engine.stopSample();
    sampleRaw = sampleRendered = null;
    syncBypass();
    pushSystem();
    renderSample();
    liveStatus();
    return;
  }
  const stored = sys.installed && (await window.auraSystem.renderAvailable()) ? await window.auraSystem.loadTake() : null;
  if (stored) startSample(new Float32Array(stored));
  else sampleBtn.click(); // nothing recorded yet: record six seconds first
});
$('#fitCustom').addEventListener('click', () => $('#fitBtn').click()); // one handler: with no take yet it records one first
function renderSample() {
  renderFit();
  const loop = engine.sampleMode && !recording;
  for (const b of SAMPLE_BTNS) {
    b.classList.toggle('rec', recording);
    b.classList.toggle('loop', loop);
    b.querySelector('use').setAttribute('href', loop ? '#i-stop' : '#i-record');
    // The label only: the button also holds its icon
    b.querySelector('.pill-lab').textContent = recording ? `Запись… ${recLeft || 6}` : loop ? 'Остановить пробу' : 'Записать пробу';
  }
  // The take the verdict talks about has stopped playing: the card has nothing left to say
  if (!engine.sampleMode && verdictOn?.playing) hideVerdict();
}
const sampleClick = async () => {
  if (recording || !engine.running) return;
  if (engine.sampleMode) {
    engine.stopSample();
    sampleRaw = sampleRendered = null;
  } else {
    hideVerdict();
    recording = true;
    recStartedAt = 0; // set when the take really starts (after the microphone and the module are ready)
    recLeft = 6;
    renderSample();
    await syncMic(true); // shown from the tray a moment ago: the microphone may still be on its way back
    if (!engine.running || engine.parked) { // still parked: the microphone would not open (micApply said why)
      recording = false;
      pushSystem(); // a push meanwhile (a slider, a hotkey) went out with the module stepped aside for this recording
      return renderSample();
    }
    if (sys.installed) {
      // Record the raw microphone: the module steps aside, then the sample is auditioned through the in-app chain.
      pushSystem();
      await new Promise((r) => setTimeout(r, 400));
    }
    recStartedAt = performance.now();
    setStatus('Говорите · идёт запись', false, { tone: 'rec', count: 6 });
    if (DATA) console.log('[dev] sample started');
    try {
      await engine.recordSample(6, (s) => {
        recLeft = s;
        setStatus('Говорите · идёт запись', false, { tone: 'rec', count: s });
        renderSample();
      });
      sampleRaw = sampleRendered = null;
      if (sys.installed && (await window.auraSystem.renderAvailable())) {
        const b = engine.sampleBuf;
        const mono = new Float32Array(b.length);
        for (let c = 0; c < b.numberOfChannels; c++) {
          const d = b.getChannelData(c);
          for (let i = 0; i < mono.length; i++) mono[i] += d[i] / b.numberOfChannels;
        }
        window.auraSystem.saveTake(mono.slice().buffer);
        startSample(mono);
      } else {
        engine.playSample();
      }
    } catch (err) {
      console.error('sample failed:', err?.message);
    }
    recording = false;
    recLeft = 0;
  }
  syncBypass();
  pushSystem();
  renderSample();
  liveStatus();
};
for (const b of SAMPLE_BTNS) b.addEventListener('click', sampleClick);

/* ───────── Soundboard ─────────
 * A pad decodes its file to mono 48 kHz, hands it to the module (which mixes it into the
 * microphone for every program) and plays the same thing to the user's own headphones. */
const padsEl = $('#pads');
let padContext = null;
const padSources = new Set(); // everything currently playing to the user's ears
const padPlaying = new Map(); // source → pad id: which pads are sounding now (previews are not here), for aura.sounds

// The key shown on a pad: its own, or Ctrl+Alt+digit for the first nine.
const padKey = (pad, index) => pad.key || (index < 9 ? `Ctrl+Alt+${index + 1}` : '');
// On the pad itself only the final key fits; the full combination is in the tooltip and the menu.
const KEY_NAMES = { PageDown: 'PgDn', PageUp: 'PgUp', Insert: 'Ins', Space: 'Пробел', Left: '←', Right: '→', Up: '↑', Down: '↓' };
const shortKey = (accel) => {
  const key = accel.split('+').pop();
  return KEY_NAMES[key] || key.replace(/^num/, 'Num');
};

// A stable colour per sound, so the board reads at a glance and a pad keeps its colour when it moves.
const hueOf = (text) => {
  let h = 7;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
};
let dragFrom = -1;
let padsDrawn = false; // no entrance on the very first paint
function renderPads() {
  const before = new Map([...padsEl.children].map((el) => [el._pad, el.getBoundingClientRect()]));
  // Sounds with the same name get a number on screen (the stored name is left alone), so two
  // "Bruh" pads can be told apart: the second one carries №2, the third №3.
  const seen = new Map();
  const copies = state.pads.map((pad) => {
    const key = pad.name.trim().toLowerCase();
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    return n;
  });
  padsEl.replaceChildren(
    ...state.pads.map((pad, index) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pad';
      b._pad = pad;
      b.style.setProperty('--h', hueOf(pad.name));
      const accel = padKey(pad, index);
      if (accel) {
        const key = document.createElement('kbd');
        key.textContent = shortKey(accel);
        key.classList.toggle('failed', hotkeyFailed.has(accel));
        b.append(key);
      }
      const label = document.createElement('span');
      label.className = 'pad-name';
      label.dir = 'auto';
      label.textContent = pad.name;
      if (copies[index] > 1) {
        // Its own corner badge: a suffix on the name would be the first thing truncation cuts off.
        const copy = document.createElement('i');
        copy.className = 'pad-copy';
        copy.textContent = `№${copies[index]}`;
        b.append(copy);
      }
      b.append(label);
      b.title = `${pad.name}${copies[index] > 1 ? ` (№${copies[index]})` : ''}${accel ? ' · ' + accel : ''}${hotkeyFailed.has(accel) ? ' (занята другой программой)' : ''} — правый клик: имя, клавиша, удаление; перетащите, чтобы переставить`;
      b.addEventListener('click', () => playPad(pad));
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openPadMenu(pad, e.clientX, e.clientY);
      });
      // Drag to reorder.
      b.draggable = true;
      b.addEventListener('dragstart', (e) => {
        dragFrom = index;
        e.dataTransfer.effectAllowed = 'move';
        requestAnimationFrame(() => b.classList.add('dragging')); // after the drag image is taken, so the ghost is not faded
      });
      b.addEventListener('dragend', () => {
        dragFrom = -1;
        b.classList.remove('dragging');
      });
      b.addEventListener('dragover', (e) => {
        if (dragFrom < 0 || dragFrom === index) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        b.classList.add(dragFrom < index ? 'drop-after' : 'drop-before'); // which side it will land on
      });
      b.addEventListener('dragleave', () => b.classList.remove('drop-before', 'drop-after'));
      b.addEventListener('drop', (e) => {
        e.preventDefault();
        if (dragFrom < 0 || dragFrom === index) return;
        const [moved] = state.pads.splice(dragFrom, 1);
        state.pads.splice(index, 0, moved);
        dragFrom = -1; // the dragged element is about to be replaced and may never get its dragend
        padsChanged();
      });
      return b;
    })
  );
  // Show the change as movement: pads slide from where they were, a new one fades in.
  if (padsDrawn && !calm() && windowVisible && padsEl.offsetParent) {
    for (const el of padsEl.children) {
      const was = before.get(el._pad);
      if (!was) {
        el.animate([{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'none' }], { duration: 250, easing: 'cubic-bezier(0, 0, 0, 1)' });
        continue;
      }
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 250, easing: 'cubic-bezier(0, 0, 0, 1)' });
    }
  }
  padsDrawn = true;
  markPadsPlaying();
  $('#padsEmpty').hidden = state.pads.length > 0;
  $('#padsCount').textContent = state.pads.length ? `${state.pads.length} ${plural(state.pads.length, 'звук', 'звука', 'звуков')}` : '';
  // Warm the first pads up in the background, so even their first press is instant.
  for (const pad of state.pads.slice(0, 12)) padSamples(pad).catch(() => {});
}
// The pads sounding now carry a ring in their colour. Called wherever padPlaying changes, and at once on a stop: the
// stopped sources' `ended` comes later (or never, with the context suspended), the rings must not wait for it.
function markPadsPlaying() {
  const on = new Set(padPlaying.values());
  for (const el of padsEl.children) el.classList.toggle('playing', on.has(String(el._pad.id)));
}
// An icon from the sprite, for rows built here (`<svg class="i"><use href="#i-…"/></svg>`)
function icon(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', id);
  svg.append(use);
  return svg;
}
// 1 звук, 2 звука, 5 звуков; 11–14 звуков; 21 звук
function plural(n, one, few, many) {
  const d = n % 10;
  const dd = n % 100;
  return d === 1 && dd !== 11 ? one : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
}
// A steady "move" cursor across the gaps between pads; a drop there simply does nothing.
padsEl.addEventListener('dragover', (e) => {
  if (dragFrom < 0) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
});
function padsChanged() {
  save();
  renderPads();
  renderCatalog();
  syncHotkeys();
  publishHubState();
}

/* A small menu for one pad: rename, give it a key, remove it. */
let padMenu = null;
function closePadMenu() {
  padMenu?.remove();
  padMenu = null;
  stopCapture();
}
function openPadMenu(pad, x, y) {
  closePadMenu();
  const menu = (padMenu = document.createElement('div'));
  menu.className = 'menu';

  const name = document.createElement('input');
  name.type = 'text';
  name.value = pad.name;
  name.maxLength = 40;
  name.setAttribute('aria-label', 'Название звука');
  const rename = () => {
    const value = name.value.trim();
    if (value && value !== pad.name) {
      pad.name = value;
      padsChanged();
    }
  };
  name.addEventListener('change', rename);
  name.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      rename();
      closePadMenu();
    }
  });

  const key = document.createElement('button');
  key.type = 'button';
  const keyLabel = () => (key.textContent = `Клавиша: ${pad.key || padKey(pad, state.pads.indexOf(pad)) || 'нет'}`);
  keyLabel();
  key.addEventListener('blur', stopCapture); // clicking elsewhere must not leave the keyboard captured
  key.addEventListener('click', () => {
    key.textContent = 'Нажмите сочетание… (Esc — отмена, Backspace — убрать)';
    captureHotkey((accel) => {
      if (accel !== null) {
        if (accel) delete state.pads.find((p) => p !== pad && p.key === accel)?.key; // a key belongs to one pad
        if (accel) pad.key = accel;
        else delete pad.key;
        padsChanged();
      }
      keyLabel();
    });
  });

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'danger';
  remove.textContent = 'Убрать звук';
  remove.addEventListener('click', () => {
    state.pads = state.pads.filter((p) => p !== pad);
    padCache.delete(pad.id);
    window.auraSystem.removeSound(pad.id);
    closePadMenu();
    padsChanged();
  });

  menu.append(name, key, remove);
  document.body.append(menu);
  // offsetWidth, not getBoundingClientRect: the entrance animation is holding the menu at 94 % right now.
  const left = Math.max(12, Math.min(x, innerWidth - menu.offsetWidth - 12));
  const safe = AuraView.safeArea(); // below the island, above the dock
  const top = Math.max(safe.top, Math.min(y, safe.bottom - menu.offsetHeight));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  menu.style.transformOrigin = `${x - left}px ${y - top}px`; // grows out of the cursor even when clamped
  name.select();
}
addEventListener('pointerdown', (e) => {
  if (!padMenu || padMenu.contains(e.target)) return;
  padMenu.querySelector('input')?.dispatchEvent(new Event('change')); // clicking away keeps a typed name
  closePadMenu();
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && padMenu) closePadMenu(); // during key capture the capturing handler takes Esc first
});
addEventListener('blur', () => closePadMenu());

function stopLocalPad() {
  for (const source of padSources) {
    try {
      source.stop();
    } catch {}
  }
  padSources.clear();
  padPlaying.clear();
  markPadsPlaying();
  publishHubState();
}

// Any audio file → mono 48 kHz, at most 20 s, normalised so every sound is equally loud.
async function decodeSound(bytes) {
  // An offline context at 48 kHz resamples whatever the file is to the rate the module wants.
  const decoded = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const length = Math.min(decoded.length, 48000 * 20);
  const mono = new Float32Array(length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const data = decoded.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += data[i] / decoded.numberOfChannels;
  }
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(mono[i]));
  if (peak > 0) for (let i = 0; i < length; i++) mono[i] *= 0.7 / peak;
  return mono;
}

// Play to the user's own ears only (headphones chosen in Settings). Returns the source node.
async function playLocal(mono, onEnded, exclusive = false) {
  if (exclusive) stopLocalPad(); // previews replace each other; pads pile up, like on a real soundboard
  padContext ??= new AudioContext({ sampleRate: 48000 });
  await padContext.setSinkId(state.monitorId || '').catch(() => {});
  const buffer = padContext.createBuffer(1, mono.length, 48000);
  buffer.copyToChannel(mono, 0);
  const gain = padContext.createGain();
  gain.gain.value = (state.clipGain / 100) * 0.8;
  const source = padContext.createBufferSource();
  source.buffer = buffer;
  source.connect(gain).connect(padContext.destination);
  source.onended = () => {
    padSources.delete(source);
    onEnded?.();
  };
  source.start();
  padSources.add(source);
  return source;
}

// Decoded pads, ready to fire: the second press of a pad costs no reading or decoding at all.
const padCache = new Map();
async function padSamples(pad) {
  if (padCache.has(pad.id)) return padCache.get(pad.id);
  const bytes = await window.auraSystem.readSound(pad.id);
  if (!bytes) return null;
  const mono = await decodeSound(bytes);
  padCache.set(pad.id, mono);
  if (padCache.size > 60) padCache.delete(padCache.keys().next().value);
  return mono;
}

// The soundboard is its own thing: it does not need voice processing switched on. The module
// mixes the sound into the microphone whenever any program is recording from it.
// Returns what went wrong reading the file (for the hub's sounds.play), or null.
async function playPad(pad) {
  let mono;
  try {
    mono = await padSamples(pad);
  } catch {
    flash('Не получилось прочитать этот файл как звук.', true);
    return 'не получилось прочитать файл этого звука';
  }
  if (!mono) {
    flash('Файл этого звука не найден.', true);
    return 'файл этого звука не найден';
  }
  let source = null;
  const ended = () => {
    padPlaying.delete(source);
    markPadsPlaying();
    publishHubState();
  };
  playLocal(mono, ended).then((s) => {
    source = s;
    padPlaying.set(s, String(pad.id));
    markPadsPlaying();
    publishHubState();
  });
  if (!sys.installed) return flash('Звук слышите только вы. Чтобы он шёл в микрофон, встройте модуль в «Настройках».', 'warn'), null;
  if (!(await window.auraSystem.writeClip(mono))) return flash('Не удалось передать звук модулю.', true), null;
  state.playId++;
  save();
  pushSystem();
  return null;
}

$('#padAdd').addEventListener('click', async () => {
  const added = await window.auraSystem.addSounds();
  if (!added?.length) return;
  state.pads.push(...added);
  padsChanged();
});
$('#padClown').addEventListener('click', async () => {
  const found = await window.auraSystem.importClownfish();
  if (found === null) return flash('Clownfish на этом компьютере не найден', true);
  // Skip what was brought over before: the same button twice must not double the board.
  const have = new Set(state.pads.filter((p) => p.source === 'clownfish').map((p) => p.name));
  const fresh = found.filter((p) => !have.has(p.name));
  for (const p of found) if (!fresh.includes(p)) window.auraSystem.removeSound(p.id);
  if (!fresh.length) return flash('Звуки из Clownfish уже перенесены');
  state.pads.push(...fresh);
  padsChanged();
  flash(`Перенесено звуков из Clownfish: ${fresh.length}`, false, 5000);
});
function stopPads() {
  state.playStop++;
  save();
  pushSystem();
  stopLocalPad();
}
$('#padStop').addEventListener('click', stopPads);
{
  const volume = $('#padVolume');
  volume.value = state.clipGain;
  fill(volume);
  volume.addEventListener('input', () => {
    state.clipGain = Number(volume.value);
    fill(volume);
    save();
    pushSystem();
  });
}

/* ───────── Ready voices ─────────
 * One tap changes who you sound like. These sit on top of the character and the sliders, and
 * live in the module, so every program hears them. Values are the module's own units.
 * `fxnatural` = move the pitch but keep the timbre: a different person, not a cartoon. */
const FX_ZERO = { fxpitch: 0, fxnatural: 0, fxformant: 0, fxring: 0, fxringmix: 0, fxecho: 0, fxechofb: 0, fxechomix: 0, fxphone: 0, fxdrive: 0, fxtrem: 0, fxtremdepth: 0, fxlp: 0, fxspace: 0, fxchorus: 0, fxcrush: 0, fxmutate: 0 };
// Each voice shows a line glyph (the sprite's fx-… symbols) in a well tinted by its group's hue. «Обычный голос» and
// «Свой» keep their own two glyphs (static markup, drawn on the same 24-unit grid) in neutral grey.
const SYMBOLS = {
  mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
};
// The four groups of the grid; the legend above it names them (index.html .fx-legend)
const FX_GROUP_HUE = { pitch: 205, char: 285, space: 38, tech: 165 };
// In groups, in this order: the tray menu «Эффект ▸» and core.txt's effects list follow it too. The dev recorder
// clicks «Робот» as the 11th tile and «Пещера» as the 16th (scripts/record/scenes.js): keep them there.
const VOICES = {
  none: { name: 'Обычный голос', hint: 'Без эффекта', icon: 'mic', p: {} },
  girl: { name: 'Девушка', hint: 'Выше и легче тембром', group: 'pitch', icon: 'fx-girl', p: { fxpitch: 5, fxnatural: 1, fxformant: 2.8 }, fit: [215, 0.5] },
  guy: { name: 'Парень', hint: 'Ниже и плотнее тембром', group: 'pitch', icon: 'fx-boy', p: { fxpitch: -4, fxnatural: 1, fxformant: -2.4 }, fit: [105, 0.55] },
  kid: { name: 'Ребёнок', hint: 'Высокий и маленький', group: 'pitch', icon: 'fx-kid', p: { fxpitch: 8, fxnatural: 1, fxformant: 4 }, fit: [300, 0.45] },
  higher: { name: 'Выше', hint: 'Тот же человек, тоньше', group: 'pitch', icon: 'fx-up', p: { fxpitch: 3, fxnatural: 1 } },
  lower: { name: 'Ниже', hint: 'Тот же человек, глубже', group: 'pitch', icon: 'fx-down', p: { fxpitch: -3, fxnatural: 1 } },
  helium: { name: 'Гелий', hint: 'Как после шарика', group: 'pitch', icon: 'fx-helium', p: { fxpitch: 7 } },
  chipmunk: { name: 'Бурундук', hint: 'Совсем тоненький', group: 'pitch', icon: 'fx-chip', p: { fxpitch: 11 } },
  giant: { name: 'Великан', hint: 'Низкий и большой', group: 'pitch', icon: 'fx-giant', p: { fxpitch: -6 }, fit: [75] },
  demon: { name: 'Демон', hint: 'Низко, с хрипом и залом', group: 'char', icon: 'fx-demon', p: { fxpitch: -8, fxdrive: 30, fxspace: 50 }, fit: [68] },
  robot: { name: 'Робот', hint: 'Металлический, ровный', group: 'char', icon: 'fx-robot', p: { fxring: 55, fxringmix: 85 } },
  alien: { name: 'Пришелец', hint: 'Звенящий, не отсюда', group: 'char', icon: 'fx-alien', p: { fxring: 190, fxringmix: 60, fxpitch: 3 } },
  ghost: { name: 'Призрак', hint: 'Глухой, далёкий, с эхом', group: 'char', icon: 'fx-ghost', p: { fxpitch: -2, fxlp: 2200, fxecho: 180, fxechofb: 55, fxechomix: 50, fxspace: 90, fxchorus: 40 } },
  mutant: { name: 'Мутант', hint: 'Высота скачет сама', group: 'char', icon: 'fx-dice', p: { fxmutate: 100 } },
  hall: { name: 'Собор', hint: 'Большой гулкий зал', group: 'space', icon: 'fx-church', p: { fxspace: 100 } },
  cave: { name: 'Пещера', hint: 'Долгое эхо', group: 'space', icon: 'fx-cave', p: { fxecho: 260, fxechofb: 50, fxechomix: 45, fxspace: 80 } },
  underwater: { name: 'Под водой', hint: 'Глухо и с бульканьем', group: 'space', icon: 'fx-water', p: { fxlp: 600, fxtrem: 5, fxtremdepth: 50 } },
  chorus: { name: 'Хор', hint: 'Вас становится несколько', group: 'space', icon: 'fx-choir', p: { fxchorus: 55 } },
  clone: { name: 'Клоны', hint: 'Толпа одинаковых голосов', group: 'space', icon: 'fx-clones', p: { fxchorus: 100, fxecho: 45, fxechofb: 10, fxechomix: 25 } },
  shaky: { name: 'Дрожащий', hint: 'Голос трясётся', group: 'space', icon: 'fx-shake', p: { fxtrem: 8, fxtremdepth: 70 } },
  phone: { name: 'Телефон', hint: 'Узкая полоса, как в трубке', group: 'tech', icon: 'fx-phone', p: { fxphone: 1 } },
  radio: { name: 'Рация', hint: 'Трубка с перегрузом', group: 'tech', icon: 'fx-radio', p: { fxphone: 1, fxdrive: 55 } },
  megaphone: { name: 'Мегафон', hint: 'Громкоговоритель на площади', group: 'tech', icon: 'fx-megaphone', p: { fxphone: 1, fxdrive: 80, fxecho: 90, fxechofb: 20, fxechomix: 25 } },
  atari: { name: 'Приставка', hint: 'Восемь бит, как в старой игре', group: 'tech', icon: 'fx-console', p: { fxcrush: 70 } },
  custom: { name: 'Свой', hint: 'Соберите из ручек', icon: 'sliders', p: null },
};
// The knobs of the user's own voice, in plain words; customFx() turns them into module values.
const CUSTOM_KNOBS = [
  { id: 'pitch', name: 'Тон', hint: 'Ниже или выше, в полутонах', min: -12, max: 12, signed: true },
  { id: 'formant', name: 'Тембр', hint: '«Размер» голоса: меньше или больше', min: -5, max: 5, signed: true },
  { id: 'robot', name: 'Робот', hint: 'Металлический призвук' },
  { id: 'drive', name: 'Искажение', hint: 'Хрип и перегруз' },
  { id: 'echo', name: 'Эхо', hint: 'Повторы после слов' },
  { id: 'space', name: 'Зал', hint: 'Гулкое помещение' },
  { id: 'trem', name: 'Дрожь', hint: 'Голос трясётся' },
  { id: 'phone', name: 'Трубка', hint: 'Узкая полоса, как в телефоне', max: 1, toggle: true },
];
function customFx() {
  const c = state.fxCustom;
  return {
    fxpitch: c.pitch,
    fxformant: c.formant,
    // Small shifts sound like a person when the timbre is kept; big ones are meant to be cartoonish.
    fxnatural: c.formant !== 0 || (c.pitch !== 0 && Math.abs(c.pitch) <= 6) ? 1 : 0,
    fxring: c.robot ? 55 : 0,
    fxringmix: c.robot,
    fxdrive: c.drive,
    fxecho: c.echo ? 220 : 0,
    fxechofb: c.echo ? 45 : 0,
    fxechomix: Math.round(c.echo * 0.6),
    fxspace: c.space,
    fxtrem: c.trem ? 7 : 0,
    fxtremdepth: c.trem,
    fxphone: c.phone ? 1 : 0,
  };
}
// "A girl", "a guy", "a giant" are places on the pitch scale, not distances: from a low voice the
// way to a girl's is long, from a high one short. Once auto-setup has measured the speaking pitch,
// these voices aim at their place from it (and move the timbre in proportion); until then they
// use their fixed step.
function voiceParams(id) {
  const voice = VOICES[id] || VOICES.none;
  if (!voice.fit || !state.voiceF0) return voice.p;
  const [target, timbreShare] = voice.fit;
  const st = clamp(Math.round(12 * Math.log2(target / state.voiceF0)), -12, 12);
  const p = { ...voice.p, fxpitch: st };
  if (voice.p.fxnatural) p.fxformant = clamp(Math.round(st * timbreShare * 10) / 10, -5, 5);
  return p;
}
function fxValues() {
  return { ...FX_ZERO, ...(state.fx === 'custom' ? customFx() : voiceParams(state.fx)) };
}
function selectVoice(id) {
  state.fx = VOICES[id] ? id : 'none';
  save();
  applyAll();
  renderVoices();
  liveStatus();
  reportToTray();
  publishHubState();
}

const voicesEl = $('#voices');
const voiceTiles = {};
for (const [id, voice] of Object.entries(VOICES)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'voice';
  b.dataset.id = id;
  b.setAttribute('role', 'radio');
  b.style.setProperty('--c', voice.group ? `hsl(${FX_GROUP_HUE[voice.group]} 75% 58%)` : '#8e8e93'); // the well and the checked tile
  const icon = document.createElement('span');
  icon.className = 'voice-icon';
  // static markup: a glyph of the sprite, or one of the two of the table above
  icon.innerHTML = SYMBOLS[voice.icon] ? `<svg class="i" viewBox="0 0 24 24">${SYMBOLS[voice.icon]}</svg>` : `<svg class="i"><use href="#${voice.icon}"/></svg>`;
  icon.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.className = 'voice-text';
  const name = document.createElement('b');
  name.textContent = voice.name;
  const hint = document.createElement('small');
  text.append(name, hint);
  const key = document.createElement('kbd');
  b.append(icon, text, key);
  b.addEventListener('click', () => {
    selectVoice(id);
    if (id === 'custom') AuraView.openSheet('custom', b); // its knobs; hotkeys and core.txt never open it
  });
  // Right-click: give this voice a key of its own.
  b.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    hint.textContent = 'Нажмите сочетание… Esc — отмена';
    b.focus();
    captureHotkey((accel) => {
      if (accel !== null) {
        for (const other of Object.keys(state.fxKeys)) if (state.fxKeys[other] === accel) delete state.fxKeys[other]; // one key, one voice
        if (accel) state.fxKeys[id] = accel;
        else delete state.fxKeys[id];
        save();
        syncHotkeys();
      }
      renderVoices();
    });
  });
  b.addEventListener('blur', stopCapture);
  voiceTiles[id] = { b, hint, key };
  voicesEl.append(b);
}

// The editor for "Свой": a few knobs in plain words.
const knobsEl = $('#fxKnobs');
const knobSyncs = []; // each knob back to state.fxCustom (a dev fixture replaces it after the knobs are built)
const renderKnobs = () => knobSyncs.forEach((sync) => sync());
for (const knob of CUSTOM_KNOBS) {
  if (knob.toggle) {
    const row = document.createElement('label');
    row.className = 'switch';
    row.innerHTML = `<span><b>${knob.name}</b><small>${knob.hint}</small></span><input type="checkbox" role="switch"><i></i>`;
    const box = row.querySelector('input');
    const sync = () => (box.checked = !!state.fxCustom[knob.id]);
    sync();
    knobSyncs.push(sync);
    box.addEventListener('change', () => {
      state.fxCustom[knob.id] = box.checked ? 1 : 0;
      applyAll();
      save();
      liveStatus();
    });
    knobsEl.append(row);
    continue;
  }
  const label = document.createElement('label');
  label.className = 'slider';
  label.innerHTML = `<span><b>${knob.name}</b><em></em></span><input type="range" min="${knob.min ?? 0}" max="${knob.max ?? 100}" step="1"><small>${knob.hint}</small>`;
  const input = label.querySelector('input');
  const value = label.querySelector('em');
  const showKnob = () => {
    const v = Number(input.value);
    value.textContent = knob.signed && v > 0 ? `+${v}` : String(v).replace('-', '−');
    fill(input);
  };
  const sync = () => {
    input.value = state.fxCustom[knob.id] ?? 0;
    showKnob();
  };
  sync();
  knobSyncs.push(sync);
  input.addEventListener('input', () => {
    state.fxCustom[knob.id] = Number(input.value);
    showKnob();
    applyAll();
    save();
    liveStatus();
  });
  knobsEl.append(label);
}

function renderVoices() {
  if (!VOICES[state.fx]) state.fx = 'none';
  for (const [id, tile] of Object.entries(voiceTiles)) {
    const accel = state.fxKeys[id] || '';
    tile.b.setAttribute('aria-checked', String(id === state.fx));
    tile.hint.textContent = VOICES[id].hint;
    tile.key.textContent = accel ? shortKey(accel) : '';
    tile.key.hidden = !accel;
    tile.key.classList.toggle('failed', hotkeyFailed.has(accel));
    tile.b.title = `${VOICES[id].name}${accel ? ' · ' + accel + (hotkeyFailed.has(accel) ? ' (занята другой программой)' : '') : ''} — правый клик: назначить клавишу`;
  }
  // «Свой голос» belongs to «Свой»: a hotkey, core.txt or the chip's ✕ that picks another voice closes it
  if (state.fx !== 'custom' && AuraView.isOpen('custom')) AuraView.closeSheets();
  // The effects run inside the microphone module, on the processed voice: when they cannot, an amber line says why
  const problem = !sys.installed ? 'Нужен модуль в микрофоне: встройте его в «Настройках».' : !engine.running ? 'Включите сферу — эффекты накладываются на обработанный голос.' : '';
  $('#fxNote').hidden = !problem;
  $('#fxNoteText').textContent = problem;
  $('#fxNoteDo').textContent = !sys.installed ? 'Открыть настройки' : 'Включить';
  $('#fxNoteDo').hidden = !problem;
  // The current voice is always in sight: under the name on «Голос», over the orb in the nest elsewhere. The ✕ is CSS.
  const off = state.fx === 'none';
  $('#fxChip').hidden = $('#fxChipMini').hidden = off;
  $('#fxChip').textContent = `Эффект: ${VOICES[state.fx].name}`;
  $('#fxChipMini').textContent = VOICES[state.fx].name;
  renderChain();
}
for (const id of ['#fxChip', '#fxChipMini']) $(id).addEventListener('click', () => selectVoice('none'));
$('#fxNoteDo').addEventListener('click', () => (sys.installed ? setPower(true) : showTab('setup')));

/* ───────── Hotkeys ─────────
 * Global shortcuts live in the main process; this side decides what they are. */
let hotkeyFailed = new Set(); // combinations Windows refused (another program owns them)
let capturing = null;

function accelFromEvent(e) {
  const c = e.code;
  let key = null;
  if (/^Key[A-Z]$/.test(c)) key = c[3];
  else if (/^Digit\d$/.test(c)) key = c[5];
  else if (/^F\d{1,2}$/.test(c)) key = c;
  else if (/^Numpad\d$/.test(c)) key = 'num' + c[6];
  else if (['Space', 'Home', 'End', 'PageUp', 'PageDown', 'Insert'].includes(c)) key = c;
  else if (/^Arrow/.test(c)) key = c.slice(5);
  if (!key) return null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!mods.length && !/^F\d/.test(key)) return null; // a bare letter would hijack typing everywhere
  return [...mods, key].join('+');
}
// done(accel): a combination, '' to clear, or null when cancelled.
function captureHotkey(done) {
  stopCapture();
  capturing = done;
}
function stopCapture() {
  const done = capturing;
  capturing = null;
  done?.(null);
}
addEventListener(
  'keydown',
  (e) => {
    if (!capturing) return;
    e.preventDefault();
    e.stopPropagation();
    const done = capturing;
    if (e.key === 'Escape') {
      capturing = null;
      return done(null);
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      capturing = null;
      return done('');
    }
    const accel = accelFromEvent(e);
    if (!accel) return; // still holding modifiers
    capturing = null;
    done(accel);
  },
  true
);

async function syncHotkeys() {
  if (!window.auraSystem?.setHotkeys || TEST) return;
  // padNames — для страницы «Клавиши» в core.txt: там у звука видно его название
  const failed = await window.auraSystem.setHotkeys({ power: state.hotkeys.power, mute: state.hotkeys.mute, pads: state.pads.map((p) => p.key || null), padNames: state.pads.map((p) => p.name), voices: Object.entries(state.fxKeys) });
  const next = new Set(fixture ? fixture.failedHotkeys : failed || []);
  const changed = next.size !== hotkeyFailed.size || [...next].some((accel) => !hotkeyFailed.has(accel));
  hotkeyFailed = next;
  renderHotkeys();
  renderVoices();
  if (changed) renderPads(); // not a second rebuild of the whole grid for nothing
}
function renderHotkeys() {
  for (const id of ['power', 'mute']) {
    const accel = state.hotkeys[id];
    const button = $(`#key-${id}`);
    const failed = hotkeyFailed.has(accel);
    // One key cap per part, named like the pads' badge («PgDn», «Num7»); the tooltip keeps the whole accelerator
    if (accel) {
      button.replaceChildren(...accel.split('+').map((p) => {
        const k = document.createElement('kbd');
        k.textContent = KEY_NAMES[p] || p.replace(/^num/, 'Num');
        return k;
      }));
    } else button.textContent = 'Не задана';
    button.title = accel || '';
    button.classList.toggle('failed', failed);
    const note = $(`#note-${id}`);
    note.classList.remove('hint');
    note.textContent = failed ? 'Занята другой программой — выберите другую' : '';
  }
  $('#muteKey').textContent = state.hotkeys.mute ? ` · ${state.hotkeys.mute}` : '';
  renderMuteTitle();
  renderMute(); // the power key in the orb's and the puck's tooltips
}
for (const id of ['power', 'mute']) {
  $(`#key-${id}`).addEventListener('blur', stopCapture); // clicking elsewhere must not leave the keyboard captured
  $(`#key-${id}`).addEventListener('click', (e) => {
    const button = e.currentTarget;
    captureHotkey((accel) => {
      if (accel !== null) {
        state.hotkeys[id] = accel;
        save();
        syncHotkeys();
      } else {
        renderHotkeys();
      }
    });
    // After captureHotkey: ending an earlier capture redraws the keys. The field asks for the keys; the line under it
    // says how to back out, in grey (red is for a key another program holds, and that waits until the capture ends)
    button.textContent = 'Нажмите сочетание…';
    button.classList.remove('failed');
    const note = $(`#note-${id}`);
    note.classList.add('hint');
    note.textContent = 'Esc — отмена, Backspace — убрать';
  });
}

$('#keysSounds').addEventListener('click', () => showTab('sounds'));

/* ───────── Microphone for the module ───────── */
async function loadCaptureDevices() {
  if (!window.auraSystem?.captureDevices || TEST) return;
  captureDevices = fixture ? fixture.captureDevices : (await window.auraSystem.captureDevices()) || [];
  const select = $('#sysDevice');
  select.replaceChildren(...captureDevices.map((d) => new Option(d.name, d.guid)));
  const current = captureDevices.find((d) => d.current);
  if (current) select.value = current.guid;
  select.title = optionTip(select);
  renderSystem();
  renderMic();
  applyAll(); // the profile follows the microphone's name
}
$('#sysDevice').addEventListener('change', () => renderSystem());

/* ───────── First steps ───────── */
function renderGuide() {
  const guide = $('#guide');
  // The auto-setup result takes its place under the orb while it shows (this runs every 2 s with the poll)
  guide.hidden = state.onboarded || TEST || !!verdictOn;
  if (guide.hidden) return;
  $('#guide1').classList.toggle('done', sys.installed);
  $('#guide2').classList.toggle('done', state.tuned);
  $('#guide3').classList.toggle('done', state.preset !== 'studio');
}
$('#guideClose').addEventListener('click', (e) => {
  const guide = $('#guide');
  const close = () => {
    guide.style.overflow = '';
    state.onboarded = true; // only now, so the periodic re-render cannot hide the card mid-collapse
    save();
    renderGuide();
  };
  if (calm()) return close();
  e.currentTarget.disabled = true;
  guide.style.overflow = 'hidden';
  guide
    .animate(
      [
        { height: `${guide.offsetHeight}px`, opacity: 1, marginBottom: getComputedStyle(guide).marginBottom },
        { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, marginBottom: '0px' },
      ],
      { duration: 250, easing: 'cubic-bezier(0, 0, 0, 1)' }
    )
    .finished.then(close, close);
});
$('#guideGo').addEventListener('click', () => showTab('setup'));

/* ───────── Catalogue (UwUpad) ─────────
 * Browse and search the site's sounds without leaving the window: listen first (only you
 * hear the preview), then one click puts the sound on a pad. */
const catalog = { feed: 'popular', query: '', items: [], total: 0, loading: false, error: false, started: false, previewing: null, request: 0 };
const catalogPlays = new Map(); // item id → its play buttons (the first three have one in the drawer and one in the teaser)
function markPreview() {
  for (const [id, buttons] of catalogPlays) {
    for (const b of buttons) {
      b.classList.toggle('on', catalog.previewing === id);
      b.querySelector('use').setAttribute('href', catalog.previewing === id ? '#i-stop' : '#i-play');
    }
  }
}
const catalogList = $('#catalogList');
const ctRows = $('#ctRows');
const compact = new Intl.NumberFormat('ru', { notation: 'compact', maximumFractionDigits: 1 });
const formatCount = (n) => (Number.isFinite(n) && n >= 0 ? compact.format(n) : '0'); // 1340327 → «1,3 млн»
const formatDuration = (s) => (!(s >= 1) ? '<1 с' : s < 60 ? `${Math.round(s)} с` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
const catalogNote = (text) => ($('#catalogNote').textContent = text);

async function loadCatalog(reset) {
  if (catalog.loading && !reset) return; // "show more" waits its turn; a new search or feed supersedes
  const request = ++catalog.request;
  catalog.loading = true;
  catalog.error = false;
  if (reset) {
    catalog.items = [];
    $('#catalogTeaser').hidden = true; // until the answer: no rows from the last search under the new one
    renderCatalog(); // the placeholder rows, not the last list
  }
  catalogNote('Загружаю…');
  const res = await (fixture ? Promise.resolve(fixture.catalog(catalog)) : window.auraSystem.catalog({ feed: catalog.feed, query: catalog.query, offset: catalog.items.length })).catch((err) => {
    console.error('catalog failed:', err?.message);
    return null;
  });
  if (request !== catalog.request) return; // a newer request went out while this one was on its way
  catalog.loading = false;
  if (!res || res.error) {
    catalog.error = true;
    return renderCatalog();
  }
  catalog.items.push(...res.items);
  catalog.total = res.total;
  renderCatalog();
}

// One item: ▶/■ (only you hear it), its title, its numbers, «Добавить». In the drawer a `.catalog-row`; in the teaser on
// the page a `.ct-row` with no numbers — never the drawer's classes, which main.js's shot summary counts.
function catalogRow(item, mine, { teaser = false } = {}) {
  const row = document.createElement('div');
  row.className = teaser ? 'ct-row' : 'catalog-row';
  const play = document.createElement('button');
  play.type = 'button';
  play.className = teaser ? 'ct-play' : 'catalog-play';
  play.setAttribute('aria-label', `Прослушать «${item.title}»`);
  play.append(icon('#i-play'));
  play.addEventListener('click', () => previewSound(item));
  (catalogPlays.get(item.id) ?? catalogPlays.set(item.id, new Set()).get(item.id)).add(play);
  const title = document.createElement('span');
  title.className = teaser ? 'ct-title' : 'catalog-title';
  title.textContent = item.title.trim() || 'Без названия';
  title.title = title.textContent;
  title.dir = 'auto';
  row.append(play, title);
  if (!teaser) {
    const meta = document.createElement('span');
    meta.className = 'catalog-meta';
    meta.textContent = [item.explicit ? '18+' : '', item.loud ? 'громкий' : '', formatDuration(item.duration), `♥ ${formatCount(item.likes)}`].filter(Boolean).join(' · ');
    row.append(meta);
  }
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'pill small';
  const have = mine.has(`uwu:${item.id}`);
  add.textContent = have ? 'Добавлен' : 'Добавить';
  add.disabled = have;
  add.addEventListener('click', async () => {
    add.disabled = true;
    add.textContent = 'Скачиваю…';
    const pad = await window.auraSystem.catalogAdd(item);
    if (!pad) {
      add.disabled = false;
      add.textContent = 'Добавить';
      return flash('Не удалось скачать этот звук.', true);
    }
    state.pads.push(pad);
    padsChanged();
  });
  row.append(add);
  return row;
}
function renderCatalog() {
  if (!catalog.started) return;
  const mine = new Set(state.pads.map((p) => p.source));
  // The rebuild replaces the button that was just pressed; give the keyboard focus back to its successor (in the
  // drawer and in the teaser, each with its own place).
  const focusIn = (box) => (box.contains(document.activeElement) ? [...box.querySelectorAll('button')].indexOf(document.activeElement) : -1);
  const listAt = focusIn(catalogList);
  const teaserAt = focusIn(ctRows);
  catalogPlays.clear();
  catalogList.replaceChildren(...(catalog.items.length ? catalog.items.map((item) => catalogRow(item, mine)) : catalogState()));
  ctRows.replaceChildren(...catalog.items.slice(0, 3).map((item) => catalogRow(item, mine, { teaser: true })));
  markPreview();
  $('#catalogTeaser').hidden = !catalog.items.length; // loading, nothing found or no answer: the drawer's note says which
  if (listAt >= 0) catalogList.querySelectorAll('button')[listAt]?.focus({ preventScroll: true });
  if (teaserAt >= 0) ctRows.querySelectorAll('button')[teaserAt]?.focus({ preventScroll: true });
  $('#catalogMore').hidden = !catalog.items.length || catalog.items.length >= catalog.total;
  // With rows on screen the footer says it (a failed «Показать ещё»); an empty list says it in the middle
  catalogNote(catalog.loading ? 'Загружаю…' : catalog.error && catalog.items.length ? 'UwUpad не отвечает — проверьте интернет и попробуйте ещё раз' : '');
  for (const b of $('#catalogFeeds').children) {
    b.setAttribute('aria-checked', String(!catalog.query && b.dataset.feed === catalog.feed));
  }
  rovingTabs($('#catalogFeeds'));
}

// What an empty list shows: quiet placeholder rows while loading; otherwise a centred line, and «Повторить» after a failure
function catalogState() {
  if (catalog.loading) {
    return Array.from({ length: 4 }, () => {
      const skel = document.createElement('div');
      skel.className = 'catalog-skel';
      skel.setAttribute('aria-hidden', 'true');
      skel.append(document.createElement('i'), document.createElement('b'), document.createElement('small'));
      return skel;
    });
  }
  const box = document.createElement('div');
  box.className = catalog.error ? 'catalog-state warn' : 'catalog-state';
  box.setAttribute('role', 'status');
  const title = document.createElement('b');
  const line = document.createElement('span');
  // Without a search the feed itself is empty: no word to change, so the line points to the other feeds
  title.textContent = catalog.error ? 'UwUpad не отвечает' : catalog.query ? 'Ничего не нашлось' : 'Здесь пока пусто';
  line.textContent = catalog.error ? 'Проверьте интернет и попробуйте ещё раз' : catalog.query ? 'Попробуйте другое слово' : 'Загляните в другую подборку';
  box.append(icon(catalog.error ? '#i-warn' : '#i-search'), title, line);
  if (catalog.error) {
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'pill small';
    again.textContent = 'Повторить';
    again.addEventListener('click', () => {
      $('#catalogSearch').focus({ preventScroll: true }); // the button goes with the list it sits in
      loadCatalog(true);
    });
    box.append(again);
  }
  return [box];
}

async function previewSound(item) {
  if (catalog.previewing === item.id) {
    catalog.previewing = null;
    stopLocalPad();
    return markPreview();
  }
  catalog.previewing = item.id;
  markPreview();
  const done = () => {
    if (catalog.previewing === item.id) {
      catalog.previewing = null;
      markPreview();
    }
  };
  try {
    const bytes = await window.auraSystem.catalogSound(item);
    if (!bytes) throw new Error('no data');
    const mono = await decodeSound(bytes);
    if (catalog.previewing !== item.id) return; // the user moved on while it was downloading
    await playLocal(mono, done, true);
  } catch {
    done();
    flash('Не удалось проиграть этот звук.', true);
  }
}

let searchTimer = 0;
$('#catalogSearch').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    catalog.query = e.target.value.trim();
    loadCatalog(true);
  }, 450); // wait until typing pauses: one request per search, not one per letter
});
$('#catalogSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    clearTimeout(searchTimer); // no need to wait for the pause: search now
    catalog.query = e.target.value.trim();
    loadCatalog(true);
  } else if (e.key === 'Escape' && e.target.value) {
    // The first Esc clears the search and brings the feed back; the next one closes the drawer
    clearTimeout(searchTimer);
    e.target.value = '';
    catalog.query = '';
    e.preventDefault();
    loadCatalog(true);
  }
});
for (const b of [$('#catalogOpen'), $('#catalogAll')]) {
  b.addEventListener('click', () => {
    AuraView.openSheet('catalog', b);
    if (catalog.error && !catalog.loading) loadCatalog(true); // the first load failed: try again now that it is wanted
  });
}
for (const b of $('#catalogFeeds').children) {
  b.addEventListener('click', () => {
    for (const other of $('#catalogFeeds').children) other.setAttribute('aria-checked', String(other === b)); // answer now, not when the network does
    rovingTabs($('#catalogFeeds'));
    catalog.feed = b.dataset.feed;
    catalog.query = '';
    $('#catalogSearch').value = '';
    loadCatalog(true);
  });
}
$('#catalogMore').addEventListener('click', () => loadCatalog(false));
$('#catalogSite').addEventListener('click', () => window.auraSystem.openCatalogSite());

/* ───────── Pages ───────── */
const tabButtons = [...$('#tabs').children];
function showTab(name) {
  if (!tabButtons.some((b) => b.dataset.tab === name && !b.hidden)) name = 'voice';
  const prev = document.documentElement.dataset.route;
  // Focus in a sheet goes with it (the sheet closes, its opener may be on the page that leaves): the new tab takes it
  const fromSheet = !!document.activeElement?.closest('.sheet');
  for (const b of tabButtons) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  const title = $('#pageTitle');
  title.textContent = tabButtons.find((b) => b.dataset.tab === name).textContent.trim(); // the page's large title
  // …and it enters with its page: the same 83 ms wait and 250 ms rise as sfPageIn (sfera.css)
  if (name !== 'voice' && name !== prev && !calm() && windowVisible) {
    for (const a of title.getAnimations()) a.cancel();
    title.animate([{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], { duration: 250, delay: 83, easing: 'cubic-bezier(0, 0, 0, 1)', fill: 'backwards' });
  }
  for (const page of document.querySelectorAll('.page')) page.hidden = page.dataset.page !== name;
  AuraView.closeSheets();
  AuraView.route(name); // the orb flies between the stage and the nest
  if (fromSheet) tabButtons.find((b) => b.dataset.tab === name).focus({ preventScroll: true });
  // The module's warning reads differently on «Настройки» (liveStatus)
  if (sys.installed && moduleAttention && !recording && !tuning && performance.now() > statusHold) liveStatus();
  if (name === 'party') AuraView.attention({ party: false });
  try {
    localStorage.setItem('aura.tab', name);
    queueMirror();
  } catch {}
  if (name === 'setup') loadCaptureDevices();
  if (name === 'effects') renderVoices();
  if (name === 'voice') queueEq();
  if (name === 'ai') renderAi();
  if (name === 'party') renderParty();
  watchRecent(name === 'files');
  if (name === 'sounds' && !catalog.started) {
    catalog.started = true; // nothing is fetched until the user actually opens the page
    loadCatalog(true);
  }
}
for (const b of tabButtons) b.addEventListener('click', () => showTab(b.dataset.tab));
// «Тонкая настройка»: a panel over «Голос» that ends above the dock
$('#fineOpen').addEventListener('click', () => {
  AuraView.openSheet('fine');
  renderChain(); // isOpen is already true: drawn before it slides in
  renderSliders();
  queueEq();
});

/* ───────── «Тонкая настройка»: the chain «Шум → Эквалайзер → Выравнивание → Эффект → Выход» ─────────
 * What each stage really does now; app.js builds it, the view writes it (AuraView.chain). Nothing is built while the
 * sheet is closed. The frame loop refreshes it every 250 ms for the live «Выход» and the module's engine flag. */
const signedNum = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
const TONE_BANDS = ['f100', 'f200', 'f3200', 'f6000', 'f11000']; // the bands «Бас» and «Верх» write
function renderChain() {
  if (!AuraView.isOpen('fine')) return;
  const ns = state.g.ns || 0;
  // Without the module the browser's own suppressor runs; with it, «Жёсткий» only while DeepFilterNet really works
  const engineName = engineSelect.options[state.nsEngine === 1 && moduleLevels?.engine === 1 ? 1 : 0].textContent.split(' — ')[0];
  const eqOn = Object.values(state.eq).some((v) => v);
  const fxOn = state.fx !== 'none';
  const lufs = lastMeters && lastMeters.lufs >= -60 ? num(lastMeters.lufs) : '—';
  AuraView.chain({
    off: !engine.running,
    links: [
      { stage: 'noise', on: ns > 0, value: String(ns), caption: !ns ? 'шумодав выключен' : !sys.installed ? 'простой шумодав' : `шумодав · ${engineName.toLowerCase()}` },
      { stage: 'eq', on: eqOn, value: (PRESETS[state.preset] || PRESETS.studio).name, caption: eqOn ? `бас ${signedNum(toneBank.bass)} · верх ${signedNum(toneBank.treble)}` : 'ровно' },
      { stage: 'comp', on: !!state.auto, value: state.auto ? 'вкл' : 'выкл', caption: 'автоуровень' },
      { stage: 'fx', on: fxOn, value: fxOn ? VOICES[state.fx].name : 'нет', caption: !fxOn ? 'голос как есть' : sys.installed ? 'слышат все программы' : 'нужен модуль' },
      { stage: 'out', on: !!state.loud, value: lufs, caption: state.loud ? `цель ${num(state.loud)} LUFS` : 'цель не задана', title: 'Средняя громкость за последние секунды и цель на выходе, LUFS' },
    ],
  });
}
// A short glow on what a link leads to
const flashHot = (el) => {
  el.classList.add('hot');
  setTimeout(() => el.classList.remove('hot'), 333);
};
$('#chain').addEventListener('click', (e) => {
  const link = e.target.closest('.chain-link');
  if (!link) return;
  const stage = link.dataset.stage;
  if (stage === 'noise') {
    const { input } = sliderInputs.ns; // the room bank shows on every tab
    input.focus();
    flashHot(input.closest('.band'));
  } else if (stage === 'eq') {
    // A band the two knobs do not write is set: only «Частоты» shows it
    const fine = FREQS.some((p) => !TONE_BANDS.includes(p.id) && state.eq[p.id]);
    showEqTab(fine ? 'freq' : 'simple');
    save();
    sliderInputs[fine ? FREQS[0].id : 'bass'].input.focus();
  } else if (stage === 'comp') {
    $('#auto').focus();
    flashHot($('#auto').closest('.sw-card'));
  } else if (stage === 'fx') {
    showTab('effects');
    voiceTiles[state.fx]?.b.focus({ preventScroll: true }); // focus stays with what the link leads to, as «Выход» does
  } else if (stage === 'out') {
    showTab('setup');
    loudSelect.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    loudSelect.focus({ preventScroll: true });
  }
});
// core.txt просит открыть страницу (show с page). Своё место здесь есть только у горячих клавиш — внизу «Настроек».
function openPage(page) {
  // «party» — вкладка «Пати» (другое приложение dev.txt отправляет сюда за кабелем); раздел выключен — включаем
  if (page === 'party') return void (async () => { if (!state.party) await setPartyOn(true); showTab('party'); })();
  if (page !== 'keys') return;
  showTab('setup');
  const title = $('#keysTitle');
  requestAnimationFrame(() => title.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }));
  // Список микрофонов выше мог дорисоваться и сдвинуть раздел, а плавная прокрутка — не дойти: тогда сразу на место.
  // Видимая полоса — между островом наверху и доком внизу.
  setTimeout(() => {
    const page = title.parentElement.getBoundingClientRect();
    const safe = AuraView.safeArea();
    const top = Math.max(page.top, safe.top), bottom = Math.min(page.bottom, safe.bottom);
    const keys = (title.nextElementSibling || title).getBoundingClientRect();
    if (title.getBoundingClientRect().top < top || keys.bottom > bottom) title.scrollIntoView({ block: 'start' });
  }, 900);
}
for (const group of [$('#tabs'), presetsEl]) {
  group.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    // Never onto the hidden «Пати» tab, and never onto the locked «Под вас» moon (it would start a measurement)
    const items = [...group.children].filter((c) => !c.hidden && !c.classList.contains('locked'));
    const next = items[(items.indexOf(document.activeElement) + step + items.length) % items.length];
    next.focus();
    next.click();
  });
}

/* ───────── Noise-suppression engine ───────── */
const engineSelect = $('#nsEngine');
function renderEngine() {
  const deep = moduleLevels?.deep; // 1 = available, -1 = switched off after a crash, 0/undefined = not there
  engineSelect.disabled = !sys.installed || !deep;
  // Short in the closed select (the « — » split names it in the chain and in core.txt); the detail is the option's title
  const hard = engineSelect.options[1];
  hard.textContent = deep === -1 ? 'Жёсткий — отключён после сбоя' : 'Жёсткий — давит сильнее, но меняет голос';
  hard.title = deep === -1 ? 'выберите, чтобы попробовать снова' : 'DeepFilterNet, задержка 30 мс';
  engineSelect.value = String(state.nsEngine);
  engineSelect.title = optionTip(engineSelect);
}
engineSelect.addEventListener('change', async () => {
  state.nsEngine = Number(engineSelect.value);
  if (state.nsEngine === 1) await window.auraSystem.resetDeep(); // an explicit choice clears an old crash mark
  save();
  pushSystem();
  renderChain();
  setTimeout(liveStatus, 1500); // the module needs a moment to load the model
});

/* ───────── Microphone profile ───────── */
const micSelect = $('#micProfile');
function renderMic() {
  const found = MIC_PROFILES.find((p) => p.match && p.match.test(micName()));
  const auto = new Option(found ? `Авто — ${found.name}` : 'Авто — без коррекции', 'auto');
  if (!found) auto.title = 'микрофон не узнан';
  micSelect.replaceChildren(
    auto,
    new Option(state.micMeasured ? 'По замеру вашего голоса' : 'По замеру вашего голоса — нажмите «Автонастройка»', 'measured'),
    new Option('Без коррекции', 'none'),
    ...MIC_PROFILES.map((p) => new Option(p.name, p.id))
  );
  micSelect.options[1].disabled = !state.micMeasured;
  micSelect.value = state.mic;
  if (micSelect.selectedIndex < 0) micSelect.value = state.mic = 'auto';
  micSelect.title = optionTip(micSelect);
  const p = micProfile();
  $('#micNote').textContent = p
    ? `Коррекция микрофона: срез ниже ${p.hp} Гц${p.bands.map(([f, g]) => `, ${hzText(f)} ${dbText(g)}`).join('')}. ${state.mic === 'measured' ? 'Построена по вашему голосу.' : 'Это стартовый профиль по известным особенностям микрофона; точный строит «Автонастройка» по вашему голосу.'}`
    : 'Коррекции микрофона нет. «Автонастройка» построит её по вашему голосу.';
}
micSelect.addEventListener('change', () => {
  state.mic = micSelect.value;
  renderMic();
  applyAll();
  save();
});

// Long-term average speech spectrum in third-octave bands, dB (after Byrne et al., 1994, rounded):
// what an average voice looks like through a flat microphone. Only its shape is used.
const THIRDS = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500];
const SPEECH = [54, 57.5, 59.5, 60, 60.5, 60.5, 61.5, 62, 59.5, 55.5, 54, 53.5, 52.5, 50.5, 49, 48, 47, 46.5, 45.5, 45, 43.5, 41];
const EQ_REGIONS = [
  { f: 120, q: 0, lo: 100, hi: 160, max: 4 },
  { f: 250, q: 1, lo: 200, hi: 315, max: 5 },
  { f: 500, q: 1.1, lo: 400, hi: 630, max: 5 },
  { f: 1200, q: 0.9, lo: 800, hi: 1600, max: 5 },
  { f: 3200, q: 0.9, lo: 2000, hi: 5000, max: 5 },
  { f: 9000, q: 0, lo: 6300, hi: 12500, max: 5 },
];
// Averages the raw microphone's power spectrum while it is being listened to.
function spectrumMeter(size = 4096) {
  const an = engine.ctx.createAnalyser();
  an.fftSize = size;
  an.smoothingTimeConstant = 0;
  engine.n.inGain.connect(an);
  const frame = new Float32Array(an.frequencyBinCount);
  const sum = new Float64Array(frame.length);
  let frames = 0;
  return {
    grab() {
      an.getFloatFrequencyData(frame);
      for (let i = 0; i < frame.length; i++) sum[i] += Math.pow(10, frame[i] / 10);
      frames++;
    },
    done() {
      engine.n.inGain.disconnect(an);
      const hz = engine.ctx.sampleRate / an.fftSize;
      // Power per third-octave band.
      return { frames, hz, bins: frames ? Array.from(sum, (p) => p / frames) : [], bands: THIRDS.map((f) => {
        let p = 0;
        for (let i = Math.ceil((f / 1.122) / hz); i < (f * 1.122) / hz && i < sum.length; i++) p += sum[i];
        return frames ? p / frames : 0;
      }) };
    },
  };
}
// Where the voice, through this microphone, departs from an average voice through a flat one —
// and a gentle correction for it: 60 % of the way, a few dB at most, nothing for trifles.
function measuredEq(speech, noise) {
  if (speech.frames < 20) return null;
  const diff = THIRDS.map((_, k) => {
    const voice = speech.bands[k] - noise.bands[k];
    return voice > noise.bands[k] ? 10 * Math.log10(voice) - SPEECH[k] : NaN; // a band buried in noise says nothing
  });
  const mean = (lo, hi) => {
    const xs = diff.filter((d, k) => THIRDS[k] >= lo && THIRDS[k] <= hi && Number.isFinite(d));
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
  };
  const level = mean(200, 4000);
  if (!Number.isFinite(level)) return null;
  const bands = [];
  for (const r of EQ_REGIONS) {
    const off = mean(r.lo, r.hi) - level;
    if (!Number.isFinite(off)) continue;
    const gain = Math.round(clamp(-0.6 * off, -r.max, r.max) * 2) / 2;
    if (Math.abs(gain) >= 1) bands.push([r.f, gain, r.q]);
  }
  return { hp: 80, bands, levels: THIRDS.map((_, k) => (Number.isFinite(diff[k]) ? Math.round((diff[k] + SPEECH[k]) * 10) / 10 : null)) };
}

/* ───────── Auto-setup ─────────
 * Listens to the room, then to the voice, and sets input gain, the gate and noise suppression from what it
 * heard — and builds the microphone's corrective EQ from the spectrum of the voice. */
const tuneBtn = $('#tune');
let tuning = false;
// [head, tail]: the island shows «head · tail» and the seconds left in its bubble
async function listen(seconds, [head, tail], tick) {
  const levels = [];
  const end = performance.now() + seconds * 1000;
  while (performance.now() < end && engine.running && !tuneAbort) { // switched off or cancelled meanwhile: nothing left to hear
    setStatus(`${head} · ${tail}`, false, { tone: 'tune', big: true, count: Math.ceil((end - performance.now()) / 1000) });
    const m = engine.meters();
    if (m && m.in > -100) levels.push(m.in - state.inGain); // the raw microphone, before our own gain
    if (m && tick) tick(m.in - state.inGain);
    await new Promise((r) => setTimeout(r, 50));
  }
  return levels.sort((a, b) => a - b);
}
const percentile = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : -100);

// While it listens the button reads «Отменить» (D3); while it builds there is nothing left to cancel
function renderTune() {
  tuneBtn.querySelector('.pill-lab').textContent = tuning ? 'Отменить' : 'Автонастройка';
  tuneBtn.classList.toggle('live', tuning || building);
}
tuneBtn.addEventListener('click', async () => {
  if (building) return;
  if (tuning) {
    tuneAbort = true;
    return;
  }
  if (recording || !engine.running) return;
  // A take loops: stop it the way «Примерка» does, then listen
  if (engine.sampleMode) {
    engine.stopSample();
    sampleRaw = sampleRendered = null;
    syncBypass();
    pushSystem();
    renderSample();
  }
  hideVerdict();
  tuneAbort = false;
  tuneStartedAt = performance.now();
  tuning = true;
  renderTune();
  await syncMic(true); // shown from the tray a moment ago: the microphone may still be on its way back
  if (!engine.running || engine.parked) { // still parked: the microphone would not open (micApply said why)
    tuning = false;
    return renderTune();
  }
  // Switched off, restarted or moved to another microphone while it listens (the orb, the power hotkey, Settings): what
  // it heard is not one microphone's, or there is nothing left to record. «Отменить» ends it the same way.
  const stream = engine.stream;
  const gone = () => tuneAbort || !engine.running || engine.stream !== stream;
  let quiet = null, talk = null, noise, levels, speech, room, eq, take = null;
  let heard = false;
  holdingOriginal = true; // measure the untouched microphone
  pushSystem();
  // Whatever ends the listening early — a stop, a failure — must not leave the module held on the untouched microphone
  // (holdingOriginal) or the button blocked (tuning): the finally below lets both go on every way out.
  try {
    await new Promise((r) => setTimeout(r, 400));
    if (gone()) return;
    if (DATA) console.log('[dev] tune started');
    quiet = spectrumMeter(16384); // fine enough to tell mains hum from rumble
    noise = percentile(await listen(3, ['Помолчите три секунды', 'слушаю комнату'], () => quiet.grab()), 0.5);
    if (gone()) return;
    talk = spectrumMeter();
    // The speech is also kept as a recording: it becomes the before/after at the end.
    const rec = new MediaRecorder(engine.stream);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const recorded = new Promise((r) => (rec.onstop = r));
    rec.start();
    levels = await listen(8, ['Говорите как обычно', 'расскажите, что делали сегодня'], (db) => db > noise + 12 && talk.grab()); // only while the voice is there
    if (rec.state !== 'inactive') rec.stop(); // a microphone let go meanwhile has stopped it already
    await recorded;
    if (gone()) return;
    speech = percentile(levels, 0.8);
    room = quiet.done();
    eq = measuredEq(talk.done(), room);
    try {
      take = await decodeMono(new Blob(chunks, { type: rec.mimeType }));
    } catch {}
    heard = true;
  } catch (err) {
    console.error('auto-setup failed:', err?.name, err?.message);
  } finally {
    holdingOriginal = false;
    tuning = false;
    building = heard;
    renderTune();
    if (!heard) {
      for (const meter of [quiet, talk]) {
        try { meter?.done(); } catch {} // still on the graph it was put on, if that graph is still there
      }
      pushSystem(); // the module processes the voice again
      syncMic(); // in the tray, the microphone may go now
      if (engine.running && !tuneAbort) flash('Автонастройка прервалась. Попробуйте ещё раз.', true);
      else liveStatus();
    }
  }
  if (!heard) return;
  try {
    await buildSound();
  } finally {
    building = false;
    renderTune();
  }

  async function buildSound() {
    if (speech < noise + 6) {
      pushSystem();
      building = false;
      flash('Не расслышал голос. Попробуйте ещё раз, ближе к микрофону.', true);
      return;
    }
    setStatus('Собираю звук под ваш голос…', false, { tone: 'tune', big: true });
    // 1. Level, room and noise.
    const gain = clamp(Math.round(-26 - speech), -12, 18);
    const snr = speech - noise;
    // The neural denoiser does the cleaning; the pause threshold only has to sit a little above the
    // room. Set high, it eats the quiet starts and ends of words — that is heard as a torn voice.
    state.g.clean = clamp(Math.round((noise + gain + 8 + 65) / 0.4), 5, 70);
    // Measured on clean speech: the ordinary engine at 60 changes the voice by well under a dB,
    // the hard one by 2-5 dB (it eats quiet consonants and word endings). So the ordinary one, at
    // the strength that removes steady noise without touching the voice; a little less in a quiet room.
    state.g.ns = snr > 45 ? 50 : 60;
    state.nsEngine = 0;
    renderEngine();
    state.g.pop = 50;
    state.auto = true;
    $('#auto').checked = true;
    const hum = humLevel(room);
    state.dehum = hum.db > 10;
    if (state.dehum) state.humHz = hum.hz;
    $('#dehum').checked = state.dehum;
    renderHumHz();
    // 2. The microphone itself: flattened towards an average voice through a flat microphone.
    let bright = 0;
    if (eq) {
      bright = brightness(eq.levels);
      state.voiceLevels = eq.levels;
      delete eq.levels;
      state.micMeasured = eq;
      state.mic = 'measured';
      renderMic();
    }
    // 3. The voice: its pitch, how much its level wanders, how bright it is — and a sound built on that.
    const f0 = take ? voicePitch(take) : 0;
    if (f0) state.voiceF0 = Math.round(f0);
    if (take) window.auraSystem.saveTake(take.slice().buffer); // the effects page tries voices on it
    const active = levels.filter((l) => l > noise + 12);
    const spread = active.length > 10 ? percentile(active, 0.9) - percentile(active, 0.3) : 8;
    state.autoPreset = designVoice({ f0, snr, spread, bright });
    if (state.micMeasured) state.micMeasured.hp = state.autoPreset.hp;
    renderMic();
    state.loud = -16; // a podcast's loudness: consistent, and clearly fuller than a bare microphone
    loudSelect.value = '-16';
    const gainInput = $('#inGain');
    gainInput.value = gain;
    gainInput.dispatchEvent(new Event('input')); // updates the label, applies and saves
    state.tuned = true;
    selectPreset('auto'); // applies, saves, tells the tray
    renderGuide();
    // 4. Before and after, on the user's own words.
    const told = `${state.autoPreset.about}${state.dehum ? ', гул сети убран' : ''}`;
    building = false;
    if (take && sys.installed && (await window.auraSystem.renderAvailable())) {
      startSample(take);
      showVerdict({ text: told, playing: true });
      flash('Готово · играет ваша запись с новым звуком', false, 8000);
    } else {
      showVerdict({ text: told, playing: false });
      flash(`Готово: ${told}`, false, 9000);
    }
  }
});

/* ───────── The auto-setup result card ─────────
 * Under the orb; it goes with the take it describes, any change of sound, «off», a new measurement or a recording,
 * and (when no take plays) after 30 seconds. A tab change keeps it. */
function showVerdict(v) {
  clearTimeout(verdictTimer);
  verdictOn = { playing: !!v.playing };
  AuraView.verdict(v);
  if (!v.playing) verdictTimer = setTimeout(hideVerdict, 30000);
  renderGuide();
}
function hideVerdict() {
  clearTimeout(verdictTimer);
  if (!verdictOn) return;
  verdictOn = null;
  AuraView.verdict(null);
  renderGuide();
}
$('#verdictClose').addEventListener('click', hideVerdict);

// How far mains hum (50 or 60 Hz and its first harmonics) stands above what surrounds it, dB, and at
// which of the two mains frequencies it is.
function humLevel(room) {
  const at50 = humAt(room, 50), at60 = humAt(room, 60);
  return at60 > at50 ? { db: at60, hz: 60 } : { db: at50, hz: 50 };
}
function humAt(room, mains) {
  if (!room.bins.length) return 0;
  let worst = 0;
  for (const f of [mains, mains * 2, mains * 3]) {
    const at = Math.round(f / room.hz);
    let peak = 0;
    for (let i = at - 1; i <= at + 1; i++) peak = Math.max(peak, room.bins[i] || 0);
    const around = [];
    for (let i = at - 8; i <= at + 8; i++) if (Math.abs(i - at) >= 4 && room.bins[i] > 0) around.push(room.bins[i]);
    around.sort((x, y) => x - y);
    const floor = around[around.length >> 1];
    if (peak > 0 && floor > 0) worst = Math.max(worst, 10 * Math.log10(peak / floor));
  }
  return worst;
}
// Is the top of the voice (5-10 kHz) above or below where an average voice has it, dB.
function brightness(levels) {
  const mean = (lo, hi) => {
    const xs = levels.map((v, k) => (v != null && THIRDS[k] >= lo && THIRDS[k] <= hi ? v - SPEECH[k] : null)).filter((v) => v != null);
    return xs.length ? xs.reduce((p, c) => p + c, 0) / xs.length : 0;
  };
  return mean(5000, 10000) - mean(200, 4000);
}
// The speaking pitch: the median over the clearly voiced moments of the take, Hz (0 = not found).
function voicePitch(mono) {
  const W = 1920, found = [];
  let top = 0;
  for (let i = 0; i < mono.length; i += 97) top = Math.max(top, Math.abs(mono[i]));
  for (let at = 0; at + W + 800 < mono.length; at += 1920) {
    let e0 = 1e-12;
    for (let i = 0; i < W; i += 2) e0 += mono[at + i] * mono[at + i];
    if (Math.sqrt(e0 / (W / 2)) < top * 0.08) continue; // a pause
    let best = 0, lag0 = 0;
    for (let lag = 120; lag <= 800; lag += 2) { // 400 … 60 Hz
      let c = 0, e1 = 1e-12;
      for (let i = 0; i < W; i += 2) { c += mono[at + i] * mono[at + i + lag]; e1 += mono[at + i + lag] * mono[at + i + lag]; }
      const s = c / Math.sqrt(e0 * e1);
      if (s > best * 1.03) { best = s; lag0 = lag; }
    }
    if (best > 0.7) found.push(48000 / lag0);
  }
  found.sort((x, y) => x - y);
  return found.length >= 5 ? found[found.length >> 1] : 0;
}
// A broadcast voice for this particular voice. The contour is the engineers' usual one — body
// low down, the boxy lower middle taken out, presence, a little air — placed by the pitch of the
// voice and held back where the measurements say it would hurt: no extra air or sparkle on a
// noisy microphone (it only lifts the hiss), more de-essing on a bright voice, firmer levelling
// for a voice that wanders in level.
function designVoice({ f0, snr, spread, bright }) {
  const kind = !f0 ? 'голос' : f0 < 110 ? 'низкий голос' : f0 < 150 ? 'мужской голос' : f0 < 180 ? 'высокий мужской или низкий женский голос' : 'женский голос';
  const eq = !f0 || (f0 >= 110 && f0 < 150) ? { f100: 5, f200: 1, f400: -3 } // the classic: weight at 100, box out
    : f0 < 110 ? { f100: 3, f200: -1, f400: -3 } // already deep: more would boom
    : f0 < 180 ? { f100: 4, f200: 2, f400: -3 }
    : { f100: 2, f200: 3, f400: -2, f800: -1 }; // a woman's body sits an octave up
  // Every dB of top end is a dB of hiss as well: none on a noisy microphone, a little on a fair one.
  const noisy = snr < 30, fair = snr < 38;
  eq.f3200 = 3;
  if (bright <= 2 && !noisy) eq.f6000 = 1;
  const air = noisy ? 0 : fair ? 2 : bright > 2 ? 3 : 4;
  if (air) eq.f11000 = air;
  const v = {
    density: clamp(Math.round(50 + (spread - 8) * 4), 45, 85),
    multiband: 55,
    sat: f0 && f0 < 110 ? 20 : 35,
    excite: noisy ? 8 : fair ? 15 : 25,
    deess: clamp(Math.round(55 + 5 * bright), 40, 80),
    space: 0, width: 0, pitch: 0,
  };
  const about = `Определил ${kind}${f0 ? ` (около ${Math.round(f0)} Гц)` : ''}${noisy ? ', комната шумная — верх не поднимаю, чтобы не вытащить шипение' : fair ? ', шум заметный — верх поднят осторожно' : ''}`;
  return { v, eq, about, hp: f0 >= 180 ? 100 : f0 && f0 < 110 ? 70 : 80 }; // the low cut sits just under the voice
}

/* ───────── Live spectrum behind the frequency bands ─────────
 * What is leaving the microphone right now, drawn on the same frequency axis as the handles
 * (they sit an octave apart, so the axis between them is logarithmic). */
const specCanvas = document.createElement('canvas');
specCanvas.className = 'eq-spectrum';
specCanvas.setAttribute('aria-hidden', 'true');
eqBody.prepend(specCanvas);
const specCtx = specCanvas.getContext('2d');
const SPEC_POINTS = 56;
const specLevel = new Float32Array(SPEC_POINTS).fill(-100);
let specAn = null;
let specBins = null;
let specLast = 0;
function drawSpectrum(now) {
  const bank = eqBanks.find((b) => b.el.dataset.bank === 'freq');
  if (now - specLast < 45 || bank.el.hidden || !slidersEl.offsetParent) return;
  specLast = now;
  const box = eqBody.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (specCanvas.width !== Math.round(box.width * dpr) || specCanvas.height !== Math.round(box.height * dpr)) {
    specCanvas.width = Math.round(box.width * dpr);
    specCanvas.height = Math.round(box.height * dpr);
  }
  specCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  specCtx.clearRect(0, 0, box.width, box.height);
  if (!engine.running || !engine.n || engine.asleep) return specLevel.fill(-100); // asleep: the analyser holds the past
  if (!specAn || specAn.context !== engine.ctx) {
    specAn = engine.ctx.createAnalyser();
    specAn.fftSize = 4096;
    specAn.smoothingTimeConstant = 0.6;
    engine.n.post.connect(specAn);
    specBins = new Float32Array(specAn.frequencyBinCount);
  }
  specAn.getFloatFrequencyData(specBins);
  // Where each band's handle sits; frequencies between and beyond are placed on a log scale.
  const marks = bank.inputs.map((input, i) => {
    const r = input.parentElement.getBoundingClientRect();
    return { f: FREQS[i].f, x: r.left + r.width / 2 - box.left, top: r.top - box.top + 8, bottom: r.bottom - box.top - 8 };
  });
  if (!marks.length || !marks[0].bottom) return;
  const xOf = (f) => {
    let i = 0;
    while (i < marks.length - 2 && f > marks[i + 1].f) i++;
    const a = marks[i], b = marks[i + 1];
    return a.x + ((Math.log(f) - Math.log(a.f)) / (Math.log(b.f) - Math.log(a.f))) * (b.x - a.x);
  };
  const edge = bank.el.getBoundingClientRect();
  const left = edge.left - box.left, right = edge.right - box.left;
  const top = marks[0].top, bottom = marks[0].bottom;
  const hz = engine.ctx.sampleRate / specAn.fftSize;
  specCtx.beginPath();
  specCtx.moveTo(left, bottom);
  for (let k = 0; k < SPEC_POINTS; k++) {
    const f = 60 * Math.pow(16000 / 60, k / (SPEC_POINTS - 1));
    let peak = -140;
    for (let i = Math.max(1, Math.floor((f / 1.07) / hz)); i <= Math.ceil((f * 1.07) / hz) && i < specBins.length; i++) if (specBins[i] > peak) peak = specBins[i];
    peak += 3 * Math.log2(f / 1000); // +3 dB per octave: speech falls away towards the top, this keeps the picture level
    specLevel[k] = peak > specLevel[k] ? peak : specLevel[k] + (peak - specLevel[k]) * 0.25;
    const y = bottom - clamp((specLevel[k] + 95) / 65, 0, 1) * (bottom - top);
    specCtx.lineTo(clamp(xOf(f), left, right), y);
  }
  specCtx.lineTo(right, bottom);
  specCtx.closePath();
  specCtx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  specCtx.fill();
  specCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  specCtx.lineWidth = 1;
  specCtx.stroke();
}

/* ───────── Decoding files ───────── */
// Any audio or video the browser can decode → mono float32 at 48 kHz.
async function decodeMono(file, maxSeconds = Infinity) {
  const probe = new OfflineAudioContext(1, 1, 48000);
  const decoded = await probe.decodeAudioData(await file.arrayBuffer());
  const seconds = Math.min(decoded.duration, maxSeconds);
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(seconds * 48000)), 48000);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}
const pickFile = (accept) =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => resolve(input.files[0] || null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });

/* ───────── «Как у образца» ─────────
 * Takes the frequency balance of a recording you like and moves your bands towards it. Needs the
 * spectrum of your own voice, which auto-setup measures. Only the balance is matched — not the
 * other person's microphone, room or compression. */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
// Third-octave levels (dB) of the louder half of a recording: the pauses say nothing about a voice.
function thirdOctaves(mono) {
  const N = 4096, re = new Float32Array(N), im = new Float32Array(N);
  const frames = [];
  for (let at = 0; at + N <= mono.length; at += N) {
    let e = 0;
    for (let i = 0; i < N; i++) e += mono[at + i] * mono[at + i];
    frames.push([at, e]);
  }
  if (frames.length < 8) return null;
  const median = frames.map((f) => f[1]).sort((a, b) => a - b)[frames.length >> 1];
  const sum = new Float64Array(N / 2);
  let used = 0;
  for (const [at, e] of frames) {
    if (e < median || e <= 0) continue;
    for (let i = 0; i < N; i++) { re[i] = mono[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N / 2; i++) sum[i] += re[i] * re[i] + im[i] * im[i];
    used++;
  }
  const hz = 48000 / N;
  return THIRDS.map((f) => {
    let p = 0;
    for (let i = Math.ceil((f / 1.122) / hz); i < (f * 1.122) / hz && i < sum.length; i++) p += sum[i];
    return p > 0 ? 10 * Math.log10(p / used) : null;
  });
}
// How far a band of the microphone profile moves a frequency, dB (close enough for this purpose).
const bandGainAt = (f, [f0, g, q]) => (q > 0 ? g / (1 + Math.pow((f / f0 - f0 / f) * q, 2)) : f0 < 1000 ? g / (1 + Math.pow(f / f0, 2)) : g / (1 + Math.pow(f0 / f, 2)));
$('#matchRef').addEventListener('click', async () => {
  if (!state.voiceLevels) return flash('Сначала нажмите «Автонастройка»: мне нужен спектр вашего голоса', true, 6000);
  const file = await pickFile('audio/*,video/*');
  if (!file) return;
  setStatus('Слушаю образец…');
  let ref = null;
  try {
    ref = thirdOctaves(await decodeMono(file, 240));
  } catch {}
  if (!ref) return flash('Не получилось прочитать этот файл. Подойдут mp3, wav, m4a, ogg, mp4, webm', true, 6000);
  const shape = (levels, lo, hi) => {
    const xs = levels.filter((v, k) => v != null && THIRDS[k] >= lo && THIRDS[k] <= hi);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const refMid = shape(ref, 200, 4000), ownMid = shape(state.voiceLevels, 200, 4000);
  if (refMid == null || ownMid == null) return flash('В образце слишком мало голоса', true);
  const mic = micEq();
  const eq = {};
  for (const p of FREQS) {
    const lo = p.q ? p.f / 1.3 : p.f < 1000 ? 90 : 8000, hi = p.q ? p.f * 1.3 : p.f < 1000 ? 135 : 12500;
    const r = shape(ref, lo, hi), o = shape(state.voiceLevels, lo, hi);
    if (r == null || o == null) continue;
    const profile = mic.bands.reduce((a, b) => a + bandGainAt(p.f, b), 0); // already applied ahead of the bands
    const gain = Math.round(clamp(0.8 * (r - refMid - (o - ownMid) - profile), -9, 9));
    if (gain) eq[p.id] = gain;
  }
  state.eq = eq;
  state.custom = { v: { ...state.v }, eq: { ...eq } };
  if (state.preset !== 'custom') hideVerdict();
  state.preset = 'custom';
  renderPreset();
  reportToTray();
  renderSliders(true);
  showEqTab('freq');
  applyAll();
  save();
  flash('Частоты подогнаны под образец — пресет «Свой»', false, 6000);
});

/* ───────── Recordings: files and takes ───────── */
const filesNote = $('#filesNote');
async function sendMono(token, mono) {
  const step = 48000 * 30;
  for (let at = 0; at < mono.length; at += step) {
    if (!(await window.auraSystem.renderChunk(token, mono.slice(at, at + step).buffer))) return false;
  }
  return true;
}
let fileBusy = false;
async function processFile(file) {
  if (fileBusy || !file) return;
  if (!(await window.auraSystem.renderAvailable())) return (filesNote.textContent = 'Обработчик файлов не найден — переустановите aura.txt.');
  fileBusy = true;
  filesNote.className = 'footnote';
  try {
    filesNote.textContent = `Читаю «${file.name}»…`;
    const mono = await decodeMono(file);
    const token = await window.auraSystem.renderBegin(file.name);
    if (!token) return (filesNote.textContent = '');
    filesNote.textContent = `Обрабатываю ${Math.round(mono.length / 48000)} с звука тем же звуком, что в эфире…`;
    const res = (await sendMono(token, mono)) ? await window.auraSystem.renderFinish(token, systemLines(true, false)) : { ok: false };
    filesNote.textContent = res.ok ? `Готово: «${res.name}», ${Math.round(res.seconds)} с.` : 'Не получилось обработать этот файл.';
    if (!res.ok) filesNote.className = 'footnote warn';
    else addRecent(res, 'file');
  } catch {
    filesNote.textContent = 'Не получилось прочитать этот файл. Подойдут mp3, wav, m4a, ogg, flac, mp4, webm.';
    filesNote.className = 'footnote warn';
  } finally {
    fileBusy = false;
  }
}
const drop = $('#fileDrop');
$('#filePick').addEventListener('click', async () => processFile(await pickFile('audio/*,video/*')));
for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); });
drop.addEventListener('drop', (e) => processFile(e.dataTransfer?.files?.[0]));
addEventListener('dragover', (e) => e.preventDefault()); // a file dropped beside the zone must not navigate the window away
addEventListener('drop', (e) => e.preventDefault());

// «Готовые файлы»: what this run has made — processed files, takes, AI voices. In memory only, the last 20.
let recentFiles = [];
function addRecent(res, kind) {
  recentFiles.unshift({ name: res.name, seconds: res.seconds, kind, at: Date.now() });
  recentFiles = recentFiles.slice(0, 20);
  renderRecent();
}
const REC_KIND = { file: ['обработанный файл', '#i-file'], take: ['дубль', '#i-record'], ai: ['ИИ-голос', '#i-ai'] };
// 42 с; 1 мин 05 с; 2 ч 59 мин; under a second still «1 с». Rounded first: 59.6 s is «1 мин 00 с», not «60 с»
const recDuration = (sec) => {
  const s = Math.max(1, Math.round(sec));
  if (s < 60) return `${s} с`;
  if (s < 3600) return `${Math.floor(s / 60)} мин ${String(s % 60).padStart(2, '0')} с`;
  return `${Math.floor(s / 3600)} ч ${Math.floor((s % 3600) / 60)} мин`;
};
// The list lives as long as the app, which sits in the tray for days: past today the day is named
function recAgo(at) {
  const min = Math.floor((Date.now() - at) / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} ${plural(min, 'минуту', 'минуты', 'минут')} назад`;
  const when = new Date(at);
  const time = when.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (at >= midnight) return `в ${time}`;
  if (at >= new Date(midnight - 1).setHours(0, 0, 0, 0)) return `вчера в ${time}`;
  return `${when.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} в ${time}`;
}
function renderRecent() {
  $('#recentCard').hidden = !recentFiles.length;
  $('#recList').replaceChildren(
    ...recentFiles.map((f) => {
      const li = document.createElement('li');
      const ico = document.createElement('span');
      ico.className = 'rec-ico';
      ico.append(icon(REC_KIND[f.kind][1]));
      const text = document.createElement('span');
      text.className = 'rec-text';
      const name = document.createElement('b');
      name.dir = 'auto';
      name.textContent = name.title = f.name;
      const meta = document.createElement('small');
      meta.textContent = `${REC_KIND[f.kind][0]} · ${recDuration(f.seconds)} · ${recAgo(f.at)}`;
      text.append(name, meta);
      li.append(ico, text);
      return li;
    })
  );
}
// «2 минуты назад» moves on by itself, but only while «Записи» is on screen
let recentTimer = 0;
function watchRecent(shown) {
  clearInterval(recentTimer);
  recentTimer = shown ? setInterval(renderRecent, 30000) : 0;
  if (shown) renderRecent();
}

// A take: what the microphone gives right now. With the module installed that is already the
// processed voice; without it, the take goes through the renderer like any other file.
const takeBtn = $('#takeBtn');
// The take card while recording: the red circle becomes a square, a level bar and the time show; the button keeps its
// `<i>` (its text is never written), only its name and tooltip change.
function renderTake(started) {
  $('#takeCard').classList.toggle('live', !!started);
  takeBtn.setAttribute('aria-label', started ? 'Остановить' : 'Записать дубль');
  $('#takeTitle').textContent = started ? 'Идёт запись' : 'Записать дубль';
  $('#takeLive').hidden = !started;
  if (!started) $('#takeLevel').style.transform = 'scaleX(0)';
  $('#takeTime').textContent = '0:00';
}
const takeClock = (started) => {
  $('#takeTime').textContent = clockText(performance.now() - started);
  if (performance.now() > statusHold) liveStatus(); // the island's «Идёт запись дубля» keeps the same time
};
takeBtn.addEventListener('click', async () => {
  if (take) return take.rec.stop();
  if (sys.installed && engine.running && !engine.stream) {
    await syncMic(true); // shown from the tray a moment ago: the microphone is on its way back (this waits for it)
    if (take) return;
    if (engine.running && !engine.stream) return (filesNote.textContent = 'Микрофон сейчас не открывается — проверьте, что он подключён и не занят другой программой.');
  }
  if (!engine.running || !engine.stream) return (filesNote.textContent = 'Сначала включите сферу: дубль пишется с включённого микрофона.');
  const rec = new MediaRecorder(engine.stream);
  const chunks = [];
  const started = performance.now();
  take = { rec, started, timer: setInterval(() => takeClock(started), 250) };
  renderTake(started);
  if (performance.now() > statusHold) liveStatus();
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.onstop = async () => {
    clearInterval(take.timer);
    take = null;
    renderTake(0);
    if (performance.now() > statusHold) liveStatus();
    try {
      const mono = await decodeMono(new Blob(chunks, { type: rec.mimeType }));
      const token = await window.auraSystem.renderBegin('Дубль');
      if (!token) return;
      const res = (await sendMono(token, mono)) ? await window.auraSystem.renderFinish(token, sys.installed ? null : systemLines(true, false)) : { ok: false };
      filesNote.className = res.ok ? 'footnote' : 'footnote warn';
      filesNote.textContent = res.ok ? `Дубль сохранён: «${res.name}», ${Math.round(res.seconds)} с.` : 'Не получилось сохранить дубль.';
      if (res.ok) addRecent(res, 'take');
    } catch {
      filesNote.className = 'footnote warn';
      filesNote.textContent = 'Не получилось сохранить дубль.';
    }
  };
  rec.start();
});

/* ───────── AI voices ─────────
 * Neural voice conversion with models the user adds. Off line for now: a recording goes in,
 * the same words in another voice come out. */
const aiStatusNow = () => (fixture?.ai ? Promise.resolve(fixture.ai) : window.auraSystem.aiStatus()); // a dev run shows its fixture's models
const aiNote = (text, warn = false) => {
  $('#aiNote').textContent = text;
  $('#aiNote').className = warn ? 'footnote warn' : 'footnote';
};
let aiBusy = false;
let aiLiveOn = false; // this session only: the live voice never starts by itself
const AI_LIVE_IDLE = $('#aiLiveText').textContent;
const AI_OPEN = 'Открытые голоса';
let aiLast = null; // the last status the page was drawn from: the hero follows the choice without a round trip
// A voice's round avatar: its first letter (the open voices: «ОГ», or the timbre's number in the hero) on its own hue
function aiAvatar(el, text, name) {
  el.textContent = text;
  el.classList.toggle('none', !name);
  if (name) el.style.setProperty('--h', hueOf(name));
  else el.style.removeProperty('--h');
}
const firstLetter = (name) => Array.from(name.trim())[0]?.toUpperCase() || '?';
// «Выбран голос»: the voice that goes into the microphone, ringed while it is live
function renderAiHero(s) {
  aiLast = s;
  const own = s.voices.find((v) => v.id === state.aiVoice && !aiRemoving.has(v.id));
  const base = state.aiVoice === 'base' && s.base.present;
  const name = !(base || own) ? '' : base ? `${AI_OPEN} · тембр ${state.aiSpeaker}` : own.name;
  // Chosen, but the component is not in yet: the name stays (its radio is checked right below) and a line says when
  const wait = $('#aiWait');
  wait.hidden = !name || s.encoder;
  if (name && !s.encoder) wait.textContent = s.downloading != null ? `Заработает, когда скачается компонент — ${Math.round(s.downloading * 100)} %` : `Заработает, когда скачается компонент — ${s.megabytes} МБ`;
  $('#aiName').textContent = name || 'Голос не выбран';
  $('#aiName').title = name;
  aiAvatar($('#aiAva'), !name ? '?' : base ? String(state.aiSpeaker) : firstLetter(own.name), !name ? '' : base ? AI_OPEN : own.name);
  $('#aiHero').classList.toggle('on', aiLiveOn);
}
async function setAiLive(on) {
  const box = $('#aiLive');
  if (on) {
    if (!sys.installed) { box.checked = false; return aiNote('Живой режим работает через модуль в микрофоне: встройте его в «Настройках».', true); }
    if (!engine.running) { box.checked = false; return aiNote('Сначала включите сферу.', true); }
    aiNote('Загружаю нейросеть…');
    const res = await window.auraSystem.aiLive(true, state.aiVoice, state.aiPitch || 0, state.aiSpeaker || 0);
    if (res.error) { box.checked = false; return aiNote(res.error, true); }
    aiNote('В эфире выбранный голос. Собеседники слышат вас с опозданием около полсекунды.');
  } else {
    await window.auraSystem.aiLive(false);
    $('#aiLiveText').textContent = AI_LIVE_IDLE;
    $('#aiLoad').hidden = true;
    aiNote('');
  }
  aiLiveOn = on;
  box.checked = on;
  pushSystem();
  syncMic(); // the live voice keeps the capture in the tray
  if (aiLast) renderAiHero(aiLast);
}
$('#aiLive').addEventListener('change', (e) => setAiLive(e.target.checked));
// How the conversion is keeping up, while it runs.
setInterval(async () => {
  if (!aiLiveOn) return;
  const s = await aiStatusNow();
  if (!s.live?.on) { // the worker stopped: the module falls back to the ordinary voice by itself
    aiLiveOn = false;
    $('#aiLive').checked = false;
    $('#aiLiveText').textContent = AI_LIVE_IDLE;
    $('#aiLoad').hidden = true;
    pushSystem();
    renderAiHero(s);
    syncMic(); // nothing live keeps the capture in the tray any more
    return aiNote(s.live?.error ? `Живой режим остановился: ${s.live.error}` : 'Живой режим остановился.', true);
  }
  $('#aiLoad').hidden = !s.live.ms;
  if (!s.live.ms) return;
  $('#aiLiveText').textContent = `В эфире. На каждые 240 мс звука уходит ${s.live.ms} мс расчёта (в худшем случае ${s.live.worst})${s.live.late ? `; не успел ${s.live.late} раз — звук прерывался` : ''}.`;
  // The load: how much of each 240 ms block the network needs; amber once it has fallen behind
  $('#aiLoadBar').style.transform = `scaleX(${Math.min(1, s.live.ms / 240)})`;
  $('#aiLoadV').textContent = `${s.live.ms} мс из 240`;
  $('#aiLoad').classList.toggle('warn', s.live.worst > 240 || s.live.late > 0);
}, 1500);
let aiPoll = 0; // one progress poll at a time, however many times the page asks for a redraw
let aiListKey = ''; // what the list was last built from
let aiRows = null; // its live parts, updated in place between rebuilds
const aiRemoving = new Map(); // id → timer: out of the list at once, its file deleted a few seconds later
// «Убрать»: the voice leaves the list now, its file goes in 6 s; until then the island offers «Вернуть»
function removeAiVoice(v) {
  const wasChosen = state.aiVoice === v.id;
  aiRemoving.set(v.id, setTimeout(async () => {
    await window.auraSystem.aiRemove(v.id);
    aiRemoving.delete(v.id);
    renderAi();
  }, 6500));
  flash(`Голос «${v.name}» убран`, false, 6000, {
    act: {
      label: 'Вернуть',
      run: () => {
        if (!aiRemoving.has(v.id)) return;
        clearTimeout(aiRemoving.get(v.id));
        aiRemoving.delete(v.id);
        if (wasChosen) {
          state.aiVoice = v.id;
          save();
        }
        liveStatus();
        renderAi();
      },
    },
  });
  renderAi();
}
async function renderAi() {
  const s = await aiStatusNow();
  clearTimeout(aiPoll);
  aiPoll = 0;
  const voices = s.voices.filter((v) => !aiRemoving.has(v.id));
  // The engine card: a green check once the component is in, its download as a bar
  $('#aiBadge').setAttribute('href', s.encoder ? '#i-check' : '#i-download');
  $('#aiEngine').classList.toggle('ready', !!s.encoder);
  $('#aiDlBar').hidden = s.downloading == null;
  $('#aiDlBar i').style.transform = `scaleX(${s.downloading || 0})`;
  $('#aiEngineTitle').textContent = s.encoder ? 'Нейросеть готова' : 'Нужен компонент для ИИ-голосов';
  $('#aiEngineText').textContent = s.encoder
    ? 'Преобразование идёт на вашем компьютере, на видеокарте, если она есть. Ничего никуда не отправляется.'
    : s.downloading != null
      ? `Скачиваю… ${Math.round(s.downloading * 100)} %`
      : `Модель, которая понимает, что сказано в записи. ${s.megabytes} МБ, скачивается один раз с huggingface.co.`;
  const get = $('#aiGet');
  get.hidden = s.encoder;
  get.disabled = s.downloading != null;
  get.textContent = s.downloading != null ? 'Скачиваю…' : `Скачать, ${s.megabytes} МБ`;
  if (state.aiVoice === 'base' ? !s.base.present : !voices.some((v) => v.id === state.aiVoice)) state.aiVoice = s.base.present ? 'base' : voices[0]?.id || '';
  const key = JSON.stringify([s.base.present, s.base.speakers, s.base.downloading != null, voices.map((v) => [v.id, v.name, v.pitched])]);
  if (key === aiListKey && aiRows) {
    // Nothing to rebuild: focus, a typed timbre number and a half-done click stay where they are
    const r = aiRows;
    if (r.get) r.get.textContent = s.base.downloading != null ? `Скачиваю… ${Math.round(s.base.downloading * 100)} %` : `Скачать, ${s.base.megabytes} МБ`;
    if (r.num && document.activeElement !== r.num) r.num.value = state.aiSpeaker;
    if (r.num) r.kind.textContent = `тембр ${state.aiSpeaker} из ${s.base.speakers}`;
    for (const [id, pick] of r.picks) pick.checked = id === state.aiVoice;
  } else {
    aiListKey = key;
    aiRows = { get: null, num: null, kind: null, picks: new Map() };
    buildAiList(s, voices);
  }
  for (const id of ['aiTry', 'aiFile']) $('#' + id).disabled = aiBusy || !s.encoder || !state.aiVoice;
  $('#aiLive').disabled = (!s.encoder || !state.aiVoice) && !aiLiveOn;
  renderAiHero(s);
  if (s.downloading != null || s.base.downloading != null) aiPoll = setTimeout(renderAi, 700);
}
function buildAiList(s, voices) {
  // A row of the list: [radio] avatar, name over a line of detail, and its own control at the end
  const row = (name, avatar, kind) => {
    const el = document.createElement('label');
    el.className = 'ai-voice';
    const ava = document.createElement('span');
    ava.className = 'ava';
    ava.setAttribute('aria-hidden', 'true'); // inside the radio's label: its letters must not join the radio's name
    aiAvatar(ava, avatar, name);
    const text = document.createElement('span');
    text.className = 'vr-text';
    const b = document.createElement('b');
    b.textContent = name;
    b.title = name;
    const small = document.createElement('small');
    small.textContent = kind;
    text.append(b, small);
    el.append(ava, text);
    return { el, small };
  };
  // Its own name: the row's label also holds the stepper and «Убрать», which must not join what the radio is called
  const radio = (id, name, onPick) => {
    const pick = document.createElement('input');
    pick.type = 'radio';
    pick.name = 'aiVoice';
    pick.checked = id === state.aiVoice;
    pick.setAttribute('aria-label', name);
    pick.addEventListener('change', onPick);
    aiRows.picks.set(id, pick);
    return pick;
  };
  // The open voices come first: one free model, 109 timbres.
  const { el: open, small: openKind } = row(AI_OPEN, 'ОГ', s.base.present ? `тембр ${state.aiSpeaker} из ${s.base.speakers}` : `${s.base.speakers} тембров, бесплатно`);
  if (s.base.present) {
    const pick = radio('base', AI_OPEN, () => { state.aiVoice = 'base'; save(); renderAi(); });
    const num = document.createElement('input');
    num.type = 'number';
    num.min = 0;
    num.max = s.base.speakers - 1;
    num.value = state.aiSpeaker;
    num.className = 'ai-speaker';
    num.setAttribute('aria-label', 'Номер тембра');
    // The number and its − / + share one step: it picks the open voices, and a live voice changes timbre at once
    const setSpeaker = (n) => {
      state.aiSpeaker = clamp(Math.round(Number(n) || 0), 0, s.base.speakers - 1);
      num.value = state.aiSpeaker;
      state.aiVoice = 'base';
      pick.checked = true;
      save();
      if (aiLiveOn) window.auraSystem.aiLiveSet(state.aiPitch || 0, state.aiSpeaker);
      openKind.textContent = `тембр ${state.aiSpeaker} из ${s.base.speakers}`;
      renderAiHero(aiLast || s); // the latest status: the list may be older than the last poll
    };
    num.addEventListener('change', () => setSpeaker(num.value));
    const step = (d, label, text) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.d = d;
      b.setAttribute('aria-label', label);
      b.textContent = text;
      b.addEventListener('click', (e) => {
        e.preventDefault(); // it sits in the row's label
        setSpeaker(state.aiSpeaker + d);
      });
      return b;
    };
    const stepper = document.createElement('span');
    stepper.className = 'stepper';
    stepper.append(step(-1, 'Предыдущий тембр', '−'), num, step(1, 'Следующий тембр', '+'));
    open.prepend(pick);
    open.append(stepper);
    Object.assign(aiRows, { num, kind: openKind });
  } else {
    const get = document.createElement('button');
    get.type = 'button';
    get.className = 'pill small';
    get.disabled = s.base.downloading != null;
    get.textContent = s.base.downloading != null ? `Скачиваю… ${Math.round(s.base.downloading * 100)} %` : `Скачать, ${s.base.megabytes} МБ`;
    get.addEventListener('click', async (e) => {
      e.preventDefault();
      const done = window.auraSystem.aiBase();
      setTimeout(renderAi, 300);
      if (!(await done)) aiNote('Не получилось скачать открытые голоса. Проверьте интернет и попробуйте ещё раз.', true);
      renderAi();
    });
    open.append(get);
    aiRows.get = get;
  }
  const list = $('#aiVoices');
  list.replaceChildren(
    open,
    ...(voices.length
      ? voices.map((v) => {
          const { el } = row(v.name, firstLetter(v.name), v.pitched ? 'свой голос · с высотой' : 'свой голос · без высоты');
          el.prepend(radio(v.id, v.name, () => { state.aiVoice = v.id; save(); renderAiHero(aiLast || s); }));
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'link quiet';
          del.textContent = 'Убрать';
          del.setAttribute('aria-label', `Убрать голос «${v.name}»`);
          del.addEventListener('click', (e) => {
            e.preventDefault();
            removeAiVoice(v);
          });
          el.append(del);
          return el;
        })
      : [Object.assign(document.createElement('p'), { className: 'ai-empty', textContent: 'Свои голоса: файл модели RVC второго поколения — .pth (как их обычно выкладывают; aura.txt сама переведёт его в нужный вид, не запуская ничего из файла) или .onnx. Файл .index не нужен.' })])
  );
}
$('#aiGet').addEventListener('click', async () => {
  const done = window.auraSystem.aiDownload();
  setTimeout(renderAi, 300);
  if (!(await done)) aiNote('Не получилось скачать компонент. Проверьте интернет и попробуйте ещё раз.', true);
  renderAi();
});
$('#aiAdd').addEventListener('click', async () => {
  const res = await window.auraSystem.aiAdd();
  if (res?.error) aiNote(res.error, true);
  else if (res?.ok) aiNote('Голос добавлен.');
  renderAi();
});
$('#aiPitch').value = state.aiPitch || 0;
fill($('#aiPitch'));
$('#aiPitchVal').textContent = (state.aiPitch > 0 ? '+' : '') + (state.aiPitch || 0);
$('#aiPitch').addEventListener('input', (e) => {
  state.aiPitch = Number(e.target.value);
  $('#aiPitchVal').textContent = (state.aiPitch > 0 ? '+' : '') + state.aiPitch;
  fill(e.target);
  save();
  if (aiLiveOn) window.auraSystem.aiLiveSet(state.aiPitch, state.aiSpeaker || 0);
});
// The neural voice sits on top of the cleaning part of the voice settings, as it does live: the
// recording first goes through the microphone's chain with tone shaping left out (see
// systemLines), and what comes out of that is what the network hears.
async function throughVoiceSettings(mono) {
  if (!(await window.auraSystem.renderAvailable())) return mono;
  const out = await window.auraSystem.renderSample(mono.slice().buffer, systemLines(true, false, true));
  if (!out) return mono;
  const stereo = new Float32Array(out);
  const voice = new Float32Array(stereo.length >> 1);
  for (let i = 0; i < voice.length; i++) voice[i] = 0.5 * (stereo[2 * i] + stereo[2 * i + 1]);
  return voice;
}
async function aiRun(mono, label) {
  aiBusy = true;
  renderAi();
  const tick = setInterval(async () => {
    const s = await aiStatusNow();
    if (s.converting != null) aiNote(`${label}… ${Math.round(s.converting * 100)} %`);
  }, 500);
  aiNote(`${label}…`);
  const res = await window.auraSystem.aiConvert((await throughVoiceSettings(mono)).slice().buffer, state.aiVoice, state.aiPitch || 0, state.aiSpeaker || 0);
  clearInterval(tick);
  aiBusy = false;
  renderAi();
  if (res.error) return aiNote(`Не получилось: ${res.error}`, true), null;
  return new Float32Array(res.pcm);
}
$('#aiTry').addEventListener('click', async () => {
  if (!engine.running) return aiNote('Сначала включите сферу: запись играет через неё.', true);
  if (engine.sampleMode) {
    engine.stopSample();
    sampleRaw = sampleRendered = null;
    syncBypass();
    pushSystem();
    renderSample();
    $('#aiTry').textContent = 'Послушать этим голосом';
    return aiNote('');
  }
  const stored = await window.auraSystem.loadTake();
  if (!stored) return aiNote('Записи ещё нет. Нажмите «Автонастройку» или «Записать пробу» — и вернитесь сюда.', true);
  const out = await aiRun(new Float32Array(stored), 'Преобразую вашу запись');
  if (!out) return;
  engine.playBuffer(toBuffer(out, 1));
  syncBypass();
  renderSample();
  $('#aiTry').textContent = 'Остановить';
  aiNote('Играет ваша запись выбранным голосом.');
});
$('#aiFile').addEventListener('click', async () => {
  const file = await pickFile('audio/*,video/*');
  if (!file) return;
  let mono;
  try {
    aiNote(`Читаю «${file.name}»…`);
    mono = await decodeMono(file, 600);
  } catch {
    return aiNote('Не получилось прочитать этот файл. Подойдут mp3, wav, m4a, ogg, flac, mp4, webm.', true);
  }
  const out = await aiRun(mono, `Преобразую ${Math.round(mono.length / 48000)} с звука`);
  if (!out) return;
  const token = await window.auraSystem.renderBegin(file.name);
  if (!token) return aiNote('');
  const res = (await sendMono(token, out)) ? await window.auraSystem.renderFinish(token, null) : { ok: false };
  aiNote(res.ok ? `Готово: «${res.name}», ${Math.round(res.seconds)} с.` : 'Не получилось сохранить файл.', !res.ok);
  if (res.ok) addRecent(res, 'ai');
});

/* ───────── Party ─────────
 * A site in a window of its own, its sound taken here (to be passed on to friends), and a stream
 * into the microphone for their voices. This step has no network yet: it proves the two ends. */
const partyTab = tabButtons.find((b) => b.dataset.tab === 'party');
const partyNote = (text, warn = false) => {
  $('#partyNote').textContent = text;
  $('#partyNote').className = warn ? 'footnote warn' : 'footnote';
};
let partyStream = null;
let partyAnalyser = null;
let partyTime = null;
function stopPartyCapture() {
  if (partyStream && partyStream !== partyFeed?.stream) partyStream.getTracks().forEach((t) => t.stop());
  partyStream = partyAnalyser = null;
  partyRtc?.setSource(null);
  $('#partyLevel').style.transform = 'scaleX(0)';
}
// The sound of the party window, and of nothing else (main.js decides what is handed over).
async function startPartyCapture() {
  stopPartyCapture();
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
    stream.getVideoTracks().forEach((t) => t.stop()); // only the sound is wanted
    if (!stream.getAudioTracks().length) throw new Error('no audio');
    partyStream = stream;
    partyRtc?.setSource(stream);
    const ctx = engine.ctx || new AudioContext({ sampleRate: 48000 });
    partyAnalyser = ctx.createAnalyser();
    partyAnalyser.fftSize = 2048;
    partyTime = new Float32Array(2048);
    ctx.createMediaStreamSource(stream).connect(partyAnalyser);
  } catch {
    partyNote('Не получилось взять звук окна.', true);
  }
}
/* A program as the source: its sound arrives as raw samples (native/capture.cpp) and is turned
 * into a stream here, so everything downstream — the meter, the friends — treats it like the window's. */
const PARTY_FEED = `
class PartyFeed extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(48000); this.w = 0; this.r = 0; this.port.onmessage = (e) => { const x = new Float32Array(e.data); for (let i = 0; i < x.length; i++) { this.buf[this.w] = x[i]; this.w = (this.w + 1) % 48000; } }; }
  process(_in, outputs) {
    const out = outputs[0][0];
    let waiting = (this.w - this.r + 48000) % 48000;
    if (waiting > 14400) { this.r = (this.w - 2880 + 48000) % 48000; waiting = 2880; } // more than 0.3 s behind: skip to the newest
    for (let i = 0; i < out.length; i++) { if (waiting > 0) { out[i] = this.buf[this.r]; this.r = (this.r + 1) % 48000; waiting--; } else out[i] = 0; }
    return true;
  }
}
registerProcessor('party-feed', PartyFeed);
`;
let partyFeed = null; // { ctx, node, stream }
let partyAppPid = 0;
async function startAppCapture(pid) {
  stopPartyCapture();
  if (!partyFeed) {
    const ctx = new AudioContext({ sampleRate: 48000 });
    const url = URL.createObjectURL(new Blob([PARTY_FEED], { type: 'application/javascript' }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(ctx, 'party-feed', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
    const dest = ctx.createMediaStreamDestination();
    node.connect(dest);
    partyFeed = { ctx, node, stream: dest.stream };
  }
  partyAppPid = pid;
  if (!(await window.auraSystem.partyCapture(pid))) { partyAppPid = 0; $('#partyApp').value = ''; renderParty(); return partyNote('Не получилось начать захват этой программы.', true); } // the pane stays on «Программа»: the user is choosing
  await partyFeed.ctx.resume();
  partyStream = partyFeed.stream;
  partyRtc?.setSource(partyStream);
  partyAnalyser = partyFeed.ctx.createAnalyser();
  partyAnalyser.fftSize = 2048;
  partyTime = new Float32Array(2048);
  partyFeed.node.connect(partyAnalyser);
  partyNote('Друзья будут слышать звук выбранной программы. Вы сами слышите её как обычно.');
}
window.auraSystem?.onPartyPcm?.((pcm) => partyAppPid && partyFeed?.node.port.postMessage(pcm, [pcm]));
async function listPartyApps() {
  const select = $('#partyApp');
  const apps = await ('partyApps' in (fixture || {}) ? Promise.resolve(fixture.partyApps) : window.auraSystem.partyApps());
  if (apps === null) { select.disabled = true; select.options[0].textContent = 'Захват программ появится после обновления модуля'; return; }
  const keep = String(partyAppPid || '');
  select.replaceChildren(new Option('Не выбрана — источник: окно пати', ''), ...apps.map((a) => new Option(`${a.name} — ${a.title}`, String(a.pid))));
  select.value = [...select.options].some((o) => o.value === keep) ? keep : '';
}
// «Сайт | Программа»: which pane shows. Picking «Программа» changes nothing yet — the source changes when a program is
// picked; «Сайт» while a program is captured drops it (the select's own change goes back to the window).
let partySrcView = partyAppPid ? 'app' : 'site';
function renderPartySrc() {
  for (const b of $('#partySrc').children) b.setAttribute('aria-checked', String(b.dataset.src === partySrcView));
  $('#partyPaneSite').hidden = partySrcView !== 'site';
  $('#partyPaneApp').hidden = partySrcView !== 'app';
  rovingTabs($('#partySrc'));
}
for (const b of $('#partySrc').children) {
  b.addEventListener('click', () => {
    if (b.dataset.src === partySrcView) return;
    partySrcView = b.dataset.src;
    if (partySrcView === 'site' && partyAppPid) {
      $('#partyApp').value = '';
      $('#partyApp').dispatchEvent(new Event('change'));
    }
    renderPartySrc();
    if (partySrcView === 'app') listPartyApps(); // the list (or «появится после обновления модуля») before the select is touched
  });
}
renderPartySrc();
if (partySrcView === 'app') listPartyApps();
$('#partyApp').addEventListener('pointerdown', listPartyApps);
$('#partyApp').addEventListener('focus', listPartyApps);
$('#partyApp').addEventListener('change', async (e) => {
  const pid = Number(e.target.value) || 0;
  if (pid) return startAppCapture(pid);
  partyAppPid = 0;
  await window.auraSystem.partyCaptureStop();
  stopPartyCapture();
  partyNote('');
  renderParty();
});

async function renderParty() {
  const s = await window.auraSystem.partyState();
  $('#partyTitle').textContent = s.open ? s.title || s.url : 'Окно закрыто';
  $('#partyClose').hidden = !s.open;
  $('#partyOpen').textContent = s.open ? 'Перейти' : 'Открыть';
  if (partyAppPid) return; // a program is the source: the window's sound is not taken
  if (!s.open && partyStream) stopPartyCapture();
  if (s.open && !partyStream) startPartyCapture();
}
$('#partyUrl').value = state.partyUrl || '';
// The address row is no <label> (its button would join the field's name): a click on its empty part still reaches the field
$('#partyUrl').closest('.addr').addEventListener('click', (e) => {
  if (!e.target.closest('input, button')) $('#partyUrl').focus();
});
$('#partyOpen').addEventListener('click', async () => {
  state.partyUrl = $('#partyUrl').value.trim();
  save();
  const res = await window.auraSystem.partyOpen(state.partyUrl);
  if (res.error) return partyNote(res.error, true);
  partyNote('');
  setTimeout(renderParty, 800);
});
$('#partyUrl').addEventListener('keydown', (e) => e.key === 'Enter' && $('#partyOpen').click());
$('#partyClose').addEventListener('click', async () => {
  await window.auraSystem.partyClose();
  renderParty();
});
$('#partyBeep').addEventListener('click', async () => {
  if (!sys.installed) return partyNote('Подмешивание идёт через модуль в микрофоне: встройте его в «Настройках».', true);
  await window.auraSystem.partyBeep();
  partyNote('Сигнал отправлен. Если модуль ещё не обновлён, его не будет слышно — обновите модуль в «Настройках».');
});
setInterval(() => {
  if (!state.party || partyTab.getAttribute('aria-selected') !== 'true') return;
  renderParty();
}, 2000);
setInterval(() => {
  if (!partyAnalyser || !windowVisible) return;
  partyAnalyser.getFloatTimeDomainData(partyTime);
  let sum = 0;
  for (let i = 0; i < partyTime.length; i++) sum += partyTime[i] * partyTime[i];
  const db = 10 * Math.log10(sum / partyTime.length + 1e-12);
  $('#partyLevel').style.transform = `scaleX(${clamp((db + 60) / 54, 0, 1).toFixed(3)})`;
}, 80);
/* Friends: a code, a request to come in, then sound both ways (party-rtc.js). */
let partyRtc = null;
let partyRole = null; // 'host' | 'guest'
let partyCodeNow = '';
const partyPeople = new Map(); // id → { name, state: 'asking' | 'in' | 'on' }
const partyVoice = new Audio(); // guest: what the host passes on
function renderPeople() {
  const box = $('#partyMembers');
  // Asking first (a stable sort: the rest keep their order), so a late guest is never folded into «+N» or the list's end
  const people = [...partyPeople].sort(([, a], [, b]) => (b.state === 'asking') - (a.state === 'asking'));
  box.replaceChildren(
    ...people.map(([id, p]) => {
      const row = document.createElement('div');
      row.className = 'party-member';
      row.dataset.state = p.state;
      const ava = document.createElement('span');
      ava.className = 'ava';
      ava.setAttribute('aria-hidden', 'true');
      ava.textContent = firstLetter(p.name);
      ava.style.setProperty('--h', hueOf(p.name));
      const text = document.createElement('span');
      text.className = 'm-text';
      const name = document.createElement('b');
      name.dir = 'auto';
      name.textContent = name.title = p.name;
      const note = document.createElement('small');
      note.textContent = p.state === 'asking' ? 'хочет войти' : p.state === 'on' ? 'на связи' : 'соединяется…';
      text.append(name, note);
      const actions = document.createElement('span');
      actions.className = 'party-actions';
      const button = (label, cls, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = cls;
        b.textContent = label;
        b.addEventListener('click', fn);
        actions.append(b);
      };
      if (p.state === 'asking') {
        button('Отказать', 'pill small', () => answerGuest(id, false));
        button('Впустить', 'pill small prominent', () => answerGuest(id, true));
      } else {
        button('Убрать', 'pill small', () => window.auraSystem.partyKick(id));
      }
      row.append(ava, text, actions);
      return row;
    })
  );
  AuraView.friends({
    role: partyRole,
    joined: partyGuestIn,
    people: people.map(([, p]) => ({ name: p.name, state: p.state, letter: firstLetter(p.name), hue: hueOf(p.name) })),
  });
  // Nobody is waiting any more (let in, refused, gone, the party closed): the green dot on «Пати» goes too
  if (![...partyPeople.values()].some((p) => p.state === 'asking')) AuraView.attention({ party: false });
  publishHubState(); // every change of partyPeople / partyRole ends here
}
// Впустить — люди обновятся сами, событием member; отказать — убрать из списка сразу
function answerGuest(id, ok) {
  window.auraSystem.partyAnswer(id, ok);
  if (!ok) {
    partyPeople.delete(id);
    renderPeople();
  }
}
let partyGuestIn = false; // the guest's sound is connected (set by onPeer, never read from the status text)
function renderPartyNet(status = '') {
  $('#partyIdle').hidden = !!partyRole;
  $('#partyLive').hidden = !partyRole;
  $('#partyCopy').hidden = partyRole !== 'host';
  const box = $('#partyStatus');
  box.classList.toggle('code-block', partyRole === 'host' && !status);
  if (status) box.textContent = status;
  else if (partyRole === 'host') {
    const lab = document.createElement('span');
    lab.className = 'code-lab';
    lab.textContent = 'Код пати — отправьте друзьям';
    const code = document.createElement('span');
    code.className = 'code';
    code.textContent = partyCodeNow;
    box.replaceChildren(lab, code);
  } else if (!partyRole) box.textContent = '';
  // The tag in the card's head: закрыта (grey), открыта / в пати (green), подключаюсь (blinking)
  const tag = !partyRole ? 'пати закрыта' : partyRole === 'host' ? 'пати открыта' : partyGuestIn ? 'в пати' : 'подключаюсь';
  $('#partyTagText').textContent = tag;
  $('#partyTag').classList.toggle('off', !partyRole);
  $('#partyTag').classList.toggle('wait', partyRole === 'guest' && !partyGuestIn);
  $('#partyLeave').hidden = !partyRole;
  $('#partyLeave').textContent = partyRole === 'host' ? 'Закрыть пати' : 'Выйти';
  renderPeople();
}
async function partyStop(note = '') {
  await window.auraSystem.partyLeave();
  await partyRtc?.destroy();
  partyRtc = null;
  partyRole = null;
  partyGuestIn = false;
  syncMic();
  partyPeople.clear();
  partyVoice.srcObject = null;
  renderPartyNet();
  if (note) partyNote(note);
}
// Devices chosen in Settings apply to a party that is already going: where the guest hears the
// host's sound, and which microphone the guest speaks into.
const partyMic = () => navigator.mediaDevices.getUserMedia({ audio: { deviceId: state.inputId ? { exact: state.inputId } : undefined, echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
async function partyDevices() {
  if (partyVoice.srcObject) partyVoice.setSinkId(state.monitorId || '').catch(() => partyNote('Не получилось переключить звук пати на эти наушники.', true));
  if (partyRole !== 'guest' || !partyRtc?.micStream) return;
  const now = partyRtc.micStream.getAudioTracks()[0]?.getSettings().deviceId;
  if (state.inputId ? now === state.inputId : now === 'default') return; // already on it
  try {
    const mic = await partyMic();
    await partyRtc.setMic(mic);
    partyRtc.micStream = mic;
  } catch {
    partyNote('Не получилось открыть этот микрофон — в пати остался прежний.', true);
  }
}
navigator.mediaDevices.addEventListener('devicechange', () => partyDevices()); // headphones unplugged, a new default: follow it
const newPartyRtc = () =>
  new PartyRtc({
    signal: (id, msg) => window.auraSystem.partySignal(id, msg),
    sendAudio: (id, d) => window.auraSystem.partyAudio(id, d),
    onMix: (buffer) => window.auraSystem.partyMix(buffer),
    onVoice: (stream) => {
      partyVoice.srcObject = stream;
      partyVoice.setSinkId(state.monitorId || '').catch(() => {});
      partyVoice.play().catch(() => {});
    },
    onPeer: (id, s, piped) => {
      const p = partyPeople.get(id);
      if (p && s === 'connected') { p.state = 'on'; renderPeople(); }
      if (partyRole === 'guest' && s === 'connected') {
        partyGuestIn = true;
        renderPartyNet('Вы в пати. Слышите то, что звучит у хоста; ваш микрофон идёт собеседнику.');
      }
      if (s === 'connected' && piped) partyNote('Обычный звуковой канал не пробился через сеть — звук идёт по запасному. Задержка может быть чуть больше.');
    },
  });
$('#partyName').value = state.partyName || '';
$('#partyName').addEventListener('change', (e) => { state.partyName = e.target.value.trim().slice(0, 24); save(); });
// The button and the hub's party.start: { code } or { error }
async function startPartyHost() {
  if (state.partyDiscord) return { error: 'сначала выключите пати через Discord' }; // кнопка в это время недоступна
  if (!sys.installed) {
    partyNote('Голоса друзей попадают в микрофон через модуль: встройте его в «Настройках».', true);
    return { error: 'aura.txt не встроена в микрофон' };
  }
  partyNote('Создаю пати…');
  const res = await window.auraSystem.partyHost();
  if (res.error) {
    partyNote(res.error, true);
    return res;
  }
  partyRole = 'host';
  syncMic(); // a party keeps the capture in the tray (see «The microphone in the tray»)
  partyCodeNow = res.code;
  partyRtc = newPartyRtc();
  partyRtc.setSource(partyStream);
  partyNote(partyStream ? '' : 'Выберите сайт или программу в «Что слушаем» — друзья будут слышать их звук.');
  renderPartyNet();
  return { code: res.code };
}
$('#partyCreate').addEventListener('click', () => startPartyHost());
$('#partyCopy').addEventListener('click', () => navigator.clipboard.writeText(partyCodeNow).then(() => flash('Код скопирован')));
$('#partyJoin').addEventListener('click', async () => {
  if (state.partyDiscord) return; // пати по коду и пати через Discord вместе не идут
  const name = $('#partyName').value.trim() || 'Гость';
  let mic = null;
  try { // echo cancelling on: what you hear from the party must not go back into it through your microphone
    mic = await partyMic();
  } catch {
    return partyNote('Не получилось открыть микрофон.', true);
  }
  partyNote('Ищу пати…');
  partyRtc = newPartyRtc();
  await partyRtc.asGuest(mic);
  partyRole = 'guest';
  partyGuestIn = false;
  syncMic(); // a party keeps the capture in the tray (see «The microphone in the tray»)
  const res = await window.auraSystem.partyJoin($('#partyCode').value, name);
  if (res.error) {
    mic.getTracks().forEach((t) => t.stop());
    await partyStop();
    return partyNote(res.error, true);
  }
  partyRtc.micStream = mic;
  renderPartyNet('Ищу пати по коду…');
  setTimeout(async () => {
    if (partyRole !== 'guest' || !$('#partyStatus').textContent.startsWith('Ищу')) return;
    renderPartyNet('Пати с таким кодом пока не нашлась. Проверьте код; хост должен держать раздел открытым. Проверяю вашу сеть…');
    const verdict = partyVerdict(await window.auraSystem.partyCheck());
    if (partyRole === 'guest' && $('#partyStatus').textContent.startsWith('Пати с таким')) { renderPartyNet('Пати с таким кодом пока не нашлась — поиск продолжается.'); partyNote(verdict.text, !verdict.ok); }
  }, 15000);
});
// The network, in words a person can act on (and read out to the friend on the other end).
function partyVerdict(c) {
  if (!c.directory) return { ok: false, text: 'Проверка связи: эта сеть не пускает к общему справочнику, где ищутся пати по коду. Отсюда пати не найти и не создать. Обычно так делает провайдер или фильтр; помогает другая сеть или VPN.' };
  if (c.symmetric) return { ok: false, text: 'Проверка связи: справочник доступен, но роутер или провайдер выдаёт новый порт на каждое соединение (так бывает у мобильного интернета и части провайдеров). Соединиться получится только с тем, у кого сеть обычная; двое с такой сетью друг до друга не достучатся.' };
  if (!c.stun) return { ok: true, text: 'Проверка связи: справочник доступен, сеть обычная. Служебные серверы звукового канала не отвечают — звук пойдёт по запасному каналу.' };
  return { ok: true, text: `Проверка связи: всё в порядке — справочник доступен (${(c.ms / 1000).toFixed(1)} с), сеть обычная, серверы звукового канала отвечают (${c.stun} из ${c.stunAll}).` };
}
$('#partyCheck').addEventListener('click', async (e) => {
  const btn = e.currentTarget; // e.target is often the icon or a line of text inside the row
  const hint = btn.querySelector('small');
  const was = hint.textContent;
  btn.disabled = true;
  hint.textContent = 'Проверяю связь, до 15 секунд…';
  partyNote('Проверяю связь, до 15 секунд…');
  const verdict = partyVerdict(await window.auraSystem.partyCheck());
  partyNote(verdict.text, !verdict.ok);
  hint.textContent = was;
  btn.disabled = false;
});
$('#partyHowOpen').addEventListener('click', (e) => AuraView.openSheet('partyHow', e.currentTarget));
$('#partyCode').addEventListener('keydown', (e) => e.key === 'Enter' && $('#partyJoin').click());
// The button and the hub's party.stop
function leaveParty() {
  partyRtc?.micStream?.getTracks().forEach((t) => t.stop());
  const done = partyStop();
  partyNote('');
  return done;
}
$('#partyLeave').addEventListener('click', () => leaveParty());
// Someone asks to come in: the window jumps to «Пати» when it is in sight; otherwise a green dot waits on the tab
function partyRequest(p, jump) {
  partyPeople.set(p.id, { name: p.name, state: 'asking' });
  renderPeople();
  flash(`${p.name} хочет войти в пати`);
  if (jump) showTab('party');
  if (partyTab.getAttribute('aria-selected') !== 'true') AuraView.attention({ party: true });
}
window.auraSystem?.onParty?.((name, p) => {
  if (name === 'request') partyRequest(p, windowVisible);
  if (name === 'member') { partyPeople.set(p.id, { name: p.name, state: 'in' }); renderPeople(); partyRtc?.addGuest(p.id); }
  if (name === 'left') { partyPeople.delete(p.id); partyRtc?.close(p.id); renderPeople(); }
  if (name === 'signal') partyRtc?.onSignal(p.id, p.msg);
  if (name === 'audio') partyRtc?.onAudio(p.id, p.d);
  if (name === 'waiting') renderPartyNet('Нашёл пати. Жду, пока хост впустит…');
  if (name === 'joined') renderPartyNet('Вас впустили, соединяюсь…');
  if (name === 'denied') { partyRtc?.micStream?.getTracks().forEach((t) => t.stop()); partyStop('Хост не впустил.'); }
  if (name === 'capture-ended' && partyAppPid) { partyAppPid = 0; partySrcView = 'site'; renderPartySrc(); $('#partyApp').value = ''; stopPartyCapture(); partyNote('Программа закрылась — захват остановлен.'); renderParty(); }
  if (name === 'ended' && partyRole === 'guest') { partyRtc?.micStream?.getTracks().forEach((t) => t.stop()); partyStop('Пати закрыта.'); }
  if (name === 'discord') { partyDiscordNow = { ...partyDiscordNow, ...p }; renderPartyDiscord(); publishHubState(); }
});
renderPartyNet();

function applyPartySwitch() {
  partyTab.hidden = !state.party;
  $('#partyOn').checked = !!state.party;
  if (!state.party) AuraView.attention({ party: false }); // the tab shown again later carries no old dot
  if (!state.party && partyTab.getAttribute('aria-selected') === 'true') showTab('voice');
}
// The switch in Settings, and party.start when the section is off
async function setPartyOn(on) {
  state.party = on;
  save();
  if (!state.party) { partyAppPid = 0; partySrcView = 'site'; renderPartySrc(); $('#partyApp').value = ''; await window.auraSystem.partyCaptureStop(); stopPartyCapture(); await window.auraSystem.partyClose(); if (partyRole) await partyStop(); }
  applyPartySwitch();
  pushSystem();
  syncMic(); // with «Пати через Discord» on, the party keeps the capture in the tray (see «The microphone in the tray»)
  await tellPartyDiscord(); // режим Discord работает, только пока раздел включён
  publishHubState();
}

/* «Пати через Discord»: собеседник на сайте слышит звонок Discord. Звук Discord берёт main.js (свой AuraCapture).
 * Сайт в окне пати — смешивает с микрофоном сама его страница (party-preload.js). Сайт в своём браузере — смешивает
 * это окно и играет в виртуальный кабель (party-cable.js), а браузер берёт кабель микрофоном. В системный микрофон
 * звонок не идёт ни так, ни так, поэтому Discord по-прежнему получает только голос, без эха. Модуль в микрофоне
 * для этого не нужен. С пати по коду не совмещается. */
const PARTY_WHERE = ['window', 'browser'];
let partyDiscordNow = { available: false, on: false, site: false, found: false, hearing: false }; // что сообщил main.js
const partyPreloadWanted = () => !!(state.party && state.partyDiscord && state.partyDiscordWhere === 'window');
async function tellPartyDiscord() {
  if (DATA) return renderPartyDiscord(); // dev runs never reach the real Discord capture or the cable
  if (state.party && state.partyDiscord) await namesNow(); // launched into the tray: the cable is found by its name
  await partyCableFind();
  const on = !!(state.party && state.partyDiscord);
  const s = await window.auraSystem?.partyDiscordMode?.(on, state.partyDiscordWhere, !!partyCableNow.id);
  if (s) partyDiscordNow = { ...partyDiscordNow, ...s };
  renderPartyDiscord();
  partyCableSync();
}
// Слышит ли сайт звонок сейчас: в окне пати — захват идёт и окно открыто, в браузере — захват идёт и смесь играет в кабель
function partyDiscordHearing() {
  if (!state.partyDiscord || !partyDiscordNow.hearing) return false;
  return state.partyDiscordWhere === 'browser' ? !!cableMix?.playing : !!partyDiscordNow.site;
}
function renderPartyDiscord() {
  const s = partyDiscordNow;
  const on = !!state.partyDiscord;
  const browser = on && state.partyDiscordWhere === 'browser';
  const box = $('#partyDiscord');
  box.checked = on;
  box.disabled = !s.available && !on; // включённый можно выключить всегда
  const cable = partyCableNow;
  const pick = !cable.id && state.partyCableId === '' && cable.vb; // кабель есть, но в списке выбрано «Не выбран»
  let text = '';
  if (!s.available) text = 'Недоступно: нет компонента захвата звука — обновите aura.txt';
  else if (browser) {
    text = !cable.id ? (pick ? 'Выберите кабель в списке' : 'Нужен виртуальный звуковой кабель')
      : cableFailed ? 'Не получилось вывести звук в кабель'
      : !s.found ? 'Discord не запущен'
      : partyDiscordHearing() ? 'В кабель идёт ваш голос и звонок' : 'Подключаюсь к звуку Discord…';
  } else if (on) text = !s.site ? 'Откройте окно пати' : s.hearing ? 'Сайт слышит звонок' : s.found ? 'Подключаюсь к звуку Discord…' : 'Discord не запущен';
  const status = $('#partyDiscordStatus');
  status.textContent = text;
  status.hidden = !text;
  status.classList.toggle('ok', !!(s.available && partyDiscordHearing()));
  // Где открыт сайт и что для браузера нужен кабель, видно и до включения режима: иначе о кабеле не узнать
  const viaCable = state.partyDiscordWhere === 'browser';
  $('#partyWhereRow').hidden = false;
  for (const b of $('#partyWhere').children) b.setAttribute('aria-checked', String(b.dataset.where === state.partyDiscordWhere));
  rovingTabs($('#partyWhere'));
  $('#partyCableRow').hidden = !viaCable;
  $('#partyCableNeed').hidden = !viaCable;
  $('#partyCableNote').textContent = cable.id
    ? 'Для сайта в браузере нужен виртуальный звуковой кабель — у вас он уже есть. Это драйвер стороннего разработчика, например VB-Cable.'
    : 'Для сайта в браузере нужен виртуальный звуковой кабель, например бесплатный VB-Cable. Это драйвер стороннего разработчика: aura.txt его не устанавливает. Скачайте и установите его сами — после этого он появится здесь.';
  $('#partyCableGet').textContent = cable.id ? 'Страница VB-Cable' : 'Скачать VB-Cable';
  const hint = $('#partyCableHint');
  hint.hidden = !(browser && s.available && partyDiscordHearing());
  hint.textContent = `В браузере выберите микрофоном «${cable.mic}» — только для этого сайта.`;
  $('#partyCableDefault').hidden = !(browser && cable.isDefault);
  const code = on; // пати по коду в это время недоступна
  for (const id of ['partyCreate', 'partyJoin', 'partyCode']) $('#' + id).disabled = code;
  $('#partyCodeOff').hidden = !code;
  // Nothing under the veil stays in the Tab order: the name, the code, «Скопировать код», the members' buttons
  for (const el of $('#partyFriends').children) if (el.id !== 'partyCodeOff') el.inert = code;
}
$('#partyDiscordOff').addEventListener('click', () => {
  $('#partyDiscord').checked = false;
  $('#partyDiscord').dispatchEvent(new Event('change'));
});
// Переключатель и команда хаба party.discord. Ошибки — текстом хаба.
async function setPartyDiscord(on) {
  if (on && partyRole) throw new Error('сначала выйдите из пати по коду');
  if (on && !partyDiscordNow.available) throw new Error('режим недоступен');
  state.partyDiscord = !!on;
  save();
  syncMic(); // a party keeps the capture in the tray (see «The microphone in the tray»)
  await tellPartyDiscordRemade();
  publishHubState();
}
// Сказать main.js о режиме; если окно пати из-за этого сделано заново (preload появился или ушёл) — его звук
// для индикатора берётся снова
async function tellPartyDiscordRemade() {
  const wasOpen = partyDiscordNow.site;
  const before = partyPreloadWanted();
  await tellPartyDiscord();
  if (wasOpen && before !== partyPreloadWanted() && !partyAppPid) {
    stopPartyCapture();
    renderParty();
  }
}
// Где открыт сайт — сегменты в «Окне пати»
async function setPartyDiscordWhere(where) {
  if (!PARTY_WHERE.includes(where) || where === state.partyDiscordWhere) return;
  state.partyDiscordWhere = where;
  save();
  await tellPartyDiscordRemade();
  publishHubState();
}
$('#partyWhere').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-where]');
  if (b) setPartyDiscordWhere(b.dataset.where);
});

/* Вариант «В браузере»: устройство кабеля и смесь, которая в него играет.
 * Автопоиск берёт только VB-Cable; Steam Streaming и прочие выходы — только если человек выбрал их сам. */
const CABLE_AUTO = /VB-Audio|CABLE Input/i;
const CABLE_NEVER_AUTO = /steam streaming/i;
let partyCableNow = { id: '', mic: 'CABLE Output', vb: false, isDefault: false };
async function partyCableFind() {
  let all = [];
  try {
    all = fixture ? fixture.devices() : await navigator.mediaDevices.enumerateDevices();
  } catch {}
  const outputs = all.filter((d) => d.kind === 'audiooutput' && real(d)); // «по умолчанию» и «связь» кабелю ни к чему
  const vb = outputs.filter((d) => CABLE_AUTO.test(d.label) && !CABLE_NEVER_AUTO.test(d.label));
  if (state.partyCableId === undefined && vb.length) {
    state.partyCableId = (vb.find((d) => /CABLE Input/i.test(d.label)) || vb[0]).deviceId; // обычный вход кабеля раньше 16-канального; не нашли — остаётся undefined: кабель, поставленный позже, найдётся сам
    save();
  }
  const dev = state.partyCableId ? outputs.find((d) => d.deviceId === state.partyCableId) : null;
  const virtual = dev && VIRTUAL.find((v) => v.re.test(dev.label));
  // Кабель стал в Windows устройством по умолчанию (записи или воспроизведения, обычного или «связи»)?
  const names = [/VB-Audio|CABLE Input|CABLE Output/i, ...(virtual ? [virtual.re, new RegExp(virtual.mic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')] : [])];
  const isDefault = all.some((d) => (d.deviceId === 'default' || d.deviceId === 'communications') && (d.kind === 'audioinput' || d.kind === 'audiooutput') && names.some((re) => re.test(d.label)));
  partyCableNow = { id: dev?.deviceId || '', mic: virtual?.mic || 'CABLE Output', vb: vb.length > 0, isDefault };
  fillSelect($('#partyCableId'), outputs, state.partyCableId, 'Не выбран');
}
$('#partyCableId').addEventListener('change', (e) => {
  state.partyCableId = e.target.value;
  save();
  tellPartyDiscord().then(publishHubState);
});
$('#partyCableGet').addEventListener('click', () => window.auraSystem?.openCableSite?.());
navigator.mediaDevices.addEventListener('devicechange', () => tellPartyDiscord().then(publishHubState)); // кабель поставили или он пропал

/* Смесь для кабеля. Голос:
 *   модуль встроен — настоящий микрофон из настроек, без обработки браузера: всё уже сделал модуль;
 *   модуль не встроен, обработка включена — голос движка, ровно то, что уходит в «Выход в приложения»;
 *     если «Выход в приложения» — тот же кабель, голос туда уже играет движок, и в смесь идёт только звонок;
 *   модуль не встроен, обработка выключена — микрофон как есть.
 * Всё пересобирается, когда меняется хоть что-то из этого; режим выключили, вариант сменили, кабель пропал —
 * смесь останавливается, её микрофон и контекст освобождаются, а main.js останавливает захват. */
let cableMix = null;
let cableKey = '';
let cableFailed = false;
let cableChain = Promise.resolve();
function partyCableVoice() {
  if (sys.installed || !engine.running) return 'mic';
  return state.outputId && state.outputId === partyCableNow.id ? 'none' : 'engine';
}
function partyCableSync() {
  cableChain = cableChain.then(partyCableApply, partyCableApply);
  return cableChain;
}
async function partyCableApply() {
  const want = !DATA && !TEST && !PROBE && state.party && state.partyDiscord && state.partyDiscordWhere === 'browser' && partyDiscordNow.available && partyCableNow.id;
  const voice = want ? partyCableVoice() : '';
  const key = want ? [partyCableNow.id, voice, voice === 'mic' ? state.inputId : '', voice === 'engine' ? engine.generation : ''].join('|') : '';
  if (key === cableKey) return;
  cableKey = key;
  cableFailed = false;
  const old = cableMix;
  cableMix = null;
  if (old) {
    await old.stop();
    engine.releaseVoiceStream();
  }
  if (key) {
    const mix = new CableMix();
    mix.onchange = () => { renderPartyDiscord(); publishHubState(); };
    try {
      let stream = null;
      if (voice === 'engine') stream = engine.voiceStream();
      if (voice === 'mic') stream = await partyCableMic();
      await mix.start({ voice: stream, own: voice === 'mic', sinkId: partyCableNow.id });
      cableMix = mix;
    } catch (err) {
      console.error('party cable failed:', err?.name, err?.message);
      engine.releaseVoiceStream();
      cableFailed = true; // до следующей перемены: та же попытка не повторяется по кругу
    }
  }
  renderPartyDiscord();
  publishHubState();
}
// Микрофон для кабеля: тот, что в настройках (пропал — системный), без эхоподавления, шумодава и АРУ браузера
async function partyCableMic() {
  const ask = (id) => navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  try {
    return await ask(state.inputId);
  } catch (err) {
    if (!state.inputId) throw err;
    return ask('');
  }
}
engine.onchange = () => partyCableSync(); // обработку включили или выключили: голос для кабеля берётся заново
window.auraSystem?.onPartyCablePcm?.((pcm) => cableMix?.push(pcm));
$('#partyDiscord').addEventListener('change', async (e) => {
  try {
    await setPartyDiscord(e.target.checked);
    partyNote('');
  } catch (err) {
    e.target.checked = !!state.partyDiscord;
    const m = String(err?.message || err);
    partyNote(m.charAt(0).toUpperCase() + m.slice(1) + '.', true);
  }
});
tellPartyDiscord();
$('#partyOn').addEventListener('change', (e) => setPartyOn(e.target.checked));
$('#partyForget').addEventListener('click', (e) => AuraView.openSheet('partyForget', e.currentTarget));
$('#partyForgetYes').addEventListener('click', async () => {
  AuraView.closeSheets(); // focus goes back to «Удалить…»
  stopPartyCapture();
  await window.auraSystem.partyForget();
  flash('Данные пати удалены: входы на сайты, куки, кэш');
});
applyPartySwitch();

/* ───────── Start with Windows ───────── */
// Переключить можно и в меню значка: тогда main.js присылает «autostart», и галочка здесь, и пункт в core.txt
// («Общие» → «Запуск и обновления») берут настоящее состояние, а не то, что было при открытии окна
function readAutostart(publish) {
  window.auraSystem?.getAutostart?.().then((on) => {
    $('#autostart').checked = !!on;
    if (publish) publishHubSettings();
  }, () => {});
}
readAutostart(false);
window.auraSystem?.onCommand?.((name) => {
  if (name === 'autostart') readAutostart(true);
});
$('#autostart').addEventListener('change', async (e) => {
  e.target.checked = !!(await window.auraSystem.setAutostart(e.target.checked));
});

/* ───────── Updates ───────── */
const updateBtn = $('#updateBtn');
// The chip widens the title bar's left side and so narrows the island: below 1100 px it says it short
const narrowQuery = matchMedia('(max-width: 1100px)');
let updateLabel = null; // [full, short]
function renderUpdateBtn(full, short) {
  if (full) updateLabel = [full, short];
  if (!updateLabel) return;
  updateBtn.textContent = narrowQuery.matches ? updateLabel[1] : updateLabel[0];
  updateBtn.title = updateLabel[0];
  updateBtn.setAttribute('aria-label', updateLabel[0]);
}
narrowQuery.addEventListener('change', () => renderUpdateBtn());
async function checkUpdate() {
  if (!state.autoUpdate || TEST || !window.auraSystem?.checkUpdate) return;
  const u = await window.auraSystem.checkUpdate();
  updateBtn.hidden = !u;
  if (u) renderUpdateBtn(`Обновить до ${u.version}`, 'Обновить');
}
updateBtn.addEventListener('click', async () => {
  updateBtn.disabled = true;
  renderUpdateBtn('Скачиваю обновление…', 'Скачиваю…');
  if (!(await window.auraSystem.installUpdate())) { // on success the app closes and the installer takes over
    updateBtn.disabled = false;
    renderUpdateBtn('Не скачалось — попробовать ещё раз', 'Ещё раз');
  }
});
$('#autoUpdate').checked = state.autoUpdate !== false;
$('#autoUpdate').addEventListener('change', (e) => {
  state.autoUpdate = e.target.checked;
  save();
  if (state.autoUpdate) checkUpdate();
  else updateBtn.hidden = true;
});

/* ───────── Output loudness and hum ───────── */
const loudSelect = $('#loudTarget');
loudSelect.value = String(state.loud || 0);
loudSelect.title = optionTip(loudSelect);
loudSelect.addEventListener('change', () => {
  state.loud = Number(loudSelect.value) || 0;
  applyAll();
  save();
  renderChain();
});
$('#dehum').checked = !!state.dehum;
$('#dehum').addEventListener('change', (e) => {
  state.dehum = e.target.checked;
  applyAll();
  save();
});
// 50 Hz in Russia and Europe, 60 Hz in the Americas and part of Asia: the hum is at whichever the mains run at.
const humHzEl = $('#humHz');
function renderHumHz() {
  for (const b of humHzEl.children) b.setAttribute('aria-checked', String(Number(b.dataset.hz) === state.humHz));
  rovingTabs(humHzEl);
}
function setHumHz(hz) {
  state.humHz = hz === 60 ? 60 : 50;
  renderHumHz();
  applyAll();
  save();
}
humHzEl.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setHumHz(Number(b.dataset.hz));
});
renderHumHz();

/* ───────── «Улучшить голос» and «Привычный голос» ─────────
 * Both sit on top of the preset and the equalizer: they never move the bands, so a preset can be
 * switched under them and the bands tuned by hand, and either one at zero is exactly no change. */
// «Улучшить голос» is the ring around the orb (#enhance, role=slider); the view owns its gestures and calls setEnhance
function setEnhance(v) {
  v = clamp(Math.round(Number(v) || 0), 0, 100);
  if (v === state.enhance) return;
  state.enhance = v;
  renderEnhance();
  applyAll();
  save();
}
function renderEnhance() {
  AuraView.enhance(state.enhance); // also writes #enhanceVal: «Выкл» at 0, else the number
}
renderEnhance();
$('#selfHear').checked = !!state.selfHear;
$('#selfHear').addEventListener('change', (e) => {
  state.selfHear = e.target.checked;
  applyAll();
  save();
});

/* ───────── Microphone coach ─────────
 * While the voice is on, one calm line at the top of «Голос» when the microphone is plainly misused
 * (app/coach.js decides; it waits, holds and keeps quiet afterwards). Only on the live microphone:
 * not over a sample, auto-setup, a recording or «Оригинал». */
const coach = AuraCoach.create();
const coachEl = $('#coach');
let coachShown = null;
function renderCoach(hint) {
  if ((hint?.id || null) === (coachShown?.id || null) && hint?.action === coachShown?.action) return;
  coachShown = hint;
  coachEl.hidden = !hint;
  if (!hint) return;
  $('#coachText').textContent = hint.text;
  $('#coachAction').hidden = !hint.action;
  $('#coachAction').textContent = hint.action || '';
}
function coachListening() {
  return engine.running && !engine.sampleMode && !tuning && !recording && !holdingOriginal && !held && state.on;
}
engine.oncoach = (frames) => {
  if (!coachListening()) {
    if (coach.frames) coach.reset();
    return renderCoach(null);
  }
  coach.push(frames);
  renderCoach(coach.update({ ns: state.g.ns, dereverb: state.g.dereverb, off: state.coachOff }));
};
engine.onchange = ((before) => () => {
  before?.();
  coach.reset();
  renderCoach(null);
})(engine.onchange);
$('#coachAction').addEventListener('click', () => {
  const id = coachShown?.id;
  if (id === 'noise') {
    state.g.ns = 50;
    if (engine.running && !TEST && !sys.installed) engine.openMic(state).catch(() => {}); // without the module it is the browser's, part of the capture
  } else if (id === 'echo') {
    state.g.dereverb = 40;
  } else return;
  renderSliders(true);
  applyAll();
  save();
  liveStatus();
  coach.snooze(id, 60);
  renderCoach(null);
});
$('#coachNever').addEventListener('click', () => {
  if (!coachShown) return;
  state.coachOff = { ...state.coachOff, [coachShown.id]: true };
  save();
  renderCoach(null);
});
$('#coachClose').addEventListener('click', () => {
  if (!coachShown) return;
  coach.snooze(coachShown.id, 600);
  renderCoach(null);
});

/* ───────── Orb + meters ─────────
 * The orb is drawn by sfera/orb.js and the meters by the view: this loop only measures and eases (AuraView.frame). */
const bands = new Float32Array(12);
let level = 0;
let energy = 0;
let hue = orbHue();
let metersBlank = false;
let lastMeters = null; // { lufs } from the module, for the chain's «Выход»; null without it
let lastChain = 0;
// Dev only (--data with levels): a speaking voice for the shots, the same every run
const devVoice = (now) => {
  const t = now / 1000;
  if (t % 6 >= 4.5) return 0.03 + 0.025 * Math.sin(t * 5); // 1.5 s pause in every 6 s (12–16.5 s is speech: the 14 s shot)
  const syl = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 3.1) * Math.sin(t * 2 * Math.PI * 0.73);
  return 0.22 + 0.63 * syl * syl;
};
const DEV_SHAPE = [0.2, 0.55, 0.8, 0.7, 0.5, 0.42, 0.35, 0.3, 0.24, 0.18, 0.12, 0.08]; // one per orb band (12)

// Numbers without units (the units are in each meter's tooltip): a real minus and a decimal comma, «−4,2»
const num = (x, digits = 0) => {
  const r = Number(x.toFixed(digits));
  return `${r < 0 ? '−' : ''}${Math.abs(r).toFixed(digits).replace('.', ',')}`;
};
const dbLabel = (db) => (db < -70 ? '—' : num(db));

// Levels reported by the module, refreshed a few times a second while it is in use.
let moduleLevels = null;
setInterval(async () => {
  if (fixture?.levels) return (moduleLevels = fixture.levels), renderEngine();
  if (!sys.installed || !engine.running || TEST || !windowVisible) return (moduleLevels = null);
  const l = await window.auraSystem.levels();
  moduleLevels = l && Number.isFinite(l.in) ? l : null;
  if (fixture?.levels) moduleLevels = fixture.levels;
  // With the module the window hears the already processed voice; clipping shows in the raw peak only.
  if (moduleLevels && coachListening()) coach.modulePeak(moduleLevels.in);
  renderEngine();
}, 130);

let lastText = 0;
let lastFrame = 0;
// Told by the main process. With background throttling off (the audio needs that), Chromium keeps
// reporting the page as visible in the tray, so document.hidden cannot be trusted.
let windowVisible = !LAUNCHED_HIDDEN;
let rafId = 0;
function setWindowVisible(visible) {
  if (visible === windowVisible) return;
  windowVisible = visible;
  AuraView.visible(visible); // html.asleep pauses every CSS animation in the tray
  cancelAnimationFrame(rafId);
  if (visible) rafId = requestAnimationFrame(frame);
  clearTimeout(parkTimer);
  if (visible) syncMic(true).then(unlockDeviceNames);
  else {
    hiddenAt = performance.now();
    parkTimer = setTimeout(syncMic, PARK_AFTER + 50);
  }
}
// Listened for here, not in boot(): the first show can come before boot() gets that far.
window.auraSystem?.onCommand?.((name, arg) => name === 'visible' && setWindowVisible(!!arg));

/* ───────── The microphone in the tray ─────────
 * With the module installed the voice is processed inside the microphone, in whichever program records from it, and the
 * module reads its settings itself: this window's own capture only feeds its meters and the module's status. So with
 * the window hidden Aura lets go of the microphone and suspends its graph — no lit microphone indicator, no audio
 * thread, no sleep held off — unless something needs that capture right now; shown again, it takes the microphone back
 * in a few hundred ms. Without the module the window's chain is the processing, and the microphone always stays. */
const PARK_AFTER = 1500; // ms hidden before letting go: a quick minimise and restore does not blink the indicator
let hiddenAt = -Infinity; // launched into the tray: hidden all along, the microphone waits for the first show
let parkTimer = 0;
let micChain = Promise.resolve();
// The microphone would not come back (unplugged, taken exclusively by another program): the voice stays on — the module
// does not need this capture — and the 2-second poll tries again no sooner than UNPARK_RETRY later. A show, a sample,
// a take or auto-setup try at once.
const UNPARK_RETRY = 10000;
let unparkFailedAt = -Infinity;
let micLostIn = 0; // engine.generation in which the microphone last would not come back; 0 once it has, or once in the tray
// The window is open (or something needs the capture) and the microphone would not come back: not the idle tray.
// liveStatus and renderSystem say so in words of their own.
function micLost() {
  return engine.running && engine.parked && micLostIn === engine.generation && micWanted();
}
// What needs Aura's own capture even in the tray: «Слышать себя», a sample playing, a recording (a sample or a take),
// auto-setup, the live AI voice, a party.
function micNeeded() {
  return !!(state.monitor || engine.sampleMode || recording || take || tuning || aiLiveOn || partyRole || (state.party && state.partyDiscord));
}
function micWanted() {
  return windowVisible || performance.now() - hiddenAt < PARK_AFTER || micNeeded();
}
// One at a time: a show and a hide in quick succession must not race each other to the microphone.
// `retry`: a person is asking for the microphone right now, so an earlier failure does not hold the attempt back.
// Cleared when its turn comes, not now: an attempt still failing ahead of it would set the wait again (a microphone
// plugged in while the last one was failing must not wait UNPARK_RETRY).
function syncMic(retry = false) {
  const run = () => {
    if (retry) unparkFailedAt = -Infinity;
    return micApply(retry);
  };
  micChain = micChain.then(run, run);
  return micChain;
}
// `asked`: a person waits on this attempt (a show, a button, another microphone picked), so a failure is told even when
// it has been told before; the poll's own retries only keep the status lines (liveStatus, renderSystem) current.
async function micApply(asked = false) {
  if (!engine.running || !sys.installed || TEST || busy) return; // setPower settles it when it is done
  const want = micWanted();
  let recovered = false;
  if (want && engine.parked) {
    if (performance.now() - unparkFailedAt < UNPARK_RETRY) return;
    const generation = engine.generation;
    onSince = Date.now(); // before the wait: renderSystem must not call the module silent while Windows opens the microphone
    try {
      await engine.unpark(state);
    } catch (err) {
      if (!engine.running || engine.generation !== generation) return; // stopped or restarted meanwhile: that start settles the microphone itself
      // Not the failed start of setPower: the voice is on and the module keeps processing it for every program; only the
      // window's own capture (meters, coach, «Слышать себя») is missing. Nothing is switched off and nothing is saved.
      console.error('microphone did not come back:', err?.name, err?.message);
      unparkFailedAt = performance.now();
      const told = micLostIn === generation;
      micLostIn = generation;
      // That the module keeps working only while it is seen to: unplugged, or taken exclusively, it does not run at all.
      if (asked || !told) flash(sys.alive ? 'Микрофон сейчас не открывается этому окну — модуль в микрофоне продолжает работать' : 'Микрофон сейчас не открывается этому окну', 'warn');
      renderSystem();
      return;
    }
    if (engine.generation !== generation || engine.parked) return; // let go meanwhile: whatever did it settles the rest
    recovered = micLostIn === generation; // the warning about it may still be up: it goes at once
    micLostIn = 0;
    onSince = Date.now(); // the module gets its few seconds to answer again (renderSystem)
    coach.reset();
    renderCoach(null);
  } else if (!want && !engine.parked) {
    await engine.park();
    // Its last hint was about a microphone the window no longer hears: nothing would update or clear it while parked.
    coach.reset();
    renderCoach(null);
  } else {
    if (!want) micLostIn = 0; // in the tray on purpose now: nothing is missing there
    return;
  }
  renderSystem();
  if (recovered || performance.now() > statusHold) liveStatus();
}
// Another microphone picked: it opens in turn with micApply, never beside a park or an unpark. Parked, it is simply the
// one unpark opens, at once: a person picking it is asking now, even if the opening it waited for has just failed.
// Rejects as openMic does.
function micSwitch() {
  const run = () => {
    if (!engine.running) return;
    if (!engine.parked) return engine.openMic(state);
    unparkFailedAt = -Infinity;
    return micApply(true);
  };
  micChain = micChain.then(run, run);
  return micChain;
}
// A device plugged in or out: a microphone that would not come back may be there now, so the window does not wait
// UNPARK_RETRY for it.
function micPlugged() {
  if (engine.parked && micWanted()) syncMic(true);
}
// Device names stay hidden until the microphone has been opened once; launched into the tray with the module, boot()
// leaves that to the first show, or to whatever needs them sooner (namesNow).
async function unlockDeviceNames() {
  if (!namesLocked || !windowVisible) return;
  await namesNow();
  tellPartyDiscord();
}
// The names right away, shown or not: in the tray the party cable is found by its name (tellPartyDiscord, party.discord).
function namesNow() {
  if (!namesLocked) return namesUnlocked;
  namesLocked = false;
  return (namesUnlocked = (async () => {
    if (!engine.stream) await probeMic(); // the engine's own capture, once open, has unlocked them already
    await refreshDevices();
  })());
}
async function probeMic() {
  try {
    const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
    probe.getTracks().forEach((t) => t.stop());
  } catch {}
}
function frame(now) {
  rafId = requestAnimationFrame(frame);
  if (now - lastFrame < 15) return; // one pass per ~16 ms, on 144 and 240 Hz screens too
  const k = clamp((now - lastFrame) / 16.667, 0.25, 3); // 1 at 60 Hz: motion keeps its speed if frames are late
  lastFrame = now;
  const ease = (a) => 1 - Math.pow(1 - a, k);
  drawSpectrum(now);
  const m = engine.meters();
  const devLive = DATA && fixture?.levels && m;
  const target = devLive ? devVoice(now) : m ? clamp((m.out + 55) / 45, 0, 1) : 0;
  level += (target - level) * ease(target > level ? 0.35 : 0.1);
  energy += ((m ? 1 : 0) - energy) * ease(0.08);

  const wantHue = orbHue();
  const hueGap = (((wantHue - hue) % 360) + 540) % 360 - 180;
  hue += hueGap * ease(0.08);

  const bandEase = ease(calm() ? 0.06 : 0.25); // calm: the spectrum sways the orb slowly, not at speech rate
  for (let b = 0; b < bands.length; b++) {
    let x = 0;
    if (devLive) x = DEV_SHAPE[b] * target;
    else if (m) {
      for (let i = 0; i < 5; i++) x += m.spectrum[2 + b * 5 + i];
      x /= 5 * 255;
    }
    bands[b] += (x - bands[b]) * bandEase;
  }
  // Starting or failed to start: the orb stays dark glass
  const dark = !engine.running && (busy || !!powerError);
  AuraView.frame(now, { level, energy: dark ? 0 : energy, hue, bands, raw: held, live: !!m });
  // The inner ring around the orb: the take being recorded (red), auto-setup listening (white), building (a pulse)
  if (recording) AuraView.progress('rec', recStartedAt ? (now - recStartedAt) / 6000 : 0); // empty until the take starts
  else if (tuning) AuraView.progress('tune', (now - tuneStartedAt) / 11400);
  else if (building) AuraView.progress('tune', 1);
  else AuraView.progress(null);
  if (take) $('#takeLevel').style.transform = `scaleX(${level.toFixed(3)})`; // «Записи»: the take's level, the orb's own

  lastMeters = null;
  if (m) {
    metersBlank = false;
    const inFrac = (m.in + 60) / 60;
    const outFrac = (m.out + 60) / 60;
    const grFrac = -m.reduction / 20;
    const text = now - lastText > 120; // numbers at ~8 fps stay readable; between them the view keeps what it shows
    if (text) lastText = now;
    const mod = sys.installed && !engine.sampleMode ? moduleLevels : null;
    if (mod) {
      // The real numbers from inside the microphone: before the chain, after it, and how hard the compressor works.
      AuraView.meter('in', (mod.in + 60) / 60, text ? dbLabel(mod.in) : null);
      AuraView.meter('out', (mod.out + 60) / 60, text ? dbLabel(mod.out) : null);
      AuraView.meter('gr', -mod.gr / 20, text ? num(mod.gr, 1) : null);
      // Loudness as listeners perceive it; the mark on the bar is -18 LUFS, the usual target for voice.
      AuraView.meter('lufs', (mod.lufs + 40) / 30, text ? (mod.lufs < -60 ? '—' : num(mod.lufs)) : null);
      lastMeters = { lufs: mod.lufs };
    } else {
      AuraView.meter('lufs', 0, '—');
      AuraView.meter('in', inFrac, text ? dbLabel(m.in) : null);
      AuraView.meter('out', outFrac, text ? dbLabel(m.out) : null);
      if (sys.installed && !engine.sampleMode) AuraView.meter('gr', 0, '—');
      else AuraView.meter('gr', grFrac, text ? num(m.reduction, 1) : null);
    }
  } else if (!metersBlank) {
    for (const name of ['in', 'out', 'gr', 'lufs']) AuraView.meter(name, 0, '—');
    metersBlank = true;
  }
  if (AuraView.isOpen('fine') && now - lastChain > 250) {
    lastChain = now;
    renderChain();
  }
}


/* ───────── Launch animation ───────── */
(function intro() {
  const overlay = $('#intro');
  const SPRITE = ['....##......', '...####....#', '..######..##', '.###########', '##E########.', '##E########.', '.###########', '..######..##', '...####....#', '....##......'];
  const fish = $('#introFish');
  SPRITE.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const cell = document.createElement('i');
      if (row[x] !== '.') {
        cell.className = row[x] === 'E' ? 'eye' : 'body';
        // Drawn nose to tail, with a little scatter so it shimmers rather than wipes.
        cell.style.animationDelay = `${Math.round(x * 26 + Math.abs(y - 4.5) * 14 + Math.random() * 70)}ms`;
      }
      fish.append(cell);
    }
  });

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    removeEventListener('pointerdown', finish, true);
    removeEventListener('keydown', finish, true);
    overlay.classList.add('leaving');
    document.body.classList.remove('intro-on');
    AuraView.birth(); // «Рождение сферы»: the orb grows, the ring fills, the moons fly out
    setTimeout(() => overlay.remove(), 600);
  };
  if (TEST) return finish();
  addEventListener('pointerdown', finish, true);
  addEventListener('keydown', finish, true);
  setTimeout(finish, calm() ? 500 : 1450);
})();

/* ───────── Boot ───────── */
async function boot() {
  if (DATA) {
    // Dev only: swap everything that comes from outside for a fixture, at the same boundaries.
    await new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'dev-fixtures.js';
      script.onload = script.onerror = resolve;
      document.head.append(script);
    });
    fixture = window.devFixture || null;
    if (fixture) {
      if (fixture.pads) state.pads = fixture.pads;
      if (fixture.hotkeys) state.hotkeys = fixture.hotkeys;
      if (fixture.sysMessage) sysMessage = fixture.sysMessage;
      if (fixture.files) recentFiles = fixture.files.map((f) => ({ ...f, at: Date.now() + f.at }));
      // A named state of the app (dev only): only keys that the re-sync below or the rest of boot renders
      if (fixture.state) {
        Object.assign(state, fixture.state);
        if (fixture.state.preset) selectPreset(state.preset); // its bands and processing, not the dev profile's
        applyPartySwitch();
        renderEnhance();
        renderVoices();
        $('#mute').checked = state.mute;
        $('#monitor').checked = state.monitor;
        $('#auto').checked = state.auto;
        loudSelect.value = String(state.loud || 0);
        renderKnobs();
        $('#selfHear').checked = state.selfHear;
      }
      if (fixture.theme) applyHubTheme(fixture.theme); // early, so the end of the intro already sees it
    }
  }
  $('#mute').disabled = true; // until the module is known to be installed
  renderMuteTitle();
  renderEngine();
  renderPads();
  let savedTab = 'voice';
  try {
    savedTab = new URLSearchParams(location.search).get('tab') || localStorage.getItem('aura.tab') || 'voice';
  } catch {}
  showTab(savedTab);
  renderHotkeys();
  renderGuide();
  syncHotkeys();
  renderPreset();
  renderOrbHue();
  renderSliders();
  showEqTab(state.eqTab);
  renderFit();
  renderPower();
  cancelAnimationFrame(rafId); // a show that came first has started the loop already
  if (windowVisible) rafId = requestAnimationFrame(frame);

  if (!TEST) {
    // Device names are hidden until the microphone has been opened once. Launched with Windows into the tray with the
    // module installed, even that waits for the window (unlockDeviceNames) — unless «Пати через Discord» is on: its cable
    // is found by name in the tray too.
    const first = LAUNCHED_HIDDEN && window.auraSystem ? await window.auraSystem.status().catch(() => null) : null;
    const trayNeedsNames = state.party && state.partyDiscord;
    if (first?.installed && first.visible === false && !windowVisible && !trayNeedsNames) namesLocked = true; // not shown meanwhile either
    else await probeMic();
  }
  await refreshDevices();
  tellPartyDiscord(); // имена устройств теперь видны: кабель пати находится по имени
  mirrorReady = true;
  mirrorNow(); // the copy for the next version, once at every start (see «Settings mirror»)
  await pollSystem();
  renderMic();
  await loadCaptureDevices(); // the microphone's name picks its profile
  checkUpdate();
  setInterval(pollSystem, 2000);
  startHubSettings();
  window.auraSystem?.onCommand((name, arg) => {
    if (name === 'power') setPower(!engine.running);
    if (name === 'preset') selectPreset(arg);
    if (name === 'voice') selectVoice(arg === state.fx ? 'none' : arg); // the same key again switches it off
    if (name === 'pad' && state.pads[arg]) playPad(state.pads[arg]);
    if (name === 'page') openPage(arg);
    if (name === 'mute' && sys.installed) {
      $('#mute').checked = state.mute = !state.mute;
      save();
      pushSystem();
      renderMute();
      reportToTray();
    }
  });
  if (state.on) await setPower(true);
  // Dev only: the worst case shows its error the way a failed start does, with «Повторить»
  if (fixture?.status && !engine.running) {
    powerError = fixture.status;
    renderPower();
  }

  if (TEST) {
    setTimeout(() => {
      const m = engine.meters();
      const c = engine.ctx;
      console.log(
        `selftest ctx=${c?.state} sr=${c?.sampleRate} base=${((c?.baseLatency || 0) * 1000).toFixed(1)}ms ` +
          `in=${m?.in.toFixed(1)}dB out=${m?.out.toFixed(1)}dB gr=${m?.reduction.toFixed(1)}dB ` +
          `devices=${devices.map((d) => `${d.kind}:${cleanLabel(d)}`).join(' | ')}`
      );
    }, 2500);
  }
}
boot();

/* ───── Запуск, обновления и дорога к core.txt ─────
 * Своя группа внизу «Настроек». Без core.txt — переключатели запуска и обновлений и тихая строка «Скачать core.txt».
 * Когда core.txt установлен, запуск вместе с Windows и обновления настраиваются в нём (пункты с section: "startup"
 * в aura.settings): их строки здесь прячутся, вместо них — «Настраивается в core.txt» с кнопкой на его страницу
 * «Общие». Ключи и значения те же — меняется только место, где их видно. Пока значок aura.txt у core.txt, своего
 * меню с «Выход» нет, а в меню core.txt выхода для приложений нет: тогда здесь же строка «Выйти из aura.txt». */
(function startupGroup() {
  const row = document.getElementById('coreRow'), btn = document.getElementById('coreBtn'), title = document.getElementById('coreTitle'), hint = document.getElementById('coreHint');
  const quitRow = document.getElementById('quitRow'), quitBtn = document.getElementById('quitBtn');
  const sys = window.auraSystem;
  if (!row || !btn || !title || !sys?.coreInfo) return;
  const startupRows = ['autostart', 'autoUpdate'].map((id) => document.getElementById(id)?.closest('label')).filter(Boolean);
  let installed = false;
  async function paint() {
    const info = await sys.coreInfo().catch(() => null);
    if (!info) return;
    installed = !!info.installed;
    const here = info.online || installed;
    for (const r of startupRows) r.hidden = installed;
    title.textContent = installed ? 'Настраивается в core.txt' : 'core.txt — лаунчер dev.txt';
    btn.textContent = here ? 'Открыть core.txt' : 'Скачать core.txt';
    btn.classList.toggle('prominent', !here);
    hint.textContent = installed
      ? 'На странице «Общие», рядом с остальными приложениями dev.txt'
      : here
        ? 'Обновления, общие настройки и остальные приложения dev.txt — в одном окне'
        : 'Все приложения dev.txt в одном окне: установка, обновления и общие настройки. aura.txt работает и без него';
    row.hidden = false;
    if (quitRow) quitRow.hidden = !info.quitHere || !sys.quit;
  }
  // Установлен — сразу на «Общие» (core.txt запущен — просьбой через хаб, нет — запуском с этой страницей), нет — скачать
  btn.addEventListener('click', async () => { await sys.coreGo(installed ? 'general' : undefined).catch(() => {}); setTimeout(paint, 1500); });
  quitBtn?.addEventListener('click', () => sys.quit?.());
  // Значок ушёл к core.txt или вернулся, core.txt появился или пропал — main.js присылает «family»
  sys.onCommand?.((name) => {
    if (name === 'family') paint();
  });
  window.addEventListener('focus', paint);
  paint();
})();
