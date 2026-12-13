# Meta XR Simulator actual proof route (Dec 12, 2026)

Facts: Azure GPU quota 0 on trial, credit $78.24 expires Dec 22, 2026, no
pay-as-you-go. Existing Windows VM ue5-proof, Standard_D4s_v4, West US 3,
Windows 11 Pro, resource group unreal-proof-rg, portal rate $0.1920/hr.
Direct SSH from this sandbox is proxy-blocked, and there is no Azure CLI
auth here, so execution needs the parent agent's Azure portal / RDP browser
session. Nothing here is faked: no simulator run is claimed until the log
shows RUNTIME_NAME from Meta XR Simulator and PROOF_COMPLETE=1.

## Run on ue5-proof
1. Azure portal: confirm ue5-proof Running (start if deallocated; credit only).
2. Clone the repository on the VM:
   `git clone https://github.com/Frozen-In-Flames/polyglot-procedural-engine.git C:\polyglot-procedural-engine`
3. Elevated PowerShell: `powershell -ExecutionPolicy Bypass -File C:\polyglot-procedural-engine\proof\meta-xr-simulator\run-proof.ps1`
4. Script downloads Meta XR Simulator 65.0.0 package and Khronos OpenXR SDK,
   compiles ppe_openxr_proof.cpp (native OpenXR 1.0 + D3D11, WARP software
   adapter when no GPU), sets XR_RUNTIME_JSON to meta_openxr_simulator.json,
   records desktop with ffmpeg gdigrab, runs 540 stereo frames, writes
   proof-log.txt, meta-xr-simulator-proof.json, meta-xr-simulator-proof.mp4.
5. If simulator refuses without GPU, exact error stays in log and video;
   then run the same exe with the OpenXR runtime available on the VM and
   record that evidence instead. Do not relabel it as simulator proof.
6. Azure portal: Stop (deallocate) ue5-proof immediately after; verify
   Stopped (deallocated) so compute credit burn ends.

## Measured run Dec 12, 2026 (Azure ue5-proof) and exact blocker

Fixes proven on the VM and now upstream in this package:

- Link: default static CRT fails LNK2019 (13 unresolved advapi32/ucrt
  symbols from openxr_loader.lib); adding ucrt.lib fails LNK2005.
  `cl /MD` + `advapi32.lib` links clean.
- Runtime discovery: elevated SYSTEM (Azure Run Command) ignores
  XR_RUNTIME_JSON, xrCreateInstance returns -51. Registering
  HKLM\SOFTWARE\Khronos\OpenXR\1 ActiveRuntime to
  meta_openxr_simulator.json works; run-proof.ps1 does this and restores
  the previous value after.
- Session begin: xrBeginSession from IDLE returns -28
  (XR_ERROR_SESSION_NOT_READY). The proof now polls session-state events
  until READY (measured IDLE 1 -> READY 2) before beginning.

With those fixes the log reached RUNTIME_NAME=Meta XR Simulator, D3D11
WARP (Microsoft Basic Render Driver, no GPU), session READY. Exact
remaining blocker: inside the simulator runtime, CreateSwapChainForHwnd
failed with 0x887A0022 and the proof crashed with access violation
(exit -1073741819), no PROOF_COMPLETE, no video. Same crash in session 0
and in a PsExec console session with no logged-on user (qwinsta: services
session 0, console session 1 connected, no user). The simulator needs a
real interactive desktop session (logged-on user) to create its swapchain
window; WARP software rendering alone is not the blocker, the missing
desktop is. Next step: run run-proof.ps1 inside a logged-on desktop
session (RDP or autologon scheduled task), then deallocate.

## Credit cost accounting
Rate $0.1920/hr. Script measures wall time and writes azureCreditCostUsd.
Expected: install+compile+run 15-40 min = $0.048-$0.128 of trial credit.
Disk/IP charges continue while resources exist; compute stops on deallocate.

