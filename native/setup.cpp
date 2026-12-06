// AuraSetup.exe — attaches AuraAPO.dll to a microphone, and takes it off again.
//
//   AuraSetup install [--device {endpoint-guid}] [--unprotect]
//   AuraSetup uninstall
//   AuraSetup protect      (undo --unprotect, keep the module)
//   AuraSetup plan [--device {endpoint-guid} | --all]   (dry run: prints the slot and the exact
//                          registry changes, changes nothing, writes no log)
//
// Needs administrator rights (the manifest asks for them). Everything it does is written
// to %ProgramData%\Aura\setup.log so the Aura window can show the outcome.

#include "aura_shared.h"
#include "fx_plan.h"

#include <mmdeviceapi.h>
#include <audioenginebaseapo.h>
#include <sddl.h>

#include <fcntl.h>
#include <io.h>
#include <cstdio>
#include <string>
#include <vector>

namespace {

const wchar_t kCaptureRoot[] = L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\Capture\\";
const wchar_t kApoRoot[] = L"SOFTWARE\\Classes\\AudioEngine\\AudioProcessingObjects\\";
const wchar_t kClsidRoot[] = L"SOFTWARE\\Classes\\CLSID\\";
const wchar_t kAuraKey[] = L"SOFTWARE\\Aura";
const wchar_t kAudioKey[] = L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Audio";
// Legacy "post-mix" effect slot — where installs before fx_plan.h always put Aura (and Clownfish puts itself).
const wchar_t kFxSlot[] = L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},2";

std::vector<std::wstring> gLog;

void say(const std::wstring& line) {
  gLog.push_back(line);
  wprintf(L"%ls\n", line.c_str());
}

std::string utf8(const std::wstring& w) {
  if (w.empty()) return {};
  std::string out(size_t(WideCharToMultiByte(CP_UTF8, 0, w.data(), int(w.size()), nullptr, 0, nullptr, nullptr)), '\0');
  WideCharToMultiByte(CP_UTF8, 0, w.data(), int(w.size()), out.data(), int(out.size()), nullptr, nullptr);
  return out;
}

void writeFile(const std::wstring& path, const std::string& bytes) {
  const HANDLE f = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
  if (f == INVALID_HANDLE_VALUE) return;
  DWORD put = 0;
  WriteFile(f, bytes.data(), DWORD(bytes.size()), &put, nullptr);
  CloseHandle(f);
}

void flushLog(bool ok) {
  std::string text = ok ? "result=ok\r\n" : "result=error\r\n";
  for (const auto& line : gLog) text += utf8(line) + "\r\n";
  writeFile(aura::dataDir() + L"\\setup.log", text);
}

bool enablePrivilege(const wchar_t* name) {
  HANDLE token;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &token)) return false;
  TOKEN_PRIVILEGES tp = {};
  tp.PrivilegeCount = 1;
  tp.Privileges[0].Attributes = SE_PRIVILEGE_ENABLED;
  const bool ok = LookupPrivilegeValueW(nullptr, name, &tp.Privileges[0].Luid) &&
                  AdjustTokenPrivileges(token, FALSE, &tp, 0, nullptr, nullptr) && GetLastError() == ERROR_SUCCESS;
  CloseHandle(token);
  return ok;
}

// The endpoint keys are locked down even for administrators; backup/restore semantics get past the ACL.
HKEY openKey(const std::wstring& path, bool create) {
  HKEY key = nullptr;
  if (create) {
    RegCreateKeyExW(HKEY_LOCAL_MACHINE, path.c_str(), 0, nullptr, REG_OPTION_BACKUP_RESTORE, KEY_ALL_ACCESS | KEY_WOW64_64KEY,
                    nullptr, &key, nullptr);
  } else {
    RegOpenKeyExW(HKEY_LOCAL_MACHINE, path.c_str(), REG_OPTION_BACKUP_RESTORE, KEY_ALL_ACCESS | KEY_WOW64_64KEY, &key);
  }
  return key;
}

