// DEV ONLY — the scenes of `npx electron . --record=<folder> [--scene=<name>]` (scripts/record/main.js).
// A scene says which page is open, how long it lasts, where the pointer goes and when the button goes down and up.
// Places are looked up on the live page (page.rect), so the paths follow the real layout.

// Between key points the pointer speeds up and slows down (smoothstep), like dock.txt's Recorder.Track.
const smooth = (u) => {
  u = Math.max(0, Math.min(1, u));
  return u * u * (3 - 2 * u);
};
function track(keys) {
  return (t) => {
    if (t <= keys[0][0]) return [keys[0][1], keys[0][2]];
    for (let i = 0; i + 1 < keys.length; i++) {
      const [ta, xa, ya] = keys[i];
      const [tb, xb, yb] = keys[i + 1];
      if (t > tb) continue;
      const u = smooth((t - ta) / Math.max(1, tb - ta));
      return [xa + (xb - xa) * u, ya + (yb - ya) * u];
    }
    const last = keys[keys.length - 1];
    return [last[1], last[2]];
  };
}
const centre = (r) => [r.x + r.w / 2, r.y + r.h / 2];
// A click: down, and up a little later
const click = (t) => [[t, 'down'], [t + 110, 'up']];

const scenes = {
  // The voice page with the voice on: the meters live, the pointer picks another character, then raises the bass.
  hero: {
    tab: 'voice',
    async plan(page) {
      const preset = centre(await page.rect('#presets [data-id="radio"]'));
      // «Бас» in «Бас и верх»: the fader box is upright, the range inside it is turned; Эфир sets it to +5 dB
      const fader = await page.rect('#sliders .eq-bank.simple .band:nth-child(1) .fader');
      const thumb = (db) => [fader.x + fader.w / 2, fader.y + fader.h - 8 - ((db + 12) / 24) * (fader.h - 16)];
      const [bx, from] = thumb(5);
      const [, to] = thumb(10);
      const start = [page.W * 0.6, page.H * 0.86];
      return {
        ms: 6000,
        path: track([
          [0, ...start],
          [250, ...start],
          [1000, ...preset],
          [1500, ...preset],
          [2400, bx, from],
          [2650, bx, from],
          [3700, bx, to],
          [3950, bx, to],
          [5200, bx + 150, to + 90],
        ]),
        events: [...click(1100), [2700, 'down'], [3850, 'up']],
      };
    },
  },

  // «Звуки»: a board of made-up sounds; three pads are pressed, each goes into the microphone (the meters show it).
  sounds: {
    tab: 'sounds',
    async plan(page) {
      const pad = async (n) => centre(await page.rect(`#pads .pad:nth-child(${n})`));
      const [a, b, c] = [await pad(2), await pad(4), await pad(6)];
      const start = [page.W * 0.62, page.H * 0.9];
      return {
        ms: 5600,
        path: track([
          [0, ...start],
          [200, ...start],
          [900, ...a],
          [1300, ...a],
          [2000, ...b],
          [2400, ...b],
          [3100, ...c],
          [3600, ...c],
          [4800, c[0] + 60, c[1] + 110],
        ]),
        events: [...click(1000), ...click(2100), ...click(3200)],
      };
    },
  },

  // «Эффекты»: one ready voice is switched on (the tile lights up, its name appears under the title), then another.
  effects: {
    tab: 'effects',
    async plan(page) {
      const tile = async (id) => centre(await page.rect(`#voices .voice:nth-child(${id})`));
      const robot = await tile(11);
      const cave = await tile(16);
      const start = [page.W * 0.66, page.H * 0.88];
      return {
        ms: 5600,
        path: track([
          [0, ...start],
          [200, ...start],
          [1000, ...robot],
          [1500, ...robot],
          [2600, ...cave],
          [3100, ...cave],
          [4600, cave[0] + 90, cave[1] + 80],
        ]),
        events: [...click(1150), ...click(2750)],
      };
    },
  },

  // The module in the microphone, all well: one still frame of «Настройки», no pointer.
  system: {
    tab: 'setup',
    still: true,
    async plan() {
      return { ms: 40, path: null, events: [] };
    },
  },
};

module.exports = { scenes, track };