## Simulator requirements (Meta docs, verified Dec 12, 2026)
Standalone Meta XR Simulator is an OpenXR runtime (no OS image, no Android
layer), Windows 10+ 64-bit, apps request OpenXR 1.0-1.1, graphics Vulkan or
D3D11/D3D12 on Windows (no OpenGL). Device profiles include Quest 2 and
Quest 3 (default). Activation via XR_RUNTIME_JSON or registry ActiveRuntime.
Sources: developers.meta.com/vr/documentation/unity/xrsim-getting-started,
developers.meta.com/vr/documentation/native/xrsim-getting-started-1.0.

## Final Azure run Dec 12, 2026 (interactive desktop) and route switch

The logged-on desktop route was executed (temporary local admin,
autologon scheduled task, ffmpeg recording). It reached
RUNTIME_NAME=Meta XR Simulator, session READY then BEGUN, frame steps
through xrWaitSwapchainImage, then the same access-violation crash on
WARP software rendering. No PROOF_COMPLETE, no completed stereo frames.
Elapsed about 91 minutes at $0.1920/hr, about $0.29 of trial credit.
VM deallocated, temporary account/autologon removed, cleanup verified.
Azure GPU quota is 0 on the trial, so a GPU VM cannot be provisioned
within credit. Alternatives ranked in ../gpu-route-alternatives/README.md;
chosen next: Vulkan variant (ppe_openxr_proof_vulkan.cpp,
run-proof.ps1 -GraphicsApi Vulkan) plus the recorded Quest WebXR
surface proof in that folder.

## Vulkan run Dec 12-13, 2026 (Azure ue5-proof) and measured failure

Second Azure session: VM started Dec 12, 23:14 CST, deallocated and
verified Stopped (deallocated) Dec 13, 00:53 CST. About 100 minutes at
$0.1920/hr, about **$0.32** of trial credit; portal credit $78.24
remaining at start, $77.70 after (billing lags, includes disk/other
resources). No pay-as-you-go upgrade. No PROOF_COMPLETE, no new video.

Measured sequence, in order:

1. Commit 431fd0f (windows.h before openxr_platform.h) still failed to
   compile on the VM: C2061 `IUnknown` undeclared at
   openxr_platform.h:512-513, because WIN32_LEAN_AND_MEAN windows.h does
   not declare COM interfaces. The runner correctly aborted on build
   failure with no stale exe executed (the earlier stale-exe run at
   05:33 UTC, which crashed in the D3D11 path, is what that guard now
   prevents). Fix proven on the VM and now upstream in
   ppe_openxr_proof_vulkan.cpp: `#include <objbase.h>` and
   `#include <unknwn.h>` after openxr.h, before openxr_platform.h.
   After that, BUILD_EXIT=0.
2. First Vulkan execution failed at vkCreateInstance, vk=-9
   (VK_ERROR_INCOMPATIBLE_DRIVER): no Vulkan ICD exists on the VM.
3. Mesa lavapipe 26.3.1 (CPU Vulkan) was installed and registered in
   HKLM\SOFTWARE\Khronos\Vulkan\Drivers, because the Vulkan loader
   ignores VK_ICD_FILENAMES for elevated processes. That got past
   vkCreateInstance; the simulator's RenderingVulkan layer then reported
   it failed to find a suitable device, and
   xrGetVulkanGraphicsDeviceKHR returned -2. The simulator rejects the
   lavapipe CPU device. No stereo frames, no recording: ffmpeg gdigrab
   in console session 1 as SYSTEM with no logged-on user produced no mp4.
4. One SwiftShader ICD attempt was started; its Azure Run Command was
   still queued/running after about 48 minutes, Azure throttled polling,
   and deallocation interrupted it. Outcome unknown; partial artifacts
   remain on the VM disk. Not counted as evidence either way.

Conclusion: both software-rendering paths on this GPU-less Azure VM are
now measured failures, D3D11/WARP (crash at first swapchain image) and
Vulkan/lavapipe (simulator rejects the CPU device). The blocker is the
trial GPU quota wall, not Polyglot code: the proof compiles, loads the
simulator runtime, and fails inside simulator device selection. Next
routes, ranked in ../gpu-route-alternatives/README.md: AWS G4dn Windows
with a real T4 GPU (quota and credit check first), then Meta IWER
emulated Quest WebXR session in browser. Azure Vulkan is exhausted; do
not repeat it.
