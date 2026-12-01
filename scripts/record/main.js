// DEV ONLY — `npx electron . --record=<folder> [--scene=hero|sounds|effects|system]`: short scenes of the window as
// PNG frames 0001.png, 0002.png… every 40 ms (25 fps), for the GIFs in the README (kit.txt/tools/gif.ps1 makes them).
// main.js hands over to this file before it sets anything up, and only when not packaged; the installer has neither
// this folder nor dev-fixtures.js ("files" in package.json).
//
// What a run is allowed to do: draw app/index.html in one offscreen window that never appears on screen and never
// takes focus, with page.js instead of preload.js. The page gets no IPC: the module, sounds, catalogue, hub and
// updates are answered in the page with made-up data; the microphone and the device list are made up too, and all
// audio goes to no device (and the window is muted). Here: no single-instance lock (so the installed Aura is not
// disturbed and this run does not quit because of it), a throw-away profile of its own, every permission refused,
// every request that is not a local file cancelled; no tray, hub, global shortcuts, notifications, updates,
// registry, %ProgramData%\Aura, AuraSetup or AuraCapture — none of main.js below its first lines runs.
//
// Frames: the window paints offscreen; each paint is timed, and the 40 ms grid takes the paint that was on screen at
// each of its moments (a slow paint repeats the previous one), so movement keeps its real speed. Each frame is then
// placed on the family's made-up wallpaper (dock.txt, DemoLook.Wallpaper): the window in the middle, with rounded
// corners and a soft shadow, its Mica-like material tinted by the wallpaper under it.
const { app, BrowserWindow, session, nativeTheme, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { scenes } = require('./scenes');

const FRAME_MS = 40;
const W = 1000; // the window, CSS pixels
const H = 740;
const MARGIN = 34; // wallpaper around it
const FW = W + 2 * MARGIN;
const FH = H + 2 * MARGIN;
const RADIUS = 8; // Windows 11 window corners

const arg = (name) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : null;
};
const fail = (code, text) => {
  process.stderr.write(text + '\n');
  app.exit(code);
  process.exit(code);
};

const folder = arg('record');
const sceneName = arg('scene') || 'hero';
const scene = Object.prototype.hasOwnProperty.call(scenes, sceneName) ? scenes[sceneName] : null;
if (!folder) fail(2, 'Укажите папку для кадров: --record=<папка>');
if (!scene) fail(2, `Нет такой сцены: ${sceneName}. Есть: ${Object.keys(scenes).join(', ')}`);

