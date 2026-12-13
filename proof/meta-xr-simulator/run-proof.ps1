# Polyglot Procedural Engine - Meta XR Simulator actual proof runner (ue5-proof)
# Run in elevated PowerShell on ue5-proof (Standard_D4s_v4, Windows 11, no GPU).
# Downloads Meta XR Simulator + Khronos OpenXR SDK, compiles native OpenXR/D3D11
# proof (WARP software rendering), records desktop video with ffmpeg gdigrab,
# writes telemetry + Azure credit cost accounting. Recorded, not faked: if the
# simulator refuses (no GPU), its exact error is captured in the log/video.
param([ValidateSet("D3D11","Vulkan")][string]$GraphicsApi = "D3D11")
$ErrorActionPreference = "Continue"
$start = Get-Date
$work = "C:\ppe-xrsim-proof"; New-Item -ItemType Directory -Force $work | Out-Null
Set-Location $work
$log = "$work\proof-log.txt"
function Log($m){ $m | Tee-Object -FilePath $log -Append }
function Restore-ActiveRuntime {
  if ($prevActiveRuntime) {
    Set-ItemProperty -Path $openxrKey -Name ActiveRuntime -Value $prevActiveRuntime
    Log "ACTIVE_RUNTIME_RESTORED $prevActiveRuntime"
  } else {
    Remove-ItemProperty -Path $openxrKey -Name ActiveRuntime -ErrorAction SilentlyContinue
    Log "ACTIVE_RUNTIME_REMOVED (none before run)"
  }
}
Log "START $($start.ToString('o')) HOST $env:COMPUTERNAME GRAPHICS_API $GraphicsApi"
Log "GPU:"; (Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion | Out-String) | Tee-Object -FilePath $log -Append

# 1. Meta XR Simulator (standalone package; Meta docs: XR_RUNTIME_JSON activation)
if (-not (Test-Path "$work\MetaXRSimulator\meta_openxr_simulator.json")) {
  Log "Downloading Meta XR Simulator..."
  Invoke-WebRequest -Uri "https://npm.developer.oculus.com/com.meta.xr.simulator/-/com.meta.xr.simulator-65.0.0.tgz" -OutFile "$work\xrsim.tgz"
  tar -xzf "$work\xrsim.tgz" -C $work
  $simDir = Get-ChildItem -Recurse -Filter meta_openxr_simulator.json $work | Select-Object -First 1
  if ($simDir) { Copy-Item -Recurse -Force $simDir.Directory.FullName "$work\MetaXRSimulator" }
}
$runtimeJson = "$work\MetaXRSimulator\meta_openxr_simulator.json"
Log "RUNTIME_JSON $runtimeJson EXISTS $(Test-Path $runtimeJson)"
$env:XR_RUNTIME_JSON = $runtimeJson
# Elevated SYSTEM (Azure Run Command) ignores XR_RUNTIME_JSON: measured
# xrCreateInstance -51 (XR_ERROR_RUNTIME_UNAVAILABLE) on ue5-proof Dec 12,
# 2026. Register the simulator as the machine ActiveRuntime instead; the
# previous value is logged and restored at the end of this script.
$openxrKey = "HKLM:\SOFTWARE\Khronos\OpenXR\1"
$prevActiveRuntime = $null
try { $prevActiveRuntime = (Get-ItemProperty -Path $openxrKey -Name ActiveRuntime -ErrorAction Stop).ActiveRuntime } catch {}
Log "PREV_ACTIVE_RUNTIME $prevActiveRuntime"
New-Item -Path $openxrKey -Force | Out-Null
Set-ItemProperty -Path $openxrKey -Name ActiveRuntime -Value $runtimeJson
Log "ACTIVE_RUNTIME_SET $runtimeJson"

