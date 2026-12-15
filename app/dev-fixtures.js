// DEV ONLY — never packaged (see "files" in package.json) and never loaded unless the window
// was started with --data=<state>. Replaces everything the window gets from outside (sounds,
// catalogue, devices, module messages) with the realistic worst case, to see what breaks.
//
// States: demo (no fixture) · worst · empty · one · many · live · off · firstrun · muted · tuned · broken · nomodule ·
// party · calm · effects · custom · aiready · ainone · aidl · aiworst · files · outdated · misplaced · silent · ghub · hue · accent. The named states of «Сфера» extend `one`
// with sys (merged into every status poll), state (merged into the app state at boot, never saved), levels, theme, ai
// (the AI voices' status, in place of main.js's), partyApps (the programs «Пати» lists, never the real ones) and files
// («Готовые файлы» of this run; `at` is ms before the start). Ctrl+Shift+D shows the switch; hidden buttons run scenarios for shot runs
// (AURA_CLICK='#devTune' and so on). 12 s after load the console gets the overflow check of the open page and sheet.
(() => {
  const which = new URLSearchParams(location.search).get('data'); // not `state`: the scenarios below read app.js's state

  // Sound names as people really upload and rename them. Pad names are capped at 40 characters
  // by the app, catalogue titles at 80.
  const TITLES = [
    'Мужик орёт на кассира в Пятёрочке потому что закончились пакеты (полная версия)', // 79, the cap
    'discord-notification-sound-but-its-earrape-bass-boosted-10-hours-version.mp3', // unbreakable
    'я', // one letter
    'Bruh',
    '🔥🔥🔥 СИГМА 🔥🔥🔥 МЬЮИНГ 🔥🔥🔥',
    '<b>жирный</b> &amp; звук **не жирный**', // must stay literal
    'Đặng Thị Ngọc Hân nói gì đó', // stacked diacritics
    '王秀英的声音很大声音很大声音很大声音很大声音很大', // CJK, no spaces
    'صوت مضحك جدا من تيك توك', // RTL
    'IMG_20250914_183022_HDR_portrait_edited_edited.HEIC',
    'Bruh', // identical names
    '   ', // blank title
  ];
  const catalogItem = (title, i) => ({
    id: 1000 + i,
    file: 1000 + i,
    ext: 'mp3',
    title,
    duration: [0, 1, 20, 3599, 7][i % 5],
    likes: [1340327, 0, 1, 778, 99999][i % 5],
    explicit: i % 3 === 0,
    loud: i % 2 === 0,
  });
  const pad = (name, i, key) => ({ id: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}.mp3`, name: name.slice(0, 40), ...(key ? { key } : {}) });

  const worst = {
    pads: [
      pad(TITLES[0], 0, 'Ctrl+Alt+Shift+PageDown'), // the longest combination there is — and "taken"
      pad(TITLES[1], 1),
      pad('я', 2),
      pad(TITLES[4], 3, 'Ctrl+Alt+Shift+num7'),
      pad(TITLES[5], 4),
      pad(TITLES[6], 5),
      pad(TITLES[7], 6),
      pad(TITLES[8], 7),
      pad(TITLES[9], 8),
      pad('Bruh', 9),
      pad('Bruh', 10),
      pad('Очень длинное название которое обрезано', 11, 'F13'),
    ],
    failedHotkeys: ['Ctrl+Alt+Shift+PageDown', 'Ctrl+Alt+2'],
    hotkeys: { power: 'Ctrl+Alt+Shift+PageDown', mute: '' },
    catalog: () => ({ total: 19252, items: TITLES.map(catalogItem) }),
    mediaDevices: [
      ['audioinput', 'Набор микрофонов (Технология Intel® Smart Sound для цифровых микрофонов)'],
      ['audioinput', 'Микрофон (2- Realtek(R) Audio High Definition Audio Device Front Panel USB Audio CODEC) (0bda:4c07)'],
      ['audioinput', 'AUX'],
      ['audiooutput', 'Динамики (NVIDIA High Definition Audio — LG ULTRAGEAR 27GP850-B DisplayPort 1.4)'],
      ['audiooutput', 'CABLE Input (VB-Audio Virtual Cable)'],
      ['audiooutput', 'Наушники (AirPods Pro пользователя Александра Вишневская-Ковальчик Stereo)'],
    ],
    captureDevices: [
      { guid: '{11111111-1111-1111-1111-111111111111}', name: 'Набор микрофонов — Технология Intel® Smart Sound для цифровых микрофонов', current: true },
      { guid: '{22222222-2222-2222-2222-222222222222}', name: 'Микрофон — 2- Realtek(R) Audio High Definition Audio Device Front Panel USB Audio', current: false },
      { guid: '{33333333-3333-3333-3333-333333333333}', name: 'AUX — X', current: false },
    ],
    status: 'Не удалось запустить звук: NotReadableError: Could not start audio source because the device is in use by another application (0x8889000A)',
    sysMessage: 'Не удалось скопировать модуль в C:\\Program Files\\Aura (ошибка 5). Не все записи реестра удалось сделать. Запустите удаление и попробуйте снова.',
    levels: { in: -120, out: 3.2, gr: -24.53, lufs: -70, voice: 1, deep: -1, engine: 0 },
    state: { on: false }, // its error shows the retry state
  };

  const fixtures = {
    worst,
    empty: { pads: [], catalog: () => ({ total: 0, items: [] }), mediaDevices: [], captureDevices: [], hotkeys: { power: '', mute: '' }, failedHotkeys: [] },
    one: {
      pads: [pad('Bruh', 0)],
      catalog: () => ({ total: 1, items: [catalogItem('Bruh', 2)] }),
      mediaDevices: [['audioinput', 'Микрофон'], ['audiooutput', 'Динамики']],
      captureDevices: [{ guid: '{11111111-1111-1111-1111-111111111111}', name: 'Микрофон — USB', current: true }],
      failedHotkeys: [],
    },
    many: {
      pads: Array.from({ length: 150 }, (_, i) => pad(TITLES[i % TITLES.length].trim() || `Звук ${i + 1}`, i)),
      catalog: (c) => ({ total: 19252, items: Array.from({ length: 24 }, (_, i) => catalogItem(TITLES[(c.items.length + i) % TITLES.length], c.items.length + i)) }),
      mediaDevices: Array.from({ length: 14 }, (_, i) => [i % 2 ? 'audiooutput' : 'audioinput', `Устройство ${i + 1} (USB Audio Device)`]),
      captureDevices: Array.from({ length: 9 }, (_, i) => ({ guid: `{${String(i).repeat(8)}-1111-1111-1111-111111111111}`, name: `Микрофон ${i + 1} — USB Audio Device`, current: i === 0 })),
      failedHotkeys: [],
    },
  };

  // Named states of the app: each extends `one`, so boot finds pads, devices, the catalogue and hotkeys as usual
  const one = fixtures.one;
  const sysLive = { available: true, installed: true, alive: true, outdated: false, detached: false, misplaced: false, ghub: false };
  const live = { on: true, preset: 'studio', enhance: 60, fx: 'none', onboarded: true, tuned: false, autoPreset: null, party: false, mute: false, monitor: false, auto: true, selfHear: false, eqTab: 'simple' };
  const levels = { in: -24, out: -17, gr: -4.2, lufs: -18, voice: 1, deep: 1, engine: 0 };
  // The flags are false as well, so this machine's own outdated module (or an open G HUB) does not leak into the state
  const noModule = { available: true, installed: false, alive: false, outdated: false, detached: false, misplaced: false, ghub: false };
  // «Эффекты»: a voice on, its hotkeys (one of them taken by another program), the chain's noise and output lit
  const effects = {
    ...one,
    sys: sysLive,
    levels,
    state: { ...live, fx: 'robot', voiceF0: 118, g: { ns: 40, pop: 50, clean: 45, dereverb: 0 }, loud: -18, fxKeys: { robot: 'Ctrl+Alt+Shift+PageDown', girl: 'Ctrl+Alt+1', cave: 'F13' } },
    failedHotkeys: ['Ctrl+Alt+Shift+PageDown'],
  };
  // «ИИ-голоса»: what main.js's aiStatus answers (app.js aiStatusNow)
  const aiNone = { encoder: false, downloading: null, megabytes: 378, base: { present: false, speakers: 109, downloading: null, megabytes: 111 }, voices: [], live: { on: false } };
  const aiReady = {
    encoder: true,
    downloading: null,
    megabytes: 378,
    base: { present: true, speakers: 109, downloading: null, megabytes: 111 },
    voices: [
      { id: 'v1', name: 'Капитан', pitched: true },
      { id: 'v2', name: 'Диктор вечерних новостей — модель v2 final (1) очень длинное имя', pitched: false },
      { id: 'v3', name: '🔥 Сказочница 🔥', pitched: true },
    ],
    live: { on: false },
  };
  const named = TITLES.filter((t) => t.trim());
  const aiWorst = { ...aiReady, voices: Array.from({ length: 14 }, (_, i) => ({ id: 'w' + i, name: named[i % named.length], pitched: i % 2 === 0 })) };
  Object.assign(fixtures, {
    live: { ...one, sys: sysLive, state: live, levels },
    off: { ...one, sys: sysLive, state: { ...live, on: false } },
    firstrun: { ...one, sys: noModule, state: { ...live, on: false, onboarded: false, enhance: 0 } },
    muted: { ...one, sys: sysLive, state: { ...live, mute: true }, levels },
    tuned: {
      ...one,
      sys: sysLive,
      state: {
        ...live,
        tuned: true,
        voiceF0: 160,
        preset: 'auto',
        autoPreset: {
          v: { density: 60, multiband: 55, sat: 35, excite: 15, deess: 60, space: 0, width: 0, pitch: 0 },
          eq: { f100: 4, f200: 2, f400: -3, f3200: 3, f11000: 2 },
          about: 'Определил высокий мужской или низкий женский голос (около 160 Гц), шум заметный — верх поднят осторожно',
          hp: 80,
        },
      },
      levels,
    },
    broken: { ...one, sys: { available: true, installed: true, alive: false, detached: true, outdated: false, misplaced: false, ghub: false }, state: live },
    nomodule: { ...one, sys: noModule, state: { ...live, outputId: '' } },
    party: {
      ...one,
      sys: sysLive,
      state: { ...live, party: true },
      levels,
      partyApps: [
        { pid: 4121, name: 'Spotify', title: 'Spotify Premium' },
        { pid: 7789, name: 'chrome', title: 'Очень длинное название вкладки, которое не помещается в список — YouTube — Google Chrome' },
        { pid: 9003, name: 'Discord', title: '#общий | Сервер друзей — Discord' },
      ],
    },
    calm: { ...one, sys: sysLive, state: live, levels, theme: { reducedMotion: true } },
    effects,
    custom: { ...effects, state: { ...effects.state, fx: 'custom', fxCustom: { pitch: 5, formant: -2, robot: 40, drive: 20, echo: 30, space: 50, trem: 0, phone: 1 } } },
    aiready: { ...one, sys: sysLive, levels, state: { ...live, aiVoice: 'base', aiSpeaker: 37 }, ai: aiReady },
    ainone: { ...one, sys: sysLive, state: live, ai: aiNone },
    aidl: { ...one, sys: sysLive, state: live, ai: { ...aiNone, downloading: 0.42, base: { ...aiNone.base, downloading: 0.7 } } },
    aiworst: { ...one, sys: sysLive, levels, state: { ...live, aiVoice: 'w13', aiSpeaker: 37 }, ai: aiWorst },
    files: {
      ...one,
      sys: sysLive,
      state: live,
      levels,
      files: [
        { name: 'Обзор игры — озвучка.wav', seconds: 42.4, kind: 'file', at: -4000 },
        { name: 'Дубль — Aura.wav', seconds: 65, kind: 'take', at: -600000 },
        { name: 'IMG_20250914_183022_HDR_portrait_edited_edited — Aura.wav', seconds: 3599, kind: 'ai', at: -7200000 },
        { name: 'я.wav', seconds: 0.4, kind: 'take', at: -61000 },
      ],
    },
    // «Настройки»: the module's other states (the card turns «silent» 6 s after the orb starts), a fixed orb colour, core.txt's accent
    outdated: { ...one, sys: { ...sysLive, outdated: true }, state: live, levels },
    misplaced: { ...one, sys: { ...sysLive, misplaced: true, alive: false }, state: live },
    silent: { ...one, sys: { ...sysLive, alive: false }, state: live },
    ghub: { ...one, sys: { ...sysLive, alive: false, detached: true, ghub: true }, state: live },
    hue: { ...one, sys: sysLive, levels, state: { ...live, orbHue: 330 } },
    accent: { ...one, sys: sysLive, levels, state: live, theme: { accent: '#2D7FF9', reducedMotion: false } },
  });

  const f = fixtures[which];
  window.devFixture = f
    ? { ...f, devices: () => f.mediaDevices.map(([kind, label], i) => ({ kind, label, deviceId: `fixture-${i}` })) }
    : null;

  // The switch: plain chrome at the bottom left, obviously not part of the design under test. Hidden until Ctrl+Shift+D:
  // with every state it would cover the island or the dock at 940 px.
  const bar = document.createElement('div');
  bar.hidden = true;
  bar.style.cssText =
    'position:fixed;left:12px;bottom:96px;top:auto;transform:none;z-index:99;display:flex;flex-direction:column;gap:2px;padding:3px;border-radius:9px;background:#3a3a3c;font:12px system-ui;';
  addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyD') bar.hidden = !bar.hidden;
  });
  const STATES = [['', 'Demo data'], ['worst', 'Worst case'], ['empty', 'Empty'], ['one', 'One'], ['many', '150 pads'], ['live', 'Live'], ['off', 'Off'], ['firstrun', 'First run'], ['muted', 'Muted'], ['tuned', 'Tuned'], ['broken', 'Broken'], ['nomodule', 'No module'], ['party', 'Party'], ['calm', 'Calm'], ['effects', 'Effects'], ['custom', 'Custom'], ['aiready', 'AI ready'], ['ainone', 'AI none'], ['aidl', 'AI download'], ['aiworst', 'AI worst'], ['files', 'Files'], ['outdated', 'Outdated'], ['misplaced', 'Misplaced'], ['silent', 'Silent'], ['ghub', 'G HUB'], ['hue', 'Hue'], ['accent', 'Accent']];
  for (const [id, label] of STATES) {
    const b = document.createElement('button');
    b.textContent = label;
    const active = (which || '') === id || (!fixtures[which] && id === '');
    b.style.cssText = `border:0;border-radius:7px;padding:4px 10px;cursor:pointer;font:inherit;color:${active ? '#000' : '#ddd'};background:${active ? '#fff' : 'transparent'};`;
    b.addEventListener('click', () => {
      const q = new URLSearchParams(location.search);
      q.set('data', id || 'demo');
      location.search = q.toString(); // survives a reload
    });
    bar.append(b);
  }
  document.body.append(bar);

  // Scenarios for shot runs: hidden buttons that AURA_CLICK can press. They call app.js's own functions.
  const whenOn = async () => {
    for (let i = 0; i < 80 && !engine.running; i++) await new Promise((r) => setTimeout(r, 100));
    return engine.running;
  };
  const scenarios = {
    devHold: () => holdCompare(true, $('#compare')), // and leaves it held
    devSample: async () => (await whenOn()) && $('#sample').click(),
    devTune: async () => (await whenOn()) && $('#tune').click(),
    devVerdict: async () => {
      await whenOn(); // the start would take the island back from the flash
      await new Promise((r) => setTimeout(r, Math.max(0, 7000 - performance.now()))); // the 8 s flash still shows at the 14 s capture
      showVerdict({ text: state.autoPreset?.about || 'Определил голос', playing: true });
      flash('Готово · играет ваша запись с новым звуком', false, 8000);
    },
    devFineFreq: () => {
      AuraView.openSheet('fine');
      queueEq();
      showEqTab('freq');
    },
    devPartyAsk: async () => {
      const name = 'Александра Вишневская-Ковальчик';
      await whenOn(); // the start would take the island back from the flash
      await new Promise((r) => setTimeout(r, Math.max(0, 7000 - performance.now())));
      partyRequest({ id: 'dev', name }, false); // a dot, no jump
      flash(`${name} хочет войти в пати`, false, 8000); // the same text held longer, so the 14 s capture still shows it
    },
    devHub: () => console.log('[hub] ' + JSON.stringify(hubSettingsNow())),
    // «Тонкая настройка»: the chain's «Эквалайзер» link pressed once the sheet has slid in
    devChainEq: () => {
      AuraView.openSheet('fine');
      setTimeout(() => $('#chain [data-stage="eq"]').click(), 600);
    },
    // «Пати», drawn from app.js's own state (no network, no directory): the host with three friends, a crowd, a guest
    // waiting at the door, Discord mode with the site in the browser (held against the real status poll)
    devPartyHost: () => {
      partyRole = 'host';
      partyCodeNow = 'ABCD-2345';
      partyPeople.clear();
      partyPeople.set('a', { name: 'Маша', state: 'on' });
      partyPeople.set('b', { name: 'Александра Вишневская-Ковальчик', state: 'asking' });
      partyPeople.set('c', { name: 'Дима', state: 'in' });
      renderPartyNet();
    },
    devPartyCrowd: () => {
      partyRole = 'host';
      partyCodeNow = 'ABCD-2345';
      partyPeople.clear();
      ['я', 'Bruh', '🔥🔥🔥 СИГМА 🔥🔥🔥', 'صوت مضحك', '王秀英', 'Đặng Thị Ngọc Hân', 'Александра Вишневская-Ковальчик', 'Bruh', 'Маша'].forEach((name, i) =>
        partyPeople.set('p' + i, { name, state: ['on', 'asking', 'in'][i % 3] })
      );
      renderPartyNet();
    },
    devPartyGuest: () => {
      partyRole = 'guest';
      partyGuestIn = false;
      renderPartyNet('Нашёл пати. Жду, пока хост впустит…');
    },
    devPartyDiscord: () => {
      const hold = () => {
        partyDiscordNow = { available: true, on: true, site: true, found: true, hearing: false };
        state.partyDiscord = true;
        state.partyDiscordWhere = 'browser';
        renderPartyDiscord();
      };
      hold();
      setInterval(hold, 500);
    },
    // «Звуки»: the first pad ringed as playing (no sound); the pad menu opened where a right click would
    devPadPlaying: () => {
      padPlaying.set({}, String(state.pads[0].id));
      markPadsPlaying();
    },
    devPadMenu: () => {
      const p = $('#pads .pad');
      const r = p.getBoundingClientRect();
      p.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 24, clientY: r.top + 20 }));
    },
    // The open page scrolled to its end (twice: the first pass can land before late content)
    devScrollEnd: () => {
      const go = () => {
        const p = document.querySelector('.page:not([hidden])');
        if (p) p.scrollTop = p.scrollHeight;
      };
      setTimeout(go, 3000);
      setTimeout(go, 8000);
    },
    // The live AI voice as the worker reports it: ringed hero, load bar, the live sentence (UI only, no worker runs)
    devAiLive: () => {
      fixture.ai.live = { on: true, ms: 61, worst: 118, late: 3 };
      aiLiveOn = true;
      $('#aiLive').checked = true;
      renderAi();
    },
  };
  for (const [id, run] of Object.entries(scenarios)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.hidden = true;
    b.addEventListener('click', run);
    document.body.append(b);
  }

  // Overflow check, after the page and its sheets have settled: anything wider than the window, or text cut off
  // without an ellipsis, in the open page or sheet. The shot runs read it from the console.
  setTimeout(() => {
    const bad = [];
    for (const el of document.querySelectorAll('.page:not([hidden]) *, .sheet.open *')) {
      if (!el.getClientRects().length || /^(INPUT|SELECT|TEXTAREA|OPTION|svg|use|path)$/i.test(el.tagName)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'inline' || cs.display === 'contents') continue;
      if (el.closest('.vh') || cs.clipPath === 'inset(50%)') continue;
      const r = el.getBoundingClientRect();
      const clipped = el.scrollWidth > el.clientWidth + 1 && !/auto|scroll/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis';
      if (r.right > innerWidth + 0.5 || r.left < -0.5 || clipped) bad.push(el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + [...el.classList].join('.'));
    }
    console.log('[dev] overflow: ' + (bad.length ? [...new Set(bad)].slice(0, 12).join(' | ') : 'none'));
    const friends = document.querySelector('.page:not([hidden]) #partyFriends');
    if (friends) console.log('[dev] friends: ' + friends.clientWidth + ' px');
  }, 12000);
})();