// A profile of its own, empty each time: the user's settings, pads and presets are neither read nor changed.
const profile = path.join(app.getPath('temp'), 'aura-record-profile');
fs.rmSync(profile, { recursive: true, force: true });
app.setPath('userData', profile);
app.setPath('sessionData', profile);
app.setPath('crashDumps', path.join(profile, 'crashes'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force-prefers-no-reduced-motion'); // the same motion whatever Windows is set to
app.disableHardwareAcceleration(); // offscreen paints come back from the CPU; nothing touches the GPU of the screen

const log = process.env.AURA_RECORD_DEBUG ? (...a) => console.log('[record]', ...a) : () => {};

// ───── The picture around the window ─────
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// kit.txt tokens (Tokens.Palette.Blue / Purple / Pink, Tokens.Dark.Surface) — the same as app/tokens.css
const SURFACE = hex('#272727');
const BLUE = hex('#0A84FF');
const PURPLE = hex('#8A5CF6');
const PINK = hex('#FF375F');
const MICA = hex('#202020'); // the dark Mica tint over the wallpaper
const MICA_TINT = 0.8;

function wallpaper() {
  // DemoLook.Wallpaper: dark base; a 20° linear gradient blue → purple at 0.62; a pink glow (0.38 → 0) centred at
  // (0.82, 1.05) of the frame, radii 0.55 × 0.9 of it.
  const px = new Float32Array(FW * FH * 3);
  const c = Math.cos((20 * Math.PI) / 180);
  const s = Math.sin((20 * Math.PI) / 180);
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      const u = (x + 0.5) / FW;
      const v = (y + 0.5) / FH;
      const t = Math.max(0, Math.min(1, u * c + v * s));
      const dx = (u - 0.82) / 0.55;
      const dy = (v - 1.05) / 0.9;
      const glow = 0.38 * (1 - Math.min(1, Math.sqrt(dx * dx + dy * dy)));
      const i = (y * FW + x) * 3;
      for (let k = 0; k < 3; k++) {
        let p = SURFACE[k];
        p = p * (1 - 0.62) + (BLUE[k] + (PURPLE[k] - BLUE[k]) * t) * 0.62;
        p = p * (1 - glow) + PINK[k] * glow;
        px[i + k] = p;
      }
    }
  }
  return px;
}
// How much of a pixel (its centre at x+0.5, y+0.5) lies inside a rounded rectangle
function roundedCover(x, y, left, top, w, h, r) {
  const px = x + 0.5;
  const py = y + 0.5;
  const cx = Math.max(left + r, Math.min(left + w - r, px));
  const cy = Math.max(top + r, Math.min(top + h - r, py));
  const dx = px - cx;
  const dy = py - cy;
  const inside = r - Math.sqrt(dx * dx + dy * dy);
  const edge = Math.min(px - left, left + w - px, py - top, top + h - py);
  return Math.max(0, Math.min(1, Math.min(inside, edge) + 0.5));
}
// Three box blurs ≈ a gaussian
function blur(a, w, h, radius) {
  const tmp = new Float32Array(a.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -radius; x <= radius; x++) sum += a[y * w + Math.max(0, Math.min(w - 1, x))];
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = sum / (2 * radius + 1);
        sum += a[y * w + Math.min(w - 1, x + radius + 1)] - a[y * w + Math.max(0, x - radius)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) sum += tmp[Math.max(0, Math.min(h - 1, y)) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = sum / (2 * radius + 1);
        sum += tmp[Math.min(h - 1, y + radius + 1) * w + x] - tmp[Math.max(0, y - radius) * w + x];
      }
    }
  }
  return a;
}
function stage() {
  const wall = wallpaper();
  // Shadow: a wide soft one a little below the window and a tight one at its edge
  const shadow = new Float32Array(FW * FH);
  const near = new Float32Array(FW * FH);
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      shadow[y * FW + x] = roundedCover(x, y, MARGIN, MARGIN + 10, W, H, RADIUS);
      near[y * FW + x] = roundedCover(x, y, MARGIN, MARGIN + 1, W, H, RADIUS);
    }
  }
  blur(shadow, FW, FH, 9);
  blur(near, FW, FH, 2);
  const base = Buffer.alloc(FW * FH * 4);
  for (let i = 0; i < FW * FH; i++) {
    const dark = 1 - (1 - 0.5 * shadow[i]) * (1 - 0.3 * near[i]);
    for (let k = 0; k < 3; k++) base[i * 4 + 2 - k] = Math.round(wall[i * 3 + k] * (1 - dark)); // BGRA
    base[i * 4 + 3] = 255;
  }
  // Under the window: Mica — the wallpaper under it, mostly covered by the dark tint
  const under = new Float32Array(W * H * 3);
  const cover = new Float32Array(W * H);
  const rim = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const j = y * W + x;
      const i = ((y + MARGIN) * FW + x + MARGIN) * 3;
      for (let k = 0; k < 3; k++) under[j * 3 + 2 - k] = wall[i + k] * (1 - MICA_TINT) + MICA[k] * MICA_TINT; // BGR
      cover[j] = roundedCover(x, y, 0, 0, W, H, RADIUS);
      rim[j] = 0.1 * Math.max(0, cover[j] - roundedCover(x, y, 1, 1, W - 2, H - 2, RADIUS - 1)); // the 1 px light border
    }
  }
  return { base, under, cover, rim };
}
function compose(look, bmp, width, height) {
  const out = Buffer.from(look.base);
  const sx = width / W;
  const sy = height / H;
  for (let y = 0; y < H; y++) {
    const srow = Math.min(height - 1, Math.floor(y * sy)) * width;
    for (let x = 0; x < W; x++) {
      const j = y * W + x;
      const c = look.cover[j];
      if (c <= 0) continue;
      const si = (srow + Math.min(width - 1, Math.floor(x * sx))) * 4;
      const a = bmp[si + 3] / 255;
      const o = ((y + MARGIN) * FW + x + MARGIN) * 4;
      const rim = look.rim[j];
      for (let k = 0; k < 3; k++) {
        let p = bmp[si + k] + look.under[j * 3 + k] * (1 - a); // the page is premultiplied
        p = p * (1 - rim) + 255 * rim;
        out[o + k] = Math.round(out[o + k] * (1 - c) + Math.min(255, p) * c);
      }
    }
  }
  return out;
}