bool setString(HKEY key, const wchar_t* name, const std::wstring& value) {
  return RegSetValueExW(key, name, 0, REG_SZ, reinterpret_cast<const BYTE*>(value.c_str()),
                        DWORD((value.size() + 1) * sizeof(wchar_t))) == ERROR_SUCCESS;
}
bool setDword(HKEY key, const wchar_t* name, DWORD value) {
  return RegSetValueExW(key, name, 0, REG_DWORD, reinterpret_cast<const BYTE*>(&value), sizeof(value)) == ERROR_SUCCESS;
}
bool getString(HKEY key, const wchar_t* name, std::wstring& out) {
  wchar_t buf[512];
  DWORD size = sizeof(buf) - sizeof(wchar_t), type = 0;
  if (RegQueryValueExW(key, name, nullptr, &type, reinterpret_cast<BYTE*>(buf), &size) != ERROR_SUCCESS) return false;
  if (type != REG_SZ && type != REG_EXPAND_SZ) return false;
  buf[size / sizeof(wchar_t)] = 0;
  out = buf;
  return true;
}
bool getDword(HKEY key, const wchar_t* name, DWORD& out) {
  DWORD size = sizeof(out), type = 0;
  return RegQueryValueExW(key, name, nullptr, &type, reinterpret_cast<BYTE*>(&out), &size) == ERROR_SUCCESS && type == REG_DWORD;
}

std::wstring installDir() {
  wchar_t buf[MAX_PATH];
  const DWORD n = GetEnvironmentVariableW(L"ProgramW6432", buf, MAX_PATH);
  if (n == 0 || n >= MAX_PATH) GetEnvironmentVariableW(L"ProgramFiles", buf, MAX_PATH);
  return std::wstring(buf) + L"\\Aura";
}

std::wstring exeDir() {
  wchar_t buf[MAX_PATH];
  GetModuleFileNameW(nullptr, buf, MAX_PATH);
  std::wstring path(buf);
  return path.substr(0, path.find_last_of(L'\\'));
}

// "{0.0.1.00000000}.{guid}" → "{guid}"
std::wstring defaultCaptureGuid() {
  std::wstring guid;
  IMMDeviceEnumerator* enumerator = nullptr;
  if (SUCCEEDED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator),
                                 reinterpret_cast<void**>(&enumerator)))) {
    IMMDevice* device = nullptr;
    if (SUCCEEDED(enumerator->GetDefaultAudioEndpoint(eCapture, eConsole, &device))) {
      LPWSTR id = nullptr;
      if (SUCCEEDED(device->GetId(&id))) {
        const std::wstring full(id);
        const size_t dot = full.find_last_of(L'.');
        if (dot != std::wstring::npos) guid = full.substr(dot + 1);
        CoTaskMemFree(id);
      }
      device->Release();
    }
    enumerator->Release();
  }
  return guid;
}

std::wstring deviceName(const std::wstring& guid) {
  std::wstring name = guid, part;
  HKEY key = nullptr;
  if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, (kCaptureRoot + guid + L"\\Properties").c_str(), 0, KEY_READ | KEY_WOW64_64KEY, &key) ==
      ERROR_SUCCESS) {
    if (getString(key, L"{a45c254e-df1c-4efd-8020-67d146a850e0},2", part)) name = part;
    if (getString(key, L"{b3f8fa53-0004-438e-9003-51a46e139bfc},6", part)) name += L" (" + part + L")";
    RegCloseKey(key);
  }
  return name;
}

void audioService(bool start) {
  _wsystem(start ? L"net start audiosrv >nul 2>&1" : L"net stop audiosrv /y >nul 2>&1");
}

