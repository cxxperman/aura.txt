// Проверка подсказок по микрофону (app/coach.js) без звука: подсказчику скармливаются выдуманные
// 10-мс кадры — уровень, пик, энергия ниже 60 Гц и в 100–300 Гц, дБ, — как их шлёт VoiceCoach из engine.js.
//   node scripts/coach-test.js
'use strict';
const path = require('path');
const { create, T } = require(path.join(__dirname, '..', 'app', 'coach.js'));

let failed = 0;
const check = (ok, text) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ок ' : 'НЕТ'}  ${text}`);
};

// A talker: words of 25 frames with a ripple, then the end of the word falls away (`decayPerFrame` dB
// per 10 ms — fast on a dry close voice, slow in an echoing room), then a pause at the room's level.
function talker({ level = -24, floor = -70, decayPerFrame = 12, body = -7, peakOver = 12, pause = 30, noiseRipple = 0.5, plosiveEvery = 0, clipEvery = 0 } = {}) {
  let k = 0;
  const word = 25;
  return function next() {
    const len = word + 40 + pause;
    const i = k % len;
    const w = Math.floor(k / len);
    k++;
    const room = floor + noiseRipple * Math.sin(k * 1.7);
    let r, lo, p;
    if (i < word) {
      r = level + 3 * Math.sin(i * 0.7);
      lo = r - 22;
      p = r + peakOver;
      if (plosiveEvery && w % plosiveEvery === 0 && i < 5) { r = level + 4; lo = r - 1; p = r + 10; } // a "p" straight into the capsule
      if (clipEvery && k % clipEvery === 0) p = 0;
    } else {
      r = Math.max(room, level - 1 - decayPerFrame * (i - word + 1));
      lo = r - 22;
      p = r + 10;
    }
    return [r, p, lo, r + body];
  };
}

// Runs `seconds` of a talker through the coach; returns every hint shown, per 100 ms.
function run(coach, next, seconds, ctx = { ns: 0, dereverb: 0, off: {} }) {
  const shown = [];
  for (let b = 0; b < seconds * 10; b++) {
    const batch = [];
    for (let f = 0; f < 10; f++) batch.push(...next());
    coach.push(batch);
    shown.push(coach.update(ctx));
  }
  return shown;
}
const ids = (shown) => [...new Set(shown.filter(Boolean).map((h) => h.id))];
const last = (shown) => shown[shown.length - 1];

