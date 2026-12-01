// ns_bench — measures the noise suppression with numbers instead of by ear.
//
//   ns_bench [--data DIR] [--synthetic] [--model DFN.tar.gz] [--out DIR] [--baseline FILE]
//            [--wav-snr N] [--threads N]
//
// Clean speech is mixed with recorded noise at several SNRs, every mixture goes through the
// noise stage of the live chain in several settings, and the result is compared with the clean
// speech. See native/bench/README.md for the material, the metrics and the regression gate.
//
// What runs is the part of the chain that decides about noise, exactly as apo.cpp calls it:
// RNNoise or DeepFilterNet (aura::Denoiser / aura::DeepDenoiser, 10 ms blocks), then the chain's
// own high-pass and its pause gate ("Тишина в паузах", aura::Dynamics). Tone, compression,
// doubler and room are left out on purpose: they colour the voice by design and would swamp
// every metric here. The high-pass is applied to the reference too, so it costs nothing.
#define DR_MP3_IMPLEMENTATION
#include "dr_mp3.h"
#define DR_WAV_IMPLEMENTATION
#include "dr_wav.h"

#include "aura_dsp.h"
#include "aura_denoise.h"
#ifdef AURA_HAVE_DFN
#include "aura_dfn.h"
#endif

#include <xmmintrin.h>

#include <atomic>
#include <chrono>
#include <complex>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

namespace fs = std::filesystem;

constexpr int kSr = 48000;
constexpr int kBlock = 480;             // the audio engine's usual 10 ms buffer
constexpr double kLead = 1.5;           // noise alone before the speech: the suppressors settle on it
constexpr double kTail = 1.0;
constexpr double kSpeech = 10.0;        // seconds of speech per item
constexpr double kSkip = 0.5;           // start-up transients are not scored
constexpr int kFrame = 960;             // 20 ms analysis frames
constexpr int kMaxLag = 2400;           // the slowest engine is ~30 ms late
constexpr float kSpeechLevelDb = -26;   // active speech level of every mixture, a typical microphone
const int kSnrs[] = {0, 5, 10, 20};

// ---------------------------------------------------------------- settings under test

struct Config {
  const char* name;
  int engine;      // -1 none, 0 RNNoise, 1 DeepFilterNet
  float strength;  // "Шумоподавление" / 100
  float gate;      // "Тишина в паузах" / 100; below zero = off
  bool listen;     // write its output as WAV
};
const Config kConfigs[] = {
    {"off", -1, 0, -1, true},
    {"gate45", -1, 0, 0.45f, false},
    {"rnn30", 0, 0.30f, -1, false},
    {"rnn60", 0, 0.60f, -1, true},
    {"rnn100", 0, 1.00f, -1, true},
    {"rnn60+gate45", 0, 0.60f, 0.45f, true},
    {"dfn30", 1, 0.30f, -1, false},
    {"dfn60", 1, 0.60f, -1, true},
    {"dfn100", 1, 1.00f, -1, true},
    {"dfn60+gate45", 1, 0.60f, 0.45f, true},
};
constexpr int kConfigCount = int(sizeof(kConfigs) / sizeof(kConfigs[0]));

// ---------------------------------------------------------------- small signal tools

static float rnd(unsigned& s) { s = s * 1664525u + 1013904223u; return float(s >> 8) / 8388608.0f - 1.0f; }

static void fft(std::vector<std::complex<double>>& a, bool inverse) {
  const size_t n = a.size();
  for (size_t i = 1, j = 0; i < n; i++) {
    size_t bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) std::swap(a[i], a[j]);
  }
  for (size_t len = 2; len <= n; len <<= 1) {
    const double ang = 2 * 3.14159265358979 / double(len) * (inverse ? 1 : -1);
    const std::complex<double> wl(std::cos(ang), std::sin(ang));
    for (size_t i = 0; i < n; i += len) {
      std::complex<double> w(1);
      for (size_t k = 0; k < len / 2; k++, w *= wl) {
        const auto u = a[i + k], v = a[i + k + len / 2] * w;
        a[i + k] = u + v;
        a[i + k + len / 2] = u - v;
      }
    }
  }
  if (inverse) for (auto& v : a) v /= double(n);
}

// Overlap-add convolution; the output has the length of `x`.
static std::vector<float> convolve(const std::vector<float>& x, const std::vector<float>& h) {
  size_t n = 1;
  while (n < h.size() * 2) n <<= 1;
  const size_t step = n - h.size() + 1;
  std::vector<std::complex<double>> H(n);
  for (size_t i = 0; i < h.size(); i++) H[i] = h[i];
  fft(H, false);
  std::vector<double> y(x.size() + n, 0.0);
  for (size_t at = 0; at < x.size(); at += step) {
    std::vector<std::complex<double>> X(n);
    for (size_t i = 0; i < step && at + i < x.size(); i++) X[i] = x[at + i];
    fft(X, false);
    for (size_t i = 0; i < n; i++) X[i] *= H[i];
    fft(X, true);
    for (size_t i = 0; i < n; i++) y[at + i] += X[i].real();
  }
  return std::vector<float>(y.begin(), y.begin() + std::ptrdiff_t(x.size()));
}

static double power(const float* x, size_t n) {
  double s = 0;
  for (size_t i = 0; i < n; i++) s += double(x[i]) * x[i];
  return s / double(n ? n : 1);
}
static double toDb(double p) { return 10.0 * std::log10(p + 1e-20); }

// The chain's own 85 Hz high-pass (two Butterworth sections), as Chain::setParams sets it.
static void highpass(std::vector<float>& x) {
  aura::Biquad a, b;
  a.highpass(float(kSr), 85, 0.5412f);
  b.highpass(float(kSr), 85, 1.3066f);
  for (auto& v : x) v = b.process(a.process(v));
}

// ---------------------------------------------------------------- material