// %ProgramData%\Aura: users may change settings, the audio service (LOCAL SERVICE) may write its status.
bool makeDataDir() {
  const std::wstring dir = aura::dataDir();
  PSECURITY_DESCRIPTOR sd = nullptr;
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(
          L"D:P(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;0x1301bf;;;BU)(A;OICI;0x1301bf;;;LS)", SDDL_REVISION_1, &sd, nullptr)) {
    return false;
  }
  SECURITY_ATTRIBUTES sa = {sizeof(sa), sd, FALSE};
  bool ok = CreateDirectoryW(dir.c_str(), &sa) != 0;
  if (!ok && GetLastError() == ERROR_ALREADY_EXISTS) {
    ok = SetFileSecurityW(dir.c_str(), DACL_SECURITY_INFORMATION, sd) != 0;
  }
  LocalFree(sd);
  return ok;
}

// ───── What the install changed in a microphone's FxProperties ─────
// HKLM\SOFTWARE\Aura\Fx: Device, Slot, Touched (the value names), KeyCreated; subkeys Before and
// After hold those values exactly as they were (Before: absent = the value did not exist).

const wchar_t kFxRecord[] = L"SOFTWARE\\Aura\\Fx";

bool putValue(HKEY key, const std::wstring& name, const aura::fx::Value& v) {
  return RegSetValueExW(key, name.c_str(), 0, v.type, v.bytes.empty() ? nullptr : v.bytes.data(), DWORD(v.bytes.size())) == ERROR_SUCCESS;
}

bool applyChanges(HKEY fx, const std::vector<aura::fx::Change>& changes) {
  bool ok = true;
  for (const auto& c : changes) {
    if (c.remove) {
      const LSTATUS r = RegDeleteValueW(fx, c.name.c_str());
      ok &= r == ERROR_SUCCESS || r == ERROR_FILE_NOT_FOUND;
    } else {
      ok &= putValue(fx, c.name, c.value);
    }
  }
  return ok;
}

std::wstring describe(const aura::fx::Change& c) {
  return c.remove ? L"delete " + c.name : L"set " + c.name + L" = " + aura::fx::text(c.value);
}

bool saveRecord(const std::wstring& guid, const aura::fx::Plan& plan, bool keyCreated) {
  RegDeleteTreeW(HKEY_LOCAL_MACHINE, kFxRecord);
  HKEY rec = openKey(kFxRecord, true);
  HKEY before = openKey(std::wstring(kFxRecord) + L"\\Before", true);
  HKEY after = openKey(std::wstring(kFxRecord) + L"\\After", true);
  bool ok = rec && before && after;
  if (ok) {
    std::vector<std::wstring> touched;
    for (const auto& [name, r] : aura::fx::recordsFor(plan)) {
      touched.push_back(name);
      if (r.hadBefore) ok &= putValue(before, name, r.before);
      if (r.hadAfter) ok &= putValue(after, name, r.after);
    }
    ok &= putValue(rec, L"Touched", aura::fx::multi(touched));
    ok &= setString(rec, L"Device", guid);
    ok &= setString(rec, L"Slot", plan.slot);
    ok &= setDword(rec, L"KeyCreated", keyCreated ? 1 : 0);
  }
  for (HKEY k : {rec, before, after}) if (k) RegCloseKey(k);
  return ok;
}

