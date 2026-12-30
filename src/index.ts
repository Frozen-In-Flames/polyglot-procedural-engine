// Polyglot Procedural Engine (PPE) public surface (v1).
export * from './math/vec.js';
export * from './math/mat.js';
export { fromAxisAngle, toMat4, slerp, qIdentity, multiply as quatMultiply } from './math/quat.js';
export type { Quat } from './math/quat.js';
export { SceneNode } from './scene/node.js';
export type { Component } from './scene/node.js';
export { Mesh, Light, Camera, Script } from './scene/components.js';
export type { Geometry, Material, LightKind } from './scene/components.js';
export * from './geo/rng.js';
export * from './geo/parametric.js';
export * from './geo/terrain.js';
export { skyDome } from './geo/sky.js';
export { rock, scatterRocks } from './geo/rocks.js';
export { ParticleSystem } from './physics/particles.js';
export type { Collider, ParticleOptions } from './physics/particles.js';
export { particleGeometry, writeParticles } from './physics/particleMesh.js';
export * from './material/shader.js';
export * from './bridge/providers.js';
export { TsGenCore, WasmGenCore, createGenCore } from './bridge/wasm.js';
export { TsMlProvider, loadStyleWeights } from './bridge/python.js';
export type { MlProvider, MlWeights } from './bridge/python.js';
export { Renderer } from './render/renderer.js';
export {
  QUALITY_TIERS, detectQualityTier, fitResolution, ScaleGovernor,
  evaluateBudget, probeTierSignals,
} from './render/quality-baselines.js';
export type {
  QualityTier, QualityTierId, TierSignals, BudgetSample,
} from './render/quality-baselines.js';
export { WebXRProvider } from './xr/webxr.js';
export { InlineProvider } from './xr/inline.js';
export { SpatialAudio, BuiltinPadDriver } from './audio/spatial.js';
export type { MusicDriver, VoiceSpec, ReverbZoneSpec, CameraPose, RaycastFn, OneShotSpec, EmitterVoiceKind } from './audio/spatial.js';
export { ScorePlayer, validateScore } from './audio/driver.js';
export type { AudioEvent, ScoreDoc, ScoreKind } from './audio/driver.js';
export { MixGraph } from './audio/graph.js';
export type { BusName } from './audio/graph.js';
export { DspBridge, DSP_EXPORTS } from './audio/dsp.js';
export type { DspWasmModule, DspExportName } from './audio/dsp.js';
export {
  Conductor, ATTUNE_THRESHOLDS, attunementLevel, attunementLevelAt,
  layerGains, motionDensity, resonanceActive, resonanceActiveAt,
  justLattice, smoothstep, NEUTRAL_STATE, LAYER_NAMES,
} from './audio/score.js';
export type { ConductorState, ConductorOpts, LayerName } from './audio/score.js';
export { AudioEngine } from './audio/engine.js';
export type { AudioEngineOpts } from './audio/engine.js';
export { parseAudioBundle, loadAudioBundle, bundleIR, bundleTexture } from './audio/foundry.js';
export type { AudioBundle, FoundryIRParams, FoundryTextureParams } from './audio/foundry.js';
export {
  renderSfx, renderVoiceBuffer, renderIR, pluckKS, modalBank, riserFM, gustNoise,
  makeXorShift32,
} from './audio/synth.js';
export type { SfxVoiceKind, SfxRenderOpts } from './audio/synth.js';
export * from './script/index.js';
export * from './input/index.js';
export * from './game/index.js';
export * from './director/index.js';
export * from './contract/index.js';
export * from './contract/director.js';
export * from './contract/gambit.js';
export * from './rominverse/index.js';
export * from './rominverse/catalog.js';
export * from './math/sdf.js';
export { RaymarchRenderer, buildRaymarchFragment, cameraBasis } from './render/raymarch.js';
export type { RaymarchCamera, RaymarchOpts, RaymarchMaterial } from './render/raymarch.js';
export { gradientDescent, solveLighting, lightCandidates, fitMaterialCoeffs, solveLightPosition, linearLeastSquares, FD_EPS } from './inverse/solvers.js';
export type { SolveLog, GdOpts, LightSample, SolvedLight, LightingSolution, MaterialFit, LightPosSolution } from './inverse/solvers.js';
export { ParamRegistry, CurveParam, mountTuningDeck, TUNING_DECK_CSS } from './ui/tuning.js';
export type { ParamDef, ParamListener, DeckSection } from './ui/tuning.js';
export { evalTerm, evalSlider, evalSemantics, SEMANTIC_SLIDERS, blocks, live, stackBlocks, sineWarp, demoWorld, demoUniforms } from './world/semantic.js';
export type { SemanticTerm, SemanticSlider, Block } from './world/semantic.js';
export * from './math/noisegrad.js';
export * from './math/interval-march.js';
export * from './math/conservative.js';
export * from './math/overrelax.js';
export * from './geo/terrain-dist.js';
export * from './inverse/geograd.js';
export * from './inverse/varpro.js';
export * from './render/temporal.js';
export * from './audio/acoustics.js';
export { makeGrid, gridInBounds, gridSolid, gridSet, gridSetHeight, gridHeightAt, gridDistance, raycastGrid, generateGrid, GridLevel } from './scene/grid.js';
export type { GridWorld, GridOpts, GridHit, GenerateOpts } from './scene/grid.js';
export { makeGridTerrain, raycastTerrain, marchTerrain } from './scene/terrain-field.js';
export type { GridTerrainField, TerrainHit, TerrainMarchOpts, TerrainMarchResult } from './scene/terrain-field.js';
export { makeLivingWorld, LIVING_CHARACTER_PARAMS, LIVING_EMISSION_PARAMS, LIVING_EMISSION_TINT, LIVING_WATCH_SIGMA } from './scene/living.js';
export type { LivingWorld, LivingWorldConfig, LivingView, LivingMarchOpts } from './scene/living.js';
export {
  DESKTOP_PANELS, DESKTOP_TITLES, DESKTOP_CAMERA, DESKTOP_SHEET_FORMAT, DESKTOP_SHEET_VERSION,
  DESKTOP_SHEET_FRAMING_VERSION, DESKTOP_ARC_MIN_ASPECT, DESKTOP_MIN_PANEL_NDC, DESKTOP_FRAME_DEFAULT,
  PANEL_WIDTH, PANEL_HEIGHT, PANEL_DEPTH, HEADER_HEIGHT, GROUND_MAT, GLYPHS, TEXT_COLS, TEXT_ROWS,
  PAINT_PALETTE, MAX_TREE_ROWS,
  desktopLayout, desktopArrangementForAspect, makeDesktopState, desktopPanelTransform, panelLocal, desktopSdf,
  marchDesktop, pickDesktopPanel, buildFolderTree, flattenFolderTree,
  consoleLines, textLines, sampleTextLit, motionColor, samplePaintEmission, samplePaintColor,
  desktopSkyColor, shadeDesktop, projectDesktopPoint, desktopProjectedBounds, desktopCameraForAspect,
  applyDesktopEvent, sortDesktopEvents,
  parseDesktopSheet, serializeDesktopSheet, evaluateDesktopSheet, desktopDigest,
} from './scene/desktop.js';
export type {
  DesktopPanelId, DesktopArrangement, DesktopCamera, DesktopFrameRect,
  PanelTransform, FolderNode, FolderRow, DesktopPanelState, PaintStroke,
  DesktopState, DesktopStats, DesktopEvent, DesktopSheet,
} from './scene/desktop.js';
export { makeEmissionField, emissionQuadrature, integrateEmission, EMISSION_STEPS_PER_MINOR, EMISSION_MAX_SAMPLES } from './scene/emission-field.js';
export type { EmissionParams, ResolvedEmissionParams, EmissionCoords, EmissionField, EmissionIntegrateOpts, EmissionQuadrature, EmissionIntegral } from './scene/emission-field.js';
export type { GridLayer, EmissionLayer, MarchPolicy, MarchStats } from './scene/layers.js';
export { FrameMarcher, DEFAULT_FRAME_PARAMS } from './render/frame.js';
export type { FrameParams, Column, Frame, HitHookCtx, ShadeHookCtx, FrameHooks } from './render/frame.js';
export { rayTelemetry, summarizeFrame } from './render/telemetry.js';
export type { RayTelemetry, FrameTelemetry } from './render/telemetry.js';
export * as dev from './dev/index.js';
export { fitCitySpec, parseObjCity, parseGltfCity, blendCitySpecs, buildCity, measureCity, checkCityStats, cityDigest, cityLayers, cityToGrid, validateCitySpec, specMean, CITY_SPEC_VERSION, CITY_RADIAL_RINGS, CITY_AREA_EDGES, CITY_ASPECT_EDGES, CITY_HEIGHT_EDGES, CITY_ORIENTATION_BINS, CITY_DEFAULT_TOLERANCES, CITY_DEFAULT_HEIGHT_M, CITY_METERS_PER_LEVEL } from './scene/city.js';
export type { CitySpec, HistogramFit, BuiltCity, BuiltBuilding, CityStats, CityCheck, CityTolerances, CityBuildingInput, CityStreetInput, NormalizedCityInput, CityFitOptions, MeshUpAxis } from './scene/city.js';
export { layoutFromDeadRampBuild, DEADRAMP_FOOTPRINT_SCALE, DEADRAMP_HEIGHT_SCALE, DEADRAMP_GRID_PITCH_M } from './scene/deadramp.js';
export type { DeadRampBuildRecord, DeadRampManifestEntry, LayoutBuilding } from './scene/deadramp.js';