# 2. Khronos OpenXR SDK (headers + loader)
if (-not (Test-Path "$work\OpenXR-SDK")) {
  Log "Downloading OpenXR SDK..."
  Invoke-WebRequest -Uri "https://github.com/KhronosGroup/OpenXR-SDK/archive/refs/tags/release-1.0.34.zip" -OutFile "$work\openxr.zip"
  Expand-Archive "$work\openxr.zip" -DestinationPath $work -Force
  Rename-Item "$work\OpenXR-SDK-release-1.0.34" "$work\OpenXR-SDK"
}

# 3. Compile proof app (VS Build Tools on ue5-proof)
# Link fix measured Dec 12, 2026: default static CRT fails LNK2019 with 13
# unresolved advapi32/ucrt symbols from openxr_loader.lib; adding ucrt.lib
# then fails LNK2005 (static/dynamic CRT clash). /MD + advapi32.lib links.
$vcvars = Get-ChildItem "C:\Program Files (x86)\Microsoft Visual Studio" -Recurse -Filter vcvars64.bat -ErrorAction SilentlyContinue | Select-Object -First 1
Log "VCVARS $($vcvars.FullName)"
$srcName = if ($GraphicsApi -eq "Vulkan") { "ppe_openxr_proof_vulkan.cpp" } else { "ppe_openxr_proof.cpp" }
Copy-Item "$PSScriptRoot\$srcName" "$work\" -Force -ErrorAction SilentlyContinue
$extraInc = ""; $extraLib = ""
if ($GraphicsApi -eq "Vulkan") {
  # Vulkan path (Dec 12, 2026): D3D11/WARP crashed inside the simulator at
  # xrWaitSwapchainImage; Meta renders Direct3D through a Vulkan compositor,
  # so speak Vulkan natively. Needs Vulkan headers + vulkan-1 import lib;
  # a CPU Vulkan ICD (SwiftShader/lavapipe) provides software rendering.
  if (-not (Test-Path "$work\Vulkan-Headers")) {
    Invoke-WebRequest -Uri "https://github.com/KhronosGroup/Vulkan-Headers/archive/refs/tags/v1.3.280.zip" -OutFile "$work\vkheaders.zip"
    Expand-Archive "$work\vkheaders.zip" -DestinationPath $work -Force
    Rename-Item "$work\Vulkan-Headers-1.3.280" "$work\Vulkan-Headers"
  }
  $extraInc = "/I `"$work\Vulkan-Headers\include`""
  if (-not (Test-Path "$work\vulkan-1.lib")) {
    # Generate the import library from the system vulkan-1.dll exports.
    cmd /c "`"$($vcvars.FullName)`" && dumpbin /exports C:\Windows\System32\vulkan-1.dll > `"$work\vkexports.txt`""
    $names = Select-String -Path "$work\vkexports.txt" -Pattern '^\s+\d+\s+[0-9A-F]+\s+[0-9A-F]+\s+(vk\w+)' | ForEach-Object { $_.Matches[0].Groups[1].Value }
    @("LIBRARY vulkan-1", "EXPORTS") + $names | Set-Content "$work\vulkan-1.def"
    cmd /c "`"$($vcvars.FullName)`" && lib /def:`"$work\vulkan-1.def`" /machine:x64 /out:`"$work\vulkan-1.lib`""
  }
  $extraLib = "`"$work\vulkan-1.lib`""
  Log "VULKAN_ICD_HINT set VK_ICD_FILENAMES to a SwiftShader/lavapipe ICD json for CPU rendering if no GPU ICD is registered"
}
# No stale exe: delete any previous build first, and abort on build
# failure instead of running whatever binary an earlier run left behind
# (a failed Vulkan compile previously fell through to the old D3D11 exe).
Remove-Item "$work\ppe_openxr_proof.exe" -Force -ErrorAction SilentlyContinue
if (-not $vcvars) {
  Log "BUILD_FAILED vcvars64.bat not found"
  Restore-ActiveRuntime
  exit 1
}
if (-not (Test-Path "$work\OpenXR-SDK\build\src\loader\Release\openxr_loader.lib")) {
  Log "Loader not prebuilt; building OpenXR loader with CMake..."
  cmake -S "$work\OpenXR-SDK" -B "$work\OpenXR-SDK\build" -A x64 2>&1 | Tee-Object -FilePath $log -Append
  $cmakeExit = $LASTEXITCODE
  if ($cmakeExit -eq 0) {
    cmake --build "$work\OpenXR-SDK\build" --config Release --target openxr_loader 2>&1 | Tee-Object -FilePath $log -Append
    $cmakeExit = $LASTEXITCODE
  }
  if ($cmakeExit -ne 0 -or -not (Test-Path "$work\OpenXR-SDK\build\src\loader\Release\openxr_loader.lib")) {
    Log "BUILD_FAILED OpenXR loader build exit $cmakeExit"
    Restore-ActiveRuntime
    exit 1
  }
}
cmd /c "`"$($vcvars.FullName)`" && cl /MD /EHsc /O2 /I `"$work\OpenXR-SDK\include`" $extraInc `"$work\$srcName`" /link /LIBPATH:`"$work\OpenXR-SDK\build\src\loader\Release`" openxr_loader.lib advapi32.lib $extraLib /OUT:`"$work\ppe_openxr_proof.exe`"" 2>&1 | Tee-Object -FilePath $log -Append
$buildExit = $LASTEXITCODE
Log "BUILD_EXIT $buildExit EXE_EXISTS $(Test-Path "$work\ppe_openxr_proof.exe")"
if ($buildExit -ne 0 -or -not (Test-Path "$work\ppe_openxr_proof.exe")) {
  Log "BUILD_FAILED $srcName compile exit $buildExit; not running any stale exe"
  Restore-ActiveRuntime
  exit 1
}
Copy-Item "$work\OpenXR-SDK\build\src\loader\Release\openxr_loader.dll" $work -Force -ErrorAction SilentlyContinue