// The record for this microphone, if the install that is in place made one.
bool loadRecord(const std::wstring& guid, aura::fx::Records& out, bool& keyCreated, std::wstring& slot) {
  HKEY rec = openKey(kFxRecord, false);
  if (!rec) return false;
  std::wstring device;
  aura::fx::State top = aura::fx::readValues(rec);
  const bool mine = getString(rec, L"Device", device) && _wcsicmp(device.c_str(), guid.c_str()) == 0;
  RegCloseKey(rec);
  if (!mine) return false;
  DWORD created = 0;
  if (auto it = top.find(L"KeyCreated"); it != top.end() && it->second.bytes.size() == 4) memcpy(&created, it->second.bytes.data(), 4);
  keyCreated = created != 0;
  if (auto it = top.find(L"Slot"); it != top.end()) {
    const auto list = aura::fx::items(it->second);
    if (!list.empty()) slot = list[0];
  }
  aura::fx::State before, after;
  if (HKEY k = openKey(std::wstring(kFxRecord) + L"\\Before", false)) {
    before = aura::fx::readValues(k);
    RegCloseKey(k);
  }
  if (HKEY k = openKey(std::wstring(kFxRecord) + L"\\After", false)) {
    after = aura::fx::readValues(k);
    RegCloseKey(k);
  }
  auto touched = top.find(L"Touched");
  if (touched == top.end()) return false;
  for (const auto& name : aura::fx::items(touched->second)) {
    aura::fx::Record r;
    if (auto b = before.find(name); b != before.end()) r.hadBefore = true, r.before = b->second;
    if (auto a = after.find(name); a != after.end()) r.hadAfter = true, r.after = a->second;
    out[name] = r;
  }
  return true;
}

// Take Aura out of one microphone's effect slot, putting back whatever was there before.
void detach(const std::wstring& guid) {
  aura::fx::Records records;
  bool keyCreated = false;
  std::wstring slot;
  if (loadRecord(guid, records, keyCreated, slot)) {
    const std::wstring path = kCaptureRoot + guid + L"\\FxProperties";
    HKEY fx = openKey(path, false);
    if (fx) {
      aura::fx::State now = aura::fx::readValues(fx);
      auto changes = aura::fx::planRestore(now, records);
      now = aura::fx::applied(now, changes);
      // A trace of Aura the record does not know about (an older install) goes too.
      if (!aura::fx::whereIsAura(now).empty()) {
        const auto extra = aura::fx::diff(now, aura::fx::withoutAura(now));
        changes.insert(changes.end(), extra.begin(), extra.end());
      }
      const bool ok = applyChanges(fx, changes);
      for (const auto& c : changes) say(L"fx=restore " + describe(c));
      DWORD values = 0, subkeys = 0;
      RegQueryInfoKeyW(fx, nullptr, nullptr, nullptr, &subkeys, nullptr, nullptr, &values, nullptr, nullptr, nullptr, nullptr);
      RegCloseKey(fx);
      if (keyCreated && values == 0 && subkeys == 0) RegDeleteKeyExW(HKEY_LOCAL_MACHINE, path.c_str(), KEY_WOW64_64KEY, 0);
      if (!ok) say(L"Не все значения удалось вернуть — проверьте эффекты микрофона в параметрах звука Windows.");
      say(L"Модуль снят с микрофона: " + deviceName(guid));
    }
    RegDeleteTreeW(HKEY_LOCAL_MACHINE, kFxRecord);
    return;
  }

  // An install made before the record existed: Aura sat in the post-mix slot, the slot's
  // previous effect was kept in PreviousEffect.
  HKEY fx = openKey(kCaptureRoot + guid + L"\\FxProperties", false);
  if (!fx) return;
  std::wstring current;
  if (getString(fx, kFxSlot, current) && _wcsicmp(current.c_str(), aura::kClsidString) == 0) {
    std::wstring previous;
    HKEY aura = openKey(kAuraKey, false);
    const bool hadPrevious = aura && getString(aura, L"PreviousEffect", previous) && !previous.empty();
    if (hadPrevious) setString(fx, kFxSlot, previous);
    else RegDeleteValueW(fx, kFxSlot);
    say(L"fx=restore (old install) " + std::wstring(kFxSlot) + (hadPrevious ? L" = " + previous : L" deleted"));
    say(L"Модуль снят с микрофона: " + deviceName(guid));
    if (aura) {
      RegDeleteValueW(aura, L"PreviousEffect");
      RegCloseKey(aura);
    }
  }
  RegCloseKey(fx);
}