struct Audio {
  std::vector<float> x; // mono
  double sr = 0;
};

static bool load(const fs::path& path, Audio& out) {
  unsigned ch = 0, sr = 0;
  drwav_uint64 frames = 0;
  float* pcm = nullptr;
  const std::string p = path.string();
  const bool mp3 = path.extension() == ".mp3";
  if (mp3) {
    drmp3_config cfg{};
    drmp3_uint64 n = 0;
    pcm = drmp3_open_file_and_read_pcm_frames_f32(p.c_str(), &cfg, &n, nullptr);
    ch = cfg.channels, sr = cfg.sampleRate, frames = n;
  } else {
    pcm = drwav_open_file_and_read_pcm_frames_f32(p.c_str(), &ch, &sr, &frames, nullptr);
  }
  if (!pcm || ch == 0 || sr == 0) return false;
  out.sr = sr;
  out.x.assign(size_t(frames), 0.0f);
  for (size_t i = 0; i < size_t(frames); i++) {
    float s = 0;
    for (unsigned c = 0; c < ch; c++) s += pcm[i * ch + c];
    out.x[i] = s / float(ch);
  }
  if (mp3) drmp3_free(pcm, nullptr);
  else drwav_free(pcm, nullptr);
  return true;
}

// `seconds` of audio from `offset` on, at 48 kHz; loops when the recording is shorter.
// Windowed-sinc interpolation, cut off just below the lower of the two Nyquist frequencies.
static std::vector<float> excerpt(const Audio& a, double offset, double seconds) {
  const size_t n = size_t(seconds * kSr);
  std::vector<float> y(n);
  const size_t len = a.x.size();
  if (a.sr == kSr) {
    const size_t from = size_t(offset * kSr);
    for (size_t i = 0; i < n; i++) y[i] = a.x[(from + i) % len];
    return y;
  }
  const int half = 24;
  const double cut = std::min(1.0, kSr / a.sr) * 0.95;
  for (size_t i = 0; i < n; i++) {
    const double t = (offset + double(i) / kSr) * a.sr;
    const long long k0 = (long long)std::floor(t);
    double s = 0;
    for (long long k = k0 - half + 1; k <= k0 + half; k++) {
      const double d = t - double(k);
      const double sinc = std::fabs(d) < 1e-9 ? 1.0 : std::sin(3.14159265358979 * cut * d) / (3.14159265358979 * cut * d);
      const double w = 0.42 + 0.5 * std::cos(3.14159265358979 * d / half) + 0.08 * std::cos(2 * 3.14159265358979 * d / half);
      long long idx = k % (long long)len;
      if (idx < 0) idx += (long long)len;
      s += double(a.x[size_t(idx)]) * cut * sinc * w;
    }
    y[i] = float(s);
  }
  return y;
}

// A rough talker: an impulse train with drifting pitch through three formant resonators,
// syllables with a breathy onset now and then, phrases with pauses between them.
static std::vector<float> synthVoice(unsigned seed, float f0, double seconds) {
  std::vector<float> y(size_t(seconds * kSr), 0.0f);
  size_t at = 0;
  double phase = 0;
  float y1[3] = {}, y2[3] = {};
  while (at < y.size()) {
    const int syllables = 3 + int((rnd(seed) + 1) * 3);
    for (int s = 0; s < syllables && at < y.size(); s++) {
      const size_t len = size_t((0.16 + 0.07 * rnd(seed)) * kSr);
      const float f[3] = {550 + 200 * rnd(seed), 1500 + 600 * rnd(seed), 2600 + 200 * rnd(seed)};
      const float pitch = f0 * (1.0f + 0.12f * rnd(seed));
      const bool breath = rnd(seed) > 0.3f;
      float lp = 0;
      for (size_t i = 0; i < len && at + i < y.size(); i++) {
        const float t = float(i) / float(len);
        const float env = std::sin(aura::kPi * t);
        phase += pitch * (1.0 - 0.1 * t) / kSr;
        float src = 0;
        if (phase >= 1) { phase -= 1; src = 1; }
        float v = 0;
        for (int k = 0; k < 3; k++) {
          const float r = 0.995f - 0.002f * float(k), w = 2 * aura::kPi * f[k] / kSr;
          const float o = src + 2 * r * std::cos(w) * y1[k] - r * r * y2[k];
          y2[k] = y1[k], y1[k] = o;
          v += o * (k == 0 ? 0.05f : 0.03f);
        }
        float n = 0;
        if (breath && t < 0.25f) { const float w = rnd(seed); n = (w - lp) * 0.15f * (0.25f - t) * 4; lp = w; }
        y[at + i] = v * env + n;
      }
      at += len;
    }
    at += size_t((0.3 + 0.2 * rnd(seed)) * kSr);
  }
  return y;
}

