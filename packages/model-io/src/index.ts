/**
 * Model I/O / GAPI-like format bridge (clean-room).
 * Spec: docs/specs/model-io.md
 */

export type {
  ConvertFlags,
  ConvertRequest,
  ConvertResult,
  ConvertSuccessMessage,
  ModelConverter,
  ModelConverterRequest,
} from "./converter.js";
export {
  CONVERT_MESSAGES,
  convertModel,
  convertModelCli,
  createInProcessModelConverterCli,
  createModelConverter,
  listRegisteredExtensions,
  parseFlagsString,
  softEdgesToBitmask,
} from "./converter.js";

export type {
  CodecDescriptor,
  CodecRole,
  GapiCodecRegistry,
} from "./codecRegistry.js";
export {
  createCodecRegistry,
  createGapiCodecRegistry,
  defaultCodecRegistry,
  defaultOperationalRegistry,
  extensionOf,
  knownExtensionLabel,
  knownExtensionsList,
  optionsHaveSoftEdges,
} from "./codecRegistry.js";

export type {
  ModelHandle,
  BlockHandle,
  ShapeHandle,
  MaterialHandle,
  Mat4,
  ModelIoOptions,
  ModelReader,
  ModelWriter,
  ModelApi,
  ModelGeometryApi,
  ModelApiHost,
} from "./modelApi.js";
export { createModelApi } from "./modelApi.js";
// parseFlagsString also on modelApi — prefer converter re-export above

export {
  SOFT_EDGES_BIT,
  KNOWN_EXTENSIONS,
  STUB_CODEC_EXTENSIONS,
  hasSoftEdges,
  withSoftEdges,
} from "./types.js";
export type {
  CodecRegistry,
  KnownExtension,
  StubCodecExtension,
  ModelConverterArgs,
  ModelConverterResult,
  ModelConverterErrorCode,
  ModelConverterCli,
  ModelConverterSpawner,
  IgxSessionStub,
  ModelMeshState,
} from "./types.js";

export {
  createModelConverterCli,
  createModelConverterSpawner,
  createIgxSessionStub,
  convertToGltf,
  quotePathIfNeeded,
  buildModelConverterCmdLine,
  buildImportOutPath,
} from "./spawner.js";

export {
  assertStaticAsset,
  inspectStaticAsset,
  localGltfBufferName,
  MAX_GLTF_BYTES,
  readStaticGltf,
  triangleBounds,
  visitStaticNodes,
} from "./staticGltf.js";
export type {
  GltfBounds,
  GltfColor,
  GltfVec3,
  StaticAsset,
  StaticBufferSources,
  StaticMaterial,
  StaticMesh,
  StaticNode,
  StaticPrimitive,
} from "./staticGltf.js";

export { isGltfFormat, readModelFile, writeModelFile } from "./gltfCodec.js";
export type { GltfFormat, ModelFileInput, ModelFileOutput } from "./gltfCodec.js";