// ───── The run ─────
app.whenReady().then(async () => {
  const guard = setTimeout(() => fail(1, 'Запись не закончилась вовремя'), 90000);
  nativeTheme.themeSource = 'dark';
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);
  ses.setDisplayMediaRequestHandler((_request, done) => done({}));
  ses.webRequest.onBeforeRequest((details, done) => done({ cancel: !/^(file|blob|data|devtools):/i.test(details.url) }));

  const win = new BrowserWindow({
    width: W,
    height: H,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      offscreen: true,
      preload: path.join(__dirname, 'page.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false,
      additionalArguments: [`--aura-record=${sceneName}`],
    },
  });
  const wc = win.webContents;
  wc.setAudioMuted(true);
  wc.setFrameRate(60);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.on('console-message', (e) => log('page:', e.message));

  // Paints, timed. Once the scene starts, every grid moment before a new paint gets the paint shown until then.
  let last = null;
  let t0 = null;
  let total = 0;
  const frames = [];
  let size = null;
  wc.on('paint', (_e, _dirty, image) => {
    const now = performance.now();
    if (t0 !== null && last) while (frames.length < total && t0 + frames.length * FRAME_MS < now) frames.push(last);
    size = image.getSize();
    last = image.toBitmap();
  });

  win.loadFile(path.join(__dirname, '..', '..', 'app', 'index.html'), { query: { mica: '1', tab: scene.tab } });
  const js = (code) => wc.executeJavaScript(code);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await new Promise((r) => wc.once('did-finish-load', r));
  wc.setZoomFactor(1);
  let ready = false;
  for (let i = 0; i < 200 && !ready; i++) {
    ready = await js('window.__auraRecord?.ready() === true').catch(() => false);
    if (!ready) await wait(100);
  }
  if (!ready) return fail(1, 'Окно не дошло до готовности (заставка или обработка не включились)');
  await wait(1500); // the interface settles, the catalogue and the pads arrive

  const page = { W, H, rect: (sel) => js(`window.__auraRecord.rect(${JSON.stringify(sel)})`) };
  const plan = await scene.plan(page);
  total = Math.max(1, Math.round(plan.ms / FRAME_MS));
  const send = (type, [x, y], down) => wc.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, modifiers: down ? ['leftButtonDown'] : [] });

  if (plan.path) {
    // the pointer is already in place on the first frame
    send('mouseMove', plan.path(0), false);
    await wait(300);
  }
  wc.invalidate();
  await wait(100);
  t0 = performance.now();
  let fired = 0;
  let down = false;
  let lastAt = '';
  await new Promise((resolve) => {
    const tick = () => {
      const t = performance.now() - t0;
      if (plan.path) {
        const p = plan.path(Math.min(t, plan.ms));
        while (fired < plan.events.length && plan.events[fired][0] <= t) {
          const kind = plan.events[fired++][1];
          down = kind === 'down';
          send(down ? 'mouseDown' : 'mouseUp', p, down);
        }
        const key = `${Math.round(p[0])},${Math.round(p[1])}`;
        if (key !== lastAt) {
          lastAt = key;
          send('mouseMove', p, down);
        }
      }
      if (frames.length >= total) return resolve();
      if (t > plan.ms + 400) {
        while (frames.length < total) frames.push(last); // nothing painted since: the picture stood still
        return resolve();
      }
      setTimeout(tick, 4);
    };
    tick();
  });

  // ───── Out to the folder ─────
  fs.mkdirSync(folder, { recursive: true });
  for (const f of fs.readdirSync(folder)) if (/^\d{4}\.png$/.test(f)) fs.rmSync(path.join(folder, f));
  const look = stage();
  const pngs = new Map();
  frames.forEach((bmp, i) => {
    if (!pngs.has(bmp)) pngs.set(bmp, nativeImage.createFromBitmap(compose(look, bmp, size.width, size.height), { width: FW, height: FH }).toPNG());
    fs.writeFileSync(path.join(folder, `${String(i + 1).padStart(4, '0')}.png`), pngs.get(bmp));
  });
  clearTimeout(guard);
  console.log(`${sceneName}: ${frames.length} кадров ${FW}×${FH} (${pngs.size} разных) → ${path.resolve(folder)}`);
  win.destroy();
  app.exit(0);
});