// Put the audio engine's protected mode back exactly as it was before Aura touched it.
bool restoreProtection(HKEY aura) {
  DWORD changed = 0;
  if (!aura || !getDword(aura, L"ChangedProtection", changed) || !changed) return false;
  if (HKEY k = openKey(kAudioKey, false)) {
    DWORD existed = 0, before = 0;
    getDword(aura, L"ProtectionExisted", existed);
    getDword(aura, L"ProtectionBefore", before);
    if (existed) setDword(k, L"DisableProtectedAudioDG", before);
    else RegDeleteValueW(k, L"DisableProtectedAudioDG");
    RegCloseKey(k);
  }
  RegDeleteValueW(aura, L"ChangedProtection");
  RegDeleteValueW(aura, L"ProtectionExisted");
  RegDeleteValueW(aura, L"ProtectionBefore");
  say(L"Защищённый режим звукового процесса возвращён как был.");
  return true;
}

// Keep the module installed, but give the audio engine its protected mode back.
int protect() {
  HKEY aura = openKey(kAuraKey, false);
  audioService(false);
  if (!restoreProtection(aura)) say(L"Защищённый режим не менялся — возвращать нечего.");
  if (aura) RegCloseKey(aura);
  audioService(true);
  return 0;
}

int install(std::wstring guid, bool unprotect) {
  if (guid.empty()) guid = defaultCaptureGuid();
  if (guid.empty()) {
    say(L"Не найден микрофон по умолчанию. Подключите микрофон и повторите.");
    return 1;
  }
  HKEY device = nullptr;
  if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, (kCaptureRoot + guid).c_str(), 0, KEY_READ | KEY_WOW64_64KEY, &device) != ERROR_SUCCESS) {
    say(L"Устройство записи не найдено: " + guid);
    return 1;
  }
  RegCloseKey(device);

  const std::wstring source = exeDir() + L"\\AuraAPO.dll";
  const std::wstring dir = installDir();
  const std::wstring target = dir + L"\\AuraAPO.dll";
  if (GetFileAttributesW(source.c_str()) == INVALID_FILE_ATTRIBUTES) {
    say(L"Рядом с установщиком нет файла AuraAPO.dll.");
    return 1;
  }

  // Whatever microphone Aura sits on now (this one included) gets its own effects back first,
  // so moving, upgrading and installing twice all start from the clean state.
  HKEY aura = openKey(kAuraKey, true);
  std::wstring oldGuid;
  if (aura && getString(aura, L"Device", oldGuid) && !oldGuid.empty()) detach(oldGuid);

  audioService(false); // releases the DLL if an older copy is loaded
  CreateDirectoryW(dir.c_str(), nullptr);
  if (!CopyFileW(source.c_str(), target.c_str(), FALSE)) {
    say(L"Не удалось скопировать модуль в " + dir + L" (ошибка " + std::to_wstring(GetLastError()) + L").");
    audioService(true);
    return 1;
  }
  // The high-quality noise-suppression model travels with the module when the installer has it.
  const std::wstring model = L"\\DeepFilterNet3_onnx.tar.gz";
  if (GetFileAttributesW((exeDir() + model).c_str()) != INVALID_FILE_ATTRIBUTES) CopyFileW((exeDir() + model).c_str(), (dir + model).c_str(), FALSE);
  DeleteFileW((aura::dataDir() + L"\\deep.loading").c_str()); // a fresh module gets a fresh chance

  bool ok = true;
  const std::wstring clsid = aura::kClsidString;

  // 1. The COM class.
  if (HKEY k = openKey(kClsidRoot + clsid, true)) {
    ok &= setString(k, nullptr, aura::kFriendlyName);
    RegCloseKey(k);
  } else ok = false;
  if (HKEY k = openKey(kClsidRoot + clsid + L"\\InprocServer32", true)) {
    ok &= setString(k, nullptr, target);
    ok &= setString(k, L"ThreadingModel", L"Both");
    RegCloseKey(k);
  } else ok = false;

  // 2. The entry in the audio engine's list of processing objects.
  if (HKEY k = openKey(kApoRoot + clsid, true)) {
    wchar_t iid[64];
    StringFromGUID2(__uuidof(IAudioProcessingObject), iid, 64);
    ok &= setString(k, L"FriendlyName", aura::kFriendlyName);
    ok &= setString(k, L"Copyright", aura::kCopyright);
    ok &= setDword(k, L"MajorVersion", 1);
    ok &= setDword(k, L"MinorVersion", 0);
    ok &= setDword(k, L"Flags", APO_FLAG_DEFAULT | APO_FLAG_INPLACE);
    ok &= setDword(k, L"MinInputConnections", 1);
    ok &= setDword(k, L"MaxInputConnections", 1);
    ok &= setDword(k, L"MinOutputConnections", 1);
    ok &= setDword(k, L"MaxOutputConnections", 1);
    ok &= setDword(k, L"MaxInstances", 0xffffffff);
    ok &= setDword(k, L"NumAPOInterfaces", 1);
    ok &= setString(k, L"APOInterface0", iid);
    RegCloseKey(k);
  } else ok = false;

  // 3. The microphone's effect slot: the one Windows actually uses on this microphone (fx_plan.h).
  bool fxExisted = false;
  const aura::fx::State fxNow = aura::fx::readFx(guid, &fxExisted);
  const aura::fx::Plan plan = aura::fx::planInstall(fxNow, aura::fx::windowsBuild());
  say(L"slot=" + (plan.ok ? plan.slot : std::wstring(L"none")));
  say(L"fx=" + plan.reason);
  if (!plan.ok) {
    say(L"У этого микрофона все места для эффектов заняты драйвером, а Windows слишком старая, чтобы поставить aura.txt рядом. Обновите Windows 10 до версии 1803 или новее.");
    ok = false;
  } else if (!saveRecord(guid, plan, !fxExisted)) { // the record first: an interrupted install can still be undone
    say(L"fx=could not save the record of changes");
    ok = false;
  } else if (HKEY fx = openKey(kCaptureRoot + guid + L"\\FxProperties", true)) {
    for (const auto& c : plan.changes) say(L"fx=" + describe(c));
    ok &= applyChanges(fx, plan.changes);
    RegCloseKey(fx);
    if (!plan.replaced.empty()) say(L"В слоте эффектов уже стоял другой модуль (" + plan.replaced + L") — он сохранён и вернётся при удалении Aura.");
    else if (plan.slot != L"legacy-gfx") say(L"У микрофона есть свои эффекты от производителя — они остаются и работают вместе с aura.txt.");
  } else ok = false;

  if (aura) {
    setString(aura, L"Device", guid);
    setString(aura, L"InstallDir", dir);
  }

  // 4. Optional: let the audio engine load a module without a commercial signature.
  if (unprotect) {
    if (HKEY k = openKey(kAudioKey, true)) {
      DWORD before = 0;
      const bool existed = getDword(k, L"DisableProtectedAudioDG", before);
      DWORD marker = 0;
      if (aura && !getDword(aura, L"ChangedProtection", marker)) {
        setDword(aura, L"ChangedProtection", 1);
        setDword(aura, L"ProtectionExisted", existed ? 1 : 0);
        setDword(aura, L"ProtectionBefore", before);
      }
      ok &= setDword(k, L"DisableProtectedAudioDG", 1);
      RegCloseKey(k);
      say(L"Защищённый режим звукового процесса отключён (DisableProtectedAudioDG=1).");
    } else ok = false;
  }
  if (aura) RegCloseKey(aura);

  if (!makeDataDir()) say(L"Предупреждение: не удалось настроить папку " + aura::dataDir());
  const std::wstring settings = aura::dataDir() + L"\\settings.txt";
  if (GetFileAttributesW(settings.c_str()) == INVALID_FILE_ATTRIBUTES) writeFile(settings, "enabled=1\r\n");

  audioService(true);

  if (!ok) {
    say(L"Не все записи реестра удалось сделать. Запустите удаление и попробуйте снова.");
    return 1;
  }
  say(L"Aura встроена в микрофон: " + deviceName(guid));
  say(L"device=" + guid);
  return 0;
}

