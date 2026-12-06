// Which effect slot of a microphone the module goes into, and how to take it out again.
//
// Pure logic over a snapshot of the endpoint's FxProperties values, so it can be tested and
// dry-run without touching the registry (fx_test.cpp, AuraSetup plan). setup.cpp applies it.
//
// The rules it relies on (see the report in the commit that added this file):
//  - Legacy keys: {d04e05a6-…},1 pre-mix (LFX) and ,2 post-mix (GFX). Modern keys (Windows 8.1+):
//    ,5 stream (SFX), ,6 mode (MFX), ,7 endpoint (EFX); composite lists (Windows 10 1803+,
//    REG_MULTI_SZ): ,13 SFX, ,14 MFX, ,15 EFX. MFX is what Windows 8.1 called GFX.
//  - When a driver registers any modern key, the audio engine builds the graph from the modern
//    keys and the legacy ,1/,2 are not used. Equalizer APO installs as LFX/GFX "only if the audio
//    driver supplied only those APOs" for the same reason.
//  - Capture order: hardware → EFX → MFX (per mode) → SFX (per stream) → program. The end of the
//    MFX list is therefore after the vendor's own voice processing and before any program.
//  - MFX runs only in the modes listed in {d3993a3f-…},6; EFX needs {d3993a3f-…},7 to stream.
#pragma once

#include "aura_shared.h"

#include <cstdint>
#include <map>
#include <string>
#include <vector>

