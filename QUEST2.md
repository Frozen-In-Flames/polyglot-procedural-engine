# Quest 2, Horizon OS, Azure: what PPE can legally use and what to expect

Date: 2026-12-12. Original PPE code and documentation. No Meta code,
assets, or trademarks are copied; names identify compatibility targets.

## Short answer

Quest 2 does not run a fully open-source operating system. Meta Horizon
OS is proprietary Meta software built on the Android Open Source Project
(AOSP), with a modified Linux kernel and open-source components under
their own licenses. The benefit to Polyglot Procedural is therefore not
"take the OS." The benefit is a legal, high-value target surface:

1. **WebXR in Quest Browser today**: immersive VR/AR, controllers, hand
   tracking where granted, passthrough/anchors/plane detection in AR.
   Expected feature: open the PPE demo in headset, enter VR, measured
   frame budget and input snapshots.
2. **OpenXR native path**: portable C/C++ runtime API with Meta
   extensions. Expected feature: native shell using the PPE OpenXR
   manifest, action sets for move/turn/trigger/squeeze/aim/haptics.
3. **Android/AOSP path**: APK packaging, Android APIs, Horizon manifest
   declarations. Expected feature: installable Quest app flavor beside
   the web build, no Google Mobile Services assumption.
4. **Meta XR Simulator on a development machine**: API-level OpenXR
   runtime with Quest 2/3/3S profiles, simulated headset/controllers/
   hands and synthetic MR rooms. It ships no Horizon OS image and no
   Android layer, so it proves API behavior, not device performance.
5. **Meta VR Developer Hub (formerly Quest Developer Hub)** on Windows/
   macOS: device management, deploy, logs, casting, performance traces,
   store submission. It needs the physical headset for those features.
6. **Azure GPU VM**: can host the simulator or a PC-VR/OpenXR build on a
   Windows GPU VM (NVadsA10 v5 or NCasT4_v3 class) inside existing
   credits and quota. It cannot emulate a Quest 2, boot Horizon OS, or
   serve as a supported local Link/Air Link host for the physical
   headset, because Link expects a local Windows PC by USB or same
   Wi-Fi network. Azure is remote compute and CI, not a headset.

## Legal classification

| Layer | Route | Why | PPE feature expected |
|---|---|---|---|
| AOSP userspace | Use | Preferred license Apache-2.0, exceptions per component | Android shell, APK, media/input APIs |
| Linux kernel modifications | Use only under GPLv2 terms | Kernel license obligations travel with kernel code | No kernel code needed by PPE; avoid copying into Apache engine |
| Horizon OS proprietary services/UI/SDK binaries | Learn interface, do not copy | Meta proprietary software and SDK terms | Target WebXR/OpenXR/Android APIs, store requirements |
| OpenXR specification/runtime interfaces | Use | Khronos standard; runtime implementations keep own licenses | Portable native shell, simulator testing |
| WebXR specifications | Use | W3C/Immersive Web APIs in Quest Browser | In-headset demo without install |
| Meta XR Simulator / Developer Hub | Use as tools under Meta terms | Developer tools, not redistributable engine parts | Device-profile tests, deploy/log/cast workflow |
| Quest firmware/system images | Do not redistribute or emulate | Proprietary system software | Physical-device proof only |

## Implemented in PPE v3.13.0

- `src/quest/index.ts`: Quest 2 profile, 90 Hz frame-budget telemetry
  with p95/missed-frame verdict, controller deadzone/trigger/squeeze
  normalization, hand pinch detection from joints, WebXR session init
  with hand-tracking/bounded-floor/layers and AR hit-test/anchors/
  plane-detection, OpenXR manifest export, Horizon Android manifest
  snippet, Azure route planner that blocks over-credit/no-quota plans
  and states hard limits.
- `demo/quest.html`: engine running with editor timeline, cloth,
  lip-sync, telemetry, and Enter VR when the browser supports it.
- Remaining proof that only hardware can give: real Quest 2 session
  frame pacing, comfort, tracking, passthrough, controller/hand feel.

## Primary sources

- Meta, AOSP features on Horizon OS:
  https://developers.meta.com/vr/documentation/android-apps/features-overview/
- Meta, make an Android app compatible with Meta VR devices:
  https://developers.meta.com/vr/documentation/android-apps/port-an-existing-app/
- Meta, WebXR mixed reality support in Browser:
  https://developers.meta.com/vr/documentation/web/webxr-mixed-reality/
- Meta, platforms including Native/OpenXR and Web/PWAs:
  https://developers.meta.com/vr/discover/platforms/
- Meta, XR Simulator overview:
  https://developers.meta.com/horizon/llmstxt/documentation/unity/xrsim-intro.md
- Meta, Developer Hub getting started:
  https://developers.meta.com/vr/documentation/native/android/ts-mqdh-getting-started/
- Meta Quest third-party notices:
  https://www.meta.com/legal/quest/third-party-notices/18/
- AOSP licensing:
  https://source.android.com/docs/setup/contribute/licenses?authuser=7
- Meta Horizon Link/Air Link setup:
  https://www.meta.com/help/quest/509273027107091/
- Meta Horizon Link PC requirements:
  https://www.meta.com/help/quest/140991407990979/
- Microsoft Azure NC GPU family:
  https://learn.microsoft.com/en-au/azure/virtual-machines/sizes/gpu-accelerated/nc-family
- Microsoft Azure Virtual Desktop GPU acceleration:
  https://learn.microsoft.com/ar-sa/azure/virtual-desktop/graphics-enable-gpu-acceleration