int uninstall() {
  HKEY aura = openKey(kAuraKey, false);
  std::wstring guid, dir = installDir();
  if (aura) {
    getString(aura, L"Device", guid);
    getString(aura, L"InstallDir", dir);
  }
  if (!guid.empty()) detach(guid);

  restoreProtection(aura);
  if (aura) RegCloseKey(aura);

  audioService(false);
  const std::wstring clsid = aura::kClsidString;
  RegDeleteTreeW(HKEY_LOCAL_MACHINE, (kApoRoot + clsid).c_str());
  RegDeleteTreeW(HKEY_LOCAL_MACHINE, (kClsidRoot + clsid).c_str());
  RegDeleteTreeW(HKEY_LOCAL_MACHINE, kAuraKey);
  DeleteFileW((dir + L"\\AuraAPO.dll").c_str());
  DeleteFileW((dir + L"\\DeepFilterNet3_onnx.tar.gz").c_str());
  RemoveDirectoryW(dir.c_str());
  DeleteFileW((aura::dataDir() + L"\\status.txt").c_str());
  audioService(true);

  say(L"Aura удалена из системы. Микрофон работает как раньше.");
  return 0;
}

// Dry run: no privileges, no log, nothing written.
int plan(const std::wstring& guid, bool all) {
  _setmode(_fileno(stdout), _O_U8TEXT);
  const DWORD build = aura::fx::windowsBuild();
  std::vector<std::wstring> targets;
  if (all) targets = aura::fx::captureEndpoints();
  else targets.push_back(guid.empty() ? defaultCaptureGuid() : guid);
  wprintf(L"Windows build %lu (composite effect lists: %ls)\n\n", build, build >= aura::fx::kCompositeBuild ? L"yes" : L"no");
  for (const auto& g : targets) {
    if (g.empty()) {
      wprintf(L"No default microphone.\n");
      return 1;
    }
    wprintf(L"%ls\n", aura::fx::dryRun(g, build).c_str());
  }
  return 0;
}

} // namespace