export * as blender from './blender/index.js';
export * as voice from './voice/index.js';
export * as guide from './guide/index.js';
export * as ai from './ai/index.js';
export * as anim from './anim/index.js';
export * as net from './net/index.js';
export * as publish from './publish/index.js';

export * as interop from './interop/index.js';
export * as quest from './quest/index.js';
export * as editor from './editor/index.js';
export * as gameplay from './gameplay/index.js';

export * as characters from './characters/index.js';
export * as questgen from './questgen/index.js';
export * as vehicles from './vehicles/index.js';
export * as worldgraph from './worldgraph/index.js';
export * as dialoguegen from './dialoguegen/index.js';
export * as economy from './economy/index.js';
export * as weatherfx from './weatherfx/index.js';
export * as savesync from './savesync/index.js';
export * as modpackages from './modpackages/index.js';
export * as replay from './replay/index.js';
export * as integrated from './integrated/index.js';

export * as aaa from './aaa/index.js';
export * as biosignals from './biosignals/index.js';
export * as genreBlocks from './blocks/index.js';
export * as companies from './companies/index.js';
export * as gambit from './gambit/index.js';
export * as innovators from './innovators/index.js';
export * as quantum from './quantum/index.js';
export * as sensors from './sensors/index.js';
export * as state from './state/index.js';
export * as synesthesia from './synesthesia/index.js';
export * as tactics from './tactics/index.js';
export * as unified from './unified/journey.js';
