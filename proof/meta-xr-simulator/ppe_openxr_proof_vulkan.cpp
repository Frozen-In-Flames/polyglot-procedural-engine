// Polyglot Procedural Engine - Meta XR Simulator OpenXR proof, Vulkan path.
// Why: measured Dec 12, 2026 on Azure ue5-proof (no GPU), the D3D11/WARP
// path reached RUNTIME_NAME=Meta XR Simulator, session READY/BEGUN, then
// crashed in the simulator at xrWaitSwapchainImage (access violation).
// Meta documents Direct3D rendering through a Vulkan compositor; this
// variant speaks Vulkan natively and prefers a CPU Vulkan device
// (SwiftShader / lavapipe) so software rendering stays in one API.
// Same proof contract: 540 stereo frames, runtime/session/frame telemetry,
// PROOF_COMPLETE=1 only after every frame is submitted and ended.
#ifdef _WIN32
// openxr_platform.h's Win32 section uses Windows types (LARGE_INTEGER,
// HANDLE), so windows.h must come before it (measured compile failure
// on ue5-proof, Dec 12, 2026).
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#define XR_USE_PLATFORM_WIN32
#endif
#define XR_USE_GRAPHICS_API_VULKAN
#include <vulkan/vulkan.h>
#include <openxr/openxr.h>
#ifdef _WIN32
// openxr_platform.h's D3D sections reference IUnknown; windows.h with
// WIN32_LEAN_AND_MEAN does not declare it. Measured compile failure on
// ue5-proof Dec 12-13, 2026 (C2061 IUnknown at openxr_platform.h:512);
// objbase.h/unknwn.h before openxr_platform.h fixed it, BUILD_EXIT=0.
#include <objbase.h>
#include <unknwn.h>
#endif
#include <openxr/openxr_platform.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <string>
#include <vector>
#include <chrono>

static void Check(XrResult r, const char* what) {
  if (XR_FAILED(r)) { fprintf(stderr, "FAIL %s result=%d\n", what, (int)r); exit(2); }
}
static void VkCheck(VkResult r, const char* what) {
  if (r != VK_SUCCESS) { fprintf(stderr, "FAIL %s vk=%d\n", what, (int)r); exit(3); }
}
static std::vector<const char*> SplitExt(const std::string& s) {
  std::vector<const char*> out; static std::string keep;
  keep = s; size_t pos = 0;
  while (pos < keep.size()) {
    size_t sp = keep.find(' ', pos);
    if (sp == std::string::npos) sp = keep.size();
    if (sp > pos) { keep[sp] = '\0'; out.push_back(keep.c_str() + pos); }
    pos = sp + 1;
  }
  return out;
}

