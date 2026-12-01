# Noise suppression bench

`ns_bench` measures what the noise suppression does to a voice, so a change to it (a new model,
noise print, adaptive strength, echo cancelling…) can be judged by numbers instead of by ear.

Clean speech is mixed with recorded noise at 0, 5, 10 and 20 dB SNR, each mixture goes through the
noise stage of the live chain in several settings, and the result is compared with the clean speech.

## What runs

Exactly what `apo.cpp` does with the microphone before the voice chain, in 10 ms blocks:

- **RNNoise** (`aura::Denoiser`) or **DeepFilterNet 3** (`aura::DeepDenoiser`) at a "Шумоподавление"
  strength, through the same `denoiseAmount` / `denoiseGateFloor` mapping as the module;
- the chain's 85 Hz high-pass;
- optionally the pause gate, "Тишина в паузах" (`aura::Dynamics` with the de-esser, auto-level and
  de-plosive off), at the app's default 45.

Tone, compression, doubler and room are left out on purpose: they colour the voice by design and
would swamp every metric. The reference is the clean speech through the same high-pass.

| setting | engine | strength | pause gate |
|---|---|---:|---:|
| `off` | — | 0 | off |
| `gate45` | — | 0 | 45 |
| `rnn30` / `rnn60` / `rnn100` | RNNoise | 30 / 60 / 100 | off |
| `rnn60+gate45` | RNNoise | 60 | 45 |
| `dfn30` / `dfn60` / `dfn100` | DeepFilterNet 3 | 30 / 60 / 100 | off |
| `dfn60+gate45` | DeepFilterNet 3 | 60 | 45 |

Every (mixture, setting) pair runs on a freshly created engine, so results do not depend on the
order or the number of threads. Each mixture is 1.5 s of noise alone (the engines settle on it),
10 s of speech and 1 s of noise; the first 0.5 s are not scored. Speech is set to an active level
of -26 dBFS; the noise is scaled to the SNR against the active speech level. Both levels are
measured above the chain's 85 Hz high-pass, since nothing under it reaches the listener. Engine latency
(RNNoise 480 samples, DeepFilterNet 1440) is measured by cross-correlation and taken out before
scoring.

## Metrics

Per mixture and setting, then averaged:

- **SI-SDR** (dB) of the output against the clean speech, and **SI-SDRi**: the gain over the same
  mixture with everything off.
- **Noise in pauses** (dBFS): the output level where the clean speech is silent (50 dB or more under
  its loudest 20 ms frame; floored at -90 dBFS, where nothing is heard), and **noise reduction**: how much lower it is than with everything off.
- **Speech gain** (dB): how much of the voice itself survives during speech — the projection of the
  output onto the clean speech, 0 dB = untouched, negative = the voice was eaten.
- **LSD** (dB): log-spectral distance from the clean voice during speech, 100 Hz – 8 kHz, 20 ms
  frames; how much the spectrum of the voice was bent (lower is better). Noise left in the output
  raises it too.
- **RTF**: processing time / audio time, on one core with nothing else running.

Output in `native/bench/out/`: `results.md` (tables), `results.json` (every item, plus the
per setting × noise means the gate uses) and `wav/` — for the first voice at 5 dB SNR (and the room
echo): the clean reference, the input mixture and the output of the main settings, for listening.

## Regression gate

`--baseline native/bench/baseline.json` compares every setting × noise type mean (over the four SNRs
and three voices) with the committed baseline and exits with 1 when one got worse by more than:

| metric | allowed change | why |
|---|---|---|
| SI-SDRi | -1.0 dB | about the smallest difference one hears on speech; well above float noise |
| noise reduction | -3.0 dB | the pause level swings more with tiny changes of a gate's timing |
| speech gain | -1.0 dB | the voice getting 1 dB quieter under the suppressor is already a change |
| LSD | +1.0 dB | a clear bend of the voice's spectrum |

The processing is deterministic: the same code on the same material gives the same numbers up to
floating-point differences between compilers and CPUs (DeepFilterNet picks its kernels by CPU), so
a real change shows up whole and the margins only have to absorb that noise. Getting *better* never
fails. Speed is reported, not gated (CI machines vary too much); a setting more than twice as slow
as in the baseline gets a note.

When a change is meant to move the numbers, refresh the baseline from the CI artifact (or a local
run on the recorded set) and commit it with the change:

    cp native/bench/out/results.json native/bench/baseline.json

## Test material

Downloaded by `fetch.sh` from the pinned URLs in `sources.txt`, each checked against its sha256,
into `native/bench/data/` (git-ignored; CI caches it). Nothing large is committed. Only CC0 and
public-domain sources are used, so there is nothing to attribute or share alike.

