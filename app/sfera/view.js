/* aura.txt 2.0 «Сфера» — the view. Implements window.AuraView (spec §1.3): app.js never touches the new visual
 * elements, it calls this object. Everything here is drawing and gesture: no window.auraSystem, no state, no engine.
 * Owned without callbacks: hover hints on the orb and the puck, ring drag/wheel/keys, dock glow, sheets (✕, Esc,
 * scrim), stage relayout and the island's room. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const root = document.documentElement;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const SVG = 'http://www.w3.org/2000/svg';
  const orb = window.SferaOrb;

  let calm = () => false;
  let onEnhance = () => {};
  let onSheetOpened = () => {};
  let visibleNow = true;
  let route = null;

  const icon = (id) => {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'i');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', id);
    svg.append(use);
    return svg;
  };

  /* ───────── Island ───────── */
  const island = $('#island');
  const statusEl = $('#status');
  const countEl = $('#statusCount');
  const actEl = $('#statusAct');
  const shown = { text: null, tone: null, count: null, act: null, prime: null, big: null };
  function status({ text = '', tone = 'info', count = null, act = null, big = false } = {}) {
    text = String(text);
    if (text !== shown.text || tone !== shown.tone) {
      if (text !== shown.text) {
        // «head · tail»: the head bold; built from text nodes, file names and errors pass through here
        const i = text.indexOf(' · ');
        if (i > 0) {
          const b = document.createElement('b');
          b.textContent = text.slice(0, i);
          const sep = document.createElement('span');
          sep.className = 'sep';
          sep.textContent = ' · ';
          statusEl.replaceChildren(b, sep, document.createTextNode(text.slice(i + 3)));
        } else statusEl.textContent = text;
        island.title = text;
      }
      island.dataset.tone = tone;
      if (!calm() && visibleNow && shown.text !== null) {
        statusEl.classList.remove('swap');
        void statusEl.offsetWidth;
        statusEl.classList.add('swap');
      }
      shown.text = text;
      shown.tone = tone;
    }
    const c = count == null ? null : String(count);
    if (c !== shown.count) {
      countEl.hidden = c == null;
      if (c != null) countEl.textContent = c;
      shown.count = c;
    }
    const label = act ? act.label : null;
    if (label !== shown.act || !!act?.prime !== shown.prime) {
      actEl.hidden = !act;
      if (act) actEl.textContent = act.label;
      actEl.classList.toggle('prime', !!act?.prime);
      shown.act = label;
      shown.prime = !!act?.prime;
    }
    actEl.onclick = act ? () => act.run() : null;
    if (!!big !== shown.big) {
      island.classList.toggle('big', !!big);
      shown.big = !!big;
    }
  }
  // The island is centred: its room is limited by the wider neighbour (brand + update chip on the left, the 140 px
  // caption area on the right).
  const brand = $('.titlebar .brand');
  const chip = $('#updateBtn');
  function measureTitlebar() {
    const right = Math.max(brand.getBoundingClientRect().right, chip.hidden ? 0 : chip.getBoundingClientRect().right);
    root.style.setProperty('--sf-tb-left', `${Math.ceil(right)}px`);
  }
  new ResizeObserver(measureTitlebar).observe(brand);
  new ResizeObserver(measureTitlebar).observe(chip);
  new MutationObserver(measureTitlebar).observe(chip, { attributes: true, attributeFilter: ['hidden'] });

  /* ───────── Stage geometry ───────── */
  const stage = $('#stage');
  const host = $('#orbHost');
  const ring = $('#ring');
  const slider = $('#enhance');
  const tip = $('#knobTip');
  const moonsEl = $('#presets');
  let G = { R: 180, cx: 0, cy: 0, Ro: 250, mb: 36, S: 450 };
  let laidOut = false;
  const A0 = 210;
  const SPAN = 300;
  const pt = (a, r) => [G.cx + r * Math.sin((a * Math.PI) / 180), G.cy - r * Math.cos((a * Math.PI) / 180)];
  const arc = (a0, a1, r) => {
    const [x0, y0] = pt(a0, r);
    const [x1, y1] = pt(a1, r);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r.toFixed(2)} ${r.toFixed(2)} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  const place = (el, x, y) => {
    el.style.left = `${x.toFixed(1)}px`;
    el.style.top = `${y.toFixed(1)}px`;
  };

  // The ring the stage asks for now (stage px), or null while «Голос» is hidden
  function target() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return null;
    const R = Math.max(88, Math.min((h - 140) / 2, w / 2 - 250, 205));
    return { R, cx: w / 2, cy: R + 22 + Math.max(0, (h - (2 * R + 140)) / 2) };
  }
  function apply({ R, cx, cy }) {
    const w = stage.clientWidth;
    G = { R, cx, cy, Ro: R + 70, mb: R > 150 ? 36 : 32, S: Math.round(R * 2.5) };
    laidOut = true;
    const compact = R < 120;
    stage.classList.toggle('compact', compact); // a small ring: the readout shrinks so «Выкл» clears the knob at 0
    const B = G.S * 0.23;
    const hit = $('#power');
    place(hit, cx - B, cy - B);
    hit.style.width = hit.style.height = `${(B * 2).toFixed(1)}px`;
    place($('#powerHint'), cx, cy);
    place(slider, cx - R - 24, cy - R - 24);
    slider.style.width = slider.style.height = `${(2 * R + 48).toFixed(1)}px`;
    // On a small ring the readout goes below the knob's line at 0 (and below the ends of the progress arc)
    place($('.readout', stage), cx, cy + R * 0.86 - (compact ? 4 : 20));
    const mx = Math.min(G.Ro + 130, w / 2 - 70);
    const mh = Math.round(clamp(R * 0.95, 90, 190));
    for (const [el, x] of [[$('#mLeft'), cx - mx], [$('#mRight'), cx + mx]]) {
      place(el, x, cy);
      el.style.setProperty('--mh', `${mh}px`);
    }
    drawRing();
    placeMoons();
    const r = stage.getBoundingClientRect();
    stageAt = { x: r.left, y: r.top };
  }
  let stageAt = { x: 0, y: 0 }; // where the stage was (page px) when G was last applied: G is relative to it
  let lastWin = ''; // the window size of the last snap: a new one snaps again, a change of the content glides
  function layoutStage() {
    const t = target();
    if (!t) return false; // «Голос» is hidden: keep the last layout
    cancelGlide();
    apply(t);
    lastWin = `${innerWidth}x${innerHeight}`;
    return true;
  }
  // The rows around the stage changed (the verdict card, the steps, a wrapped coach line): the ring, the moons, the
  // meters and the orb glide to the new size together, in page coordinates, so nothing jumps when the stage moves.
  let glide = null;
  function cancelGlide() {
    if (!glide) return;
    cancelAnimationFrame(glide.raf);
    glide = null;
    stage.classList.remove('relayout');
  }
  function glideTo(t) {
    const r = stage.getBoundingClientRect();
    const from = { R: G.R, x: stageAt.x + G.cx, y: stageAt.y + G.cy };
    const to = { R: t.R, x: r.left + t.cx, y: r.top + t.cy };
    // Nothing to see (e.g. «Голос» has just come back): the orb may be in flight, leave it alone
    if (Math.abs(from.R - to.R) < 0.5 && Math.abs(from.x - to.x) < 0.5 && Math.abs(from.y - to.y) < 0.5) {
      apply(t);
      if (glide) {
        cancelGlide(); // turned back mid-way: the orb was following the glide, it takes its own size again
        placeOrb(false);
      }
      return;
    }
    cancelGlide();
    const base = orbSize || G.S; // the orb keeps its canvas and scales while it glides: no new backing store per frame
    const g = (glide = { t0: performance.now(), raf: 0 });
    stage.classList.add('relayout');
    const step = (now) => {
      if (glide !== g) return;
      if (route !== 'voice') return cancelGlide(); // coming back to «Голос» snaps
      const k = clamp((now - g.t0) / 333, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      const at = stage.getBoundingClientRect();
      apply({ R: from.R + (to.R - from.R) * e, cx: from.x + (to.x - from.x) * e - at.left, cy: from.y + (to.y - from.y) * e - at.top });
      if (k < 1) {
        placeOrb(false, base);
        g.raf = requestAnimationFrame(step);
      } else {
        cancelGlide();
        placeOrb(false); // landed: the canvas takes the new size once
      }
    };
    step(g.t0); // the first frame now, before the moved stage is painted
  }
  // Called after layout and before paint: whatever changed is answered in the same frame
  new ResizeObserver(() => {
    const t = target();
    if (!t) return;
    const snap = !laidOut || `${innerWidth}x${innerHeight}` !== lastWin || calm() || !visibleNow || route !== 'voice' || root.classList.contains('intro');
    if (!snap) return glideTo(t);
    stage.classList.add('instant');
    if (layoutStage() && route === 'voice') placeOrb(false);
    requestAnimationFrame(() => stage.classList.remove('instant'));
  }).observe(stage);

  /* ───────── Ring «Улучшить голос» ───────── */
  let enhValue = 0; // the real value (aria, keys, drag)
  let enhShown = -1; // what the ring shows (the birth sweeps it)
  let sweep = null; // { t0, to, raf }
  function drawRing() {
    ring.setAttribute('viewBox', `0 0 ${stage.clientWidth} ${stage.clientHeight}`);
    const ticks = $('#ticks');
    if (ticks.children.length !== 51) {
      const lines = [];
      for (let i = 0; i <= 50; i++) {
        const l = document.createElementNS(SVG, 'line');
        l.setAttribute('class', i % 5 === 0 ? 'tick major' : 'tick');
        l.dataset.v = String(i * 2);
        lines.push(l);
      }
      ticks.replaceChildren(...lines);
    }
    // Moved, not rebuilt: a gliding relayout redraws the ring every frame
    [...ticks.children].forEach((l, i) => {
      const a = A0 + (i / 50) * SPAN;
      const [x0, y0] = pt(a, G.R + 10);
      const [x1, y1] = pt(a, G.R + (i % 5 === 0 ? 19 : 14));
      l.setAttribute('x1', x0.toFixed(1));
      l.setAttribute('y1', y0.toFixed(1));
      l.setAttribute('x2', x1.toFixed(1));
      l.setAttribute('y2', y1.toFixed(1));
    });
    $('#ringTrack').setAttribute('d', arc(A0, A0 + SPAN, G.R));
    // The progress of a take or of auto-setup: the same gapped arc as the ring, so it never crosses the readout
    const prog = $('#ringProg');
    prog.setAttribute('d', arc(A0, A0 + SPAN, G.R * 0.8));
    prog.setAttribute('pathLength', '100');
    const v = enhShown < 0 ? 0 : enhShown;
    enhShown = -1;
    drawEnh(v);
  }
  function drawEnh(v) {
    v = Math.round(clamp(v, 0, 100));
    if (v === enhShown) return;
    enhShown = v;
    const a = A0 + (v / 100) * SPAN;
    $('#ringFill').setAttribute('d', v > 0 ? arc(A0, Math.max(a, A0 + 0.5), G.R) : '');
    const [kx, ky] = pt(a, G.R);
    const knob = $('#ringKnob');
    knob.setAttribute('cx', kx.toFixed(2));
    knob.setAttribute('cy', ky.toFixed(2));
    const [tx, ty] = pt(a, G.R + 36);
    place(tip, tx, ty);
    tip.textContent = v === 0 ? 'Выкл' : String(v);
    for (const t of $('#ticks').children) t.classList.toggle('on', v > 0 && Number(t.dataset.v) <= v);
    $('#enhanceVal').textContent = v === 0 ? 'Выкл' : String(v);
    orb?.enhance(v / 100);
  }
  function enhance(v) {
    enhValue = Math.round(clamp(Number(v) || 0, 0, 100));
    slider.setAttribute('aria-valuenow', String(enhValue));
    slider.setAttribute('aria-valuetext', enhValue === 0 ? 'Выключено' : String(enhValue));
    haveEnh = true;
    if (sweep) sweep.to = enhValue;
    else if (!root.classList.contains('intro')) drawEnh(enhValue);
    tryBirth();
  }
  const ask = (v) => {
    v = Math.round(clamp(v, 0, 100));
    if (v !== enhValue) onEnhance(v);
  };
  (function ringGestures() {
    let drag = false;
    const angleOf = (e) => {
      const r = stage.getBoundingClientRect();
      const dx = e.clientX - r.left - G.cx;
      const dy = e.clientY - r.top - G.cy;
      return { d: Math.hypot(dx, dy), a: ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360 };
    };
    const valueAt = (a) => {
      const rel = (a - A0 + 360) % 360;
      if (rel <= SPAN) return (rel / SPAN) * 100;
      return rel > SPAN + (360 - SPAN) / 2 ? 0 : 100;
    };
    const onRing = ({ d }) => d > G.R - 30 && d < G.R + 34;
    slider.addEventListener('pointermove', (e) => {
      if (drag) {
        let v = valueAt(angleOf(e).a);
        if (enhValue > 85 && v < 15) v = 100; // never jump across the gap
        if (enhValue < 15 && v > 85) v = 0;
        return ask(v);
      }
      const on = onRing(angleOf(e));
      slider.style.cursor = on ? 'grab' : '';
      stage.classList.toggle('ring-hover', on);
    });
    slider.addEventListener('pointerleave', () => stage.classList.remove('ring-hover'));
    slider.addEventListener('pointerdown', (e) => {
      const p = angleOf(e);
      if (!onRing(p) || e.button !== 0) return;
      e.preventDefault();
      slider.focus({ preventScroll: true });
      drag = true;
      slider.setPointerCapture(e.pointerId);
      stage.classList.add('dragging');
      ask(valueAt(p.a));
    });
    const end = () => {
      drag = false;
      stage.classList.remove('dragging');
    };
    slider.addEventListener('pointerup', end);
    slider.addEventListener('pointercancel', end);
    slider.addEventListener('lostpointercapture', end);
    slider.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 2;
      const m = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: 10, PageDown: -10 };
      if (e.key in m) ask(enhValue + m[e.key]);
      else if (e.key === 'Home') ask(0);
      else if (e.key === 'End') ask(100);
      else return;
      e.preventDefault();
    });
    // The wheel: only over the ring or with the knob focused; one step of 2 per ~100 px, so a touchpad swipe
    // does not throw the value from 0 to 100.
    let acc = 0;
    let accT = 0;
    stage.addEventListener(
      'wheel',
      (e) => {
        if (!onRing(angleOf(e)) && document.activeElement !== slider) return;
        e.preventDefault();
        const now = performance.now();
        if (now - accT > 400) acc = 0;
        accT = now;
        acc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
        let v = enhValue;
        while (Math.abs(acc) >= 100) {
          v += acc < 0 ? 2 : -2;
          acc -= Math.sign(acc) * 100;
        }
        ask(v);
      },
      { passive: false }
    );
  })();

  /* ───────── Moons ───────── */
  let moonList = [];
  let moonEls = new Map();
  let haveMoons = false;
  let haveEnh = false;
  function moons(list, checkedId) {
    const ids = list.map((m) => m.id).join();
    if (ids !== moonList.map((m) => m.id).join()) {
      moonEls = new Map();
      moonsEl.replaceChildren(
        ...list.map((m, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'moon';
          b.setAttribute('role', 'radio');
          b.dataset.id = m.id;
          b.style.setProperty('--i', String(i));
          const ball = document.createElement('span');
          ball.className = 'ball';
          const lab = document.createElement('span');
          lab.className = 'lab';
          b.append(ball, lab);
          moonEls.set(m.id, b);
          return b;
        })
      );
      moonList = [];
      placeMoons();
    }
    const before = new Map(moonList.map((m) => [m.id, m]));
    const checkedOk = list.some((m) => m.id === checkedId && !m.locked);
    const stop = checkedOk ? checkedId : list.find((m) => !m.locked)?.id;
    for (const m of list) {
      const b = moonEls.get(m.id);
      const was = before.get(m.id);
      b.setAttribute('aria-checked', String(m.id === checkedId));
      b.tabIndex = m.id === stop ? 0 : -1;
      b.style.setProperty('--h', String(m.hue));
      b.title = m.locked ? 'Запустить автонастройку: 11 секунд, и звук соберётся под ваш голос' : m.desc || m.name;
      if (!was || was.locked !== m.locked || was.name !== m.name) {
        b.classList.toggle('locked', !!m.locked);
        const ball = b.firstChild;
        const lab = b.lastChild;
        ball.replaceChildren(...(m.locked ? [icon('#i-wand')] : []));
        lab.replaceChildren(document.createTextNode(m.name));
        if (m.locked) {
          const s = document.createElement('small');
          s.textContent = 'настроить';
          lab.append(s);
        }
        // «Под вас» has just been earned: the moon lights up
        if (was?.locked && !m.locked && !calm() && visibleNow) {
          b.classList.remove('unlock');
          void b.offsetWidth;
          b.classList.add('unlock');
          b.addEventListener('animationend', () => b.classList.remove('unlock'), { once: true });
        }
      }
    }
    moonList = list.map((m) => ({ ...m }));
    haveMoons = true;
    tryBirth();
  }
  function placeMoons() {
    const n = moonsEl.children.length;
    [...moonsEl.children].forEach((m, i) => {
      const a = ((200 - (i * 220) / Math.max(1, n - 1)) * Math.PI) / 180;
      m.style.setProperty('--x', `${(G.cx + G.Ro * Math.cos(a)).toFixed(1)}px`);
      m.style.setProperty('--y', `${(G.cy + G.Ro * Math.sin(a)).toFixed(1)}px`);
      m.style.setProperty('--cx', `${G.cx.toFixed(1)}px`);
      m.style.setProperty('--cy', `${G.cy.toFixed(1)}px`);
      m.style.setProperty('--mb', `${G.mb}px`);
      m.style.marginTop = `${-G.mb / 2}px`;
    });
  }
  // The moons fly out from the orb when «Голос» comes back
  function moonsEnter() {
    if (calm() || !visibleNow || root.classList.contains('intro')) return;
    stage.classList.add('gather');
    void stage.offsetWidth;
    requestAnimationFrame(() => stage.classList.remove('gather'));
  }

  /* ───────── Preset ───────── */
  let lastPreset = null;
  const sparks = new Set();
  function preset(p, { spark = false } = {}) {
    if (!p) return;
    root.style.setProperty('--hue', String(p.hue));
    orb?.hueTarget(p.hue);
    if (lastPreset === null) orb?.hue(p.hue);
    const changed = lastPreset !== null && lastPreset !== p.id;
    lastPreset = p.id;
    if (!changed || !spark || calm() || !visibleNow || route !== 'voice') return;
    const from = moonEls.get(p.id);
    if (!from) return;
    // The colour of the moon flows into the orb
    const x0 = parseFloat(from.style.getPropertyValue('--x'));
    const y0 = parseFloat(from.style.getPropertyValue('--y'));
    const x1 = G.cx;
    const y1 = G.cy;
    const mx = (x0 + x1) / 2 + (y1 - y0) * 0.25;
    const my = (y0 + y1) / 2 - Math.abs(x1 - x0) * 0.2;
    const s = document.createElement('i');
    s.className = 'spark';
    s.setAttribute('aria-hidden', 'true');
    s.style.setProperty('--h', String(p.hue));
    stage.append(s);
    const a = s.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
        { transform: `translate(${mx}px, ${my}px) scale(0.7)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.4)`, opacity: 0.2 },
      ],
      { duration: 333, easing: 'cubic-bezier(0, 0, 0, 1)', fill: 'forwards' }
    );
    sparks.add(a);
    const done = (kick) => {
      sparks.delete(a);
      s.remove();
      if (kick) orb?.kick();
    };
    a.onfinish = () => done(true);
    a.oncancel = () => done(false);
  }

  /* ───────── Power ───────── */
  const powerBtn = $('#power');
  const puck = $('#puck');
  let wasOn = null;
  function power({ on = false, starting = false, error = false, muted = false, key = '' } = {}) {
    const live = on && !starting && !error;
    root.classList.toggle('off', !live);
    root.classList.toggle('err', !!error);
    root.classList.toggle('muted', !!muted);
    const k = key ? ` · ${key}` : '';
    const [use, lab, title, aria] = error
      ? ['#i-retry', 'Повторить', 'Повторить: снова открыть микрофон', 'Повторить']
      : live
        ? ['#i-power', 'Выключить', `Выключить обработку${k}`, 'Выключить обработку голоса']
        : ['#i-power', 'Включить', `Включить обработку${k}`, 'Включить обработку голоса'];
    $('#powerHint use').setAttribute('href', use);
    $('#puckHint use').setAttribute('href', use);
    $('#powerHintLab').textContent = lab;
    for (const b of [powerBtn, puck]) {
      b.title = title;
      b.setAttribute('aria-label', aria);
    }
    powerBtn.setAttribute('aria-pressed', String(live));
    puck.setAttribute('aria-pressed', String(live));
    orb?.mute(!!muted);
    if (live && wasOn === false) orb?.kick(); // it has just come alive
    wasOn = live;
  }
  powerBtn.addEventListener('pointerenter', () => {
    orb?.hover(true);
    stage.classList.add('orb-hover');
  });
  powerBtn.addEventListener('pointerleave', () => {
    orb?.hover(false);
    stage.classList.remove('orb-hover');
  });
  puck.addEventListener('pointerenter', () => {
    orb?.hover(true);
    root.classList.add('puck-hover');
  });
  puck.addEventListener('pointerleave', () => {
    orb?.hover(false);
    root.classList.remove('puck-hover');
  });

  /* ───────── Route: the orb flies between the stage and the nest ───────── */
  const tabsEl = $('#tabs');
  const glow = $('#dockGlow');
  const dock = $('.dock');
  const quick = $('.quick');
  function moveGlow() {
    const tab = tabsEl.querySelector('[aria-selected="true"]') || tabsEl.querySelector(`[data-tab="${route}"]`);
    if (tab && !tab.hidden) glow.style.setProperty('--gx', `${tab.offsetLeft}px`);
  }
  let orbSize = 0; // the host's own size (CSS px); the transform scales it
  // `base`: keep the host at this size and reach G.S by scale (the stage is gliding)
  function placeOrb(animate = true, base = 0) {
    if (!orb) return;
    if (route === 'voice') {
      if (!laidOut) layoutStage();
      const st = stage.getBoundingClientRect();
      const size = base || G.S;
      let k = G.S / size;
      let x = st.left + G.cx - G.S / 2;
      let y = st.top + G.cy - G.S / 2;
      if (root.classList.contains('intro')) {
        k *= 0.25;
        x += (G.S * 0.75) / 2;
        y += (G.S * 0.75) / 2;
      }
      orbSize = size;
      orb.place({ x, y, k, size, nest: false, animate: animate && !calm() && visibleNow });
    } else {
      // The nest may still be opening: work out where it will be
      const groupW = 64 + 10 + dock.offsetWidth + 10 + quick.offsetWidth;
      const sx = (innerWidth - groupW) / 2 + 32;
      const sy = innerHeight - 14 - 32;
      const hint = $('#puckHint');
      hint.style.left = `${sx}px`;
      hint.style.top = `${sy}px`;
      $('#fxChipMini').style.left = `${sx}px`; // the effect's nameplate at the nest's foot (sfera.css)
      orbSize = G.S;
      orb.place({ x: sx - orb.NEST / 2, y: sy - orb.NEST / 2, k: orb.NEST / G.S, size: G.S, nest: true, animate: animate && !calm() && visibleNow });
    }
  }
  function routeTo(tab) {
    const prev = route;
    route = tab;
    root.dataset.route = tab;
    puck.inert = tab === 'voice'; // invisible on «Голос»: out of the tab order and of the accessibility tree
    if (tab !== 'voice' && root.classList.contains('intro')) endIntro(); // the orb starts in the nest: no birth
    const first = prev === null;
    if (first) glow.classList.add('instant');
    moveGlow();
    if (first) requestAnimationFrame(() => requestAnimationFrame(() => glow.classList.remove('instant')));
    if (tab === 'voice') {
      layoutStage();
      if (!first && prev !== 'voice') moonsEnter();
    }
    placeOrb(!first && prev !== tab);
  }
  new ResizeObserver(() => {
    moveGlow();
    if (route && route !== 'voice') placeOrb(false);
  }).observe(tabsEl);
  addEventListener('resize', () => {
    moveGlow();
    if (route && route !== 'voice') placeOrb(false);
  });

  /* ───────── Meters ───────── */
  const meterEls = {
    in: [$('#mIn'), $('#mInDb')],
    out: [$('#mOut'), $('#mOutDb')],
    gr: [$('#mGr'), $('#mGrDb')],
    lufs: [$('#mLufs'), $('#mLufsDb')],
  };
  const meterShown = {};
  function meter(name, frac, label) {
    const m = meterEls[name];
    if (!m) return;
    const f = clamp(Number(frac) || 0, 0, 1).toFixed(3);
    if (meterShown[name] !== f) {
      m[0].style.transform = `scaleY(${f})`;
      meterShown[name] = f;
    }
    if (label != null && m[1].textContent !== label) m[1].textContent = label;
  }

  /* ───────── Frame, progress, «Оригинал» ───────── */
  const prog = $('#ringProg');
  let progShown = '';
  function progress(kind, p = 0) {
    const pulse = kind === 'tune' && p >= 1;
    const cls = kind ? `prog ${kind}${pulse ? ' pulse' : ''}` : 'prog';
    const dash = kind ? `${(clamp(p, 0, 1) * 100).toFixed(1)} 100` : '0 100';
    const key = `${cls}|${dash}`;
    if (key === progShown) return;
    progShown = key;
    prog.setAttribute('class', cls);
    prog.style.strokeDasharray = dash;
    if (kind) orb?.busy(100);
  }
  function frame(now, inp) {
    orb?.tick(now, inp);
  }
  function compare(held) {
    orb?.raw(!!held);
  }

  /* ───────── Verdict ───────── */
  function verdict(v) {
    $('#verdict').hidden = !v;
    if (!v) return;
    $('#verdictText').textContent = v.text || '';
    $('#verdictHint').hidden = !v.playing;
  }

  /* ───────── Sheets ───────── */
  const scrim = $('#scrim');
  let openName = null;
  let closeTimer = 0;
  const SHEETS = { fine: '#fine', custom: '#custom', partyHow: '#partyHow', catalog: '#catalog', partyForget: '#partyForgetAsk' };
  const sheetOf = (name) => (SHEETS[name] ? $(SHEETS[name]) : null);
  let opener = null; // the control that opened the sheet: focus goes back to it
  // What the scrim covers leaves the tab order (the dock above it stays usable). The island's text stays live.
  const cover = (on) => {
    for (const el of [$('#pages'), actEl, chip]) el.inert = on;
  };
  // Sheets end 8 px below the island, which grows with its text (big, two-line warnings): its bottom edge, live
  const islandBottom = () => root.style.setProperty('--sf-island-b', Math.ceil(Math.max(30, island.getBoundingClientRect().bottom)) + 'px');
  new ResizeObserver(islandBottom).observe(island);
  function openSheet(name, from = document.activeElement) {
    const sh = sheetOf(name);
    if (!sh || openName === name) return;
    closeSheets(true);
    clearTimeout(closeTimer);
    openName = name;
    opener = from instanceof HTMLElement && from !== document.body ? from : null;
    for (const other of Object.values(SHEETS)) if ($(other) && $(other) !== sh) $(other).hidden = true; // one at a time, even mid-close
    scrim.hidden = false;
    sh.hidden = false;
    root.classList.add('panel-open');
    cover(true);
    let told = false;
    const opened = () => {
      if (told || openName !== name) return;
      told = true;
      onSheetOpened(name);
    };
    sh.addEventListener('transitionend', function te(e) {
      if (e.target !== sh) return;
      sh.removeEventListener('transitionend', te);
      opened();
    });
    requestAnimationFrame(() => {
      if (openName !== name) return;
      scrim.classList.add('on');
      sh.classList.add('open');
      if (calm() || !visibleNow) requestAnimationFrame(opened);
      else setTimeout(opened, 400); // a missed transitionend must not leave the curve stale
    });
    // Focus: the sheet's own first field if it asks for it (the catalog search), else its title
    const auto = sh.querySelector('[data-autofocus]');
    if (auto) auto.focus({ preventScroll: true });
    else {
      const title = sh.querySelector('h2');
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }
  function closeSheets(silent = false) {
    if (!openName) return;
    const sh = sheetOf(openName);
    openName = null;
    sh.classList.remove('open');
    scrim.classList.remove('on');
    root.classList.remove('panel-open');
    cover(false);
    const hadFocus = sh.contains(document.activeElement) || document.activeElement === document.body;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (openName) return;
      sh.hidden = true;
      scrim.hidden = true;
    }, calm() ? 0 : 180);
    const back = opener;
    opener = null;
    if (silent || !hadFocus) return;
    // Back to the control that opened it, if it is still there and reachable; else «Тонкая настройка» on «Голос»
    if (back?.isConnected && !back.closest('[inert], [hidden]')) back.focus({ preventScroll: true });
    else if (route === 'voice') $('#fineOpen').focus({ preventScroll: true });
  }
  const isOpen = (name) => openName === name;
  scrim.addEventListener('click', () => closeSheets());
  document.addEventListener('click', (e) => {
    if (e.target.closest('.sheet [data-close]')) closeSheets();
  });
  // A hotkey capture takes Esc first (its handler stops the event in the capture phase)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openName && !e.defaultPrevented) {
      e.preventDefault();
      closeSheets();
    }
  });

  /* ───────── «Друзья»: the constellation ───────── */
  // «Вы» in the middle, each friend on a fixed slot (its place is a class: no inline style), a line from «Вы» to each:
  // solid while on the line, dashed while asking (the avatar pulses), dashed and dim while connecting. The host shows
  // five friends at most: with six or more the fifth slot says «+N». A guest sees one star, «Хост».
  const starsEl = $('#partyStars');
  const SLOTS = [[20, 30], [80, 62], [62, 16], [26, 80], [84, 24]];
  const LINK = { on: 'on', asking: 'ask', in: 'wait' };
  function friends({ role = null, people = [], joined = false } = {}) {
    if (!starsEl) return;
    starsEl.hidden = !role;
    if (!role) return void starsEl.replaceChildren();
    let shown = role === 'guest' ? [{ name: 'Хост', letter: 'Х', hue: 262, state: joined ? 'on' : 'in' }] : people.slice(0, 5);
    if (role !== 'guest' && people.length > 5) shown = [...people.slice(0, 4), { more: people.length - 4 }];
    const links = document.createElementNS(SVG, 'svg');
    links.setAttribute('class', 'links');
    links.setAttribute('viewBox', '0 0 100 100');
    links.setAttribute('preserveAspectRatio', 'none');
    const me = document.createElement('span');
    me.className = 'star me';
    const meName = document.createElement('b');
    meName.textContent = 'Вы';
    me.append(document.createElement('i'), meName);
    const stars = shown.map((p, i) => {
      const [x, y] = SLOTS[i];
      const kind = p.more ? 'wait' : LINK[p.state] || 'wait';
      const line = document.createElementNS(SVG, 'line');
      line.setAttribute('class', kind);
      for (const [k, v] of [['x1', 50], ['y1', 54], ['x2', x], ['y2', y]]) line.setAttribute(k, String(v));
      links.append(line);
      const star = document.createElement('span');
      star.className = `star slot-${i + 1} ${p.more ? 'more' : kind}`;
      const ava = document.createElement('span');
      ava.className = 'ava';
      ava.textContent = p.more ? `+${p.more}` : p.letter;
      if (!p.more) ava.style.setProperty('--h', String(p.hue));
      star.append(ava);
      if (!p.more) {
        const name = document.createElement('b');
        name.dir = 'auto';
        name.textContent = name.title = p.name;
        star.append(name);
      }
      return star;
    });
    starsEl.replaceChildren(links, me, ...stars);
  }

  /* ───────── «Тонкая настройка»: the chain ───────── */
  // app.js says what each stage really does; this writes the value, the caption, the LED and what a screen reader hears.
  // Off (the orb is off): dimmed, every value «—», the links still lead to their controls.
  const chainEl = $('#chain');
  function chain({ off = false, links = [] } = {}) {
    if (!chainEl) return;
    chainEl.classList.toggle('off', off);
    for (const l of links) {
      const el = chainEl.querySelector(`[data-stage="${l.stage}"]`);
      if (!el) continue;
      const value = off ? '—' : l.value;
      const v = $('.chain-v', el);
      const cap = $('small', el);
      if (v.textContent !== value) v.textContent = value;
      if (cap.textContent !== l.caption) cap.textContent = l.caption;
      el.classList.toggle('on', !off && !!l.on);
      if (l.title) el.title = l.title;
      el.setAttribute('aria-label', `${$('b', el).textContent}: ${value}, ${l.caption}`);
    }
  }

  /* ───────── Dots on the dock ───────── */
  function attention(a = {}) {
    if ('setup' in a) tabsEl.querySelector('[data-tab="setup"]')?.classList.toggle('attention', !!a.setup);
    if ('party' in a) tabsEl.querySelector('[data-tab="party"]')?.classList.toggle('ping', !!a.party);
  }

  /* ───────── «Рождение сферы» ───────── */
  let birthAsked = false;
  function endIntro() {
    root.classList.remove('intro');
    if (sweep) {
      cancelAnimationFrame(sweep.raf);
      sweep = null;
    }
    enhShown = -1;
    drawEnh(enhValue);
  }
  function birth() {
    birthAsked = true;
    tryBirth();
  }
  function tryBirth() {
    if (!birthAsked || !root.classList.contains('intro')) return;
    if (!haveMoons || !haveEnh) return; // a slow boot: the birth waits for the real preset and value
    birthAsked = false;
    if (calm() || route !== 'voice' || !visibleNow) {
      endIntro();
      if (route === 'voice') placeOrb(false);
      return;
    }
    root.classList.remove('intro'); // moons fly out with their stagger, the orb grows on its spring
    placeOrb(true);
    orb?.busy(500);
    const s = (sweep = { t0: performance.now(), to: enhValue, raf: 0 });
    const step = (now) => {
      if (sweep !== s) return;
      const t = Math.min(1, (now - s.t0) / 500); // the kit's reveal token
      const e = 1 - Math.pow(1 - t, 3);
      drawEnh(s.to * e); // visual only: never onEnhance, never state
      if (t < 1) s.raf = requestAnimationFrame(step);
      else {
        sweep = null;
        drawEnh(enhValue);
      }
    };
    drawEnh(0);
    s.raf = requestAnimationFrame(step);
  }

  /* ───────── Window shown / hidden ───────── */
  function visible(on) {
    visibleNow = !!on;
    root.classList.toggle('asleep', !visibleNow);
    if (visibleNow) return;
    // Hidden: the view's own JS motion stops at its final state
    for (const a of [...sparks]) a.cancel();
    if (sweep) {
      cancelAnimationFrame(sweep.raf);
      sweep = null;
      drawEnh(enhValue);
    }
    stage.classList.remove('gather');
  }

  // The band not covered by the titlebar and island on top, nor by the dock below
  function safeArea() {
    const top = Math.max(30, island.getBoundingClientRect().bottom) + 8;
    const above = parseFloat(getComputedStyle(root).getPropertyValue('--sf-bar-h')) + 2 * parseFloat(getComputedStyle(root).getPropertyValue('--sf-bar-gap'));
    return { top, bottom: innerHeight - (above || 92) };
  }

  function init(opts = {}) {
    if (opts.calm) calm = opts.calm;
    if (opts.onEnhance) onEnhance = opts.onEnhance;
    if (opts.onSheetOpened) onSheetOpened = opts.onSheetOpened;
    orb?.init({ calm });
    // While the fish shows, the stage waits small: orb at a quarter, ring empty, moons at the centre
    if (document.body.classList.contains('intro-on') && !calm()) {
      root.classList.add('intro');
      setTimeout(() => root.classList.contains('intro') && (birthAsked = true, haveMoons = haveEnh = true, tryBirth()), 6000); // never stay small
    }
    measureTitlebar();
    islandBottom();
  }

  window.AuraView = {
    init,
    status,
    power,
    route: routeTo,
    moons,
    preset,
    enhance,
    meter,
    frame,
    progress,
    compare,
    verdict,
    openSheet,
    closeSheets: () => closeSheets(),
    isOpen,
    attention,
    friends,
    chain,
    birth,
    visible,
    safeArea,
  };
})();
