/**
 * Drawing / CAD document package (clean-room).
 *
 * Behavioural refs (not source):
 * - iso_re_artifacts/BINARY_RE_DRAWING.md
 * - docs/specs/drawing-import-export.md
 * - docs/specs/decor3d.md
 */

export type {
  DocumentModel,
  DocumentObjectRef,
  DocumentRef,
  SceneObject,
  ObjectKind,
  ObjectDimensions,
} from "./document.js";
export {
  createEmptyDocument,
  insertObject,
  updateObject,
  findObject,
  toDocumentRef,
} from "./document.js";

export type { Import3DOptions } from "./import3d.js";
export { import3DFile } from "./import3d.js";

export type {
  ImportPipelineStageId,
  ImportPipelineStageStatus,
  ImportPipelineStage,
  ImportPipelineStageDetail,
  ImportPipelineSnapshot,
  ImportPipelineContext,
  ImportPipelineLastRun,
  ImportPipelineLastRunOutcome,
  ImportPipelineFormatKind,
  ImportPipelineFormatRow,
  ImportPipelineFormatsSection,
  ImportPipelineModelConverterExt,
  ImportPipelineGapiExt,
} from "./importPipeline.js";
export {
  IMPORT_PIPELINE_ARCHITECTURE_NOTE,
  IMPORT_PIPELINE_LIVE_FORMATS,
  IMPORT_PIPELINE_STUB_FORMATS_NOTE,
  IMPORT_PIPELINE_FORMATS_SECTION,
  IMPORT_PIPELINE_MODELCONVERTER_EXTENSIONS,
  IMPORT_PIPELINE_GAPI_EXTENSIONS,
  MODELCONVERTER_STUB_STATUS_MESSAGE,
  GAPI_STUB_STATUS_MESSAGE,
  buildImportPipelineSnapshot,
  getImportPipelineStageDetail,
  makeImportPipelineLastRun,
  formatImportPipelineLastRun,
  modelConverterStubAcceptAttr,
  isModelConverterStubExtension,
  gapiStubAcceptAttr,
  isGapiStubExtension,
} from "./importPipeline.js";

export type {
  SceneGraph,
  SceneNode,
  SceneNodeTransform,
  SceneTreeLine,
  SceneGraphSummary,
} from "./sceneGraph.js";
export {
  createSceneGraph,
  addChild,
  findNode,
  countNodes,
  listRooms,
  flattenSceneTree,
  summarizeSceneGraph,
} from "./sceneGraph.js";

export type {
  ImportFormatRow,
  ImportOptions,
  ImportResult,
  ImportHandler,
  Generic3DImporter,
  GltfImporter,
} from "./generic3d.js";
export {
  formats,
  getSupportedFormatFilter,
  buildFormatTable,
  createGeneric3DImporter,
  createGltfImporter,
  importGeneric3D,
  import3DIntoDocument,
  landGltf,
  newObjectRef,
} from "./generic3d.js";

export type {
  GltfJsonSummary,
  GltfJsonParseError,
  GltfJsonParseResult,
} from "./gltfJson.js";
export {
  parseGltfJson,
  tryParseGltfJson,
  coerceGltfJsonSummary,
  formatGltfSummaryLabel,
  formatGltfAssetMeta,
  resolveDefaultSceneRoots,
} from "./gltfJson.js";

export type { DocumentInsertHooks, HookState } from "./hooks.js";
export { createDocumentInsertHooks } from "./hooks.js";

export {
  pushPalette,
  resetUsedColors,
  createDecorPlaceholder,
  createDecorWithDefaults,
  pushMaterials,
  MATERIAL_LIBRARY,
  isMaterialPresetId,
  getMaterialPreset,
  listMaterialPresets,
  resolveFinishColor,
  pbrFromFinish,
  hatchForFinish,
  hatchPatternId,
  DEFAULT_WALL_FINISH,
  DEFAULT_FLOOR_FINISH,
  DEFAULT_CEILING_FINISH,
  DEFAULT_TILE_FINISH,
  applyMaterialPresetToDecor,
} from "./decor.js";
export type {
  PaletteState,
  MaterialPresetId,
  MaterialCategory,
  MaterialHatch,
  MaterialApplyTarget,
  MaterialPbrRecipe,
  MaterialPreset,
  FinishRef,
} from "./decor.js";

export type { PlaceholderResult, CatalogPlaceOptions } from "./placeholders.js";
export {
  addRoomPlaceholder,
  addWorktopPlaceholder,
  addCabinetPlaceholder,
  placeCatalogArticleInDrawing,
  addCabinetFromArticle,
  addDecorFromArticle,
} from "./placeholders.js";

export type {
  Stream,
  Streamable,
  Parameter,
  LibEntryRef,
  ColorRef,
  ColorRefArray,
  GripPlacement,
  Equation,
  Decor3DPart,
  DecorParamSlot,
  Decor3D,
  Decor3DRepository,
  Decor3DProfileManager,
  DecorProfile,
  DecorArray,
  DecorSlotName,
} from "./decor3d.js";
export {
  DECOR_PARAM_KIND_NUMERIC,
  DECOR_FLAG_EQUATION_A,
  DECOR_FLAG_EQUATION_B,
  DECOR_SLOT_NAMES,
  createMemoryStream,
  createDecor3D,
  createDecor3DRepository,
  createDecorArray,
  createDecor3DProfileManager,
  defaultDecorName,
  decorFinishMaterialHint,
  setDecorMaterialFinish,
} from "./decor3d.js";

export type {
  GltfExporter,
  IfcExportHints,
  DrawingExporter,
  IfcObjectCategory,
  ExportObjectMeta,
  ExportFormat,
  ExportSummary,
  ExportBundle,
  GltfExportSummary,
  IfcExportSummary,
  WrlExportSummary,
  GltfNodeStub,
  IfcProductStub,
} from "./export3d.js";
export {
  classifyIfcObjectType,
  composeIfcLayerName,
  createIfcExportHints,
  createGltfExporter,
  createDrawingExporter,
  enumerateExportObjects,
  ifcCategoryForObject,
  buildGltfExportSummary,
  buildIfcExportSummary,
  buildWrlExportSummary,
  bundleExportSummary,
  exportDocumentStub,
  exportDrawingModel,
  downloadExportJson,
} from "./export3d.js";

export { buildDrawingMesh } from "./drawingMesh.js";

export { captureDecor, restoreDecor, type DecorSnapshot } from "./decor3d.js";
