# Интерфейс 2.0 «Сфера»: implementation spec

Worktree `C:\Users\mayli\devtxt\aura.txt-ui2`, branch `ui2`, cut from `main` at `68f13c8` (0.34.0).
This document is for the builders who put the «Сфера» concept into the real Aura page. It is in English; every
Russian UI text is quoted verbatim and must be copied exactly.

Sources of truth, in this order:

1. This spec (it records where the real app wins over the concept).
2. The concept: `C:\Users\mayli\devtxt\_aura-design\concept-sfera\` (`README.md`, `index.html`, `style.css`,
   `app.js`, `shots\*.png`). It is the visual reference: sizes, colours, curves, layering. All its data is fake.
3. The inventory of today's UI: `C:\Users\mayli\devtxt\_aura-design\inventory.md` (every element and text).
4. Today's code in this worktree: `app/index.html`, `app/style.css`, `app/app.js`.

A screenshot of today's UI made with the dev pipeline below is at
`C:\Users\mayli\devtxt\_aura-design\ui2\shots\before-voice-on.png` (it also shows the two pitfalls of §4.1:
the dev data switch over the bottom centre, and a frozen orb because shot windows are never "visible").

---

## 0. Ground rules

### 0.1 Safety rules (copied from the task, binding for every builder)

1. Work only inside `C:\Users\mayli\devtxt\aura.txt-ui2` (screenshots go to
   `C:\Users\mayli\devtxt\_aura-design\ui2\shots`). Never touch `C:\Users\mayli\devtxt\aura.txt` or
   `C:\Users\mayli\devtxt\aura.txt-tauri`. `node_modules` and `native\bin` in the worktree are junctions to the main
   checkout: never modify or delete anything inside them. No commits, no pushes, no branch switches.
2. Run the app ONLY as dev runs (temporary profile, never writes the module settings):
   `"C:\Users\mayli\devtxt\aura.txt-ui2\node_modules\electron\dist\electron.exe" . --shot=<png> [--tab=…] [--size=WxH] [--data=<fixture>] [--zoom=]`
   from the worktree, optionally with env `AURA_CLICK=<css selector>` (clicked once, ~1.5 s after load) and
   `AURA_EARLY_SHOT=<ms>` (an extra `<name>-early.png` that many ms after load). Never without `--shot`/`--test`,
   never `--probe`, never `npm start`.
3. Never kill processes by image name. Stop only processes you started, by PID (wrapping the run in `timeout 60`
   is fine: it only kills its own child).
4. These must stay green: `npm run test:main`, `npm run test:coach`, `npm run test:family`, and `node --check` on
   every changed `.js` file. Baseline at `68f13c8` (checked while writing this spec): test:main «всё прошло ·
   случаев: 3», test:coach «всё прошло», test:family «всё прошло · проверок: 111».

### 0.2 Contracts that must not move

- `window.auraSystem` keeps exactly its 72 names (preload.js). No new bridge names. `main.js`, `preload.js`,
  `family.js`, `hub-client.js` are not changed. The page will also run in a Tauri host that shims the same 72
  names, so the page must not use anything Electron-only beyond `-webkit-app-region` CSS.
- Files that stay byte-identical: `main.js`, `preload.js`, `family.js`, `hub-client.js`, `app/engine.js`,
  `app/coach.js`, `app/party-rtc.js`, `app/party-cable.js`, `app/tokens.css`, everything under `scripts/`.
  One known, accepted breakage follows from this: the dev recorder's `hero` scene (§4.6).
- Nothing in this spec needs a new bridge name. Every addition to `AuraView` (`visible`, `safeArea`, …) is
  page-local.
- Page CSP (unchanged): `default-src 'self'; style-src 'self'; script-src 'self' blob:; …; img-src 'self' data:`.
  Therefore: no `style="…"` attributes anywhere (not in `index.html`, not in `innerHTML` strings — the concept's
  `style="--h:…"` in moon and tile templates must become `el.style.setProperty('--h', …)`), no inline event
  attributes (the concept's `onsubmit="return false"` is not allowed), no inline `<style>`/`<script>`.
  `el.style.setProperty`, `el.style.cssText = …` and `el.onclick = fn` from script are fine.
- No external resources (fonts, images, scripts). Icons are inline SVG `<symbol>`s in `index.html` or CSS
  `data:` images.
- Element ids that `app.js` looks up keep existing (or are created by `app.js` as today). The invariant check is in
  §4.2. Ids that this spec renames are listed explicitly in §1.4.
- What `main.js` reads from the page in shot runs (its `[dom]` summary line): `.tabs [aria-selected=true]`,
  `.page` with `hidden`, `.pad`, `.catalog-row`, `.catalog-title`, `#catalogNote`, `#status`, `#intro`,
  `#introFish i`, `body.className`, and `getComputedStyle(document.querySelector('.hero'))`. Keep a `.tabs`
  class on the tab list, `hidden` on inactive pages, `#status` holding the status text, and one element with class
  `hero` (the `<main>` of the new frame), or the summary breaks.
- core.txt hub labels are read from the DOM: `hubSwitch(id)` takes `el.closest('label')`, its `<b>` (label) and its
  `<small>` (hint); `hubSelect(id)` takes the label's `<span>`. Every moved switch (`#auto`, `#monitor`, `#dehum`,
  `#autostart`, `#autoUpdate`) stays a checkbox inside a `<label>` with an unchanging `<b>` and `<small>`.

### 0.3 Owner decisions this spec takes a default on (flag them in the hand-over)

| # | Question | Default taken here | Alternative |
|---|---|---|---|
| D1 | Action colour | Concept: one constant action colour `--sf-act` (#7DBBFF, dark ink #0B1622) for buttons, switches, links, sliders. The preset hue lights only the orb, the room light, the ring, the meters, the EQ curve and the checked moon. A family accent sent by core.txt (`applyHubTheme`) still overrides it. | Today's dev.txt family look: brand orange #F08A4B switches/sliders. |
| D2 | Launch intro | Keep today's pixel-fish intro (1.45 s, skip on click/key), then «Рождение сферы» (README allows it). | Drop the fish, birth only. |
| D3 | «Отменить» during Автонастройка | Added (concept shows it): a second press of «Автонастройка» stops the listening. Small logic addition, §1.4.9. | Keep today's: the button is inert while it listens. |
| D4 | New island warnings | Added from the concept: «Голос не уходит в программы…» (no module, no output device) and a module-needs-attention warning with «Исправить». | Keep these only on «Настройки» (footnote + tab dot). |
| D5 | Incoming party request | Keep today's jump to «Пати» when the window is visible, and add the concept's green dot on the «Пати» tab when it is not. | Concept only: dot + island, no jump. |
| D6 | Meter numbers | Concept: numbers without units («−47», «−4,2», «−17»); units move into each meter's tooltip. «LUFS» disappears from the face. | Today: «−47 дБ», «−17 LUFS». |
| D7 | Off-state text | With the module: concept «Выключено · голос идёт без обработки». Without the module that would be false (programs on the virtual cable hear nothing), so there today's «Нажмите на сферу, чтобы включить» stays. | Today's text in both cases. |
| D8 | Mica (real runs on Windows 11 22H2+ add `html.mica` and a transparent window) | The room light stays on `body`; under `html.mica` only its base colour turns translucent (`--dt-bg` at 78 %), so Mica tints the dark room faintly and the orb's light is unchanged (§1.14). Shot runs never use Mica: **the owner checks this in a real run.** | Сфера ignores Mica: an opaque base in both cases. |

Not decided here and not built: a setting to switch between layouts (the owner asked whether «Main»/«Studio» could be
offered next to «Сфера»). Position: not now. Finish Сфера first and get its first piece accepted. A user-facing
switch doubles the testing (every state × every layout: island, panels, 940×700, calm mode, coach targets) and
splits the bug reports. If a second layout is still wanted after Сфера has shipped, it comes as a hidden or
experimental «Вид окна» setting (§5.7). This spec only prepares for it: §1.3 puts everything layout-specific
behind one view contract, so a second layout is a second implementation of that contract plus its own markup and
CSS.

---

## 1. Architecture

### 1.1 Files

| File | Change |
|---|---|
| `app/index.html` | Rewritten skeleton (§1.2). Pages 2–7 keep their current inner markup, moved into the new frame. Adds an SVG `<symbol>` sprite (icons from the concept `index.html`, only the ones used). Script order: `engine.js`, `coach.js`, `party-rtc.js`, `party-cable.js`, `sfera/orb.js`, `sfera/view.js`, `app.js`. Stylesheets: `tokens.css`, `style.css`, `sfera/sfera.css`. |
| `app/sfera/orb.js` | New. The orb renderer: canvas drawing (port of concept `drawOrb`, layers 1–7), resolution switching, flight between stage and nest, draw gating. Defines `window.SferaOrb`. No app logic, no `auraSystem`. |
| `app/sfera/view.js` | New. Implements `window.AuraView` (§1.3): island, stage geometry, ring control, moons, meters, progress ring, verdict card, dock glow/nest/dots, power hints, sheets, birth animation. Ported from the concept `app.js`, rewritten for real data. No `auraSystem`, no `state`, no engine. |
| `app/sfera/sfera.css` | New. Everything of the frame and the voice stage: room light, titlebar, island, `.pages` frame, voice page, stage, ring, moons, meters, actions row, steps, verdict, dock, nest, wells, scrim, sheets, `--sf-*` tokens, motion, reduced-motion/transparency/contrast/forced-colors rules for these. |
| `app/style.css` | Trimmed and restyled: keeps shared controls (cards/groups, pills, links, switches, selects, range sliders, segmented, footnotes, EQ internals, voices grid, pads, catalog, AI, party, files, settings rows, pad menu), and keeps `.bar`/`.bar i` for the party level meter (§1.2). Removes: `.window` grid, `.sidebar`/`.hero`/`.brand`/`.orb`/`#presetTitle`/`.status`/`.fx-chip`/`.update-chip`/`.tabs` (vertical)/`.meters`/`.backdrop` (with its `html.mica` rules, §1.14)/`.drag`/`.toolbar`/`.presets`/`.enhance`/`.toggles`/`.guide` rules and the 880 px stacked layout. Changes: `#keysTitle { scroll-margin-top: 52px }`, `.menu` z-index 45, the calm rules of §1.11. Colours move to the D1 scheme (`--accent` aliases `--sf-act`, §1.14). |
| `app/app.js` | Logic stays. View code changes as listed in §1.4: status → island, power/orb, presets → moons, enhance → ring, meters vertical, sample/compare/tune buttons in two places, verdict, panel, dock dots, intro → birth, dev-only fixture hooks. |
| `app/dev-fixtures.js` | Dev only (never packaged). New fixture states, `state`/`sys` overrides, scenario buttons, data switch hidden by default (§4.1). |

Everything under `app/**` is already packaged (`package.json` "files"); `app/dev-fixtures.js` stays excluded.

### 1.2 Page skeleton

The whole window is one dark room lit by the orb. Fixed layers, top to bottom of the z-order:

```
#intro                      z 100  today's fish overlay, unchanged markup (#intro, #introFish)
.sheet#fine                 z 55   «Тонкая настройка» panel (hidden when closed)
.sf-bar#bar (panel-open)    z 51   the dock is lifted above the scrim while a panel is open
.scrim#scrim                z 50
.menu (pad menu)            z 45   today's popover, raised above the bar and the island (§1.10)
.island#island              z 41   top centre, the status line
header.titlebar             z 40   top 30 px drag strip, left 0 … right 140 px
.orb-host#orbHost           z 35   the one orb canvas (pointer-events: none), flies stage ↔ nest
.sf-bar#bar                 z 30   bottom: nest · dock · quick wells
main.world.hero > .pages    z 1    the fixed page frame; each .page inside scrolls on its own
body background             —      room light (radial gradient driven by --hue/--lit/--lx/--ly)
```

The bottom bar's class is `sf-bar`, not the concept's `bar`: today's `.bar` / `.bar i` rules (and the
forced-colors rule) style the party level meter `<div class="bar party-bar"><i id="partyLevel">` on «Пати», which
keeps its markup, so `.bar` stays taken.

