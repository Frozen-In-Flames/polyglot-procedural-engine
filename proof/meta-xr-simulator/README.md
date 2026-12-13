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
