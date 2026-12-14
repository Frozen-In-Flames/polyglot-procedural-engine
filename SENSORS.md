# Sensor ingestion

Canonical input is a metric `SensorFrame`: source, timestamp, optional
6DoF pose, optional depth map in meters with confidence, and points
with semantic classification (`floor`, `wall`, `ceiling`, `table`,
`seat`, `window`, `door`, `unknown`).

## iPhone LiDAR Scanner
Capture is native. ARKit `ARWorldTrackingConfiguration` with
`.sceneDepth` / `.smoothedSceneDepth` frame semantics yields
`ARFrame.sceneDepth.depthMap` and `confidenceMap`. Scene
reconstruction `.meshWithClassification` yields `ARMeshAnchor`
geometry whose faces carry semantic classification. Export anchors as
JSON (`anchors[].classification`, `anchors[].vertices` in world
meters), PLY point cloud, or OBJ mesh, then import into Polyglot.
Safari does not expose LiDAR depth to web pages, so a web page cannot
read the scanner directly.

## Meta Quest
Meta Depth API real-time depth maps require Quest 3, Quest 3S, or
Meta VR Glasses and Passthrough. Quest 2 is not supported for Depth
API depth maps. On Quest 2 use 6DoF pose, Scene API planes, spatial
anchors, hit tests, controller and hand tracking, and imported scans.
Where WebXR Depth Sensing is exposed, request `depth-sensing` as an
optional feature and decode `XRCPUDepthInformation` with
`rawValueToMeters`; formats are `luminance-alpha`, `unsigned-short`,
and `float32`.

## Generative and learning use
`datasetRecord` voxel-downsamples points, computes bounds, semantic
histogram, occupancy cells, a 12-value conditioning vector, checksum,
and deterministic train/validation/test split. `gamificationHooks`
derives spawn points from floor, obstacles from wall/table, and
collectibles from sampled points. Raw scans stay user data: export is
explicit, local, and labeled by source.
