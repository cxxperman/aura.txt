/* aura.txt 2.0 «Сфера» — the orb. One canvas, drawn from the voice: a dark glass bead while off, a ball of light
 * while on, a red rim while muted. It lives in a fixed host that flies between the stage on «Голос» and the nest in
 * the bottom bar. No app logic here: app.js hands over the eased level, energy, hue and bands every frame (through
 * AuraView.frame), the view tells it about enhance, mute, «Оригинал» and the pointer. Nothing is drawn once the
 * picture has come to rest, and nothing at all while the window is hidden (the caller's loop is stopped then). */
(() => {
  'use strict';
  const cv = document.getElementById('orb');
  const host = document.getElementById('orbHost');
  if (!cv || !host) return;
  const g = cv.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const MAX = 720; // backing store cap: the orb is soft light, a slight upscale does not show
  const NEST = 88; // the orb's size in the nest, CSS px
  const hsla = (h, s, l, a) => `hsla(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l}%, ${Math.max(0, a).toFixed(3)})`;

  const o = {
    hue: 212, hueTarget: 212, energy: 0, level: 0, bands: new Float32Array(12), live: false,
    raw: 0, rawT: 0, enh: 0, enhT: 0, mute: 0, muteT: 0, hv: 0, hover: 0, kick: 0, rot: 0,
  };
  let calm = () => false;
  let res = 0;
  let dirty = true;
  let settled = false;
  let lastDraw = 0;
  let lastTick = 0;
  let busyUntil = 0; // a flight or a birth is running: keep drawing
  let inNest = false;
  let resTimer = 0;

  function setRes(px) {
    px = Math.max(16, Math.min(MAX, Math.round(px)));
    if (px === res) return;
    res = px;
    cv.width = cv.height = px; // clears the canvas: drawn again at once, so no empty frame shows
    draw(lastTick || performance.now());
    dirty = true;
  }

  // Concept «Сфера», drawOrb, layers 1–7.
  function draw(now) {
    const W = cv.width;
    const c = W / 2;
    const e = o.energy;
    const t = now / 1000;
    // Calm: the shape barely moves; the voice shows as brightness instead (halo and core), not as size or wobble
    const still = calm();
    // A quiet orb that is on still breathes: a small floor under the level (calm: a steady one), never when off
    const breath = still ? 0.07 : 0.05 + 0.03 * (0.5 + 0.5 * Math.sin(t * 1.3));
    const L = Math.max(o.level, e * breath);
    const B = W * 0.23;
    const R = B * (1 + L * (still ? 0.03 : 0.14) + o.kick * 0.12 + o.hv * 0.03 + (still ? 0 : Math.sin(t * 1.4) * 0.012 * e));
    const dim = 1 - o.hv * 0.45 * e; // under the pointer a lit orb dims: «Выключить» shows over it
    const sat = (14 + 80 * e) * (1 - o.raw * 0.94);
    const hue = o.hue;
    g.clearRect(0, 0, W, W);

    // 1. Halo: grows with «Улучшить голос» and with the level of the voice (calm: only brightens with it)
    g.globalCompositeOperation = 'lighter';
    const haloR = Math.min(W / 2, R * (1.5 + 0.7 * o.enh + (still ? 0 : 0.3 * L)));
    const ha = e * (0.08 + 0.2 * o.enh + (still ? 0.42 : 0.26) * L) * (1 - o.mute * 0.7) * dim;
    if (ha > 0.002) {
      const halo = g.createRadialGradient(c, c, R * 0.75, c, c, haloR);
      halo.addColorStop(0, hsla(hue, sat, 62, ha));
      halo.addColorStop(0.4, hsla(hue, sat, 55, ha * 0.4));
      halo.addColorStop(1, hsla(hue, sat, 50, 0));
      g.fillStyle = halo;
      g.fillRect(0, 0, W, W);
    }

    // 2. The sleeping orb: dark glass, seen when off or muted
    const dormant = 1 - e * (1 - o.mute * 0.6);
    if (dormant > 0.01) {
      g.globalCompositeOperation = 'source-over';
      const body = g.createRadialGradient(c - R * 0.36, c - R * 0.44, R * 0.04, c, c, R * 1.02);
      body.addColorStop(0, `rgba(128,132,146,${dormant.toFixed(3)})`);
      body.addColorStop(0.42, `rgba(62,64,74,${dormant.toFixed(3)})`);
      body.addColorStop(1, `rgba(22,23,27,${dormant.toFixed(3)})`);
      g.fillStyle = body;
      g.beginPath();
      g.arc(c, c, R, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(255,255,255,${(0.12 * dormant).toFixed(3)})`;
      g.lineWidth = Math.max(1, W / 380);
      g.stroke();
    }

    // 3. Three living layers, swayed by the spectrum of the voice
    g.globalCompositeOperation = 'lighter';
    const live = e * (1 - o.mute * 0.75) * dim;
    if (live > 0.002) {
      for (let k = 0; k < 3; k++) {
        const r0 = R * (1 + k * 0.06);
        g.beginPath();
        for (let i = 0; i <= 128; i++) {
          const a = (i / 128) * Math.PI * 2;
          const idle = still ? 0 : 0.035 * Math.sin(3 * a + t * 0.9 + k * 2) + 0.025 * Math.sin(2 * a - t * 0.7 + k);
          const wob = o.bands[1 + k] * Math.sin(2 * a + o.rot * 1.3 + k) + o.bands[4 + k] * Math.sin(3 * a - o.rot * 1.7 + k * 2) + o.bands[8 + k] * Math.sin(5 * a + o.rot * 2.3 + k * 3);
          const r = r0 * (1 + (still ? 0.05 : 0.22) * wob + idle * e);
          const x = c + Math.cos(a) * r;
          const y = c + Math.sin(a) * r;
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.closePath();
        const h = hue + (k - 1) * 28;
        const body = g.createRadialGradient(c - R * 0.08, c - R * 0.1, 0, c, c, r0 * 1.25);
        body.addColorStop(0, hsla(h, sat, 74, (0.24 + 0.3 * L) * live));
        body.addColorStop(0.65, hsla(h, sat, 56, (0.16 + 0.18 * L) * live));
        body.addColorStop(1, hsla(h - 20, sat, 42, 0.02 * live));
        g.fillStyle = body;
        g.fill();
      }

      // 4. The hot core
      const core = g.createRadialGradient(c - R * 0.06, c - R * 0.08, 0, c, c, R * 0.62);
      core.addColorStop(0, hsla(hue, sat * 0.5, 94, (0.3 + (still ? 0.55 : 0.35) * L + 0.12 * o.enh) * live));
      core.addColorStop(1, hsla(hue, sat, 70, 0));
      g.fillStyle = core;
      g.beginPath();
      g.arc(c, c, R, 0, Math.PI * 2);
      g.fill();

      // 5. The rim below: glass
      const rim = g.createRadialGradient(c, c - R * 0.3, R * 0.9, c, c - R * 0.3, R * 1.32);
      rim.addColorStop(0, hsla(hue + 40, sat, 75, 0));
      rim.addColorStop(0.86, hsla(hue + 40, sat, 78, 0.34 * live));
      rim.addColorStop(1, hsla(hue + 40, sat, 75, 0));
      g.fillStyle = rim;
      g.beginPath();
      g.arc(c, c, R * 1.02, 0, Math.PI * 2);
      g.fill();
    }

    // 6. The shine
    g.globalCompositeOperation = 'source-over';
    const shine = g.createRadialGradient(c - R * 0.36, c - R * 0.46, 0, c - R * 0.36, c - R * 0.46, R * 0.75);
    shine.addColorStop(0, `rgba(255,255,255,${(0.12 + 0.16 * e).toFixed(3)})`);
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shine;
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();

    // 7. Muted: a red rim
    if (o.mute > 0.01) {
      g.strokeStyle = `rgba(255,69,58,${(0.85 * o.mute).toFixed(3)})`;
      g.lineWidth = W / 110;
      g.beginPath();
      g.arc(c, c, R * 1.1, 0, Math.PI * 2);
      g.stroke();
    }
  }

  // One tick of the caller's frame loop. Draws at most once per frame on the stage, once per 32 ms in the nest, and
  // not at all once everything has converged (one last frame on settling).
  function tick(now, inp) {
    const k = lastTick ? Math.min(3, Math.max(0.25, (now - lastTick) / 16.667)) : 1;
    lastTick = now;
    const ease = (a) => 1 - Math.pow(1 - a, k);
    if (inp) {
      o.level = inp.level || 0;
      o.energy = inp.energy || 0;
      if (Number.isFinite(inp.hue)) o.hue = inp.hue;
      if (inp.bands) o.bands = inp.bands;
      o.live = !!inp.live;
      if (inp.raw !== undefined) o.rawT = inp.raw ? 1 : 0;
    }
    o.raw += (o.rawT - o.raw) * ease(0.15);
    o.enh += (o.enhT - o.enh) * ease(0.15);
    o.mute += (o.muteT - o.mute) * ease(0.1);
    o.hv += (o.hover - o.hv) * ease(0.2);
    o.kick *= Math.pow(0.9, k);
    if (o.kick < 0.001) o.kick = 0;
    if (!calm()) o.rot += (0.004 + o.level * 0.012) * k;
    const gap = ((((o.hueTarget - o.hue) % 360) + 540) % 360) - 180;
    const rest = !o.live && o.energy < 0.003 && o.level < 0.003 && o.kick < 0.003
      && Math.abs(o.mute - o.muteT) < 0.003 && Math.abs(o.hv - o.hover) < 0.003 && Math.abs(o.raw - o.rawT) < 0.003
      && Math.abs(o.enh - o.enhT) < 0.003 && Math.abs(gap) < 0.2 && now > busyUntil;
    if (rest) {
      if (!settled || dirty) {
        o.mute = o.muteT;
        o.hv = o.hover;
        o.raw = o.rawT;
        o.enh = o.enhT;
        draw(now);
        lastDraw = now;
        settled = true;
        dirty = false;
      }
      return;
    }
    settled = false;
    if (inNest && !dirty && now - lastDraw < 32) return;
    lastDraw = now;
    dirty = false;
    draw(now);
  }

  // The host flies by transform. `size` is the stage size S (CSS px): the host keeps it and is scaled into the nest.
  function place({ x, y, k, size, nest, animate }) {
    clearTimeout(resTimer);
    host.style.setProperty('--S', `${size}px`);
    if (!nest) {
      inNest = false;
      setRes(size * DPR); // full size before take-off
    }
    if (!animate) host.classList.add('instant');
    host.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(4)})`;
    if (!animate) {
      void host.offsetWidth;
      host.classList.remove('instant');
    }
    if (nest) {
      // Landed: drawn at the nest's own size, not as a big canvas shrunk by the transform
      resTimer = setTimeout(() => {
        inNest = true;
        setRes(NEST * DPR);
      }, animate ? 400 : 0); // the 333 ms flight and a frame or two
    }
    busyUntil = performance.now() + (animate ? 400 : 0);
    dirty = true;
  }

  window.SferaOrb = {
    NEST,
    DPR,
    init(opts) {
      if (opts?.calm) calm = opts.calm;
    },
    tick,
    place,
    hueTarget(h) {
      if (Number.isFinite(h)) o.hueTarget = h;
    },
    hue(h) {
      if (Number.isFinite(h)) o.hue = o.hueTarget = h;
    },
    enhance(v) {
      o.enhT = Math.max(0, Math.min(1, v));
    },
    mute(on) {
      o.muteT = on ? 1 : 0;
    },
    raw(on) {
      o.rawT = on ? 1 : 0;
    },
    hover(on) {
      o.hover = on ? 1 : 0;
    },
    kick() {
      if (!calm()) o.kick = 1;
    },
    busy(ms) {
      busyUntil = Math.max(busyUntil, performance.now() + ms);
    },
    invalidate() {
      dirty = true;
    },
  };
})();
