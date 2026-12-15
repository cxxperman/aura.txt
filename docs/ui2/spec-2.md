# Интерфейс 2.0 «Сфера», stage 2: implementation spec

Worktree `C:\Users\mayli\devtxt\aura.txt-ui2`, branch `ui2`, base `68f13c8` (0.34.0) plus the stage-1 work that is
in the worktree now (modified `app/app.js`, `app/dev-fixtures.js`, `app/index.html`, `app/style.css`, new
`app/sfera/`, `docs/ui2/`). Stage 1 (`docs/ui2/spec.md`) built the frame: the island, the «Голос» page with the
orb, the bottom bar with the nest and the dock, the «Тонкая настройка» sheet and the pages 2–7 *in the frame*
with their old content. This stage finishes the other six pages, takes two borrowings from the sibling
concepts, adds the family colour rule and «Цвет сферы», fixes the stage-1 leftovers and the family audit.
Release 0.35.0 ships right after it, so every step below ends at production quality: real data, every state,
no regressions.

The spec is in English. Every Russian UI text is quoted verbatim and must be copied exactly (character for
character: «ёлочки», «…» as one character, « — » with spaces, «ё»).

Sources of truth, in this order:

1. This spec, then stage-1 `docs/ui2/spec.md` where this one is silent (its §0.2 contracts, §1.3 view contract,
   §1.14 platform rules, §4 checks stay in force unless changed here).
2. Concept «Сфера»: `C:\Users\mayli\devtxt\_aura-design\concept-sfera\` (`index.html` lines 180–508 for the six
   pages, 558–612 for the small sheets and the drawer, `style.css` lines 707–1020, `app.js` for the fake
   behaviour). Visual reference only: all its data is fake.
3. Concept «Студия» `…\concept-studio\index.html` lines 110–160 (the chain) and concept «Эволюция»
   `…\concept-evolution\index.html` lines 191–210, `css\evolution.css` lines 427–488, `js\eq.js` (the EQ).
4. The inventory `C:\Users\mayli\devtxt\_aura-design\inventory.md` §4.2–§4.7 (every state and text of today).
5. Today's code in the worktree.

---

## 0. Ground rules

### 0.1 Safety rules (from the task, binding for every builder)

1. Work only inside `C:\Users\mayli\devtxt\aura.txt-ui2` (screenshots go to
   `C:\Users\mayli\devtxt\_aura-design\ui2\shots`). Never touch `C:\Users\mayli\devtxt\aura.txt`,
   `aura.txt-tauri` or `aura.txt-tauri-ai` (other teams work there). `node_modules` and `native\bin` in the
   worktree are junctions to the main checkout: never modify or delete anything inside them. Do not commit,
   push or switch branches.
2. Run the app ONLY as dev runs (temporary profile, never write the module settings):
   `"C:\Users\mayli\devtxt\aura.txt-ui2\node_modules\electron\dist\electron.exe" . --shot=<png> [--tab=<voice|effects|ai|party|sounds|files|setup>] [--size=WxH] [--data=<fixture>] [--zoom=]`,
   from `C:\Users\mayli\devtxt\aura.txt-ui2`, with env `AURA_CLICK=<css selector>` to click partway through,
   `AURA_EARLY_SHOT=<ms>` for an earlier frame (main.js ~11–30, ~116–167; `app/dev-fixtures.js`). Never run
   it without `--shot`/`--test`, never `--probe`, never `npm start`. One run at a time; each exits by itself.
3. Never kill processes by image name (no `taskkill /IM electron.exe` or `Aura.exe`); stop only processes you
   started, by PID.
4. Must stay green: `npm run test:main`, `npm run test:coach`, `npm run test:family`, `node --check` on every
   changed `.js` file, the static checks of §14.1 (they replace stage-1 §4.2), and the family audit:
   `cmd /c "C:\Users\mayli\AppData\Local\Temp\claude\ce9614e6cd69b8a5\d8fc6095-fe9b-4359-b9b9-131fa6895f65\scratchpad\audit-aura.cmd" <out folder under %TEMP%>`
   must report 0 «ошибка» (it builds nothing and starts nothing; it junctions the worktree into a temp root
   and removes only the junction).
5. Do not add npm dependencies. Do not change `preload.js` or the `window.auraSystem` contract (the same page
   will run in a Tauri host with a shim of the same 72 names).

### 0.2 Contracts that must not move

Everything in stage-1 §0.2 still holds (72 bridge names, CSP, the `AuraView` contract, `#status`, `.hero` on
`<main class="world hero" id="world">`, `#intro`/`#introFish i`, `.tabs` with `[aria-selected]`). In addition,
because this stage rewrites the six pages:

| Reader | Reads | Rule for this stage |
|---|---|---|
| `main.js` `[dom]` summary (line 161) | `.tabs [aria-selected=true]`, `.page[hidden]`, `.pad` text, `.catalog-row` count, `.catalog-row .pill`, `.catalog-title` (the first three **in DOM order**), `#catalogNote`, `#status`, `body.className`, `.hero` opacity, `#introFish i` | Catalog rows keep `div.catalog-row` > `.catalog-title`, and the add button keeps class `pill`. Rows shown outside the catalog (the teaser, §5) use their own classes (`div.ct-row` > `button.ct-play` + `span.ct-title` + `button.pill.small`) and must carry **neither** `.catalog-row` **nor** `.catalog-title`: the teaser comes before the drawer in the DOM, so a teaser `.catalog-title` would be what `first` reports. |
| `scripts/record/scenes.js` (dev recorder) | `#presets [data-id="radio"]`, `#sliders .eq-bank.simple .band:nth-child(1) .fader`, `#pads .pad:nth-child(n)`, `#voices .voice:nth-child(11)` (Робот), `#voices .voice:nth-child(16)` (Пещера), tab `setup` | `#voices > .voice` stays the 25 tiles as direct children; the new order (§2.4) keeps «Робот» 11th and «Пещера» 16th. `.band > .fader` stays. |
| `hubSwitch(id)` (app.js 584) | `#id.closest('label')` → first `b` = label, first `small` = hint; `null` when disabled | `#dehum`, `#autostart`, `#autoUpdate` (and stage-1 `#auto`, `#monitor`) stay inside `label.switch` with `span > b + small`, hint texts verbatim. |
| `hubSelect(id)` (app.js 592) | `#id.closest('label')` → first `span` = label; options cut at « — » | `#nsEngine`, `#loudTarget` stay inside `label.field` whose **first** `span` holds only the label text. Any new note goes in a sibling `small`, never inside that span. Option texts stay verbatim. |
| `applyHubSetting` | dispatches `change` on those controls | Their `change` handlers stay. |
| `openPage('keys')` (app.js 2337) | `#keysTitle` and its parent | `#keysTitle` stays the section title of the hotkeys block. |
| Tests (`test:main`, `test:coach`, `test:family`) | the mirrored state file, not the page | The new state key `orbHue` (§10.2) is additive. |

Every id app.js looks up today stays, except the three this spec removes on purpose (`#fxCustom` §2,
`.preset-files` wrapper of `#aiAdd` §3, and nothing else); the id check of §14.1 must print `[]`.

### 0.3 Family rules applied in this stage

- **One view.** «Сфера» only, no layout chooser.
- **Action colour.** Switches, sliders, primary buttons, links, focus underlines use `--sf-act`, which now
  follows the family accent (§10.1). The preset hue stays only on the live parts: orb, room light, ring,
  meters (including the party level bar and the AI load bar), EQ curve, the checked moon, avatars and the
  module art.
- **«Меньше движения»** is owned by core.txt (`hub.theme.reducedMotion`). No toggle of our own (§7.6).
- **Texts.** «вы» lowercase; short and plain; «…», «ёлочки», « — »; sentence case; no English UI words (product
  and site names excepted: Discord, VB-Cable, UwUpad, Clownfish, LUFS); the product is «aura.txt»; today's texts
  verbatim unless the concept improved them (each change is listed per page under «Texts»).
- **Motion** (§11.1): entrance `cubic-bezier(0,0,0,1)` (`--dt-ease-out`) at 167/250/333 ms
  (`--dt-dur-fast/base/slow`); fades 83 ms linear (`--dt-dur-press`); no springs, bounces or overshoot; nothing
  pops in without motion; with reduced motion everything lands at once; no infinite animation while the window
  is hidden (`html.asleep`, `AuraView.visible`).
- **Visuals and keyboard.** Corners 8 px on panels, cards, sheets and menus (`--dt-radius-block`), 4 px on
  controls (`--dt-radius-control`). Type 12/14/20/28 (`caption/body/title/display`), weight 600 instead of bold,
  nothing under 12 px (§11.2). Thin scrollbars. Visible Tab focus. Esc closes, Enter confirms.

### 0.4 Conflicts found while writing this spec, and the default taken

Each of these goes into the hand-over (§15) so the owner can overrule it.

