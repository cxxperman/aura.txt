// DNSMOS P.835 (Microsoft, DNS Challenge: model CC BY 4.0, reference code MIT) on the listening
// copies ns_bench writes: a perceptual estimate of speech quality (SIG), background (BAK) and
// overall (OVRL), 1..5. Informational only, the regression gate does not use it.
//
//   node native/bench/dnsmos.js <sig_bak_ovr.onnx> <wav folder> [out.md]
//
// Follows dnsmos_local.py: 16 kHz mono, 9.01 s windows one second apart, averaged, then the
// published polynomial mapping. Uses the onnxruntime-node the app already depends on.
'use strict';
const fs = require('fs');
const path = require('path');
const ort = require('onnxruntime-node');

const SR = 16000;
const WINDOW = Math.floor(9.01 * SR);

function readWav(file) {
  const b = fs.readFileSync(file);
  let at = 12, fmt = null;
  while (at + 8 <= b.length) {
    const id = b.toString('ascii', at, at + 4), size = b.readUInt32LE(at + 4), body = at + 8;
    if (id === 'fmt ') fmt = { channels: b.readUInt16LE(body + 2), rate: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) };
    if (id === 'data') {
      if (!fmt || fmt.bits !== 16) throw new Error(`${file}: only 16-bit PCM is read`);
      const frames = Math.floor(size / 2 / fmt.channels), x = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let s = 0;
        for (let c = 0; c < fmt.channels; c++) s += b.readInt16LE(body + (i * fmt.channels + c) * 2);
        x[i] = s / fmt.channels / 32768;
      }
      return { x, rate: fmt.rate };
    }
    at = body + size + (size & 1);
  }
  throw new Error(`${file}: no audio`);
}

// 48 kHz -> 16 kHz: windowed-sinc low-pass at 7.2 kHz, keep every third sample.
function to16k({ x, rate }) {
  if (rate === SR) return x;
  if (rate !== 48000) throw new Error(`unsupported rate ${rate}`);
  const half = 48, cut = 0.9 / 3, h = [];
  for (let k = -half; k <= half; k++) {
    const sinc = k === 0 ? 1 : Math.sin(Math.PI * cut * k) / (Math.PI * cut * k);
    h.push(cut * sinc * (0.42 + 0.5 * Math.cos(Math.PI * k / half) + 0.08 * Math.cos(2 * Math.PI * k / half)));
  }
  const y = new Float32Array(Math.floor(x.length / 3));
  for (let i = 0; i < y.length; i++) {
    let s = 0;
    for (let k = -half; k <= half; k++) {
      const j = i * 3 + k;
      if (j >= 0 && j < x.length) s += x[j] * h[k + half];
    }
    y[i] = s;
  }
  return y;
}

const poly = (c, v) => c.reduce((acc, k) => acc * v + k, 0);
const P_SIG = [-0.08397278, 1.22083953, 0.0052439];
const P_BAK = [-0.13166888, 1.60915514, -0.39604546];
const P_OVR = [-0.06766283, 1.11546468, 0.04602535];

async function score(session, audio) {
  let x = audio;
  while (x.length < WINDOW) { const y = new Float32Array(x.length * 2); y.set(x); y.set(x, x.length); x = y; }
  const hops = Math.floor(x.length / SR - 9.01) + 1;
  const sum = [0, 0, 0];
  for (let h = 0; h < hops; h++) {
    const seg = x.slice(h * SR, h * SR + WINDOW);
    if (seg.length < WINDOW) continue;
    const out = await session.run({ input_1: new ort.Tensor('float32', seg, [1, WINDOW]) });
    const [sig, bak, ovr] = out[session.outputNames[0]].data;
    sum[0] += poly(P_SIG, sig); sum[1] += poly(P_BAK, bak); sum[2] += poly(P_OVR, ovr);
  }
  return sum.map((v) => v / hops);
}

(async () => {
  const [model, dir, outMd] = process.argv.slice(2);
  if (!model || !dir) { console.error('usage: node dnsmos.js <sig_bak_ovr.onnx> <wav folder> [out.md]'); process.exit(2); }
  const session = await ort.InferenceSession.create(model);
  const rows = new Map(), settings = [];
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.wav')).sort()) {
    // <noise>_<snr>dB_<setting>.wav, <noise>_rev_<setting>.wav, <voice>_clean.wav
    const m = name.match(/^(.+?)_(\d+dB|rev)_(.+)\.wav$/) || name.match(/^(.+)_(clean)\.wav$/);
    if (!m) continue;
    const [sig, bak, ovr] = await score(session, to16k(readWav(path.join(dir, name))));
    const row = m[2] === 'clean' ? `${m[1]} (clean)` : `${m[1]} ${m[2]}`, setting = m[3] || 'clean';
    if (!rows.has(row)) rows.set(row, {});
    rows.get(row)[setting] = { sig, bak, ovr };
    if (!settings.includes(setting)) settings.push(setting);
  }
  const order = ['clean', 'input', 'off'];
  settings.sort((a, b) => (order.includes(a) ? order.indexOf(a) : 9) - (order.includes(b) ? order.indexOf(b) : 9) || a.localeCompare(b));
  let md = '### DNSMOS P.835 (OVRL, with SIG / BAK; 1..5, higher is better)\n\n| clip |' + settings.map((s) => ` ${s} |`).join('') + '\n|---|' + settings.map(() => '---|').join('') + '\n';
  for (const [row, cells] of rows) {
    md += `| ${row} |` + settings.map((s) => (cells[s] ? ` ${cells[s].ovr.toFixed(2)} (${cells[s].sig.toFixed(2)} / ${cells[s].bak.toFixed(2)}) |` : ' |')).join('') + '\n';
  }
  process.stdout.write(md);
  if (outMd) fs.writeFileSync(outMd, md);
})().catch((e) => { console.error(e); process.exit(1); });
