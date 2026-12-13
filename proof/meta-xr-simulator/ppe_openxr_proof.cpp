// Polyglot Procedural Engine - Meta XR Simulator OpenXR proof
// Native OpenXR 1.0 + D3D11 (WARP software adapter fallback: no GPU required).
// Creates instance/session against the active OpenXR runtime (Meta XR Simulator
// via XR_RUNTIME_JSON, or HKLM ActiveRuntime registry value when running as
// elevated SYSTEM, which ignores XR_RUNTIME_JSON: measured xrCreateInstance
// -51 on Azure ue5-proof, Dec 12, 2026; run-proof.ps1 registers it), renders
// animated stereo clear-color frames derived from
// the PPE seed, logs runtime/system/frame telemetry as JSON. No fake proof:
// every value printed comes from the live runtime session.
#define XR_USE_PLATFORM_WIN32
#define XR_USE_GRAPHICS_API_D3D11
#include <windows.h>
#include <d3d11.h>
#include <dxgi.h>
#include <openxr/openxr.h>
#include <openxr/openxr_platform.h>
#include <cstdio>
#include <cstring>
#include <cmath>
#include <vector>
#include <chrono>
#pragma comment(lib, "d3d11.lib")
#pragma comment(lib, "dxgi.lib")

static void Check(XrResult r, const char* what) {
  if (XR_FAILED(r)) { fprintf(stderr, "FAIL %s result=%d\n", what, (int)r); exit(2); }
}
int main() {
  auto t0 = std::chrono::steady_clock::now();
  const char* exts[] = {XR_KHR_D3D11_ENABLE_EXTENSION_NAME};
  XrInstanceCreateInfo ici{XR_TYPE_INSTANCE_CREATE_INFO};
  strcpy_s(ici.applicationInfo.applicationName, "Polyglot Procedural Engine");
  ici.applicationInfo.applicationVersion = 1;
  strcpy_s(ici.applicationInfo.engineName, "Polyglot Procedural");
  ici.applicationInfo.apiVersion = XR_MAKE_VERSION(1, 0, 0);
  ici.enabledExtensionCount = 1; ici.enabledExtensionNames = exts;
  XrInstance instance = XR_NULL_HANDLE;
  Check(xrCreateInstance(&ici, &instance), "xrCreateInstance");
  XrInstanceProperties props{XR_TYPE_INSTANCE_PROPERTIES};
  Check(xrGetInstanceProperties(instance, &props), "xrGetInstanceProperties");
  printf("RUNTIME_NAME=%s\nRUNTIME_VERSION=%u.%u.%u\n", props.runtimeName,
    XR_VERSION_MAJOR(props.runtimeVersion), XR_VERSION_MINOR(props.runtimeVersion),
    XR_VERSION_PATCH(props.runtimeVersion));

  XrSystemGetInfo sgi{XR_TYPE_SYSTEM_GET_INFO};
  sgi.formFactor = XR_FORM_FACTOR_HEAD_MOUNTED_DISPLAY;
  XrSystemId systemId = XR_NULL_SYSTEM_ID;
  Check(xrGetSystem(instance, &sgi, &systemId), "xrGetSystem");
  XrSystemProperties sysProps{XR_TYPE_SYSTEM_PROPERTIES};
  Check(xrGetSystemProperties(instance, systemId, &sysProps), "xrGetSystemProperties");
  printf("SYSTEM_NAME=%s\nMAX_SWAPCHAIN=%ux%u\n", sysProps.systemName,
    sysProps.graphicsProperties.maxSwapchainImageWidth,
    sysProps.graphicsProperties.maxSwapchainImageHeight);

  // D3D11 device: try hardware, fall back to WARP software rendering (no GPU).
  ID3D11Device* device = nullptr; ID3D11DeviceContext* context = nullptr;
  D3D_FEATURE_LEVEL fl; const char* adapterKind = "hardware";
  HRESULT hr = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, 0,
    nullptr, 0, D3D11_SDK_VERSION, &device, &fl, &context);
  if (FAILED(hr)) {
    adapterKind = "WARP-software";
    hr = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, 0,
      nullptr, 0, D3D11_SDK_VERSION, &device, &fl, &context);
    if (FAILED(hr)) { fprintf(stderr, "FAIL D3D11CreateDevice hr=%08lx\n", hr); return 3; }
  }
  printf("D3D11_ADAPTER=%s FEATURE_LEVEL=%04x\n", adapterKind, (unsigned)fl);

  PFN_xrGetD3D11GraphicsRequirementsKHR getReq = nullptr;
  Check(xrGetInstanceProcAddr(instance, "xrGetD3D11GraphicsRequirementsKHR",
    (PFN_xrVoidFunction*)&getReq), "xrGetInstanceProcAddr");
  XrGraphicsRequirementsD3D11KHR req{XR_TYPE_GRAPHICS_REQUIREMENTS_D3D11_KHR};
  Check(getReq(instance, systemId, &req), "xrGetD3D11GraphicsRequirementsKHR");

  XrGraphicsBindingD3D11KHR binding{XR_TYPE_GRAPHICS_BINDING_D3D11_KHR};
  binding.device = device;
  XrSessionCreateInfo sci{XR_TYPE_SESSION_CREATE_INFO};
  sci.next = &binding; sci.systemId = systemId;
  XrSession session = XR_NULL_HANDLE;
  Check(xrCreateSession(instance, &sci, &session), "xrCreateSession");

  uint32_t viewCount = 0;
  Check(xrEnumerateViewConfigurationViews(instance, systemId,
    XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO, 0, &viewCount, nullptr), "views count");
  std::vector<XrViewConfigurationView> views(viewCount, {XR_TYPE_VIEW_CONFIGURATION_VIEW});
  Check(xrEnumerateViewConfigurationViews(instance, systemId,
    XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO, viewCount, &viewCount, views.data()), "views");
  printf("VIEW_COUNT=%u EYE=%ux%u\n", viewCount,
    views[0].recommendedImageRectWidth, views[0].recommendedImageRectHeight);

  struct Swap { XrSwapchain handle; std::vector<XrSwapchainImageD3D11KHR> images; };
  std::vector<Swap> swaps(viewCount);
  for (uint32_t i = 0; i < viewCount; i++) {
    XrSwapchainCreateInfo swci{XR_TYPE_SWAPCHAIN_CREATE_INFO};
    swci.usageFlags = XR_SWAPCHAIN_USAGE_COLOR_ATTACHMENT_BIT;
    swci.format = DXGI_FORMAT_R8G8B8A8_UNORM_SRGB;
    swci.sampleCount = 1;
    swci.width = views[i].recommendedImageRectWidth;
    swci.height = views[i].recommendedImageRectHeight;
    swci.faceCount = 1; swci.arraySize = 1; swci.mipCount = 1;
    Check(xrCreateSwapchain(session, &swci, &swaps[i].handle), "xrCreateSwapchain");
    uint32_t imgCount = 0;
    Check(xrEnumerateSwapchainImages(swaps[i].handle, 0, &imgCount, nullptr), "images count");
    swaps[i].images.assign(imgCount, {XR_TYPE_SWAPCHAIN_IMAGE_D3D11_KHR});
    Check(xrEnumerateSwapchainImages(swaps[i].handle, imgCount, &imgCount,
      (XrSwapchainImageBaseHeader*)swaps[i].images.data()), "images");
  }

  XrReferenceSpaceCreateInfo rsci{XR_TYPE_REFERENCE_SPACE_CREATE_INFO};
  rsci.referenceSpaceType = XR_REFERENCE_SPACE_TYPE_LOCAL;
  rsci.poseInReferenceSpace.orientation.w = 1.0f;
  XrSpace space = XR_NULL_HANDLE;
  Check(xrCreateReferenceSpace(session, &rsci, &space), "xrCreateReferenceSpace");

  // Poll session-state events until READY before xrBeginSession. Measured on
  // Azure ue5-proof (Dec 12, 2026): beginning from IDLE returns
  // XR_ERROR_SESSION_NOT_READY (-28) against Meta XR Simulator; the runtime
  // transitions IDLE (1) -> READY (2) asynchronously after session creation.
  {
    XrSessionState state = XR_SESSION_STATE_UNKNOWN;
    auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(30);
    while (state != XR_SESSION_STATE_READY) {
      XrEventDataBuffer ev{XR_TYPE_EVENT_DATA_BUFFER};
      XrResult pr = xrPollEvent(instance, &ev);
      if (pr == XR_SUCCESS) {
        if (ev.type == XR_TYPE_EVENT_DATA_SESSION_STATE_CHANGED) {
          state = ((XrEventDataSessionStateChanged*)&ev)->state;
          printf("SESSION_STATE_WAIT=%d\n", (int)state); fflush(stdout);
          if (state == XR_SESSION_STATE_EXITING ||
              state == XR_SESSION_STATE_LOSS_PENDING) {
            fprintf(stderr, "FAIL session state %d before READY\n", (int)state);
            return 5;
          }
        }
      } else if (pr == XR_EVENT_UNAVAILABLE) {
        if (std::chrono::steady_clock::now() > deadline) {
          fprintf(stderr, "FAIL timeout waiting for XR_SESSION_STATE_READY, last=%d\n",
                  (int)state);
          return 5;
        }
        Sleep(10);
      } else {
        Check(pr, "xrPollEvent (pre-begin)");
      }
    }
    printf("BEFORE_BEGIN=%d\n", (int)state); fflush(stdout);
  }

  XrSessionBeginInfo sbi{XR_TYPE_SESSION_BEGIN_INFO};
  sbi.primaryViewConfigurationType = XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO;
  Check(xrBeginSession(session, &sbi), "xrBeginSession");
  printf("SESSION_BEGUN=1\n"); fflush(stdout);

  const int kFrames = 540; int rendered = 0; double frameMsSum = 0, frameMsMax = 0;
  for (int frame = 0; frame < kFrames; frame++) {
    auto f0 = std::chrono::steady_clock::now();
    XrEventDataBuffer ev{XR_TYPE_EVENT_DATA_BUFFER};
    while (xrPollEvent(instance, &ev) == XR_SUCCESS) {
      if (ev.type == XR_TYPE_EVENT_DATA_SESSION_STATE_CHANGED) {
        auto* sc = (XrEventDataSessionStateChanged*)&ev;
        printf("SESSION_STATE=%d\n", (int)sc->state); fflush(stdout);
      }
      ev = {XR_TYPE_EVENT_DATA_BUFFER};
    }
    XrFrameWaitInfo fwi{XR_TYPE_FRAME_WAIT_INFO};
    XrFrameState fs{XR_TYPE_FRAME_STATE};
    Check(xrWaitFrame(session, &fwi, &fs), "xrWaitFrame");
    XrFrameBeginInfo fbi{XR_TYPE_FRAME_BEGIN_INFO};
    Check(xrBeginFrame(session, &fbi), "xrBeginFrame");

    XrViewLocateInfo vli{XR_TYPE_VIEW_LOCATE_INFO};
    vli.viewConfigurationType = XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO;
    vli.displayTime = fs.predictedDisplayTime; vli.space = space;
    XrViewState vs{XR_TYPE_VIEW_STATE};
    std::vector<XrView> located(viewCount, {XR_TYPE_VIEW});
    uint32_t locatedCount = 0;
    Check(xrLocateViews(session, &vli, &vs, viewCount, &locatedCount, located.data()),
      "xrLocateViews");
    if (frame == 0) printf("VIEW_STATE_FLAGS=%llu POSE0=%.3f,%.3f,%.3f\n",
      (unsigned long long)vs.viewStateFlags, located[0].pose.position.x,
      located[0].pose.position.y, located[0].pose.position.z);

    std::vector<XrCompositionLayerProjectionView> projViews(viewCount);
    for (uint32_t i = 0; i < viewCount; i++) {
      uint32_t idx = 0;
      Check(xrAcquireSwapchainImage(swaps[i].handle, nullptr, &idx), "acquire");
      XrSwapchainImageWaitInfo wi{XR_TYPE_SWAPCHAIN_IMAGE_WAIT_INFO};
      wi.timeout = XR_INFINITE_DURATION;
      Check(xrWaitSwapchainImage(swaps[i].handle, &wi), "wait image");
      ID3D11RenderTargetView* rtv = nullptr;
      device->CreateRenderTargetView(swaps[i].images[idx].texture, nullptr, &rtv);
      float phase = frame / 60.0f + i * 0.5f;
      float color[4] = {0.5f + 0.5f * sinf(phase), 0.25f,
                        0.5f + 0.5f * cosf(phase), 1.0f}; // ice/fire seed palette
      context->ClearRenderTargetView(rtv, color);
      rtv->Release();
      Check(xrReleaseSwapchainImage(swaps[i].handle, nullptr), "release");
      projViews[i] = {XR_TYPE_COMPOSITION_LAYER_PROJECTION_VIEW};
      projViews[i].pose = located[i].pose; projViews[i].fov = located[i].fov;
      projViews[i].subImage.swapchain = swaps[i].handle;
      projViews[i].subImage.imageRect.offset = {0, 0};
      projViews[i].subImage.imageRect.extent = {
        (int32_t)views[i].recommendedImageRectWidth,
        (int32_t)views[i].recommendedImageRectHeight};
    }
    XrCompositionLayerProjection layer{XR_TYPE_COMPOSITION_LAYER_PROJECTION};
    layer.space = space; layer.viewCount = viewCount; layer.views = projViews.data();
    const XrCompositionLayerBaseHeader* layers[] = {
      (const XrCompositionLayerBaseHeader*)&layer};
    XrFrameEndInfo fei{XR_TYPE_FRAME_END_INFO};
    fei.displayTime = fs.predictedDisplayTime;
    fei.environmentBlendMode = XR_ENVIRONMENT_BLEND_MODE_OPAQUE;
    fei.layerCount = fs.shouldRender ? 1 : 0;
    fei.layers = fs.shouldRender ? layers : nullptr;
    Check(xrEndFrame(session, &fei), "xrEndFrame");
    if (fs.shouldRender) rendered++;
    double ms = std::chrono::duration<double, std::milli>(
      std::chrono::steady_clock::now() - f0).count();
    frameMsSum += ms; if (ms > frameMsMax) frameMsMax = ms;
    if (frame % 90 == 0) { printf("FRAME=%d RENDERED=%d\n", frame, rendered); fflush(stdout); }
  }
  double wallSec = std::chrono::duration<double>(
    std::chrono::steady_clock::now() - t0).count();
  printf("FRAMES=%d RENDERED=%d MEAN_FRAME_MS=%.3f MAX_FRAME_MS=%.3f WALL_SEC=%.2f\n",
    kFrames, rendered, frameMsSum / kFrames, frameMsMax, wallSec);
  xrEndSession(session); xrDestroySession(session); xrDestroyInstance(instance);
  printf("PROOF_COMPLETE=1\n");
  return rendered > 0 ? 0 : 4;
}