static std::vector<float> synthNoise(const std::string& kind, double seconds) {
  std::vector<float> y(size_t(seconds * kSr), 0.0f);
  unsigned s = 4242u + unsigned(kind.size()) * 977u;
  if (kind == "fan") {
    float lp = 0;
    for (size_t i = 0; i < y.size(); i++) {
      const float t = float(i) / kSr;
      lp += (rnd(s) - lp) * 0.2f;
      y[i] = lp * (1 + 0.1f * std::sin(2 * aura::kPi * 0.3f * t)) + 0.2f * std::sin(2 * aura::kPi * 100 * t) + 0.08f * std::sin(2 * aura::kPi * 200 * t);
    }
  } else if (kind == "keyboard") {
    size_t next = 0;
    float env = 0, prev = 0;
    for (size_t i = 0; i < y.size(); i++) {
      if (i >= next) { env = 0.6f + 0.4f * rnd(s); next = i + size_t((0.17 + 0.08 * rnd(s)) * kSr); }
      const float w = rnd(s);
      y[i] = (w - prev) * env;
      prev = w;
      env *= 0.996f;
    }
  } else if (kind == "babble") {
    for (int k = 0; k < 5; k++) {
      const auto v = synthVoice(900u + unsigned(k) * 31u, 100.0f + 30.0f * float(k), seconds);
      for (size_t i = 0; i < y.size(); i++) y[i] += v[i];
    }
  } else if (kind == "street") {
    float brown = 0;
    for (size_t i = 0; i < y.size(); i++) {
      const float t = float(i) / kSr;
      brown = brown * 0.999f + rnd(s) * 0.05f;
      const float car = 0.5f + 0.5f * std::sin(2 * aura::kPi * t / 4.0f);
      y[i] = brown * (0.4f + car * car);
    }
  } else { // music: three-note chords with a few harmonics, a new chord every half second
    float notes[3] = {220, 277, 330};
    for (size_t i = 0; i < y.size(); i++) {
      if (i % size_t(kSr / 2) == 0) for (auto& n : notes) n = 110.0f * std::pow(2.0f, float(int((rnd(s) + 1) * 12)) / 12.0f);
      const float t = float(i) / kSr, beat = std::exp(-6.0f * std::fmod(t, 0.5f));
      float v = 0;
      for (float n : notes) for (int h = 1; h <= 5; h++) v += std::sin(2 * aura::kPi * n * float(h) * t) / float(h * h);
      y[i] = v * (0.3f + 0.7f * beat);
    }
  }
  return y;
}

// A room: the direct sound, then a diffuse tail decaying by 60 dB in `rt60`, `drr` dB below it.
static std::vector<float> roomImpulse(double rt60, double drr) {
  std::vector<float> h(size_t(rt60 * 1.2 * kSr), 0.0f);
  unsigned s = 31337;
  double tail = 0;
  const size_t from = size_t(0.0025 * kSr);
  for (size_t i = from; i < h.size(); i++) {
    h[i] = rnd(s) * float(std::exp(-6.9078 * double(i) / (rt60 * kSr)));
    tail += double(h[i]) * h[i];
  }
  const float g = float(std::sqrt(std::pow(10.0, -drr / 10.0) / tail));
  for (size_t i = from; i < h.size(); i++) h[i] *= g;
  h[0] = 1;
  return h;
}

struct Speaker {
  std::string name;
  std::vector<float> clean;   // lead + speech + tail, at the common speech level
  std::vector<float> ref;     // clean through the chain's high-pass: what a perfect suppressor would give
  std::vector<float> reverb;  // clean in a room
  std::vector<char> speech, pause; // per 20 ms frame
  double active = 0;          // active speech power
};
struct Noise {
  std::string name;
  std::vector<float> x;
};
struct Item {
  int speaker, noise; // noise -1 = room echo
  std::string snr;    // "0" … "20", or "rev"
  float gain = 0;     // applied to the noise
};

struct Material {
  std::string set;
  std::vector<Speaker> speakers;
  std::vector<Noise> noises;
  std::vector<Item> items;
  size_t length = 0;
};

static void finishSpeaker(Speaker& sp, std::vector<float> speech) {
  const size_t lead = size_t(kLead * kSr), fade = size_t(0.02 * kSr);
  for (size_t i = 0; i < fade; i++) {
    const float g = float(i) / float(fade);
    speech[i] *= g;
    speech[speech.size() - 1 - i] *= g;
  }
  sp.clean.assign(lead, 0.0f);
  sp.clean.insert(sp.clean.end(), speech.begin(), speech.end());
  sp.clean.resize(sp.clean.size() + size_t(kTail * kSr), 0.0f);
  // Levels are measured in the band the chain lets through (above its 85 Hz high-pass).
  // Speech frames: within 25 dB of the loudest frame; pauses: 50 dB or more below it.
  std::vector<float> band = sp.clean;
  highpass(band);
  const size_t frames = band.size() / kFrame;
  std::vector<double> db(frames);
  double top = -200;
  for (size_t f = 0; f < frames; f++) top = std::max(top, db[f] = toDb(power(&band[f * kFrame], kFrame)));
  double sum = 0;
  size_t count = 0;
  sp.speech.assign(frames, 0);
  sp.pause.assign(frames, 0);
  for (size_t f = 0; f < frames; f++) {
    if (db[f] > top - 25) { sp.speech[f] = 1; sum += power(&band[f * kFrame], kFrame); count++; }
    if (db[f] < top - 50) sp.pause[f] = 1;
  }
  const float g = float(std::sqrt(std::pow(10.0, kSpeechLevelDb / 10.0) / (sum / double(count))));
  for (auto& v : sp.clean) v *= g;
  sp.active = std::pow(10.0, kSpeechLevelDb / 10.0);
  sp.ref = sp.clean;
  highpass(sp.ref);
  sp.reverb = convolve(sp.clean, roomImpulse(0.6, 2.0));
}

static void buildItems(Material& m) {
  m.length = m.speakers[0].clean.size();
  for (size_t s = 0; s < m.speakers.size(); s++) {
    for (size_t n = 0; n < m.noises.size(); n++) {
      std::vector<float> band = m.noises[n].x; // SNR in the band the chain passes: rumble under 85 Hz never reaches anyone
      highpass(band);
      const double pn = power(band.data(), band.size());
      for (int snr : kSnrs) {
        Item it{int(s), int(n), std::to_string(snr)};
        it.gain = float(std::sqrt(m.speakers[s].active / pn / std::pow(10.0, snr / 10.0)));
        m.items.push_back(it);
      }
    }
    m.items.push_back(Item{int(s), -1, "rev", 0});
  }
}

static std::vector<float> mixture(const Material& m, const Item& it) {
  const Speaker& sp = m.speakers[size_t(it.speaker)];
  if (it.noise < 0) return sp.reverb;
  std::vector<float> x = sp.clean;
  const auto& n = m.noises[size_t(it.noise)].x;
  for (size_t i = 0; i < x.size(); i++) x[i] += n[i] * it.gain;
  return x;
}

