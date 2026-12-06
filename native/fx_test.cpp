// Checks of the effect-slot planner (fx_plan.h): where Aura goes on a microphone and that removal
// puts every value back byte-for-byte.
//
//   fx_test                      run the checks
//   fx_test --plan [--all|{guid}]  dry run against this machine's microphones (reads only)

#include "fx_plan.h"

#include <fcntl.h>
#include <io.h>
#include <cstdio>

using namespace aura::fx;

namespace {

int failures = 0;

void check(bool ok, const char* what) {
  printf("%s  %s\n", ok ? "ok  " : "FAIL", what);
  if (!ok) failures++;
}

const std::wstring kAura = aura::kClsidString;
const std::wstring kSpeech = L"{FC1CFC9B-B9D6-4CFA-B5E0-4BB2166878B2}";
const std::wstring kComms = L"{98951333-B9CD-48B1-A0A3-FF40682D73F7}";

std::wstring at(const State& s, const wchar_t* name) {
  auto it = s.find(name);
  if (it == s.end()) return L"<absent>";
  return text(it->second);
}

// Install, then remove: the result must be the pre-Aura state, value for value, byte for byte.
bool roundTrip(const State& start, const Plan& p) {
  const State installed = applied(start, p.changes);
  const State back = applied(installed, planRestore(installed, recordsFor(p)));
  return back == withoutAura(start) && back == p.before;
}

// A REG_MULTI_SZ the way some drivers write it: one terminator only.
Value sloppyMulti(const std::vector<std::wstring>& list) {
  Value v = multi(list);
  v.bytes.resize(v.bytes.size() - sizeof(wchar_t));
  return v;
}

State realtekUsb() { // this machine's "Микрофон (Realtek USB Audio)"
  State s;
  s[L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},0"] = str(L"{00000000-0000-0000-0000-000000000000}");
  s[kMfxList] = multi({L"{8065ADE0-76F5-4A56-B7C3-99DD98A2CE7B}", L"{670173E1-78CF-11E5-A837-0800200C9A66}",
                       L"{AE2E9D99-0B84-415b-82CB-E41F1E5E84D1}", L"{8065A550-100E-4583-BAE6-DB5AC0C23FE5}"});
  s[kEfxList] = multi({L"{A7AC9689-BFB6-4a63-A7E7-B1AF0FE0F343}"});
  s[kMfxModes] = multi({kModeDefault, kSpeech});
  s[kEfxModes] = multi({kModeDefault, kSpeech});
  return s;
}

void tests() {
  const DWORD win11 = 26200, win10old = 15063;

  { // HyperX-like: no effects of its own → the legacy post-mix slot, as always.
    State s;
    s[L"{9e6136e0-57ab-4949-b57a-3627be142855},100"] = str(L"SWD\\DRIVERENUM\\{96bedf2c}#VocaEffectPack&1&38cf50d&0");
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"legacy-gfx" && p.target == kGfx, "legacy-only endpoint uses ,2");
    check(at(p.after, kGfx) == L"REG_SZ " + kAura, "  ,2 holds Aura");
    check(at(p.after, kDisableSysFx) == L"REG_DWORD 0", "  enhancements switched on");
    check(p.changes.size() == 2, "  exactly two values written");
    check(roundTrip(s, p), "  removal restores exactly");
  }
  { // An empty FxProperties key (no values at all).
    const Plan p = planInstall({}, win11);
    check(p.ok && p.slot == L"legacy-gfx", "empty endpoint uses ,2");
    check(roundTrip({}, p), "  removal leaves no values");
  }
  { // A vendor GFX in ,2 and enhancements switched off by the user.
    State s;
    s[kGfx] = str(L"{11111111-2222-3333-4444-555555555555}");
    s[kDisableSysFx] = dword(1);
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"legacy-gfx" && p.replaced == L"{11111111-2222-3333-4444-555555555555}", "vendor GFX is replaced and remembered");
    check(roundTrip(s, p), "  removal brings the vendor GFX and the switch back");
  }
  { // Realtek USB: composite MFX + EFX lists → appended to the end of the MFX list.
    const State s = realtekUsb();
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"mfx-list" && p.target == kMfxList, "composite MFX list: Aura appended");
    const auto list = items(p.after.at(kMfxList));
    check(list.size() == 5 && list.back() == kAura && list[0] == L"{8065ADE0-76F5-4A56-B7C3-99DD98A2CE7B}", "  vendor APOs kept, in order, Aura last");
    check(at(p.after, kEfxList) == at(s, kEfxList), "  EFX list untouched");
    check(!p.after.count(kGfx), "  legacy ,2 not written");
    check(roundTrip(s, p), "  removal restores exactly");
  }
  { // A list written with one terminator: removal must give back those exact bytes.
    State s = realtekUsb();
    s[kMfxList] = sloppyMulti({L"{8065ADE0-76F5-4A56-B7C3-99DD98A2CE7B}", L"{670173E1-78CF-11E5-A837-0800200C9A66}"});
    const Plan p = planInstall(s, win11);
    check(p.ok && roundTrip(s, p), "odd REG_MULTI_SZ bytes come back unchanged");
  }
  { // One MFX in the single slot → it moves into a list, Aura after it.
    State s;
    s[kSfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000001}");
    s[kMfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000002}");
    s[kSfxModes] = multi({kModeDefault});
    s[kMfxModes] = multi({kModeDefault});
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"mfx-to-list", "single MFX becomes a list");
    check(!p.after.count(kMfx) && items(p.after.at(kMfxList)) == std::vector<std::wstring>{L"{AAAAAAAA-0000-0000-0000-000000000002}", kAura},
          "  list = [vendor MFX, Aura], single slot cleared");
    check(at(p.after, kSfx) == at(s, kSfx), "  SFX untouched");
    check(roundTrip(s, p), "  removal puts the single MFX back and drops the list");
  }
  { // SFX only, MFX free → Aura takes the free MFX slot and the default mode is declared.
    State s;
    s[kSfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000001}");
    s[kSfxModes] = multi({kModeDefault});
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"mfx-empty" && at(p.after, kMfx) == L"REG_SZ " + kAura, "free MFX slot is taken");
    check(at(p.after, kMfxModes) == text(multi({kModeDefault})), "  MFX default mode declared");
    check(roundTrip(s, p), "  removal deletes both again");
  }
  { // Mode effects only for calls → the endpoint list instead (MFX would miss ordinary streams).
    State s = realtekUsb();
    s[kMfxModes] = multi({kComms});
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"efx-list" && items(p.after.at(kEfxList)).back() == kAura, "MFX without the default mode → EFX list");
    check(at(p.after, kMfxList) == at(s, kMfxList), "  MFX list untouched");
    check(roundTrip(s, p), "  removal restores exactly");
  }
  { // Windows before 1803, MFX taken: no lists, so a free slot elsewhere.
    State s;
    s[kMfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000002}");
    s[kMfxModes] = multi({kModeDefault});
    const Plan p = planInstall(s, win10old);
    check(p.ok && p.slot == L"efx-empty", "old Windows, MFX taken → free EFX slot");
    check(roundTrip(s, p), "  removal restores exactly");
  }
  { // Windows before 1803, every slot taken → refuse rather than remove a vendor effect.
    State s;
    s[kSfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000001}");
    s[kMfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000002}");
    s[kEfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000003}");
    const Plan p = planInstall(s, win10old);
    check(!p.ok && p.changes.empty(), "old Windows, all slots taken → no install, nothing removed");
  }
  { // Installing twice: the installer first undoes the recorded install, then plans again.
    const State s = realtekUsb();
    const Plan p1 = planInstall(s, win11);
    const State installed = applied(s, p1.changes);
    const State undone = applied(installed, planRestore(installed, recordsFor(p1)));
    const Plan p2 = planInstall(undone, win11);
    check(p2.ok && p2.before == p1.before && p2.after == p1.after && applied(undone, p2.changes) == installed,
          "second install ends in the same state with the same record");
    check(planInstall(installed, win11).changes.empty(), "  planning over an install finds nothing to change");
  }
  { // An old install sits in ,2 of a modern endpoint (the Logitech case) → it moves.
    State s = realtekUsb();
    s[kGfx] = str(kAura);
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"mfx-list" && !p.after.count(kGfx), "stale Aura in ,2 removed, Aura appended to MFX list");
    check(!p.before.count(kGfx), "  the clean state has no ,2");
    check(roundTrip(s, p), "  removal leaves no Aura anywhere");
  }
  { // A vendor tool rewrites the list after install, keeping Aura and adding its own effect.
    const State s = realtekUsb();
    const Plan p = planInstall(s, win11);
    State installed = applied(s, p.changes);
    auto list = items(installed[kMfxList]);
    list.push_back(L"{BBBBBBBB-0000-0000-0000-000000000009}");
    installed[kMfxList] = multi(list);
    const State back = applied(installed, planRestore(installed, recordsFor(p)));
    auto kept = items(back.at(kMfxList));
    check(kept.size() == 5 && kept.back() == L"{BBBBBBBB-0000-0000-0000-000000000009}" && whereIsAura(back).empty(),
          "vendor change after install is kept, only Aura is taken out");
  }
  { // A vendor tool wipes Aura out of the list → removal leaves the vendor's list alone.
    const State s = realtekUsb();
    const Plan p = planInstall(s, win11);
    State installed = applied(s, p.changes);
    installed[kMfxList] = multi({L"{CCCCCCCC-0000-0000-0000-000000000001}"});
    const auto undo = planRestore(installed, recordsFor(p));
    bool touchesList = false;
    for (const auto& c : undo) touchesList |= same(c.name, kMfxList);
    check(!touchesList, "a list the vendor rewrote without Aura is not touched on removal");
  }
  { // The single MFX came back (driver reinstall) while Aura's list is still there.
    State s;
    s[kMfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000002}");
    s[kMfxModes] = multi({kModeDefault});
    const Plan p = planInstall(s, win11);
    State installed = applied(s, p.changes);
    installed[kMfx] = str(L"{AAAAAAAA-0000-0000-0000-000000000002}");
    const State back = applied(installed, planRestore(installed, recordsFor(p)));
    check(at(back, kMfx) == at(s, kMfx) && !back.count(kMfxList) && whereIsAura(back).empty(), "driver re-added MFX: removal still ends clean");
  }
  { // Case of CLSIDs and value names does not matter.
    State s;
    s[L"{D04E05A6-594B-4FB6-A80D-01AF5EED7D1D},14"] = multi({L"{8065ade0-76f5-4a56-b7c3-99dd98a2ce7b}"});
    s[kMfxModes] = multi({L"{c18e2f7e-933d-4965-b7d1-1eef228d2af3}"});
    const Plan p = planInstall(s, win11);
    check(p.ok && p.slot == L"mfx-list" && p.after.size() == 3, "upper-case value names and lower-case GUIDs are matched");
    check(roundTrip(s, p), "  removal restores exactly");
  }
}

} // namespace

int wmain(int argc, wchar_t** argv) {
  if (argc > 1 && std::wstring(argv[1]) == L"--plan") {
    _setmode(_fileno(stdout), _O_U8TEXT);
    const DWORD build = windowsBuild();
    std::vector<std::wstring> targets;
    if (argc > 2 && std::wstring(argv[2]) != L"--all") targets.push_back(argv[2]);
    else targets = captureEndpoints();
    wprintf(L"Windows build %lu (composite effect lists: %ls)\n\n", build, build >= kCompositeBuild ? L"yes" : L"no");
    for (const auto& g : targets) wprintf(L"%ls\n", dryRun(g, build).c_str());
    return 0;
  }
  tests();
  printf("\n%s (%d failed)\n", failures ? "FAILED" : "all passed", failures);
  return failures ? 1 : 0;
}