Markup (ids, classes and texts in these blocks are binding; pages 2–7 keep today's inner markup):

```html
<body class="intro-on">
  <div class="intro" id="intro" aria-hidden="true">…today's markup…</div>

  <svg class="sprite" aria-hidden="true"><defs> <symbol id="i-…"> … </defs></svg>

  <header class="titlebar" data-tauri-drag-region>
    <div class="brand" data-tauri-drag-region>
      <svg class="fish" viewBox="0 0 12 10" aria-hidden="true"><!-- static rects from the fish SPRITE, class="b" / "e" --></svg>
      <span>aura<b>.txt</b><sup>™</sup></span>
    </div>
    <button type="button" class="update-chip" id="updateBtn" hidden></button>   <!-- icon via CSS ::before -->
  </header>

  <div class="island" id="island" data-tone="off">   <!-- no-drag: its tooltip and button must work (§1.5) -->
    <span class="isl-dot" aria-hidden="true"></span>
    <span class="isl-text" id="status" role="status" aria-live="polite">Нажмите на сферу, чтобы включить</span>
    <span class="isl-count" id="statusCount" aria-hidden="true" hidden></span>
    <button type="button" class="isl-act" id="statusAct" hidden></button>
  </div>

  <main class="world hero" id="world">
    <div class="pages" id="pages">
      <h2 class="page-title" id="pageTitle">Голос</h2>          <!-- hidden on «Голос» by CSS -->
      <section class="page page-voice" data-page="voice" aria-label="Голос"> …§1.2.1… </section>
      <div class="page" data-page="effects" hidden> …today's content + §1.10… </div>
      <div class="page" data-page="ai" hidden> …today's… </div>
      <div class="page" data-page="party" hidden> …today's… </div>
      <div class="page" data-page="sounds" hidden> …today's… </div>
      <div class="page" data-page="files" hidden> …today's… </div>
      <div class="page" data-page="setup" hidden> …today's… </div>
    </div>
  </main>

  <nav class="sf-bar" id="bar" aria-label="Aura"> …§1.2.2… </nav>

  <div class="orb-host" id="orbHost" aria-hidden="true"><canvas id="orb"></canvas></div>
  <div class="puck-hint" id="puckHint" aria-hidden="true"><svg class="i"><use href="#i-power"/></svg></div>

  <div class="scrim" id="scrim" hidden></div>
  <section class="sheet" id="fine" role="dialog" aria-modal="false" aria-labelledby="fineTitle" hidden> …§1.2.3… </section>

  <script src="engine.js"></script> <script src="coach.js"></script> <script src="party-rtc.js"></script>
  <script src="party-cable.js"></script> <script src="sfera/orb.js"></script> <script src="sfera/view.js"></script>
  <script src="app.js"></script>
</body>
```

The `.drag` div and the `.backdrop` blobs are gone (the titlebar and the room light replace them).

#### 1.2.1 «Голос» page

```html
<section class="page page-voice" data-page="voice" aria-label="Голос">
  <header class="v-head">
    <h1 class="v-name" id="presetTitle">Подкаст</h1>
    <div class="v-line">
      <p class="v-sub" id="presetSub">Близко и естественно</p>
      <div class="coach" id="coach" role="status" aria-live="polite" hidden>
        <svg class="i"><use href="#i-bulb"/></svg>
        <span class="coach-text" id="coachText"></span>
        <button type="button" class="link" id="coachAction" hidden></button>
        <button type="button" class="link quiet" id="coachNever">Больше не показывать</button>
        <button type="button" class="x" id="coachClose" aria-label="Скрыть подсказку"><svg class="i"><use href="#i-close"/></svg></button>
      </div>
      <button type="button" class="effect-chip" id="fxChip" hidden aria-label="Снять эффект голоса"></button>
    </div>
  </header>

  <div class="stage" id="stage">
    <div class="meter-col" id="mLeft">
      <div class="vmeter" title="Громкость микрофона на входе, дБ"><span class="vm-val" id="mInDb">—</span><div class="vm-bw"><div class="vm-bar"><i id="mIn"></i></div></div><span class="vm-lab">Вход</span></div>
      <div class="vmeter gr" title="Насколько сжимаются громкие места, дБ"><span class="vm-val" id="mGrDb">—</span><div class="vm-bw"><div class="vm-bar"><i id="mGr"></i></div></div><span class="vm-lab">Сжатие</span></div>
    </div>
    <svg class="ring" id="ring" aria-hidden="true">
      <defs><linearGradient id="ringGrad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" class="rg0"/><stop offset="1" class="rg1"/></linearGradient></defs>
      <g id="ticks"></g><path class="track" id="ringTrack"/><path class="fill" id="ringFill"/><path class="prog" id="ringProg"/><circle class="knob" id="ringKnob" r="8"/>
    </svg>
    <div class="ring-slider" id="enhance" role="slider" tabindex="0" aria-label="Улучшить голос"
         aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="Выключено"
         title="Потяните ручку по кругу или крутите колесо над кольцом: голос плотнее, теплее и без резкости, ближе к 100 — ещё и звонче"></div>
    <div class="knob-tip" id="knobTip" aria-hidden="true"></div>
    <button type="button" class="orb-hit" id="power" aria-pressed="false" aria-label="Включить обработку голоса"></button>
    <div class="power-hint" id="powerHint" aria-hidden="true"><svg class="i"><use href="#i-power"/></svg><span id="powerHintLab">Включить</span></div>
    <div class="readout"><b id="enhanceVal">Выкл</b><span>Улучшить голос</span></div>
    <div class="moons" id="presets" role="radiogroup" aria-label="Готовый звук"></div>
    <div class="meter-col" id="mRight">
      <div class="vmeter" title="Громкость, которую слышат другие, дБ"><span class="vm-val" id="mOutDb">—</span><div class="vm-bw"><div class="vm-bar"><i id="mOut"></i></div></div><span class="vm-lab">Выход</span></div>
      <div class="vmeter lufs" title="Средняя громкость за последние секунды, LUFS. Треугольник — цель для звонков, −18"><span class="vm-val" id="mLufsDb">—</span><div class="vm-bw"><div class="vm-bar"><i id="mLufs"></i></div><s class="vm-mark"></s></div><span class="vm-lab">Громкость</span></div>
    </div>
  </div>

  <div class="steps" id="guide" hidden>
    <ol aria-label="Три шага до хорошего звука">
      <li id="guide1"><b>Встройте aura.txt в микрофон</b><span>тогда её услышат все программы</span><button type="button" class="link" id="guideGo">Встроить</button></li>
      <li id="guide2"><b>Включите сферу и нажмите «Автонастройка»</b><span>11 секунд, и звук подстроится под вас</span></li>
      <li id="guide3"><b>Выберите готовый звук</b><span>одну из лун вокруг сферы</span></li>
    </ol>
    <button type="button" class="x" id="guideClose" aria-label="Скрыть подсказку"><svg class="i"><use href="#i-close"/></svg></button>
  </div>

  <div class="verdict" id="verdict" hidden>
    <span class="vd-ico" aria-hidden="true"><svg class="i"><use href="#i-wand"/></svg></span>
    <div class="vd-text"><b>Собрал звук «Под вас»</b><span id="verdictText"></span></div>
    <span class="vd-hint" id="verdictHint" title="Громкость уравнена, сравнивается сам звук">Играет ваша запись. Удерживайте «Оригинал», чтобы сравнить</span>
    <button type="button" class="x" id="verdictClose" aria-label="Скрыть итог"><svg class="i"><use href="#i-close"/></svg></button>
  </div>

  <div class="actions">
    <button type="button" class="pill hold" id="compare" disabled title="Удерживайте, чтобы услышать необработанный микрофон"><svg class="i"><use href="#i-compare"/></svg><span class="pill-lab">Оригинал<small>удерживайте</small></span></button>
    <button type="button" class="pill" id="sample" disabled title="Записывает 6 секунд голоса и крутит их по кругу, пока вы настраиваете звук"><svg class="i"><use href="#i-record"/></svg><span class="pill-lab">Записать пробу</span></button>
    <button type="button" class="pill" id="tune" disabled title="11 секунд: слушает комнату и ваш голос, собирает звук под него и даёт сравнить «было» и «стало» на вашей же записи"><svg class="i"><use href="#i-wand"/></svg><span class="pill-lab">Автонастройка</span></button>
    <button type="button" class="pill ghost" id="fineOpen" aria-haspopup="dialog" aria-controls="fine"><svg class="i"><use href="#i-tune"/></svg><span class="pill-lab">Тонкая настройка</span></button>
  </div>
</section>
```

The page does not scroll. Grid rows: `auto` (head) / `minmax(0, 1fr)` (stage) / `auto` (steps) / `auto` (verdict) /
`auto` (actions). While the verdict is shown the steps strip is hidden (only one strip at a time, so the stage
never drops under its minimum at 940×700); that rule lives in `renderGuide()` (§1.4.12), not in the view.

`#presets` holds only the eight `.moon` buttons, nothing else: the shared arrow-key handler (l. 2183) walks its
children and calls `next.click()`. The orbit line, the spark and any other decoration are siblings inside `#stage`
(for example `<svg class="orbit" aria-hidden="true">` and `<i class="spark" aria-hidden="true">`), never children
of `#presets`.

#### 1.2.2 Bottom bar

```html
<nav class="sf-bar" id="bar" aria-label="Aura">
  <div class="nest">
    <button type="button" class="puck" id="puck" aria-label="Включить обработку голоса" title="Включить обработку · Ctrl+Shift+F9"></button>
    <button type="button" class="effect-chip mini" id="fxChipMini" hidden aria-label="Снять эффект голоса"></button>
  </div>
  <div class="dock">
    <span class="dock-glow" id="dockGlow" aria-hidden="true"></span>
    <div class="tabs" id="tabs" role="tablist" aria-label="Разделы">
      <button type="button" class="tab" role="tab" data-tab="voice"><svg class="i"><use href="#i-mic"/></svg><span>Голос</span></button>
      <button type="button" class="tab" role="tab" data-tab="effects"><svg class="i"><use href="#i-sparkle"/></svg><span>Эффекты</span></button>
      <button type="button" class="tab" role="tab" data-tab="ai"><svg class="i"><use href="#i-ai"/></svg><span>ИИ-голоса</span></button>
      <button type="button" class="tab" role="tab" data-tab="party" hidden><svg class="i"><use href="#i-party"/></svg><span>Пати</span></button>
      <button type="button" class="tab" role="tab" data-tab="sounds"><svg class="i"><use href="#i-pads"/></svg><span>Звуки</span></button>
      <button type="button" class="tab" role="tab" data-tab="files"><svg class="i"><use href="#i-wave"/></svg><span>Записи</span></button>
      <button type="button" class="tab" role="tab" data-tab="setup"><svg class="i"><use href="#i-settings"/></svg><span>Настройки</span></button>
    </div>
  </div>
  <div class="quick">
    <label class="qt mute" id="qMute">
      <input type="checkbox" id="mute" role="switch" class="qt-input">
      <span class="qt-well" aria-hidden="true"><svg class="i"><use href="#i-mic-off"/></svg></span>
      <span class="qt-lab" aria-hidden="true"><span class="off">Заглушить</span><span class="on">Заглушён</span></span>
      <span class="vh"><b>Заглушить микрофон</b><small>Тишина для всех программ<span id="muteKey"></span></small></span>
    </label>
    <label class="qt mon" id="qMon">
      <input type="checkbox" id="monitor" role="switch" class="qt-input">
      <span class="qt-well" aria-hidden="true"><svg class="i"><use href="#i-headphones"/></svg></span>
      <span class="qt-lab" aria-hidden="true"><span class="off">Слышать себя</span><span class="on">Слышу себя</span></span>
      <span class="vh"><b>Слышать себя</b><small>Только в наушниках, иначе будет эхо</small></span>
    </label>
  </div>
</nav>
```

- The tab list keeps id `tabs`, class `tabs`, and holds only the seven tab buttons (the glow is a sibling): `showTab`
  and the keyboard handler iterate its children.
- The wells are real checkboxes. Their look comes from `:has(.qt-input:checked:not(:disabled))` (pressed: red
  «Заглушён», blue «Слышу себя») and `:has(.qt-input:disabled)` (dimmed), so every path that sets `#mute.checked`
  without a `change` event (hotkey, tray, hub) is shown correctly with no JS. The `:not(:disabled)` matters: boot
  disables `#mute` until the module is known, while a saved `mute: true` leaves it checked, and that must not look
  muted (it matches `muteOn() = state.mute && sys.installed`).
  `.vh` is the usual visually-hidden class: the `<b>`/`<small>` stay for the hub and for the accessible name;
  `.qt-lab` is aria-hidden so the name does not change when it is pressed. Focus ring: `.qt:has(:focus-visible)`.
- Titles (set by app.js): mute well «Тишина для всех программ · {клавиша}», or, while `#mute.disabled`, «Нужен модуль
  в микрофоне: встройте его на вкладке «Настройки».»; monitor well «Ваш голос в наушниках. Только в наушниках,
  иначе будет эхо». The mute title comes from one helper `renderMuteTitle()`, called from `renderHotkeys`, from boot
  right after `$('#mute').disabled = true`, and from `pollSystem`'s installed-changed branch (l. 338) right after
  `$('#mute').disabled = !sys.installed` (that branch also calls `renderMute()`).

#### 1.2.3 «Тонкая настройка» panel

```html
<section class="sheet" id="fine" role="dialog" aria-modal="false" aria-labelledby="fineTitle" hidden>
  <header class="sheet-head">
    <div><h2 id="fineTitle">Тонкая настройка</h2><p>Любое движение частот переключает звук на «Свой».</p></div>
    <div class="sheet-tools">
      <button type="button" class="pill sm hold" id="compare2" disabled title="Удерживайте, чтобы услышать необработанный микрофон"><svg class="i"><use href="#i-compare"/></svg><span class="pill-lab">Оригинал<small>удерживайте</small></span></button>
      <button type="button" class="pill sm" id="sample2" disabled title="Записывает 6 секунд голоса и крутит их по кругу, пока вы настраиваете звук"><svg class="i"><use href="#i-record"/></svg><span class="pill-lab">Записать пробу</span></button>
    </div>
    <button type="button" class="x big" data-close aria-label="Закрыть" title="Закрыть · Esc"><svg class="i"><use href="#i-close"/></svg></button>
  </header>
  <div class="sheet-body">
    <div class="tune-switches">
      <label class="switch sw-card"><span><b>Привычный голос</b><small>Изнутри свой голос звучит ниже и теплее — так другие услышат вас таким, каким вы привыкли себя слышать</small></span><input type="checkbox" id="selfHear" role="switch"><i></i></label>
      <label class="switch sw-card"><span><b>Авто-уровень</b><small>Выравнивает громкость, вытягивает тихий микрофон</small></span><input type="checkbox" id="auto" role="switch"><i></i></label>
    </div>
    <div class="card eq" id="sliders"></div>          <!-- built by app.js exactly as today -->
    <div class="tune-foot">
      <button type="button" class="btn" id="matchRef" title="Выберите запись голоса, который вам нравится, — частоты подстроятся под него"><svg class="i"><use href="#i-file"/></svg>Как у образца…</button>
      <span class="grow"></span>
      <button type="button" class="btn quiet" id="presetSave"><svg class="i"><use href="#i-download"/></svg>Сохранить в файл…</button>
      <button type="button" class="btn quiet" id="presetLoad"><svg class="i"><use href="#i-upload"/></svg>Загрузить…</button>
    </div>
  </div>
</section>
```

The EQ inside `#sliders` keeps app.js's builder (§1.4.7): `.eq-head` (`#eqName`, `#eqValue`, `#eqHint`),
`.eq-tools` (`#eqTabs` with `data-bank` simple/freq/tone, `#eqReset`), `.eq-body` (curve SVG with `#eqFill`,
banks in DOM order simple, tone, freq, room, the spectrum canvas `.eq-spectrum`). CSS lays it out like the
concept: body grid `1fr 230px`, 236 px high (210 px below 780 px window height); left the current bank and, on
«Частоты», the live spectrum; right the «Комната и микрофон» bank. The real `<input type="range">` stays the
control everywhere.

- **One top row** (segmented · hint · «Сбросить частоты») without a markup change:
  `#sliders { display: grid; grid-template-columns: auto minmax(0, 1fr) auto }`, `.eq-tools { display: contents }`,
  `#eqTabs { grid-area: 1 / 1 }`, `.eq-head { grid-area: 1 / 2; display: flex; align-items: baseline; gap: 8px;
  min-width: 0 }` (name, value and hint on one line, the hint ellipsed), `#eqReset { grid-area: 1 / 3 }`,
  `.eq-body { grid-area: 2 / 1 / 3 / -1 }`. `.eq-head` itself is not `display: contents`: its three parts must stay
  in one cell with one ellipsis. When `#eqReset` is `hidden` its column collapses to 0.
- **Which banks get a curve.** Only the dB banks: «Бас и верх» (simple) and «Частоты» (freq). The amount banks
  «Обработка» (tone) and «Комната и микрофон» (room) have no curve: their sliders are unrelated amounts (the concept
  says so too). `drawEq()` leaves their path pair empty (§1.4.7).
- **dB banks** (±12): faders look like the concept's `.fader .fk` (thin track, white 18 px knob with a hue glow).
  Behind them, from `drawEq()`: a dashed «0 дБ» line with the label «0 дБ» at its left end (drawn over the curve with a halo of the card colour), and two faint grid
  lines at +6 and −6 dB (concept `.eq-curve .zero`, `.grid`, `text`).
- **Amount banks** (0–100: Обработка, Комната): faders look like the concept's `.fader.amt`, a bar filled from the
  bottom with the `--p` that `fill()` already sets. **«Тон» in «Обработка» is −12…+12**: its bar fills from the
  middle, up for positive and down for negative (concept: `bottom = min(p, 50 %)`, `height = |p − 50 %|`, at least
  1.5 % so 0 shows a sliver). The builder marks it with class `mid` on its `.band` (any `PARAMS` entry with
  `min < 0` and neither `eq` nor `tone` set — today only `pitch`; note that `p.tone` means the «Бас и верх» bank,
  not the «Обработка» bank whose `data-bank` is `tone`); CSS draws the fill as a gradient between `min(var(--p), 50%)` and
  `max(var(--p), 50%)`.

### 1.3 The view contract (`window.AuraView`)

`app.js` never touches the new visual elements directly; it calls this object. `view.js` implements it for
«Сфера». A future second layout implements the same object with its own markup and CSS; app.js and the shared
form markup (pages 2–7, the panel's controls) stay as they are. Everything that is a form control with logic
(switches, selects, ranges, buttons with ids) stays wired in app.js by id, in either layout.

```js
AuraView.init({ calm, onEnhance, onSheetOpened })
                                          // calm(): true when motion must be cut (media query OR :root[data-reduced-motion])
                                          // onEnhance(v): the ring moved to an integer 0..100 (drag, wheel, keys)
                                          // onSheetOpened(name): the sheet has finished opening (app.js: queueEq)
AuraView.status({ text, tone, count, act, big })
     // text: full string; rendered as <b>head</b><span class="sep"> · </span>tail when it contains « · »,
     //       otherwise as one plain run. Built with text nodes, never innerHTML (file names and errors pass through).
     // tone: 'live' | 'info' | 'off' | 'warn' | 'error' | 'muted' | 'rec' | 'tune'
     //       ('info' = grey dot, no ping: the default for plain flashes, §1.4.3)
     // count: number shown in the bubble (#statusCount) or null; act: { label, run, prime } or null; big: wide tune mode
     // Idempotent: called with the same text and tone it touches no text node and plays no swap animation (listen()
     // calls it every 50 ms, pollSystem every 2 s). A changed count only rewrites the bubble; a changed act or big
     // only updates the button / the class. The text swap animation runs only when text or tone changed.
AuraView.power({ on, starting, error, muted })   // orb mode, #power/#puck labels+titles, hints, html.off/.err/.muted
AuraView.route(tab)                               // html[data-route], orb flight stage↔nest, dock glow, nest open/closed
AuraView.moons(list, checkedId)                   // list: [{ id, name, hue, desc, locked }] in display order; builds or updates
                                                  // the .moon buttons inside #presets (data-id, role=radio, aria-checked, roving tabindex)
AuraView.preset({ id, name, hue }, { spark })     // orb hue target, room light --hue; spark: fly a spark from the moon to the orb
                                                  // (true only for a pointer click on a moon, §1.4.6)
AuraView.enhance(v)                               // ring fill, knob, ticks, knob tip, #enhanceVal, aria-valuenow/-text, orb halo
AuraView.meter(name, frac, label)                 // name: 'in' | 'out' | 'gr' | 'lufs'; frac 0..1; label already formatted,
                                                  // or null = keep the label shown now (app.js never reads the view's DOM)
AuraView.frame(now, { level, energy, hue, bands, raw })   // called every tick of app.js's frame loop; the view decides
                                                  // whether to redraw (60 fps on the stage, 30 fps in the nest, nothing when settled)
AuraView.progress(kind, p)                        // inner progress ring: 'rec' (red) | 'tune' (white) | null; p 0..1 (1 + kind 'tune' = pulse)
AuraView.compare(held)                            // orb desaturates while «Оригинал» is held
AuraView.verdict(v)                               // v: { text, playing } or null; only draws — when it shows and
                                                  // hides is app.js's (showVerdict / hideVerdict, §1.4.9)
AuraView.openSheet(name) / closeSheets() / isOpen(name)  // 'fine'
AuraView.attention({ setup, party })              // amber dot on «Настройки», green dot on «Пати»
AuraView.birth()                                  // «Рождение сферы» (§1.12); no-op when calm() or route ≠ voice
AuraView.visible(on)                              // the window was shown / hidden (from setWindowVisible): toggles
                                                  // html.asleep, which pauses every CSS animation, and stops the
                                                  // view's own JS motion (birth sweep, spark, moon enter)
AuraView.safeArea()                               // { top, bottom }: the viewport band not covered by the titlebar +
                                                  // island (top ≈ 52) and the dock (bottom = innerHeight − --sf-above-bar);
                                                  // used by openPage('keys') and openPadMenu
```

The view also owns, without callbacks: hover hints on `#power`/`#puck`, ring drag/wheel/keys (it calls
`onEnhance`), dock glow position, sheet open/close (✕, Esc, scrim), relayout (a `ResizeObserver` on `#stage`,
§1.7), the island's max width (§1.5).

### 1.4 app.js changes, function by function

Line numbers are at `68f13c8`.

1. **Flags (top).** Add `const calm = () => REDUCED_MOTION || document.documentElement.hasAttribute('data-reduced-motion');`
   and switch **every** motion use of `REDUCED_MOTION` to `calm()`, so core.txt's «less motion» takes effect too:
   `renderPreset` (l. 827), `renderSliders` (l. 1025), `renderPads` (l. 1424), the guide collapse (l. 1993),
   `openPage` (l. 2173: delete its local `const calm = …`, which would shadow the function), the intro (l. 4020).
   The `rot` line in `frame` (l. 3910) goes with the orb drawing (item 18). After the change `REDUCED_MOTION` is read
   only inside `calm()`.
   Call `AuraView.init({ calm, onEnhance: setEnhance, onSheetOpened: queueEq })` and
   `AuraView.visible(windowVisible)` before the first render.

2. **Presets data (l. 52).** Add `desc` to every `PRESETS` entry: `auto` «Собран по вашему голосу», `studio`
   «Близко и естественно», `radio` «Как диктор на радио», `crystal` «Пробивается сквозь игру и музыку», `velvet`
   «Глубоко и мягко, для ночного эфира», `cinema` «Большой голос, как в трейлере», `whisper` «Почти без обработки —
   просто чисто», `custom` «Собран вашими руками». Add `const MOON_ORDER = ['studio', 'radio', 'crystal', 'velvet',
   'cinema', 'whisper', 'custom', 'auto'];` («Под вас» last, as in the concept). The `PRESETS` object order (tray
   menu, hub choice) does not change.

3. **Status (l. 444–486).** `setStatus(text, kind = false, opts = {})`:
   - keeps `statusHold`/`flashTimer` behaviour; stores `statusKind = kind` (replaces the `statusEl.classList`
     reads: `renderPower` l. 792 uses it);
   - tone = `opts.tone` || (`kind === true` ? 'error' : `kind === 'warn'` ? 'warn' : 'info'). Plain flashes are
     therefore 'info' (grey dot, no ping); only `liveStatus()` produces 'live', 'off' and 'muted', always with an
     explicit `opts.tone` from the §1.5 table;
   - calls `AuraView.status({ text, tone, count: opts.count ?? null, act: opts.act || null, big: !!opts.big })`;
     the `title` of `#status` is the full text (the island truncates, §1.5).
   - `flash(text, kind, ms, opts)` passes `opts` through.
   - `liveStatus()` becomes the priority list in §1.5 (it is still the only place that computes the resting text).

4. **Power (l. 497–536, 781–795).** Add `let powerError = ''`. In `setPower`: on a start attempt call
   `AuraView.power({ on: false, starting: true, … })` with the «Запускаю…» status; in `catch` set `powerError` to
   the red text it already builds; clear it on a successful start and on `setPower(false)`. `renderPower()`:
   toggles `body.on` as today, sets `disabled = !on` on `#compare`, `#compare2`, `#compareFit`, `#sample`,
   `#sample2`, `#tune`, calls `AuraView.power({ on, starting: false, error: !!powerError && !on, muted: muteOn() })`
   (where `muteOn() = !!state.mute && sys.installed`), then always `liveStatus()` (the error case is now inside it).
   `#power` and `#puck` both get `click → powerError ? setPower(true) : setPower(!engine.running)`. Labels and
   titles of both are set by the view: off «Включить обработку голоса» / «Включить обработку · {клавиша}», on
   «Выключить обработку голоса» / «Выключить обработку · {клавиша}», error «Повторить» / «Повторить: снова открыть
   микрофон». The hotkey comes from `state.hotkeys.power` (pass it in `power()` as `key`).

5. **Hub and mute (l. 698–720, 1060–1070, 4084–4089).** Add `renderMute()` = `AuraView.power(...)` + `liveStatus()`
   unless `statusHold` is running. Call it from the switch loop's `change` for `mute`, from `applyHubSetting('mute')`
   and from the `onCommand('mute')` branch. `monitor` turned on by the user's own click also flashes
   `flash('Слышите себя · только в наушниках, иначе будет эхо', false, 3500)` (not from the hub). `pollSystem`'s
   installed-changed branch calls `renderMuteTitle()` and `renderMute()` (§1.2.2).
   `applyHubTheme` keeps what it does (sets `--accent*` and `data-reduced-motion`; the new CSS derives `--sf-act` from
   `--accent`, §1.14) and adds one thing: with a family accent it also sets `--sf-act-ink` to whichever of `#0B1622`
   and `#ffffff` has the higher WCAG contrast ratio against that accent (relative luminance from the hex), and
   removes it with the accent. Reason: a dark family accent with the fixed dark ink would fail contrast on filled
   buttons. The view needs no call for this: it reads these variables from CSS.

6. **Presets → moons (l. 797–856, 2183–2193).**
   - Remove the button-building loop; `renderPreset()` calls `AuraView.moons(MOON_ORDER.map(id => ({ id, name,
     hue, desc, locked: id === 'auto' && !state.autoPreset })), state.preset)`, sets `#presetTitle` (with today's
     3 px fade), `#presetSub` = `desc`, `--hue` on the root, and `AuraView.preset(p, { spark })` where `spark` is
     true only when the change came from a pointer click on a moon.
   - One delegated `click` on `#presets`: `const m = e.target.closest('.moon')`; locked «Под вас» → `startAutoMoon()`;
     else `selectPreset(m.dataset.id)` with `spark = e.detail > 0`. The arrow handler's `next.click()` and
     Enter/Space produce `detail === 0`, so keyboard selection is quiet (no spark, no orb kick; the hue glide and the
     280 ms band glide are the value change itself). Pass the flag through a module variable set around the
     `selectPreset` call, not through `selectPreset`'s signature (tray and hub call it too).
   - `startAutoMoon()`: if `!engine.running` → `flash('Сначала включите сферу · автонастройка слушает микрофон',
     'warn', 5000, { act: { label: 'Включить', run: () => setPower(true), prime: true } })`; else if not already
     tuning/recording → `tuneBtn.click()`.
   - `selectPreset('auto')` without `autoPreset` keeps today's flash «Нажмите «Автонастройка» — она соберёт звук
     под ваш голос» (tray and hub go through it; they must never start a measurement).
   - The shared keyboard handler (l. 2183) skips hidden and `.locked` children, so arrows never land on the hidden
     «Пати» tab or start a measurement by landing on the locked moon.
   - Moon tooltip: locked «Запустить автонастройку: 11 секунд, и звук соберётся под ваш голос», otherwise `desc`.
   - When `state.autoPreset` appears (end of auto-setup) the view plays the concept's `unlock` animation on that moon.

7. **EQ (l. 863–1040).** Logic unchanged; small builder and drawing changes for §1.2.3:
   - `eqShow(null)` adds class `idle` to `.eq-head` (CSS hides `#eqName`/`#eqValue` when idle, so only the hint
     shows, as in the concept); `eqShow(p)` removes it. The spectrum canvas stays.
   - Builder: the `.band` of a two-sided amount (`pitch`) gets class `mid`. For each dB bank (simple, freq) it also
     creates, before that bank's area/line pair, a `path.eq-grid` (the ±6 dB lines), a `path.eq-zero` (0 dB) and a
     `text.eq-zero-label` «0 дБ». Today's `eqBanks[i] = { el, inputs, area, line }` gains `{ db: true, grid, zero,
     label }` for those two; the pairs stay one per bank in DOM order simple, tone, freq, room.
   - `drawEq()`: a bank that is switched away **or is not a dB bank** gets empty `d` on its paths (so «Обработка»
     and «Комната и микрофон» never show a curve). For a visible dB bank it draws the curve as today, plus: 0 dB at
     `floor − 8 − 0.5 × (r.height − 16)` (the middle of the knob travel, same maths as the points), ±6 dB at the
     quarter positions, lines from the bank's left edge to its right edge, the label at the right end 5 px above
     the line.
   - The sheet's open motion is translate + opacity only (no scale), so `drawEq`'s measures, which are all relative
     to `.eq-body`, stay right even mid-motion. Opening the panel calls `renderSliders()` and `queueEq()`, and the
     view calls the `onSheetOpened` hook once the sheet's `transitionend` (or, when calm, the next frame) arrives;
     app.js passes `queueEq` there (`AuraView.init({ …, onSheetOpened: queueEq })`). The `ResizeObserver` on
     `.eq-body` stays and covers the first layout after `hidden` is removed.
   - `drawSpectrum`'s and `renderSliders`'s existing `!slidersEl.offsetParent` gates keep working: a closed sheet is
     `hidden`; an open one is `position: fixed`, which gives its descendants a non-null `offsetParent`.

8. **Compare (l. 1159–1188).** `HOLD_BTNS = [#compare, #compare2, #compareFit]`; the pointer/key/blur handlers are
   attached to each; `held` class goes on the pressed one; `holdCompare(on)` also calls `AuraView.compare(on)` and,
   unless tuning or recording, `setStatus('Оригинал · так звучит микрофон без обработки', false, { tone: 'tune' })`
   on press and `liveStatus()` on release (only if no flash is holding the line).

9. **Sample and auto-setup (l. 1238–1327, 2302–2440).**
   - `SAMPLE_BTNS = [#sample, #sample2]`. `renderSample()` writes labels into `.pill-lab` (never `textContent` of
     the button — it holds the icon): «Записать пробу» / «Запись… {s}» while recording / «Остановить пробу» while
     looping; classes `rec` (recording, red blinking dot icon) and `loop` (icon `#i-stop`); keeps `renderFit()`.
     When the loop ends and the verdict shown was `playing`, it calls `hideVerdict()`.
   - Recording: `recStartedAt = performance.now()`; the `recordSample` callback stores `s` and calls
     `setStatus('Говорите · идёт запись', false, { tone: 'rec', count: s })` and `renderSample()`.
   - `listen(seconds, [head, tail], tick)`: status `setStatus(`${head} · ${tail}`, false, { tone: 'tune', big: true,
     count })` with the seconds left in `count` (not appended to the text any more). Calls become
     `['Помолчите три секунды', 'слушаю комнату']` and `['Говорите как обычно', 'расскажите, что делали сегодня']`.
     «Собираю звук под ваш голос…» gets `{ tone: 'tune', big: true }`.
   - Add `let building = false`: true from «Собираю звук под ваш голос…» (after the `finally`, where `tuning` is
     already false) until the result flash or the «Не расслышал…» flash, reset in every way out. The tune click
     handler also returns early while `building`.
   - Progress: `tuneStartedAt` at the click; the frame loop calls `AuraView.progress('rec', (now − recStartedAt) /
     6000)` while `recording`, `AuraView.progress('tune', (now − tuneStartedAt) / 11400)` while `tuning`,
     `AuraView.progress('tune', 1)` while `building` (the pulse), else `AuraView.progress(null)`.
   - D3 «Отменить»: while `tuning`, `#tune .pill-lab` reads «Отменить» and a click sets `tuneAbort = true`;
     `listen()` leaves its loop when `tuneAbort`; `gone()` returns true when `tuneAbort`; the `finally` path then
     calls `liveStatus()` instead of the «Автонастройка прервалась…» flash. `tuneAbort` resets at every start. While
     `building` the pill reads «Автонастройка» again and clicks are ignored (nothing left to cancel).
   - A sample loop no longer makes «Автонастройка» a silent no-op. Today the handler returns on `engine.sampleMode`;
     instead, when a loop plays, it first stops it exactly as `#fitBtn`'s stop branch does (`engine.stopSample()`,
     `sampleRaw = sampleRendered = null`, `syncBypass()`, `pushSystem()`, `renderSample()`) and then goes on. It
     still returns early while `recording` (a take is being recorded) or when off. This also covers a second run
     while the verdict's take plays and the locked «Под вас» moon.
   - Verdict, owned by app.js: `let verdictOn = null` (`{ playing }` or null); `showVerdict(v)` sets it, calls
     `AuraView.verdict(v)` and `renderGuide()`; `hideVerdict()` clears it, calls `AuraView.verdict(null)` and
     `renderGuide()`, and clears the timer. It hides on: `#verdictClose`; the end of the loop it describes
     (`playing`, see `renderSample`); any preset change (`selectPreset`, an EQ move to «Свой»); `setPower(false)`; the
     start of a new auto-setup or a sample recording; and, when `playing` is false, 30 s after it appeared. A tab
     change does not hide it.
   - Result: `showVerdict({ text: told, playing })` in both branches. With the take playing:
     `flash('Готово · играет ваша запись с новым звуком', false, 8000)`; without: today's
     `flash(`Готово: ${told}`, false, 9000)`. Failure flashes unchanged («Автонастройка прервалась. Попробуйте ещё
     раз.», «Не расслышал голос. Попробуйте ещё раз, ближе к микрофону.»).
   - Dev log (only when `DATA`): `console.log('[dev] tune started')` once the listening really starts (after
     the 400 ms wait), and `[dev] sample started` when a recording starts, so shot runs can be timed (§4.4).

10. **Effects chip (l. 1846–1868).** `renderVoices()` sets both `#fxChip` and `#fxChipMini`: hidden when
    `state.fx === 'none'`, text «Эффект: {Имя}» on `#fxChip`, «{Имя}» on `#fxChipMini`, ✕ icon via CSS. Both click
    → `selectVoice('none')`. (Today's text «{Имя}  ✕» goes; the aria-label «Снять эффект голоса» stays.)

11. **Hotkeys (l. 1933–1944).** Also call `renderMuteTitle()` (§1.2.2) and pass the power key to the view.

12. **Guide (l. 1977–2011).** `#guide1/2/3` are now the `<li>`s (same `.done` toggles). The click that went to
    `#guide1` moves to `#guideGo` (`showTab('setup')`). Collapse animation kept (it animates the strip's height);
    it respects `calm()`. Hidden while the verdict is visible, and that rule lives in `renderGuide()` itself:
    `guide.hidden = state.onboarded || TEST || !!verdictOn`. `pollSystem` → `renderSystem` → `renderGuide` runs every
    2 s, so a rule anywhere else would be undone; `showVerdict`/`hideVerdict` call `renderGuide()`.

13. **Pages (l. 2144–2193).** `tabButtons = [...$('#tabs').children]` stays valid (the glow is outside).
    `showTab(name)` additionally: calls `AuraView.closeSheets()` and `AuraView.route(name)`; when `name === 'party'`
    clears the party dot (`AuraView.attention({ … party: false })`). `#pageTitle` keeps receiving the tab label.
    `openPage('keys')` (l. 2167): its 900 ms visibility check uses the visible band from `AuraView.safeArea()`
    instead of `0 … innerHeight` (`top = max(page.top, safe.top)`, `bottom = min(page.bottom, safe.bottom)`), so a
    section hidden behind the dock or under the island counts as not visible. `#keysTitle { scroll-margin-top }`
    grows from 12 px to 52 px (titlebar 30 px + island + gap), so `scrollIntoView` clears them.
    **Pad menu** (`openPadMenu`, l. 1463): clamp with `AuraView.safeArea()` instead of `12 … innerHeight − 12`
    (`top ≥ safe.top`, `top + height ≤ safe.bottom`; left/right stay `12 … innerWidth − 12`); CSS raises `.menu` to
    z-index 45 (§1.2), above the bar (30) and the island (41), below the scrim (50).

14. **Party request (l. 3309).** Extract the `request` branch into `partyRequest(p, jump)`; the `onParty`
    handler calls it with `jump = windowVisible`. It keeps the `partyPeople`/`renderPeople` update, the flash
    «{имя} хочет войти в пати» and the jump to «Пати» when `jump`, and sets the party dot when the «Пати» tab is
    not the current one after that.

15. **Module attention (l. 355–417).** `renderSystem()` already computes the attention boolean and the title; store
    them in `moduleAttention` / `moduleTitle`, call `AuraView.attention({ setup: moduleAttention, … })` (replaces the
    `attention` class toggle; the view adds the class) and use them in `liveStatus` (§1.5 row 7).

16. **Enhance (l. 3627–3641).** `const enhanceEl = $('#enhance')` is now the ring's `role=slider` div.
    `setEnhance(v)`: clamp/round, skip if equal, `state.enhance = v`, `renderEnhance()`, `applyAll()`, `save()`.
    `renderEnhance()` = `AuraView.enhance(state.enhance)` (which also writes `#enhanceVal`: «Выкл» at 0, else the
    number). The old `input` listener and `fill(enhanceInput)` go.

17. **Meters (l. 3720–3725, 3916–3939).** `setMeter([bar, text], frac, label)` → `AuraView.meter(name, frac, label)`
    (bars scale on Y). `meterEls` goes: app.js no longer reads the meters' DOM. Where `frame` passes
    `meterEls[x][1].textContent` today to keep the label between text ticks, it passes `null` (the view keeps the
    shown label). The off branch `else if (meterEls.in[1].textContent !== '—')` becomes an app.js flag
    `metersBlank`: set after writing «—» to all four, cleared when `m` is there again. Number format helper
    `num(x, digits = 0)`: rounds, real minus «−», decimal comma («−4,2»). Labels: in/out `dbLabel` → number only
    (`—` below −70); gr `num(gr, 1)`; lufs `num(lufs)` or «—» below −60. The «Сжатие» bar fills from the top (CSS
    `transform-origin: top`). The lufs mark sits at (−18 + 40) / 30 = 73.3 % of the bar.

18. **Frame loop (l. 3886–3988).** Loop, timing, `drawSpectrum`, level/energy/hue/bands maths and the meters stay.
    app.js's own orb drawing goes completely, because app.js loads after `orb.js` and would otherwise resize and
    repaint the same `#orb` canvas: delete `const cv = $('#orb')`, `const g = cv.getContext('2d')`,
    `cv.width = cv.height = 260 * DPR` (l. 3710–3713; keep `DPR` only if something else still uses it), `let rot`
    (l. 3718) and its update (l. 3910), the `settled`/`orbSettled` lines (l. 3912–3914, l. 3742) and `drawOrb()`
    (l. 3942–3988). Instead `AuraView.frame(now, { level, energy: starting/error ? 0 : energy, hue, bands, raw: held })`
    every tick, and the progress call of item 9. Settling moves into `orb.js` (§1.6).

19. **Intro (l. 3990–4021).** Unchanged except: `finish()` calls `AuraView.birth()` after removing `intro-on`, and
    the duration uses `calm()` (item 1).

19b. **Window shown/hidden (`setWindowVisible`, l. 3747).** After it stores `windowVisible`, it calls
    `AuraView.visible(visible)`. Reason: background throttling is off (the audio needs it), so CSS animations would
    keep the compositor busy in the tray. Today's UI has no never-ending animation; Сфера has a few (§1.11), and
    `html.asleep` pauses them all.

20. **Boot (l. 4024–4105).** In the fixture block, `state.pads = fixture.pads` becomes `if (fixture.pads) state.pads
    = fixture.pads` (a fixture without pads must not leave `state.pads` undefined; the new fixture states also carry
    pads, §4.1.3). After the fixture block, if `fixture.state` → `Object.assign(state, fixture.state)`,
    then, if the fixture names a `preset`, `selectPreset(state.preset)` (so `v`/`eq` follow it instead of whatever the
    dev profile holds), then `applyPartySwitch()`, `renderEnhance()`, `renderVoices()`, and `$('#mute').checked = state.mute`,
    `$('#monitor').checked = state.monitor`, `$('#auto').checked = state.auto`, `$('#selfHear').checked =
    state.selfHear`. `fixture.state` may hold only keys that this re-sync or the rest of boot renders: `on`,
    `preset`, `enhance`, `fx`, `onboarded`, `tuned`, `autoPreset`, `voiceF0`, `party`, `mute`, `monitor`, `auto`,
    `selfHear`, `eqTab`, `outputId` (any other key, e.g. `loud`, `dehum`, `humHz`, gains, would leave its control
    out of step; add it to this list together with its re-sync if a fixture ever needs it).
    If `fixture.theme` → `applyHubTheme(fixture.theme)` here, early, so the intro's end already sees it; and
    `startHubSettings()` (l. 758) skips its `bridge.hubTheme().then(applyHubTheme)` when `DATA` is set (in dev runs
    main.js never starts the hub, so `hubTheme` is `null` and `applyHubTheme(null)` would wipe the fixture's
    `data-reduced-motion` and accent). The last line of boot,
    `if (fixture?.status) setStatus(fixture.status, true)`, becomes `if (fixture?.status && !engine.running) {
    powerError = fixture.status; renderPower(); }` (so the worst case shows the error with «Повторить», through
    `liveStatus` row 1). `renderPreset()` and `renderEnhance()` must run before `AuraView.birth()` can fire.

21. **Dev only, gated by `DATA` (never true in a real run).** In `pollSystem` after reading the status:
    `if (fixture?.sys) sys = { ...sys, ...fixture.sys };` and `setWindowVisible(DATA ? true : sys.visible !== false)`.
    Reason: shot windows are never shown, so `sys.visible` is false, the frame loop stops after the first poll and
    the orb and meters freeze (visible in `before-voice-on.png`). With `--data` the page behaves like a visible
    window.

Renamed or new ids: `#presetSub`, `#statusCount`, `#statusAct`, `#island`, `#stage`, `#ring*`, `#ticks`,
`#knobTip`, `#powerHint`, `#powerHintLab`, `#puck`, `#puckHint`, `#orbHost`, `#dockGlow`, `#fxChipMini`,
`#guideGo`, `#verdict*`, `#fineOpen`, `#fine`, `#fineTitle`, `#scrim`, `#compare2`, `#sample2`, `#compareFit`,
`#qMute`, `#qMon`, `#mLeft`, `#mRight`. `#enhance` changes element type (range input → `role=slider` div).
`#guide1` changes element (button → li). Nothing else is renamed.

### 1.5 The island: every status

The island is the app's only status line. Resting text comes from `liveStatus()` in this order (first match
wins), each row passing its tone explicitly; transient texts come from `setStatus`/`flash` callers.

| # | Condition | Text | Tone | Action button |
|---|---|---|---|---|
| 1 | `!engine.running && powerError` | the start error (one of today's seven red texts) | error | «Повторить» (prime) → `setPower(true)` |
| 2 | `state.mute && sys.installed` | «Микрофон заглушён · вас не слышит ни одна программа» | muted | «Вернуть» → uncheck `#mute` and run the same path as the hub's mute |

The error comes first: it explains why the orb is in its «Повторить» state, and a mute stays visible on the red
«Заглушён» well and the orb's red rim.
| 3 | `!engine.running`, module installed | «Выключено · голос идёт без обработки» | off | «Включить» (prime) → `setPower(true)` |
| 3b | `!engine.running`, no module | «Нажмите на сферу, чтобы включить» | off | «Включить» (prime) |
| 4 | `engine.sampleMode` | «Играет проба · настраивайте звук — удерживайте «Оригинал», чтобы сравнить» | live | — |
| 5 | parked & `micLost()` | «В эфире · модуль работает, но микрофон не открывается этому окну» / «В эфире · микрофон не открывается этому окну» | warn | — |
| 6 | parked & `!sys.alive && !micWanted()` | «В эфире · модуль включится, как только микрофон возьмёт программа» | live | — |
| 7 | installed & `moduleAttention` | «{moduleTitle} · подробности в «Настройках»» (titles: «Windows пропускает модуль», «Модуль в микрофоне нужно обновить», «Windows отключила модуль», «Windows не запустила модуль») | warn | «Исправить» → `showTab('setup')` |
| 8 | installed | «В эфире · встроено в микрофон, {без задержки / задержка около N мс}» or «В эфире · жду ответа модуля…» | live | — |
| 9 | no module, no output device chosen (same test as `renderRoute`) | «Голос не уходит в программы · выберите «Выход в приложения»» | warn | «Выбрать» → `showTab('setup')`, then focus `#outputId` |
| 10 | no module | «В эфире · задержка около {N} мс» | live | — |

Transient statuses (text changes marked *):

| Source | Text | Tone / extras |
|---|---|---|
| `setPower` | «Запускаю…» | off; orb `starting` |
| sample recording* | «Говорите · идёт запись» | rec, count = seconds left (6…1) |
| auto-setup room* | «Помолчите три секунды · слушаю комнату» | tune, big, count 3…1 |
| auto-setup voice* | «Говорите как обычно · расскажите, что делали сегодня» | tune, big, count 8…1 |
| auto-setup build | «Собираю звук под ваш голос…» | tune, big |
| auto-setup done, take plays* | «Готово · играет ваша запись с новым звуком» (8 s) + verdict card | info |
| auto-setup done, no render | «Готово: {итог}» (9 s) + verdict card | info |
| auto-setup failures | «Автонастройка прервалась. Попробуйте ещё раз.» · «Не расслышал голос. Попробуйте ещё раз, ближе к микрофону.» | error (7 s) |
| «Оригинал» held* | «Оригинал · так звучит микрофон без обработки» | tune |
| monitor on (own click)* | «Слышите себя · только в наушниках, иначе будет эхо» (3.5 s) | info |
| locked «Под вас» while off* | «Сначала включите сферу · автонастройка слушает микрофон» (5 s) | warn, «Включить» (prime) |
| every other `flash`/`setStatus` caller (presets, preset files, «Как у образца…», «Сначала включите сферу», sounds, catalogue, party, mic back from the tray, input change, `fixture.status`) | unchanged texts, inventory §3.4 | tone from `kind`: error / warn / info |

Island geometry and behaviour (concept `style.css` «Остров»): fixed top centre, black capsule with radius
`0 0 16px 16px`, min-height 30 px, full text in `title`.

- **Width.** The island is centred, so its room is limited by the wider of its two neighbours: on the left the
  brand plus the update chip, on the right the 140 px caption area. view.js measures the right edge of the
  titlebar's left content (brand + chip, a `ResizeObserver` on both) into `--sf-tb-left` (px), and CSS sets
  `max-width: min(540px, calc(100vw − 2 × max(var(--sf-tb-left), 148px) − 24px))` (12 px clear on each side).
  At 940 wide: about 540 px with no chip, about 330 px with the longest chip text.
- **Update chip at narrow widths.** Below 1100 px window width `#updateBtn` gets `max-width: 170px` with an
  ellipsis; app.js sets `updateBtn.title` to the same text whenever it sets the text (three places in
  `checkUpdate` and its click handler), so «Не скачалось — попробовать ещё раз» stays readable on hover.
- **Lines.** One line with an ellipsis for every tone except `error` and `warn`, which wrap to at most two lines
  (`-webkit-line-clamp: 2`); the island grows downwards. Long errors (the `setPower` catch, module errors, the
  worst fixture) then show most of their text, and the rest is in the tooltip.
- **Not a drag region.** The whole island is `no-drag` (and has no `data-tauri-drag-region`): in Electron a drag
  region receives no mouse events, so its `title` tooltip would never show and long errors could not be read.
  The titlebar on both sides of it stays the drag strip.
- `.big` (tune): a little taller, text 14 px. Dot colours: live `--sf-ok` with the ping ring, info and off grey (no
  ping), warn `--sf-warn`, error/muted `--sf-danger`, rec `--sf-danger` with a faster ping, tune white. Text swap
  animation 260 ms, only when the text or the tone changed (§1.3), none when calm. The count bubble is
  `aria-hidden` so the screen reader does not hear a countdown every second; `#status` is the live region and is
  not rewritten while its text is unchanged.

### 1.6 The orb

- One canvas `#orb` in the fixed `.orb-host` (`pointer-events: none`, `aria-hidden`). On «Голос» the host sits
  at the stage centre at size `S = round(2.5 R)` (R from §1.7); on every other page it flies into the nest at
  88 px. Flight: `transform: translate(x, y) scale(k)` with `transition: transform 680ms var(--sf-spring)`.
  Canvas resolution (the backing store; CSS size stays `S` or 88 px): `min(round(S × DPR), 720)` on the stage (set
  before take-off), `88 × DPR` in the nest (set 720 ms after landing). `DPR = min(devicePixelRatio, 2)`. The 720 px
  cap keeps the per-frame paint near today's 520² (260 × 2): uncapped, S = 512 at DPR 2 would be a 1024² canvas,
  about 4× today's cost; the orb is soft light, so the slight upscale does not show. No transition when calm or on
  resize (class `instant`).
- Drawing: port of the concept `drawOrb` layers 1–7 (halo from enhance and level; dormant dark glass when off
  or muted; three wobbling layers from 12 bands; hot core; glass rim; shine; red mute rim). Inputs: `level`,
  `energy`, `bands` and `hue` from app.js (already eased there); `enh` (from `enhance()`), `mute` (from `power()`),
  `raw` (from `compare()`), `hover` and `kick` are eased inside `orb.js` with the concept's rates. The concept's
  idle breathing and slow rotation stop when calm.
- Draw gating: on the stage at most one draw per frame; in the nest one draw per ≥ 32 ms; no draw at all once
  settled, with one last draw on settling, as today. Settled is a convergence test, not a "near zero" test, so a
  muted orb or a pointer resting on it can settle too: no meters (`!m`, as today), `energy < .003`,
  `level < .003`, `kick < .003`, `|mute − muteTarget| < .003`, `|hv − hoverTarget| < .003`,
  `|raw − rawTarget| < .003`, `|enh − enhTarget| < .003`, `|hueGap| < 0.2`, and no flight, birth or progress ring
  running. While on (meters present) it never settles, as today (the live layers move).
  Nothing draws while the window is hidden (app.js's loop is already stopped then, and `AuraView.visible(false)`
  stops the view's own loops).
- Hit targets: `#power` is a transparent round button over the orb body (`2 × 0.23 S`), `#puck` the 64 px nest
  button. Hover (pointer) on either: the orb dims (`hover`), the hint shows the power icon and «Выключить» /
  «Включить», or the retry icon and «Повторить» in the error state (`html.err`). Focus-visible ring on both.
- States: off → dark glass, no halo, room light off (`html.off`, `--lit: 0`); starting → off look + a short kick
  when it goes live; on → live layers; muted → dimmed + red rim (`html.muted`); error → off look, hint «Повторить»
  (`html.err`); «Оригинал» held → desaturated (`raw`); recording → red inner progress ring; auto-setup → white
  inner progress ring (`#ringProg`, radius 0.8 R, the same 300° gapped arc as the ring, filling clockwise from the left end of the gap so it never crosses the readout; `pathLength=100`, `stroke-dasharray: p 100`).

### 1.7 Stage geometry, ring, moons, meters

`layoutStage()` (view.js) runs from a `ResizeObserver` on `#stage` (which covers window resizes and every height
change of the rows around the stage: steps strip, verdict, coach line, effects chip, wrapping names; the view
cannot know about those otherwise), and on route to voice. It is coalesced to one run per frame.

```
w, h = stage.clientWidth, stage.clientHeight
R    = max(88, min((h − 140) / 2, w / 2 − 250, 205))
cx   = w / 2;  cy = R + 22 + max(0, (h − (2R + 140)) / 2)
Ro   = R + 70  (moon orbit);  mb = R > 150 ? 36 : 32 (moon ball);  S = round(2.5 R)
ring hit box: (cx − R − 24, cy − R − 24, 2R + 48, 2R + 48);  readout at (cx, cy + 0.86 R − 20)
meters: columns at cx ∓ min(Ro + 130, w / 2 − 70), vertically centred on cy, bar height clamp(0.95 R, 90, 190)
```

- **Ring** «Улучшить голос»: 300° arc from A0 = 210° clockwise; 51 ticks (every 2 units, major every 10 = longer);
  ticks up to the value are lit; fill with `ringGrad` in the hue; white knob r = 8 with a hue glow; knob tip with
  the value (or «Выкл») shown while hovering or dragging. Drag: only when the pointer is within `R − 30 … R + 34`
  of the centre; value from the angle; no jump across the gap (above 85 never to below 15 and back). Keys:
  arrows ±2, Shift+arrows ±10, PageUp/PageDown ±10, Home 0, End 100. Wheel: only over the ring or when the
  slider has focus; accumulate delta, one step of 2 per 100 px (line mode × 33, page mode × 400), reset after
  400 ms idle. Calls `onEnhance` only when the integer changes. The ring keeps its value and looks dimmer when
  the orb is off (it still works: «Улучшить голос» is saved and applies on the next start).
- **Moons**: 8 buttons in `MOON_ORDER`, moon `i` (0…7) centred at
  `x = cx + Ro · cos a`, `y = cy + Ro · sin a`, with `a = 200° − i · 220° / 7` (screen coordinates, y grows
  down: moon 0 sits left of the orb a little above its centre, the row runs under the orb, moon 7 «Под вас» sits
  right, a little above the centre; this is the concept's formula). Each: ball (hue-tinted glass, `--h` set with
  `setProperty`), name under it. Checked: ball lit in its hue with
  a ring. Locked «Под вас»: dashed ball with the wand icon and a second line «настроить» in the action colour.
  Roving tabindex (checked moon is the tab stop). Enter animation when the voice page shows: from the centre
  (`--cx/--cy`) to place, 640 ms spring, staggered 26 ms per moon; when calm, no motion. Spark (concept
  `spark()`, only for a pointer click, §1.4.6): a small hue dot flies from the clicked moon to the orb in 420 ms,
  then the orb gets a kick. The spark element lives outside `#presets` (§1.2.1).
- **Meters**: four vertical LED ladders, value on top, label below; bars in the hue; «Сжатие» white, from the
  top; «Громкость» with the −18 triangle mark. All «—» and empty while off. The LED mask (repeating 3 px lit /
  2 px gap) goes on the fixed `.vm-bar`, not on the `<i>` inside it: the `<i>` is scaled with `scaleY`, and a mask
  on it would stretch with the value.

### 1.8 Dock, nest, wells

- `.sf-bar` (§1.2: not `.bar`): fixed, centred, `bottom: 14px`, height 64 px (`--sf-bar-h`), three groups with 10 px gaps: nest,
  dock, quick. Dock and quick are glass capsules (`backdrop-filter: blur(20px) saturate(1.4)` only here, never a
  full-window filter); with `prefers-reduced-transparency` they become solid #2a2a2e.
- Tabs: 76 × 52, icon 21 px over a 12 px label; selected tab is white with the glow under it (`#dockGlow`,
  translated to the tab's `offsetLeft`, 460 ms spring). Party tab hidden unless enabled; the glow is recomputed
  on show/hide of a tab and on resize.
- Dots: `.tab.attention::after` amber (module needs action), `.tab.ping::after` green (party request).
- Nest: width 0 on «Голос» (the orb is on the stage), 64 px elsewhere (560 ms spring, opens 120 ms after the
  route change so the orb lands in an open nest). `#fxChipMini` sits above the nest on other pages when an
  effect is on.
- Wells (92 × 52): round 34 px well with the icon over a label. Mute checked and enabled: red well, label
  «Заглушён»; monitor checked and enabled: action-colour well, label «Слышу себя»; disabled: 40 % opacity, no
  hover, never the pressed look (§1.2.2).

### 1.9 Panels (sheets)

- `.sheet`: fixed, centred horizontally, `bottom: var(--sf-above-bar)`, width `min(940px, 100% − 40px)`,
  `max-height: calc(100% − 38px − var(--sf-above-bar))`, solid `--sf-sheet` (#27272b), radius 8, body scrolls.
- Open (`openSheet('fine')`): remove `hidden` from scrim and sheet, next frame add `.open` (scrim fades to
  `rgb(0 0 0 / .45)` in 250 ms; sheet rises 24 px and fades, 460 ms ease-out: translate and opacity only, never a
  scale, §1.4.7); `html.panel-open` lifts the bar above the scrim; focus moves to the sheet title (tabindex −1) or
  the first control; app.js runs `queueEq()` at once and again from `onSheetOpened` when the sheet's
  `transitionend` arrives.
- Close: ✕ (`[data-close]`), Esc (unless a hotkey capture is active), scrim click, or any `showTab`. Remove
  `.open`, then set `hidden` after 220 ms; focus returns to `#fineOpen`. `aria-modal="false"` because the dock
  stays usable.
- The panel works with the orb off (the EQ and switches save and apply on the next start); its «Оригинал» and
  «Записать пробу» are disabled while off, like the ones under the orb.

### 1.10 Pages 2–7 in the frame

- **Each page scrolls on its own, as today** (`.page { overflow-y: auto }` now): one shared scroller would carry
  one scroll position across all tabs. `.pages` is the fixed frame (`position: fixed; inset: 0`), a flex column
  with `padding-top: 30px` (titlebar) that does not scroll itself: `#pageTitle` on top (`flex: none`), then the
  visible `.page` (`flex: 1; min-height: 0; overflow-y: auto`). Each page has `padding-bottom:
  calc(var(--sf-above-bar) + 36px)` so its last control can scroll clear of the dock, and a mask with two fades:
  at the top edge (transparent → opaque over the first 16 px, so content that scrolls up does not end in a hard
  cut under the title, the island and the brand) and at the bottom edge (concept: opaque until `100% − 128px`,
  transparent at `100% − 52px`, so content passes softly behind the dock). «Голос» does not scroll
  (`overflow: hidden`, no mask).
- Content column: `width: min(920px, 100% − 72px)`, centred, made with the page's own inline padding
  (`padding-inline: max(36px, calc((100% − 920px) / 2))`), not with a wrapper, so every section stays a direct
  child of its `.page` (`openPage('keys')` measures `title.parentElement`). `#pageTitle` (h2.page-title): concept
  `.p-head h1` style, 38 px display font (34 px below 780 px height), same inline padding, hidden on «Голос».
- First piece: today's markup of each page is moved as is and restyled just enough to sit in the new frame and
  use the D1 colours (cards, switches, selects, sliders, pills, links, footnotes). No new texts on these pages
  except the one forced change below.
- Forced change on «Эффекты»: the global «Оригинал» pill is gone from this page, so the fitting card gets its own
  hold button `#compareFit` (same markup as `#compare`, `pill hold`) before «Примерить», and the active fitting text
  in `renderFit()` becomes the concept's «Играет ваша запись. Нажимайте голоса — она сразу зазвучит по-новому.
  «Оригинал» возвращает ваш настоящий голос, пока его держите.»
- Page change: the new page fades in and rises 12 px (300 ms ease-out, 120 ms delay so the orb flight leads);
  the old page is hidden at once (pages keep using `hidden`). `openPage('keys')` scrolls inside the «Настройки»
  page as today, with `#keysTitle { scroll-margin-top: 52px }` and the `AuraView.safeArea()` check (§1.4.13).
- **Pad menu** (popover at the cursor on «Звуки»): z-index 45 and clamped to `AuraView.safeArea()` (§1.4.13), so
  it never opens under the titlebar, the island or the dock.
- Background per page: on «Голос» the room light is centred on the orb (`--lx: 50%; --ly: 46%`), elsewhere it
  slides to the nest (`--lx: 24%; --ly: 100%; --lit: .55`).

### 1.11 Motion system

| What | Curve | Duration |
|---|---|---|
| Objects that travel: orb flight, moons, dock glow, nest width, well press, switch knob | `--sf-spring` (the concept's `linear()` spring) | 420–680 ms |
| Everything else: fades, colours, island text, sheet, page in | `--sf-ease` (= `--dt-ease-out`) | 160–460 ms |
| Room light (`--hue`, `--lit`, `--lx`, `--ly` are `@property`-registered) | `--sf-ease` | 700 ms colour, 900 ms position |
| Ring growth in the birth, EQ glide (`renderSliders`), preset title | JS, ease-out cubic / quart | 900 / 280 / 200 ms |

Never-ending animations. Today's UI has none; Сфера has a few, and only these: the island's ping ring (tone
`live`, faster for `rec`), the blinking record dot on «Записать пробу» (`.pill.rec`), the white progress pulse
while `building` (§1.4.9), and the concept's busy wiggle if it is used. Rules for them:

- Calm mode: `animation: none` on each of them by name, and the ping ring itself is `display: none` (its base
  style is a visible ring). The generic calm rule below cannot be trusted for loops: a 1 ms infinite animation
  flickers.
- Hidden window: `html.asleep *, html.asleep *::before, html.asleep *::after { animation-play-state: paused
  !important }` (set by `AuraView.visible(false)`, §1.4.19b). Background throttling is off for the audio, so
  without this the compositor would keep producing frames in the tray.
- Only compositor properties (transform, opacity) in these keyframes.

Calm mode (`prefers-reduced-motion: reduce` or `:root[data-reduced-motion]`): every transition/animation is cut to
~0 (CSS rules for both selectors: `transition-duration: 1ms; animation-duration: 1ms;
animation-iteration-count: 1`, all `!important`, the iteration count as a safety net for any loop not listed
above), JS-driven motion checks `calm()`, the orb does not breathe or rotate, moons and spark do not fly, the
birth is skipped, the fish intro keeps today's 0.5 s. Frequency rules: hover/press feedback ≤ 160 ms; nothing
animates on keyboard actions (ring keys, arrow navigation on tabs and moons, Enter/Space on a moon) beyond the
value itself: no spark, no orb kick (§1.4.6).

### 1.12 Intro: fish, then «Рождение сферы»

1. The fish overlay runs as today (`#intro`, 1.45 s, any click/key skips; 0.5 s under reduced motion).
2. While it shows, the stage is laid out with `html.intro`: orb host at scale 0.25 in the centre, ring fill at 0,
   moons at the centre with opacity 0.
3. `finish()` → `AuraView.birth()`: remove `html.intro`; the orb grows to full size (the host's spring
   transition); the ring fill sweeps 0 → `state.enhance` in 900 ms (ease-out cubic) — **visual only**, it never
   calls `onEnhance` or touches `state`; the moons fly out with the stagger of §1.7.
4. Skipped (final state at once) when calm, when the starting tab is not «Голос» (the orb starts in the nest), or
   when the window was launched hidden.
5. If `birth()` arrives before the first `moons()`/`enhance()` call (slow boot), the view holds it until both have
   happened, so the birth always ends on the real preset and value.

### 1.13 Sizes: 1060×900 (default) and 940×700 (minimum)

- At 940×700 the voice page gets ≈ 390 px for the stage → R ≈ 125; with the steps strip ≈ 330 → R ≈ 95; never
  below 88 because steps and verdict never show together. Below 780 px height: preset name 44 px, sub 14 px,
  action pills 42 px high (panel pills 34 px), EQ body 210 px, page title 34 px.
- Dock at 940: nest 64 + dock 7 × 76 + quick 2 × 92 + gaps ≈ 810 px, fits. Island at 940: ≈ 540 px without the
  update chip, ≈ 330 px with its longest text (§1.5).
- Below 1000 px width: hide `.vd-hint` (the verdict shows title and text only).
- The window cannot be smaller than 940×700; dev runs can (`--size`), but nothing is promised below the minimum.

### 1.14 Platform rules

- **Colours (D1).** In `sfera.css` `:root`: `--accent: #7DBBFF; --accent-solid: #6AAEF5; --accent-tint: rgb(125 187
  255 / 0.14); --sf-act: var(--accent); --sf-act-hover: color-mix(in srgb, var(--sf-act), white 15%);
  --sf-act-press: var(--accent-solid); --sf-act-soft: var(--accent-tint); --sf-act-ink: #0B1622;` plus the concept's
  other `--sf-*` tokens (ink, glass, rim, sheet, warn #ffb547, danger #ff6a5c, ok, spring, ease, radii, bar sizes).
  `applyHubTheme` writes `--accent*` inline on the root, so a family accent wins automatically. Today's
  `--accent: hsl(var(--hue) …)` goes: the hue is no longer the action colour. Filled buttons/switches use
  `--sf-act` with `--sf-act-ink` text. With a family accent, `applyHubTheme` picks `--sf-act-ink` by contrast
  (§1.4.5), so filled controls stay ≥ 4.5:1 whatever the accent.
- **Drag region.** `.titlebar { position: fixed; top: 0; left: 0; right: 140px; height: 30px; -webkit-app-region:
  drag; app-region: drag }` — the right 140 × 30 px stay free for the Windows caption buttons (Electron
  `titleBarOverlay`). The island is `no-drag` (§1.5), and so are `#updateBtn` and `#statusAct`. The attribute
  `data-tauri-drag-region` goes on the titlebar and the brand only (harmless in Electron).
- **Mica (D8).** Real runs on Windows 11 22H2+ add `html.mica` (app.js l. 8) and give the window a transparent
  background with the Mica material. Today's `html.mica, html.mica body { background: transparent }` and the
  `.backdrop` opacity rules go with the backdrop. In `sfera.css` the room light stays on `body`: one gradient over
  a base colour. Without Mica the base is the opaque `var(--dt-bg)` (as in the concept); under `html.mica` it is
  `color-mix(in srgb, var(--dt-bg) 78%, transparent)`, so Mica shows faintly through the dark and the orb's light
  looks the same. Nothing else changes under Mica.
  Shot runs never use Mica (main.js turns it off for `--shot`), so only a real run shows the result: list it in the
  hand-over as an owner check.
- **GPU.** `backdrop-filter` only on the dock and the quick group (and the pad menu as today), never on a full-window
  or animated layer. The room light is one gradient on `body` that repaints only during its own transitions. The
  orb canvas is the only per-frame paint, gated as in §1.6, with its backing store capped at 720 px. No
  `will-change` except on `.orb-host` (transform). The few never-ending CSS animations are tiny, compositor-only
  and paused while the window is hidden (§1.11).
- **Accessibility.** Visible focus everywhere (`outline: 2px solid #fff; outline-offset: 2px` as the concept).
  `prefers-contrast: more` and `forced-colors: active`: keep today's intent — borders on island, dock, wells, pills,
  sheet; system colours; the orb hit target keeps an outline. Text contrast ≥ 4.5:1 on all text except
  disabled controls.
- **No new dependencies, no build step.** Plain classic scripts, as today.

---

## 2. Mapping: every element of the inventory → new place

Status column: **1** = in the first piece as described; **1·moved** = in the first piece, moved into the new frame
with today's content and a light restyle; **later** = its concept redesign comes in a later piece; **unchanged** =
not a page element, nothing to do.

### 2.1 Frame, intro, global elements (inventory §1–§3)

| Inventory element | New place | app.js functions / ids | Status |
|---|---|---|---|
| Window 1060×900, min 940×700 | same; layout per §1.13 | main.js (untouched) | 1 |
| Drag strip (top 30 px, right 140 px free) | `.titlebar` + island (§1.14) | — | 1 |
| Two columns, sidebar 264 px, stacked below 880 px | gone: full-window room, pages area + bottom bar | — | 1 |
| Backdrop blobs (40 %/100 %, Mica 25/60 %) | room light on `body`, `--lit` 0 when off, follows the orb | `renderPower`, `renderPreset` (`--hue`), `AuraView.route` | 1 |
| Preset hue drives orb, backdrop, pill glow | hue drives orb, room light, ring, meters, EQ curve, checked moon; actions use `--sf-act` (D1) | `renderPreset` | 1 |
| Cards: glass, 8 px, hairline | same family, concept tokens | style.css | 1·moved |
| Launch intro fish (1.45 s / 0.5 s, skip) | kept, then «Рождение сферы» (§1.12) | `intro()`, `AuraView.birth` | 1 |
| Brand fish + «aura.txt™» | titlebar left, pixel-fish SVG | — | 1 |
| Orb (power button, canvas, states, icon when off) | stage centre on «Голос», nest elsewhere; hint «Включить/Выключить/Повторить» on hover | `#power`, `#puck`, `setPower`, `renderPower`, `frame`, `AuraView.power/frame/route` | 1 |
| Preset name h1 | `#presetTitle` at the top of «Голос» + `#presetSub` description | `renderPreset` | 1 |
| Status line (plain/warn/error, clamped, tooltip) | island `#status` with tone, count, action (§1.5) | `setStatus`, `flash`, `liveStatus` | 1 |
| Effect chip «{Имя}  ✕» | `#fxChip` «Эффект: {Имя}» under the name on «Голос»; `#fxChipMini` over the nest elsewhere | `renderVoices`, `selectVoice` | 1 |
| Update chip (3 texts) | titlebar next to the brand, `no-drag`; ellipsed to 170 px below 1100 px width, full text in `title` (§1.5) | `checkUpdate`, `#updateBtn` | 1 |
| Navigation: 7 tabs, icons, Пати hidden unless on | bottom dock `#tabs` | `showTab`, `applyPartySwitch` | 1 |
| Arrow keys between tabs | same handler, skips hidden tabs | l. 2183 handler | 1 |
| Last tab remembered | unchanged (`localStorage 'aura.tab'`) | `showTab` | 1 |
| Attention dot on «Настройки» | amber dot on the dock tab + island warning row 7 (D4) | `renderSystem`, `AuraView.attention` | 1 |
| Party request switches to «Пати» | kept + green dot on the «Пати» tab (D5) | `partyRequest`, `AuraView.attention` | 1 |
| Meters «Вход», «Выход», «Сжатие», «Громкость» | vertical LED ladders left/right of the orb, numbers without units (D6) | `frame`, `AuraView.meter`, `moduleLevels` | 1 |
| Meters «—» when off | same | `frame` | 1 |
| Status: off «Нажмите на сферу, чтобы включить» · «Запускаю…» | island rows 3/3b and «Запускаю…» (D7) | `liveStatus`, `setPower` | 1 |
| Status: on with module (+latency), «жду ответа модуля…» | island row 8 | `liveStatus`, `latencyText` | 1 |
| Status: on without module | island rows 9 (D4) / 10 | `liveStatus` | 1 |
| Status: tray / parked texts | island rows 5, 6 | `liveStatus`, `micLost`, `micWanted` | 1 |
| Status: sample texts | island «Говорите · идёт запись» + count; row 4 | sample handler, `liveStatus` | 1 |
| Status: auto-setup sequence, countdown, result, failures | island tune mode with count, white progress ring, verdict card | tune handler, `listen`, `AuraView.progress/verdict` | 1 |
| Status: start errors (7 texts) | island error + «Повторить», orb retry hint | `setPower`, `powerError` | 1 |
| Status: page flashes (presets, files, Как у образца, Примерить, sounds, party, mic back) | island, same texts, tone from kind | callers unchanged | 1 |
| Page toolbar: large page title | `#pageTitle` at the top of pages 2–7; none on «Голос» | `showTab` | 1 |
| «Оригинал» hold (pointer/Space/Enter, held state, ignored in tune, released on blur) | under the orb `#compare`, in the panel `#compare2`, on «Эффекты» `#compareFit`; island «Оригинал · …», orb desaturates | `holdCompare`, `HOLD_BTNS` | 1 |
| «Записать пробу» (3 labels) | under the orb `#sample`, in the panel `#sample2`; red progress ring; island count | sample handler, `renderSample` | 1 |
| «Автонастройка» | under the orb `#tune` («Отменить» while listening, D3); also the locked «Под вас» moon | tune handler, `startAutoMoon` | 1 |
| Pills disabled while off | same for all copies | `renderPower` | 1 |
| Pill tooltips (3) | unchanged on all copies | index.html | 1 |

### 2.2 «Голос» (inventory §4.1)

| Inventory element | New place | app.js functions / ids | Status |
|---|---|---|---|
| «Три шага до хорошего звука» card, strike-through, «×» collapse | steps strip above the action pills (`#guide`, `#guide1-3`, `#guideGo` «Встроить», `#guideClose`); hidden while the verdict shows | `renderGuide`, guide close handler | 1 |
| Coach line (6 texts, actions «Включить» / «Включить «Эхо комнаты»», «Больше не показывать», «×») | `#coach` in the line under the preset name (replaces the description while shown) | `renderCoach`, coach handlers | 1 |
| «Готовый звук»: 8 presets, dots in hue, arrows | 8 moons around the orb; «Под вас» last, locked until tuned; arrows skip the locked one | `renderPreset`, `selectPreset`, `startAutoMoon`, `AuraView.moons` | 1 |
| Preset click: bands glide 280 ms, hue glides | same + spark from the moon into the orb (pointer clicks only; keyboard selection is quiet) | `selectPreset`, `renderSliders(true)` | 1 |
| «Под вас» before tuning → flash | moon «Под вас · настроить» starts Автонастройка (or the «Сначала включите сферу · …» flash when off); tray/hub keep the old flash | `startAutoMoon`, `selectPreset` | 1 |
| «Как у образца…» (+ its 5 flashes) | panel foot `#matchRef` | `#matchRef` handler | 1 |
| «Сохранить в файл…», «Загрузить…» (+ flashes) | panel foot `#presetSave`, `#presetLoad` | handlers | 1 |
| «Улучшить голос» slider 0–100, «Выкл»/number, hint | the ring around the orb + readout `#enhanceVal`; hint in the ring's tooltip | `setEnhance`, `renderEnhance`, `AuraView.enhance` | 1 |
| «Привычный голос» switch | panel, first switch card `#selfHear` | `#selfHear` handler | 1 |
| EQ card «Эквалайзер голоса»: hover header, idle hint | panel EQ card; idle shows the hint only | `eqShow`, `drawEq` | 1 |
| Bank switch «Бас и верх» / «Частоты» / «Обработка» | panel, segmented in the EQ top row | `showEqTab`, `#eqTabs` | 1 |
| «Сбросить частоты» | panel EQ top row, right | `#eqReset` | 1 |
| Bank «Бас и верх, дБ»: Бас, Верх | panel EQ left | `sliderInputs`, `toneBank` | 1 |
| Bank «Частоты, дБ» (8 bands) + live spectrum | panel EQ left, spectrum behind | `drawSpectrum` | 1 |
| Bank «Обработка» (8 controls) | panel EQ left, amount-bar faders, no curve; «Тон» (−12…+12) fills from the middle | `sliderInputs`, `drawEq` | 1 |
| Bank «Комната и микрофон» (Паузы, Шум, Хлопки, Эхо) | panel EQ right column, amount bars, no curve | `sliderInputs`, `drawEq` | 1 |
| dB banks («Бас и верх», «Частоты»): curve | curve + dashed «0 дБ» line with its label + faint ±6 dB lines | `drawEq` | 1 |
| Band tooltips; any move → «Свой» | unchanged | band `input` handler | 1 |
| «Авто-уровень» switch | panel, second switch card `#auto` | switch loop | 1 |
| «Заглушить микрофон» switch (+ key, disabled without module) | dock well `#qMute` with `#mute`, always visible; title with the key | switch loop, `renderMute`, `renderHotkeys` | 1 |
| «Слышать себя» switch | dock well `#qMon` with `#monitor`, always visible | switch loop, `syncMic` | 1 |

### 2.3 Other pages (inventory §4.2–§4.7)

All of these are **1·moved** in the first piece (today's markup in the new frame, light restyle, D1 colours) and
**later** for their concept redesign (concept `index.html` sections «ЭФФЕКТЫ» … «НАСТРОЙКИ»). app.js functions
for them do not change, except where noted.

| Inventory element | First piece | Later (concept) | app.js |
|---|---|---|---|
| Эффекты: fitting card «Примерка на своём голосе», «Примерить»/«Закончить» | moved + `#compareFit` hold + new active text (§1.10) | fit-wave card, own warning line `#fxWarn` | `renderFit`, `#fitBtn` |
| Эффекты: «Готовые голоса» grid, 25 tiles, note, right-click key | moved | grid with legend groups and icon tiles | `renderVoices`, `voiceTiles` |
| Эффекты: «Свой голос» editor (8 knobs) | moved (inline under the grid) | sheet «Свой голос» | `#fxCustom`, `#fxKnobs` |
| ИИ-голоса: engine card, download | moved | concept hero card with avatar | `renderAi`, `#aiGet` |
| ИИ-голоса: voices list, «Добавить голос…», open voices, timbre number | moved | concept list | `renderAi`, `#aiAdd` |
| ИИ-голоса: two footnotes (licence, rights) | moved | sheet «Права на голоса» | — |
| ИИ-голоса: «Вживую» switch + live hint | moved | concept live card | `setAiLive` |
| ИИ-голоса: «Преобразовать запись» (Высота, Послушать, Выбрать файл…) | moved | concept | `aiRun`, `#aiTry`, `#aiFile` |
| ИИ-голоса: status footnote `#aiNote` | moved | island flashes for short ones | `aiNote` |
| Пати: «Окно пати» card (site, window row, program, level, Discord mode, where, cable) | moved | concept address bar, sheet «Как устроена пати» | `renderParty`, discord/cable code |
| Пати: «Друзья» (idle/live rows, members, footnotes) | moved | concept friends card | `renderPartyNet`, `renderPeople` |
| Пати: «Проверка» «Сигнал в микрофон» | moved | concept | `#partyBeep` |
| Пати: footnote `#partyNote` | moved | island for short ones | `partyNote` |
| Звуки: «Мои звуки» header (Громкость, Стоп, Из файла…, Из Clownfish) | moved | concept toolbar + add menu | pads code |
| Звуки: pads grid, badges, drag reorder, empty state | moved | concept pads | `renderPads` |
| Звуки: «Каталог» (feeds, search, rows, more, note, site link) | moved | drawer «Каталог» on the right | catalog code |
| Записи: «Обработать файл» drop zone | moved | concept drop zone | `processFile` |
| Записи: «Записать дубль» | moved | concept take card + island «Пишу дубль…» | `#takeBtn` |
| Записи: footnote `#filesNote` | moved | island for short ones | — |
| Настройки: «Модуль в микрофоне» card (6 states, mic select, «Перенести сюда», progress texts) | moved | concept module card | `renderSystem`, `runSetup` |
| Настройки: «Устройства» + route footnote | moved | concept | `refreshDevices`, `renderRoute` |
| Настройки: «Обработка» (mic profile, loudness, noise engine, Пати switch + «Удалить данные пати», hum, 50/60 Гц, gains, mic note) | moved | concept | `renderMic`, `renderEngine`, `renderHumHz`, `setPartyOn` |
| Настройки: «Горячие клавиши» (2 keys, capture, failed) | moved | concept | `renderHotkeys`, `captureHotkey`, `openPage('keys')` |
| Настройки: «Запуск и обновления» (autostart, updates, core.txt row, quit row) | moved | concept | `startupGroup`, `readAutostart` |

### 2.4 Transient UI, tray, outside control (inventory §5–§6)

| Inventory element | New place | Status |
|---|---|---|
| Pad menu (popover at cursor) | unchanged, restyled with D1 colours; z-index 45 and clamped to `AuraView.safeArea()` (§1.10) | 1·moved |
| Hotkey capture (inline text) | unchanged | 1·moved |
| Native dialogs, UAC, party window | unchanged (main.js) | unchanged |
| Native `title` tooltips | kept everywhere; new ones listed in this spec | 1 |
| Close → tray, first-time notice | main.js | unchanged |
| Tray icon, tooltip, menu | main.js; the page keeps reporting through `reportToTray` | unchanged |
| Mic released in the tray, held for monitor/sample/recording/auto-setup/AI/party | logic unchanged; texts in the island (rows 5–6) | 1 |
| Global hotkeys (power, mute, pads, voices) | unchanged; the mute well and island follow (`renderMute`) | 1 |
| core.txt hub: power, preset, mute, auto, monitor, Звук group, Запуск group, theme, reduced motion | unchanged; labels still read from the moved labels (§0.2); theme accent overrides `--sf-act`, its ink picked by contrast (§1.4.5); reduced motion now reaches every `calm()` check | 1 |

### 2.5 Intended text changes

Everything not listed here keeps today's text verbatim. These changes are deliberate; a builder must not "fix"
them back, and a reviewer should check exactly these.

| Where | Today | Сфера |
|---|---|---|
| Steps strip title | «Три шага до хорошего звука» (visible) | no visible title; the same words are the `<ol>`'s `aria-label` |
| Step 1 | «Встройте aura.txt в микрофон — тогда её услышат все программы» (the first part is the button) | «**Встройте aura.txt в микрофон**» + «тогда её услышат все программы» + link «Встроить» |
| Step 2 | «Включите сферу и нажмите «Автонастройка»» | the same + second line «11 секунд, и звук подстроится под вас» |
| Step 3 | «Выберите готовый звук и подправьте частоты» | «**Выберите готовый звук**» + «одну из лун вокруг сферы» |
| Effect chip | «{Имя}  ✕» | «Эффект: {Имя}» (on «Голос»), «{Имя}» (over the nest); ✕ is an icon; aria-label «Снять эффект голоса» unchanged |
| Off status with the module (D7) | «Нажмите на сферу, чтобы включить» | «Выключено · голос идёт без обработки» (without the module: unchanged) |
| Sample loop status | «Играет проба — настраивайте звук» | «Играет проба · настраивайте звук — удерживайте «Оригинал», чтобы сравнить» |
| Recording status | «Говорите — идёт запись» | «Говорите · идёт запись» + count bubble |
| Auto-setup room | «Помолчите три секунды — слушаю комнату · 3» | «Помолчите три секунды · слушаю комнату» + count bubble |
| Auto-setup voice | «Говорите как обычно — расскажите, что делали сегодня · 8» | «Говорите как обычно · расскажите, что делали сегодня» + count bubble |
| Auto-setup done, take plays | «Готово. Играет ваша запись с новым звуком — удерживайте «Оригинал», чтобы услышать, как было (громкость уравнена, сравнивается сам звук). {итог}» (15 s) | «Готово · играет ваша запись с новым звуком» (8 s) + verdict card «Собрал звук «Под вас»», {итог}, hint «Играет ваша запись. Удерживайте «Оригинал», чтобы сравнить» (its title «Громкость уравнена, сравнивается сам звук») |
| «Автонастройка» while listening (D3) | label unchanged, button inert | «Отменить» |
| Fitting text, active (§1.10) | «… Кнопка «Оригинал» вверху возвращает ваш настоящий голос, пока её держите.» | «… «Оригинал» возвращает ваш настоящий голос, пока его держите.» |
| Meter numbers (D6) | «−47 дБ», «−4.2 дБ», «−17 LUFS» | «−47», «−4,2», «−17»; units in the tooltips |
| «Улучшить голос» hint | visible: «Одна ручка вместо двадцати: голос плотнее, теплее и без резкости, ближе к 100 — ещё и звонче. Пресет и частоты не меняет» | the ring's tooltip: «Потяните ручку по кругу или крутите колесо над кольцом: голос плотнее, теплее и без резкости, ближе к 100 — ещё и звонче» |
| New texts (no counterpart today) | — | island rows 7 and 9 and their buttons «Исправить», «Выбрать»; island buttons «Включить», «Повторить», «Вернуть»; «Сначала включите сферу · автонастройка слушает микрофон»; «Оригинал · так звучит микрофон без обработки»; «Слышите себя · только в наушниках, иначе будет эхо»; moon descriptions and «настроить» (§1.4.6); orb hints «Включить» / «Выключить» / «Повторить» and the `#power`/`#puck` labels (§1.4.4); wells «Заглушить» / «Заглушён», «Слышать себя» / «Слышу себя» and their titles (§1.2.2); «Тонкая настройка» and its line «Любое движение частот переключает звук на «Свой».»; readout caption «Улучшить голос» |

---

## 3. The first piece

Done means all of the following work with real data, in every state, at 1060×900 and 940×700, and §4 passes.

1. **Frame.** Titlebar (fish brand, update chip in all three texts), island with every row of §1.5 and the
   transient texts, room light with on/off/hue/route behaviour, pages area, bottom bar with nest, 7 tabs (party
   shown only when enabled), dock glow, amber and green dots, mute and monitor wells (checked, disabled,
   hotkey/hub driven). Intro fish + «Рождение сферы». The orb flies between stage and nest.
2. **«Голос».** Preset name + description; coach line; effect chip; orb in every state (off, starting, on,
   muted, error/retry, «Оригинал» held, recording, auto-setup, parked); ring with drag, wheel, keys and aria;
   readout; 8 moons including locked/unlocked «Под вас» and the spark; four meters with real numbers and «—»;
   steps strip with done states and collapse; four action pills with every label state; «Оригинал» hold;
   «Записать пробу» with countdown, red ring and loop; «Автонастройка» with island countdown, white ring,
   «Отменить», verdict card and both failure texts; «Тонкая настройка» button.
3. **«Тонкая настройка» panel.** Header with title, line, «Оригинал», «Записать пробу», ✕; «Привычный голос» and
   «Авто-уровень»; the full EQ (three banks, room bank, hover header, «Сбросить частоты», curve, live spectrum,
   280 ms glide on preset change); «Как у образца…», «Сохранить в файл…», «Загрузить…» with their flashes;
   open/close by button, ✕, Esc, scrim, tab change; focus handling; works while off.
4. **Pages 2–7.** In the frame with today's content and behaviour, light restyle, the «Эффекты» fitting change of
   §1.10. Page title, scrolling under the titlebar and behind the dock without hiding the last control (bottom
   padding), deep link `openPage('keys')`, party auto-jump.
5. **Platform.** §0.2 contracts, §1.14 rules, calm mode, 940×700, dev additions of §4.1.

Out of the first piece: concept redesigns of pages 2–7 (§2.3 «Later»), the sheets «Свой голос», «Как устроена
пати», «Права на голоса», the catalogue drawer, the layout switch setting.

---

## 4. Acceptance checks

### 4.1 Dev-only additions (`app/dev-fixtures.js`, plus the `DATA`-gated lines of §1.4.20–21)

1. **Hide the data switch by default.** With 14 buttons it would be about 700 px wide and cover the island or the
   dock wherever it sits at 940 wide. It is appended with `hidden` and `Ctrl+Shift+D` toggles it; when shown it is a
   vertical column at the bottom left (`left: 12px; bottom: 96px; top: auto; transform: none; flex-direction:
   column`), clear of the dock, the island and the caption buttons. Its styling stays CSSOM (`style.cssText`),
   which the CSP allows. Shots never show it.
2. **New fixture fields** (all optional): `state` (merged into `state` at boot, never saved because `DATA` blocks
   `save()`; only the keys listed in §1.4.20), `sys` (merged into every `pollSystem` result), `levels` (already
   supported), `theme` (passed to `applyHubTheme` early in boot; `startHubSettings` then skips the hub query).
3. **New fixture states** (each also gets a button in the switch bar). Each one **extends `one`**:
   `{ ...one, sys, state, levels }` (plus `theme` for `calm`). Reason: boot and the device, catalogue and hotkey
   code read `pads`, `devices()` (from `mediaDevices`), `captureDevices`, `catalog()` and `failedHotkeys` from any
   fixture, and a fixture without them crashes boot.

   | State | `sys` | `state` | `levels` |
   |---|---|---|---|
   | `live` | `{ available: true, installed: true, alive: true, outdated: false, detached: false, misplaced: false }` | `{ on: true, preset: 'studio', enhance: 60, fx: 'none', onboarded: true, tuned: false, autoPreset: null, party: false, mute: false, monitor: false, auto: true, selfHear: false, eqTab: 'simple' }` | `{ in: -24, out: -17, gr: -4.2, lufs: -18, voice: 1, deep: 1, engine: 0 }` |
   | `off` | as `live` | `live` + `{ on: false }` | — |
   | `firstrun` | `{ available: true, installed: false, alive: false }` | `live` + `{ on: false, onboarded: false, enhance: 0 }` | — |
   | `muted` | as `live` | `live` + `{ mute: true }` | as `live` |
   | `tuned` | as `live` | `live` + `{ tuned: true, voiceF0: 160, preset: 'auto', autoPreset: { v: { density: 60, multiband: 55, sat: 35, excite: 15, deess: 60, space: 0, width: 0, pitch: 0 }, eq: { f100: 4, f200: 2, f400: -3, f3200: 3, f11000: 2 }, about: 'Определил высокий мужской или низкий женский голос (около 160 Гц), шум заметный — верх поднят осторожно', hp: 80 } }` | as `live` |
   | `broken` | `{ available: true, installed: true, alive: false, detached: true, outdated: false, misplaced: false }` | `live` | — |
   | `nomodule` | `{ available: true, installed: false, alive: false }` | `live` + `{ outputId: '' }` | — |
   | `party` | as `live` | `live` + `{ party: true }` | as `live` |
   | `calm` | as `live` | `live` | as `live`; plus `theme: { reducedMotion: true }` |

   `worst`, `empty`, `one`, `many` stay; add `state: { on: false }` to `worst` so its error shows the retry state.
4. **Scenario buttons** (hidden `<button>`s appended by dev-fixtures.js, for `AURA_CLICK`; each waits up to 8 s for
   `engine.running` where it needs it):
   - `#devHold` → `holdCompare(true)` and leaves it held;
   - `#devSample` → wait for on, `$('#sample').click()`;
   - `#devTune` → wait for on, `$('#tune').click()` (app.js logs `[dev] tune started` once it really listens,
     §1.4.9; `#devSample` likewise `[dev] sample started`);
   - `#devVerdict` → `showVerdict({ text: state.autoPreset?.about || 'Определил голос', playing: true })` (app.js's
     helper, so `renderGuide` follows) and the flash «Готово · играет ваша запись с новым звуком»;
   - `#devFineFreq` → `AuraView.openSheet('fine')`, `queueEq()`, `showEqTab('freq')`;
   - `#devPartyAsk` → `partyRequest({ id: 'dev', name: 'Александра Вишневская-Ковальчик' }, false)` (dot, no jump);
   - `#devHub` → `console.log('[hub] ' + JSON.stringify(hubSettingsNow()))`.

### 4.2 Static checks (from the worktree, all must pass)

```bash
cd /c/Users/mayli/devtxt/aura.txt-ui2
# untouched files
git diff --quiet 68f13c8 -- main.js preload.js family.js hub-client.js app/engine.js app/coach.js app/party-rtc.js app/party-cable.js app/tokens.css scripts && echo untouched-ok
# 72 bridge names
grep -oE "^\s+[a-zA-Z]+:" preload.js | wc -l          # → 72
# CSP: no inline styles or handlers in markup or in HTML strings
grep -nE 'style="|\son[a-z]+="' app/index.html            # → nothing
grep -nE "style=\\\\?[\"']|\son[a-z]+=\\\\?[\"']" app/app.js app/sfera/*.js   # → nothing
# no external resources
grep -rnE "https?://" app/index.html app/style.css app/sfera/ | grep -v "www.w3.org"   # → nothing (SVG xmlns in data: URIs is fine; app.js keeps its existing site links)
# every id app.js looks up exists (or app.js creates it) — prints "<n> []"
node -e "const fs=require('fs');const js=fs.readFileSync('app/app.js','utf8');const html=fs.readFileSync('app/index.html','utf8');const ids=[...new Set([...js.matchAll(/\\\$\('#([\w-]+)'\)|getElementById\('([\w-]+)'\)/g)].map(m=>m[1]||m[2]))];const made=[...js.matchAll(/id=\"([\w-]+)\"/g)].map(m=>m[1]);console.log(ids.length, ids.filter(i=>!html.includes('id=\"'+i+'\"')&&!made.includes(i)))"
```

The last command prints `141 []` at `68f13c8`; after the change the number may differ, the list must stay empty.

### 4.3 Tests

```bash
cd /c/Users/mayli/devtxt/aura.txt-ui2
npm run test:main      # → «всё прошло · случаев: 3»
npm run test:coach     # → «всё прошло»
npm run test:family    # → «всё прошло · проверок: 111»
node --check app/app.js && node --check app/dev-fixtures.js && node --check app/sfera/orb.js && node --check app/sfera/view.js
```

### 4.4 Shot runs

Template (Git Bash; one run ≈ 15 s; never run two at once — they share the dev profile):

```bash
cd /c/Users/mayli/devtxt/aura.txt-ui2
S=C:/Users/mayli/devtxt/_aura-design/ui2/shots
run() { name=$1; shift; timeout 60 ./node_modules/electron/dist/electron.exe . --shot=$S/$name.png "$@" 2>&1 | grep -E '^\[(dom|click|renderer|hub)\]'; }
run v-live --tab=voice --size=1060x900 --data=live
AURA_CLICK='#fineOpen' run v-fine --tab=voice --size=1060x900 --data=live
AURA_EARLY_SHOT=7500 AURA_CLICK='#devTune' run v-tune --tab=voice --size=1060x900 --data=live
```

Always pass `--tab` (the dev profile remembers the last tab) and a `--data` state (so nothing is saved and the
window counts as visible). Facts of this machine that the fixtures hide on purpose: the real module is installed
but outdated (without a `sys` override every live shot shows the module warning), and the dev profile keeps an
old preset, effect and party switch from earlier runs. Runs that turn the orb on open the real microphone (no
output device is used without the module: `setSinkId({ type: 'none' })`); `v-sample` and a successful `v-tune`
play a few seconds of the take on the default headphones. For every run: the `[dom]` line shows the expected `tab`, `pages` with exactly one
page, `intro: false`, `heroOpacity: "1"`; there is no `[renderer]` line with «Uncaught», «Refused to» (CSP) or
«TypeError»; the `[click]` line (when used) says «clicked …», not «no element».

Run every row at `--size=1060x900`; rows marked ◆ also at `--size=940x700` (suffix `-small`).

| Name | Extra args / env | The screenshot must show |
|---|---|---|
| `v-live` ◆ | `--data=live` | Room light centred on a lit blue orb (hue 212). Island: green dot, «**В эфире** · встроено в микрофон, …». Name «Подкаст», line «Близко и естественно». Ring filled to 60 with knob, readout «60 / Улучшить голос». 8 moons, «Подкаст» checked, «Под вас» dashed with «настроить» last on the right. Meters: Вход «−24», Сжатие «−4,2» (white, from the top), Выход «−17», Громкость «−18» on the triangle. Four pills, first three enabled. Dock: 6 tabs, «Голос» selected with glow, nest closed, wells «Заглушить» and «Слышать себя». No steps strip. Status in `[dom]` starts with «В эфире · встроено в микрофон». |
| `v-off` ◆ | `--data=off` | Dark glass orb, no halo, no room light. Island grey «**Выключено** · голос идёт без обработки» + filled «Включить». Meters «—», bars empty. «Оригинал», «Записать пробу», «Автонастройка» dimmed; «Тонкая настройка» enabled. Ring and moons visible. |
| `v-firstrun` ◆ | `--data=firstrun` | Steps strip with three steps, none struck through, «Встроить» link on step 1, ✕ at the right. Island «Нажмите на сферу, чтобы включить» + «Включить». Mute well dimmed. Readout «Выкл». At 940×700 the orb, ring, moons, meters, strip and pills do not overlap and the moons do not touch the meters. |
| `v-muted` | `--data=muted` | Orb dimmed with a red rim; island red «**Микрофон заглушён** · вас не слышит ни одна программа» + «Вернуть»; mute well red, label «Заглушён». |
| `v-orig` | `--data=live`, `AURA_CLICK='#devHold'` | «Оригинал» pill held (filled); island «**Оригинал** · так звучит микрофон без обработки»; orb desaturated. |
| `v-sample` | `--data=live`, `AURA_CLICK='#devSample'`, `AURA_EARLY_SHOT=5500` | Early: island red «**Говорите** · идёт запись» with a count bubble, «Записать пробу» pill reads «Запись… N» with a blinking red dot, red inner progress ring partly drawn. Final: island «**Играет проба** · настраивайте звук — удерживайте «Оригинал», чтобы сравнить», pill «Остановить пробу» with the stop icon, no progress ring. |
| `v-tune` | `--data=live`, `AURA_CLICK='#devTune'`, `AURA_EARLY_SHOT=7500` | Terminal: `[renderer] [dev] tune started` appears before the early shot (`#devTune` may wait up to 8 s for the engine, so a 4.5 s shot could come before the listening starts; if the log line comes later than ~7 s, rerun with a later `AURA_EARLY_SHOT`). Early: wide island in tune mode with a count bubble, either «**Помолчите три секунды** · слушаю комнату» or «**Говорите как обычно** · расскажите, что делали сегодня» (depends on how fast the engine started); «Автонастройка» pill reads «Отменить»; white inner progress ring partly drawn. Final: the voice phase (ring further on), «Собираю звук под ваш голос…» (pill «Автонастройка» again, ring pulsing at full), or (silence in the room) red «Не расслышал голос. Попробуйте ещё раз, ближе к микрофону.» with no ring. |
| `v-verdict` ◆ | `--data=tuned`, `AURA_CLICK='#devVerdict'` | Violet orb and light (hue 262), name «Под вас», line «Собран по вашему голосу», moon «Под вас» unlocked and checked (no «настроить»). Verdict card above the pills: wand icon, «Собрал звук «Под вас»», the `about` text, and at 1060 wide the hint «Играет ваша запись. Удерживайте «Оригинал», чтобы сравнить» (hidden at 940). No steps strip. Island «**Готово** · играет ваша запись с новым звуком». |
| `v-fine` ◆ | `--data=live`, `AURA_CLICK='#fineOpen'` | Scrim over the stage, dock above it. Panel: «Тонкая настройка», «Любое движение частот переключает звук на «Свой».», «Оригинал», «Записать пробу», ✕. Cards «Привычный голос» (off) and «Авто-уровень» (on). EQ: «Бас и верх» selected, the idle hint, «Сбросить частоты», two knobs Бас/Верх with values and the hue curve; right «Комната и микрофон» bars Паузы/Шум/Хлопки/Эхо with numbers. Foot: «Как у образца…» left, «Сохранить в файл…», «Загрузить…» right. At 940×700 nothing is cut off (the body may scroll). |
| `v-fine-freq` | `--data=live`, `AURA_CLICK='#devFineFreq'` | «Частоты» selected, 8 bands Бас…Воздух, a live grey spectrum behind them. |
| `v-broken` | `--data=broken` | Island amber «**Windows отключила модуль** · подробности в «Настройках»» + «Исправить»; amber dot on «Настройки». |
| `v-nomodule` | `--data=nomodule` | Island amber «**Голос не уходит в программы** · выберите «Выход в приложения»» + «Выбрать»; mute well dimmed. |
| `v-worst` ◆ | `--data=worst` | Island red, centred, the long fixture error on two lines ending in an ellipsis, never wider than 540 px, its left edge clear of the brand (and of the update chip, if one shows) and its right edge clear of the 140 px caption area; «Повторить» visible. Orb dark. |
| `v-calm` | `--data=calm`, `AURA_EARLY_SHOT=1900` | Early frame already final: ring at 60, moons in place, orb at full size (no birth motion); no ping ring around the island's dot, in both frames. |
| `v-birth` | `--data=live`, `AURA_EARLY_SHOT=1800` | Early frame mid-birth: orb smaller than final and/or ring partly filled and/or moons between centre and orbit. Final = `v-live`. |
| `v-party-ask` | `--data=party`, `AURA_CLICK='#devPartyAsk'` | «Пати» tab visible with a green dot; island «Александра Вишневская-Ковальчик хочет войти в пати» (truncated if needed). |
| `effects` ◆ | `--tab=effects --data=live` | Small lit orb in the open nest at the dock's left; glow under «Эффекты»; page title «Эффекты»; fitting card with «Оригинал» hold and «Примерить»; voice grid; room light low at the bottom left. |
| `ai` | `--tab=ai --data=live` | Today's AI content in the new frame, title «ИИ-голоса». |
| `party` | `--tab=party --data=party` | Today's party content in the new frame. |
| `sounds` | `--tab=sounds --data=many` | 150 pads scroll; catalogue below; last control reachable above the dock. |
| `files` | `--tab=files --data=live` | Drop zone and take card in the new frame. |
| `setup` ◆ | `--tab=setup --data=worst` | Long device names and the long module message do not break the layout; amber state visible if the fixture causes it; content scrolls behind the dock with the fade. |
| `hub` | `--data=live`, `AURA_CLICK='#devHub'` (shot name `hub`) | Terminal: `[renderer] [hub] …` JSON whose first group has «Авто-уровень» with hint «Выравнивает громкость, вытягивает тихий микрофон» and «Слышать себя» with hint «Только в наушниках, иначе будет эхо», and a mute item. |

Write a one-line verdict per screenshot into the hand-over (name → ok / what is wrong).

### 4.5 Code review checklist (what shots cannot show)

- Ring: drag only on the ring band; no jump across the gap; keys and wheel as §1.7; `aria-valuenow`/`-text`
  update; `onEnhance` fires once per integer change; the birth sweep never writes `state`.
- Moons: roving tabindex; arrows skip the locked moon; Enter/Space select; the locked moon starts auto-setup only
  from a click (never from tray/hub/arrows).
- Holds: every `#compare*` releases on pointerup, pointercancel, lostpointercapture, keyup, blur and window blur.
- Sheet: Esc closes it but not during a hotkey capture; focus goes in and comes back; the scrim click closes it;
  `showTab` closes it.
- Wells: hotkey and hub mute changes show at once (CSS `:has`), island and orb follow through `renderMute`; a
  checked but disabled `#mute` never looks pressed; the mute title follows install changes (`renderMuteTitle`).
- Calm: with `:root[data-reduced-motion]` and with the media query, no transition or JS animation longer than
  the value change itself; every never-ending animation is `none` (no 1 ms flicker); every former
  `REDUCED_MOTION` use goes through `calm()`.
- Hidden window: `AuraView.visible(false)` sets `html.asleep` (CSS loops paused) and stops the view's own loops.
- The orb draws nothing when settled (also when muted or hovered and at rest), ≤ 30 fps in the nest, nothing while
  the window is hidden (normal runs); its backing store is never above 720 px; app.js has no `#orb` drawing left.
- Island: the same text and tone twice touches no DOM and plays no animation (watch it during auto-setup); plain
  flashes are 'info'; the tooltip shows on a long error (no-drag).
- Moons: keyboard selection plays no spark or kick; `#presets` holds only `.moon` buttons.
- EQ: no curve on «Обработка» or «Комната и микрофон»; «0 дБ» and ±6 lines on the dB banks; «Тон» bar fills from
  the middle; the curve sits on the knobs right after the sheet has opened (no stale positions).
- Auto-setup: «Отменить» works; the build step pulses the ring; it starts from a playing sample loop (the loop
  stops first); the verdict hides by every rule of §1.4.9 and the steps strip comes back afterwards and stays
  hidden while it shows, across the 2 s poll.
- Pages: each page keeps its own scroll; `openPage('keys')` lands with «Горячие клавиши» clear of the island and
  the dock; the pad menu never opens under the titlebar, the island or the dock.
- Meters: app.js never reads the view's DOM (`meterEls` gone, `null` labels between text ticks).
- Fixtures: every new state extends `one`; `calm` keeps `data-reduced-motion` after `startHubSettings`.
- `applyHubTheme`'s ink rule: a dark family accent such as `#1f3a5f` gives white `--sf-act-ink`, a light one such
  as `#7DBBFF` or today's orange `#F08A4B` gives `#0B1622`; no accent removes the variable.
- Nothing in view.js/orb.js calls `window.auraSystem` or touches `state`.

### 4.6 Known breakage: the dev recorder's `hero` scene

`scripts/record/scenes.js` (dev only, `--record`, makes the README gifs) stays byte-identical in the first piece,
and its `hero` scene breaks: it drags `#sliders .eq-bank.simple .band:nth-child(1) .fader`, which is now inside the
closed «Тонкая настройка» sheet. What still works: `#presets [data-id="radio"]` (the moons keep `data-id`), and the
recorder's ready check (`body.on` stays, `#intro` is still removed). The `sounds`, `effects` and `system` scenes
use unchanged page markup. The `hero` scene is rewritten (open the sheet first, or pick a moon and turn the ring)
when the README gifs are re-recorded for «Интерфейс 2.0», after the first piece is accepted; that is the one
change to `scripts/` this spec foresees.

---

## 5. Later pieces (in a sensible order)

1. «Эффекты» as in the concept (legend, icon tiles, warning line, sheet «Свой голос»).
2. «Звуки» toolbar, add menu and the catalogue drawer.
3. «Настройки» module card and rows as in the concept.
4. «ИИ-голоса» hero card and sheet «Права на голоса»; short AI/party/files notes into the island.
5. «Пати» address bar, friends card, sheet «Как устроена пати».
6. «Записи» drop zone and take card.
7. Only then, if the owner still wants it: a second layout through the same `AuraView` contract, offered at most
   as a hidden or experimental «Вид окна» setting after Сфера has shipped (§0.3: a user-facing switch doubles the
   testing of every state and splits the bug reports).
8. Re-record the README gifs and rewrite the recorder's `hero` scene (§4.6).

---

## 6. Review log: corrections from the first review

Every item of the first review was checked against the code at `68f13c8`. All were accepted; three were applied
in a different form than proposed, with the reason given. Two more problems found while checking are listed at the
end.

| # | Item | Where | How |
|---|---|---|---|
| 1 | New fixtures crash boot (`state.pads = fixture.pads`) | §1.4.20, §4.1.3 | both: boot guards `if (fixture.pads)`, and every new state extends `one` |
| 2 | `startHubSettings` wipes the `calm` theme | §1.4.20, §4.1.2 | `hubTheme()` skipped when `DATA` |
| 3 | app.js's own orb drawing left in place | §1.4.18 | `cv`, `g`, canvas size, `rot`, `orbSettled`, `drawOrb` deleted |
| 4 | Never-ending animations: calm flicker, busy in the tray | §1.3, §1.4.19b, §1.11 | `animation: none` by name in calm, `html.asleep` from `AuraView.visible` |
| 5 | Orb never settles when muted or hovered | §1.6 | convergence test |
| 6 | One shared scroller | §1.10 | per-page scrollers as today, top and bottom fades |
| 7 | Mica not addressed | §0.3 D8, §1.14 | translucent base under `html.mica`; owner checks in a real run |
| 8 | Long errors unreadable (drag region, no tooltip) | §1.2, §1.5, §1.14 | island `no-drag`, error/warn wrap to 2 lines. Expand-on-click not added: two lines plus a working tooltip cover it with less code |
| 9 | Plain flashes show the pinging live dot | §1.3, §1.4.3, §1.5 | tone `info`, the default for flashes |
| 10 | Same status re-animates | §1.3, §1.5 | `AuraView.status` idempotent |
| 11 | Update chip collides with the island at 940 | §1.5, §1.13, §2.1 | width from measured `--sf-tb-left`; chip ellipsed to 170 px below 1100 px, full text in `title` |
| 12 | Moon formula | §1.7 | spelled out |
| 13 | `#presets` must hold only moons | §1.2.1, §1.7 | decoration as siblings in `#stage` |
| 14 | Arrow keys fire the spark and kick | §1.4.6, §1.11 | spark only when `e.detail > 0`. This also makes Enter/Space quiet: deliberate, keyboard actions do not animate |
| 15 | Canvas up to 1024² | §1.6, §1.14 | backing store capped at 720 px |
| 16 | Two more `REDUCED_MOTION` uses | §1.4.1 | every use, the intro included, plus `openPage`'s local `calm` |
| 17 | `frame` reads the meters' DOM | §1.3, §1.4.17 | `null` label; `metersBlank` flag |
| 18 | LED mask on the scaled `<i>` | §1.7 | mask on `.vm-bar` |
| 19 | Which banks get a curve | §1.2.3, §1.4.7 | dB banks only |
| 20 | «Тон» is ±12 | §1.2.3, §1.4.7 | class `mid`, fill from the middle |
| 21 | «0 дБ» and ±6 lines | §1.2.3, §1.4.7 | drawn by `drawEq` |
| 22 | One-row head | §1.2.3 | partly: `.eq-tools { display: contents }` with explicit grid areas, but `.eq-head` stays one grid cell. Reason: as `display: contents` its name, value and hint would become three grid items and could not share one ellipsis |
| 23 | EQ measured mid-animation | §1.4.7, §1.9 | the open motion has no scale (relative measures stay right), plus `queueEq` again on `transitionend` (`onSheetOpened`) |
| 24 | Build step shows no progress | §1.4.9 | `building` flag |
| 25 | Auto-setup is a no-op during a sample loop | §1.4.9 | the loop is stopped first (chosen over a flash: the user asked for auto-setup) |
| 26 | Verdict has no hide rule | §1.4.9 | rules listed; 30 s for `playing: false` |
| 27 | Guide rule undone by the 2 s poll | §1.4.12 | inside `renderGuide` |
| 28 | Stage relayout triggers unknown to the view | §1.3, §1.7 | `ResizeObserver` on `#stage` |
| 29 | Mute title on install changes | §1.2.2, §1.4.5, §1.4.11 | `renderMuteTitle()` from three places |
| 30 | Checked-but-disabled mute looks muted | §1.2.2, §1.8 | `:checked:not(:disabled)` |
| 31 | `#keysTitle` and `openPage('keys')` | §1.4.13, §1.10 | 52 px margin; `AuraView.safeArea()` |
| 32 | Pad menu under bar and titlebar | §1.2, §1.4.13, §2.4 | z-index 45, clamped to `AuraView.safeArea()` |
| 33 | Dev switch covers the island | §4.1.1 | hidden by default, `Ctrl+Shift+D` |
| 34 | `v-tune` early shot too soon | §1.4.9, §4.1.4, §4.4 | `[dev] tune started` log; early shot at 7.5 s, either phase accepted |
| 35 | Recorder `hero` scene breaks | §0.2, §4.6, §5.8 | listed as known breakage; rewritten with the README gifs later |
| 36 | Keep `.tabs` on `#tabs` | §0.2, §1.2.2 | already required; confirmed against main.js's `[dom]` summary |
| 37 | Fixed dark ink vs a family accent | §1.4.5, §1.14, §4.5 | ink picked by contrast in `applyHubTheme` |
| 38 | Text changes not listed | §2.5 | new table of every intended text change |
| 39 | `fixture.state` re-sync incomplete | §1.4.20, §4.1.2 | `fixture.state` limited to the listed keys |
| 40 | No bridge change | §0.2 | confirmed |
| — | Owner's question: offer Main/Studio as a setting? | §0.3, §5.7 | not now; at most a hidden or experimental «Вид окна» after Сфера has shipped |
| + | Found while checking: the concept's bottom-bar class `bar` collides with today's `.bar` meter rules, which the party level meter `#partyLevel` still uses | §1.2, §1.8 | the bar's class is `sf-bar` |
| + | Found while checking: `openPage` declares a local `const calm`, which would shadow the new `calm()` | §1.4.1 | delete the local one |