| # | Conflict | Default in this spec |
|---|---|---|
| C1 | The task says «the kit token, orange #F08A4B by default». In kit tokens v0.2.0 (`app/tokens.css`, protected) `--dt-accent` is `var(--dt-blue)` = #0A84FF; the orange is `--dt-brand: #F08A4B`; kit `tokens.json` says `"accent": "blue"`; hub PROTOCOL says `accent: null` = «each app takes its own colour from the tokens». | `--accent: var(--dt-brand)` (orange), as the task says. If the kit's `--dt-accent` was meant, the one-line change is `--accent: var(--dt-accent)` (blue). Contrast: #F08A4B on the dark ink #0B1622 ≈ 7.3:1 (filled buttons keep dark ink); orange text on #1c1c1e ≈ 6.8:1. |
| C2 | `app/engine.js` is protected (stage-1 §4.2), but the audit's «многоточие» and «двойной пробел» at `engine.js:13` come from it. `audit:ok` does **not** silence it: `kit.txt/tools/audit.js` `checkWeb` → `checkText` ignores `audit:ok` (only the C# pass and the family checks honour it). The cause is the one Cyrillic comment inside the `WORKLET_SOURCE` template literal (line 231), which makes the audit treat the whole literal (lines 13–284) as UI text. | Change only that comment to plain English (§12.2). §14.1 allows exactly that one changed line in `app/engine.js`. |
| C3 | Stage-1 motion uses `--sf-spring` (a `linear()` curve that overshoots to 1.038) and durations of 200–900 ms. | Converted everywhere (§11.1). The audit does not flag `linear()`; §14.1 adds a check that does. |
| C4 | Type ramp 12/14/20/28: `.page-title` is 38 px; many 10–13, 15 and 22–24 px sizes; `.v-name` is `clamp(42px, 6.6vh, 62px)`; `.brand sup` (™) is 7 px. | Everything goes on the ramp (§11.2) except `.v-name` (the «Голос» hero name, approved in stage 1, outside the six pages) and the ™ of the logotype. Both flagged. |
| C5 | Corners: stage-1 capsules (`--sf-r-pill`) on the island, chips, the voice-page pills, the dock, tabs and wells. | Stage-2 pages use 8/4 px. The stage-1 capsules stay as approved (flagged); `.pill` on the six pages is 4 px (it already is in `style.css`). |
| C6 | Concept features without real data: «Показать в папке» and play in «Готовые файлы» (no bridge for a saved file's path; `renderFinish` returns only `name` and `seconds`; `preload.js` is frozen); `fit-wave` and `hear-bars` (fake animations); the 109-timbre «avatar number» (fine); the constellation (data exists: `partyPeople`). | «Готовые файлы» is a session list without play or folder buttons; `fit-wave` becomes a static icon; the party level stays the one real bar `#partyLevel`; the constellation is drawn from `partyPeople` (§4). |
| C7 | Drag-and-drop of a voice model onto the AI page (concept text «Перетащите его сюда»): `aiAdd()` opens its own dialog and takes no path. | No drop zone; today's empty text stays. |
| C8 | Visible «Aura» in `main.js` (protected): the save dialog's default name `«<name> — Aura.wav»` (main.js 485–486) and the party window title «Aura — пати». | Out of scope (main.js frozen); listed as a follow-up for the next release. |

---

## 1. Shared frame for the six pages

### 1.1 Files

| File | What changes |
|---|---|
| `app/index.html` | The six `.page` blocks are rewritten (§2–§7); three new sheets (`#custom`, `#partyHow`, `#catalog`); new sprite symbols (§1.4); `<link rel="stylesheet" href="sfera/pages.css">` after `sfera/sfera.css`; the nav label (§12.1). |
| `app/sfera/pages.css` (new) | All styles of the six pages, the small sheets, the drawer, the chain. One section per page, in the order of this spec. |
| `app/sfera/sfera.css` | Page frame (§1.2), sheets (§1.3), accent (§10.1), leftovers (§9), motion and type sweeps (§11). |
| `app/style.css` | Only where an old rule fights the new pages (listed per page under «View code») and the sweeps of §11. |
| `app/sfera/view.js` | Sheets by name, opener focus, autofocus, `--sf-island-b` (§1.3); `AuraView.chain` (§8.1); `AuraView.friends` (§4.5); motion values (§11.1). |
| `app/sfera/orb.js` | The quiet-on floor (§9.4). |
| `app/app.js` | Per page under «Logic changes»; the shared radio-group keys (§1.6); `orbHue` (§10.2); live reduced-motion (§7.6); fixture hooks and dev guards (§1.5); audit texts (§12.1). |
| `app/dev-fixtures.js` | New fixtures and scenarios (§1.5). |
| `app/engine.js` | One comment line (§12.2). Nothing else. |

Protected and untouched: `main.js`, `preload.js`, `family.js`, `hub-client.js`, `app/coach.js`,
`app/party-rtc.js`, `app/party-cable.js`, `app/tokens.css`, `scripts/`.

### 1.2 Page frame

Today (sfera.css 159–179): `.pages` is fixed with `padding-top: 30px`; `#pageTitle` (`h2.page-title`, set by
`showTab` from the tab's text) sits above; each `.page` scrolls on its own with the content column
`max(36px, calc((100% − 920px) / 2))` wide padding, a 16 px top fade and a bottom fade from 100% − 128 px to
100% − 52 px (−196/−120 px and +104 px padding while `#fxChipMini` shows). Keep all of that, and change:

- `.page-title`: `font: 600 28px/1.15 var(--dt-font-display); letter-spacing: -0.02em; padding: 18px <same inline> 4px;`.
  Drop the 780 px override to 34 px (sfera.css 607) — 28 px fits both sizes.
- `.page:not(.page-voice)` entrance: `animation: sfPageIn var(--dt-dur-base) var(--dt-ease-out) var(--dt-dur-press) both;`
  (250 ms after an 83 ms wait, so it lands with the orb's 333 ms flight to the nest, §11.1). Calm: none.
- Every page starts with a lead line `p.page-lead` (14 px, `--sf-ink-2`, max-width 640 px, margin 0 0 16 px).
- An optional warning line `p.page-warn` (role `status`): flex row, 8 px radius, amber tint
  `rgb(255 159 10 / 0.12)`, text `#ffcf8a`, icon `i-warn` 16 px, text span, trailing `button.link` for the fix.
- Cards: `.card` (stage-1 rule in sfera.css: 8 px, the card surface). A card head is `div.card-head` > `b`
  (14 px, 600) + optional `small` (12 px, `--sf-ink-3`) + optional trailing control pushed right
  (`margin-left: auto`).
- Rows inside cards keep today's `.field` and `.switch` rules (style.css 220–268): label 14 px, hint 12 px,
  hairline separators. Inside a two-column grid a select must shrink: `.card .field select { flex: 0 1 260px; min-width: 0; width: auto; }`.
- Section titles keep `.section-title` (14 px, 600, sentence case — remove any `text-transform`).
- `.footnote`: 12 px (was 12.5).
- Two-column grids (AI, party, files) are CSS grid `minmax(0, 1fr) minmax(0, 1fr)` with 16 px gaps. Widths
  (the page's inline padding is `max(36px, (100% − 920px) / 2)`, and a page that scrolls loses its thin
  scrollbar, ≈ 11 px, from the content box):

  | Window | Content column | Each grid column |
  |---|---|---|
  | 940 | 868 px, ≈ 857 px while the page scrolls | ≈ 426 px, ≈ 420 px while it scrolls |
  | 1060 | 920 px, ≈ 909 px while the page scrolls | ≈ 452 px, ≈ 446 px while it scrolls |

  Every card in these grids must fit one layout at ≥ 420 px. The only container query of this stage is the
  friends card's (§4.5), with its threshold between the two sizes.
- **Scroll behind the dock.** Nothing inside a page may be `position: sticky` or have its own scroller (the
  pads' `max-height: 256px` goes, §5). The last row must be able to scroll into the opaque part above the fade:
  the bottom padding of stage 1 already does it; check it with the `*-end` shots (§14.3).
- **No clipping at 940×700.** No element wider than its column; long names ellipsize (`min-width: 0` on flex
  children, `text-overflow: ellipsis` and a `title` with the full text) or wrap with `overflow-wrap: anywhere`.
  The dev overflow check (§1.5) must print `none` on every shot.

### 1.3 Sheets and the drawer

Stage 1 has one sheet (`#fine`) and `sheetOf = (name) => (name === 'fine' ? $('#fine') : null)` (view.js 640).
Change in view.js:

```js
const SHEETS = { fine: '#fine', custom: '#custom', partyHow: '#partyHow', catalog: '#catalog' };
const sheetOf = (name) => (SHEETS[name] ? $(SHEETS[name]) : null);
let opener = null; // the control that opened the sheet: focus goes back to it
function openSheet(name, from = document.activeElement) {
  …as today…
  opener = from instanceof HTMLElement ? from : null;
  // focus: [data-autofocus] inside the sheet if there is one, else its h2 (tabIndex −1) as today
}
function closeSheets(silent = false) {
  …as today…
  // focus back: the opener if it is still connected and not inside an inert/hidden page,
  // else #fineOpen when route === 'voice' (today's behaviour)
}
```

- `AuraView.openSheet(name, opener?)` keeps its contract; the second argument is optional.
- Timings (§11.1): open `translate 333ms var(--sf-ease), opacity 83ms linear`; close
  `translate 167ms var(--sf-ease), opacity 83ms linear`; scrim `opacity 83ms linear`; the hide timer after
  close 180 ms (calm 0); the `onSheetOpened` fallback 400 ms (was 520).
- `.sheet.small`: `width: min(560px, 100% - 40px)`, same centring and animation as `.sheet`.
- **Clear of the island.** Sheets (z 55) sit above the island (z 41), and the island grows: `big` is 40 px,
  a two-line warning or error ≈ 43 px, both together ≈ 55 px. A fixed `top: 38px` would cover its lower part
  where they overlap (at 940 the island spans x 200–740, the drawer x 440–920). view.js keeps the island's
  bottom in a root variable, the same number `safeArea()` uses (also run once in `init`):
  ```js
  const islandBottom = () => root.style.setProperty('--sf-island-b', Math.ceil(Math.max(30, island.getBoundingClientRect().bottom)) + 'px');
  new ResizeObserver(islandBottom).observe(island);
  ```
  Every sheet ends 8 px below it.
- `.sheet` (stage 1): `max-height: calc(100% - var(--sf-island-b, 30px) - 8px - var(--sf-above-bar));` (was
  `100% - 38px - …`, the same overlap for a tall `#fine` at 940×700).
- `.sheet.drawer` (the catalog): `left: auto; right: 20px; translate: 24px 0;` closed, `translate: 0 0` open;
  `top: calc(var(--sf-island-b, 30px) + 8px); bottom: var(--sf-above-bar); width: min(480px, 100% - 40px); max-height: none;`.
  `top` is not transitioned (it follows the island's own 250 ms change frame by frame). Inside: head, a tools
  row, the list as `.sheet-body` (thin scrollbar), a footer.
- `showTab()` already calls `AuraView.closeSheets()`: a sheet never survives a tab change.
- Esc closes any sheet unless a hotkey capture took it (today's rule) or a control inside the sheet handled
  Esc first and called `preventDefault()` (the catalog search, §5.4; view.js already skips
  `e.defaultPrevented`). `[data-close]` closes.
- Stage-1 behaviour, kept on purpose: the scrim (z 50) covers the 30 px drag strip, but the strip's
  `app-region: drag` still wins there, so a click on that strip starts a window drag instead of closing the
  sheet. The window stays movable while a sheet is open; Esc, ✕ and the rest of the scrim close it.

### 1.4 Icons to copy into the sprite (`app/index.html` `<defs>`)

Copy these `<symbol>` elements unchanged (same ids):

- from `concept-sfera\index.html`: `i-play` (29), `i-plus` (32), `i-check` (34), `i-copy` (35), `i-search` (36),
  `i-chevron-right` (38), `i-globe` (41), `i-window` (42), `i-call` (43), `i-signal` (45), `i-volume` (49),
  `i-info` (50), `i-warn` (52), `i-drop` (54), and the 23 effect glyphs `fx-girl` … `fx-shake` (58–80);
- from `concept-studio\index.html`: `i-noise` (25), `i-eq` (26), `i-comp` (27), `i-fx` (16), `i-out` (28)
  (20×20 viewBox, same stroke style).

### 1.5 Dev additions (`app/dev-fixtures.js`, plus `DATA`-gated lines in app.js)

**Fixture hooks in app.js** (each a one-line boundary swap, like `fixture.catalog` today):

```js
const aiStatusNow = () => (fixture?.ai ? Promise.resolve(fixture.ai) : window.auraSystem.aiStatus()); // replaces the 3 calls (3044, 3054, 3172)
// boot, inside `if (fixture)`: if (fixture.files) recentFiles = fixture.files.map((f) => ({ ...f, at: Date.now() + f.at }));
// listPartyApps (3300): the owner's real processes never reach a shot
const apps = await ('partyApps' in (fixture || {}) ? Promise.resolve(fixture.partyApps) : window.auraSystem.partyApps());
```

**Dev guards in app.js** (a `--data` run must never drive real Discord or a real cable, whatever a scenario
puts into `state`):

```js
// tellPartyDiscord() (3587), first line: dev runs never ask main.js (discordSync) and never look for the real cable
if (DATA) return renderPartyDiscord();
// partyCableApply() (3726): `want` gets `!DATA &&` in front, so no dev run ever plays the microphone into a real cable
const want = !DATA && !TEST && !PROBE && state.party && state.partyDiscord && …as today…;
```

With the guard, `partyCableNow` stays its default (no cable) in every dev run: the Discord shots do not depend
on whether VB-Cable is installed on the machine that runs them.

**Base objects** (dev-fixtures.js 98–102 and the `broken` literal at 125): add `ghub: false` to `sysLive`,
`noModule` and `broken.sys`. `pollSystem` merges the real status under the fixture's `sys` (app.js 353) and
main.js fills `ghub` from the real `tasklist`, so without it the `silent`, `misplaced` and broken-state shots
change with whether G HUB is open on the machine. Update the comment at line 101 («The three flags» → «The
flags»).

**`party` fixture** (stage 1, line 127) gains `partyApps` (odd pids: Windows pids are multiples of 4, so a pick
in a dev run can never capture a real process — `partyCapture` just fails with today's note):

```js
partyApps: [
  { pid: 4121, name: 'Spotify', title: 'Spotify Premium' },
  { pid: 7789, name: 'chrome', title: 'Очень длинное название вкладки, которое не помещается в список — YouTube — Google Chrome' },
  { pid: 9003, name: 'Discord', title: '#общий | Сервер друзей — Discord' },
],
```

**New fixtures** (each extends `one` like the stage-1 named states; `sysLive`, `live`, `levels`, `noModule`
as in the file today plus `ghub: false`):

| Name | Content |
|---|---|
| `effects` | `sys: sysLive, levels, state: { ...live, fx: 'robot', voiceF0: 118, g: { ns: 40, pop: 50, clean: 45, dereverb: 0 }, loud: -18, fxKeys: { robot: 'Ctrl+Alt+Shift+PageDown', girl: 'Ctrl+Alt+1', cave: 'F13' } }`, `failedHotkeys: ['Ctrl+Alt+Shift+PageDown']` (`g` is given whole: the fixture state is merged shallowly, `Object.assign`, app.js 4236; `g.ns` and `loud` light the chain's «Шум» and «Выход», §8.3. The boot block that re-syncs controls after the merge, 4235–4245, gains `loudSelect.value = String(state.loud || 0);` beside the `#auto` line, or `#loudTarget` would still show the dev profile's value) |
| `custom` | as `effects` with `fx: 'custom', fxCustom: { pitch: 5, formant: -2, robot: 40, drive: 20, echo: 30, space: 50, trem: 0, phone: 1 }` |
| `aiready` | `sys: sysLive, levels, state: { ...live, aiVoice: 'base', aiSpeaker: 37 }`, `ai: { encoder: true, downloading: null, megabytes: 378, base: { present: true, speakers: 109, downloading: null, megabytes: 111 }, voices: [{ id: 'v1', name: 'Капитан', pitched: true }, { id: 'v2', name: 'Диктор вечерних новостей — модель v2 final (1) очень длинное имя', pitched: false }, { id: 'v3', name: '🔥 Сказочница 🔥', pitched: true }], live: { on: false } }` |
| `ainone` | `sys: sysLive, state: live`, `ai: { encoder: false, downloading: null, megabytes: 378, base: { present: false, speakers: 109, downloading: null, megabytes: 111 }, voices: [], live: { on: false } }` |
| `aidl` | as `ainone` with `downloading: 0.42` and `base.downloading: 0.7` |
| `aiworst` | as `aiready` with 14 voices named from `TITLES` (non-blank, ids `w0…w13`, alternating `pitched`) and `aiVoice: 'w13'` |
| `files` | `sys: sysLive, state: live, levels`, `files: [{ name: 'Обзор игры — озвучка.wav', seconds: 42.4, kind: 'file', at: -4000 }, { name: 'Дубль — Aura.wav', seconds: 65, kind: 'take', at: -600000 }, { name: 'IMG_20250914_183022_HDR_portrait_edited_edited — Aura.wav', seconds: 3599, kind: 'ai', at: -7200000 }, { name: 'я.wav', seconds: 0.4, kind: 'take', at: -61000 }]` |
| `outdated` | `sys: { ...sysLive, outdated: true }, state: live, levels` |
| `misplaced` | `sys: { ...sysLive, misplaced: true, alive: false }, state: live` |
| `silent` | `sys: { ...sysLive, alive: false }, state: live` (the card turns «silent» 6 s after the orb starts) |
| `ghub` | `sys: { ...sysLive, alive: false, detached: true, ghub: true }, state: live` |
| `hue` | `sys: sysLive, levels, state: { ...live, orbHue: 330 }` |
| `accent` | `sys: sysLive, levels, state: live, theme: { accent: '#2D7FF9', reducedMotion: false }` |

Add them to `STATES` in the dev switch with plain labels («Effects», «Custom», «AI ready», «AI none»,
«AI download», «AI worst», «Files», «Outdated», «Misplaced», «Silent», «G HUB», «Hue», «Accent») and to the
comment at the top of the file.

**New scenarios** (hidden buttons pressed by `AURA_CLICK`, as today):

```js
devScrollEnd: () => { const go = () => { const p = document.querySelector('.page:not([hidden])'); if (p) p.scrollTop = p.scrollHeight; }; setTimeout(go, 3000); setTimeout(go, 8000); },
devAiLive: () => { fixture.ai.live = { on: true, ms: 61, worst: 118, late: 3 }; aiLiveOn = true; $('#aiLive').checked = true; renderAi(); },
devPartyHost: () => { partyRole = 'host'; partyCodeNow = 'ABCD-2345'; partyPeople.clear();
  partyPeople.set('a', { name: 'Маша', state: 'on' }); partyPeople.set('b', { name: 'Александра Вишневская-Ковальчик', state: 'asking' }); partyPeople.set('c', { name: 'Дима', state: 'in' }); renderPartyNet(); },
devPartyCrowd: () => { partyRole = 'host'; partyCodeNow = 'ABCD-2345'; partyPeople.clear();
  ['я', 'Bruh', '🔥🔥🔥 СИГМА 🔥🔥🔥', 'صوت مضحك', '王秀英', 'Đặng Thị Ngọc Hân', 'Александра Вишневская-Ковальчик', 'Bruh', 'Маша'].forEach((name, i) => partyPeople.set('p' + i, { name, state: ['on', 'asking', 'in'][i % 3] })); renderPartyNet(); },
devPartyGuest: () => { partyRole = 'guest'; partyGuestIn = false; renderPartyNet('Нашёл пати. Жду, пока хост впустит…'); },
devPartyDiscord: () => { const hold = () => { partyDiscordNow = { available: true, on: true, site: true, found: true, hearing: false }; state.partyDiscord = true; state.partyDiscordWhere = 'browser'; renderPartyDiscord(); }; hold(); setInterval(hold, 500); }, // UI only: with the dev guards above, neither main.js nor a cable is ever asked
devPadPlaying: () => { padPlaying.set({}, String(state.pads[0].id)); markPadsPlaying(); },
devPadMenu: () => { const p = $('#pads .pad'); const r = p.getBoundingClientRect(); p.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 24, clientY: r.top + 20 })); },
devChainEq: () => { AuraView.openSheet('fine'); setTimeout(() => $('#chain [data-stage="eq"]').click(), 600); },
```

(`fixture`, `partyRole`, `partyGuestIn` (§4.4), `partyCodeNow`, `partyPeople`, `partyDiscordNow`, `aiLiveOn`,
`padPlaying` are top-level bindings of app.js; classic scripts share them. Assigning a top-level `let` from
dev-fixtures.js works.)

**Overflow check, on every `--data` run.** In dev-fixtures.js, 12 s after load, log one line:

```js
setTimeout(() => {
  const bad = [];
  for (const el of document.querySelectorAll('.page:not([hidden]) *, .sheet.open *')) {
    if (!el.getClientRects().length || /^(INPUT|SELECT|TEXTAREA|OPTION|svg|use|path)$/i.test(el.tagName)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'inline' || cs.display === 'contents') continue;
    if (el.closest('.vh') || cs.clipPath === 'inset(50%)') continue; // visually hidden labels are 1 px wide on purpose
    const r = el.getBoundingClientRect();
    const clipped = el.scrollWidth > el.clientWidth + 1 && !/auto|scroll/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis';
    if (r.right > innerWidth + 0.5 || r.left < -0.5 || clipped) bad.push(el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + [...el.classList].join('.'));
  }
  console.log('[dev] overflow: ' + (bad.length ? [...new Set(bad)].slice(0, 12).join(' | ') : 'none'));
  const friends = document.querySelector('.page:not([hidden]) #partyFriends');
  if (friends) console.log('[dev] friends: ' + friends.clientWidth + ' px'); // the container query's threshold (§4.5)
}, 12000);
```

It appears as `[renderer] [dev] overflow: …` in the run output. Every shot of §14.3 must print `none`.

### 1.6 Radio groups: arrows, Home/End, roving `tabindex`

Today only `#tabs` and `#presets` (app.js 2354–2365, their own handler, kept) and `#humHz` (3858–3863, a
toggle) answer arrows; `#eqTabs`, `#catalogFeeds` and `#partyWhere` do not. One shared handler in app.js
serves every segmented control and the hue picker: `#eqTabs`, `#humHz` (replaces its own keydown handler),
`#partyWhere`, `#partySrc` (§4.4), `#catalogFeeds` (§5.4), `#orbHue` (§10.2).

```js
// Arrows, Home and End move along a radio group and pick, like a click (each group's click handler does the rest)
const RADIO_GROUPS = ['#eqTabs', '#humHz', '#partyWhere', '#partySrc', '#catalogFeeds', '#orbHue'];
const radiosOf = (group) => [...group.querySelectorAll('[role=radio]')].filter((b) => !b.hidden && !b.disabled);
function rovingTabs(group) { // after every render that sets aria-checked
  const items = [...group.querySelectorAll('[role=radio]')];
  const on = items.find((b) => b.getAttribute('aria-checked') === 'true') || radiosOf(group)[0];
  for (const b of items) b.tabIndex = b === on ? 0 : -1;
}
for (const sel of RADIO_GROUPS) $(sel).addEventListener('keydown', (e) => {
  const items = radiosOf(e.currentTarget);
  const at = items.indexOf(document.activeElement);
  const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
  if (to === undefined || at < 0) return;
  e.preventDefault();
  const next = items[(to + items.length) % items.length];
  next.focus();
  next.click();
});
```

`rovingTabs(group)` is called wherever the group's `aria-checked` is written: `showEqTab`, `renderHumHz`,
`renderPartyDiscord` (`#partyWhere`), `renderPartySrc`, `renderCatalog` and the feed click (`#catalogFeeds`;
with a search query nothing is checked and the first feed takes the tab stop), `renderOrbHue`. Each group is
then one Tab stop. `#voices` (25 tiles in a grid) is not in the list: its tiles stay separate Tab stops, as
today. The loop runs after app.js builds `#eqTabs` (line 966); the other groups are in index.html.

---

## 2. «Эффекты»

### 2.1 Target layout (concept index.html 180–205, style.css 707–743)

1. Lead.
2. Warning line when effects cannot work (no module, or the orb is off), with the fix button.
3. «Примерка» card: icon well, title and text, «Оригинал» hold button, «Примерить» primary.
4. Legend of four groups (coloured dots).
5. Grid of 25 tiles, `repeat(auto-fill, minmax(190px, 1fr))`, 8 px gap (4 columns at both sizes). Tile:
   4 px radius, 34 px icon well tinted by the group hue, name 14 px/600, hint 12 px, key badge top-right.
   Checked tile: group-hue tint and border, as today's `.voice[aria-checked='true']`.
6. «Свой» opens the small sheet «Свой голос» with the eight knobs.

### 2.2 States (inventory §4.2)

| State | What shows |
|---|---|
| Module installed, orb on | No warning. |
| No module | Warning «Нужен модуль в микрофоне: встройте его на вкладке «Настройки».» + «Открыть настройки». Tiles stay clickable (today's behaviour). |
| Module, orb off | Warning «Включите сферу — эффекты накладываются на обработанный голос.» + «Включить». |
| An effect picked | Tile checked; `#fxChipMini` in the nest (stage 1) shows the name; the page's bottom fade and padding follow stage 1. |
| Fitting | «Закончить» filled (`.live`), card ring in the action colour, text «Играет ваша запись. Нажимайте голоса — она сразу зазвучит по-новому. «Оригинал» возвращает ваш настоящий голос, пока его держите.» |
| No take yet | «Примерить» starts «Записать пробу» (today's code). |
| Key capture | The tile's hint reads «Нажмите сочетание… Esc — отмена». |
| Key refused | Badge red (`kbd.failed`), title «… (занята другой программой)». |
| «Свой» | Sheet with 8 knobs; values live. |

### 2.3 Markup (`app/index.html`)

```html
<div class="page page-fx" data-page="effects" hidden>
  <p class="page-lead">Меняют ваш голос для всех программ сразу. Правый клик по голосу — назначить клавишу.</p>
  <p class="page-warn" id="fxNote" role="status" hidden><svg class="i" aria-hidden="true"><use href="#i-warn"/></svg><span id="fxNoteText"></span><button type="button" class="link" id="fxNoteDo"></button></p>
  <div class="card fit" id="fitCard">
    <span class="fit-ico" aria-hidden="true"><svg class="i"><use href="#i-wave"/></svg></span>
    <div class="fit-text"><b>Примерка на своём голосе</b><small id="fitText"></small></div>
    <button type="button" class="pill hold" id="compareFit" disabled title="Удерживайте, чтобы услышать необработанный микрофон"><svg class="i"><use href="#i-compare"/></svg><span class="pill-lab">Оригинал<small>удерживайте</small></span></button>
    <button type="button" class="pill prominent" id="fitBtn">Примерить</button>
  </div>
  <div class="fx-legend" aria-hidden="true"><span class="g-pitch"><i></i>Высота и возраст</span><span class="g-char"><i></i>Персонажи</span><span class="g-space"><i></i>Пространство</span><span class="g-tech"><i></i>Техника</span></div>
  <div class="voices-grid" id="voices" role="radiogroup" aria-label="Готовый голос"></div>
</div>
```

and a new small sheet after `#fine`:

```html
<section class="sheet small" id="custom" role="dialog" aria-modal="false" aria-labelledby="customTitle" hidden>
  <header class="sheet-head">
    <div><h2 id="customTitle">Свой голос</h2><p>Соберите эффект из ручек. Слышно сразу, если идёт «Примерка».</p></div>
    <div class="sheet-tools">
      <button type="button" class="pill sm hold" id="compareCustom" disabled title="Удерживайте, чтобы услышать необработанный микрофон"><svg class="i"><use href="#i-compare"/></svg><span class="pill-lab">Оригинал<small>удерживайте</small></span></button>
      <button type="button" class="pill sm" id="fitCustom">Примерить</button>
    </div>
    <button type="button" class="x big" data-close aria-label="Закрыть" title="Закрыть · Esc"><svg class="i"><use href="#i-close"/></svg></button>
  </header>
  <div class="sheet-body"><div class="fx-knobs sliders" id="fxKnobs"></div></div>
</section>
```

The head carries its own «Оригинал» and «Примерить» because an open sheet makes `#pages` inert (view.js
`cover()`): `#compareFit` and `#fitBtn` cannot be reached while the knobs are turned. Same pattern as
`#compare2`/`#sample2` in `#fine`.

Kept ids: `#fitText`, `#compareFit`, `#fitBtn`, `#fxNote`, `#voices`, `#fxKnobs`. Removed: `#fxCustom` (the
inline block). New: `#fxNoteText`, `#fxNoteDo`, `#fitCard`, `#custom`, `#customTitle`, `#compareCustom`,
`#fitCustom`.

### 2.4 Logic changes (app.js)

- **VOICES order** (app.js 1853): reorder the object so tiles come in groups while the recorder's positions
  hold (11 = robot, 16 = cave):
  `none, girl, guy, kid, higher, lower, helium, chipmunk, giant` (pitch) ·
  `demon, robot, alien, ghost, mutant` (char) ·
  `hall, cave, underwater, chorus, clone, shaky` (space) ·
  `phone, radio, megaphone, atari` (tech) · `custom`.
  Add `group: 'pitch' | 'char' | 'space' | 'tech'` to each (none and custom: no group).
  **Intended visible side effect:** every list built from `Object.entries(VOICES)` follows the new order — the
  tray menu «Эффект ▸» (`reportToTray`, app.js 837) and the hub's `aura.effects` items (app.js 637), so core.txt
  shows the effects in the same groups. Nothing reads positions there; ids and names are unchanged (§15).
- **Tile colour**: `--c` from the group (`pitch` 205, `char` 285, `space` 38, `tech` 165 → `hsl(H 75% 58%)`);
  none and custom keep `#8e8e93`. Icons: `SYMBOLS` entries for the 23 voices take the concept glyphs
  (§1.4) by id: `girl→fx-girl, guy→fx-boy, kid→fx-kid, higher→fx-up, lower→fx-down, helium→fx-helium,
  chipmunk→fx-chip, giant→fx-giant, demon→fx-demon, robot→fx-robot, alien→fx-alien, ghost→fx-ghost,
  mutant→fx-dice, phone→fx-phone, radio→fx-radio, megaphone→fx-megaphone, atari→fx-console, cave→fx-cave,
  hall→fx-church, underwater→fx-water, chorus→fx-choir, clone→fx-clones, shaky→fx-shake`; none keeps `mic`,
  custom keeps `sliders`. Build the icon as `<svg class="i"><use href="#fx-…"/></svg>` (static markup).
- Each tile gets `b.dataset.id = id` (for AURA_CLICK and tests; harmless).
- `custom.hint`: «Соберите из ручек» (was «… ниже»; the knobs are no longer below).
- Tile click: `selectVoice(id); if (id === 'custom') AuraView.openSheet('custom', b);`. Global hotkeys and the
  hub `effects.set` never open the sheet.
- `renderVoices()` (2003):
  - remove `$('#fxCustom').hidden = …`;
  - the note: `const problem = …` as today; then
    `$('#fxNote').hidden = !problem; $('#fxNoteText').textContent = problem; $('#fxNoteDo').textContent = !sys.installed ? 'Открыть настройки' : 'Включить'; $('#fxNoteDo').hidden = !problem;`
    (the default text «Слышат все программы…» is gone: the lead says it);
  - `#fitCard` gets `.on` when `engine.sampleMode` (in `renderFit`).
- `#fxNoteDo` click: no module → `showTab('setup')`; else `setPower(true)` (app.js 537).
- If the «Свой» sheet is open and the effect changes away from `custom` (hotkey, hub, chip ✕), close it.
- **The sheet's own tools.** `HOLD_BTNS` (app.js 1281) gains `#compareCustom`, so it holds exactly like the
  other three (`.held`, pointer and keyboard). The power list that enables them (app.js 845) gains
  `#compareCustom`. `renderFit()` writes `#fitCustom` too: same text («Примерить» / «Закончить») and the same
  `.live` class as `#fitBtn`. `#fitCustom` click → `$('#fitBtn').click()` (one handler; with no take yet it
  records «Записать пробу» first, as today).

### 2.5 View code (`pages.css`)

- `.fit`: grid `auto minmax(0,1fr) auto auto`, gap 14 px, padding 14 px 16 px, margin-bottom 18 px; `.fit-ico`
  36 px square, 8 px radius, `rgb(255 255 255 / 0.06)`; `.fit.on` `box-shadow: inset 0 0 0 1px var(--sf-act)`
  (83 ms linear). At 940 px the text wraps; the buttons never shrink (`flex: none`, `white-space: nowrap`).
- `.fx-legend`: flex, gap 16 px, 12 px `--sf-ink-3`, dot 8 px circle `hsl(var(--g) 75% 58%)`; classes set `--g`.
- `.voice`: radius `var(--dt-radius-control)`; `.voice-icon` 34 px, radius 8 px; `.voice b` 14 px/600 one line
  with ellipsis; `.voice small` 12 px, two lines max; `kbd` 12 px (§11.2), `max-width: 50%`, ellipsis. With the
  longest badge («Ctrl+Alt+Shift+PageDown» shortened by `shortKey`) the name must not run under the badge:
  the text column gets `padding-right` equal to the badge's width only when a badge is shown
  (`.voice:has(kbd:not([hidden])) .voice-text { padding-right: 56px; }`).
- style.css: delete `.fx-custom` rules; keep `.sliders`/`.slider` for `#fxKnobs`.

### 2.6 Texts

New: «Меняют ваш голос для всех программ сразу. Правый клик по голосу — назначить клавишу.» ·
«Открыть настройки» · «Включить» · «Высота и возраст» · «Персонажи» · «Пространство» · «Техника» ·
«Свой голос» · «Соберите эффект из ручек. Слышно сразу, если идёт «Примерка».» · «Соберите из ручек».
Gone: «Готовые голоса» (section title), «Слышат все программы. Правый клик по голосу — назначить клавишу.»
The sheet's tools reuse today's texts («Оригинал», «удерживайте», the hold title, «Примерить», «Закончить»).
Everything else verbatim.

### 2.7 Shots (template §14.3; ◆ = also at 940×700 with suffix `-small`)

| Name | Args / env | Must show |
|---|---|---|
| `fx-live` ◆ | `--tab=effects --data=live` | Title «Эффекты» 28 px; lead; no warning; «Примерка» card with «Примерить» filled in the accent and «Оригинал» enabled; legend; 25 tiles in 4 columns, «Обычный голос» checked; «Робот» 11th, «Пещера» 16th; no chip in the nest. |
| `fx-robot` ◆ | `--tab=effects --data=effects` | «Робот» checked in the violet group tint with badge «Ctrl+Alt+Shift+PageDown» shortened and red; «Девушка» badge; «Пещера» badge «F13»; nest chip «Робот»; fit text mentions «118 Гц». Names never run under badges. |
| `fx-robot-end-small` | `--tab=effects --data=effects --size=940x700`, `AURA_CLICK='#devScrollEnd'` | Scrolled to the end: the last tile row is fully readable above the fade and clear of the nest chip. |
| `fx-off` | `--tab=effects --data=off` | Amber line «Включите сферу — эффекты накладываются на обработанный голос.» + «Включить». |
| `fx-nomodule` | `--tab=effects --data=nomodule` | Amber line «Нужен модуль в микрофоне: встройте его на вкладке «Настройки».» + «Открыть настройки». |
| `fx-custom` ◆ | `--tab=effects --data=custom`, `AURA_CLICK='#voices [data-id="custom"]'` | Small sheet «Свой голос» over a scrim, «Оригинал удерживайте» (enabled) and «Примерить» in its head, 8 knobs (Тон +5, Тембр −2, …, Трубка «да»), ✕; focus on the title; dock above the scrim. At 940 the head's text wraps, the two tools and ✕ stay on one line. |
| `fx-fit` | `--tab=effects --data=live`, `AURA_CLICK='#fitBtn'` | Either the recording of a take (island «Говорите…») or the fitting: «Закончить» filled, the card ringed, the playing text. Plays sound on the headphones. |

---

## 3. «ИИ-голоса»

### 3.1 Target layout (concept index.html 209–287, style.css 744–797)

1. Lead.
2. Hero card: avatar (56 px circle, hue from the voice), eyebrow «Выбран голос», the voice's name, the live
   hint, a load bar while live, and the switch «Говорить этим голосом в микрофон» on the right.
3. Two columns: left «Голоса» card (list, «Добавить голос…» in its head); right «Преобразовать запись» card
   and the engine card (state badge, title, text, progress bar, «Скачать, N МБ»).
4. Status footnote `#aiNote`, then the two legal footnotes (kept on the page: the CC BY attribution must stay
   visible — the concept's «Права на голоса» sheet is not used).

### 3.2 States (inventory §4.3)

| State | Engine card | Hero | List |
|---|---|---|---|
| No component (`!encoder`) | badge `i-download`; «Нужен компонент для ИИ-голосов»; «Модель, которая понимает, что сказано в записи. 378 МБ, скачивается один раз с huggingface.co.»; «Скачать, 378 МБ» filled | name «Голос не выбран», avatar «?», switch disabled | as data says |
| Downloading | text «Скачиваю… 42 %»; bar at 42 %; button «Скачиваю…» disabled | same | same |
| Ready | badge `i-check` (green); «Нейросеть готова»; «Преобразование идёт на вашем компьютере, на видеокарте, если она есть. Ничего никуда не отправляется.»; no button | selected voice | — |
| Open voices not downloaded | — | — | row «Открытые голоса», «109 тембров, бесплатно», button «Скачать, 111 МБ» / «Скачиваю… 70 %» |
| Open voices present | — | «Открытые голоса · тембр 37», avatar «37» | radio, «тембр 37 из 109», stepper − [37] + |
| Own voices | — | its name, avatar = first letter | radio, name, «свой голос · с высотой» / «свой голос · без высоты», «Убрать» |
| No own voices | — | — | today's empty text (verbatim) under the open voices row |
| Live | — | card ringed in the action colour; `#aiLiveText` with today's live sentence; load bar «61 мс из 240» (amber when `worst > 240` or `late > 0`) | — |
| Busy (converting, listening) | — | — | `#aiTry`/`#aiFile` disabled as today; progress in `#aiNote` |

### 3.3 Markup

```html
<div class="page page-ai" data-page="ai" hidden>
  <p class="page-lead">Нейросеть говорит за вас чужим голосом. Всё считается на вашем компьютере, ничего никуда не уходит.</p>
  <div class="card ai-hero" id="aiHero">
    <span class="ava big" id="aiAva" aria-hidden="true"></span>
    <div class="ai-hero-text">
      <span class="eyebrow">Выбран голос</span>
      <b id="aiName"></b>
      <small id="aiLiveText">Собеседники слышат выбранный голос вместо вашего, с опозданием около полсекунды. Перед нейросетью голос очищается настройками вкладки «Голос»: шумодав, гул, паузы, громкость. Нужна видеокарта; окно aura.txt должно оставаться открытым.</small>
      <div class="ai-load" id="aiLoad" hidden aria-hidden="true"><span>Расчёт</span><span class="bar ai-load-bar"><i id="aiLoadBar"></i></span><span id="aiLoadV"></span></div>
    </div>
    <label class="switch ai-go"><span><b>Говорить этим голосом в микрофон</b></span><input type="checkbox" id="aiLive"><i></i></label>
  </div>
  <div class="ai-grid">
    <div class="card ai-voices">
      <div class="card-head"><b>Голоса</b><button type="button" class="link" id="aiAdd"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg>Добавить голос…</button></div>
      <div class="ai-list" id="aiVoices"></div>
    </div>
    <div class="ai-col">
      <div class="card ai-convert">
        <div class="card-head"><b>Преобразовать запись</b></div>
        <small class="card-sub">сначала очистка из вкладки «Голос», потом нейросеть — как вживую</small>
        <label class="field gain"><span>Высота <b id="aiPitchVal">0</b></span><input type="range" id="aiPitch" min="-12" max="12" step="1" value="0"></label>
        <div class="field"><span>Ваша запись из «Примерки»</span><button type="button" class="pill" id="aiTry">Послушать этим голосом</button></div>
        <div class="field"><span>Аудио или видео с диска</span><button type="button" class="pill" id="aiFile">Выбрать файл…</button></div>
      </div>
      <div class="card ai-engine" id="aiEngine">
        <span class="ai-badge" aria-hidden="true"><svg class="i"><use id="aiBadge" href="#i-download"/></svg></span>
        <div class="ai-engine-text"><b id="aiEngineTitle"></b><small id="aiEngineText"></small><span class="bar dl-bar" id="aiDlBar" hidden><i></i></span></div>
        <button type="button" class="pill prominent" id="aiGet" hidden></button>
      </div>
    </div>
  </div>
  <p class="footnote" id="aiNote" role="status"></p>
  <p class="footnote">«Открытые голоса» — базовая модель проекта RVC (лицензия MIT), обученная на открытом наборе записей VCTK (CC BY 4.0). Это не голоса известных людей.</p>
  <p class="footnote" id="aiRights">Добавляйте только голоса, на которые у вас есть права: свой собственный, придуманного персонажа или голос человека, который дал согласие. Подделывать голос реального человека без его разрешения нельзя — за это отвечаете вы.</p>
</div>
```

Kept ids: `#aiEngine`, `#aiEngineTitle`, `#aiEngineText`, `#aiGet`, `#aiAdd`, `#aiVoices`, `#aiRights`,
`#aiLive`, `#aiLiveText`, `#aiPitch`, `#aiPitchVal`, `#aiTry`, `#aiFile`, `#aiNote`. New: `#aiHero`, `#aiAva`,
`#aiName`, `#aiLoad`, `#aiLoadBar`, `#aiLoadV`, `#aiBadge`, `#aiDlBar`. Removed: the `.preset-files` wrapper
around `#aiAdd` and the «Вживую»/«Голоса»/«Преобразовать запись» section titles.

### 3.4 Logic changes

- `aiStatusNow()` (§1.5) replaces the three `window.auraSystem.aiStatus()` calls.
- `renderAi()`:
  - engine card: `#aiBadge` href `#i-check` when `s.encoder`, else `#i-download`; `#aiEngine.classList.toggle('ready', s.encoder)`;
    `#aiDlBar.hidden = s.downloading == null`; its `i` gets `style.transform = scaleX(s.downloading)` (CSSOM, as
    `#partyLevel` does). Texts verbatim.
  - rows: `label.ai-voice` > `input[type=radio][name=aiVoice]` + `span.ava[aria-hidden="true"]` + `span.vr-text`
    > `b` + `small` + trailing control (the avatar sits inside the radio's label: without `aria-hidden` its
    letters become part of the radio's name). Avatar text: open voices «ОГ» (row) / the speaker number (hero); own voice: the first
    grapheme of the trimmed name, upper-cased (`Array.from(name.trim())[0]?.toUpperCase() || '?'`); hue:
    `hueOf(name)` (app.js 1500), set with `style.setProperty('--h', …)`.
  - open voices, present: `small` = `тембр ${state.aiSpeaker} из ${s.base.speakers}`; trailing
    `span.stepper` > `button[data-d="-1"][aria-label="Предыдущий тембр"]` «−» + `input.ai-speaker`
    (type number, as today, `aria-label="Номер тембра"`) + `button[data-d="1"][aria-label="Следующий тембр"]` «+».
    The buttons call `preventDefault()` (they sit in a label), clamp to `0…speakers−1`, select `base`, save,
    `aiLiveSet` when live (today's `change` logic, shared). The shared step then updates the row's `small` and
    calls `renderAiHero(s)`, so `#aiName` («Открытые голоса · тембр N») and the hero avatar follow — the same
    for the number input's `change` (app.js 3085).
  - open voices, absent: `small` «109 тембров, бесплатно» (today's text); trailing download pill as today.
  - own voice: `small` «свой голос · с высотой» / «свой голос · без высоты»; trailing `button.link.quiet`
    «Убрать». The radio's `change` calls `renderAiHero(s)` (today it only saves — the hero must follow).
  - empty own list: today's `p.ai-empty` text, verbatim, after the open voices row.
  - `renderAiHero(s)`: `#aiName` = `Открытые голоса · тембр ${state.aiSpeaker}` | the own voice's name |
    «Голос не выбран» (no encoder or no voice); `#aiAva` text/hue as above; `#aiHero.classList.toggle('on', aiLiveOn)`.
- Live tick (app.js 3042–3052): keep the `#aiLiveText` sentence verbatim; also
  `#aiLoad.hidden = !s.live.ms; #aiLoadBar.style.transform = scaleX(min(1, ms / 240)); #aiLoadV.textContent = `${s.live.ms} мс из 240`;`
  and `#aiLoad.classList.toggle('warn', s.live.worst > 240 || s.live.late > 0)`. When live stops:
  `#aiLoad.hidden = true` and `#aiLiveText` back to `AI_LIVE_IDLE`. `setAiLive(false)` already resets the text
  (3032); the path where the worker stops by itself (3045–3049) does not. That path gets everything
  `setAiLive(false)` does after the bridge call: `#aiLiveText` = `AI_LIVE_IDLE`, `#aiLoad.hidden = true`,
  `renderAiHero(s)` (drops `#aiHero.on`) and `syncMic()` (the live voice no longer keeps the capture in the
  tray), besides today's `aiLiveOn = false`, unchecking, `pushSystem()` and the note.
  `AI_LIVE_IDLE` is read from the markup at load (3020): the idle sentence must stay in `#aiLiveText` in
  index.html, as in §3.3.
- `setAiLive(on)` calls `renderAiHero` at the end.

### 3.5 View code (`pages.css`)

- `.ai-hero`: grid `56px minmax(0,1fr) auto`, gap 16 px, padding 16 px, margin-bottom 16 px; `.ai-hero.on`
  `box-shadow: inset 0 0 0 1px var(--sf-act)`. `#aiName` 20 px/600 one line, ellipsis, `title` = full name.
  `.eyebrow` 12 px `--sf-ink-3`. `.ai-go` is a `label.switch` without the separator line; at 940 px its text
  stays one line (`white-space: nowrap`) and the hint column wraps.
- `.ai-load`: flex, gap 8 px, 12 px; `.ai-load-bar` 120×4 px, 2 px radius, track `rgb(255 255 255 / 0.08)`, fill
  `hsl(var(--hue) 90% 65%)` (a meter: hue); `.warn` fill `#ff9f0a`.
- `.ava`: 32 px circle, `hsl(var(--h) 45% 30%)` background, `hsl(var(--h) 90% 82%)` text 12 px/600; `.ava.big` 56 px, 20 px text.
- `.ai-grid`: two columns, gap 16 px, `align-items: start`. `.ai-list` rows 48 px min, hairlines; names one line
  with ellipsis; the stepper 28 px buttons (4 px radius), the number input 44 px centred, no spin buttons
  (`::-webkit-inner-spin-button { display: none }`).
- `.ai-engine`: grid `32px minmax(0,1fr) auto`; badge 32 px circle; `.ready .ai-badge` green tint
  `rgb(48 209 88 / 0.16)` + `#30d158`; `.dl-bar` full width 4 px, fill `--sf-act` (a progress of an action).
- style.css: delete `.ai-voice` rules that fight the new rows (`style.css` ~355–366), keep `accent-color` for
  radios but switch it to `var(--sf-act)`.

### 3.6 Texts

New: «Нейросеть говорит за вас чужим голосом. Всё считается на вашем компьютере, ничего никуда не уходит.» ·
«Выбран голос» · «Голос не выбран» · «Открытые голоса · тембр N» · «Расчёт» · «N мс из 240» · «тембр N из 109»
(was «тембр № из 109») · «свой голос · с высотой» / «свой голос · без высоты» (was «с высотой» / «без высоты») ·
«Предыдущий тембр» · «Следующий тембр». Gone: section titles «Голоса» (now the card head, same word),
«Вживую», «Преобразовать запись» (now the card head, same words). Everything else verbatim.

### 3.7 Shots

| Name | Args / env | Must show |
|---|---|---|
| `ai-ready` ◆ | `--tab=ai --data=aiready` | Hero: avatar «37», «Выбран голос», «Открытые голоса · тембр 37», idle hint, switch off (enabled, accent track on hover only). Left: «Открытые голоса» checked with «тембр 37 из 109» and the stepper; «Капитан» «свой голос · с высотой» + «Убрать»; the long name one line with ellipsis; «🔥 Сказочница 🔥». Right: convert card; engine card green check «Нейросеть готова». Both footnotes. |
| `ai-none` ◆ | `--tab=ai --data=ainone` | Engine card «Нужен компонент для ИИ-голосов», «…378 МБ…huggingface.co.», «Скачать, 378 МБ» filled. Open voices «109 тембров, бесплатно» + «Скачать, 111 МБ». Empty own-voice text. Hero «Голос не выбран», switch disabled; «Послушать этим голосом» and «Выбрать файл…» disabled. |
| `ai-dl` | `--tab=ai --data=aidl` | «Скачиваю… 42 %», bar at 42 %, «Скачиваю…» disabled; open voices «Скачиваю… 70 %» disabled. |
| `ai-live` ◆ | `--tab=ai --data=aiready`, `AURA_CLICK='#devAiLive'` | Hero ringed, switch on, load bar «61 мс из 240» amber (3 late), hint «В эфире. На каждые 240 мс звука уходит 61 мс расчёта (в худшем случае 118); не успел 3 раз — звук прерывался.» |
| `ai-worst-small` | `--tab=ai --data=aiworst --size=940x700`, `AURA_CLICK='#devScrollEnd'` | 15 rows, the 14th own voice checked; every name on one line; scrolled to the end, footnotes readable above the fade. |

---

## 4. «Пати»

### 4.1 Target layout (concept index.html 290–359, app.js 1260–1320, style.css 798–916)

Two columns.

- **Left**
  1. Card «Что слушаем»: a two-way segmented control «Сайт | Программа». The «Сайт» pane has the address row
     (globe icon, `#partyUrl`, «Открыть»/«Перейти») and the window row (thumbnail, `#partyTitle`, «Закрыть»).
     The «Программа» pane has the `#partyApp` select. Under both: «Что услышат друзья» with the real level bar.
  2. Card «Пати через Discord»: the switch with a short hint and its status line, «Где открыт сайт», and the
     cable block (browser only).
  3. Card of three tool rows: «Проверить связь», «Сигнал в микрофон», «Как это устроено» (opens the sheet).
- **Right**: card «Друзья» with a live tag, the constellation, the idle form or the code block / guest status,
  the members, a foot with the IP warning and «Закрыть пати»/«Выйти». While Discord mode is on, a veil covers
  the card: «Пати по коду недоступна» + text + «Выключить режим Discord».
- Status footnote `#partyNote` under the columns.

The concept's third segment «Через Discord» is not used: Discord mode is not a source (the site or program
stays the source), it changes who the friends are. Showing it as its own card keeps every state visible.

### 4.2 States (inventory §4.4)

| Area | States |
|---|---|
| Source | Site, window closed («Окно закрыто», «Открыть» filled, no «Закрыть») · window open (page title, «Перейти», «Закрыть») · program picked (pane «Программа» selected, select shows it) · capture unavailable (select disabled with «Захват программ появится после обновления модуля») · address errors in `#partyNote` |
| Level | `#partyLevel` live (hue) · zero |
| Discord | off · each status line of `renderPartyDiscord` (9 texts) · window vs browser · cable missing / present / not picked / failed / default-device warning / CABLE hint |
| Friends | idle form · creating («Создаю пати…») · host with code, members asking / connecting / on · guest steps (4 statuses) · closed / refused · Discord veil |
| Tools | check running («Проверяю связь, до 15 секунд…», button disabled) · beep sent |

### 4.3 Markup

```html
<div class="page page-party" data-page="party" hidden>
  <p class="page-lead">Друзья слышат то же, что и вы, а их голоса звучат в вашем микрофоне.</p>
  <div class="party-grid">
    <div class="party-left">
      <div class="card party-src">
        <div class="card-head"><b>Что слушаем</b></div>
        <div class="segmented party-seg" id="partySrc" role="radiogroup" aria-label="Что слушаем">
          <button type="button" role="radio" data-src="site"><svg class="i" aria-hidden="true"><use href="#i-globe"/></svg>Сайт</button>
          <button type="button" role="radio" data-src="app"><svg class="i" aria-hidden="true"><use href="#i-window"/></svg>Программа</button>
        </div>
        <div class="src-pane" id="partyPaneSite">
          <label class="field addr"><span class="vh">Сайт</span><svg class="i" aria-hidden="true"><use href="#i-globe"/></svg><input type="text" class="party-url" id="partyUrl" placeholder="например, nekto.me/audiochat" spellcheck="false" autocomplete="off"><button type="button" class="pill prominent" id="partyOpen">Открыть</button></label>
          <div class="field win-row"><span class="win-thumb" aria-hidden="true"><i></i><i></i><i></i></span><span id="partyTitle">Окно закрыто</span><button type="button" class="pill" id="partyClose" hidden>Закрыть</button></div>
        </div>
        <div class="src-pane" id="partyPaneApp" hidden>
          <label class="field"><span>Звук программы</span><select id="partyApp"><option value="">Не выбрана — источник: окно пати</option></select></label>
        </div>
        <div class="field hear"><span>Что услышат друзья</span><div class="bar party-bar"><i id="partyLevel"></i></div></div>
      </div>
      <div class="card party-dc">
        <label class="switch" for="partyDiscord"><span><b>Пати через Discord</b><small>Собеседник на сайте слышит вас вместе со звонком, друзья смотрят демонстрацию окна. Без кода, адресов никто не видит.</small><small class="party-discord-status" id="partyDiscordStatus" role="status" hidden></small></span><input type="checkbox" id="partyDiscord"><i></i></label>
        <div class="field" id="partyWhereRow"><span>Где открыт сайт</span><div class="segmented party-where" id="partyWhere" role="radiogroup" aria-label="Где открыт сайт"><button type="button" role="radio" data-where="window">В окне пати</button><button type="button" role="radio" data-where="browser">В моём браузере</button></div></div>
        <label class="field" id="partyCableRow" hidden><span>Виртуальный кабель</span><select id="partyCableId"></select></label>
        <div class="field" id="partyCableNeed" hidden><span class="party-cable-note" id="partyCableNote"></span><button type="button" class="pill" id="partyCableGet">Скачать VB-Cable</button></div>
        <p class="footnote" id="partyCableHint" hidden></p>
        <p class="footnote warn" id="partyCableDefault" hidden>Кабель выбран в Windows устройством по умолчанию — верните в параметрах звука свой микрофон и наушники, иначе звук пойдёт не туда.</p>
      </div>
      <div class="card list party-tools">
        <button type="button" class="tool" id="partyCheck"><span class="tool-ico" aria-hidden="true"><svg class="i"><use href="#i-signal"/></svg></span><span><b>Проверить связь</b><small>до 15 секунд: смогут ли друзья подключиться напрямую</small></span><svg class="i chev" aria-hidden="true"><use href="#i-chevron-right"/></svg></button>
        <button type="button" class="tool" id="partyBeep"><span class="tool-ico" aria-hidden="true"><svg class="i"><use href="#i-volume"/></svg></span><span><b>Сигнал в микрофон</b><small>два коротких тона тем же путём, что голоса друзей</small></span><svg class="i chev" aria-hidden="true"><use href="#i-chevron-right"/></svg></button>
        <button type="button" class="tool" id="partyHowOpen" aria-haspopup="dialog" aria-controls="partyHow"><span class="tool-ico" aria-hidden="true"><svg class="i"><use href="#i-info"/></svg></span><span><b>Как это устроено</b><small>окно пати, куки, сайт в своём браузере, безопасность</small></span><svg class="i chev" aria-hidden="true"><use href="#i-chevron-right"/></svg></button>
      </div>
    </div>
    <div class="card party-friends" id="partyFriends">
      <div class="card-head"><b>Друзья</b><span class="live-tag" id="partyTag"><i></i><span id="partyTagText">пати закрыта</span></span></div>
      <div class="constellation" id="partyStars" aria-hidden="true" hidden></div>
      <div class="party-idle" id="partyIdle">
        <p class="note">Создайте пати и отправьте код друзьям — или войдите по коду друга.</p>
        <input type="text" class="party-url party-name" id="partyName" maxlength="24" placeholder="Ваше имя" aria-label="Ваше имя" spellcheck="false" autocomplete="off">
        <div class="party-join"><input type="text" class="party-url party-code" id="partyCode" maxlength="9" placeholder="КОД-ПАТИ" aria-label="Код пати" spellcheck="false" autocomplete="off"><button type="button" class="pill" id="partyJoin">Войти</button></div>
        <button type="button" class="pill prominent big" id="partyCreate">Создать пати</button>
      </div>
      <div class="party-live" id="partyLive" hidden>
        <span id="partyStatus"></span>
        <button type="button" class="pill" id="partyCopy" title="Скопировать код" hidden><svg class="i" aria-hidden="true"><use href="#i-copy"/></svg><span class="copy-lab">Скопировать код</span></button>
      </div>
      <div class="members" id="partyMembers"></div>
      <div class="party-foot">
        <p class="warn-line"><svg class="i" aria-hidden="true"><use href="#i-warn"/></svg>Участники видят IP-адреса друг друга. Впускайте только тех, кому доверяете.</p>
        <button type="button" class="pill" id="partyLeave" hidden>Выйти</button>
      </div>
      <div class="dc-veil" id="partyCodeOff" hidden><svg class="i" aria-hidden="true"><use href="#i-call"/></svg><b>Пати по коду недоступна</b><span>Пока включена «Пати через Discord», друзья смотрят демонстрацию окна в звонке, а код не нужен.</span><button type="button" class="pill" id="partyDiscordOff">Выключить режим Discord</button></div>
    </div>
  </div>
  <p class="footnote" id="partyNote" role="status"></p>
</div>
```

and the small sheet:

```html
<section class="sheet small" id="partyHow" role="dialog" aria-modal="false" aria-labelledby="partyHowTitle" hidden>
  <header class="sheet-head">
    <div><h2 id="partyHowTitle">Как устроена пати</h2><p>Коротко о том, что видят и слышат друзья.</p></div>
    <button type="button" class="x big" data-close aria-label="Закрыть" title="Закрыть · Esc"><svg class="i"><use href="#i-close"/></svg></button>
  </header>
  <div class="sheet-body prose">
    <h3>Окно пати</h3>
    <p>Сайт открывается в отдельном окне aura.txt, со своим входом и своими куки, отдельно от вашего браузера. Обычно страница не трогается: в неё ничего не добавляется. В режиме «Пати через Discord» с сайтом в окне пати aura.txt подменяет на странице микрофон, чтобы сайт слышал звонок, и больше ничего не меняет; с сайтом в вашем браузере окно пати не трогается вовсе. Собеседник на сайте слышит ваш микрофон — с обработкой aura.txt, звуками и голосами друзей.</p>
    <h3>Пати через Discord</h3>
    <p>Собеседник на сайте слышит ваш голос вместе со звонком Discord. Друзьям в Discord включите демонстрацию окна с сайтом со звуком — так они услышат сайт. Без кода и без прямого соединения: IP-адреса никто не видит. Если сайт в окне пати aura.txt, при переключении страница в нём загрузится заново.</p>
    <h3>Друзья по коду</h3>
    <p>Создайте пати и отправьте код друзьям — они входят по нему из своей aura.txt, а вы решаете, кого впустить. Друзья слышат то, что звучит в окне пати; их голоса попадают в ваш микрофон. Друг друга вы слышите как обычно — в Discord или в комнате.</p>
    <h3>Безопасность</h3>
    <p><b>Пати по коду небезопасна.</b> Компьютеры соединяются напрямую, поэтому каждый участник видит IP-адреса остальных. Звук зашифрован, но адрес не скрыть. Впускайте только тех, кому доверяете.</p>
  </div>
</section>
```

The sheet texts are today's footnotes and the Discord switch hint, verbatim except «Aura» → «aura.txt» (§12.1).

Kept ids: `#partyUrl`, `#partyTitle`, `#partyClose`, `#partyOpen`, `#partyApp`, `#partyLevel`, `#partyDiscord`,
`#partyDiscordStatus`, `#partyWhereRow`, `#partyWhere`, `#partyCableRow`, `#partyCableId`, `#partyCableNeed`,
`#partyCableNote`, `#partyCableGet`, `#partyCableHint`, `#partyCableDefault`, `#partyIdle`, `#partyName`,
`#partyCode`, `#partyCheck`, `#partyJoin`, `#partyCreate`, `#partyLive`, `#partyStatus`, `#partyCopy`,
`#partyLeave`, `#partyMembers`, `#partyCodeOff`, `#partyBeep`, `#partyNote`. New: `#partySrc`,
`#partyPaneSite`, `#partyPaneApp`, `#partyHowOpen`, `#partyFriends`, `#partyTag`, `#partyTagText`,
`#partyStars`, `#partyDiscordOff`, `#partyHow`, `#partyHowTitle`. `#partyCableNote` loses its static text (it
is always written by `renderPartyDiscord`).

### 4.4 Logic changes

- **Source segment.** UI state `partySrcView` (`'site' | 'app'`), initial `partyAppPid ? 'app' : 'site'`.
  `renderPartySrc()` sets `aria-checked` on `#partySrc` buttons and `hidden` on the two panes. Clicking
  «Сайт» while a program is captured sets `#partyApp.value = ''` and dispatches `change` (today's handler stops
  the capture and goes back to the window), then shows the pane. Clicking «Программа» only shows its pane; the
  source changes when a program is picked. Today `listPartyApps()` runs only on the select's `pointerdown` and
  `focus` (app.js 3306–3307; `showTab('party')` only calls `renderParty`): keep both, and also call it
  explicitly whenever the «Программа» pane is shown (the click, and the initial render when `partySrcView` is
  `'app'`), so the list and the disabled «Захват программ появится после обновления модуля» state are there
  before the user touches the select. Arrows, Home and End: the shared radio-group handler (§1.6).
- **Source dropped by itself.** `renderPartySrc()` also runs wherever `partyAppPid` falls back to 0 without the
  user's own pick: on `capture-ended` (app.js 3555) and with the section switched off (3571) set
  `partySrcView = 'site'` first (the program is gone, the window is the source again; the note explains it);
  when `startAppCapture` fails (3287) keep `partySrcView = 'app'` (the user is choosing; the select is back on
  «Не выбрана — источник: окно пати» and `#partyNote` says why). No path leaves the «Программа» pane showing a
  program that is no longer captured.
- **Tag.** `renderPartyNet()` also sets `#partyTag`/`#partyTagText` from the role and an explicit guest flag
  (never from the status text): `let partyGuestIn = false;` — set `false` where the guest starts
  (`partyRole = 'guest'`, app.js 3498) and in `partyStop()`, set `true` in `onPeer` when
  `partyRole === 'guest' && s === 'connected'` (3456, before its `renderPartyNet(…)`). No role → «пати закрыта»
  (class `wait` off, grey dot); host → «пати открыта» (green dot); guest with `!partyGuestIn` → «подключаюсь»
  (class `wait`, blinking dot); guest with `partyGuestIn` → «в пати» (green).
- **Host code.** Replace the `innerHTML` line with a code block built by DOM:
  `#partyStatus` = `span.code-lab` «Код пати — отправьте друзьям» + `span.code` with `partyCodeNow`. Guest:
  `#partyStatus` text as today (the statuses are unchanged).
- **Leave button.** `#partyLeave.hidden = !partyRole`; text «Закрыть пати» for the host, «Выйти» for the guest.
- **Members.** `renderPeople()` rows: `div.party-member[data-state]` > `span.ava[aria-hidden="true"]` (first grapheme, `hueOf`) +
  `span.m-text` > `b` name (ellipsis, `title`) + `small` state text (verbatim: «хочет войти» / «на связи» /
  «соединяется…») + actions (verbatim buttons). After the list, `AuraView.friends({ role: partyRole, people })`
  draws the constellation (§4.5).
- **Veil.** `renderPartyDiscord()` keeps `$('#partyCodeOff').hidden = !code` and makes everything under the
  veil unreachable: `for (const el of $('#partyFriends').children) if (el.id !== 'partyCodeOff') el.inert = code;`
  (otherwise `#partyName`, `#partyCode`, `#partyCopy`, `#partyLeave` and the member buttons stay in the Tab
  order behind it). `#partyDiscordOff` click: `#partyDiscord.checked = false` + dispatch `change`.
- **Enter.** Enter in `#partyCode` clicks `#partyJoin` (app.js 3529, keep); Enter in `#partyUrl` opens (today).
- **Tool rows.** `#partyCheck` and `#partyBeep` keep their click handlers. `#partyCheck`'s handler (app.js
  3522–3528) disables `e.target`: with icons and spans inside the button that is often a child, so change both
  lines to `e.currentTarget`. While the check runs the row is `disabled` and its `small` reads «Проверяю связь,
  до 15 секунд…» (restore the hint after).
- **Sheet.** `#partyHowOpen` → `AuraView.openSheet('partyHow', btn)`.

### 4.5 View code

- `AuraView.friends({ role, people })` in view.js renders `#partyStars` (hidden when `!role`): an `svg.links`
  (viewBox 0 0 100 100, `preserveAspectRatio="none"`) with one `line` per shown friend from the centre star
  «Вы» (50, 54) to a slot, and `span.star` elements positioned by class `.slot-1` … `.slot-5`
  (CSS `left/top`: 20%/30%, 80%/62%, 62%/16%, 26%/80%, 84%/24% — no inline style attribute; SVG line
  coordinates are attributes). Host: up to 5 friends; with 6 or more the 5th slot is a «+N» star. Guest: one
  star «Хост». Line classes: `on` (state on: solid hue), `ask` (asking: dashed, the star's avatar pulses),
  `wait` (in/connecting: dashed dim). Star: `.ava` + `b` name (max-width 84 px, ellipsis). «Вы» is a small
  orb-like radial gradient in `--hue`.
- Infinite animations: the asking pulse (`sfAsk`, 1.6 s) and the «подключаюсь» blink (`sfBlink`, existing)
  only; both are in the calm list and paused by `html.asleep`. No `flow` dash animation.
- `pages.css`: `.party-grid` two columns, `align-items: start`; `.party-left` column gap 16 px;
  `.party-seg` full width, 4 px radius segments; `.addr` row: icon, input flex 1, button; `.win-row` thumb
  44×28 px (8 px radius, three bars); `.hear` bar 6 px, fill `hsl(var(--hue) 90% 65%)` (style.css `.bar i`
  switches from `--accent` to the hue: it is a meter); `.tool` rows 56 px, icon well 32 px, chevron;
  `.party-friends` `position: relative; min-height: 420px; padding: 0;` (its parts carry their own 16 px
  inline padding, as in the concept); `.constellation` height 150 px; `.code-block`
  code 20 px/600 letter-spacing 0.06em; `.members` rows 52 px; `.party-foot` hairline top, flex,
  warn-line 12 px amber; `.dc-veil` absolute inset 0, card background at 0.94, centred column, 8 px radius.
- **The friends card's container query** (the only one of this stage). `.party-friends { container: friends / inline-size; }`.
  With no padding on the card its content box is the grid column: ≈ 420–426 px at 940, ≈ 446–452 px at 1060
  (§1.2). Threshold in between: `@container friends (max-width: 436px) { … }`, which fires at 940 only. Inside
  it, and nowhere else: member rows put their action buttons on a second line under the name
  (`.party-member` becomes a grid `32px minmax(0, 1fr)` with the actions in column 2, row 2, left-aligned), so a
  long name keeps the whole width; `#partyCopy` shows its icon only (its text sits in `span.copy-lab`, which the
  query hides visually with the `.vh` technique, so it stays the button's accessible name; the button has
  `title="Скопировать код"`). The dev overflow check prints the measured width (§1.5); if it differs from
  these numbers, the threshold moves to the midpoint of the two sizes' widths: it must fire at 940 and not at
  1060.
- style.css: remove the old `.party-actions`, `.party-member` rules that conflict; `.party-url` keeps its focus
  underline in `--sf-act`.

### 4.6 Texts

New: «Друзья слышат то же, что и вы, а их голоса звучат в вашем микрофоне.» · «Что слушаем» · «Сайт» ·
«Программа» · «Звук программы» (was «Или звук программы») · «В окне пати» (was «В окне пати Aura») · the short
Discord hint «Собеседник на сайте слышит вас вместе со звонком, друзья смотрят демонстрацию окна. Без кода,
адресов никто не видит.» · «до 15 секунд: смогут ли друзья подключиться напрямую» · «Сигнал в микрофон» (was
the card title, same) · «два коротких тона тем же путём, что голоса друзей» · «Как это устроено» · «окно пати,
куки, сайт в своём браузере, безопасность» · «Как устроена пати» · «Коротко о том, что видят и слышат друзья.» ·
the four `h3` · «пати закрыта» · «пати открыта» · «подключаюсь» · «в пати» · «Создайте пати и отправьте код
друзьям — или войдите по коду друга.» · «Код пати — отправьте друзьям» · «Закрыть пати» · «Участники видят
IP-адреса друг друга. Впускайте только тех, кому доверяете.» · «Пати по коду недоступна» · «Пока включена «Пати
через Discord», друзья смотрят демонстрацию окна в звонке, а код не нужен.» · «Выключить режим Discord» ·
«Вы» · «Хост» · «+N». Gone: «Окно пати», «Друзья» section titles (the card head keeps «Друзья»), the amber
«небезопасно: участники видят IP-адреса друг друга» (replaced by the foot line), «Проверка», «Проверить» (the
tool row is the button), the old `#partyCodeOff` text. All status and error texts verbatim.

### 4.7 Shots

| Name | Args / env | Must show |
|---|---|---|
| `party-idle` ◆ | `--tab=party --data=party` | Lead; «Что слушаем» with «Сайт» selected, address field with the placeholder, «Открыть» filled, «Окно закрыто», level bar empty; Discord card off with «Где открыт сайт» «В окне пати» selected; three tool rows; «Друзья» «пати закрыта», idle form, «Создать пати» filled; IP warning line; no «Aura» anywhere. |
| `party-host` ◆ | `--tab=party --data=party`, `AURA_CLICK='#devPartyHost'` | Tag «пати открыта»; constellation «Вы» + Маша (solid line), Александра… (dashed, pulsing), Дима (dim); code block «Код пати — отправьте друзьям» «ABCD-2345» + copy button; members with «на связи», «хочет войти» + «Отказать»/«Впустить» (filled), «соединяется…» + «Убрать»; «Закрыть пати». Long name ellipsized. At 1060 (`[dev] friends:` ≈ 446–452 px): the wide layout — member actions on the name's line, «Скопировать код» with its text. At 940 (`-small`, ≈ 420–426 px): the narrow layout of §4.5 — actions under the name, the copy button icon-only. |
| `party-crowd-small` | `--tab=party --data=party --size=940x700`, `AURA_CLICK='#devPartyCrowd'` | 4 stars + «+5»; 9 member rows with RTL, CJK, emoji names, none overflowing; scroll stays smooth. |
| `party-guest` | `--tab=party --data=party`, `AURA_CLICK='#devPartyGuest'` | Tag «подключаюсь» (blinking dot), constellation «Вы» — «Хост» dashed, status «Нашёл пати. Жду, пока хост впустит…», «Выйти». |
| `party-discord` ◆ | `--tab=party --data=party`, `AURA_CLICK='#devPartyDiscord'` | Discord switch on, status «Нужен виртуальный звуковой кабель» (the dev guard keeps the real cable out, §1.5), «В моём браузере» selected, cable row, cable note («…aura.txt его не устанавливает…»), «Скачать VB-Cable»; veil over «Друзья» with «Выключить режим Discord»; «Войти»/«Создать пати» disabled and inert under it (the veil's button is the only control of the card). |
| `party-how` | `--tab=party --data=party`, `AURA_CLICK='#partyHowOpen'` | Small sheet «Как устроена пати» with four headed paragraphs, «aura.txt» everywhere, ✕. |
| `party-app` | `--tab=party --data=party`, `AURA_CLICK='#partySrc [data-src="app"]'` | «Программа» selected, «Звук программы» select enabled, showing «Не выбрана — источник: окно пати» (the pane's own `listPartyApps()` already ran on the fixture's three programs, §4.4). Never the machine's real processes. |

---

## 5. «Звуки»

### 5.1 Target layout (concept index.html 362–386, 601–612, style.css 917–960, 662–692)

1. Head row: lead on the left; volume (speaker icon + slider) and «Стоп» on the right.
2. «Мои звуки» row: count on the left; «Из файла…», «Из Clownfish», «Найти звук» on the right.
3. Pads grid with no scroller of its own (the page scrolls). Empty state card with the same buttons' text.
4. Catalog teaser card: «Каталог», one-line subtitle, three rows of the current feed, «Весь каталог».
5. Catalog drawer from the right: title, search + feeds, the list, footer «Показать ещё» / note / «Каталог: UwUpad».

### 5.2 States (inventory §4.5)

Pads: none (empty card) · one · 12 with keys, refused keys, duplicates («№2»), long, RTL, CJK, emoji names ·
150 · playing (one or several) · dragging with drop markers · menu open · key capture in the menu · module
missing (warn flash on play, verbatim) · file errors (verbatim flashes).
Catalog: loading «Загружаю…» · rows (18+, громкий, duration, likes) · previewing (■) · adding «Скачиваю…» ·
added «Добавлен» · more · end (no «Показать ещё») · nothing found «Ничего не нашлось.» · offline «UwUpad не
отвечает. Проверьте интернет и попробуйте ещё раз.»

### 5.3 Markup

```html
<div class="page page-sounds" data-page="sounds" hidden>
  <div class="page-head">
    <p class="page-lead">Звук идёт в микрофон и вам в наушники — даже когда сфера выключена.</p>
    <span class="head-tools">
      <label class="pad-volume" title="Громкость звуков в микрофоне и у вас в ушах"><svg class="i" aria-hidden="true"><use href="#i-volume"/></svg><span class="vh">Громкость</span><input type="range" id="padVolume" min="0" max="100" step="1"></label>
      <button type="button" class="pill" id="padStop"><svg class="i" aria-hidden="true"><use href="#i-stop"/></svg>Стоп</button>
    </span>
  </div>
  <div class="section-title soundboard-head">
    <span>Мои звуки</span><small id="padsCount"></small>
    <span class="soundboard-tools">
      <button type="button" class="pill small" id="padAdd">Из файла…</button>
      <button type="button" class="pill small" id="padClown" title="Переносит звуки из плеера Clownfish Voice Changer, если он установлен">Из Clownfish</button>
      <button type="button" class="pill small" id="catalogOpen" aria-haspopup="dialog" aria-controls="catalog"><svg class="i" aria-hidden="true"><use href="#i-search"/></svg>Найти звук</button>
    </span>
  </div>
  <div class="pads" id="pads"></div>
  <p class="pads-empty card" id="padsEmpty">Здесь будут ваши звуки: добавьте их из каталога или из файла. Нажатие проигрывает звук в микрофон — его слышат все программы — и вам в наушники. Обработку голоса для этого включать не нужно. Первые девять включаются ещё и по Ctrl+Alt+1…9, даже из игры.</p>
  <div class="card catalog-teaser" id="catalogTeaser">
    <div class="card-head"><b>Каталог</b><small>тысячи звуков из UwUpad, добавляются одним нажатием</small><button type="button" class="link" id="catalogAll" aria-haspopup="dialog" aria-controls="catalog">Весь каталог</button></div>
    <div class="ct-rows" id="ctRows"></div>
  </div>
</div>
```

and the drawer:

```html
<section class="sheet drawer" id="catalog" role="dialog" aria-modal="false" aria-labelledby="catalogTitle" hidden>
  <header class="sheet-head">
    <div><h2 id="catalogTitle">Каталог звуков</h2><p>Прослушиваете только вы — в микрофон звук не идёт.</p></div>
    <button type="button" class="x big" data-close aria-label="Закрыть" title="Закрыть · Esc"><svg class="i"><use href="#i-close"/></svg></button>
  </header>
  <div class="drawer-tools">
    <input type="search" class="search" id="catalogSearch" placeholder="Поиск: мем, игра, фраза" autocomplete="off" spellcheck="false" aria-label="Поиск звуков" data-autofocus>
    <div class="catalog-feeds segmented" id="catalogFeeds" role="radiogroup" aria-label="Подборка">
      <button type="button" role="radio" data-feed="popular">Популярное</button>
      <button type="button" role="radio" data-feed="trending">В тренде</button>
      <button type="button" role="radio" data-feed="latest">Новое</button>
    </div>
  </div>
  <div class="sheet-body"><div class="catalog-list" id="catalogList"></div></div>
  <footer class="drawer-foot"><button type="button" class="pill small" id="catalogMore" hidden>Показать ещё</button><span id="catalogNote"></span><button type="button" class="link" id="catalogSite">Каталог: UwUpad</button></footer>
</section>
```

Kept ids: `#padVolume`, `#padStop`, `#padAdd`, `#padClown`, `#pads`, `#padsEmpty`, `#catalogFeeds`,
`#catalogSearch`, `#catalogList`, `#catalogMore`, `#catalogNote`, `#catalogSite`. New: `#padsCount`,
`#catalogOpen`, `#catalogTeaser`, `#catalogAll`, `#ctRows`, `#catalog`, `#catalogTitle`.

### 5.4 Logic changes

- `#catalogOpen`, `#catalogAll` → `AuraView.openSheet('catalog', btn)`. `loadCatalog()` still runs on the
  first `showTab('sounds')` (the teaser needs it) and is a no-op if already started.
- **Rows.** `renderCatalog()` builds the drawer rows exactly as today (`div.catalog-row` > `button.catalog-play`
  + `span.catalog-title` + `span.catalog-meta` + `button.pill.small`), with one change: the play glyph «▶»/«■»
  becomes `<svg class="i"><use href="#i-play"/></svg>` / `#i-stop` (aria-label verbatim «Прослушать «…»»).
  It then builds the teaser from the first three items with the same builder under a flag `{ teaser: true }`,
  which changes every class (§0.2): `div.ct-row` > `button.ct-play` + `span.ct-title` + `button.pill.small`,
  no meta — never `catalog-row`, `catalog-title` or `catalog-play`. The teaser hides while the catalog is
  loading or empty or failed (`#catalogTeaser.hidden`), so its note is the drawer's.
- **Two play buttons per item.** The first three items now have a play button in the drawer and one in the
  teaser, but `catalogPlays` (app.js 2173) holds one button per id, so `markPreview()` would update only the
  last one built. Make it `Map<id, Set<button>>`: `renderCatalog()` clears it once, the builder does
  `(catalogPlays.get(item.id) ?? catalogPlays.set(item.id, new Set()).get(item.id)).add(play)`, and
  `markPreview()` walks every button of every set: `use` href `#i-stop` / `#i-play` and class `on` by
  `catalog.previewing === id`.
- **Focus across the rebuild.** Today's rule (app.js 2208 and 2251: remember the index of the focused button in
  `#catalogList`, focus its successor after `replaceChildren`) applies to `#ctRows` too, with its own index:
  after «Добавить» in the teaser the focus lands on the rebuilt teaser row, not on `body`.
- **Count.** `renderPads()` writes `#padsCount`: `''` for 0, else `N звук|звука|звуков` (Russian plural:
  1, 21 → звук; 2–4, 22–24 → звука; else звуков; 11–14 → звуков).
- `#padStop` changes from `pill small` to `pill` with an icon; its handler (`stopPads`, app.js 1812) is unchanged. `#padsEmpty.hidden = pads.length > 0`.
- **Playing.** New `markPadsPlaying()`: `.playing` on each pad whose id is in `new Set(padPlaying.values())`;
  called from `renderPads()`, when `playPad` adds a source (1777), when a source ends (1772), and inside
  `stopLocalPad()` (1695–1704) right after `padPlaying.clear()`. That last call is needed: «Стоп», the hub's
  `sounds.stop` and every catalog preview (`playLocal(…, exclusive)`) clear `padPlaying` there, and the
  stopped sources' `ended` callbacks only arrive later (or not at all if the context is suspended), so the
  rings must not wait for them.
- **Search.** Enter in `#catalogSearch` runs the search at once (skips the 450 ms debounce). Esc: view.js
  closes the sheet on `document` `keydown` and calls `preventDefault()`, which also cancels the browser's own
  «clear the search field», so the native behaviour never happens. Add a `keydown` handler on
  `#catalogSearch` (it runs before the event reaches `document`): on Esc with a non-empty value →
  `clearTimeout(searchTimer); e.target.value = ''; catalog.query = ''; e.preventDefault(); loadCatalog(true);`
  (view.js skips events with `defaultPrevented`, so the drawer stays open). Esc in the empty field is not
  handled there and closes the drawer as usual.
- **Pads FLIP** (1584–1590): durations 250 ms, easing `cubic-bezier(0,0,0,1)` (§11.1).

### 5.5 View code

- `.page-head`: flex, `align-items: center`, gap 16 px; the lead takes the rest; `.head-tools` `flex: none`.
  `.pad-volume input` 120 px.
- `.soundboard-head`: flex, wrap; `small` 12 px `--sf-ink-3`; tools pushed right; at 940 px the row stays one
  line (three small pills ≈ 330 px).
- `.pads`: grid `repeat(auto-fill, minmax(150px, 1fr))`, gap 8 px, **no `max-height`, no `overflow`** (delete
  style.css 316–320's height and scroller). `.pad`: 56 px min-height, radius `var(--dt-radius-control)`; name
  two lines with `overflow-wrap: anywhere`; keep the hue stripe. `.pad.playing`: `box-shadow: inset 0 0 0 1px
  hsl(var(--h) 85% 62%)` and the stripe 4 px (83 ms linear) — no infinite animation.
- `.pads-empty.card`: 14 px text, padding 16 px.
- `.catalog-teaser`: margin-top 20 px; `.ct-row` 40 px rows: `.ct-play` 28 px (same look as `.catalog-play`,
  through a shared selector list), `.ct-title` one line ellipsis with `title` and `dir="auto"`, add pill.
- Drawer list rows (`.catalog-row`): 52 px, play 32 px circle (`--sf-act` icon), title one line ellipsis with
  `title`, meta 12 px below, the add pill on the right; `.catalog-play.on` filled `--sf-act` with dark ink.
- `.drawer-tools`: grid `minmax(0,1fr)`, gap 10 px, padding 0 20 px 10 px; the feeds segmented full width.
- `.drawer-foot`: flex, gap 12 px, hairline top, padding 10 px 20 px; `#catalogNote` 12 px, flex 1.
- `.menu` (pad menu): radius 8 px; buttons 4 px.

### 5.6 Texts

New: «Звук идёт в микрофон и вам в наушники — даже когда сфера выключена.» · «Найти звук» · «N звук/звука/звуков»
· «Каталог» card head (same word) · «тысячи звуков из UwUpad, добавляются одним нажатием» · «Весь каталог» ·
«Каталог звуков» · «Прослушиваете только вы — в микрофон звук не идёт.» Changed: the empty text «…добавьте
их из каталога или из файла.» (was «из каталога ниже»). The visible «Громкость» label becomes visually hidden
(icon + title). Everything else verbatim.

### 5.7 Shots

| Name | Args / env | Must show |
|---|---|---|
| `s-worst` ◆ | `--tab=sounds --data=worst` | Head with volume and «Стоп»; «Мои звуки» «12 звуков» and three pills; 12 pads: the 40-char name in two lines, the unbreakable name wrapped, «я», emoji, `<b>…` literal, diacritics, CJK, RTL; red badges on refused keys; «№2» on the duplicate «Bruh»; teaser with three rows. `[dom]` `rows` = the drawer's row count (12), `added` = «Добавить». |
| `s-empty` ◆ | `--tab=sounds --data=empty` | No count; the empty card with the new text; teaser hidden (empty catalog). |
| `s-many-end-small` | `--tab=sounds --data=many --size=940x700`, `AURA_CLICK='#devScrollEnd'` | No inner scroller; scrolled to the end: the teaser card above the fade. |
| `s-catalog` ◆ | `--tab=sounds --data=worst`, `AURA_CLICK='#catalogOpen'` | Drawer from the right over a scrim: «Каталог звуков», search focused (caret), feeds «Популярное» selected, rows with icon play buttons, long titles ellipsized, meta «18+ · громкий · …», «Добавить»; footer «Показать ещё», «Каталог: UwUpad». |
| `s-catalog-empty` | `--tab=sounds --data=empty`, `AURA_CLICK='#catalogOpen'` | Drawer with «Ничего не нашлось.» in the footer, no «Показать ещё». |
| `s-playing` | `--tab=sounds --data=one`, `AURA_CLICK='#devPadPlaying'` | «Bruh» pad ringed in its hue. |
| `s-menu` | `--tab=sounds --data=worst`, `AURA_CLICK='#devPadMenu'` | Pad menu (8 px radius) with the name field, «Клавиша: …», «Убрать звук» in red, inside the window. |

---

## 6. «Записи»

### 6.1 Target layout (concept index.html 389–419, style.css 961–995)

1. Lead.
2. Two cards side by side: the drop zone (icon, title, text, «Выбрать файл…» primary) and the take card (big
   round record button, title, text, a live level bar and the time while recording).
3. «Готовые файлы» card: the files saved in this session (processed files, takes, AI conversions), newest
   first. Hidden while empty. No play and no «Показать в папке» (C6).
4. Status footnote `#filesNote`.

### 6.2 States (inventory §4.6)

Drop zone idle / file over (`.over`, accent tint) / busy (reading, processing — footnote texts verbatim) /
done / errors. Take idle / recording (red, time counting, level moving) / saved / errors («Сначала включите
сферу…», «Микрофон сейчас не открывается…», «Не получилось сохранить дубль.»). Renderer missing
(«Обработчик файлов не найден — переустановите aura.txt.»). Recent list: empty (hidden) / 1 / many, with long
names.

### 6.3 Markup

```html
<div class="page page-files" data-page="files" hidden>
  <p class="page-lead">Готовый файл с тем же звуком, что идёт в эфир: для роликов, озвучки и подкастов.</p>
  <div class="files-grid">
    <div class="card file-drop" id="fileDrop">
      <span class="drop-ico" aria-hidden="true"><svg class="i"><use href="#i-drop"/></svg></span>
      <b>Перетащите сюда аудио или видео</b>
      <small>Получите WAV с тем же звуком, что идёт в эфир: шумодав, эквалайзер, компрессор, громкость. Оригинал не меняется.</small>
      <button type="button" class="pill prominent" id="filePick">Выбрать файл…</button>
    </div>
    <div class="card take" id="takeCard">
      <button type="button" class="rec-big" id="takeBtn" aria-label="Записать дубль"><i></i></button>
      <b id="takeTitle">Записать дубль</b>
      <small id="takeText">То, что сейчас слышат другие программы, — сразу в WAV. Удобно для озвучки роликов.</small>
      <div class="take-live" id="takeLive" hidden aria-hidden="true"><span class="bar take-bar"><i id="takeLevel"></i></span><span id="takeTime">0:00</span></div>
    </div>
  </div>
  <div class="card recent" id="recentCard" hidden>
    <div class="card-head"><b>Готовые файлы</b><small>за этот запуск</small></div>
    <ul class="rec-list" id="recList"></ul>
  </div>
  <p class="footnote" id="filesNote" role="status"></p>
</div>
```

Kept: `#fileDrop`, `#filePick`, `#takeBtn`, `#filesNote`. New: `#takeCard`, `#takeTitle`, `#takeText`,
`#takeLive`, `#takeLevel`, `#takeTime`, `#recentCard`, `#recList`.

### 6.4 Logic changes

- **Take** (app.js 2975–3009): nothing writes `takeBtn.textContent` any more — it would wipe the `<i>` inside
  `.rec-big`. Two lines go: the timer's text (2988: the 250 ms timer now writes only `#takeTime`) and
  `takeBtn.textContent = 'Записать дубль'` in `rec.onstop` (2995, deleted). The words live only in
  `#takeTitle` and in `#takeBtn`'s `aria-label`. Instead:
  start → `#takeCard.classList.add('live')`, `#takeBtn` `aria-label` «Остановить», `#takeTitle` «Идёт запись»,
  `#takeLive.hidden = false`, `#takeTime` = `m:ss` of the elapsed time; stop (in `rec.onstop`, where 2994–2995
  are today) → `#takeCard.classList.remove('live')`, `#takeTitle` and `aria-label` back to «Записать дубль»,
  `#takeLive.hidden = true`. The level: the frame loop, only while a take records, sets
  `#takeLevel.style.transform = scaleX(level)` from the same eased `level` it gives the orb.
- **Recent list.** `let recentFiles = []` (session only, never saved). Push `{ name: res.name, seconds:
  res.seconds, kind, at: Date.now() }` on every success: `processFile` (kind `file`), the take (`take`, in
  `rec.onstop` after `res.ok`), and the AI file (`ai`): the `#aiFile` handler (app.js 3204–3220) saves it with
  `renderFinish` and reports «Готово: «…», N с.» at 3219 — push there when `res.ok`. (`aiRun` only converts;
  `#aiTry` plays the result and saves nothing.) Keep the newest 20.
  `renderRecent()`: `#recentCard.hidden = !recentFiles.length`; rows `li` > `span.rec-ico` (`i-file`,
  `i-record`, `i-ai`) + `span.rec-text` > `b` name (one line, ellipsis, `title` = full name, `dir="auto"`) +
  `small` `${kindText} · ${dur} · ${ago}`.
  - kind: «обработанный файл» / «дубль» / «ИИ-голос»;
  - duration: under 60 s `N с` (round, at least 1); else `M мин SS с` (`1 мин 05 с`);
  - ago: under 60 s «только что»; under 60 min `N минуту|минуты|минут назад`; else `в HH:MM` (local time).
  - A 30 s timer refreshes the «ago» texts only while the «Записи» page is shown (start in `showTab('files')`,
    stop on leaving).
- `filesNote` texts stay verbatim (one fixed: «…переустановите aura.txt.», §12.1).

### 6.5 View code

- `.files-grid`: two columns, gap 16 px, equal height (`align-items: stretch`).
- `.file-drop`: centred column, gap 8 px, padding 24 px 20 px, dashed 1 px border `rgb(255 255 255 / 0.16)`;
  `.over` → `background: var(--sf-act-soft); border-color: var(--sf-act)` (83 ms linear).
- `.take`: centred column; `.rec-big` 64 px circle, `rgb(255 69 58 / 0.14)` ring, inner `i` 24 px red circle;
  `.take.live .rec-big i` becomes a 20 px rounded square (167 ms ease-out); focus ring as other buttons.
  `.take-bar` 160×4 px red fill; `#takeTime` 14 px tabular.
- `.recent`: margin-top 16 px; rows 48 px with hairlines; icon well 28 px.

### 6.6 Texts

New: «Готовый файл с тем же звуком, что идёт в эфир: для роликов, озвучки и подкастов.» · «Идёт запись» ·
«Остановить» (aria) · «Готовые файлы» · «за этот запуск» · «обработанный файл» · «дубль» · «ИИ-голос» · «N с» ·
«M мин SS с» · «только что» · «N минуту/минуты/минут назад» · «в HH:MM». Changed: «Записать дубль» is the take
card's title (was the section title and the button text); «Запись с микрофона» is gone; «Остановить · N с» is
replaced by the title and the time. Section titles «Обработать файл», «Записать дубль» are gone.

### 6.7 Shots

| Name | Args / env | Must show |
|---|---|---|
| `f-live` ◆ | `--tab=files --data=live` | Lead; two cards of equal height; «Выбрать файл…» filled; red record button; no «Готовые файлы» card. |
| `f-recent` ◆ | `--tab=files --data=files` | «Готовые файлы» «за этот запуск» with 4 rows: «Обзор игры — озвучка.wav» «обработанный файл · 42 с · только что»; «Дубль — Aura.wav» «дубль · 1 мин 05 с · 10 минут назад»; the long name one line with ellipsis «ИИ-голос · 59 мин 59 с · в HH:MM»; «я.wav» «дубль · 1 с · 1 минуту назад». |
| `f-take` | `--tab=files --data=live`, `AURA_CLICK='#takeBtn'` | Card `live`: stop square, «Идёт запись», level bar moving, time «0:1N». (Records the real microphone into memory; nothing is saved: the window exits before stop.) |
| `f-off` | `--tab=files --data=off`, `AURA_CLICK='#takeBtn'` | Footnote «Сначала включите сферу: дубль пишется с включённого микрофона.» |

---

## 7. «Настройки»

### 7.1 Target layout (concept index.html 422–508, app.js `MODULE`, style.css 996–1020)

1. Lead.
2. Module card: art (a mic glyph with a small orb, tinted by state), a state chip, title, text, and a row with
   the microphone select and the buttons.
3. «Устройства» (three selects) + route footnote.
4. «Звук» (profile, loudness, noise, hum, hum frequency, gains) + mic footnote.
5. «Горячие клавиши» (two keys, plus a «Звуки» row linking to the page).
6. «Разделы» (the «Пати» switch with «Удалить данные пати»).
7. «Вид» («Цвет сферы» + the reduced-motion note) — new.
8. «Запуск и обновления» (today's rows).

### 7.2 States (inventory §4.7)

Module: hidden (no driver) / not installed / working alive / installed not checked (orb off) / mic lost /
outdated / detached (+ G HUB) / skipped (misplaced) / silent (+ G HUB, with «Убрать») / busy («Подождите…») /
move («Перенести сюда») / `sysMessage` (long installer text). Devices: long names, «Системный по умолчанию»,
«Не выбран». Route: four texts. Noise engine disabled without module / deep model fallback text. Profile
options. Hotkeys: set / «Не задана» / capture / refused. Startup: core.txt owns the switches (they hide) /
quit row. «Цвет сферы»: follow / each fixed hue.

### 7.3 Markup (structure; every control keeps its id and its label structure)

```html
<div class="page page-setup" data-page="setup" hidden>
  <p class="page-lead">Один раз настроили — и забыли. Всё самое частое живёт на «Голосе».</p>
  <div class="card module" id="systemCard" hidden>
    <div class="mod-art" aria-hidden="true"><span class="mod-mic"><i class="mod-orb"></i></span></div>
    <div class="mod-body">
      <span class="mod-state" id="sysState"><i></i><span id="sysStateText"></span></span>
      <b class="mod-title" id="sysTitle"></b>
      <small class="mod-text" id="sysText"></small>
      <div class="mod-row">
        <label class="sys-device" id="sysDeviceRow" hidden><span class="vh">Микрофон</span><select id="sysDevice" aria-label="Микрофон для модуля"></select></label>
        <button type="button" class="pill" id="sysAlt" hidden>Убрать</button>
        <button type="button" class="pill prominent" id="sysBtn"></button>
      </div>
    </div>
  </div>

  <div class="section-title"><span>Устройства</span></div>
  <div class="group devices">… #inputId «Микрофон», #outputId «Выход в приложения», #monitorId «Наушники» as today …</div>
  <p class="route footnote" id="route"></p>

  <div class="section-title"><span>Звук</span></div>
  <div class="group devices">
    … #micProfile «Профиль микрофона», #loudTarget «Громкость на выходе», #nsEngine «Шумодав» as today (label.field > span + select) …
    … label.switch #dehum «Убрать гул сети» as today …
    … div.field «Частота сети» #humHz as today …
    <label class="field gain"><span>Усиление микрофона <b id="inGainVal">0 дБ</b></span><input type="range" id="inGain" min="-12" max="18" step="1"></label>
    <label class="field gain"><span>Громкость для других <b id="outGainVal">0 дБ</b></span><input type="range" id="outGain" min="-18" max="6" step="1"></label>
  </div>
  <p class="footnote" id="micNote"></p>

  <div class="section-title" id="keysTitle"><span>Горячие клавиши</span></div>
  <div class="group devices">
    <div class="field key"><span>Включить или выключить обработку</span><button type="button" class="hotkey" id="key-power"></button><small class="key-note" id="note-power" role="status"></small></div>
    <div class="field key"><span>Заглушить микрофон</span><button type="button" class="hotkey" id="key-mute"></button><small class="key-note" id="note-mute" role="status"></small></div>
    <div class="field"><span>Звуки<small>первые девять — по Ctrl+Alt+1…9, даже из игры</small></span><button type="button" class="link" id="keysSounds">Открыть звуки</button></div>
  </div>

  <div class="section-title"><span>Разделы</span></div>
  <div class="group devices">
    … label.switch for="partyOn" «Пати» with its small and #partyForget, as today …
  </div>

  <div class="section-title"><span>Вид</span></div>
  <div class="group devices">
    <div class="field hue-row"><span>Цвет сферы<small id="orbHueNote">Как у звука — меняется вместе с готовым звуком</small></span><div class="hue-pick" id="orbHue" role="radiogroup" aria-label="Цвет сферы"></div></div>
  </div>
  <p class="footnote">Меньше движения: aura.txt следует настройке core.txt и «Эффектам анимации» Windows.</p>

  <div class="section-title"><span>Запуск и обновления</span></div>
  <div class="group devices" id="startGroup">… #autostart, #autoUpdate, #coreRow, #quitRow exactly as today …</div>
</div>
```

`#sysAlt` and `#sysBtn` get `type="button"` (missing today). The «Пати» switch moves from «Обработка» to
«Разделы» unchanged. «Обработка» becomes «Звук» (the name core.txt already uses for this group in
`hubSettingsNow`).

Kept: every id of today's settings page. New: `#sysState`, `#sysStateText`, `#keysSounds`, `#orbHue`,
`#orbHueNote`.

### 7.4 Logic changes

- `renderSystem()` (377–445), at the end:
  - chip: `moduleAttention` → «Нужно действие» (class `warn`); `!sys.installed` → «Не встроена» (`off`);
    `sys.alive` → «Работает» (`ok`); else «Встроена» (`off`). `#systemCard.dataset.state` = `warn|off|ok`
    (drives the art's colour).
  - `#sysBtn.classList.toggle('prominent', btn.dataset.action === 'install')` (working state shows a quiet
    «Убрать», as in the concept).
- `renderHotkeys()`: the key button shows one `kbd` per part of the accelerator, built with `createElement`.
  `shortKey` (app.js 1494) names only the last part, so name each part with the same table:
  `accel.split('+').map((p) => KEY_NAMES[p] || p.replace(/^num/, 'Num'))` → «Ctrl» «Alt» «Shift» «PgDn».
  `title` keeps the full accelerator. «Не задана» and the capture text stay plain text (the capture handler's
  `textContent` replaces the chips; the next `renderHotkeys()` rebuilds them).
- `#keysSounds` → `showTab('sounds')`.
- `renderOrbHue()` and its click/keyboard handlers, §10.2.
- The `outputId` row gets `.need` (amber label) from `renderRoute()` (1228), toggled **before** its early
  `return` for `sys.installed`, so it also goes away once the module is installed. It follows the device that
  actually exists, not the saved id: move the `const out = devices.find(…)` line to the top of the function,
  then `$('#outputId').closest('.field').classList.toggle('need', !sys.installed && !out);`.

### 7.5 View code

- `.module`: grid `64px minmax(0,1fr)`, gap 16 px, padding 16 px, margin-bottom 20 px. `.mod-art` 64 px
  square, 8 px radius, mic glyph; `.mod-orb` 14 px radial gradient in `--hue` for `ok`, amber for `warn`,
  grey for `off` (static). `.mod-state` chip 22 px, 4 px radius, 12 px/600: dot + text; `ok` green, `warn`
  amber, `off` grey. `.mod-title` 20 px/600; `.mod-text` 14 px `--sf-ink-2`, `overflow-wrap: anywhere` (the
  installer's paths). `.mod-row` flex, wrap, gap 8 px; the select `flex: 1 1 220px; min-width: 0`.
  `.module.warn` keeps today's amber border.
- `.hotkey kbd`: 12 px/600, 22 px tall, 4 px radius, `rgb(255 255 255 / 0.08)`, gap 4 px; `.failed kbd` red.
- `.hue-pick`: flex, gap 8 px; each `button[role=radio]` 24 px circle, `background: hsl(var(--h) 85% 62%)`;
  the follow swatch is a `conic-gradient` of the preset hues; `aria-checked=true` → 2 px ring in `--sf-ink`
  with 2 px offset; focus-visible → the same ring in white. Names in `title` and `aria-label`.
- `.field > span small` (new hint under a label): block, 12 px `--sf-ink-3`. Never inside the `span` of
  `#loudTarget`/`#nsEngine` (hub label rule).

### 7.6 «Меньше движения» without a toggle of our own

- Owner: core.txt, `hub.theme.reducedMotion`. `applyHubTheme(theme)` already sets `data-reduced-motion` on the
  root; dev runs take it from `fixture.theme`.
- The OS: Windows «Эффекты анимации» off → Chromium reports `prefers-reduced-motion: reduce`. Today app.js reads
  it once (`const REDUCED_MOTION = matchMedia(…).matches`, line 10). Make it live:
  ```js
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => motionQuery.matches || document.documentElement.hasAttribute('data-reduced-motion');
  motionQuery.addEventListener('change', () => renderPreset()); // the orb and the view read calm() each time; one redraw is enough
  ```
  (`REDUCED_MOTION` is used only in `calm()`, app.js 10–12; the orb gets `calm` through `AuraView.init`). CSS already has both
  `:root[data-reduced-motion]` and `@media (prefers-reduced-motion: reduce)` blocks.
- Effect: every transition and animation lands at once (1 ms), infinite animations stop, the orb draws its calm
  form (§9.4), sheets open without sliding.
- The UI only explains it, in one footnote under «Вид» (text in §7.3). There is no switch, and «Меньше
  движения» is not added to `hubSettingsNow`.

### 7.7 Texts

New: «Один раз настроили — и забыли. Всё самое частое живёт на «Голосе».» · «Работает» · «Встроена» · «Не
встроена» · «Нужно действие» · «Звук» (was «Обработка») · «Усиление микрофона» (was «Усиление входа») ·
«Громкость для других» (was «Громкость выхода») · «Включить или выключить обработку» (was «Обработка голоса») ·
«Звуки» · «первые девять — по Ctrl+Alt+1…9, даже из игры» · «Открыть звуки» · «Разделы» · «Вид» · «Цвет сферы» ·
«Как у звука — меняется вместе с готовым звуком» · swatch names «Как у звука», «Синий», «Фиолетовый»,
«Розовый», «Оранжевый», «Зелёный», «Бирюзовый» · «Меньше движения: aura.txt следует настройке core.txt и
«Эффектам анимации» Windows.» Kept verbatim on purpose (core.txt shows them): every option text of
`#loudTarget`/`#nsEngine`, the hints of `#dehum`, `#autostart`, `#autoUpdate`, the module titles and texts.

### 7.8 Shots

| Name | Args / env | Must show |
|---|---|---|
| `set-live` ◆ | `--tab=setup --data=live` | Lead; module card: green chip «Работает», «aura.txt встроена в микрофон», «Модуль работает. Голос остаётся обработанным, даже когда это окно закрыто.», mic select, quiet «Убрать»; sections «Устройства», «Звук», «Горячие клавиши», «Разделы», «Вид», «Запуск и обновления» (scroll); switches on are orange (accent). |
| `set-worst` ◆ | `--tab=setup --data=worst` | Module text = the long installer message wrapped inside the card; long device names truncated inside the selects; power key «Ctrl+Alt+Shift+PageDown» (the fixture's refused key) as four `kbd` chips «Ctrl» «Alt» «Shift» «PgDn» in red with «Занята другой программой — выберите другую»; mute «Не задана». At 940 (`-small`) the four chips stay on one line next to the label, the note wraps under them inside the row, and the overflow check prints `none`. |
| `set-worst-end-small` | `--tab=setup --data=worst --size=940x700`, `AURA_CLICK='#devScrollEnd'` | The last rows («Выйти из aura.txt» if shown, or «Проверять обновления») readable above the fade. |
| `set-nomodule` | `--tab=setup --data=nomodule` | Chip «Не встроена», «Встроить aura.txt в микрофон», «Встроить» filled; «Выход в приложения» marked; amber route text; «Шумодав» disabled. |
| `set-broken` | `--tab=setup --data=broken` | Chip «Нужно действие», amber card, «Windows отключила модуль», «Встроить заново»; settings tab dot. |
| `set-outdated` | `--tab=setup --data=outdated` | «Модуль в микрофоне нужно обновить», «Обновить модуль». |
| `set-misplaced` | `--tab=setup --data=misplaced` | «Windows пропускает модуль», «Встроить заново». |
| `set-silent` | `--tab=setup --data=silent` | «Windows не запустила модуль», «Встроить заново» + «Убрать». |
| `set-ghub` | `--tab=setup --data=ghub` | The G HUB text of «Windows отключила модуль». |
| `set-capture` | `--tab=setup --data=live`, `AURA_CLICK='#key-mute'` | Mute key reads «Нажмите сочетание… (Esc — отмена, Backspace — убрать)». |
| `set-hue` | `--tab=setup --data=hue` | «Цвет сферы» with «Розовый» checked; the nest orb pink although the preset is «Подкаст». |

---

## 8. «Тонкая настройка»: the Studio chain and the Evolution EQ

### 8.1 The live chain at the top of the sheet

Place `nav.chain#chain` as the first child of `#fine .sheet-body`, above `.tune-switches`:

```html
<nav class="chain" id="chain" aria-label="Цепочка обработки голоса">
  <button type="button" class="chain-link" data-stage="noise"><svg class="i" aria-hidden="true"><use href="#i-noise"/></svg><b>Шум</b><span class="chain-v"></span><small></small><i class="led" aria-hidden="true"></i></button>
  <button type="button" class="chain-link" data-stage="eq">…<use href="#i-eq"/>…<b>Эквалайзер</b>…</button>
  <button type="button" class="chain-link" data-stage="comp">…<use href="#i-comp"/>…<b>Выравнивание</b>…</button>
  <button type="button" class="chain-link" data-stage="fx">…<use href="#i-fx"/>…<b>Эффект</b>…</button>
  <button type="button" class="chain-link" data-stage="out">…<use href="#i-out"/>…<b>Выход</b>…</button>
</nav>
```

Each link shows its real state (app.js builds the model, `AuraView.chain(model)` writes text and classes):

| Stage | On when | Value | Caption | Click |
|---|---|---|---|---|
| Шум | `state.g.ns > 0` | `String(state.g.ns)` | the suppressor that really runs (below) / «шумодав выключен» | Show the room bank («Комната и микрофон» is visible on every EQ tab), focus its «Шум» input, and give the band `.hot` for 333 ms. |
| Эквалайзер | any `state.eq` band ≠ 0 | the preset's name (`PRESETS[state.preset].name`, e.g. «Подкаст») | `бас +3 · верх +2` from `toneBank.bass`/`toneBank.treble` (app.js 952–957; signed with «−», no unit) / «ровно» when every band is 0 | `showEqTab('simple')`, focus «Бас». If a `FREQS` band other than the ones the two knobs write (f100, f200, f3200, f6000, f11000) is ≠ 0, open «Частоты» instead and focus its first knob («Бас»). |
| Выравнивание | `state.auto` | «вкл» / «выкл» | «авто-уровень» | Focus `#auto` and flash its card (`.sw-card.hot`, 333 ms). |
| Эффект | `state.fx !== 'none'` | the voice's name / «нет» | on: «слышат все программы», or «нужен модуль» without the module; off: «голос как есть» | `showTab('effects')` (closes the sheet). |
| Выход | `state.loud` ≠ 0 (what `#loudTarget` writes, app.js 3833) | live: the module's loudness from the meters (`lastMeters.lufs` through `num()`, the same text as the «Громкость» meter, e.g. «−18»); without it (no module, sample mode, no meters yet, or below −60): «—» | `цель −18` / `цель −16` / `цель −14` (the target's number, no unit) / «без выравнивания»; the link's `title` carries the unit: «Средняя громкость за последние секунды и цель на выходе, LUFS» | `showTab('setup')`, scroll `#loudTarget` into view, focus it. |

- **«Шум» caption, exactly.** `!sys.installed` → «простой шумодав»: without the module the window's own engine
  asks the browser for its noise suppressor (`noiseSuppression: state.g.ns > 0 && !this.system`,
  engine.js 750), and `#nsEngine` is disabled. With the module → `шумодав · ${name}`, where `name` is
  `split(' — ')[0]` of `#nsEngine`'s option for the engine that actually runs: «Жёсткий» only when
  `state.nsEngine === 1 && moduleLevels?.engine === 1` (the module's `engine=` flag, set only while
  DeepFilterNet processes; the same test as `latencyText`, app.js 494), otherwise «Обычный» — also when
  «Жёсткий» is chosen but not running (no model, `deep` ≠ 1, crashed, or still loading): the module falls back
  to RNNoise then (native/apo.cpp 609).
- **«Выравнивание» is the auto-level switch.** The `gr` meter is the compressor's reduction («Сжатие» on the
  stage, `mod.gr` / `m.reduction`, app.js 4168/4176); the compressor always runs and is non-zero with
  `state.auto` off, so it cannot be this link's value. The link keeps the owner's chain name «Выравнивание»
  and is bound to the one control the user has for it, `#auto` («Авто-уровень: Выравнивает громкость,
  вытягивает тихий микрофон»), with «вкл»/«выкл» and no live number. Rejected alternative (review): renaming
  the link «Сжатие» and showing the reduction — the owner named the chain «Шум → Эквалайзер → Выравнивание →
  Эффект → Выход», the compressor has no control of its own on the page (it follows «Улучшить голос» and the
  preset), and its number is already on the «Сжатие» meter.
- The whole chain gets `.off` (dimmed, values «—», LEDs dark) when the orb is off; links stay clickable.
- `aria-label` of each link: `${name}: ${value}, ${caption}` (screen readers hear the state).
- **Refresh.** `renderChain()` starts with `if (!AuraView.isOpen('fine')) return;` — nothing is built while the
  sheet is closed. It is called:
  - when the sheet opens: in the `#fineOpen` click right after `AuraView.openSheet('fine')` (app.js 2331–2332;
    `isOpen` is already true then), so it is drawn before it slides in;
  - from the band `input` handler (app.js 1065–1069) for **every** parameter, not only tone/eq (so «Шум» in the
    room bank reaches the chain), from `renderSliders`, `renderPower`, `renderVoices`, and the `change`
    handlers of `#nsEngine`, `#auto` and `#loudTarget`;
  - from the frame loop at most every 250 ms while the sheet is open (`if (AuraView.isOpen('fine') && now - lastChain > 250)`),
    which brings the live «Выход» value and the module's engine flag; the frame loop keeps `lastMeters =
    { lufs }` from its module branch (app.js 4163–4170), `null` in the other branches.
  - **Not** from `renderEngine`: it runs every 130 ms from the levels poll, only with the module, the orb on and
    the window visible (app.js 3965–3974), so it would redraw a closed sheet ~8 times a second and never update
    the chain without the module.
- `pages.css` (section «Chain»): `display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px;
  margin-bottom: 12px`. A link: 8 px radius card, padding 10 px 12px, grid: icon + name on the first line
  (14 px/600), value (20 px/600, tabular, `hsl(var(--hue) 92% 74%)` when on — a live readout), caption 12 px
  one line with ellipsis; LED 6 px dot top-right (green on, grey off). Arrows: `.chain-link + .chain-link::before`
  a 6 px chevron centred in the gap. Hover: `rgb(255 255 255 / 0.06)` (83 ms linear). Focus-visible: white
  ring. At 940 px each link is ≈ 160 px: name, value and caption fit; the caption ellipsizes if needed.
- Height budget at 940×700: the sheet body already scrolls (stage-1 §4.4 `v-fine`); the chain adds 84 px.
  Under `@media (max-height: 780px)` hide the chain captions and the `.tune-switches` hints to give it back.

### 8.2 The Evolution EQ: names and values above the knobs

Today each band is `label.band` > `em` (value) + `span.fader` (rotated range) + `b` (name below)
(app.js 1052–1054). Evolution puts the name and the value **above** the knob column, the name on top.

- Band markup (built in app.js): `label.band` > `span.band-top` > `b` (short name) + `em` (value), then
  `span.fader` > `input[type=range]` (unchanged). `.band:nth-child(1) .fader` still matches (recorder).
- CSS (`pages.css`, section «EQ»; delete style.css 202–203's `em`/`b` rules and the 1010 px media rule
  216): `.band-top { display: grid; justify-items: center; min-height: 36px; }`, `b` 12 px `--sf-ink-2`
  (`--sf-ink` 600 on hover/focus), `em` 12 px tabular `--sf-ink-3` (`--sf-glow` 600 on hover/focus). The
  simple bank: `b` 14 px/600, `em` 14 px.
- Bank titles stay `::before attr(data-title)` (12 px, sentence case) above the band tops; `.eq-bank` gets
  `padding-top: 20px`. The fader height (`--eq-h` 176/150 px) and the curve maths are unchanged: `drawEq` reads
  the fader boxes, not the labels.
- The `.eq-head` line (hover description) stays at the top, two lines max (stage 1).

### 8.3 Shots

| Name | Args / env | Must show |
|---|---|---|
| `fine-chain` ◆ | `--tab=voice --data=live`, `AURA_CLICK='#fineOpen'` | Chain of five links above the switches, chevrons between. The `live` fixture leaves `g.ns` at 0 and sets no loudness target, so: Шум «0» «шумодав выключен» (LED off), Эквалайзер «Подкаст» «бас +3 · верх +2» (LED on), Выравнивание «вкл» «авто-уровень» (LED on), Эффект «нет» «голос как есть» (LED off), Выход «−18» «без выравнивания» (LED off). No «LUFS» on the face. EQ «Бас и верх»: names and values above the knobs; «0 дБ» at the right end in its gutter (§9.1). |
| `fine-chain-off` | `--tab=voice --data=off`, `AURA_CLICK='#fineOpen'` | Chain dimmed, values «—», LEDs dark. |
| `fine-chain-fx` | `--tab=voice --data=effects`, `AURA_CLICK='#fineOpen'` | The on-captions (the `effects` fixture sets `g.ns: 40` and `loud: -18`, §1.5): Шум «40» «шумодав · Обычный» (the fixture's `engine: 0`), Выравнивание «вкл», Эффект «Робот» «слышат все программы», Выход «−18» «цель −18»; every LED on. |
| `fine-freq` ◆ | `--tab=voice --data=tuned`, `AURA_CLICK='#devFineFreq'` | «Частоты»: eight names Бас…Воздух above their knobs with values (+4, +2, −3, …), no label touching the curve, «0 дБ» right of the last knob. |
| `fine-eq-click` | `--tab=voice --data=live`, `AURA_CLICK='#devChainEq'` | «Частоты» open with «Бас» focused (white ring): «Подкаст» has «Коробка» −3, a band the two knobs do not write, so the link opens «Частоты» (§8.1). |

---

## 9. Stage-1 leftovers

### 9.1 «0 дБ» squeezed against the curve

Today the label sits at the left end of the dB bank (`x0 + 2`, `yAt(0.5) − 5`, `text-anchor: start`, app.js
1035–1036), where the curve's left tail runs at the first band's height and crosses it. Move the scale label
into a gutter right of the curve, where nothing else is drawn:

- CSS: `.eq-bank[data-bank='simple'], .eq-bank[data-bank='freq'] { padding-right: 34px; }`;
  `.eq-zero-label { text-anchor: end; }` (keep the halo).
- `drawEq()`: `const GUTTER = 34;` the curve, its area, the grid and the zero line end at
  `x1 = edge.right − box.left − GUTTER`; the label: `x = edge.right − box.left`, `y = Number(yAt(0.5)) + 4`
  (centred on the dashed line). Update the comment at 1035.
- Check in `fine-chain` and `fine-freq`: the label clear of the curve whatever the bands.

### 9.2 Spacing around the island's «·»

view.js splits «head · tail» into `b`, `span.sep` (text « · ») and the tail. Keep the text (the `[dom]` line,
`#status` for screen readers and the stage-1 shot table read «В эфире · встроено…» with spaces) and add the
space visually: `.isl-text .sep { margin: 0 3px; }` (sfera.css, next to its colour). Gap ≈ 7 px each side, as
in the concept.

### 9.3 `--data` runs show the speaking orb

The orb's level comes from `engine.meters()` (the real, usually silent microphone); `fixture.levels` only feeds
the meters. In `frame()` (app.js ~4122–4182), dev only:

```js
// Dev only (--data with levels): a speaking voice for the shots, the same every run
const devVoice = (now) => {
  const t = now / 1000;
  if (t % 6 >= 4.5) return 0.03 + 0.025 * Math.sin(t * 5); // 1.5 s pause in every 6 s (12–16.5 s is speech: the 14 s shot)
  const syl = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 3.1) * Math.sin(t * 2 * Math.PI * 0.73);
  return 0.22 + 0.63 * syl * syl;
};
const DEV_SHAPE = [0.2, 0.55, 0.8, 0.7, 0.5, 0.42, 0.35, 0.3, 0.24, 0.18, 0.12, 0.08]; // one per orb band (12)
// in frame() (app.js 4130–4148):
const devLive = DATA && fixture?.levels && m;
const target = devLive ? devVoice(now) : m ? clamp((m.out + 55) / 45, 0, 1) : 0;
// …and in the bands loop, instead of reading m.spectrum:
if (devLive) x = DEV_SHAPE[b] * target;
```

The gate keeps it out of real runs; the meters keep showing `fixture.levels`. `v-live` must then show the
speaking orb.

### 9.4 The quiet «on» orb looks alive, at no GPU cost

With the orb on and silence, `L = 0`: the core is `0.22 · live` alpha and the halo has no voice term, so it
looks flat. The orb already draws every frame while `o.live` (on), so a floor costs nothing extra. In
`orb.js` `draw()` (line 45):

```js
// A quiet orb that is on still breathes: a small floor under the level (calm: a steady one), never when off
const breath = still ? 0.07 : 0.05 + 0.03 * (0.5 + 0.5 * Math.sin(t * 1.3));
const L = Math.max(o.level, e * breath);
```

and the core floor `0.22` → `0.3` (line 115). Nothing else changes: the rest condition (line 175) still reads
`o.level`, so an off orb still rests and the nest's 32 ms cap still applies. The hidden window
(`html.asleep`) stops the frames as today. Check: `v-live` with silence (run with `--data=off`, click
`#power`) shows a softly glowing orb; `v-calm` (`--data=calm`) a steady, brighter one.

---

## 10. Colour

### 10.1 The family accent for actions

sfera.css lines 20–22 today: `--accent: #7DBBFF; --accent-solid: #6AAEF5; --accent-tint: rgb(125 187 255 / 0.14);`.
Change to:

```css
--accent: var(--dt-brand);                                         /* the family accent; core.txt overrides it */
--accent-solid: color-mix(in srgb, var(--accent), black 12%);
--accent-tint: color-mix(in srgb, var(--accent) 22%, transparent);
```

`--sf-act: var(--accent)` and the rest stay. `applyHubTheme` (app.js 769–784) already overrides all three and
picks `--sf-act-ink` by contrast; with `accent: null` it removes them and the orange default returns. Then fix
the places that used the action colour for a live part or the reverse:

| Where | Today | Now |
|---|---|---|
| style.css 82 `.bar i` (party level, AI and take bars inherit) | `--accent` | `hsl(var(--hue) 90% 65%)` (a meter) — the take bar overrides it red, the download bar uses `--sf-act` |
| style.css 361 `.ai-voice input` | `--accent-solid` | `accent-color: var(--sf-act)` |
| style.css 331, 339–340, 348, 393 (pad press, drop markers, catalog play, file drop) | `--accent*` | `--sf-act*` (actions) |
| The comment at sfera.css 3–4 and 19 | «D1 … constant colour» | «the family accent (kit `--dt-brand`), overridden by core.txt» |

Live parts keep `--hue`: orb, room light, ring, knob tip, meters, EQ curve and knobs, the checked moon, the
chain's live values, avatars, constellation, module art.

The update chip in the titlebar (stage 1, sfera.css 99–110) is already `--dt-brand` (a 22 % tint with
`#ffc29c` text and a download glyph). With the default accent it becomes the same orange as every action.
It stays as it is: it is itself an action (it installs the update), and it keeps its own shape and place — a
tinted capsule with a glyph in the titlebar, never a solid fill — so it does not read as a primary button.
When core.txt sends another accent, the chip stays brand orange. Flagged in §15.

### 10.2 «Цвет сферы»

- State: `DEFAULTS.orbHue = null` (follow the preset). `loadState()`:
  `merged.orbHue = ORB_HUES.includes(merged.orbHue) ? merged.orbHue : null;` Saved and mirrored with the
  rest of the state (additive key; older versions ignore it).
- `const ORB_HUES = [212, 262, 330, 28, 150, 190];` names «Синий», «Фиолетовый», «Розовый», «Оранжевый»,
  «Зелёный», «Бирюзовый». `const orbHue = () => state.orbHue ?? (PRESETS[state.preset] || PRESETS.studio).hue;`
- Use `orbHue()` wherever the orb's hue is taken from the preset: `frame()` (app.js 4134,
  `const wantHue = PRESETS[state.preset]?.hue ?? 212`), `renderPreset()` (916–917: the root `--hue` and the
  `hue` given to `AuraView.preset`). The moons keep their own preset hues (`AuraView.moons`, 906: they name
  the presets); the checked moon stays the preset's colour.
- `renderOrbHue()` builds `#orbHue` on its first call (later calls only update `aria-checked`, the tab stop and
  the note): the follow swatch (`data-hue=""`, «Как у звука») and six swatches
  (`--h` via `style.setProperty`), all `button[role=radio]`, `aria-checked` from the state, then
  `rovingTabs($('#orbHue'))`; arrows, Home and End come from the shared handler (§1.6), which clicks. Click:
  `state.orbHue = value || null; save(); renderPreset(); renderOrbHue();` (the checks and the tab stop move). `#orbHueNote`: «Как у звука — меняется вместе с
  готовым звуком» when following, else the hue's name.
- Not exposed to core.txt (no `hubSettingsNow` entry): it is an aura.txt-only look setting.

---

## 11. Motion and type sweeps (step C, global)

### 11.1 Motion

Remove `--sf-spring` (sfera.css 42) and every use. Mapping:

| Today | Now |
|---|---|
| `--sf-spring` on small controls: switch knob (style.css 226–236, 300 ms), tab icon scale, `qt-well` scale, knob tip, power hint, puck hint, ring knob `r` | `var(--dt-dur-fast) var(--sf-ease)` (167 ms) |
| `--sf-spring` on medium moves: island padding, moon translate and ball scale, dock glow (460 ms), nest width (560 ms), puck scale (520 ms) | `var(--dt-dur-base) var(--sf-ease)` (250 ms) |
| orb-host flight (680 ms spring), `--hue`/`--lit` (700 ms), `--lx`/`--ly` (900 ms) | `var(--dt-dur-slow) var(--sf-ease)` (333 ms) |
| moon unlock keyframes (spring) | 333 ms ease-out, scale 0.8 → 1, no overshoot |
| `sfSwap` 260 ms · `sfPageIn` 300 ms + 120 ms delay · `sfRise` 220/520 ms | 250 ms · 250 ms + 83 ms delay · 167/333 ms |
| sheets: open 460 ms, close 200 ms, opacity 150/180 ms, scrim 250 ms | 333 / 167 ms translate, opacity and scrim 83 ms linear |
| hover/colour transitions (`160ms ease`, `color var(--dt-dur-fast)`, …) | `var(--dt-dur-press) linear` (83 ms) |
| JS: title swap 200 ms `cubic-bezier(…)` (app.js 913) | 167 ms `cubic-bezier(0,0,0,1)` |
| JS: pads enter 200 ms, move 240 ms `cubic-bezier(0.22,1,0.36,1)` (1584–1590) | 250 ms `cubic-bezier(0,0,0,1)` |
| JS: guide collapse 260 ms `cubic-bezier(0.32,0.72,0,1)` (2158–2163) | 250 ms `cubic-bezier(0,0,0,1)` |
| JS: `renderSliders` tween 280 ms, `glideTo` 420 ms | 250 ms, 333 ms (ease-out maths) |
| view.js preset spark 420 ms `cubic-bezier(.4,0,.2,1)`, scale 1.3 at the middle (461–468) | 333 ms `cubic-bezier(0,0,0,1)`, scale 1 → 0.4 (no growth past 1) |
| view.js birth sweep 900 ms | 500 ms (`--dt-dur-reveal`, the kit's reveal token; flagged) |
| pad menu entrance `menu-in` 140 ms (style.css 421) | `var(--dt-dur-fast) var(--sf-ease)` (167 ms); the scale 0.96 → 1 stays (no overshoot) |
| pad menu calm fade `menu-fade 120ms ease` (style.css 438) | `var(--dt-dur-press) linear` (83 ms) |
| `.hotkey` `background 120ms ease` (style.css 273), `.catalog-play` `background 120ms ease` (349), every other `160ms ease` colour/background/shadow/border | `var(--dt-dur-press) linear` (83 ms) |
| press feedback `:active { transition-duration: 70ms }` (style.css 125, 291, 331, 352) | `var(--dt-dur-press)` (83 ms) |
| any other delay (the puck's 200 ms, sfera.css 482) | the nearest ramp value (the puck: 167 ms) |
| anything else the check of §14.1 prints | a fade or a colour change → 83 ms `linear`; a move or a scale → the nearest of 167/250/333 ms with `var(--sf-ease)`. A transition written without an easing gets one explicitly (the CSS default is `ease`). |

**Exempt by name** (the check of §14.1 skips them):

- The launch animation (style.css 45–70 and its calm override at 435–436: 380/520/460/760/1100 ms, the 300 and
  560 ms delays, the 4.5 s fail-safe, the calm `.intro` 200 ms). It is aura.txt's one-time fish intro, read by
  main.js's `[dom]` (`#introFish i`, the `intro` flag at 14 s) and timed against the shot runs; retiming it is
  not part of this stage. Flagged in §15.
- The named infinite loops, whose numbers are a period, not an entrance: `sfPing` (2.2 s, 1.1 s on the
  recording dot), `sfPulse` (1.1 s), `sfBlink` (1 s, `steps(2)`), the new `sfAsk` (1.6 s).
- The moons' stagger step `calc(var(--i) * 26ms)` (a step between items, not a duration).

Infinite animations allowed: `sfPing`, `sfPulse`, `sfBlink`, the recording dot, the new `sfAsk`. All are listed
by name in the calm block (`animation: none`) and paused by `html.asleep`. Nothing new pops in: every element
this spec shows or hides either fades (83 ms) or enters (167/250/333 ms), and lands at once in calm.

### 11.2 Type

Sizes: 12 (caption: hints, footnotes, meta, badges, `kbd`, bank titles), 14 (body: labels, buttons, rows,
names), 20 (title: hero names, module title, sheet `h2`), 28 (display: page titles). Weights 400/600 only; add
`b, strong { font-weight: 600; }` to sfera.css base. Map today's off-ramp sizes: 7 px ™ (exception, C4) ·
10/10.5/11/11.5 → 12 · 12.5 → 12 · 13 → 12 for secondary text, 14 for controls and labels · 15/15.5 → 14 ·
22 → 20 · 24 (sheet `h2`) → 20 · 34/38 (page title) → 28 · `.v-name` (exception, C4). `.catalog-play`'s
10 px glyph becomes an icon (§5.4).

---

## 12. Family audit fixes

The audit run of this worktree (`C:\Users\mayli\AppData\Local\Temp\aura-audit-spec2\REPORT.md`) reports
«ошибок: 0, внимание: 8, сведения: 1». After step C it must report no product-name, dots or double-space
findings for aura.txt.

### 12.1 «Aura» in visible text → «aura.txt»

| Where (today) | Text | Becomes |
|---|---|---|
| index.html 170 (Discord hint) | «…в окне пати Aura, при переключении…» | moves to the `#partyHow` sheet: «…в окне пати aura.txt, при переключении…» |
| index.html 171 (segment) | «В окне пати Aura» | «В окне пати» |
| index.html 173 / app.js 3630 (cable note) | «…Aura его не устанавливает…» | «…aura.txt его не устанавливает…» (the HTML copy is removed: the note is always written by app.js) |
| index.html 177 (footnote → sheet) | «отдельном окне Aura», «окне пати Aura подменяет», «с обработкой Aura» | «отдельном окне aura.txt», «окне пати aura.txt подменяет», «с обработкой aura.txt» |
| index.html 191 (footnote → sheet) | «из своей Aura» | «из своей aura.txt» |
| app.js 3611 | «Недоступно: нет компонента захвата звука — обновите Aura» | «… — обновите aura.txt» |
| app.js 566 (not caught by the audit) | «Микрофон не открывается: Windows не смогла запустить модуль Aura.» | «…модуль aura.txt.» |
| app.js 2946 (not caught by the audit) | «Обработчик файлов не найден — переустановите Aura.» | «…переустановите aura.txt.» |
| index.html 297 `nav aria-label="Aura"` (accessible name) | «Aura» | «Сфера и разделы» |

Party texts are fixed in step B (they move then); the rest in step C. Comments, `package.json`'s product name
and the save dialog (main.js, C8) are not visible UI text of the page.

### 12.2 `app/engine.js` (C2)

Line 231, inside `WORKLET_SOURCE`:

```js
    // Loudness match for «Улучшить голос» and «Привычный голос», the twin of the match in Chain::process
```

becomes

```js
    // Loudness match for the enhance and self-hear stages (state.enhance, state.selfHear), the twin of the match in Chain::process
```

A comment inside the worklet source: no behaviour change. With no Cyrillic left in the literal the audit
stops treating it as UI text, so the «многоточие» (the `...[` spread at line 23) and «двойной пробел» (the
indentation) findings at `engine.js:13` disappear. Nothing else in engine.js changes.

---

## 13. Build order

Each step ends with the page working and every gate of §14 green; the stage-1 rows of `spec.md` §4.4 (`v-live`,
`v-off`, `v-firstrun`, `v-fine`, `v-verdict`, each ◆) are rerun at the end of each step as the regression set.

### Step A — «Эффекты» + «ИИ-голоса»

1. Shared frame: `pages.css` (new, linked), §1.2 (title 28 px, lead, warn line, cards, footnote 12 px, page
   entrance timing), §1.3 (sheet names, opener focus, autofocus, `.sheet.small`, `--sf-island-b` and the
   sheets' top, new sheet timings), §1.4 icons, §1.6 radio-group keys (wired to the groups that exist now:
   `#eqTabs`, `#humHz`, `#partyWhere`, `#catalogFeeds`).
2. Dev: `aiStatusNow`, `ghub: false` in the base objects, fixtures `effects` (with its `loudSelect` re-sync
   line), `custom`, `aiready`, `ainone`, `aidl`, `aiworst`; scenarios `devScrollEnd`, `devAiLive`; the overflow
   check.
3. «Эффекты» §2 (markup, VOICES order and groups, icons, custom sheet, warn line).
4. «ИИ-голоса» §3.
5. Gates: §14.1–14.2; shots `fx-*`, `ai-*`, regression set.

### Step B — «Пати» + «Звуки» + «Записи»

1. view.js: `.sheet.drawer`, `AuraView.friends`.
2. Dev: fixture `files`, `partyApps` in the `party` fixture and its hook, the two Discord/cable dev guards
   (before the first `devPartyDiscord` run); scenarios `devPartyHost`, `devPartyCrowd`, `devPartyGuest`,
   `devPartyDiscord`, `devPadPlaying`, `devPadMenu`.
3. «Пати» §4 (with the §12.1 party text fixes; `#partySrc` joins §1.6), «Звуки» §5, «Записи» §6 (with
   `recentFiles`).
4. Gates; shots `party-*`, `s-*`, `f-*`, step-A shots `fx-live`, `ai-ready` (shared frame), regression set.

### Step C — «Настройки» + borrowings + accent + «Цвет сферы» + leftovers + audit

1. Dev: fixtures `outdated`, `misplaced`, `silent`, `ghub`, `hue`, `accent`; scenario `devChainEq`.
2. «Настройки» §7 (module card, sections, hotkey chips, «Вид», live reduced motion).
3. §8 chain and EQ; §9 leftovers; §10 accent and «Цвет сферы» (`#orbHue` joins §1.6).
4. §11 motion and type sweeps (whole app: stage-1 surfaces included).
5. §12 audit fixes (remaining texts, `engine.js` comment).
6. Gates; shots `set-*`, `fine-*`, `acc-*`, `v-calm`, every shot of steps A and B once more (the sweeps touch
   them), and the full stage-1 table of `spec.md` §4.4.

---

## 14. Acceptance checks

### 14.1 Static checks (from the worktree; replace stage-1 §4.2)

```bash
cd /c/Users/mayli/devtxt/aura.txt-ui2
# untouched files (engine.js is checked separately)
git diff --quiet 68f13c8 -- main.js preload.js family.js hub-client.js app/coach.js app/party-rtc.js app/party-cable.js app/tokens.css scripts && echo untouched-ok
# engine.js: exactly the one comment line of §12.2 (after step C; before it, the plain untouched check)
git diff -U0 68f13c8 -- app/engine.js | grep -E '^[-+][^-+]' | wc -l        # → 2
git diff -U0 68f13c8 -- app/engine.js | grep -E '^\+[^+]' | grep -c 'Loudness match for the enhance and self-hear stages'   # → 1
# 72 bridge names
grep -oE "^\s+[a-zA-Z]+:" preload.js | wc -l                                  # → 72
# CSP: no inline styles or handlers in markup or in HTML strings
grep -nE 'style="|\son[a-z]+="' app/index.html                               # → nothing
grep -nE "style=\\\\?[\"']|\son[a-z]+=\\\\?[\"']" app/app.js app/sfera/*.js  # → nothing
# no external resources
grep -rnE "https?://" app/index.html app/style.css app/sfera/ | grep -v "www.w3.org"   # → nothing
# every id app.js looks up exists (or app.js creates it) — prints "<n> []"
node -e "const fs=require('fs');const js=fs.readFileSync('app/app.js','utf8');const html=fs.readFileSync('app/index.html','utf8');const ids=[...new Set([...js.matchAll(/\\\$\('#([\w-]+)'\)|getElementById\('([\w-]+)'\)/g)].map(m=>m[1]||m[2]))];const made=[...js.matchAll(/id=\"([\w-]+)\"/g)].map(m=>m[1]);console.log(ids.length, ids.filter(i=>!html.includes('id=\"'+i+'\"')&&!made.includes(i)))"
# motion: no spring, no foreign curve, durations on the ramp (step C) — each prints nothing
grep -nE "sf-spring|linear\([0-9]" app/style.css app/sfera/*.css app/sfera/*.js app/app.js
node - <<'EOF'
// CSS: every transition/animation value on the ramp, in ms or s; keyword easings caught too. Exempt by name
// (§11.1): the launch animation (any rule or line that mentions "intro"), the named infinite loops, the moons' stagger step.
const fs = require('fs');
const OK = new Set([0, 1, 83, 167, 250, 333, 500]);
const EASE = /^(linear|cubic-bezier\(0,0,0,1\))$/;
const LOOP = /sfPing|sfPulse|sfBlink|sfAsk|isl-dot::after/;
for (const f of ['app/style.css', 'app/sfera/sfera.css', 'app/sfera/pages.css']) {
  let sel = ''; // the selector of the rule this line is in
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const l = line.replace(/\/\*.*?\*\//g, '');
    if (l.includes('{')) sel = l.slice(0, l.lastIndexOf('{'));
    if (/(transition|animation)/.test(l) && !/intro/.test(sel + l) && !LOOP.test(sel + l)) {
      const s = l.replace(/calc\(var\(--i\)\s*\*\s*\d+ms\)/g, '');
      for (const m of s.matchAll(/(\d*\.?\d+)(ms|s)\b/g)) {
        const v = Math.round(parseFloat(m[1]) * (m[2] === 's' ? 1000 : 1));
        if (!OK.has(v)) console.log(`${f}:${i + 1} ${m[0]}`);
      }
      for (const m of s.matchAll(/(?<![\w-])(ease(?:-in-out|-in|-out)?|steps\([^)]*\)|cubic-bezier\([^)]*\))/g))
        if (!EASE.test(m[1].replace(/\s/g, ''))) console.log(`${f}:${i + 1} ${m[1]}`);
    }
    if (l.includes('}')) sel = '';
  });
}
EOF
node -e "const s=require('fs').readFileSync('app/app.js','utf8')+require('fs').readFileSync('app/sfera/view.js','utf8');for(const m of s.matchAll(/duration:\s*(\d+)/g))if(!['83','167','250','333','500'].includes(m[1]))console.log('duration '+m[1]);for(const m of s.matchAll(/easing:\s*'([^']*)'/g))if(!/^(linear|cubic-bezier\(0,\s*0,\s*0,\s*1\))$/.test(m[1]))console.log('easing '+m[1])"
# type: sizes on the ramp (step C) — prints only the two exceptions (.brand sup, .v-name)
grep -nE "font(-size)?:[^;]*\b([0-9]|1[013]|1[5-9]|2[1-7]|29|[3-9][0-9])(\.[0-9]+)?px" app/style.css app/sfera/*.css
```

The motion and type checks apply from step C; in steps A and B they apply to `pages.css` only.

### 14.2 Tests and the audit

```bash
cd /c/Users/mayli/devtxt/aura.txt-ui2
npm run test:main      # → «всё прошло · случаев: 3»
npm run test:coach     # → «всё прошло»
npm run test:family    # → «всё прошло · проверок: 111»
node --check app/app.js && node --check app/dev-fixtures.js && node --check app/sfera/orb.js && node --check app/sfera/view.js && node --check app/engine.js
cmd //c "C:\Users\mayli\AppData\Local\Temp\claude\ce9614e6cd69b8a5\d8fc6095-fe9b-4359-b9b9-131fa6895f65\scratchpad\audit-aura.cmd" "C:\Users\mayli\AppData\Local\Temp\aura-audit-<step>"
# → «ошибок: 0»; after step C also no «название продукта», «многоточие», «двойной пробел» for aura.txt
```

### 14.3 Shot runs

Template (Git Bash; one run ≈ 15 s; never two at once):

```bash
cd /c/Users/mayli/devtxt/aura.txt-ui2
S=C:/Users/mayli/devtxt/_aura-design/ui2/shots/stage2
mkdir -p "$S"
run() { name=$1; shift; timeout 60 ./node_modules/electron/dist/electron.exe . --shot=$S/$name.png "$@" 2>&1 | grep -E '^\[(dom|click|renderer|hub)\]'; }
run fx-live --tab=effects --size=1060x900 --data=live
run fx-live-small --tab=effects --size=940x700 --data=live
AURA_CLICK='#voices [data-id="custom"]' run fx-custom --tab=effects --size=1060x900 --data=custom
```

Every row of §2.7, §3.7, §4.7, §5.7, §6.7, §7.8, §8.3 and the rows below runs at `--size=1060x900`; ◆ rows
also at `--size=940x700` (suffix `-small`); rows named `*-small` run only at 940×700. For every run:

- `[dom]`: the expected `tab`; `pages` with exactly one visible page; `intro: false`; `heroOpacity: "1"`.
- No `[renderer]` line with «Uncaught», «Refused to» (CSP), «TypeError».
- `[renderer] [dev] overflow: none`.
- The `[click]` line (when used) says «clicked …», not «no element».

Extra rows for colour, motion and leftovers (step C):

| Name | Args / env | Must show |
|---|---|---|
| `acc-default` | `--tab=setup --data=live` | Checked switches, sliders' fill, «Убрать»'s hover-less state, links: orange #F08A4B with dark ink on filled buttons; orb and meters still in the preset's blue. |
| `acc-core` | `--tab=setup --data=accent` | The same controls in #2D7FF9 (core.txt's accent); filled buttons with the ink chosen by contrast. |
| `v-live` ◆ | `--tab=voice --data=live` | The stage-1 row, plus: the orb speaking (bigger halo, swaying layers) from the fixture voice; island «В эфире · встроено в микрофон, …» with visible space around «·». |
| `v-quiet` | `--tab=voice --data=off`, `AURA_CLICK='#power'` | The orb on and quiet (real microphone): a soft breathing core, not a flat disc. |
| `v-calm` ◆ | `--tab=voice --data=calm` | Calm orb: steady, brighter floor; no motion between the 7.5 s early shot (`AURA_EARLY_SHOT=7500`) and the final one apart from the level. |
| `v-hue` | `--tab=voice --data=hue` | Pink orb, ring and room light; the «Подкаст» moon checked in its own blue. |

### 14.4 Review checklist (what shots cannot show)

- Keyboard: Tab reaches every control in visual order on each page; each group of §1.6 (`#eqTabs`, `#humHz`,
  `#partyWhere`, `#partySrc`, `#catalogFeeds`, `#orbHue`) is one Tab stop and moves and picks with the arrows,
  Home and End; Enter opens the party address, joins by code, searches the catalog; Esc closes every sheet
  and the drawer and returns focus to the opener; Esc in the catalog search with text clears it and keeps the
  drawer open, Esc in the empty search closes it; Esc cancels a key capture without closing the sheet.
- While Discord mode is on, Tab never reaches a control under the veil (§4.4); while «Свой голос» is open,
  «Оригинал» and «Примерить» work from its head (§2.3).
- Screen readers: the warn lines and `#partyNote`, `#aiNote`, `#filesNote` are `role=status`; the chain
  links announce their state; the constellation, the avatars inside rows and decorative icons are
  `aria-hidden`; an AI voice radio is named by the voice only (no avatar letters).
- The chain's «Шум» caption reads «простой шумодав» without the module, and «шумодав · Жёсткий» only while
  DeepFilterNet really runs (`moduleLevels.engine === 1`); «Жёсткий» chosen but not running reads «Обычный».
- Pads: «Стоп», a catalog preview and the hub's `sounds.stop` clear every pad's ring at once.
- Every text added by this spec passes the family rules (§0.3) — the audit catches dots, quotes, spaces and
  «Aura», not tone; read the «Texts» lists once more.
- `[dom]` `rows` counts only drawer rows (teaser rows use `.ct-row`); `first` lists drawer titles (the teaser
  uses `.ct-title`).
- The tray menu «Эффект ▸» and core.txt's effects list follow the new grouped order (§2.4).
- Hidden window: minimise during a party with an asking friend and a recording take; `html.asleep` pauses the
  pulse and blink; the orb stops drawing.
- Reduced motion: switch Windows «Эффекты анимации» off while the app runs — the next sheet opens without
  sliding, the orb turns calm, without a restart (§7.6).
- Hub: core.txt still lists the same switches and selects with the same labels and hints (`devHub` scenario
  prints them: `AURA_CLICK='#devHub'` with `--data=live`).
- The dev recorder: `#voices .voice:nth-child(11)` is «Робот», `:nth-child(16)` is «Пещера».

---

## 15. Hand-over flags (decisions this spec took for the owner)

1. C1 — the action colour is the kit's brand orange (`--dt-brand`), not the kit's `--dt-accent` (blue).
2. C2 — `app/engine.js` gets one comment changed to clear the audit; `audit:ok` cannot do it.
3. C4/C5 — `.v-name` keeps its hero size and the stage-1 capsules keep their shape; everything else follows
   the 12/14/20/28 ramp and the 8/4 px corners.
4. The birth sweep runs at the kit's reveal token (500 ms), longer than the 333 ms entrance maximum.
5. Effect tiles are regrouped (pitch, characters, space, technology) and coloured by group; the dev
   recorder's two positions are kept. The same new order shows in the tray menu «Эффект ▸» and in core.txt's
   effects list (both read `VOICES` in order) — an intended visible change.
6. «Пати»: Discord mode is its own card, not a third source; the long explanations moved into «Как устроена
   пати»; the IP warning stays visible.
7. «ИИ-голоса»: the licence and rights texts stay on the page (CC BY attribution), no «Права на голоса» sheet.
8. «Звуки»: the catalog moved into a drawer, with a three-row teaser on the page; pads have no scroller of
   their own.
9. «Записи»: «Готовые файлы» lists this session's files without play or «Показать в папке» (no bridge).
10. «Цвет сферы»: follow the preset or six fixed hues; not exposed to core.txt.
11. Follow-up for a later release (main.js is frozen here): «— Aura.wav» in the save dialog's default name and
    the party window title «Aura — пати».
12. The update chip keeps the brand orange: at the default accent it is the same colour as the actions, set
    apart by its shape (a tinted capsule with a download glyph in the titlebar, never a solid fill) (§10.1).
13. The fish launch animation keeps its own timings (380–1100 ms, 4.5 s fail-safe), exempt from the
    167/250/333 ms ramp (§11.1).
14. «Тонкая настройка»'s chain: «Выравнивание» shows the auto-level switch («вкл»/«выкл»), not the
    compressor's live reduction, which stays on the «Сжатие» meter (§8.1).
15. While a sheet is open, the 30 px drag strip still moves the window rather than closing the sheet (stage-1
    behaviour, §1.3).
