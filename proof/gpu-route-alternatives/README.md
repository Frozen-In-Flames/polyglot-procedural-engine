# Meta XR Simulator GPU route alternatives (Dec 12, 2026)

## How far Azure got, and why switch

Measured on Azure `ue5-proof` (Standard_D4s_v4, Windows 11, West US 3, no
discrete GPU), Dec 12, 2026, about 91 minutes at $0.1920/hr, about **$0.29**
of trial credit ($78.24 remaining at start, expires Dec 22, 2026; no
pay-as-you-go upgrade). VM deallocated after, temporary account and
autologon removed, cleanup verified.

Progress, in order, all from the live runtime log:

1. Azure GPU quota is **0 of 0** for NVadsA10v5 and other GPU families on
   the trial subscription, all regions checked; request adjustment
   disabled. The intended GPU size (Standard_NV6ads_A10_v5, $0.4540/hr,
   about $0.91 for two hours) cannot be provisioned within credit.
2. Fallback non-GPU VM: cloned the proof package, installed CMake and VS
   build tools, fixed link (`/MD` + `advapi32.lib`), runtime discovery
   (HKLM ActiveRuntime, because elevated SYSTEM ignores
   `XR_RUNTIME_JSON`, measured -51), and session begin (poll to READY,
   measured -28 from IDLE).
3. Final interactive-desktop run reached `RUNTIME_NAME=Meta XR Simulator`,
   session states IDLE (1) to READY (2), `SESSION_BEGUN=1`, then frame
   steps `xrWaitFrame`, `xrBeginFrame`, `xrLocateViews`,
   `xrAcquireSwapchainImage`, `xrWaitSwapchainImage`, then an access
   violation crash. No `PROOF_COMPLETE`, no completed stereo frames.
   Adapter was Microsoft Basic Render Driver (WARP software rendering),
   eye 1680x1760. The same crash persisted across desktop session,
   config directories, UNORM format, sampled usage, 1024x1024 swapchains,
   and BGRA support.

Why switch: the blocker is not Polyglot code and not session handling.
It is a trial quota wall (GPU quota 0) plus a simulator crash on the
D3D11/WARP software path. Repeating the same Azure route spends credit
for the same crash. The routes below either supply a real GPU, remove
the D3D11/WARP compositor path, or prove the Quest surface another
honest way.

## Ranked alternatives (cost, legality, proof value)

| Rank | Route | Cost | Legal / enrollment | Proof value |
|---|---|---|---|---|
| 1 | **Vulkan path on existing Azure VM** (`run-proof.ps1 -GraphicsApi Vulkan`, new `ppe_openxr_proof_vulkan.cpp`) | About $0.19/hr credit, already authorized | Same account, no new enrollment; Khronos headers, Meta simulator under Meta terms | Directly attacks the measured crash: Meta documents Direct3D rendering through a Vulkan compositor, so native Vulkan plus a CPU ICD (SwiftShader/lavapipe) keeps software rendering in one API. Syntax-checked against Khronos headers Dec 12, 2026; Windows run still required. |
| 2 | **Quest WebXR surface proof** (recorded, this folder) | $0 | No account, no enrollment | Recorded engine running: `quest-webxr-proof.mp4`, 92 screencast frames over 8.1 s, status p95 2.40 ms against 11.11 ms budget, within-budget. Honest scope: WebXR-ready demo surface and telemetry in desktop Chromium. Not simulator, not headset. Meta's Immersive Web Emulator / IWER (MIT) is the next step for an emulated Quest WebXR session in browser. |
| 3 | **AWS existing account, G4dn Windows** | g4dn.xlarge Windows about $0.71/hr list (us-east-1) plus storage; about $1.42 for two hours, inside the $119.13 credit recorded Dec 6, 2026 if still valid | Existing authorized account only; no new identity. GPU vCPU quota commonly starts at 0 and needs a Service Quotas increase approval | Real NVIDIA T4 GPU, the cleanest simulator host. Blocked only by quota approval and confirming credit balance in console. |
| 4 | **GCP existing account, N1 + T4 Virtual Workstation** | T4 Virtual Workstation $0.55/GPU-hr plus VM and Windows licensing | Existing authorized account only. Free-trial billing cannot add GPUs or request quota; paid billing upgrade required, which is an owner decision | Real GPU, but the trial wall is the same class as Azure. Only worth it if the account is already paid with quota. |
| 5 | Free GPU trials (Colab, Kaggle, Lightning, etc.) | $0 | New enrollment/marketing identity cost; Linux notebook surfaces | Wrong shape: no Windows desktop, no Meta XR Simulator host. Rejected for this proof. |
| 6 | Azure pay-as-you-go upgrade + GPU quota request | $0.4540/hr GPU VM after upgrade, charges beyond credit possible | Owner decision, changes billing identity | Works in principle, contradicts the no-pay-as-you-go rule. Last resort, his word only. |

## Chosen route

Rank 1 plus Rank 2, in that order of proof strength: the Vulkan variant
is built and syntax-proven, ready for the next Azure VM run inside
existing credit (about $0.29 per 91-minute attempt at the D4s_v4 rate,
less if the run is shorter); the WebXR surface proof is already recorded
in this folder at $0. AWS G4dn (Rank 3) is the strongest real-GPU route
if its quota and credit check out in console; that check needs the
parent agent's browser session, as does any Azure VM re-run.

## Files

- `quest-webxr-proof.mp4` / `quest-webxr-proof.json`: recorded WebXR
  surface proof and telemetry.
- `record-webxr-proof.mjs`: reproducible recorder (built demo + headless
  Chromium CDP screencast).
- `../meta-xr-simulator/ppe_openxr_proof_vulkan.cpp`: Vulkan OpenXR proof
  variant, CPU-device aware, same 540-frame contract.
- `../meta-xr-simulator/run-proof.ps1 -GraphicsApi Vulkan`: Windows
  runner for the Vulkan variant, including Vulkan header download and
  import-library generation from the system `vulkan-1.dll`.

## Update Dec 13, 2026: Rank 1 (Azure Vulkan) measured and exhausted

The Vulkan route ran Dec 12-13, 2026 on ue5-proof: about 100 minutes,
about $0.32 of trial credit ($78.24 to $77.70 remaining), VM deallocated
and verified. Result: compile fixed (objbase.h/unknwn.h for IUnknown,
now upstream), then vkCreateInstance vk=-9 with no ICD, then Mesa
lavapipe 26.3.1 registered in HKLM got past instance creation and the
simulator rejected the CPU device (xrGetVulkanGraphicsDeviceKHR -2,
"failed to find a suitable device"). A SwiftShader attempt was
interrupted by deallocation with outcome unknown. No PROOF_COMPLETE, no
new recording. Full record: ../meta-xr-simulator/README.md.

Revised ranking after this measurement:

1. **AWS G4dn Windows (real T4)** is now the top simulator route:
   about $0.71/hr, inside the recorded $119.13 credit if still valid;
   needs console credit check and GPU quota approval first.
2. **Meta IWER / Immersive Web Emulator (MIT)** emulated Quest WebXR
   session in browser, $0, building on the recorded WebXR surface proof
   already in this folder.
3. GCP T4 only if the account is already paid with quota; Azure
   pay-as-you-go remains last resort, owner word only. Azure
   D3D11/WARP and Vulkan/lavapipe are both measured failures on the
   GPU-less trial VM and are not to be repeated.