// The recorded set: see native/bench/sources.txt for where each file comes from.
static bool loadReal(const fs::path& dir, Material& m) {
  struct Src { const char* name; const char* file; double offset; };
  const Src speakers[] = {{"ru_f", "speech_ru_f.mp3", 30}, {"ru_m", "speech_ru_m.mp3", 30}, {"en_m", "speech_en_m.mp3", 30}};
  struct NSrc { const char* name; const char* file; double offset; const char* file2; double offset2; };
  const NSrc noises[] = {
      {"keyboard", "keyboard.mp3", 5, nullptr, 0},
      {"mouse", "mouse.mp3", 0, nullptr, 0},
      {"fan", "fan.mp3", 10, nullptr, 0},
      {"tv", "tv.mp3", 20, nullptr, 0},
      {"babble", "babble.mp3", 20, nullptr, 0},
      {"dog_kids", "dogs.mp3", 0, "kids.mp3", 5}, // barking over children playing
      {"street", "street.mp3", 5, nullptr, 0},
  };
  const double total = kLead + kSpeech + kTail;
  for (const auto& s : speakers) {
    Audio a;
    if (!load(dir / s.file, a)) { std::fprintf(stderr, "missing or unreadable: %s\n", (dir / s.file).string().c_str()); return false; }
    Speaker sp;
    sp.name = s.name;
    finishSpeaker(sp, excerpt(a, s.offset, kSpeech));
    m.speakers.push_back(std::move(sp));
  }
  for (const auto& n : noises) {
    Audio a;
    if (!load(dir / n.file, a)) { std::fprintf(stderr, "missing or unreadable: %s\n", (dir / n.file).string().c_str()); return false; }
    Noise nz{n.name, excerpt(a, n.offset, total)};
    if (n.file2) {
      Audio b;
      if (!load(dir / n.file2, b)) { std::fprintf(stderr, "missing or unreadable: %s\n", (dir / n.file2).string().c_str()); return false; }
      auto other = excerpt(b, n.offset2, total);
      const float g = float(std::sqrt(power(nz.x.data(), nz.x.size()) / power(other.data(), other.size()))); // equal parts
      for (size_t i = 0; i < other.size(); i++) nz.x[i] += other[i] * g;
    }
    m.noises.push_back(std::move(nz));
  }
  m.set = "real";
  buildItems(m);
  return true;
}

// Offline fallback: everything generated, so the bench runs with no downloads at all.
static void loadSynthetic(Material& m) {
  const double total = kLead + kSpeech + kTail;
  const struct { const char* name; unsigned seed; float f0; } voices[] = {{"synth_low", 11, 115}, {"synth_high", 23, 210}};
  for (const auto& v : voices) {
    Speaker sp;
    sp.name = v.name;
    finishSpeaker(sp, synthVoice(v.seed, v.f0, kSpeech));
    m.speakers.push_back(std::move(sp));
  }
  for (const char* n : {"keyboard", "fan", "babble", "street", "music"}) m.noises.push_back(Noise{n, synthNoise(n, total)});
  m.set = "synthetic";
  buildItems(m);
}

// ---------------------------------------------------------------- running and scoring

struct Result {
  double sisdr = 0, sisdri = 0, pauseDb = 0, noiseRed = 0, speechGain = 0, lsd = 0;
};

static std::string gModel;

// Noise stage exactly as the module runs it, then the chain's high-pass and pause gate.
// Returns false when the engine is not available in this build.
static bool process(const Config& c, std::vector<float>& x, double& seconds) {
  _mm_setcsr(_mm_getcsr() | 0x8040); // flush denormals, as the audio thread does
  std::unique_ptr<aura::Denoiser> fast;
#ifdef AURA_HAVE_DFN
  std::unique_ptr<aura::DeepDenoiser> deep;
#endif
  if (c.engine == 0) {
    fast = std::make_unique<aura::Denoiser>();
    if (!fast->prepare(float(kSr))) return false;
  } else if (c.engine == 1) {
#ifdef AURA_HAVE_DFN
    if (gModel.empty()) return false;
    deep = std::make_unique<aura::DeepDenoiser>();
    if (!deep->load(gModel.c_str(), float(kSr))) return false;
#else
    return false;
#endif
  }
  aura::Biquad hp1, hp2;
  hp1.highpass(float(kSr), 85, 0.5412f);
  hp2.highpass(float(kSr), 85, 1.3066f);
  aura::Dynamics gate;
  gate.prepare(float(kSr));
  const float thr = c.gate >= 0 ? aura::dbToGain(-65.0f + c.gate * 40.0f) : 0;

  const auto t0 = std::chrono::steady_clock::now();
  for (size_t at = 0; at + kBlock <= x.size(); at += kBlock) {
    float* b = x.data() + at;
    if (fast) fast->process(b, kBlock, aura::denoiseAmount(c.strength), aura::denoiseGateFloor(c.strength));
#ifdef AURA_HAVE_DFN
    if (deep) deep->process(b, kBlock, c.strength);
#endif
    for (int i = 0; i < kBlock; i++) {
      float v = hp2.process(hp1.process(b[i]));
      if (c.gate >= 0) v = gate.process(v, thr, 0.0f, false, 0.0f); // de-esser, auto-level, de-plosive off: the gate alone
      b[i] = v;
    }
  }
  seconds = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  return true;
}

// How late the engine's output is: the lag with the best match to the reference, found once
// per engine on a clean-ish mixture.
static int findLag(const std::vector<float>& out, const std::vector<float>& ref) {
  const size_t from = size_t((kLead + 0.5) * kSr), n = size_t(3 * kSr);
  int best = 0;
  double bestScore = -1;
  for (int lag = 0; lag <= kMaxLag; lag++) {
    double c = 0, e = 1e-20;
    for (size_t i = from; i < from + n; i++) { c += double(out[i + size_t(lag)]) * ref[i]; e += double(out[i + size_t(lag)]) * out[i + size_t(lag)]; }
    const double score = c / std::sqrt(e);
    if (score > bestScore) { bestScore = score, best = lag; }
  }
  return best;
}

