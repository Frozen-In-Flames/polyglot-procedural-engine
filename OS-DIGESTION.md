# Operating-system digestion for Polyglot Procedural

Date: 2026-12-12. Same rule as game-engine integration: **use where
legally permitted, learn capability where proprietary, rebuild our own
methods where copying is not licensed.** Every row states the benefit
to Polyglot Procedural and the feature the owner can expect. This is an
engineering classification, not legal advice; component licenses control.

## Classification

| OS / layer | Legal route | Learn / rebuild | Benefit to PPE | Expected feature |
|---|---|---|---|---|
| **AOSP / Android userspace** | Use: Apache-2.0 preferred, per-component exceptions | Horizon OS specifics, no GMS assumption | Quest, Android XR, phones share one APK/web core | Android/Quest flavor, manifest export, media/input APIs |
| **Linux kernel** | Use only under GPLv2; do not copy into Apache PPE | Scheduling, drivers, input, graphics stack concepts | Performance model, device abstraction discipline | Frame-budget telemetry, input normalization, no kernel dependency |
| **Meta Horizon OS** | Proprietary: target public APIs, do not copy OS/UI/SDK binaries | Compositor, passthrough, anchors, hand/controller model | Largest standalone XR target already owned by owner | WebXR in Quest Browser, OpenXR shell, simulator profiles |
| **Darwin / XNU open components** | Use components under APSL/BSD/MIT terms as published | Kernel/user-space split, I/O Kit concepts | Portable native core discipline | Clean platform provider seam, Swift provider |
| **iOS / iPadOS** | Proprietary: use Apple SDKs/APIs under developer terms | Touch, sensors, Metal, ARKit capability model | Owner phone is a creation/proof surface | PWA/mobile editor, camera capture to inverse rendering |
| **visionOS** | Proprietary: use Apple SDKs/APIs under developer terms | Spatial windows, gaze+pinch, RealityKit concepts | Premium spatial target, Swift already in PPE | visionOS provider, gaze/pinch input mapping, spatial panels |
| **macOS** | Proprietary OS; Darwin components open as above | Window management, Metal, developer tooling | Build/proof host, simulator host | Desktop editor, XR simulator workflow |
| **Windows** | Proprietary: use Win32/DirectX/OpenXR APIs under Microsoft terms | DirectX, WDDM, PC-VR Link model | Azure GPU VM and PC-VR host | Windows OpenXR shell, Azure simulator/remote render route |
| **SteamOS / Arch Linux base** | Use Linux/Arch components under their licenses; Steam client proprietary | Gamescope, Proton, handheld performance profiles | Handheld/console-like target, Linux proof | Linux build profile, controller-first guided mode, frame caps |
| **ChromeOS** | Chromium OS components open under BSD/Apache etc.; Google services proprietary | Web-first apps, Android container, verified boot | Browser engine distribution | PWA install, offline playable bundle |
| **FreeBSD / OpenBSD / NetBSD** | Use under BSD licenses | Clean subsystem boundaries, security model | Small auditable native runtime ideas | Deterministic core, sandbox/script capability model |
| **Fuchsia / Zircon** | Use under BSD/Apache/MIT component terms | Capability security, component framework | Safer user voice/script uploads | Capability-scoped plugins, consent metadata |
| **Tizen / webOS** | Mixed: Linux/open components plus proprietary platform layers | TV/embedded web apps | Living-room display target | TV template, remote input scheme |
| **HarmonyOS / OpenHarmony** | OpenHarmony components under Apache-2.0; Huawei services proprietary | Distributed device model, super-app modules | Cross-device worlds and mini-program pattern | Vendor-module shell pattern already shipped separately |
| **RTOS: Zephyr, FreeRTOS** | Zephyr Apache-2.0; FreeRTOS MIT | Deterministic scheduling, tiny footprint | Drone/embedded companion, sensor rigs | Fixed-timestep simulation, telemetry packets |
| **Plan 9 / Inferno** | Use under MIT/LPL terms as applicable | Everything-is-a-file, namespaces | Elegant asset-free world addressing | Seed/parameter world URLs, virtual file scene graph |
| **Haiku** | MIT | Responsive desktop, kits | Editor UX ideas | Fast inspector/timeline interactions |

## What this changes in PPE now (v3.13.0)

- Quest/Horizon: profile, telemetry, controller/hand normalization,
  WebXR session features, OpenXR manifest, Android manifest, Azure
  credit/quota route guard. Expected: headset-ready demo and native
  shell contract, honest hardware-proof boundary.
- Unified editor core: selection, gizmo transform with snapping,
  inspector, timeline keyframes, undo/redo, project export. Expected:
  one project surface instead of scattered demos.
- Gameplay/dialogue: inventory, combat/health, quest dependencies,
  dialogue choices gated by items, viseme lip-sync timeline. Expected:
  guided templates finish a game loop, characters speak with mouths.
- WebRTC transport: signaling encode/decode, data-channel lockstep,
  queue until open. Expected: two browsers/headsets play one seed.
- Physics depth: cloth, ragdoll chain, vehicle, destructible voxels.
  Expected: worlds react, not just render.

## Rebuild-ourselves list (proprietary capability, own method)

- Horizon compositor/passthrough/scene understanding: use APIs; own
  inverse rendering and BSP recovery supply scene structure.
- visionOS gaze/pinch and spatial personas: map to PPE input rig and
  voice/character system; no Apple code copied.
- Windows DirectX/Link streaming: OpenXR/WebXR portability plus Azure
  remote compute; no Microsoft streaming stack copied.
- SteamOS Gamescope/Proton: Linux frame-cap/controller profiles in
  PPE; no Steam client dependency.
- Unity/Unreal-class editor and gameplay: guided order plus editor
  core above, original implementation.

## Sources

Primary platform sources are listed in QUEST2.md. AOSP licensing:
https://source.android.com/docs/setup/contribute/licenses?authuser=7
Meta Horizon OS AOSP basis:
https://developers.meta.com/vr/documentation/android-apps/features-overview/
Meta platforms/OpenXR/Web:
https://developers.meta.com/vr/discover/platforms/