namespace aura::fx {

// FxProperties value names.
constexpr wchar_t kLfx[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},1";
constexpr wchar_t kGfx[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},2";
constexpr wchar_t kSfx[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},5";
constexpr wchar_t kMfx[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},6";
constexpr wchar_t kEfx[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},7";
constexpr wchar_t kSfxList[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},13";
constexpr wchar_t kMfxList[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},14";
constexpr wchar_t kEfxList[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},15";
constexpr wchar_t kSfxModes[] = L"{d3993a3f-99c2-4402-b5ec-a92a0367664b},5";
constexpr wchar_t kMfxModes[] = L"{d3993a3f-99c2-4402-b5ec-a92a0367664b},6";
constexpr wchar_t kEfxModes[] = L"{d3993a3f-99c2-4402-b5ec-a92a0367664b},7";
constexpr wchar_t kDisableSysFx[] = L"{1da5d803-d492-4edd-8c23-e0c0ffee7f0e},5";
constexpr wchar_t kModeDefault[] = L"{C18E2F7E-933D-4965-B7D1-1EEF228D2AF3}";
constexpr DWORD kCompositeBuild = 17134; // Windows 10 1803: first with the composite lists

inline bool same(const std::wstring& a, const std::wstring& b) { return _wcsicmp(a.c_str(), b.c_str()) == 0; }
struct NoCase {
  bool operator()(const std::wstring& a, const std::wstring& b) const { return _wcsicmp(a.c_str(), b.c_str()) < 0; }
};

// One registry value, exactly as stored.
struct Value {
  DWORD type = REG_NONE;
  std::vector<uint8_t> bytes;
  bool operator==(const Value& o) const { return type == o.type && bytes == o.bytes; }
  bool operator!=(const Value& o) const { return !(*this == o); }
};
using State = std::map<std::wstring, Value, NoCase>;

inline Value str(const std::wstring& s) {
  Value v{REG_SZ, {}};
  const auto* p = reinterpret_cast<const uint8_t*>(s.c_str());
  v.bytes.assign(p, p + (s.size() + 1) * sizeof(wchar_t));
  return v;
}
inline Value multi(const std::vector<std::wstring>& items) {
  std::wstring flat;
  for (const auto& s : items) flat += s + L'\0';
  flat += L'\0';
  Value v{REG_MULTI_SZ, {}};
  const auto* p = reinterpret_cast<const uint8_t*>(flat.data());
  v.bytes.assign(p, p + flat.size() * sizeof(wchar_t));
  return v;
}
inline Value dword(DWORD d) {
  Value v{REG_DWORD, {}};
  const auto* p = reinterpret_cast<const uint8_t*>(&d);
  v.bytes.assign(p, p + sizeof(d));
  return v;
}

// Strings of a REG_SZ / REG_EXPAND_SZ / REG_MULTI_SZ value; empty entries dropped.
inline std::vector<std::wstring> items(const Value& v) {
  std::vector<std::wstring> out;
  if (v.type != REG_SZ && v.type != REG_EXPAND_SZ && v.type != REG_MULTI_SZ) return out;
  const size_t n = v.bytes.size() / sizeof(wchar_t);
  std::wstring flat(n, L'\0');
  if (n) memcpy(flat.data(), v.bytes.data(), n * sizeof(wchar_t));
  size_t start = 0;
  for (size_t i = 0; i <= n; i++) {
    if (i == n || flat[i] == L'\0') {
      if (i > start) out.push_back(flat.substr(start, i - start));
      start = i + 1;
      if (v.type != REG_MULTI_SZ) break;
    }
  }
  return out;
}
inline std::wstring text(const Value& v) {
  if (v.type == REG_DWORD && v.bytes.size() == 4) {
    DWORD d;
    memcpy(&d, v.bytes.data(), 4);
    return L"REG_DWORD " + std::to_wstring(d);
  }
  if (v.type == REG_SZ || v.type == REG_EXPAND_SZ) {
    const auto list = items(v);
    return L"REG_SZ " + (list.empty() ? std::wstring() : list[0]);
  }
  if (v.type == REG_MULTI_SZ) {
    std::wstring s = L"REG_MULTI_SZ [";
    const auto list = items(v);
    for (size_t i = 0; i < list.size(); i++) s += (i ? L", " : L"") + list[i];
    return s + L"]";
  }
  return L"type " + std::to_wstring(v.type) + L", " + std::to_wstring(v.bytes.size()) + L" bytes";
}

// The values that name effects: single CLSIDs and composite lists.
inline const std::vector<const wchar_t*>& clsidNames() {
  static const std::vector<const wchar_t*> names = {kLfx, kGfx, kSfx, kMfx, kEfx, kSfxList, kMfxList, kEfxList};
  return names;
}
inline bool isList(const std::wstring& name) { return same(name, kSfxList) || same(name, kMfxList) || same(name, kEfxList); }
inline bool isClsidName(const std::wstring& name) {
  for (const wchar_t* n : clsidNames()) if (same(name, n)) return true;
  return false;
}
inline bool has(const State& s, const wchar_t* name) { return s.count(name) > 0; }
inline bool zeroGuid(const std::wstring& g) { return same(g, L"{00000000-0000-0000-0000-000000000000}"); }

// Does this endpoint have any modern (SFX/MFX/EFX) effect registered?
inline bool modern(const State& s) {
  for (const wchar_t* n : {kSfx, kMfx, kEfx, kSfxList, kMfxList, kEfxList}) {
    auto it = s.find(n);
    if (it == s.end()) continue;
    for (const auto& g : items(it->second))
      if (!zeroGuid(g)) return true;
  }
  return false;
}

// Where Aura sits now, if anywhere ("" = nowhere).
inline std::wstring whereIsAura(const State& s) {
  for (const wchar_t* n : clsidNames()) {
    auto it = s.find(n);
    if (it == s.end()) continue;
    for (const auto& g : items(it->second))
      if (same(g, kClsidString)) return n;
  }
  return L"";
}

// The state with every trace of Aura taken out of the effect slots (a stale, unrecorded install).
inline State withoutAura(State s) {
  for (const wchar_t* n : clsidNames()) {
    auto it = s.find(n);
    if (it == s.end()) continue;
    auto list = items(it->second);
    bool found = false;
    std::vector<std::wstring> kept;
    for (const auto& g : list) {
      if (same(g, kClsidString)) found = true;
      else kept.push_back(g);
    }
    if (!found) continue;
    if (kept.empty()) s.erase(it);
    else it->second = isList(n) ? multi(kept) : str(kept[0]);
  }
  return s;
}

struct Change {
  std::wstring name;
  bool remove = false;
  Value value; // when !remove
};

struct Plan {
  bool ok = false;
  std::wstring slot;   // short id: legacy-gfx, mfx-list, mfx-to-list, mfx-empty, efx-list, efx-to-list, efx-empty, sfx-empty
  std::wstring target; // the value name that will hold Aura
  std::wstring reason; // one English line for the log
  std::wstring replaced; // a vendor CLSID that leaves its slot while Aura is installed (legacy slot only)
  State before;        // the values to bring back on removal: the clean state (Aura stripped)
  State after;         // the state after install
  std::vector<Change> changes; // after − current, in a stable order
};

inline std::vector<Change> diff(const State& from, const State& to) {
  std::vector<Change> out;
  for (const auto& [name, v] : to) {
    auto it = from.find(name);
    if (it == from.end() || it->second != v) out.push_back({name, false, v});
  }
  for (const auto& [name, v] : from)
    if (!to.count(name)) out.push_back({name, true, {}});
  return out;
}

inline bool listsDefault(const State& s, const wchar_t* modesName) {
  auto it = s.find(modesName);
  if (it == s.end()) return true; // no list: nothing restricts the default mode
  for (const auto& g : items(it->second))
    if (same(g, kModeDefault)) return true;
  return false;
}

// Decide where Aura goes on a capture endpoint. `build` is the Windows build number.
inline Plan planInstall(const State& current, DWORD build) {
  Plan p;
  const State clean = withoutAura(current);
  State t = clean;
  const std::wstring aura = kClsidString;
  const bool lists = build >= kCompositeBuild;
  auto ensureModes = [&](const wchar_t* modesName) {
    if (!has(t, modesName)) t[modesName] = multi({kModeDefault});
  };

  if (!modern(clean)) {
    // Only the old keys (or none): Windows uses the post-mix slot, as it always has for Aura.
    p.slot = L"legacy-gfx";
    p.target = kGfx;
    p.reason = L"no SFX/MFX/EFX effects on this endpoint: the legacy post-mix slot is used";
    if (auto it = t.find(kGfx); it != t.end()) {
      const auto old = items(it->second);
      if (!old.empty() && !zeroGuid(old[0])) p.replaced = old[0];
    }
    t[kGfx] = str(aura);
  } else {
    const bool mfxDefault = listsDefault(t, kMfxModes);
    const bool hasMfxList = has(t, kMfxList), hasMfx = has(t, kMfx);
    const bool hasEfxList = has(t, kEfxList), hasEfx = has(t, kEfx);
    if (mfxDefault && hasMfxList && lists) {
      auto l = items(t[kMfxList]);
      l.push_back(aura);
      t[kMfxList] = multi(l);
      ensureModes(kMfxModes);
      p.slot = L"mfx-list";
      p.target = kMfxList;
      p.reason = L"the driver lists its mode effects (MFX) in the composite list: Aura is appended after them";
    } else if (mfxDefault && hasMfx && !hasMfxList && lists) {
      auto l = items(t[kMfx]);
      l.push_back(aura);
      t.erase(kMfx);
      t[kMfxList] = multi(l);
      ensureModes(kMfxModes);
      p.slot = L"mfx-to-list";
      p.target = kMfxList;
      p.reason = L"the driver has one mode effect (MFX): it moves into a composite list, Aura after it";
    } else if (mfxDefault && !hasMfx && !hasMfxList) {
      t[kMfx] = str(aura);
      ensureModes(kMfxModes);
      p.slot = L"mfx-empty";
      p.target = kMfx;
      p.reason = L"the driver uses SFX/EFX but leaves the mode slot (MFX) free: Aura takes it";
    } else if (hasEfxList && lists) {
      auto l = items(t[kEfxList]);
      l.push_back(aura);
      t[kEfxList] = multi(l);
      ensureModes(kEfxModes);
      p.slot = L"efx-list";
      p.target = kEfxList;
      p.reason = L"mode effects do not cover the default mode: Aura is appended to the endpoint effects (EFX)";
    } else if (hasEfx && lists) {
      auto l = items(t[kEfx]);
      l.push_back(aura);
      t.erase(kEfx);
      t[kEfxList] = multi(l);
      ensureModes(kEfxModes);
      p.slot = L"efx-to-list";
      p.target = kEfxList;
      p.reason = L"mode effects do not cover the default mode: the endpoint effect (EFX) moves into a list, Aura after it";
    } else if (!hasEfx && !hasEfxList) {
      t[kEfx] = str(aura);
      ensureModes(kEfxModes);
      p.slot = L"efx-empty";
      p.target = kEfx;
      p.reason = L"the endpoint slot (EFX) is free: Aura takes it";
    } else if (!has(t, kSfx) && !has(t, kSfxList)) {
      t[kSfx] = str(aura);
      ensureModes(kSfxModes);
      p.slot = L"sfx-empty";
      p.target = kSfx;
      p.reason = L"Windows is older than 1803 (no composite lists) and only the stream slot (SFX) is free";
    } else {
      p.reason = L"every effect slot is taken by the driver and this Windows has no composite lists (needs 1803 or newer)";
      p.before = clean;
      return p;
    }
  }
  t[kDisableSysFx] = dword(0); // "audio enhancements" must stay on for any slot to run
  p.ok = true;
  p.before = clean;
  p.after = t;
  p.changes = diff(current, t);
  return p;
}

// What was recorded at install time for one value name.
struct Record {
  bool hadBefore = false;
  Value before;
  bool hadAfter = false;
  Value after;
};
using Records = std::map<std::wstring, Record, NoCase>;

// Every value the install touched (or that held a stale Aura), with its clean and installed value.
inline Records recordsFor(const Plan& p) {
  Records r;
  for (const auto& c : p.changes) {
    Record rec;
    auto b = p.before.find(c.name);
    rec.hadBefore = b != p.before.end();
    if (rec.hadBefore) rec.before = b->second;
    auto a = p.after.find(c.name);
    rec.hadAfter = a != p.after.end();
    if (rec.hadAfter) rec.after = a->second;
    r[c.name] = rec;
  }
  return r;
}

// How to undo an install. A value still exactly as Aura left it goes back byte-for-byte; a value
// someone changed since keeps their change, with only Aura taken out of it.
inline std::vector<Change> planRestore(const State& current, const Records& records) {
  std::vector<Change> out;
  auto put = [&](const std::wstring& name, bool present, const Value& v) {
    auto it = current.find(name);
    const bool now = it != current.end();
    if (!present && now) out.push_back({name, true, {}});
    else if (present && (!now || it->second != v)) out.push_back({name, false, v});
  };
  for (const auto& [name, rec] : records) {
    auto it = current.find(name);
    const bool now = it != current.end();
    const bool untouched = now == rec.hadAfter && (!now || it->second == rec.after);
    if (untouched) {
      put(name, rec.hadBefore, rec.before);
      continue;
    }
    if (!now || !isClsidName(name)) continue; // someone else's value now: leave it
    std::vector<std::wstring> kept;
    bool found = false;
    for (const auto& g : items(it->second)) {
      if (same(g, kClsidString)) found = true;
      else kept.push_back(g);
    }
    if (!found) continue;
    if (kept.empty()) put(name, rec.hadBefore, rec.before);
    else if (rec.hadBefore && items(rec.before) == kept) put(name, true, rec.before);
    else put(name, true, isList(name) ? multi(kept) : str(kept[0]));
  }
  return out;
}

// ───── Read-only access to the live system (used by the installer and the dry run) ─────

constexpr wchar_t kCaptureRoot[] = L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\Capture\\";

// Every value of an open key, exactly as stored.
inline State readValues(HKEY key) {
  State s;
  for (DWORD i = 0;; i++) {
    wchar_t name[512];
    DWORD nameLen = 512, type = 0, size = 0;
    LSTATUS r = RegEnumValueW(key, i, name, &nameLen, nullptr, &type, nullptr, &size);
    if (r == ERROR_NO_MORE_ITEMS) break;
    if (r != ERROR_SUCCESS && r != ERROR_MORE_DATA) continue;
    Value v{type, std::vector<uint8_t>(size)};
    nameLen = 512;
    r = RegEnumValueW(key, i, name, &nameLen, nullptr, &type, size ? v.bytes.data() : nullptr, &size);
    if (r != ERROR_SUCCESS) continue;
    v.bytes.resize(size);
    s[std::wstring(name, nameLen)] = v;
  }
  return s;
}

// A capture endpoint's FxProperties values. `exists` tells whether the key is there at all.
inline State readFx(const std::wstring& guid, bool* exists = nullptr) {
  State s;
  HKEY key = nullptr;
  const bool open = RegOpenKeyExW(HKEY_LOCAL_MACHINE, (std::wstring(kCaptureRoot) + guid + L"\\FxProperties").c_str(), 0,
                                  KEY_READ | KEY_WOW64_64KEY, &key) == ERROR_SUCCESS;
  if (exists) *exists = open;
  if (!open) return s;
  s = readValues(key);
  RegCloseKey(key);
  return s;
}

inline DWORD windowsBuild() {
  using Fn = LONG(WINAPI*)(OSVERSIONINFOW*);
  OSVERSIONINFOW v = {sizeof(v)};
  if (auto fn = reinterpret_cast<Fn>(GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion"))) fn(&v);
  return v.dwBuildNumber;
}

inline State applied(State s, const std::vector<Change>& changes) {
  for (const auto& c : changes) {
    if (c.remove) s.erase(c.name);
    else s[c.name] = c.value;
  }
  return s;
}

// ───── Dry run ─────

inline std::vector<std::wstring> captureEndpoints() {
  std::vector<std::wstring> out;
  HKEY root = nullptr;
  if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, std::wstring(kCaptureRoot).substr(0, wcslen(kCaptureRoot) - 1).c_str(), 0,
                    KEY_READ | KEY_WOW64_64KEY, &root) != ERROR_SUCCESS)
    return out;
  wchar_t name[256];
  for (DWORD i = 0;; i++) {
    DWORD len = 256;
    if (RegEnumKeyExW(root, i, name, &len, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break;
    out.emplace_back(name, len);
  }
  RegCloseKey(root);
  return out;
}

inline std::wstring endpointInfo(const std::wstring& guid) {
  std::wstring name, state = L"?";
  HKEY key = nullptr;
  if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, (std::wstring(kCaptureRoot) + guid).c_str(), 0, KEY_READ | KEY_WOW64_64KEY, &key) == ERROR_SUCCESS) {
    DWORD v = 0, size = sizeof(v), type = 0;
    if (RegQueryValueExW(key, L"DeviceState", nullptr, &type, reinterpret_cast<BYTE*>(&v), &size) == ERROR_SUCCESS && type == REG_DWORD)
      v &= 0xF, state = v == 1 ? L"active" : v == 2 ? L"disabled" : v == 4 ? L"not present" : v == 8 ? L"unplugged" : std::to_wstring(v);
    RegCloseKey(key);
  }
  if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, (std::wstring(kCaptureRoot) + guid + L"\\Properties").c_str(), 0, KEY_READ | KEY_WOW64_64KEY, &key) ==
      ERROR_SUCCESS) {
    const State p = readValues(key);
    RegCloseKey(key);
    auto get = [&](const wchar_t* n) {
      auto it = p.find(n);
      if (it == p.end()) return std::wstring();
      const auto l = items(it->second);
      return l.empty() ? std::wstring() : l[0];
    };
    name = get(L"{a45c254e-df1c-4efd-8020-67d146a850e0},2");
    const std::wstring dev = get(L"{b3f8fa53-0004-438e-9003-51a46e139bfc},6");
    if (!dev.empty()) name += L" (" + dev + L")";
  }
  return (name.empty() ? std::wstring(L"(no name)") : name) + L" — " + state;
}