Speech — [LibriVox](https://librivox.org/pages/public-domain/) recordings, dedicated to the public
domain (archive.org items carry the Public Domain Mark). Two Russian voices, since most users speak
Russian, and one English. 10 s from 0:30 of each (past the LibriVox announcement).

| file | voice | recording | licence |
|---|---|---|---|
| `speech_ru_f.mp3` | Russian, female | А. Н. Афанасьев, «Народные русские сказки», вып. 1, «Лиса, четвёртая сказка», LibriVox volunteers — [russianfairytales1_2007_librivox](https://archive.org/details/russianfairytales1_2007_librivox) | Public domain |
| `speech_ru_m.mp3` | Russian, male | З. Гиппиус, «Чёртова кукла», section 3 — [chortova_kukla_2211_librivox](https://archive.org/details/chortova_kukla_2211_librivox) | Public domain (LibriVox) |
| `speech_en_m.mp3` | English, male | A. Chekhov, *The Bet and Other Stories*, section 10, read by David Wales — [thebet_1708_librivox](https://archive.org/details/thebet_1708_librivox) | Public domain |

Noise — [Freesound](https://freesound.org) sounds under CC0, as Freesound's own 128 kbps MP3
previews of them (no login needed; the same work under the same licence).

| noise type | file | sound | licence |
|---|---|---|---|
| mechanical keyboard | `keyboard.mp3` | [Keyboard Typing 10 (WhiteFox, Mechanical)](https://freesound.org/s/546167/) by grcekh | CC0 |
| mouse clicks | `mouse.mp3` | [Mouse Clicks.wav](https://freesound.org/s/219318/) by joebro10 (looped) | CC0 |
| PC fan | `fan.mp3` | [Computer-fan-Tone-Noise-Hum.wav](https://freesound.org/s/432712/) by OrbitalChiller | CC0 |
| TV | `tv.mp3` | [Muffled TV Program #7](https://freesound.org/s/873562/) by milcahrawr | CC0 |
| other people talking | `babble.mp3` | [Chattering in a restaurant](https://freesound.org/s/171821/) by Joshun | CC0 |
| dog / kids | `dogs.mp3` + `kids.mp3` | [Group_of_Dogs_Barking.WAV](https://freesound.org/s/337101/) by ivolipa, over [children playing](https://freesound.org/s/371377/) by goldkelchen, in equal parts | CC0 |
| street | `street.mp3` | [traffic](https://freesound.org/s/322231/) by rucisko | CC0 |
| room echo | — | generated: the speech in a synthetic room (RT60 0.6 s, direct sound 2 dB over the tail); the target is the dry speech | — |

Perceptual score — `dnsmos_sig_bak_ovr.onnx` is DNSMOS P.835 from
[microsoft/DNS-Challenge](https://github.com/microsoft/DNS-Challenge) (commit `785ab12`), whose
non-code content is under CC BY 4.0 and code under MIT: © Microsoft Corporation, *DNSMOS P.835*,
Reddy, Gopal, Cutler, ICASSP 2022. `dnsmos.js` follows its `dnsmos_local.py` (16 kHz, 9.01 s
windows, the published polynomial mapping; resampling is a plain windowed-sinc, so scores can
differ from the reference script in the second decimal). It scores the listening copies; it is
informational and not part of the gate. PESQ is not used (ITU licensing).

**Offline fallback.** Without `native/bench/data/` (or with `--synthetic`) the bench generates
everything: two synthetic talkers and synthetic fan, keyboard, babble, street and music noise, plus
the room echo. It is meant to check that the bench and the chain run, not to judge quality — the
models do not take the synthetic talker for a human voice. The baseline is for the recorded set;
the gate refuses to compare the two.

## Running it locally

Build as in `.github/workflows/native.yml` (libDF first if DeepFilterNet should be measured; without
`-DAURA_DFN_LIB` only RNNoise is), from the repository root, in Git Bash:

    git clone --depth 1 --branch v0.5.6 https://github.com/Rikorose/DeepFilterNet third_party/dfn
    (cd third_party/dfn && rustup toolchain install 1.72.1 --profile minimal &&
     RUSTFLAGS="-C target-feature=+crt-static" cargo +1.72.1 rustc -p deep_filter --release --locked --lib --features capi --crate-type staticlib)
    cmake -S native -B native/build -A x64 -T ClangCL "-DAURA_DFN_LIB=$(cygpath -m "$PWD/third_party/dfn/target/release/df.lib")"
    cmake --build native/build --config Release --target ns_bench

    native/bench/fetch.sh
    native/build/Release/ns_bench.exe --model third_party/dfn/models/DeepFilterNet3_onnx.tar.gz --baseline native/bench/baseline.json
    node native/bench/dnsmos.js native/bench/data/dnsmos_sig_bak_ovr.onnx native/bench/out/wav   # after npm install

Options: `--data DIR`, `--out DIR`, `--synthetic`, `--wav-snr N` (which SNR gets listening copies,
default 5), `--threads N` (default: all cores). A full run of the recorded set takes under two
minutes on 4 cores; most of it is DeepFilterNet.