int main() {
  auto t0 = std::chrono::steady_clock::now();
  const char* exts[] = {XR_KHR_VULKAN_ENABLE_EXTENSION_NAME};
  XrInstanceCreateInfo ici{XR_TYPE_INSTANCE_CREATE_INFO};
  snprintf(ici.applicationInfo.applicationName, XR_MAX_APPLICATION_NAME_SIZE, "Polyglot Procedural Engine");
  ici.applicationInfo.applicationVersion = 1;
  snprintf(ici.applicationInfo.engineName, XR_MAX_ENGINE_NAME_SIZE, "Polyglot Procedural");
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
  printf("SYSTEM_NAME=%s\n", sysProps.systemName);

  auto proc = [&](const char* name) {
    PFN_xrVoidFunction fn = nullptr;
    Check(xrGetInstanceProcAddr(instance, name, &fn), name);
    return fn;
  };
  auto getReq = (PFN_xrGetVulkanGraphicsRequirementsKHR)proc("xrGetVulkanGraphicsRequirementsKHR");
  XrGraphicsRequirementsVulkanKHR req{XR_TYPE_GRAPHICS_REQUIREMENTS_VULKAN_KHR};
  Check(getReq(instance, systemId, &req), "xrGetVulkanGraphicsRequirementsKHR");
  printf("VULKAN_REQ min=%u.%u max=%u.%u\n",
    XR_VERSION_MAJOR(req.minApiVersionSupported), XR_VERSION_MINOR(req.minApiVersionSupported),
    XR_VERSION_MAJOR(req.maxApiVersionSupported), XR_VERSION_MINOR(req.maxApiVersionSupported));

  auto getInstExt = (PFN_xrGetVulkanInstanceExtensionsKHR)proc("xrGetVulkanInstanceExtensionsKHR");
  auto getDevExt = (PFN_xrGetVulkanDeviceExtensionsKHR)proc("xrGetVulkanDeviceExtensionsKHR");
  auto getPhysDev = (PFN_xrGetVulkanGraphicsDeviceKHR)proc("xrGetVulkanGraphicsDeviceKHR");
  uint32_t len = 0;
  Check(getInstExt(instance, systemId, 0, &len, nullptr), "instance ext count");
  std::string instExtStr(len, '\0');
  // &str[0], not str.data(): the extension functions take char*, and
  // std::string::data() is const char* before C++17 (cl defaults older).
  Check(getInstExt(instance, systemId, len, &len, &instExtStr[0]), "instance ext");
  auto instExts = SplitExt(instExtStr.c_str());

  VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
  app.pApplicationName = "Polyglot Procedural Engine";
  app.apiVersion = VK_API_VERSION_1_1;
  VkInstanceCreateInfo vkIci{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
  vkIci.pApplicationInfo = &app;
  vkIci.enabledExtensionCount = (uint32_t)instExts.size();
  vkIci.ppEnabledExtensionNames = instExts.data();
  VkInstance vkInstance = VK_NULL_HANDLE;
  VkCheck(vkCreateInstance(&vkIci, nullptr, &vkInstance), "vkCreateInstance");

  // Prefer the runtime-selected physical device; log its type. CPU type is
  // the software route (SwiftShader/lavapipe) that needs no discrete GPU.
  VkPhysicalDevice phys = VK_NULL_HANDLE;
  Check(getPhysDev(instance, systemId, vkInstance, &phys), "xrGetVulkanGraphicsDeviceKHR");
  VkPhysicalDeviceProperties pdp{};
  vkGetPhysicalDeviceProperties(phys, &pdp);
  printf("VULKAN_DEVICE=%s TYPE=%d API=%u.%u\n", pdp.deviceName, (int)pdp.deviceType,
    VK_VERSION_MAJOR(pdp.apiVersion), VK_VERSION_MINOR(pdp.apiVersion));

  uint32_t qCount = 0;
  vkGetPhysicalDeviceQueueFamilyProperties(phys, &qCount, nullptr);
  std::vector<VkQueueFamilyProperties> qf(qCount);
  vkGetPhysicalDeviceQueueFamilyProperties(phys, &qCount, qf.data());
  uint32_t queueFamily = UINT32_MAX;
  for (uint32_t i = 0; i < qCount; i++)
    if (qf[i].queueFlags & VK_QUEUE_GRAPHICS_BIT) { queueFamily = i; break; }
  if (queueFamily == UINT32_MAX) { fprintf(stderr, "FAIL no graphics queue\n"); return 3; }

  len = 0;
  Check(getDevExt(instance, systemId, 0, &len, nullptr), "device ext count");
  std::string devExtStr(len, '\0');
  Check(getDevExt(instance, systemId, len, &len, &devExtStr[0]), "device ext");
  auto devExts = SplitExt(devExtStr.c_str());

  float prio = 1.0f;
  VkDeviceQueueCreateInfo qci{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
  qci.queueFamilyIndex = queueFamily; qci.queueCount = 1; qci.pQueuePriorities = &prio;
  VkDeviceCreateInfo dci{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
  dci.queueCreateInfoCount = 1; dci.pQueueCreateInfos = &qci;
  dci.enabledExtensionCount = (uint32_t)devExts.size();
  dci.ppEnabledExtensionNames = devExts.data();
  VkDevice device = VK_NULL_HANDLE;
  VkCheck(vkCreateDevice(phys, &dci, nullptr, &device), "vkCreateDevice");
  VkQueue queue = VK_NULL_HANDLE;
  vkGetDeviceQueue(device, queueFamily, 0, &queue);

  XrGraphicsBindingVulkanKHR binding{XR_TYPE_GRAPHICS_BINDING_VULKAN_KHR};
  binding.instance = vkInstance; binding.physicalDevice = phys;
  binding.device = device; binding.queueFamilyIndex = queueFamily; binding.queueIndex = 0;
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

  uint32_t fmtCount = 0;
  Check(xrEnumerateSwapchainFormats(session, 0, &fmtCount, nullptr), "formats count");
  std::vector<int64_t> formats(fmtCount);
  Check(xrEnumerateSwapchainFormats(session, fmtCount, &fmtCount, formats.data()), "formats");
  int64_t format = formats[0];
  for (int64_t f : formats)
    if (f == VK_FORMAT_R8G8B8A8_SRGB || f == VK_FORMAT_R8G8B8A8_UNORM) { format = f; break; }
  printf("SWAPCHAIN_FORMAT=%lld\n", (long long)format);

  struct Swap { XrSwapchain handle; std::vector<XrSwapchainImageVulkanKHR> images; };
  std::vector<Swap> swaps(viewCount);
  for (uint32_t i = 0; i < viewCount; i++) {
    XrSwapchainCreateInfo swci{XR_TYPE_SWAPCHAIN_CREATE_INFO};
    swci.usageFlags = XR_SWAPCHAIN_USAGE_COLOR_ATTACHMENT_BIT | XR_SWAPCHAIN_USAGE_TRANSFER_DST_BIT;
    swci.format = format; swci.sampleCount = 1;
    swci.width = views[i].recommendedImageRectWidth;
    swci.height = views[i].recommendedImageRectHeight;
    swci.faceCount = 1; swci.arraySize = 1; swci.mipCount = 1;
    Check(xrCreateSwapchain(session, &swci, &swaps[i].handle), "xrCreateSwapchain");
    uint32_t imgCount = 0;
    Check(xrEnumerateSwapchainImages(swaps[i].handle, 0, &imgCount, nullptr), "images count");
    swaps[i].images.assign(imgCount, {XR_TYPE_SWAPCHAIN_IMAGE_VULKAN_KHR});
    Check(xrEnumerateSwapchainImages(swaps[i].handle, imgCount, &imgCount,
      (XrSwapchainImageBaseHeader*)swaps[i].images.data()), "images");
  }

  XrReferenceSpaceCreateInfo rsci{XR_TYPE_REFERENCE_SPACE_CREATE_INFO};
  rsci.referenceSpaceType = XR_REFERENCE_SPACE_TYPE_LOCAL;
  rsci.poseInReferenceSpace.orientation.w = 1.0f;
  XrSpace space = XR_NULL_HANDLE;
  Check(xrCreateReferenceSpace(session, &rsci, &space), "xrCreateReferenceSpace");

  // Poll until READY before begin (measured -28 from IDLE, Dec 12, 2026).
  {
    XrSessionState state = XR_SESSION_STATE_UNKNOWN;
    auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(30);
    while (state != XR_SESSION_STATE_READY && std::chrono::steady_clock::now() < deadline) {
      XrEventDataBuffer ev{XR_TYPE_EVENT_DATA_BUFFER};
      if (xrPollEvent(instance, &ev) == XR_SUCCESS &&
          ev.type == XR_TYPE_EVENT_DATA_SESSION_STATE_CHANGED) {
        state = ((XrEventDataSessionStateChanged*)&ev)->state;
        printf("SESSION_STATE_WAIT=%d\n", (int)state);
      }
    }
    printf("SESSION_STATE_BEFORE_BEGIN=%d\n", (int)state);
  }
  XrSessionBeginInfo sbi{XR_TYPE_SESSION_BEGIN_INFO};
  sbi.primaryViewConfigurationType = XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO;
  Check(xrBeginSession(session, &sbi), "xrBeginSession");
  printf("SESSION_BEGUN=1\n");

  VkCommandPool pool = VK_NULL_HANDLE;
  VkCommandPoolCreateInfo pci{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
  pci.queueFamilyIndex = queueFamily;
  pci.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT;
  VkCheck(vkCreateCommandPool(device, &pci, nullptr, &pool), "vkCreateCommandPool");
  VkCommandBuffer cmd = VK_NULL_HANDLE;
  VkCommandBufferAllocateInfo cai{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
  cai.commandPool = pool; cai.level = VK_COMMAND_BUFFER_LEVEL_PRIMARY; cai.commandBufferCount = 1;
  VkCheck(vkAllocateCommandBuffers(device, &cai, &cmd), "vkAllocateCommandBuffers");
  VkFence fence = VK_NULL_HANDLE;
  VkFenceCreateInfo fci{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
  VkCheck(vkCreateFence(device, &fci, nullptr, &fence), "vkCreateFence");

  const int FRAMES = 540;
  double frameMsTotal = 0;
  for (int frame = 0; frame < FRAMES; frame++) {
    auto f0 = std::chrono::steady_clock::now();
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
    Check(xrLocateViews(session, &vli, &vs, viewCount, &locatedCount, located.data()), "xrLocateViews");

    std::vector<XrCompositionLayerProjectionView> projViews(viewCount);
    for (uint32_t i = 0; i < viewCount; i++) {
      uint32_t idx = 0;
      Check(xrAcquireSwapchainImage(swaps[i].handle, nullptr, &idx), "acquire");
      XrSwapchainImageWaitInfo wi{XR_TYPE_SWAPCHAIN_IMAGE_WAIT_INFO};
      wi.timeout = XR_INFINITE_DURATION;
      Check(xrWaitSwapchainImage(swaps[i].handle, &wi), "wait image");
      VkImage image = swaps[i].images[idx].image;
      VkCommandBufferBeginInfo cbbi{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
      VkCheck(vkBeginCommandBuffer(cmd, &cbbi), "vkBeginCommandBuffer");
      VkImageMemoryBarrier barrier{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER};
      barrier.oldLayout = VK_IMAGE_LAYOUT_UNDEFINED;
      barrier.newLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
      barrier.srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
      barrier.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
      barrier.image = image;
      barrier.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
      barrier.srcAccessMask = 0; barrier.dstAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
      vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
        0, 0, nullptr, 0, nullptr, 1, &barrier);
      float phase = (frame + (int)i * 90) / 60.0f;
      VkClearColorValue clear{{0.05f + 0.04f * sinf(phase), 0.10f, 0.18f + 0.05f * cosf(phase), 1.0f}};
      VkImageSubresourceRange range{VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
      vkCmdClearColorImage(cmd, image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, &clear, 1, &range);
      barrier.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
      barrier.newLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
      barrier.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
      barrier.dstAccessMask = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT;
      vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT,
        VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, 0, 0, nullptr, 0, nullptr, 1, &barrier);
      VkCheck(vkEndCommandBuffer(cmd), "vkEndCommandBuffer");
      VkSubmitInfo submit{VK_STRUCTURE_TYPE_SUBMIT_INFO};
      submit.commandBufferCount = 1; submit.pCommandBuffers = &cmd;
      VkCheck(vkQueueSubmit(queue, 1, &submit, fence), "vkQueueSubmit");
      VkCheck(vkWaitForFences(device, 1, &fence, VK_TRUE, UINT64_MAX), "vkWaitForFences");
      VkCheck(vkResetFences(device, 1, &fence), "vkResetFences");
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
    const XrCompositionLayerBaseHeader* layers[] = {(const XrCompositionLayerBaseHeader*)&layer};
    XrFrameEndInfo fei{XR_TYPE_FRAME_END_INFO};
    fei.displayTime = fs.predictedDisplayTime;
    fei.environmentBlendMode = XR_ENVIRONMENT_BLEND_MODE_OPAQUE;
    fei.layerCount = fs.shouldRender ? 1 : 0;
    fei.layers = fs.shouldRender ? layers : nullptr;
    Check(xrEndFrame(session, &fei), "xrEndFrame");
    frameMsTotal += std::chrono::duration<double, std::milli>(
      std::chrono::steady_clock::now() - f0).count();
  }
  double wall = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  printf("FRAMES=%d MEAN_FRAME_MS=%.3f WALL_S=%.2f\n", FRAMES, frameMsTotal / FRAMES, wall);
  printf("PROOF_COMPLETE=1\n");
  return 0;
}