# 4. Record desktop + run proof against Meta XR Simulator runtime
$ffmpeg = (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source
if ($ffmpeg) {
  $rec = Start-Process $ffmpeg -ArgumentList "-y -f gdigrab -framerate 15 -i desktop -t 90 -c:v libx264 -pix_fmt yuv420p `"$work\meta-xr-simulator-proof.mp4`"" -PassThru -WindowStyle Hidden
  Log "RECORDING_PID $($rec.Id)"
}
Start-Sleep 2
& "$work\ppe_openxr_proof.exe" 2>&1 | Tee-Object -FilePath $log -Append
Log "PROOF_EXIT $LASTEXITCODE"
Start-Sleep 3
if ($rec) { Stop-Process -Id $rec.Id -Force -ErrorAction SilentlyContinue }

# 5. Azure credit cost accounting: Standard_D4s_v4 $0.1920/hr portal rate
$end = Get-Date; $hours = ($end - $start).TotalHours
$cost = [math]::Round($hours * 0.1920, 4)
$summary = [ordered]@{
  format = "ppe-meta-xr-simulator-proof/1"; host = $env:COMPUTERNAME
  vm = "ue5-proof Standard_D4s_v4 Windows 11 (no GPU)"; graphicsApi = $GraphicsApi
  startedUtc = $start.ToUniversalTime().ToString('o'); endedUtc = $end.ToUniversalTime().ToString('o')
  runtimeJson = $runtimeJson; proofExit = $LASTEXITCODE
  azureRatePerHourUsd = 0.1920; runHours = [math]::Round($hours,4)
  azureCreditCostUsd = $cost
  creditNote = "Drawn from trial credit $78.24 expiring Dec 22, 2026; no pay-as-you-go. Deallocate VM after run to stop compute charges; disk/IP charges continue while allocated resources exist."
}
$summary | ConvertTo-Json | Tee-Object -FilePath "$work\meta-xr-simulator-proof.json"
Log "COST_USD $cost HOURS $hours"
# Restore the machine ActiveRuntime to its pre-run value.
Restore-ActiveRuntime
Log "DONE $($end.ToString('o')) - deallocate ue5-proof now"