static Result score(const Speaker& sp, const std::vector<float>& outFull, int lag) {
  Result r;
  const float* out = outFull.data() + lag;
  const size_t from = size_t(kSkip * kSr), to = sp.ref.size();
  const float* ref = sp.ref.data();

  double ro = 0, rr = 0;
  for (size_t i = from; i < to; i++) { ro += double(out[i]) * ref[i]; rr += double(ref[i]) * ref[i]; }
  const double alpha = ro / rr;
  double t = 0, e = 0;
  for (size_t i = from; i < to; i++) {
    const double target = alpha * ref[i], err = out[i] - target;
    t += target * target;
    e += err * err;
  }
  r.sisdr = 10 * std::log10(t / (e + 1e-20));

  // Per frame: how much of the voice survives (speech), what is left of the noise (pauses),
  // and how the spectrum of the voice was bent (log-spectral distance, 100 Hz - 8 kHz).
  double sro = 0, srr = 0, pause = 0, lsd = 0;
  size_t pauses = 0, speech = 0;
  const int nfft = 1024, k0 = 3, k1 = 170; // 46.9 Hz bins
  std::vector<std::complex<double>> A(nfft), B(nfft);
  std::vector<double> win(kFrame);
  for (int i = 0; i < kFrame; i++) win[size_t(i)] = 0.5 - 0.5 * std::cos(2 * 3.14159265358979 * (i + 0.5) / kFrame);
  std::vector<std::vector<double>> po, pr; // per speech frame, per bin
  double refMean = 0;
  for (size_t f = size_t(from / kFrame) + 1; f < sp.speech.size(); f++) {
    const float* o = out + f * kFrame;
    const float* q = ref + f * kFrame;
    if (sp.pause[f]) { pause += power(o, kFrame); pauses++; }
    if (!sp.speech[f]) continue;
    for (int i = 0; i < kFrame; i++) { sro += double(o[i]) * q[i]; srr += double(q[i]) * q[i]; }
    std::fill(A.begin(), A.end(), 0.0);
    std::fill(B.begin(), B.end(), 0.0);
    for (int i = 0; i < kFrame; i++) { A[size_t(i)] = o[i] * win[size_t(i)]; B[size_t(i)] = q[i] * win[size_t(i)]; }
    fft(A, false);
    fft(B, false);
    po.emplace_back();
    pr.emplace_back();
    for (int k = k0; k <= k1; k++) {
      po.back().push_back(std::norm(A[size_t(k)]));
      pr.back().push_back(std::norm(B[size_t(k)]));
      refMean += pr.back().back();
    }
    speech++;
  }
  refMean /= double(speech * size_t(k1 - k0 + 1));
  const double floor = refMean * 1e-6; // bins 60 dB under the voice's average do not count as distortion
  for (size_t f = 0; f < po.size(); f++) {
    double d = 0;
    for (size_t k = 0; k < po[f].size(); k++) {
      const double diff = 10 * std::log10(po[f][k] + floor) - 10 * std::log10(pr[f][k] + floor);
      d += diff * diff;
    }
    lsd += std::sqrt(d / double(po[f].size()));
  }
  r.lsd = lsd / double(speech);
  r.speechGain = 20 * std::log10(std::max(sro / srr, 1e-6));
  // Floored at -90 dBFS: below that nothing is heard, and dB of near-silence swing with every rounding.
  r.pauseDb = std::max(-90.0, toDb(pause / double(pauses ? pauses : 1)));
  return r;
}

static void writeWav(const fs::path& path, const float* x, size_t n) {
  drwav_data_format fmt{};
  fmt.container = drwav_container_riff;
  fmt.format = DR_WAVE_FORMAT_PCM;
  fmt.channels = 1;
  fmt.sampleRate = kSr;
  fmt.bitsPerSample = 16;
  drwav w;
  if (!drwav_init_file_write(&w, path.string().c_str(), &fmt, nullptr)) return;
  std::vector<drwav_int16> pcm(n);
  for (size_t i = 0; i < n; i++) pcm[i] = drwav_int16(std::lround(std::clamp(x[i], -1.0f, 1.0f) * 32767.0f));
  drwav_write_pcm_frames(&w, n, pcm.data());
  drwav_uninit(&w);
}

// ---------------------------------------------------------------- a very small JSON reader (for the baseline)