int wmain(int argc, wchar_t** argv) {
  std::wstring command = argc > 1 ? argv[1] : L"";
  std::wstring guid;
  bool unprotect = false, all = false;
  for (int i = 2; i < argc; i++) {
    const std::wstring arg = argv[i];
    if (arg == L"--device" && i + 1 < argc) guid = argv[++i];
    else if (arg == L"--unprotect") unprotect = true;
    else if (arg == L"--all") all = true;
    else if (arg.size() == 38 && arg.front() == L'{' && arg.back() == L'}') guid = arg; // AuraSetup plan {guid}
  }

  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  if (command == L"plan" || command == L"--plan") { // before anything that writes
    const int code = plan(guid, all);
    CoUninitialize();
    return code;
  }
  makeDataDir();
  int code = 2;
  if (!enablePrivilege(SE_BACKUP_NAME) || !enablePrivilege(SE_RESTORE_NAME)) {
    say(L"Нужны права администратора.");
  } else if (command == L"install") {
    code = install(guid, unprotect);
  } else if (command == L"uninstall") {
    code = uninstall();
  } else if (command == L"protect") {
    code = protect();
  } else {
    say(L"Использование: AuraSetup install [--device {guid}] [--unprotect] | AuraSetup uninstall | AuraSetup plan [--device {guid} | --all]");
  }
  flushLog(code == 0);
  CoUninitialize();
  return code;
}