// What an install on this endpoint would do, and a check that removal brings it back exactly.
inline std::wstring dryRun(const std::wstring& guid, DWORD build) {
  std::wstring out = guid + L"  " + endpointInfo(guid) + L"\n";
  bool exists = false;
  const State now = readFx(guid, &exists);
  if (!exists) out += L"  FxProperties: (no key)\n";
  for (const auto& [name, v] : now) {
    const bool interesting = isClsidName(name) || same(name, kSfxModes) || same(name, kMfxModes) || same(name, kEfxModes) || same(name, kDisableSysFx);
    if (interesting) out += L"  now  " + name + L" = " + text(v) + L"\n";
  }
  const std::wstring where = whereIsAura(now);
  out += L"  modern effects: " + std::wstring(modern(withoutAura(now)) ? L"yes" : L"no") +
         L"; Aura now: " + (where.empty() ? std::wstring(L"not installed") : where) + L"\n";
  // The installer takes an existing install off first (from its record), then plans on what is left.
  const State start = where.empty() ? now : withoutAura(now);
  if (!where.empty()) out += L"  (Aura is installed here: the installer removes it first; the plan below starts from the values without Aura)\n";
  const Plan p = planInstall(start, build);
  if (!p.ok) return out + L"  PLAN: none — " + p.reason + L"\n";
  out += L"  PLAN: " + p.slot + L" (" + p.target + L") — " + p.reason + L"\n";
  if (!p.replaced.empty()) out += L"  note: replaces " + p.replaced + L" while installed (restored on removal)\n";
  for (const auto& c : p.changes) out += L"  " + (c.remove ? L"delete " + c.name : L"set    " + c.name + L" = " + text(c.value)) + L"\n";
  if (p.changes.empty()) out += L"  (no changes)\n";
  const State installed = applied(start, p.changes);
  const State back = applied(installed, planRestore(installed, recordsFor(p)));
  out += L"  removal restores the pre-Aura values exactly: " + std::wstring(back == p.before ? L"yes" : L"NO") + L"\n";
  return out;
}

} // namespace aura::fx
