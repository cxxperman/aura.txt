<#
  What Aura costs while it runs. Every Aura process - the installed copy (everything under
  %LOCALAPPDATA%\Programs\aura-voice: Aura.exe and its helpers) or the dev app started from this repository
  (electron.exe from node_modules\electron\dist, helpers from native\bin) - is found by the path of its executable
  and sampled every -Interval seconds for -Minutes minutes. Per process: private memory, working set and CPU as a
  percentage of one core, from the CPU time it used between two samples; then the totals and the process count.
  Read-only: it only looks at processes and changes nothing.

    powershell -ExecutionPolicy Bypass -File scripts\measure-aura.ps1
    powershell -ExecutionPolicy Bypass -File scripts\measure-aura.ps1 -Interval 5 -Minutes 2
#>
param(
  [ValidateRange(1, 3600)][int]$Interval = 10,
  [ValidateRange(0.05, 1440)][double]$Minutes = 10
)
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$roots = @(
  (Join-Path $env:LOCALAPPDATA 'Programs\aura-voice'),
  (Join-Path $repo 'node_modules\electron\dist'),
  (Join-Path $repo 'native\bin')
) | ForEach-Object { [IO.Path]::GetFullPath($_).TrimEnd('\') + '\' }

# Chromium marks its helpers with --type= on the command line (and the utility ones with what they serve); the main
# process has none.
function Get-Role([string]$commandLine, [string]$name) {
  if ($commandLine -match '--type=([^\s"]+)') {
    $role = $Matches[1]
    if ($commandLine -match '--utility-sub-type=([^\s"]+)') { $role += ':' + ($Matches[1] -split '\.')[-1] }
    return $role
  }
  if ($name -match '^(Aura|electron)\.exe$') { return 'main' }
  return $name
}

# One snapshot of every Aura process: CPU seconds used so far, memory, and what it is.
function Get-AuraSnapshot {
  $now = @{}
  foreach ($p in Get-CimInstance Win32_Process -Property ProcessId, Name, ExecutablePath, CommandLine, CreationDate, UserModeTime, KernelModeTime, PrivatePageCount, WorkingSetSize) {
    if (-not $p.ExecutablePath) { continue }
    $full = [IO.Path]::GetFullPath($p.ExecutablePath)
    if (-not ($roots | Where-Object { $full.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) })) { continue }
    # The pid and its start time: a pid Windows hands out again later belongs to another process.
    $key = '{0}@{1}' -f $p.ProcessId, $p.CreationDate.Ticks
    $now[$key] = [pscustomobject]@{
      Pid       = [int]$p.ProcessId
      Role      = Get-Role $p.CommandLine $p.Name
      CpuSec    = ([double]$p.UserModeTime + [double]$p.KernelModeTime) / 1e7
      PrivateMB = [double]$p.PrivatePageCount / 1MB
      WorkingMB = [double]$p.WorkingSetSize / 1MB
    }
  }
  return $now
}

function Get-Stat($values) {
  $m = @($values) | Measure-Object -Average -Maximum
  return '{0,7:N1} average {1,7:N1} peak' -f $m.Average, $m.Maximum
}

$samples = [Math]::Max(1, [int][Math]::Floor($Minutes * 60 / $Interval))
Write-Host ('Aura processes are looked for under: ' + ($roots -join ', '))
Write-Host ("Sampling every $Interval s, $samples times. CPU is % of one core; 'new' = started since the last sample.")

$clock = [Diagnostics.Stopwatch]::StartNew()
$before = Get-AuraSnapshot
$beforeAt = $clock.Elapsed.TotalSeconds
$totals = New-Object System.Collections.Generic.List[object]
$perProcess = @{}

for ($i = 1; $i -le $samples; $i++) {
  $wait = [int](($beforeAt + $Interval - $clock.Elapsed.TotalSeconds) * 1000)
  if ($wait -gt 0) { Start-Sleep -Milliseconds $wait }
  $now = Get-AuraSnapshot
  $at = $clock.Elapsed.TotalSeconds
  $wall = [Math]::Max(0.001, $at - $beforeAt)
  $rows = @(foreach ($key in $now.Keys) {
    $p = $now[$key]
    # A process that started since the last sample has no earlier CPU time to count from: it shows up in the next one.
    $cpu = if ($before.ContainsKey($key)) { [Math]::Max(0, ($p.CpuSec - $before[$key].CpuSec) / $wall * 100) } else { $null }
    [pscustomobject]@{ Pid = $p.Pid; Role = $p.Role; Cpu = $cpu; PrivateMB = $p.PrivateMB; WorkingMB = $p.WorkingMB }
  }) | Sort-Object Role, Pid
  $rows = @($rows)

  $cpuSum = 0.0; $privSum = 0.0; $wsSum = 0.0
  foreach ($r in $rows) {
    if ($null -ne $r.Cpu) { $cpuSum += $r.Cpu }
    $privSum += $r.PrivateMB
    $wsSum += $r.WorkingMB
    if ($null -ne $r.Cpu) {
      $name = '{0} ({1})' -f $r.Role, $r.Pid
      if (-not $perProcess.ContainsKey($name)) { $perProcess[$name] = New-Object System.Collections.Generic.List[double] }
      $perProcess[$name].Add($r.Cpu)
    }
  }
  $totals.Add([pscustomobject]@{ Cpu = $cpuSum; Private = $privSum; Working = $wsSum; Count = $rows.Count })

  Write-Host ''
  Write-Host ('{0}  sample {1}/{2}  processes {3}  CPU {4:N1} %  private {5:N1} MB  working set {6:N1} MB' -f (Get-Date -Format 'HH:mm:ss'), $i, $samples, $rows.Count, $cpuSum, $privSum, $wsSum)
  if ($rows.Count) {
    $rows | Format-Table -AutoSize Pid, Role,
      @{ Name = 'CPU %'; Expression = { if ($null -eq $_.Cpu) { 'new' } else { '{0:N1}' -f $_.Cpu } }; Alignment = 'Right' },
      @{ Name = 'Private MB'; Expression = { '{0:N1}' -f $_.PrivateMB }; Alignment = 'Right' },
      @{ Name = 'WS MB'; Expression = { '{0:N1}' -f $_.WorkingMB }; Alignment = 'Right' } | Out-String -Width 200 | ForEach-Object { Write-Host $_.Trim("`r`n") }
  } else {
    Write-Host '  no Aura process is running'
  }
  $before = $now
  $beforeAt = $at
}

Write-Host ''
Write-Host ('Summary: {0} samples over {1:N1} min' -f $totals.Count, ($clock.Elapsed.TotalSeconds / 60))
Write-Host ('  CPU, % of one core  ' + (Get-Stat ($totals | ForEach-Object { $_.Cpu })))
Write-Host ('  private memory, MB  ' + (Get-Stat ($totals | ForEach-Object { $_.Private })))
Write-Host ('  working set, MB     ' + (Get-Stat ($totals | ForEach-Object { $_.Working })))
Write-Host ('  processes           ' + (Get-Stat ($totals | ForEach-Object { $_.Count })))
if ($perProcess.Count) {
  Write-Host '  CPU by process, % of one core:'
  foreach ($name in ($perProcess.Keys | Sort-Object)) {
    Write-Host ('    {0,-36} {1}' -f $name, (Get-Stat $perProcess[$name]))
  }
}