struct Json {
  enum Kind { Null, Num, Str, Obj, Arr } kind = Null;
  double num = 0;
  std::string str;
  std::map<std::string, Json> obj;
  std::vector<Json> arr;
  const Json* get(const std::string& k) const { auto it = obj.find(k); return it == obj.end() ? nullptr : &it->second; }
};
static void skipWs(const char*& p) { while (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t') p++; }
static bool parseJson(const char*& p, Json& out) {
  skipWs(p);
  if (*p == '{') {
    out.kind = Json::Obj;
    p++;
    skipWs(p);
    if (*p == '}') { p++; return true; }
    while (true) {
      Json key;
      if (!parseJson(p, key) || key.kind != Json::Str) return false;
      skipWs(p);
      if (*p++ != ':') return false;
      if (!parseJson(p, out.obj[key.str])) return false;
      skipWs(p);
      if (*p == ',') { p++; continue; }
      if (*p == '}') { p++; return true; }
      return false;
    }
  }
  if (*p == '[') {
    out.kind = Json::Arr;
    p++;
    skipWs(p);
    if (*p == ']') { p++; return true; }
    while (true) {
      out.arr.emplace_back();
      if (!parseJson(p, out.arr.back())) return false;
      skipWs(p);
      if (*p == ',') { p++; continue; }
      if (*p == ']') { p++; return true; }
      return false;
    }
  }
  if (*p == '"') {
    out.kind = Json::Str;
    for (p++; *p && *p != '"'; p++) {
      if (*p == '\\' && p[1]) p++;
      out.str += *p;
    }
    if (*p != '"') return false;
    p++;
    return true;
  }
  if (!std::strncmp(p, "null", 4)) { p += 4; return true; }
  char* end = nullptr;
  out.num = std::strtod(p, &end);
  if (end == p) return false;
  out.kind = Json::Num;
  p = end;
  return true;
}

// ---------------------------------------------------------------- main

static std::string fmt(double v, int digits = 1) {
  char b[32];
  std::snprintf(b, sizeof b, "%.*f", digits, v);
  return b;
}

int main(int argc, char** argv) {
  fs::path data = "native/bench/data", out = "native/bench/out", baseline;
  bool synthetic = false;
  int wavSnr = 5;
  unsigned threads = std::max(1u, std::thread::hardware_concurrency());
  gModel = fs::exists("third_party/dfn/models/DeepFilterNet3_onnx.tar.gz") ? "third_party/dfn/models/DeepFilterNet3_onnx.tar.gz" : "";
  for (int i = 1; i < argc; i++) {
    const std::string a = argv[i];
    auto next = [&]() -> const char* { if (i + 1 >= argc) { std::fprintf(stderr, "%s needs a value\n", a.c_str()); std::exit(2); } return argv[++i]; };
    if (a == "--data") data = next();
    else if (a == "--out") out = next();
    else if (a == "--model") gModel = next();
    else if (a == "--baseline") baseline = next();
    else if (a == "--synthetic") synthetic = true;
    else if (a == "--wav-snr") wavSnr = std::atoi(next());
    else if (a == "--threads") threads = unsigned(std::max(1, std::atoi(next())));
    else { std::fprintf(stderr, "usage: ns_bench [--data DIR] [--synthetic] [--model DFN.tar.gz] [--out DIR] [--baseline FILE] [--wav-snr N] [--threads N]\n"); return 2; }
  }
  if (!gModel.empty() && !fs::exists(gModel)) { std::fprintf(stderr, "no model at %s\n", gModel.c_str()); return 2; }

  Material m;
  if (synthetic) loadSynthetic(m);
  else if (!fs::exists(data)) {
    std::printf("no test material in %s (run native/bench/fetch.sh): using the synthetic set\n", data.string().c_str());
    loadSynthetic(m);
  } else if (!loadReal(data, m)) return 2;

  // Which engines are present, and how late each one is.
  int lag[2] = {0, 0};
  bool have[2] = {false, false};
  {
    const Item& probe = m.items[3]; // first speaker, first noise, 20 dB
    for (int engine = 0; engine < 2; engine++) {
      const Config c{"probe", engine, 0.6f, -1, false};
      auto x = mixture(m, probe);
      x.resize(x.size() + kMaxLag + kBlock, 0.0f);
      double t;
      have[engine] = process(c, x, t);
      if (have[engine]) lag[engine] = findLag(x, m.speakers[size_t(probe.speaker)].ref);
    }
  }
  std::vector<int> configs;
  for (int c = 0; c < kConfigCount; c++) if (kConfigs[c].engine < 0 || have[kConfigs[c].engine]) configs.push_back(c);
  std::printf("set %s: %zu items x %zu settings, %u threads | latency rnnoise %d, deepfilternet %s samples\n", m.set.c_str(), m.items.size(),
              configs.size(), threads, lag[0], have[1] ? std::to_string(lag[1]).c_str() : "(not built or no model)");

  fs::create_directories(out);
  const fs::path wavDir = out / "wav";
  fs::create_directories(wavDir);
  const std::string wavLabel = std::to_string(wavSnr);

  // Every (item, setting) pair on its own fresh engine: results do not depend on order or threads.
  std::vector<Result> results(m.items.size() * size_t(kConfigCount));
  std::atomic<size_t> nextJob{0};
  const size_t jobs = m.items.size() * configs.size();
  auto worker = [&]() {
    for (size_t j; (j = nextJob++) < jobs;) {
      const size_t itemIndex = j / configs.size();
      const Config& c = kConfigs[configs[j % configs.size()]];
      const Item& it = m.items[itemIndex];
      const Speaker& sp = m.speakers[size_t(it.speaker)];
      auto x = mixture(m, it);
      x.resize(x.size() + kMaxLag + kBlock, 0.0f);
      double seconds = 0;
      process(c, x, seconds);
      const int l = c.engine >= 0 ? lag[c.engine] : 0;
      Result r = score(sp, x, l);
      results[itemIndex * size_t(kConfigCount) + size_t(&c - kConfigs)] = r;
      if (c.listen && it.speaker == 0 && (it.snr == wavLabel || it.snr == "rev")) {
        const std::string noise = it.noise < 0 ? "room_echo" : m.noises[size_t(it.noise)].name;
        std::string name = noise + "_" + it.snr + (it.snr == "rev" ? "" : "dB") + "_" + c.name;
        for (auto& ch : name) if (ch == '+') ch = '_';
        writeWav(wavDir / (name + ".wav"), x.data() + l, sp.ref.size());
        if (c.engine < 0 && c.gate < 0) {
          const auto in = mixture(m, it);
          writeWav(wavDir / (noise + "_" + it.snr + (it.snr == "rev" ? "" : "dB") + "_input.wav"), in.data(), in.size());
          if (it.noise == 0) writeWav(wavDir / (sp.name + "_clean.wav"), sp.ref.data(), sp.ref.size());
        }
      }
    }
  };
  const auto t0 = std::chrono::steady_clock::now();
  std::vector<std::thread> pool;
  for (unsigned t = 0; t < threads; t++) pool.emplace_back(worker);
  for (auto& t : pool) t.join();
  const double wall = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();

  // Improvements are measured against the same mixture with nothing switched on.
  for (size_t i = 0; i < m.items.size(); i++) {
    const Result& off = results[i * size_t(kConfigCount)];
    for (int c : configs) {
      Result& r = results[i * size_t(kConfigCount) + size_t(c)];
      r.sisdri = r.sisdr - off.sisdr;
      r.noiseRed = off.pauseDb - r.pauseDb;
    }
  }

  // Averages: per setting x noise x SNR (over speakers), per setting x noise (the gate's unit), per setting.
  struct Avg { double sisdr = 0, sisdri = 0, pauseDb = 0, noiseRed = 0, speechGain = 0, lsd = 0; int n = 0; };
  auto add = [](Avg& a, const Result& r) { a.sisdr += r.sisdr, a.sisdri += r.sisdri, a.pauseDb += r.pauseDb, a.noiseRed += r.noiseRed, a.speechGain += r.speechGain, a.lsd += r.lsd, a.n++; };
  auto mean = [](Avg a) { if (a.n) { a.sisdr /= a.n, a.sisdri /= a.n, a.pauseDb /= a.n, a.noiseRed /= a.n, a.speechGain /= a.n, a.lsd /= a.n; } return a; };
  auto noiseName = [&](const Item& it) { return it.noise < 0 ? std::string("room_echo") : m.noises[size_t(it.noise)].name; };
  std::vector<std::string> noiseNames;
  for (const auto& n : m.noises) noiseNames.push_back(n.name);
  noiseNames.push_back("room_echo");
  std::map<std::string, Avg> cell, group, total;
  for (size_t i = 0; i < m.items.size(); i++) {
    for (int c : configs) {
      const Result& r = results[i * size_t(kConfigCount) + size_t(c)];
      const std::string cfg = kConfigs[c].name, noise = noiseName(m.items[i]);
      add(cell[cfg + "|" + noise + "|" + m.items[i].snr], r);
      add(group[cfg + "|" + noise], r);
      add(total[cfg], r);
    }
  }
  // Speed on one core with nothing else running: timings taken inside the pool share the CPU
  // with the other threads and swing with their number.
  std::map<std::string, double> rtf;
  for (int c : configs) {
    double best = 1e9;
    for (int rep = 0; rep < 2; rep++) {
      auto x = mixture(m, m.items[3]);
      double seconds = 0;
      process(kConfigs[c], x, seconds);
      best = std::min(best, seconds / (double(x.size()) / kSr));
    }
    rtf[kConfigs[c].name] = best;
  }

  // ---- markdown
  std::ostringstream md;
  md << "## Noise suppression bench\n\n";
  md << "Set **" << m.set << "**: " << m.speakers.size() << " voices x " << noiseNames.size() << " noise types x SNR "
     << "0/5/10/20 dB (room echo: one level), " << configs.size() << " settings. Wall time " << fmt(wall, 0) << " s on " << threads << " threads. "
     << "Engine latency: RNNoise " << lag[0] << ", DeepFilterNet " << (have[1] ? std::to_string(lag[1]) : std::string("n/a")) << " samples.\n\n";
  md << "SI-SDRi and noise reduction are against the same mixture with everything off; speech gain is how much of the voice itself survives "
        "(0 dB = untouched); LSD is the log-spectral distance from the clean voice during speech (lower is better); RTF is processing time / audio time on one core.\n\n";
  md << "| setting | SI-SDR dB | SI-SDRi dB | noise in pauses dBFS | noise reduction dB | speech gain dB | LSD dB | RTF |\n|---|---:|---:|---:|---:|---:|---:|---:|\n";
  for (int c : configs) {
    const Avg a = mean(total[kConfigs[c].name]);
    md << "| " << kConfigs[c].name << " | " << fmt(a.sisdr) << " | " << fmt(a.sisdri) << " | " << fmt(a.pauseDb) << " | " << fmt(a.noiseRed) << " | "
       << fmt(a.speechGain, 2) << " | " << fmt(a.lsd, 2) << " | " << fmt(rtf[kConfigs[c].name], 4) << " |\n";
  }
  md << "\n### SI-SDRi by noise type (dB, mean over SNRs and voices)\n\n| noise |";
  for (int c : configs) if (c) md << " " << kConfigs[c].name << " |";
  md << "\n|---|";
  for (int c : configs) if (c) md << "---:|";
  md << "\n";
  for (const auto& n : noiseNames) {
    md << "| " << n << " |";
    for (int c : configs) if (c) md << " " << fmt(mean(group[std::string(kConfigs[c].name) + "|" + n]).sisdri) << " |";
    md << "\n";
  }
  const char* compare[] = {"rnn60", "rnn100", "dfn60", "dfn100", "dfn60+gate45"};
  md << "\n### RNNoise vs DeepFilterNet per SNR (SI-SDRi dB / noise reduction dB / LSD dB)\n\n| noise | SNR | input SI-SDR |";
  for (const char* c : compare) if (total.count(c)) md << " " << c << " |";
  md << "\n|---|---:|---:|";
  for (const char* c : compare) if (total.count(c)) md << "---|";
  md << "\n";
  for (const auto& n : noiseNames) {
    for (const std::string snr : {"0", "5", "10", "20", "rev"}) {
      const std::string key = "|" + n + "|" + snr;
      if (!cell.count("off" + key)) continue;
      md << "| " << n << " | " << snr << " | " << fmt(mean(cell["off" + key]).sisdr) << " |";
      for (const char* c : compare) {
        if (!total.count(c)) continue;
        const Avg a = mean(cell[c + key]);
        md << " " << fmt(a.sisdri) << " / " << fmt(a.noiseRed) << " / " << fmt(a.lsd, 2) << " |";
      }
      md << "\n";
    }
  }

  // ---- json: every item, plus the per setting x noise means the regression gate compares
  std::ostringstream js;
  js << "{\n  \"set\": \"" << m.set << "\",\n  \"latency\": {\"rnnoise\": " << lag[0] << ", \"deepfilternet\": " << (have[1] ? lag[1] : -1) << "},\n";
  js << "  \"groups\": {\n";
  bool first = true;
  for (int c : configs) {
    if (!c) continue;
    for (const auto& n : noiseNames) {
      const Avg a = mean(group[std::string(kConfigs[c].name) + "|" + n]);
      js << (first ? "" : ",\n") << "    \"" << kConfigs[c].name << "|" << n << "\": {\"sisdri\": " << fmt(a.sisdri, 3) << ", \"noise_red\": " << fmt(a.noiseRed, 3)
         << ", \"speech_gain\": " << fmt(a.speechGain, 3) << ", \"lsd\": " << fmt(a.lsd, 3) << "}";
      first = false;
    }
  }
  js << "\n  },\n  \"rtf\": {";
  first = true;
  for (int c : configs) {
    js << (first ? "" : ", ") << "\"" << kConfigs[c].name << "\": " << fmt(rtf[kConfigs[c].name], 5);
    first = false;
  }
  js << "},\n  \"items\": [\n";
  first = true;
  for (size_t i = 0; i < m.items.size(); i++) {
    for (int c : configs) {
      const Result& r = results[i * size_t(kConfigCount) + size_t(c)];
      js << (first ? "" : ",\n") << "    {\"voice\": \"" << m.speakers[size_t(m.items[i].speaker)].name << "\", \"noise\": \"" << noiseName(m.items[i]) << "\", \"snr\": \""
         << m.items[i].snr << "\", \"setting\": \"" << kConfigs[c].name << "\", \"sisdr\": " << fmt(r.sisdr, 3) << ", \"sisdri\": " << fmt(r.sisdri, 3)
         << ", \"pause_db\": " << fmt(r.pauseDb, 3) << ", \"noise_red\": " << fmt(r.noiseRed, 3) << ", \"speech_gain\": " << fmt(r.speechGain, 3)
         << ", \"lsd\": " << fmt(r.lsd, 3) << "}";
      first = false;
    }
  }
  js << "\n  ]\n}\n";

  // ---- regression gate
  // A setting x noise mean may not get worse than the baseline by more than these margins. The
  // processing is deterministic, so a real change shows up whole; the margins only absorb
  // compiler and CPU differences in floating point, and are about the smallest change one hears.
  int failures = 0;
  if (!baseline.empty()) {
    std::ifstream f(baseline, std::ios::binary);
    std::stringstream ss;
    ss << f.rdbuf();
    const std::string text = ss.str();
    const char* p = text.c_str();
    Json b;
    if (text.empty() || !parseJson(p, b) || b.kind != Json::Obj) { std::fprintf(stderr, "cannot read baseline %s\n", baseline.string().c_str()); return 2; }
    md << "\n### Regression gate against " << baseline.generic_string() << "\n\n";
    const Json* set = b.get("set");
    const Json* groups = b.get("groups");
    if (!set || set->str != m.set || !groups) {
      md << "**FAIL**: the baseline is for the " << (set ? set->str : std::string("?")) << " set, this run used the " << m.set << " set.\n";
      failures++;
    } else {
      struct Rule { const char* key; const char* label; double margin; int sign; }; // sign +1: higher is better
      const Rule rules[] = {{"sisdri", "SI-SDRi", 1.0, +1}, {"noise_red", "noise reduction", 3.0, +1}, {"speech_gain", "speech gain", 1.0, +1}, {"lsd", "LSD", 1.0, -1}};
      std::ostringstream bad;
      int checked = 0;
      for (const auto& [key, want] : groups->obj) {
        const size_t bar = key.find('|');
        const std::string cfg = key.substr(0, bar), noise = key.substr(bar + 1);
        if (!group.count(key)) { bad << "| " << cfg << " | " << noise << " | missing in this run | | |\n"; failures++; continue; }
        const Avg a = mean(group[key]);
        const double now[] = {a.sisdri, a.noiseRed, a.speechGain, a.lsd};
        for (int r = 0; r < 4; r++) {
          const Json* w = want.get(rules[r].key);
          if (!w) continue;
          checked++;
          const double worse = (w->num - now[r]) * rules[r].sign;
          if (worse > rules[r].margin) {
            bad << "| " << cfg << " | " << noise << " | " << rules[r].label << " | " << fmt(w->num, 2) << " -> " << fmt(now[r], 2) << " | " << fmt(rules[r].margin) << " |\n";
            failures++;
          }
        }
      }
      if (failures) md << "**FAIL**: " << failures << " of " << checked << " checks got worse than allowed.\n\n| setting | noise | metric | baseline -> now | allowed |\n|---|---|---|---|---:|\n" << bad.str();
      else md << "Passed: " << checked << " checks (SI-SDRi -1 dB, noise reduction -3 dB, speech gain -1 dB, LSD +1 dB at most).\n";
    }
    // Speed is reported, not gated: CI machines differ too much from run to run.
    if (const Json* was = b.get("rtf")) {
      for (const auto& [name, v] : was->obj) {
        if (!rtf.count(name) || v.num <= 0) continue;
        const double now = rtf[name];
        if (now > v.num * 2.0 && now > 0.01) md << "\nNote: " << name << " is " << fmt(now / v.num) << "x slower than in the baseline (RTF " << fmt(v.num, 4) << " -> " << fmt(now, 4) << ").\n";
      }
    }
  }

  std::ofstream(out / "results.md", std::ios::binary) << md.str();
  std::ofstream(out / "results.json", std::ios::binary) << js.str();
  std::fwrite(md.str().data(), 1, md.str().size(), stdout);
  std::printf("\nwrote %s and results.json, listening copies in %s\n", (out / "results.md").string().c_str(), wavDir.string().c_str());
  return failures ? 1 : 0;
}