// 1. A good voice in a quiet room: two minutes, never a word.
{
  const c = create();
  const shown = run(c, talker(), 120);
  check(ids(shown).length === 0, `обычный голос, тихая комната — подсказок нет (${ids(shown).join(', ') || 'нет'}; спад ${Math.round(c.measures.decay)} мс, тело ${c.measures.body?.toFixed(1)} дБ)`);
}
// The first 5 seconds are quiet whatever happens.
{
  const c = create();
  const shown = run(c, talker({ clipEvery: 7 }), 4);
  check(ids(shown).length === 0, 'первые секунды — молчит, даже если микрофон перегружен');
}
// 2. Clipping: shown, and gone a while after the clipping stops.
{
  const c = create();
  const shown = run(c, talker({ clipEvery: 13 }), 20);
  check(last(shown)?.id === 'clip', `перегруз — «${last(shown)?.text}»`);
  const after = run(c, talker(), 25);
  check(after.slice(-30).every((h) => !h), 'перегруз прошёл — подсказка ушла сама');
  const again = run(c, talker({ clipEvery: 13 }), 20);
  check(again.every((h) => h?.id !== 'clip'), 'та же подсказка не возвращается минуту');
}
// 3. Too quiet, and the hysteresis: a little louder is not yet "fixed".
{
  const c = create();
  const shown = run(c, talker({ level: -52, floor: -80 }), 20);
  check(last(shown)?.id === 'quiet', `тихий голос — «${last(shown)?.text}»`);
  const nearly = run(c, talker({ level: -43, floor: -80 }), 15);
  check(last(nearly)?.id === 'quiet', 'чуть громче, но ещё тихо — подсказка остаётся');
  const fine = run(c, talker({ level: -26, floor: -80 }), 25);
  check(!last(fine), 'нормальная громкость — подсказка ушла');
}
// 4. Loud steady noise: only while the noise suppressor is off.
{
  const c = create();
  const shown = run(c, talker({ floor: -44 }), 20);
  check(last(shown)?.id === 'noise' && last(shown).action, `ровный шум, шумодав выключен — «${last(shown)?.text}» с кнопкой «${last(shown)?.action}»`);
  const c2 = create();
  const withNs = run(c2, talker({ floor: -44 }), 20, { ns: 50, dereverb: 0, off: {} });
  check(ids(withNs).length === 0, 'тот же шум со включённым шумодавом — молчит');
  const c3 = create();
  const uneven = run(c3, talker({ floor: -44, noiseRipple: 8 }), 20);
  check(!ids(uneven).includes('noise'), 'шум, который скачет (не ровный), — не повод');
}
// 5. Plosives.
{
  const c = create();
  const shown = run(c, talker({ plosiveEvery: 3 }), 30);
  check(last(shown)?.id === 'plosive', `удары «п» в микрофон — «${last(shown)?.text}»`);
  const c2 = create();
  const once = run(c2, talker({ plosiveEvery: 40 }), 30);
  check(!ids(once).includes('plosive'), 'один удар за полминуты — не повод');
}
// 6. An echoing room: the ends of words take ~200 ms to fall by 20 dB.
{
  const c = create();
  const shown = run(c, talker({ decayPerFrame: 1 }), 40);
  check(last(shown)?.id === 'echo' && last(shown).action, `эхо комнаты — «${last(shown)?.text}» (спад ${Math.round(c.measures.decay)} мс)`);
  const c2 = create();
  const on = run(c2, talker({ decayPerFrame: 1 }), 40, { ns: 0, dereverb: 40, off: {} });
  check(last(on)?.id === 'echo' && !last(on).action, '«Эхо комнаты» уже включено — совет без кнопки');
  const c3 = create();
  const off = run(c3, talker({ decayPerFrame: 1 }), 40, { ns: 0, dereverb: 0, off: { echo: true } });
  check(ids(off).length === 0, 'подсказку про эхо отключили навсегда — молчит');
}
// 7. Far from the microphone: some room and little body in the voice.
{
  const c = create();
  const shown = run(c, talker({ decayPerFrame: 1.5, body: -18 }), 40);
  check(last(shown)?.id === 'far', `далеко от микрофона — «${last(shown)?.text}» (спад ${Math.round(c.measures.decay)} мс, тело ${c.measures.body?.toFixed(1)} дБ)`);
  const c2 = create();
  const close = run(c2, talker({ decayPerFrame: 1.5, body: -7 }), 40);
  check(!ids(close).includes('far'), 'та же комната, но голос с телом — «далеко» не говорит');
}
// 8. ×: hidden now, the problem still there.
{
  const c = create();
  let shown = run(c, talker({ clipEvery: 13 }), 20);
  check(last(shown)?.id === 'clip', 'перегруз показан');
  c.snooze('clip', 600);
  shown = run(c, talker({ clipEvery: 13 }), 10);
  check(shown.every((h) => !h), '× — скрыта, пока не пройдёт время');
}
// 9. The module's raw peaks count as clipping too (with it the window hears the processed voice).
{
  const c = create();
  const next = talker();
  let shown = null;
  for (let b = 0; b < 200; b++) {
    const batch = [];
    for (let f = 0; f < 10; f++) batch.push(...next());
    c.push(batch);
    if (b % 2 === 0) c.modulePeak(b > 80 ? 0 : -6);
    shown = c.update({ ns: 0, dereverb: 0, off: {} });
  }
  check(shown?.id === 'clip', 'пики из модуля в микрофоне — тоже перегруз');
}
check(T.cooldown >= 3000 && T.off >= 30, 'пороги не дёргают: подсказка держится и не возвращается сразу');

console.log(failed ? `НЕ ПРОШЛО: ${failed}` : 'всё прошло');
process.exit(failed ? 1 : 0);
