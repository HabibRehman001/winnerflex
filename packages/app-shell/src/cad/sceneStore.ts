import { useSyncExternalStore } from "react";
import {
  DEFAULT_DRAWING_DEFAULTS,
  normalizeDrawingDefaults,
  type DrawingDefaults,
} from "./drawingDefaults.js";
import { getRoomBoundary, pointInRoom } from "./roomBoundary.js";
import {
  buildFalseWallSegment,
  defaultFalseWallMeta,
  offsetFalseWallFromHost,
  sameFalseWallMeta,
  type FalseWallOffsetSpec,
} from "./falseWalls.js";
import { findWorktopLayoutClashes } from "./worktopLayout.js";
import { parseCalculatorExpression } from "@studiocad/pricing";
import type { CatalogArticle } from "./catalogBrowserData.js";
import {
  formatLengthFromSettings,
  useGlobalSettingsStore,
} from "./globalSettingsStore.js";
import {
  clampAisleClearanceMm,
  DEFAULT_AISLE_CLEARANCE_MM,
  resolveObjectAisleClearanceMm,
} from "./furnitureClearance.js";
import {
  CATALOG_ARTICLES,
  getCatalogDoorFront,
  getCatalogFinish,
  getDecorArticle,
  coveringCatalogArticles,
  wallFeatureCatalogArticles,
  worktopCatalogArticles,
} from "./catalogBrowserData.js";
import {
  articleDoorFrontFromPresetId,
  articleHandleFromPresetId,
  defaultApplianceConfig,
  defaultArticleHandle,
  defaultDoorFront,
  isApplianceLikeForOptions,
  isCabinetLikeForOptions,
  sameApplianceConfig,
  sameArticleHandle,
  sameDoorFront,
} from "./articleOptions.js";
import {
  articleDoorFrontFromLibraryPreset,
  articleHandleFromLibraryPreset,
  getDoorFrontLibraryPreset,
  getHandleLibraryPreset,
} from "./styleLibrary.js";
import {
  createDemoKitchenScene,
  createEmptyProjectScene,
  roomBounds,
} from "./demoKitchen.js";
import type { GltfProbeResult } from "./gltfImport.js";
import {
  parseDxfFile,
  planDxfImport,
  type DxfImportMode,
  type DxfParseResult,
  DXF_IMPORT_HONESTY,
} from "./dxfImport.js";
import {
  buildFittingPlanDims,
  buildInstallReferencePoint,
  buildInstallSymbol,
  buildPipeRun,
} from "./install.js";
import {
  getMaterialPreset,
  type FinishRef,
  type MaterialPresetId,
} from "@studiocad/drawing";
import type {
  Annotation,
  AnnotationKind,
  AnnotationView,
  AssociatedProductLine,
  CadScene,
  CameraPath,
  CameraPathPlayMode,
  CameraPathPoint,
  CeilingHeightZone,
  CeilingPitchMode,
  CursorInfo,
  CadSceneListener,
  DesignLightingProfile,
  FloorCeilingSubtype,
  InstallDimAnnotation,
  InstallReferencePoint,
  InstallSymbol,
  InstallSymbolKind,
  PipeMediaType,
  PipeRoute,
  PipeRun,
  PlanLayerId,
  PlanLayerVisibility,
  RoomFinishes,
  SavedCameraViewpoint,
  SceneObject,
  SceneObjectKind,
  SectionPlane,
  SlopingCeiling,
  SurfaceSide,
  TileArea,
  Vec2,
  Wall,
  FalseWallMeta,
  WallFeature,
  WallFeatureKind,
  WorktopJointStyle,
  WorktopSideboardEdge,
  WorktopWaterfallEdge,
} from "./sceneTypes.js";
import {
  cameraPathFromViewpoints,
  createEmptyCameraPath,
  nearestViewpointForPlanPoint,
  normalizeCameraPath,
} from "./cameraPath.js";
import {
  createDefaultPositionNumbers,
  DEFAULT_PLAN_LAYERS,
} from "./sceneTypes.js";
import {
  buildPositionNumberAssignments,
  DEFAULT_SECTION_DEPTH_MM,
  ensureSectionSceneFields,
  sectionLength,
} from "./sections.js";
import {
  buildCeilingHeightZoneFromRect,
  buildFloorCeilingObject,
  ceilingHeightAt,
  createDefaultSlopingCeiling,
  normalizeCeilingHeightZone,
  normalizeSlopingCeiling,
  pitchAngleDeg,
  reseatCeilingObjects,
} from "./slopingCeiling.js";
import {
  applyFinishToObject,
  assignCoveringCatalogCode,
  assignWallFeatureCatalogCode,
  buildCorniceForCabinet,
  buildCornicesForWallRuns,
  buildEndFillerForCabinet,
  buildLightPelmetForCabinet,
  buildPelmetsForWallRuns,
  buildPlinthForCabinet,
  buildPlinthsForBaseRuns,
  buildSkirtingsForBaseRuns,
  buildSkirtingForCabinet,
  buildWallFeatureOnWall,
  buildWallSkirtingSegmentsOnWall,
  applyGlobalPlinthHeight,
  clampPlinthHeightMm,
  deepenThinPlinths,
  deepenThinSkirtings,
  DEFAULT_PLINTH_HEIGHT_MM,
  DEFAULT_SKIRTING_HEIGHT_MM,
  DEEP_PLINTH_HEIGHT_MM,
  DEEP_SKIRTING_HEIGHT_MM,
  hasCoveringFor,
  isCoveringKind,
  isWallCabinetLike,
  localToWorld,
  reshapeCovering,
  seatCabinetsOnPlinths,
  selectBaseCabinetsForPlinths,
  syncSkirtingHeightsWithPlinths,
} from "./covering.js";
import {
  alignCabinetsFlushFront,
  alignCabinetsFlushToWallFace,
  applyCornerLFootprint,
  buildGapFillerBetweenCabinets,
  buildIslandRunUnitPoses,
  buildLinearArrayCopiesAlongWall,
  buildWallEndFillerForCabinet,
  DEFAULT_ISLAND_PLACE_SPEC,
  distributeCabinetsEqualGaps,
  isCabinetLikeForRun,
  isFreestandingForIslandRun,
  isIslandLikeForRun,
  nearestWallCorner,
  resolveIslandRunMembers,
  resolveWallForCabinetFlush,
  snapCornerPlacement,
  suggestIslandRunFillers,
  suggestRunFillers,
  type IslandRunPlaceSpec,
} from "./cabinetRunTools.js";
import {
  clashesForObjectIds,
  detectClashes,
  publishClashResults,
  separationNudge,
  wallPlanAabb,
  type ClashHit,
  type ClashRunResult,
} from "./clash.js";
import {
  designCheckToastMessage,
  exportDesignCheckCsv,
  getDesignCheckUi,
  publishDesignCheckResults,
  runDesignChecks,
  type DesignCheckFinding,
  type DesignCheckResult,
} from "./designCheck.js";
import { nearestWallProjection } from "./install.js";
import type { OfferPricingState } from "./quoteModel.js";
import { useShellModulesStore } from "./shellModulesStore.js";
import {
  autoTileBandsAboveWorktops,
  buildPolyFloorTileArea,
  buildPolyWallTileArea,
  buildRectFloorTileArea,
  buildRectWallTileArea,
  buildTileBandAboveWorktop,
  createDefaultRoomFinishes,
  DEFAULT_TILE_BAND_HEIGHT_MM,
  DEFAULT_TILE_DEPTH_MM,
  wallFinish,
  type AutoTileBandParams,
} from "./finishes.js";
import {
  buildOpeningOnWall,
  DEFAULT_DOOR_HEIGHT_MM,
  DEFAULT_DOOR_WIDTH_MM,
  DEFAULT_NICHE_DEPTH_MM,
  DEFAULT_NICHE_HEIGHT_MM,
  DEFAULT_NICHE_WIDTH_MM,
  DEFAULT_WINDOW_HEIGHT_MM,
  DEFAULT_WINDOW_WIDTH_MM,
  getNichePreset,
  isOpeningKind,
  listNichePresets,
  nextFreeOpeningCenterT,
  openingFrameOptsFrom,
  projectOpeningOnWall,
  type OpeningKind,
} from "./openings.js";
import {
  applyEndpointMove,
  clampWallAttachments,
  findJoinNeighbor,
  joinWallGeometry,
  MIN_WALL_SEG_MM,
  nearestWallEnd,
  projectWorldOnWall,
  reseatOpeningsOnWall,
  splitWallGeometry,
  type WallEnd,
} from "./wallEdit.js";
import {
  applyDesignLightingProfileToObjects,
  buildCeilingLight,
  buildDesignLightingProfile,
  buildHandleLedForCabinet,
  buildPlinthLightForCabinet,
  buildSpotLight,
  buildUnderCabinetLightForCabinet,
  buildUnderShelfLightForCabinet,
  buildVitrineLightForCabinet,
  findLightFor,
  hasLightFor,
  selectBaseCabinetsForPlinthLights,
  selectCabinetsForHandleLeds,
  selectCabinetsForUnderShelf,
  selectTallCabinetsForVitrine,
  selectWallCabinetsForUnderLights,
  type LightFixtureKind,
} from "./lighting.js";
import {
  assignWorktopCatalogCode,
  assignWorktopEdgeProfile,
  assignWorktopSplash,
  buildAutoSideboardsForWorktops,
  buildWorktopObject,
  buildWorktopSideboard,
  buildWorktopWaterfall,
  buildWorktopsForCabinetBanks,
  cutoutFromApplianceFootprint,
  cutoutFromPreset,
  DEFAULT_DOVETAIL_OVERLAP_MM,
  getCutoutPreset,
  getSplashPreset,
  isBaseCabinetLike,
  isCutoutEligibleObject,
  recomputeAllWorktopJoints,
  spanCabinetsBounds,
  translateWorktopPlanGeometry,
  worktopOverlapsAppliance,
  objectPlanAabb,
} from "./worktop.js";
import {
  applyRoomDefinitionToScene,
  parseRoomJson,
  parseRoomJsonFile,
  type ApplyRoomMode,
  type ApplyRoomResult,
  type RoomDefinition,
} from "./roomJson.js";
import {
  deleteCustomLayerPreset,
  isBuiltinLayerPresetId,
  matchBuiltinLayerPreset,
  persistLastLayerPresetId,
  resolveLayerPreset,
  saveCustomLayerPreset,
  type LayerPresetId,
} from "./layerPresets.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  deleteCustomInstallDimStyle,
  isBuiltinInstallDimStyleId,
  persistLastInstallDimStyleId,
  resolveInstallDimStylePreset,
  saveCustomInstallDimStyle,
  type InstallDimStyle,
} from "./installDimStyles.js";
import {
  addCadSpace,
  captureSpaceViewBookmark,
  createSpaceBookmarkFromScene,
  deleteCadSpace,
  duplicateCadSpace,
  ensureSpaceBookkeeping,
  listCadSpaces,
  renameCadSpace,
  switchCadSpace,
  withSpaceViewBookmark,
  type CadSpaceListItem,
  type SpaceBookmark,
} from "./cadSpaces.js";
import {
  applyRoomTemplateToScene,
  getRoomTemplate,
  listRoomTemplates,
  type RoomTemplateId,
} from "./roomTemplates.js";

/**
 * Tiny shared scene store via useSyncExternalStore.
 * History stacks support Edit menu Undo / Repeat (redo).
 */
let scene: CadScene = createDemoKitchenScene();
const listeners = new Set<CadSceneListener>();

const MAX_HISTORY = 50;
let undoStack: CadScene[] = [];
let redoStack: CadScene[] = [];
/** Parallel action labels for undoStack entries (same length). */
let undoLabels: string[] = [];
/** Parallel action labels for redoStack entries (same length). */
let redoLabels: string[] = [];
let clipboard: SceneObject[] = [];

type HistoryListener = () => void;
const historyListeners = new Set<HistoryListener>();

type HistoryToastListener = () => void;
const historyToastListeners = new Set<HistoryToastListener>();

/** Brief undo/redo HUD toast (Wave 12 · Lane 4). */
export type HistoryToastState = {
  id: number;
  kind: "undo" | "redo";
  action: string;
  message: string;
};

let historyToast: HistoryToastState | null = null;
let historyToastSeq = 0;

function emit() {
  for (const l of listeners) l();
}

function emitHistory() {
  for (const l of historyListeners) l();
}

function emitHistoryToast() {
  for (const l of historyToastListeners) l();
}

function showHistoryToast(kind: "undo" | "redo", action: string) {
  const trimmed = (action || "Edit").trim() || "Edit";
  historyToastSeq += 1;
  historyToast = {
    id: historyToastSeq,
    kind,
    action: trimmed,
    message: `${kind === "undo" ? "Undo" : "Redo"} · ${trimmed}`,
  };
  emitHistoryToast();
}

export function clearHistoryToast() {
  if (!historyToast) return;
  historyToast = null;
  emitHistoryToast();
}

export function getHistoryToast(): HistoryToastState | null {
  return historyToast;
}

export function subscribeHistoryToast(listener: HistoryToastListener): () => void {
  historyToastListeners.add(listener);
  return () => historyToastListeners.delete(listener);
}

export function useHistoryToast(): HistoryToastState | null {
  return useSyncExternalStore(
    subscribeHistoryToast,
    getHistoryToast,
    getHistoryToast,
  );
}

function objectBrief(o: SceneObject): string {
  const sku = o.sku?.trim();
  if (sku) return sku;
  const name = o.name?.trim();
  if (name) return name;
  return o.kind;
}

/**
 * Human-readable label for the change from `before` → `after`.
 * Used when commit sites don't pass an explicit label (thin → richer HUD).
 */
export function describeSceneChange(before: CadScene, after: CadScene): string {
  const beforeObj = new Map(before.objects.map((o) => [o.id, o]));
  const afterObj = new Map(after.objects.map((o) => [o.id, o]));
  const added = after.objects.filter((o) => !beforeObj.has(o.id));
  const removed = before.objects.filter((o) => !afterObj.has(o.id));

  if (added.length > 0 && removed.length === 0) {
    if (added.length === 1) return `Add ${objectBrief(added[0]!)}`;
    return `Add ${added.length} objects`;
  }
  if (removed.length > 0 && added.length === 0) {
    if (removed.length === 1) return `Delete ${objectBrief(removed[0]!)}`;
    return `Delete ${removed.length} objects`;
  }
  if (added.length > 0 && removed.length > 0) {
    if (added.length === 1 && removed.length === 1) {
      return `Replace ${objectBrief(removed[0]!)} → ${objectBrief(added[0]!)}`;
    }
    return `Replace ${removed.length}→${added.length} objects`;
  }

  let moved = 0;
  let resized = 0;
  let rotated = 0;
  let propsChanged = 0;
  let movedSample: SceneObject | undefined;
  for (const ao of after.objects) {
    const bo = beforeObj.get(ao.id);
    if (!bo) continue;
    const pose =
      bo.x !== ao.x ||
      bo.y !== ao.y ||
      bo.z !== ao.z ||
      bo.wallId !== ao.wallId;
    const size =
      bo.width !== ao.width ||
      bo.depth !== ao.depth ||
      bo.height !== ao.height;
    const rot = bo.rotYDeg !== ao.rotYDeg;
    if (pose) {
      moved += 1;
      movedSample ??= ao;
    } else if (size) {
      resized += 1;
      movedSample ??= ao;
    } else if (rot) {
      rotated += 1;
      movedSample ??= ao;
    } else if (
      bo.sku !== ao.sku ||
      bo.name !== ao.name ||
      bo.finishId !== ao.finishId ||
      bo.color !== ao.color ||
      bo.veneer !== ao.veneer ||
      JSON.stringify(bo.handle) !== JSON.stringify(ao.handle) ||
      JSON.stringify(bo.doorFront) !== JSON.stringify(ao.doorFront) ||
      JSON.stringify(bo.applianceConfig) !==
        JSON.stringify(ao.applianceConfig) ||
      JSON.stringify(bo.associatedProducts) !==
        JSON.stringify(ao.associatedProducts) ||
      JSON.stringify(bo.hardwareFittings) !==
        JSON.stringify(ao.hardwareFittings) ||
      JSON.stringify(bo.coveringParentIds) !==
        JSON.stringify(ao.coveringParentIds)
    ) {
      propsChanged += 1;
      movedSample ??= ao;
    }
  }
  if (moved > 0) {
    if (moved === 1 && movedSample) return `Move ${objectBrief(movedSample)}`;
    return `Move ${moved} objects`;
  }
  if (resized > 0) {
    if (resized === 1 && movedSample) return `Resize ${objectBrief(movedSample)}`;
    return `Resize ${resized} objects`;
  }
  if (rotated > 0) {
    if (rotated === 1 && movedSample) return `Rotate ${objectBrief(movedSample)}`;
    return `Rotate ${rotated} objects`;
  }
  if (propsChanged > 0) {
    if (propsChanged === 1 && movedSample) {
      return `Edit ${objectBrief(movedSample)}`;
    }
    return `Edit ${propsChanged} objects`;
  }

  const beforeWalls = new Map(before.walls.map((w) => [w.id, w]));
  const afterWalls = new Map(after.walls.map((w) => [w.id, w]));
  const wallsAdded = after.walls.filter((w) => !beforeWalls.has(w.id));
  const wallsRemoved = before.walls.filter((w) => !afterWalls.has(w.id));
  if (wallsAdded.length > 0 && wallsRemoved.length === 0) {
    if (wallsAdded.length === 1) {
      return `Add ${wallsAdded[0]!.name || "wall"}`;
    }
    return `Add ${wallsAdded.length} walls`;
  }
  if (wallsRemoved.length > 0 && wallsAdded.length === 0) {
    if (wallsRemoved.length === 1) {
      return `Delete ${wallsRemoved[0]!.name || "wall"}`;
    }
    return `Delete ${wallsRemoved.length} walls`;
  }
  if (wallsAdded.length > 0 && wallsRemoved.length > 0) {
    return "Replace walls";
  }
  for (const aw of after.walls) {
    const bw = beforeWalls.get(aw.id);
    if (!bw) continue;
    if (
      bw.start.x !== aw.start.x ||
      bw.start.y !== aw.start.y ||
      bw.end.x !== aw.end.x ||
      bw.end.y !== aw.end.y ||
      bw.thickness !== aw.thickness ||
      bw.height !== aw.height ||
      bw.boundary !== aw.boundary ||
      bw.name !== aw.name ||
      !sameFalseWallMeta(bw.falseWall, aw.falseWall)
    ) {
      return `Edit ${aw.name || "wall"}`;
    }
  }

  const beforeAnn = before.annotations ?? [];
  const afterAnn = after.annotations ?? [];
  if (beforeAnn.length !== afterAnn.length) {
    if (afterAnn.length > beforeAnn.length) return "Add annotation";
    return "Delete annotation";
  }

  const beforeInst = before.installSymbols ?? [];
  const afterInst = after.installSymbols ?? [];
  if (beforeInst.length !== afterInst.length) {
    if (afterInst.length > beforeInst.length) return "Add install symbol";
    return "Delete install symbol";
  }

  if ((before.pipeRuns?.length ?? 0) !== (after.pipeRuns?.length ?? 0)) {
    return "Edit pipes";
  }
  if ((before.tileAreas?.length ?? 0) !== (after.tileAreas?.length ?? 0)) {
    return "Edit tiles";
  }
  if (
    (before.wallFeatures?.length ?? 0) !== (after.wallFeatures?.length ?? 0)
  ) {
    return "Edit wall features";
  }
  if (
    (before.sectionPlanes?.length ?? 0) !== (after.sectionPlanes?.length ?? 0)
  ) {
    return "Edit sections";
  }
  if (before.projectName !== after.projectName) return "Rename project";
  if (before.roomName !== after.roomName) return "Rename room";
  if (before.drawingDefaults !== after.drawingDefaults) {
    return "Drawing defaults";
  }
  if (before.planUnderlay !== after.planUnderlay) return "Plan underlay";
  if (
    before.activeSpaceId !== after.activeSpaceId ||
    before.spaceOrder !== after.spaceOrder ||
    before.spaces !== after.spaces
  ) {
    return "Change space";
  }
  if (
    before.selectedId !== after.selectedId ||
    JSON.stringify(before.selectedIds ?? []) !==
      JSON.stringify(after.selectedIds ?? [])
  ) {
    return "Selection";
  }
  return "Edit";
}

function alignLabels(stackLen: number, labels: string[], fallback = "Edit"): string[] {
  if (labels.length === stackLen) return labels;
  if (labels.length > stackLen) return labels.slice(labels.length - stackLen);
  const pad = Array.from({ length: stackLen - labels.length }, () => fallback);
  return [...pad, ...labels];
}

function cloneScene(s: CadScene): CadScene {
  return structuredClone(s);
}

function ensureFinishes(s: CadScene): CadScene {
  return ensureSectionSceneFields({
    ...s,
    roomFinishes: s.roomFinishes ?? createDefaultRoomFinishes(),
    tileAreas: s.tileAreas ?? [],
    wallFeatures: s.wallFeatures ?? [],
    installSymbols: s.installSymbols ?? [],
    pipeRuns: Array.isArray(s.pipeRuns) ? s.pipeRuns : [],
    installReferencePoints: Array.isArray(s.installReferencePoints)
      ? s.installReferencePoints
      : [],
    installDimAnnotations: Array.isArray(s.installDimAnnotations)
      ? s.installDimAnnotations
      : [],
    slopingCeiling: s.slopingCeiling ?? createDefaultSlopingCeiling(
      s.activeWallId ?? s.walls[0]?.id ?? null,
    ),
    ceilingHeightZones: Array.isArray(s.ceilingHeightZones)
      ? s.ceilingHeightZones
      : [],
    viewpoints: Array.isArray(s.viewpoints) ? s.viewpoints : [],
    activeViewpointId:
      typeof s.activeViewpointId === "string" || s.activeViewpointId === null
        ? s.activeViewpointId
        : null,
    cameraPath:
      s.cameraPath === null || s.cameraPath === undefined
        ? (s.cameraPath ?? null)
        : (normalizeCameraPath(s.cameraPath) ?? null),
    lightingProfiles: Array.isArray(s.lightingProfiles)
      ? s.lightingProfiles
      : [],
    activeLightingProfileId:
      typeof s.activeLightingProfileId === "string" ||
      s.activeLightingProfileId === null ||
      s.activeLightingProfileId === undefined
        ? (s.activeLightingProfileId ?? null)
        : null,
    layers: {
      ...DEFAULT_PLAN_LAYERS,
      ...s.layers,
      sections: s.layers?.sections !== false,
      positionNumbers: s.layers?.positionNumbers !== false,
      floorCeiling: s.layers?.floorCeiling !== false,
      ceilingZones: s.layers?.ceilingZones !== false,
      install: s.layers?.install !== false,
      wallFeatures: s.layers?.wallFeatures !== false,
      swings: s.layers?.swings !== false,
      clearances: s.layers?.clearances !== false,
    },
    activeLayerPresetId:
      typeof s.activeLayerPresetId === "string" || s.activeLayerPresetId === null
        ? s.activeLayerPresetId
        : matchBuiltinLayerPreset(s.layers ?? DEFAULT_PLAN_LAYERS) ?? "all",
    customLayerPresets: Array.isArray(s.customLayerPresets)
      ? s.customLayerPresets
      : [],
    activeInstallDimStyleId:
      typeof s.activeInstallDimStyleId === "string" ||
      s.activeInstallDimStyleId === null ||
      s.activeInstallDimStyleId === undefined
        ? (s.activeInstallDimStyleId ?? "standard")
        : "standard",
    installDimStyleLibrary: Array.isArray(s.installDimStyleLibrary)
      ? s.installDimStyleLibrary
      : [],
    spaceBookmarks: Array.isArray(s.spaceBookmarks) ? s.spaceBookmarks : [],
    spaceViewBookmarks:
      s.spaceViewBookmarks &&
      typeof s.spaceViewBookmarks === "object" &&
      !Array.isArray(s.spaceViewBookmarks)
        ? s.spaceViewBookmarks
        : {},
  });
}

function pushUndo(label = "Edit") {
  const trimmed = (label || "Edit").trim() || "Edit";
  undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), cloneScene(scene)];
  undoLabels = [...undoLabels.slice(-(MAX_HISTORY - 1)), trimmed];
  redoStack = [];
  redoLabels = [];
  emitHistory();
}

/** Push a pre-captured baseline as the undo entry (drag / prop edit commit). */
function pushUndoBaseline(baseline: CadScene, label?: string) {
  const trimmed =
    (label || describeSceneChange(baseline, scene)).trim() || "Edit";
  undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), baseline];
  undoLabels = [...undoLabels.slice(-(MAX_HISTORY - 1)), trimmed];
  redoStack = [];
  redoLabels = [];
  emitHistory();
}

function commit(next: CadScene, recordHistory: boolean | string = true) {
  if (recordHistory !== false) {
    pushUndo(
      typeof recordHistory === "string"
        ? recordHistory
        : describeSceneChange(scene, next),
    );
  }
  scene = next;
  emit();
}

export function getCadScene(): CadScene {
  return scene;
}

/**
 * Persist Perspective bookmarks onto CadScene (no undo).
 * Used so .scproj / .studiocad.json / cloud slot round-trip viewpoints.
 */
/** Persist / replace the authored camera path on CadScene (undoable). */
export function setCameraPath(path: CameraPath | null) {
  const next = path ? normalizeCameraPath(path) : null;
  commit({
    ...scene,
    cameraPath: next,
  });
}

/** Update path metadata without replacing points. */
export function updateCameraPathMeta(
  patch: Partial<
    Pick<CameraPath, "name" | "mode" | "segmentSec" | "dwellSec" | "loop">
  >,
) {
  const cur = scene.cameraPath ?? createEmptyCameraPath();
  const next = normalizeCameraPath({ ...cur, ...patch });
  if (!next) return false;
  commit({ ...scene, cameraPath: next });
  return true;
}

/**
 * Place a camera-path point on the plan (mm).
 * Auto-links a nearby saved viewpoint when within snap distance.
 */
export function addCameraPathPointAt(
  x: number,
  y: number,
  opts?: { name?: string; viewpointId?: string | null; eyeHeightMm?: number },
): string {
  const path = scene.cameraPath ?? createEmptyCameraPath();
  const snapped =
    opts?.viewpointId !== undefined
      ? null
      : nearestViewpointForPlanPoint(scene.viewpoints ?? [], x, y);
  const viewpointId =
    opts?.viewpointId !== undefined
      ? opts.viewpointId
      : (snapped?.id ?? null);
  const id = `cpath-pt-${Date.now().toString(36)}-${Math.floor(
    Math.random() * 1e4,
  ).toString(36)}`;
  const point: CameraPathPoint = {
    id,
    x: Math.round(x),
    y: Math.round(y),
    eyeHeightMm: opts?.eyeHeightMm,
    name: opts?.name ?? `P${path.points.length + 1}`,
    ...(viewpointId ? { viewpointId } : {}),
  };
  const cameraPath: CameraPath = {
    ...path,
    points: [...path.points, point],
  };
  commit({
    ...scene,
    cameraPath,
    selectedId: id,
    selectedIds: [id],
  });
  return id;
}

export function deleteCameraPathPoint(id: string): boolean {
  const path = scene.cameraPath;
  if (!path?.points.some((p) => p.id === id)) return false;
  const points = path.points.filter((p) => p.id !== id);
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  const selectedId =
    scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId;
  commit({
    ...scene,
    cameraPath: { ...path, points },
    selectedId,
    selectedIds,
  });
  return true;
}

export function clearCameraPath(): boolean {
  if (!scene.cameraPath || scene.cameraPath.points.length === 0) {
    if (scene.cameraPath) {
      commit({ ...scene, cameraPath: null });
      return true;
    }
    return false;
  }
  commit({ ...scene, cameraPath: null });
  return true;
}

/** Replace path with points projected from current viewpoints. */
export function rebuildCameraPathFromViewpoints(
  mode: CameraPathPlayMode = "walk",
): CameraPath | null {
  const vps = scene.viewpoints ?? [];
  if (vps.length === 0) return null;
  const cameraPath = cameraPathFromViewpoints(vps, {
    name: "From viewpoints",
    mode,
  });
  commit({ ...scene, cameraPath });
  return cameraPath;
}

export function getCameraPath(): CameraPath | null {
  return scene.cameraPath ?? null;
}

export function setCadViewpoints(
  viewpoints: SavedCameraViewpoint[],
  activeViewpointId: string | null,
) {
  const nextId =
    activeViewpointId && viewpoints.some((v) => v.id === activeViewpointId)
      ? activeViewpointId
      : (viewpoints[0]?.id ?? null);
  const prev = scene.viewpoints ?? [];
  if (
    prev.length === viewpoints.length &&
    scene.activeViewpointId === nextId &&
    viewpoints.every((v, i) => {
      const cur = prev[i];
      return (
        !!cur &&
        cur.id === v.id &&
        cur.name === v.name &&
        cur.fov === v.fov &&
        cur.position[0] === v.position[0] &&
        cur.position[1] === v.position[1] &&
        cur.position[2] === v.position[2] &&
        cur.target[0] === v.target[0] &&
        cur.target[1] === v.target[1] &&
        cur.target[2] === v.target[2]
      );
    })
  ) {
    return;
  }
  scene = {
    ...scene,
    viewpoints: structuredClone(viewpoints),
    activeViewpointId: nextId,
  };
  emit();
}

export function subscribeCadScene(listener: CadSceneListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCadScene(): CadScene {
  return useSyncExternalStore(subscribeCadScene, getCadScene, getCadScene);
}

export function subscribeHistory(listener: HistoryListener): () => void {
  historyListeners.add(listener);
  return () => historyListeners.delete(listener);
}

/** Cached so useSyncExternalStore getSnapshot stays referentially stable. */
let historyFlagsSnapshot = {
  canUndo: false,
  canRedo: false,
  clipboardCount: 0,
  undoLabel: null as string | null,
  redoLabel: null as string | null,
};

export function getHistoryFlags() {
  const next = {
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    clipboardCount: clipboard.length,
    undoLabel:
      undoStack.length > 0
        ? (undoLabels[undoLabels.length - 1] ?? "Edit")
        : null,
    redoLabel:
      redoStack.length > 0
        ? (redoLabels[redoLabels.length - 1] ?? "Edit")
        : null,
  };
  if (
    next.canUndo === historyFlagsSnapshot.canUndo &&
    next.canRedo === historyFlagsSnapshot.canRedo &&
    next.clipboardCount === historyFlagsSnapshot.clipboardCount &&
    next.undoLabel === historyFlagsSnapshot.undoLabel &&
    next.redoLabel === historyFlagsSnapshot.redoLabel
  ) {
    return historyFlagsSnapshot;
  }
  historyFlagsSnapshot = next;
  return historyFlagsSnapshot;
}

export function useHistoryFlags() {
  return useSyncExternalStore(subscribeHistory, getHistoryFlags, getHistoryFlags);
}

/** Honesty copy for History list panel (Wave 12 · Lane 15). */
export const HISTORY_SESSION_HONESTY =
  "Session-only undo history — not saved in .scproj / Flex Cloud.";

/** One row in the Cursor/Edit History list. */
export type HistoryListEntry = {
  /** Stable DOM / test id fragment (`history-past-0`, `history-future-1`, …). */
  id: string;
  kind: "past" | "future";
  /** Index into undoLabels (past) or redoLabels (future). */
  index: number;
  label: string;
  /** How many undo/redo steps to land on this entry. */
  steps: number;
};

export type HistoryListState = {
  past: HistoryListEntry[];
  future: HistoryListEntry[];
  pastCount: number;
  futureCount: number;
};

let historyListSnapshot: HistoryListState = {
  past: [],
  future: [],
  pastCount: 0,
  futureCount: 0,
};

function historyListEqual(a: HistoryListState, b: HistoryListState): boolean {
  if (a.pastCount !== b.pastCount || a.futureCount !== b.futureCount) return false;
  for (let i = 0; i < a.past.length; i++) {
    const x = a.past[i]!;
    const y = b.past[i]!;
    if (x.id !== y.id || x.label !== y.label || x.steps !== y.steps) return false;
  }
  for (let i = 0; i < a.future.length; i++) {
    const x = a.future[i]!;
    const y = b.future[i]!;
    if (x.id !== y.id || x.label !== y.label || x.steps !== y.steps) return false;
  }
  return true;
}

/** Labels for the History list panel (no scene clones). */
export function getHistoryList(): HistoryListState {
  const past: HistoryListEntry[] = undoLabels.map((label, index) => ({
    id: `history-past-${index}`,
    kind: "past" as const,
    index,
    label: (label || "Edit").trim() || "Edit",
    steps: undoLabels.length - index,
  }));
  /* Next redo first (stack top), then older futures. */
  const future: HistoryListEntry[] = [];
  for (let i = redoLabels.length - 1; i >= 0; i--) {
    future.push({
      id: `history-future-${i}`,
      kind: "future",
      index: i,
      label: (redoLabels[i] || "Edit").trim() || "Edit",
      steps: redoLabels.length - i,
    });
  }
  const next: HistoryListState = {
    past,
    future,
    pastCount: past.length,
    futureCount: future.length,
  };
  if (historyListEqual(next, historyListSnapshot)) return historyListSnapshot;
  historyListSnapshot = next;
  return historyListSnapshot;
}

export function useHistoryList(): HistoryListState {
  return useSyncExternalStore(subscribeHistory, getHistoryList, getHistoryList);
}

/**
 * Multi-step undo to a past History list entry (0 = oldest).
 * One toast for the landed action; preserves stacks/labels.
 */
export function jumpHistoryPast(index: number): boolean {
  if (index < 0 || index >= undoStack.length) return false;
  const steps = undoStack.length - index;
  return jumpHistoryUndoSteps(steps);
}

/**
 * Multi-step redo to a future History list entry (redoLabels index).
 * One toast for the landed action.
 */
export function jumpHistoryFuture(index: number): boolean {
  if (index < 0 || index >= redoStack.length) return false;
  const steps = redoStack.length - index;
  return jumpHistoryRedoSteps(steps);
}

/** Undo `steps` times with a single toast (last undone label). */
export function jumpHistoryUndoSteps(steps: number): boolean {
  const n = Math.min(Math.max(0, Math.floor(steps)), undoStack.length);
  if (n <= 0) return false;
  let lastLabel = "Edit";
  for (let i = 0; i < n; i++) {
    const label = undoOnce(true);
    if (label == null) break;
    lastLabel = label;
  }
  showHistoryToast("undo", lastLabel);
  emit();
  emitHistory();
  return true;
}

/** Redo `steps` times with a single toast (last redone label). */
export function jumpHistoryRedoSteps(steps: number): boolean {
  const n = Math.min(Math.max(0, Math.floor(steps)), redoStack.length);
  if (n <= 0) return false;
  let lastLabel = "Edit";
  for (let i = 0; i < n; i++) {
    const label = redoOnce(true);
    if (label == null) break;
    lastLabel = label;
  }
  showHistoryToast("redo", lastLabel);
  emit();
  emitHistory();
  return true;
}

/** Open Cursor tab History list (Edit menu / toolbar). */
export function openHistoryListPanel() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("studiocad:open-history"));
}

function normalizeSelectedIds(
  primary: string | null,
  ids: string[],
): string[] {
  if (!primary) return [];
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.includes(primary)) unique.unshift(primary);
  return unique;
}

export function isIdSelected(id: string): boolean {
  if (scene.selectedId === id) return true;
  return (scene.selectedIds ?? []).includes(id);
}

export function setSelectedId(id: string | null, recordHistory = false) {
  const nextIds = id ? [id] : [];
  if (
    scene.selectedId === id &&
    (scene.selectedIds?.length ?? 0) === nextIds.length &&
    (id == null || scene.selectedIds?.[0] === id)
  ) {
    return;
  }
  /* Flush in-progress property edits so dims aren't orphaned without undo. */
  if (objectPropBaseline) commitObjectPropEdit();
  const obj = id ? scene.objects.find((o) => o.id === id) : undefined;
  const wall = id ? scene.walls.find((w) => w.id === id) : undefined;
  const tile = id
    ? (scene.tileAreas ?? []).find((t) => t.id === id)
    : undefined;
  const wallFeature = id
    ? (scene.wallFeatures ?? []).find((f) => f.id === id)
    : undefined;
  const next: CadScene = {
    ...scene,
    selectedId: id,
    selectedIds: nextIds,
    activeWallId:
      wall?.id ??
      obj?.wallId ??
      tile?.wallId ??
      wallFeature?.wallId ??
      scene.activeWallId,
    cursor: {
      ...scene.cursor,
      nextObjectId: obj ? id : scene.cursor.nextObjectId,
      wallId:
        wall?.id ??
        obj?.wallId ??
        tile?.wallId ??
        wallFeature?.wallId ??
        scene.cursor.wallId,
    },
  };
  if (recordHistory) commit(next);
  else {
    scene = next;
    emit();
  }
}

/** Additive multi-select: set primary + full id list. */
export function setSelectedIds(ids: string[], primaryId?: string | null) {
  const cleaned = [...new Set(ids.filter(Boolean))];
  const primary =
    primaryId !== undefined
      ? primaryId
      : cleaned.includes(scene.selectedId ?? "")
        ? scene.selectedId
        : (cleaned[0] ?? null);
  const selectedIds = normalizeSelectedIds(primary, cleaned);
  const obj = primary
    ? scene.objects.find((o) => o.id === primary)
    : undefined;
  if (objectPropBaseline) commitObjectPropEdit();
  scene = {
    ...scene,
    selectedId: primary,
    selectedIds,
    activeWallId: obj?.wallId ?? scene.activeWallId,
    cursor: {
      ...scene.cursor,
      nextObjectId: primary,
    },
  };
  emit();
}

export function setActiveWallId(wallId: string | null) {
  if (scene.activeWallId === wallId) return;
  scene = { ...scene, activeWallId: wallId };
  emit();
}

export function updateCursor(partial: Partial<CursorInfo>) {
  scene = { ...scene, cursor: { ...scene.cursor, ...partial } };
  emit();
}

function collectGltfUrls(obj: SceneObject): string[] {
  const urls: string[] = [];
  if (obj.gltfUrl) urls.push(obj.gltfUrl);
  if (obj.gltfCompanionUrls) {
    urls.push(...Object.values(obj.gltfCompanionUrls));
  }
  return urls;
}

function revokeOrphanGltfUrls(
  removed: readonly SceneObject[],
  remaining: readonly SceneObject[],
) {
  const stillUsed = new Set(remaining.flatMap(collectGltfUrls));
  for (const obj of removed) {
    for (const url of collectGltfUrls(obj)) {
      if (!stillUsed.has(url)) URL.revokeObjectURL(url);
    }
  }
}

export function resetDemoKitchen() {
  pushUndo("Reset demo kitchen");
  const prevObjects = scene.objects;
  scene = createDemoKitchenScene();
  revokeOrphanGltfUrls(prevObjects, scene.objects);
  emit();
  emitHistory();
}

/** Replace the full CadShell scene (e.g. .scproj open). Clears redo; pushes undo. */
export function loadCadScene(next: CadScene) {
  pushUndo("Load scene");
  const prevObjects = scene.objects;
  scene = ensureFinishes(cloneScene(next));
  revokeOrphanGltfUrls(prevObjects, scene.objects);
  redoStack = [];
  redoLabels = [];
  emit();
  emitHistory();
}

/**
 * Apply a StudioCAD room JSON definition (walls + openings + room height).
 * replace — swap walls, drop existing openings, keep furniture.
 * merge — append walls/openings.
 */
export function applyRoomDefinition(
  def: RoomDefinition,
  mode: ApplyRoomMode = "replace",
): ApplyRoomResult {
  const { scene: next, result } = applyRoomDefinitionToScene(scene, def, mode);
  commit(ensureFinishes(next));
  return result;
}

/** Parse a room JSON File and apply with confirm-driven mode from the caller. */
export async function importRoomJsonFile(
  file: File,
  mode: ApplyRoomMode = "replace",
): Promise<{ ok: true; result: ApplyRoomResult } | { ok: false; error: string }> {
  const parsed = await parseRoomJsonFile(file);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const result = applyRoomDefinition(parsed.definition, mode);
  return { ok: true, result };
}

/** Parse raw room JSON text/object and apply. */
export function importRoomJsonText(
  raw: string | unknown,
  mode: ApplyRoomMode = "replace",
): { ok: true; result: ApplyRoomResult } | { ok: false; error: string } {
  const parsed = parseRoomJson(raw);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const result = applyRoomDefinition(parsed.definition, mode);
  return { ok: true, result };
}

export type ApplyDxfResult = {
  mode: DxfImportMode;
  walls: number;
  annotations: number;
  skipped: number;
  fileName?: string;
  warnings: string[];
  honesty: string;
};

/**
 * Apply a parsed DXF lite result as room walls or annotation underlay.
 * Single undo step. Does not clear existing geometry.
 */
export function applyDxfImport(
  parsed: DxfParseResult,
  mode: DxfImportMode,
  opts?: { fileName?: string },
): ApplyDxfResult {
  const plan = planDxfImport(parsed, mode);
  const walls: Wall[] = [...scene.walls];
  const annotations: Annotation[] = [...(scene.annotations ?? [])];
  let wallCount = 0;
  let annCount = 0;
  let skipped = 0;
  const base = Date.now().toString(36);

  if (mode === "walls") {
    for (let i = 0; i < plan.wallSegments.length; i++) {
      const seg = plan.wallSegments[i]!;
      const len = Math.hypot(
        seg.end.x - seg.start.x,
        seg.end.y - seg.start.y,
      );
      if (len < 1) {
        skipped += 1;
        continue;
      }
      walls.push({
        id: `wall-dxf-${base}-${i.toString(36)}`,
        name: `DXF ${seg.layer} ${wallCount + 1}`,
        start: { x: Math.round(seg.start.x), y: Math.round(seg.start.y) },
        end: { x: Math.round(seg.end.x), y: Math.round(seg.end.y) },
        thickness: 100,
        height: scene.roomHeightMm,
      });
      wallCount += 1;
    }
  } else {
    const underlayColor = "#5a6a7a";
    for (let i = 0; i < plan.underlayPolylines.length; i++) {
      const pl = plan.underlayPolylines[i]!;
      if (!pl.points || pl.points.length < 2) {
        skipped += 1;
        continue;
      }
      const pts = pl.points.map((p) => ({
        x: Math.round(p.x),
        y: Math.round(p.y),
      }));
      annotations.push({
        id: `ann-dxf-pl-${base}-${i.toString(36)}`,
        kind: "pen",
        text: pl.layer ? `DXF:${pl.layer}` : "DXF underlay",
        x: pts[0]!.x,
        y: pts[0]!.y,
        x2: pts[pts.length - 1]!.x,
        y2: pts[pts.length - 1]!.y,
        points: pts,
        view: "plan",
        color: underlayColor,
      });
      annCount += 1;
    }
    for (let i = 0; i < plan.underlaySegments.length; i++) {
      const seg = plan.underlaySegments[i]!;
      const len = Math.hypot(
        seg.end.x - seg.start.x,
        seg.end.y - seg.start.y,
      );
      if (len < 1) {
        skipped += 1;
        continue;
      }
      const a = {
        x: Math.round(seg.start.x),
        y: Math.round(seg.start.y),
      };
      const b = {
        x: Math.round(seg.end.x),
        y: Math.round(seg.end.y),
      };
      annotations.push({
        id: `ann-dxf-ln-${base}-${i.toString(36)}`,
        kind: "pen",
        text: seg.layer ? `DXF:${seg.layer}` : "DXF underlay",
        x: a.x,
        y: a.y,
        x2: b.x,
        y2: b.y,
        points: [a, b],
        view: "plan",
        color: underlayColor,
      });
      annCount += 1;
    }
  }

  if (wallCount === 0 && annCount === 0) {
    return {
      mode,
      walls: 0,
      annotations: 0,
      skipped: skipped + parsed.entityCounts.skipped,
      fileName: opts?.fileName,
      warnings: parsed.warnings,
      honesty: DXF_IMPORT_HONESTY,
    };
  }

  const lastWall = walls[walls.length - 1];
  const lastAnn = annotations[annotations.length - 1];
  const selectedId =
    mode === "walls"
      ? (lastWall?.id ?? scene.selectedId)
      : (lastAnn?.id ?? scene.selectedId);

  commit({
    ...scene,
    walls,
    annotations,
    selectedId,
    selectedIds: selectedId ? [selectedId] : [],
    activeWallId:
      mode === "walls" && lastWall ? lastWall.id : scene.activeWallId,
    layers: {
      ...scene.layers,
      ...(mode === "underlay" ? { annotations: true } : {}),
    },
  });

  return {
    mode,
    walls: wallCount,
    annotations: annCount,
    skipped: skipped + parsed.entityCounts.skipped,
    fileName: opts?.fileName,
    warnings: parsed.warnings,
    honesty: DXF_IMPORT_HONESTY,
  };
}

/** Design / File → Import DXF (ASCII lite). */
export async function importDxfFile(
  file: File,
  mode: DxfImportMode,
): Promise<
  | { ok: true; result: ApplyDxfResult }
  | { ok: false; error: string }
> {
  const parsed = await parseDxfFile(file);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const result = applyDxfImport(parsed.parsed, mode, {
    fileName: parsed.fileName,
  });
  if (result.walls === 0 && result.annotations === 0) {
    return {
      ok: false,
      error:
        result.warnings[0] ??
        "DXF parsed but produced no walls or underlay strokes",
    };
  }
  return { ok: true, result };
}

/** Alias for projectFile / open flows (optional history wipe). */
export function replaceCadScene(
  next: CadScene,
  options?: { clearHistory?: boolean },
) {
  const prevObjects = scene.objects;
  if (options?.clearHistory) {
    undoStack = [];
    redoStack = [];
    undoLabels = [];
    redoLabels = [];
    scene = ensureFinishes(cloneScene(next));
    revokeOrphanGltfUrls(prevObjects, scene.objects);
    emit();
    emitHistory();
    return;
  }
  loadCadScene(next);
}

export function clearHistoryStacks() {
  undoStack = [];
  redoStack = [];
  undoLabels = [];
  redoLabels = [];
  emitHistory();
}

/** Per-alternative undo/redo bag (session-only; not persisted in .scproj). */
export type CadHistorySnapshot = {
  undo: CadScene[];
  redo: CadScene[];
  /** Optional parallel labels (Wave 12); padded with "Edit" when missing. */
  undoLabels?: string[];
  redoLabels?: string[];
};

/** Capture current undo/redo stacks so switching design alts can restore them. */
export function captureHistorySnapshot(): CadHistorySnapshot {
  return {
    undo: undoStack.map(cloneScene),
    redo: redoStack.map(cloneScene),
    undoLabels: [...undoLabels],
    redoLabels: [...redoLabels],
  };
}

/**
 * Restore undo/redo for an alternative. Pass null/undefined for a fresh alt
 * (empty stacks). Does not change the live scene — call replaceCadScene first.
 */
export function restoreHistorySnapshot(
  snapshot: CadHistorySnapshot | null | undefined,
): void {
  undoStack = snapshot?.undo?.map(cloneScene) ?? [];
  redoStack = snapshot?.redo?.map(cloneScene) ?? [];
  undoLabels = alignLabels(undoStack.length, snapshot?.undoLabels ?? []);
  redoLabels = alignLabels(redoStack.length, snapshot?.redoLabels ?? []);
  emitHistory();
}

/** Design → New project: empty room, history-aware. */
export function newProject(projectName = "Untitled project") {
  pushUndo("New project");
  const prevObjects = scene.objects;
  scene = createEmptyProjectScene(projectName);
  revokeOrphanGltfUrls(prevObjects, scene.objects);
  emit();
  emitHistory();
}

export function setProjectName(projectName: string) {
  const name = projectName.trim() || scene.projectName;
  if (name === scene.projectName) return;
  commit({ ...scene, projectName: name });
}

const MAX_PLAN_UNDERLAY_DATA_URL = 2_500_000;

/** Display-space top-left of the plan underlay (x/y + offsetX/Y). */
export function planUnderlayWorldOrigin(
  underlay: import("./sceneTypes.js").PlanImageUnderlay,
): { x: number; y: number } {
  const ox =
    typeof underlay.offsetX === "number" && Number.isFinite(underlay.offsetX)
      ? underlay.offsetX
      : 0;
  const oy =
    typeof underlay.offsetY === "number" && Number.isFinite(underlay.offsetY)
      ? underlay.offsetY
      : 0;
  return { x: underlay.x + ox, y: underlay.y + oy };
}

function normalizePlanUnderlayFields(
  underlay: import("./sceneTypes.js").PlanImageUnderlay,
): import("./sceneTypes.js").PlanImageUnderlay {
  const naturalWidthPx =
    typeof underlay.naturalWidthPx === "number" &&
    Number.isFinite(underlay.naturalWidthPx) &&
    underlay.naturalWidthPx > 0
      ? Math.round(underlay.naturalWidthPx)
      : undefined;
  const naturalHeightPx =
    typeof underlay.naturalHeightPx === "number" &&
    Number.isFinite(underlay.naturalHeightPx) &&
    underlay.naturalHeightPx > 0
      ? Math.round(underlay.naturalHeightPx)
      : undefined;
  const widthMm = Math.max(10, underlay.widthMm);
  const heightMm = Math.max(10, underlay.heightMm);
  let mmPerPx =
    typeof underlay.mmPerPx === "number" &&
    Number.isFinite(underlay.mmPerPx) &&
    underlay.mmPerPx > 0
      ? underlay.mmPerPx
      : undefined;
  if (mmPerPx == null && naturalWidthPx) {
    mmPerPx = widthMm / naturalWidthPx;
  }
  const offsetX =
    typeof underlay.offsetX === "number" && Number.isFinite(underlay.offsetX)
      ? underlay.offsetX
      : 0;
  const offsetY =
    typeof underlay.offsetY === "number" && Number.isFinite(underlay.offsetY)
      ? underlay.offsetY
      : 0;
  return {
    ...underlay,
    opacity: Math.min(1, Math.max(0.05, underlay.opacity)),
    widthMm,
    heightMm,
    offsetX,
    offsetY,
    visible: underlay.visible !== false,
    locked: underlay.locked === true,
    ...(naturalWidthPx != null ? { naturalWidthPx } : {}),
    ...(naturalHeightPx != null ? { naturalHeightPx } : {}),
    ...(mmPerPx != null ? { mmPerPx } : {}),
  };
}

/** Import / replace plan floorplan image underlay (W9-A). */
export function setPlanImageUnderlay(
  underlay: import("./sceneTypes.js").PlanImageUnderlay | null,
): boolean {
  if (underlay && underlay.dataUrl.length > MAX_PLAN_UNDERLAY_DATA_URL) {
    return false;
  }
  commit({
    ...scene,
    planUnderlay: underlay ? normalizePlanUnderlayFields(underlay) : null,
  });
  return true;
}

export function patchPlanImageUnderlay(
  patch: Partial<import("./sceneTypes.js").PlanImageUnderlay>,
): boolean {
  const cur = scene.planUnderlay;
  if (!cur) return false;
  // Locked underlay: allow unlock + visibility only (opacity/scale/pan stay frozen).
  if (cur.locked && patch.locked !== false) {
    for (const key of Object.keys(patch)) {
      if (key === "locked" || key === "visible") continue;
      return false;
    }
  }
  return setPlanImageUnderlay({ ...cur, ...patch });
}

/**
 * Nudge plan underlay by dx/dy mm via persisted offsetX/offsetY.
 * No-op when locked or underlay missing.
 */
export function nudgePlanImageUnderlay(dxMm: number, dyMm: number): boolean {
  const cur = scene.planUnderlay;
  if (!cur || cur.locked) return false;
  const dx = Number.isFinite(dxMm) ? dxMm : 0;
  const dy = Number.isFinite(dyMm) ? dyMm : 0;
  if (dx === 0 && dy === 0) return false;
  return patchPlanImageUnderlay({
    offsetX: (cur.offsetX ?? 0) + dx,
    offsetY: (cur.offsetY ?? 0) + dy,
  });
}

/** Baseline for underlay pan drag — one undo entry on commit. */
let planUnderlayPanBaseline: CadScene | null = null;

/** Call once on pointer-down before live offset patches. */
export function beginPlanUnderlayPan() {
  if (planUnderlayPanBaseline) return;
  planUnderlayPanBaseline = cloneScene(scene);
}

/** Live offset update (no history) while dragging the underlay. */
export function patchPlanUnderlayOffsetLive(
  offsetX: number,
  offsetY: number,
): void {
  const cur = scene.planUnderlay;
  if (!cur || cur.locked) return;
  const ox = Number.isFinite(offsetX) ? offsetX : 0;
  const oy = Number.isFinite(offsetY) ? offsetY : 0;
  if ((cur.offsetX ?? 0) === ox && (cur.offsetY ?? 0) === oy) return;
  scene = {
    ...scene,
    planUnderlay: normalizePlanUnderlayFields({
      ...cur,
      offsetX: ox,
      offsetY: oy,
    }),
  };
  emit();
}

/** Pointer-up: one undo entry when offset changed. */
export function commitPlanUnderlayPan(): void {
  const baseline = planUnderlayPanBaseline;
  planUnderlayPanBaseline = null;
  if (!baseline) return;
  const before = baseline.planUnderlay;
  const after = scene.planUnderlay;
  if (!before || !after) return;
  if (
    (before.offsetX ?? 0) === (after.offsetX ?? 0) &&
    (before.offsetY ?? 0) === (after.offsetY ?? 0)
  ) {
    return;
  }
  pushUndoBaseline(baseline, "Pan plan underlay");
}

/** Escape / cancel: restore pre-pan scene without an undo entry. */
export function cancelPlanUnderlayPan(): void {
  const baseline = planUnderlayPanBaseline;
  planUnderlayPanBaseline = null;
  if (!baseline) return;
  scene = baseline;
  emit();
}

export function isPlanUnderlayPanActive(): boolean {
  return planUnderlayPanBaseline !== null;
}

export function clearPlanImageUnderlay(): void {
  if (!scene.planUnderlay) return;
  commit({ ...scene, planUnderlay: null });
}

/** Current uniform mm/px for the plan underlay (null if unknown). */
export function getPlanImageUnderlayMmPerPx(): number | null {
  const cur = scene.planUnderlay;
  if (!cur) return null;
  if (
    typeof cur.mmPerPx === "number" &&
    Number.isFinite(cur.mmPerPx) &&
    cur.mmPerPx > 0
  ) {
    return cur.mmPerPx;
  }
  if (cur.naturalWidthPx && cur.naturalWidthPx > 0 && cur.widthMm > 0) {
    return cur.widthMm / cur.naturalWidthPx;
  }
  return null;
}

/**
 * Set uniform mm-per-px and rescale width/height (keeps underlay centre).
 * No-op when locked or underlay missing.
 */
export function setPlanImageUnderlayMmPerPx(mmPerPx: number): boolean {
  const cur = scene.planUnderlay;
  if (!cur || cur.locked) return false;
  const m = Math.min(1000, Math.max(0.01, mmPerPx));
  const nw = cur.naturalWidthPx;
  const nh = cur.naturalHeightPx;
  const origin = planUnderlayWorldOrigin(cur);
  const ox = cur.offsetX ?? 0;
  const oy = cur.offsetY ?? 0;
  const cx = origin.x + cur.widthMm / 2;
  const cy = origin.y + cur.heightMm / 2;
  if (nw && nw > 0 && nh && nh > 0) {
    const widthMm = Math.max(10, m * nw);
    const heightMm = Math.max(10, m * nh);
    return setPlanImageUnderlay({
      ...cur,
      mmPerPx: m,
      widthMm,
      heightMm,
      // Keep display centre fixed; leave offsetX/Y unchanged.
      x: cx - widthMm / 2 - ox,
      y: cy - heightMm / 2 - oy,
    });
  }
  const curM = getPlanImageUnderlayMmPerPx();
  if (curM && curM > 0) {
    const factor = m / curM;
    const widthMm = Math.max(10, cur.widthMm * factor);
    const heightMm = Math.max(10, cur.heightMm * factor);
    return setPlanImageUnderlay({
      ...cur,
      mmPerPx: m,
      widthMm,
      heightMm,
      x: cx - widthMm / 2 - ox,
      y: cy - heightMm / 2 - oy,
    });
  }
  return setPlanImageUnderlay({ ...cur, mmPerPx: m });
}

/**
 * Two-click underlay scale calibration: world segment ↔ known real length (mm)
 * → mm/px + rescale. Keeps underlay centre fixed.
 */
export function calibratePlanImageUnderlayFromSegment(
  a: { x: number; y: number },
  b: { x: number; y: number },
  knownLengthMm: number,
): { ok: true; mmPerPx: number } | { ok: false; error: string } {
  const cur = scene.planUnderlay;
  if (!cur) return { ok: false, error: "No plan underlay" };
  if (cur.locked) return { ok: false, error: "Underlay is locked" };
  const known = Number(knownLengthMm);
  if (!Number.isFinite(known) || known < 1) {
    return { ok: false, error: "Enter a known length ≥ 1 mm" };
  }
  const nw = cur.naturalWidthPx ?? 0;
  const nh = cur.naturalHeightPx ?? 0;
  const origin = planUnderlayWorldOrigin(cur);
  const ox = cur.offsetX ?? 0;
  const oy = cur.offsetY ?? 0;
  if (nw > 0 && nh > 0 && cur.widthMm > 0 && cur.heightMm > 0) {
    const ax = ((a.x - origin.x) / cur.widthMm) * nw;
    const ay = ((a.y - origin.y) / cur.heightMm) * nh;
    const bx = ((b.x - origin.x) / cur.widthMm) * nw;
    const by = ((b.y - origin.y) / cur.heightMm) * nh;
    const pixelDist = Math.hypot(bx - ax, by - ay);
    if (pixelDist < 1e-3) {
      return { ok: false, error: "Calibration segment too short" };
    }
    const mmPerPx = known / pixelDist;
    if (!setPlanImageUnderlayMmPerPx(mmPerPx)) {
      return { ok: false, error: "Scale rejected" };
    }
    return { ok: true, mmPerPx };
  }
  const worldDist = Math.hypot(b.x - a.x, b.y - a.y);
  if (worldDist < 1e-3) {
    return { ok: false, error: "Calibration segment too short" };
  }
  const factor = known / worldDist;
  const cx = origin.x + cur.widthMm / 2;
  const cy = origin.y + cur.heightMm / 2;
  const widthMm = Math.max(10, cur.widthMm * factor);
  const heightMm = Math.max(10, cur.heightMm * factor);
  const mmPerPx =
    cur.mmPerPx && cur.mmPerPx > 0
      ? cur.mmPerPx * factor
      : widthMm / Math.max(1, nw || widthMm);
  if (
    !setPlanImageUnderlay({
      ...cur,
      widthMm,
      heightMm,
      x: cx - widthMm / 2 - ox,
      y: cy - heightMm / 2 - oy,
      mmPerPx,
    })
  ) {
    return { ok: false, error: "Scale rejected" };
  }
  return { ok: true, mmPerPx };
}

/** Read image file → data URL underlay sized to room bounds (or 4000×3000). */
export async function importPlanImageUnderlayFile(
  file: File,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!file.type.startsWith("image/")) {
    return {
      ok: false,
      error:
        file.type === "application/pdf"
          ? "PDF underlay not rasterized in-browser — export a PNG/JPEG first (honesty: no PDF engine)."
          : "Choose a PNG, JPEG, or WebP image.",
    };
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });
  if (!dataUrl.startsWith("data:image/")) {
    return { ok: false, error: "Could not decode image data URL" };
  }
  if (dataUrl.length > MAX_PLAN_UNDERLAY_DATA_URL) {
    return {
      ok: false,
      error: "Image too large for project embed (max ~2.5MB data URL)",
    };
  }
  const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error("Image decode failed"));
    img.src = dataUrl;
  });
  const bounds = (() => {
    if (scene.walls.length === 0) return { minX: 0, minY: 0, maxX: 4000, maxY: 3000 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const w of scene.walls) {
      minX = Math.min(minX, w.start.x, w.end.x);
      minY = Math.min(minY, w.start.y, w.end.y);
      maxX = Math.max(maxX, w.start.x, w.end.x);
      maxY = Math.max(maxY, w.start.y, w.end.y);
    }
    return { minX, minY, maxX, maxY };
  })();
  const roomW = Math.max(500, bounds.maxX - bounds.minX);
  const roomH = Math.max(500, bounds.maxY - bounds.minY);
  const aspect = dims.w / dims.h;
  let widthMm = roomW;
  let heightMm = widthMm / aspect;
  if (heightMm > roomH) {
    heightMm = roomH;
    widthMm = heightMm * aspect;
  }
  const mmPerPx = widthMm / Math.max(1, dims.w);
  const ok = setPlanImageUnderlay({
    dataUrl,
    fileName: file.name,
    opacity: 0.45,
    x: bounds.minX,
    y: bounds.minY,
    widthMm,
    heightMm,
    offsetX: 0,
    offsetY: 0,
    visible: true,
    naturalWidthPx: dims.w,
    naturalHeightPx: dims.h,
    mmPerPx,
    locked: false,
  });
  return ok
    ? { ok: true }
    : { ok: false, error: "Underlay rejected (size limit)" };
}

export function setDrawingDefaults(defaults: DrawingDefaults): boolean {
  const next = normalizeDrawingDefaults(defaults);
  if (!next) return false;
  commit({ ...scene, drawingDefaults: next });
  return true;
}

export function setRoomName(roomName: string) {
  const name = roomName.trim() || scene.roomName;
  if (name === scene.roomName) return;
  commit({ ...scene, roomName: name });
}

/** Multi-room: list spaces for tabs (always ≥1, even on legacy single-room). */
export function listSpaces(): CadSpaceListItem[] {
  return listCadSpaces(scene);
}

/**
 * Multi-room: switch active space (parks current walls/objects).
 * Saves leaving space's layer preset + viewpoint; restores target's bookmark.
 */
export function switchSpace(spaceId: string): boolean {
  const base = ensureSpaceBookkeeping(scene);
  const leavingId = base.activeSpaceId;
  const liveViewpointId =
    usePerspectiveStore.getState().activeViewpointId ??
    base.activeViewpointId ??
    null;
  let prepared = base;
  if (leavingId) {
    prepared = withSpaceViewBookmark(
      base,
      leavingId,
      captureSpaceViewBookmark(base, liveViewpointId),
    );
  }

  const switched = switchCadSpace(prepared, spaceId);
  if (!switched) return false;

  const targetBm = switched.spaceViewBookmarks?.[spaceId];
  let next = switched;
  if (targetBm?.layerPresetId) {
    const preset = resolveLayerPreset(
      targetBm.layerPresetId,
      next.customLayerPresets,
    );
    if (preset) {
      next = {
        ...next,
        layers: { ...DEFAULT_PLAN_LAYERS, ...preset.layers },
        activeLayerPresetId: preset.id,
      };
      persistLastLayerPresetId(preset.id);
    }
  }

  const prevObjects = scene.objects;
  commit(ensureFinishes(next), "Change space");
  revokeOrphanGltfUrls(prevObjects, scene.objects);

  if (targetBm?.viewpointId) {
    const persp = usePerspectiveStore.getState();
    if (persp.viewpoints.some((v) => v.id === targetBm.viewpointId)) {
      persp.goToViewpoint(targetBm.viewpointId);
    }
  }
  return true;
}

/** Multi-room: add empty named space and switch to it. */
export function addSpace(name?: string): string {
  const { scene: next, id } = addCadSpace(scene, name);
  const prevObjects = scene.objects;
  commit(ensureFinishes(next));
  revokeOrphanGltfUrls(prevObjects, scene.objects);
  return id;
}

/** Multi-room: duplicate active space geometry into a new space. */
export function duplicateSpace(name?: string): string {
  const { scene: next, id } = duplicateCadSpace(scene, name);
  const prevObjects = scene.objects;
  commit(ensureFinishes(next));
  revokeOrphanGltfUrls(prevObjects, scene.objects);
  return id;
}

/** Multi-room: rename space by id (active updates roomName). */
export function renameSpace(spaceId: string, name?: string): boolean {
  const label =
    name ??
    window.prompt(
      "Space name",
      listCadSpaces(scene).find((s) => s.id === spaceId)?.name ?? scene.roomName,
    );
  if (label == null) return false;
  const next = renameCadSpace(scene, spaceId, label);
  if (!next) return false;
  commit(next);
  return true;
}

/** Multi-room: delete space (keeps ≥1). Switches away if deleting active. */
export function deleteSpace(spaceId?: string): boolean {
  const id = spaceId ?? scene.activeSpaceId;
  const target =
    id ||
    listCadSpaces(scene).find((s) => s.active)?.id ||
    null;
  if (!target) return false;
  const spaces = listCadSpaces(scene);
  if (spaces.length <= 1) return false;
  const label = spaces.find((s) => s.id === target)?.name ?? "this space";
  if (!window.confirm(`Delete space “${label}”? Walls and objects in it will be removed.`)) {
    return false;
  }
  const next = deleteCadSpace(scene, target);
  if (!next) return false;
  const prevObjects = scene.objects;
  commit(ensureFinishes(next));
  revokeOrphanGltfUrls(prevObjects, scene.objects);
  return true;
}

/** Named starter rooms (galley / L / U / island) — replaces active space only. */
export function applyRoomTemplate(
  templateId: RoomTemplateId,
  opts?: { confirm?: boolean },
): boolean {
  const info = getRoomTemplate(templateId);
  if (!info) return false;
  if (opts?.confirm !== false) {
    const ok = window.confirm(
      `Replace active space with “${info.name}” starter room?\n\n` +
        `${info.description}.\n\n` +
        "Walls and cabinets in the active space will be replaced. " +
        "Other spaces are unchanged.\n\n" +
        "Local CadShell templates — not a manufacturer space library.",
    );
    if (!ok) return false;
  }
  const next = applyRoomTemplateToScene(scene, templateId);
  if (!next) return false;
  const prevObjects = scene.objects;
  commit(ensureFinishes(next));
  revokeOrphanGltfUrls(prevObjects, scene.objects);
  return true;
}

export { listRoomTemplates, getRoomTemplate };
export type { RoomTemplateId };

export function setRoomHeightMm(heightMm: number) {
  const h = Math.max(1800, Math.min(4000, Math.round(heightMm)));
  if (h === scene.roomHeightMm) return;
  const walls = scene.walls.map((w) => ({ ...w, height: h }));
  const next: CadScene = { ...scene, roomHeightMm: h, walls };
  commit({
    ...next,
    objects: reseatCeilingObjects(next.objects, next),
  });
}

export function getSlopingCeiling(): SlopingCeiling {
  return (
    scene.slopingCeiling ??
    createDefaultSlopingCeiling(scene.activeWallId ?? scene.walls[0]?.id ?? null)
  );
}

/** Patch sloping ceiling; reseats ceiling objects to the new underside. */
export function setSlopingCeiling(patch: Partial<SlopingCeiling>): void {
  const current = getSlopingCeiling();
  let nextSc: SlopingCeiling = { ...current, ...patch };

  // Keep angle ↔ rise/run in sync when one side changes.
  if (
    patch.riseMm != null ||
    patch.runMm != null ||
    (patch.angleDeg != null && patch.riseMm == null && patch.runMm == null)
  ) {
    if (patch.riseMm != null || patch.runMm != null) {
      const rise = Math.max(0, nextSc.riseMm);
      const run = Math.max(1, nextSc.runMm);
      nextSc = {
        ...nextSc,
        riseMm: rise,
        runMm: run,
        angleDeg: (Math.atan(rise / run) * 180) / Math.PI,
      };
    } else if (patch.angleDeg != null) {
      const ang = Math.max(0, Math.min(60, patch.angleDeg));
      const run = Math.max(1, nextSc.runMm || 1000);
      nextSc = {
        ...nextSc,
        angleDeg: ang,
        runMm: run,
        riseMm: Math.round(run * Math.tan((ang * Math.PI) / 180)),
      };
    }
  }

  nextSc = normalizeSlopingCeiling(nextSc);
  const nextScene: CadScene = { ...scene, slopingCeiling: nextSc };
  commit({
    ...nextScene,
    objects: reseatCeilingObjects(nextScene.objects, nextScene),
  });
}

export function setCeilingPitchMode(mode: CeilingPitchMode): void {
  const highWallId =
    getSlopingCeiling().highWallId ??
    scene.activeWallId ??
    scene.walls[0]?.id ??
    null;
  setSlopingCeiling({
    mode,
    highWallId,
  });
}

/** Prompt-friendly editor for angle or rise:run. */
export function editSlopingCeilingDialog(): boolean {
  const sc = getSlopingCeiling();
  const modeRaw = window.prompt(
    "Ceiling pitch mode: flat | single | dual",
    sc.mode,
  );
  if (modeRaw == null) return false;
  const mode = modeRaw.trim().toLowerCase();
  if (mode !== "flat" && mode !== "single" && mode !== "dual") return false;

  if (mode === "flat") {
    setSlopingCeiling({ mode: "flat" });
    return true;
  }

  const walls = scene.walls;
  const wallHint = walls.map((w) => w.id).join(", ");
  const highRaw = window.prompt(
    `High wall id (${wallHint})`,
    sc.highWallId ?? scene.activeWallId ?? walls[0]?.id ?? "",
  );
  if (highRaw == null) return false;
  const highWallId = highRaw.trim() || null;

  const useRiseRun = window.confirm(
    "OK = edit rise/run (mm)\nCancel = edit angle (degrees)",
  );
  let angleDeg = sc.angleDeg;
  let riseMm = sc.riseMm;
  let runMm = sc.runMm;
  if (useRiseRun) {
    const riseRaw = window.prompt("Rise (mm)", String(Math.round(sc.riseMm)));
    if (riseRaw == null) return false;
    const runRaw = window.prompt("Run (mm)", String(Math.round(sc.runMm)));
    if (runRaw == null) return false;
    riseMm = Math.max(0, Number(riseRaw) || 0);
    runMm = Math.max(1, Number(runRaw) || 1000);
    angleDeg = (Math.atan(riseMm / runMm) * 180) / Math.PI;
  } else {
    const angRaw = window.prompt(
      "Pitch angle (degrees)",
      String(Math.round(pitchAngleDeg(sc) * 10) / 10),
    );
    if (angRaw == null) return false;
    angleDeg = Math.max(0, Math.min(60, Number(angRaw) || 0));
    runMm = Math.max(1, sc.runMm || 1000);
    riseMm = Math.round(runMm * Math.tan((angleDeg * Math.PI) / 180));
  }

  let highWallIdB = sc.highWallIdB ?? null;
  if (mode === "dual") {
    const bRaw = window.prompt(
      `Second high wall id (optional; blank = auto opposite)\n${wallHint}`,
      sc.highWallIdB ?? "",
    );
    if (bRaw == null) return false;
    highWallIdB = bRaw.trim() || null;
  }

  setSlopingCeiling({
    mode: mode as CeilingPitchMode,
    highWallId,
    highWallIdB: highWallIdB ?? undefined,
    angleDeg,
    riseMm,
    runMm,
  });
  return true;
}

/** Add or replace a flat ceiling height zone; reseats ceiling objects. */
export function addCeilingHeightZone(
  zone: CeilingHeightZone | Omit<CeilingHeightZone, "id"> & { id?: string },
): string | null {
  const normalized = normalizeCeilingHeightZone({
    id: zone.id ?? `ceil-zone-${Date.now().toString(36)}`,
    ...zone,
  });
  if (!normalized) return null;
  const list = [...(scene.ceilingHeightZones ?? [])];
  const idx = list.findIndex((z) => z.id === normalized.id);
  if (idx >= 0) list[idx] = normalized;
  else list.push(normalized);
  const nextScene: CadScene = { ...scene, ceilingHeightZones: list };
  commit({
    ...nextScene,
    objects: reseatCeilingObjects(nextScene.objects, nextScene),
    selectedId: normalized.id,
    selectedIds: [normalized.id],
  });
  return normalized.id;
}

/** Draw a flat ceiling height zone from two plan corners. */
export function addCeilingHeightZoneFromRect(
  a: Vec2,
  b: Vec2,
  opts?: { heightMm?: number; label?: string },
): string | null {
  const heightMm = opts?.heightMm ?? scene.roomHeightMm;
  const zone = buildCeilingHeightZoneFromRect(a, b, heightMm, {
    label: opts?.label,
  });
  if (!zone) return null;
  return addCeilingHeightZone(zone);
}

export function updateCeilingHeightZone(
  id: string,
  patch: Partial<
    Pick<
      CeilingHeightZone,
      "minX" | "minY" | "maxX" | "maxY" | "heightMm" | "label"
    >
  >,
): boolean {
  const list = scene.ceilingHeightZones ?? [];
  const idx = list.findIndex((z) => z.id === id);
  if (idx < 0) return false;
  const next = normalizeCeilingHeightZone({ ...list[idx]!, ...patch });
  if (!next) return false;
  const ceilingHeightZones = [...list];
  ceilingHeightZones[idx] = next;
  const nextScene: CadScene = { ...scene, ceilingHeightZones };
  commit({
    ...nextScene,
    objects: reseatCeilingObjects(nextScene.objects, nextScene),
  });
  return true;
}

export function removeCeilingHeightZone(id: string): boolean {
  const list = scene.ceilingHeightZones ?? [];
  if (!list.some((z) => z.id === id)) return false;
  const nextScene: CadScene = {
    ...scene,
    ceilingHeightZones: list.filter((z) => z.id !== id),
    selectedId: scene.selectedId === id ? null : scene.selectedId,
    selectedIds: (scene.selectedIds ?? []).filter((x) => x !== id),
  };
  commit({
    ...nextScene,
    objects: reseatCeilingObjects(nextScene.objects, nextScene),
  });
  return true;
}

export function getSelectedCeilingHeightZone(): CeilingHeightZone | null {
  const id = scene.selectedId;
  if (!id) return null;
  return (scene.ceilingHeightZones ?? []).find((z) => z.id === id) ?? null;
}

/** Translate a flat ceiling height zone on plan (undoable). */
export function moveCeilingHeightZone(
  id: string,
  dxMm: number,
  dyMm: number,
): boolean {
  const list = scene.ceilingHeightZones ?? [];
  const zone = list.find((z) => z.id === id);
  if (!zone) return false;
  const dx = Math.round(dxMm);
  const dy = Math.round(dyMm);
  if (dx === 0 && dy === 0) return true;
  return updateCeilingHeightZone(id, {
    minX: zone.minX + dx,
    minY: zone.minY + dy,
    maxX: zone.maxX + dx,
    maxY: zone.maxY + dy,
  });
}

/** Duplicate selected / named ceiling height zone with a small plan offset. */
export function duplicateCeilingHeightZone(id: string): string | null {
  const list = scene.ceilingHeightZones ?? [];
  const zone = list.find((z) => z.id === id);
  if (!zone) return null;
  const offset = 200;
  return addCeilingHeightZone({
    minX: zone.minX + offset,
    minY: zone.minY + offset,
    maxX: zone.maxX + offset,
    maxY: zone.maxY + offset,
    heightMm: zone.heightMm,
    label: zone.label,
  });
}

let ceilingZoneDragBaseline: CadScene | null = null;

/** Call once on pointer-down before live ceiling-zone move/resize. */
export function beginCeilingZoneDrag() {
  if (ceilingZoneDragBaseline) return;
  ceilingZoneDragBaseline = cloneScene(scene);
}

/** Live AABB update for a ceiling height zone (no history). */
export function patchCeilingHeightZoneLive(
  id: string,
  patch: Partial<
    Pick<
      CeilingHeightZone,
      "minX" | "minY" | "maxX" | "maxY" | "heightMm" | "label"
    >
  >,
): boolean {
  const list = scene.ceilingHeightZones ?? [];
  const idx = list.findIndex((z) => z.id === id);
  if (idx < 0) return false;
  const next = normalizeCeilingHeightZone({ ...list[idx]!, ...patch });
  if (!next) return false;
  const ceilingHeightZones = [...list];
  ceilingHeightZones[idx] = next;
  const nextScene: CadScene = {
    ...scene,
    ceilingHeightZones,
    selectedId: id,
    selectedIds: [id],
  };
  scene = {
    ...nextScene,
    objects: reseatCeilingObjects(nextScene.objects, nextScene),
  };
  emit();
  return true;
}

export function commitCeilingZoneDrag(label = "Edit ceiling height zone") {
  const baseline = ceilingZoneDragBaseline;
  ceilingZoneDragBaseline = null;
  if (!baseline) return;
  const a = baseline.ceilingHeightZones ?? [];
  const b = scene.ceilingHeightZones ?? [];
  const changed =
    a.length !== b.length ||
    a.some((az, i) => {
      const bz = b[i];
      if (!bz || az.id !== bz.id) return true;
      return (
        az.minX !== bz.minX ||
        az.minY !== bz.minY ||
        az.maxX !== bz.maxX ||
        az.maxY !== bz.maxY ||
        az.heightMm !== bz.heightMm ||
        az.label !== bz.label
      );
    });
  if (!changed) return;
  pushUndoBaseline(baseline, label);
}

export function cancelCeilingZoneDrag() {
  const baseline = ceilingZoneDragBaseline;
  ceilingZoneDragBaseline = null;
  if (!baseline) return;
  scene = baseline;
  emit();
}

export function isCeilingZoneDragActive() {
  return ceilingZoneDragBaseline !== null;
}

/** Place a floor or ceiling object at plan mm (defaults to room center / cursor). */
export function addFloorCeilingObjectAt(
  surface: SurfaceSide,
  subtype: FloorCeilingSubtype,
  xMm?: number,
  yMm?: number,
): string {
  const b = roomBounds(scene);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const x = xMm ?? (scene.cursor.worldX || cx);
  const y = yMm ?? (scene.cursor.worldY || cy);
  const ceilZ = ceilingHeightAt(scene, x, y);
  const obj = buildFloorCeilingObject({
    surface,
    subtype,
    x,
    y,
    roomHeightMm: scene.roomHeightMm,
    ceilingZMm: ceilZ,
  });
  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: {
      ...scene.cursor,
      nextObjectId: obj.id,
      worldX: Math.round(x),
      worldY: Math.round(y),
      heightMm: Math.round(obj.z),
    },
  });
  return obj.id;
}

export function addFloorBeamAt(xMm?: number, yMm?: number): string {
  return addFloorCeilingObjectAt("floor", "beam", xMm, yMm);
}

export function addCeilingBeamAt(xMm?: number, yMm?: number): string {
  return addFloorCeilingObjectAt("ceiling", "beam", xMm, yMm);
}

export function addSoffitAt(xMm?: number, yMm?: number): string {
  return addFloorCeilingObjectAt("ceiling", "soffit", xMm, yMm);
}

export function addFloorHatchAt(xMm?: number, yMm?: number): string {
  return addFloorCeilingObjectAt("floor", "hatch", xMm, yMm);
}

export function setSnapEnabled(enabled: boolean) {
  if (scene.snapEnabled === enabled) return;
  scene = { ...scene, snapEnabled: enabled };
  emit();
}

export function setSnapMm(snapMm: number) {
  const step = Math.max(1, Math.min(500, Math.round(snapMm)));
  if (step === scene.snapMm) return;
  scene = { ...scene, snapMm: step };
  emit();
}

export function setLayerVisible(layer: PlanLayerId, visible: boolean) {
  if (scene.layers[layer] === visible) return;
  const layers: PlanLayerVisibility = {
    ...scene.layers,
    [layer]: visible,
  };
  const matched = matchBuiltinLayerPreset(layers);
  const activeLayerPresetId: LayerPresetId = matched ?? "custom";
  scene = {
    ...scene,
    layers,
    activeLayerPresetId,
  };
  persistLastLayerPresetId(activeLayerPresetId);
  emit();
}

export function toggleLayerVisible(layer: PlanLayerId) {
  setLayerVisible(layer, !scene.layers[layer]);
}

/** Apply a named layer preset (builtin or custom) in one click. */
export function applyLayerPreset(presetId: string): boolean {
  const preset = resolveLayerPreset(presetId, scene.customLayerPresets);
  if (!preset) return false;
  const layers: PlanLayerVisibility = {
    ...DEFAULT_PLAN_LAYERS,
    ...preset.layers,
  };
  scene = {
    ...scene,
    layers,
    activeLayerPresetId: preset.id,
  };
  persistLastLayerPresetId(preset.id);
  emit();
  return true;
}

export function getActiveLayerPresetId(): string | null {
  return scene.activeLayerPresetId ?? null;
}

/**
 * Persist current visibility as a custom named preset.
 * Writes localStorage + CadScene.customLayerPresets for .scproj portability.
 */
export function saveCurrentLayersAsPreset(name: string): string {
  const preset = saveCustomLayerPreset(name, scene.layers);
  const lib = [...(scene.customLayerPresets ?? [])].filter(
    (p) => p.id !== preset.id && !isBuiltinLayerPresetId(p.id),
  );
  lib.push({ ...preset, layers: { ...preset.layers }, custom: true });
  scene = {
    ...scene,
    activeLayerPresetId: preset.id,
    customLayerPresets: lib,
  };
  persistLastLayerPresetId(preset.id);
  emit();
  return preset.id;
}

/** Remove a custom layer preset from localStorage + project library. */
export function deleteCurrentLayersPreset(id: string): boolean {
  if (isBuiltinLayerPresetId(id)) return false;
  const ok = deleteCustomLayerPreset(id);
  const prevLib = scene.customLayerPresets ?? [];
  const lib = prevLib.filter((p) => p.id !== id);
  const removedFromScene = lib.length !== prevLib.length;
  const nextActive =
    scene.activeLayerPresetId === id ? "all" : scene.activeLayerPresetId;
  scene = {
    ...scene,
    activeLayerPresetId: nextActive,
    customLayerPresets: lib,
  };
  if (nextActive) persistLastLayerPresetId(nextActive);
  emit();
  return ok || removedFromScene;
}

export function listSpaceBookmarks(): SpaceBookmark[] {
  return Array.isArray(scene.spaceBookmarks)
    ? scene.spaceBookmarks.map((b) => ({ ...b }))
    : [];
}

/**
 * Save a named space bookmark (active space + camera/viewpoint + layer preset).
 * Persists on CadScene / .scproj.
 */
export function saveSpaceBookmark(name?: string): string | null {
  const liveViewpointId =
    usePerspectiveStore.getState().activeViewpointId ??
    scene.activeViewpointId ??
    null;
  const label =
    name?.trim() ||
    window.prompt(
      "Space bookmark name",
      scene.roomName?.trim() || "Space bookmark",
    );
  if (label == null || !label.trim()) return null;
  const bm = createSpaceBookmarkFromScene(scene, label.trim(), {
    viewpointId: liveViewpointId,
  });
  if (!bm) return null;
  const next = [
    ...(scene.spaceBookmarks ?? []).filter((b) => b.id !== bm.id),
    bm,
  ];
  commit(
    {
      ...scene,
      spaceBookmarks: next,
      activeViewpointId: liveViewpointId,
    },
    "Save space bookmark",
  );
  return bm.id;
}

/** Apply a named space bookmark: switch space, restore layers + viewpoint. */
export function applySpaceBookmark(id: string): boolean {
  const bm = (scene.spaceBookmarks ?? []).find((b) => b.id === id);
  if (!bm) return false;

  const base = ensureSpaceBookkeeping(scene);
  const activeId = base.activeSpaceId;
  if (bm.spaceId !== activeId) {
    if (!listCadSpaces(base).some((s) => s.id === bm.spaceId)) return false;
    if (!switchSpace(bm.spaceId)) return false;
  }

  if (bm.layerPresetId) {
    applyLayerPreset(bm.layerPresetId);
  }

  if (bm.viewpointId) {
    const persp = usePerspectiveStore.getState();
    if (persp.viewpoints.some((v) => v.id === bm.viewpointId)) {
      persp.goToViewpoint(bm.viewpointId);
      scene = {
        ...scene,
        activeViewpointId: bm.viewpointId,
      };
      emit();
    }
  }
  return true;
}

export function deleteSpaceBookmark(id: string): boolean {
  const prev = scene.spaceBookmarks ?? [];
  const next = prev.filter((b) => b.id !== id);
  if (next.length === prev.length) return false;
  commit({ ...scene, spaceBookmarks: next }, "Delete space bookmark");
  return true;
}

/**
 * Apply named install dim / leader style (builtin or custom). Wave 13 · W13-C.
 * Arrow / text size apply at plan/print render; offset is baked on regenerate —
 * when fitting-plan dims already exist, regenerates so offset takes effect.
 */
export function applyInstallDimStyle(styleId: string): boolean {
  const preset = resolveInstallDimStylePreset(
    styleId,
    scene.installDimStyleLibrary,
  );
  if (!preset) return false;
  const nextScene: CadScene = {
    ...scene,
    activeInstallDimStyleId: preset.id,
  };
  const hasDims = (scene.installDimAnnotations ?? []).length > 0;
  scene = hasDims
    ? {
        ...nextScene,
        installDimAnnotations: buildFittingPlanDims(nextScene),
        layers: { ...nextScene.layers, install: true, dimensions: true },
      }
    : nextScene;
  persistLastInstallDimStyleId(preset.id);
  emit();
  return true;
}

export function getActiveInstallDimStyleId(): string | null {
  return scene.activeInstallDimStyleId ?? null;
}

/** Persist a custom install dim style to localStorage + .scproj library. */
export function saveInstallDimStylePreset(
  name: string,
  style: InstallDimStyle,
  id?: string,
): string {
  const preset = saveCustomInstallDimStyle(name, style, id);
  const lib = [...(scene.installDimStyleLibrary ?? [])].filter(
    (p) => p.id !== preset.id && !isBuiltinInstallDimStyleId(p.id),
  );
  lib.push({ ...preset });
  scene = {
    ...scene,
    activeInstallDimStyleId: preset.id,
    installDimStyleLibrary: lib,
  };
  persistLastInstallDimStyleId(preset.id);
  emit();
  return preset.id;
}

export function deleteInstallDimStylePreset(id: string): boolean {
  if (isBuiltinInstallDimStyleId(id)) return false;
  const ok = deleteCustomInstallDimStyle(id);
  const lib = (scene.installDimStyleLibrary ?? []).filter((p) => p.id !== id);
  const nextActive =
    scene.activeInstallDimStyleId === id
      ? "standard"
      : (scene.activeInstallDimStyleId ?? "standard");
  scene = {
    ...scene,
    activeInstallDimStyleId: nextActive,
    installDimStyleLibrary: lib,
  };
  persistLastInstallDimStyleId(nextActive);
  emit();
  return ok || true;
}

export function objectKindLayer(kind: SceneObjectKind): PlanLayerId | null {
  switch (kind) {
    case "cabinet":
      return "cabinets";
    case "appliance":
      return "appliances";
    case "door":
    case "window":
    case "niche":
      return "doors";
    case "island":
      return "islands";
    case "hood":
      return "hoods";
    case "worktop":
      return "worktops";
    case "plinth":
    case "skirting":
    case "filler":
    case "cornice":
    case "lightPelmet":
      return "coverings";
    case "ceilingLight":
    case "spotLight":
    case "underCabinetLight":
    case "plinthLight":
    case "handleLed":
    case "vitrineLight":
    case "underShelfLight":
      return "lights";
    case "floorObject":
    case "ceilingObject":
      return "floorCeiling";
    case "decor":
      return null;
    case "mesh":
      return "cabinets";
    default:
      return null;
  }
}

export function isObjectLayerVisible(obj: SceneObject): boolean {
  const layer = objectKindLayer(obj.kind);
  if (!layer) return true;
  return scene.layers[layer] !== false;
}

export function getSelectedObject() {
  const id = scene.selectedId;
  if (!id) return null;
  return scene.objects.find((o) => o.id === id) ?? null;
}

/** One undo step. When `silent`, caller owns toast + emit. */
function undoOnce(silent: boolean): string | null {
  if (undoStack.length === 0) return null;
  const prev = undoStack[undoStack.length - 1]!;
  const label =
    undoLabels[undoLabels.length - 1] ?? describeSceneChange(prev, scene);
  redoStack = [...redoStack, cloneScene(scene)];
  redoLabels = [...redoLabels, label];
  scene = prev;
  undoStack = undoStack.slice(0, -1);
  undoLabels = undoLabels.slice(0, -1);
  if (!silent) showHistoryToast("undo", label);
  return label;
}

/** One redo step. When `silent`, caller owns toast + emit. */
function redoOnce(silent: boolean): string | null {
  if (redoStack.length === 0) return null;
  const next = redoStack[redoStack.length - 1]!;
  const label =
    redoLabels[redoLabels.length - 1] ?? describeSceneChange(scene, next);
  undoStack = [...undoStack, cloneScene(scene)];
  undoLabels = [...undoLabels, label];
  scene = next;
  redoStack = redoStack.slice(0, -1);
  redoLabels = redoLabels.slice(0, -1);
  if (!silent) showHistoryToast("redo", label);
  return label;
}

export function undo() {
  const label = undoOnce(false);
  if (label == null) return false;
  emit();
  emitHistory();
  return true;
}

export function redo() {
  const label = redoOnce(false);
  if (label == null) return false;
  emit();
  emitHistory();
  return true;
}

export function selectAllObjects() {
  const ids = scene.objects.map((o) => o.id);
  if (ids.length === 0) return;
  const primary = ids[0]!;
  commit({
    ...scene,
    selectedId: primary,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: primary },
  });
}

function selectionObjectIds(): string[] {
  const fromMulti = scene.selectedIds ?? [];
  if (fromMulti.length > 0) {
    return fromMulti.filter((id) => scene.objects.some((o) => o.id === id));
  }
  if (scene.selectedId && scene.objects.some((o) => o.id === scene.selectedId)) {
    return [scene.selectedId];
  }
  return [];
}

export function deleteSelected() {
  const ids = selectionObjectIds();
  if (ids.length === 0) {
    const id = scene.selectedId;
    if (id && scene.walls.some((w) => w.id === id)) {
      return deleteWall(id);
    }
    if (id && (scene.installSymbols ?? []).some((s) => s.id === id)) {
      return deleteInstallSymbol(id);
    }
    if (id && (scene.pipeRuns ?? []).some((p) => p.id === id)) {
      return deletePipeRun(id);
    }
    if (id && (scene.installReferencePoints ?? []).some((r) => r.id === id)) {
      return deleteInstallReferencePoint(id);
    }
    if (id && (scene.cameraPath?.points ?? []).some((p) => p.id === id)) {
      return deleteCameraPathPoint(id);
    }
    if (id && (scene.sectionPlanes ?? []).some((p) => p.id === id)) {
      return deleteSectionPlane(id);
    }
    if (id && (scene.tileAreas ?? []).some((t) => t.id === id)) {
      return removeTileArea(id);
    }
    if (id && (scene.ceilingHeightZones ?? []).some((z) => z.id === id)) {
      return removeCeilingHeightZone(id);
    }
    if (id && (scene.wallFeatures ?? []).some((f) => f.id === id)) {
      return removeWallFeature(id);
    }
    if (id && (scene.annotations ?? []).some((a) => a.id === id)) {
      return deleteAnnotation(id);
    }
    return false;
  }
  const remove = new Set(ids);
  const removed = scene.objects.filter((o) => remove.has(o.id));
  const removedWorktop = removed.some((o) => o.kind === "worktop");
  let objects = scene.objects.filter((o) => !remove.has(o.id));
  if (removedWorktop) objects = recomputeAllWorktopJoints(objects);
  commit({
    ...scene,
    objects,
    selectedId: null,
    selectedIds: [],
    cursor: { ...scene.cursor, nextObjectId: null },
  });
  revokeOrphanGltfUrls(removed, objects);
  return true;
}

/** Delete a specific scene object by id (Imported models list). */
export function deleteObjectById(id: string): boolean {
  if (scene.walls.some((w) => w.id === id)) return false;
  const removed = scene.objects.filter((o) => o.id === id);
  if (removed.length === 0) return false;
  let objects = scene.objects.filter((o) => o.id !== id);
  if (removed.some((o) => o.kind === "worktop")) {
    objects = recomputeAllWorktopJoints(objects);
  }
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  const selectedId =
    scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId;
  commit({
    ...scene,
    objects,
    selectedId,
    selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: selectedId,
    },
  });
  revokeOrphanGltfUrls(removed, objects);
  return true;
}

function wallLen(w: Wall): number {
  return Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
}

function nextWallId(): string {
  return `wall-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
}

/** Append a wall segment (mm). Records undo. Returns new wall id or null if degenerate. */
export function addWall(
  start: Vec2,
  end: Vec2,
  opts?: Partial<Pick<Wall, "thickness" | "height" | "name" | "boundary">>,
): string | null {
  const len = Math.hypot(end.x - start.x, end.y - start.y);
  if (len < 1) return null;
  const n = scene.walls.length + 1;
  const wall: Wall = {
    id: nextWallId(),
    name: opts?.name ?? `Wall ${n}`,
    start: { x: start.x, y: start.y },
    end: { x: end.x, y: end.y },
    thickness: opts?.thickness ?? 100,
    height: opts?.height ?? scene.roomHeightMm,
    boundary: opts?.boundary,
  };
  commit({
    ...scene,
    walls: [...scene.walls, wall],
    selectedId: wall.id,
    selectedIds: [wall.id],
    activeWallId: wall.id,
    cursor: { ...scene.cursor, wallId: wall.id },
  });
  return wall.id;
}

export function setWallBoundary(wallId: string, boundary: Wall["boundary"]): void {
  const current = scene.walls.find((wall) => wall.id === wallId);
  if (!current || current.boundary === boundary) return;
  commit({
    ...scene,
    walls: scene.walls.map((wall) => wall.id === wallId ? { ...wall, boundary } : wall),
  });
}

/**
 * Wave 13 · Lane B — append an interior false wall / partition segment.
 * Returns new wall id or null if degenerate.
 */
export function addFalseWall(
  start: Vec2,
  end: Vec2,
  opts?: {
    name?: string;
    thickness?: number;
    height?: number;
    finish?: FinishRef;
    falseWall?: Partial<FalseWallMeta>;
  },
): string | null {
  const built = buildFalseWallSegment(start, end, {
    name: opts?.name,
    thickness: opts?.thickness,
    height: opts?.height ?? scene.roomHeightMm,
    finish: opts?.finish,
    falseWall: opts?.falseWall,
  });
  if (!built) return null;
  const wall: Wall = { ...built, id: nextWallId() };
  commit({
    ...scene,
    walls: [...scene.walls, wall],
    selectedId: wall.id,
    selectedIds: [wall.id],
    activeWallId: wall.id,
    cursor: { ...scene.cursor, wallId: wall.id },
  });
  return wall.id;
}

/** Place a parallel false wall inset from the selected / active host wall. */
export function placeFalseWallOffsetFromSelected(
  spec: FalseWallOffsetSpec,
): string | null {
  const hostId = scene.selectedId ?? scene.activeWallId;
  const host = hostId
    ? scene.walls.find((w) => w.id === hostId) ?? null
    : null;
  if (!host || host.boundary === "virtual") return null;
  const built = offsetFalseWallFromHost(host, scene.walls, {
    ...spec,
    height: spec.height ?? host.height ?? scene.roomHeightMm,
  });
  if (!built) return null;
  const wall: Wall = { ...built, id: nextWallId() };
  commit({
    ...scene,
    walls: [...scene.walls, wall],
    selectedId: wall.id,
    selectedIds: [wall.id],
    activeWallId: wall.id,
    cursor: { ...scene.cursor, wallId: wall.id },
  });
  return wall.id;
}

/** Convert selected wall into a false wall / partition (keeps geometry). */
export function convertSelectedToFalseWall(
  patch?: Partial<FalseWallMeta>,
): boolean {
  const id = scene.selectedId ?? scene.activeWallId;
  if (!id) return false;
  const current = scene.walls.find((w) => w.id === id);
  if (!current || current.boundary === "virtual") return false;
  const nextMeta = defaultFalseWallMeta({
    ...current.falseWall,
    ...patch,
  });
  if (
    current.boundary === "partition" &&
    sameFalseWallMeta(current.falseWall, nextMeta)
  ) {
    return false;
  }
  const thickness =
    current.falseWall || current.boundary === "partition"
      ? current.thickness
      : Math.min(current.thickness, 70);
  commit({
    ...scene,
    walls: scene.walls.map((w) =>
      w.id === id
        ? {
            ...w,
            boundary: "partition" as const,
            thickness,
            name:
              w.boundary === "partition" || w.falseWall
                ? w.name
                : w.name.toLowerCase().includes("false")
                  ? w.name
                  : `False wall (${w.name})`,
            falseWall: nextMeta,
          }
        : w,
    ),
  });
  return true;
}

/** Patch false-wall meta / thickness / height on a wall. */
export function updateFalseWall(
  wallId: string,
  patch: {
    thickness?: number;
    height?: number;
    name?: string;
    falseWall?: Partial<FalseWallMeta> | null;
  },
): boolean {
  const current = scene.walls.find((w) => w.id === wallId);
  if (!current) return false;
  let nextFalse = current.falseWall;
  if (patch.falseWall === null) {
    nextFalse = undefined;
  } else if (patch.falseWall) {
    nextFalse = defaultFalseWallMeta({
      ...current.falseWall,
      ...patch.falseWall,
    });
  }
  const next: Wall = {
    ...current,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.thickness !== undefined
      ? { thickness: Math.max(20, Math.round(patch.thickness)) }
      : {}),
    ...(patch.height !== undefined
      ? { height: Math.max(100, Math.round(patch.height)) }
      : {}),
    boundary:
      nextFalse || current.boundary === "partition"
        ? "partition"
        : current.boundary,
  };
  if (nextFalse) next.falseWall = nextFalse;
  else delete next.falseWall;
  if (
    next.thickness === current.thickness &&
    next.height === current.height &&
    next.name === current.name &&
    next.boundary === current.boundary &&
    sameFalseWallMeta(current.falseWall, next.falseWall)
  ) {
    return false;
  }
  commit({
    ...scene,
    walls: scene.walls.map((w) => (w.id === wallId ? next : w)),
  });
  return true;
}

export function closeRoomPerimeter(virtual = false): boolean {
  const ends = getRoomBoundary(scene.walls).ends;
  if (!ends) return false;
  const [a, b] = ends;
  const gap = Math.hypot(a.point.x - b.point.x, a.point.y - b.point.y);
  if (gap < 20) {
    const options = { propagateCorners: false, exact: true };
    return setWallEndpoint(a.wallId, a.end, b.point, options) ||
      setWallEndpoint(b.wallId, b.end, a.point, options);
  }
  return !!addWall(a.point, b.point, virtual ? { boundary: "virtual", name: "Open-plan boundary" } : undefined);
}

/** Remove wall; clear object wallId refs; elevation dropdown stays in sync. */
export function deleteWall(wallId: string): boolean {
  if (!scene.walls.some((w) => w.id === wallId)) return false;
  const walls = scene.walls.filter((w) => w.id !== wallId);
  const objects = scene.objects.map((o) =>
    o.wallId === wallId ? { ...o, wallId: null } : o,
  );
  const activeWallId =
    scene.activeWallId === wallId ? (walls[0]?.id ?? null) : scene.activeWallId;
  commit({
    ...scene,
    walls,
    objects,
    selectedId: scene.selectedId === wallId ? null : scene.selectedId,
    selectedIds:
      scene.selectedId === wallId
        ? []
        : (scene.selectedIds ?? []).filter((id) => id !== wallId),
    activeWallId,
    cursor: {
      ...scene.cursor,
      wallId: activeWallId,
      nextObjectId:
        scene.selectedId === wallId ? null : scene.cursor.nextObjectId,
    },
  });
  return true;
}

/** Keep start fixed; stretch end along current direction to lengthMm. Sync openings. */
export function setWallLength(wallId: string, lengthMm: number): boolean {
  const idx = scene.walls.findIndex((w) => w.id === wallId);
  if (idx < 0) return false;
  const wall = scene.walls[idx]!;
  const cur = wallLen(wall);
  if (cur < 1e-6) return false;
  const len = Math.max(MIN_WALL_SEG_MM, lengthMm);
  const ux = (wall.end.x - wall.start.x) / cur;
  const uy = (wall.end.y - wall.start.y) / cur;
  const nextWall: Wall = {
    ...wall,
    end: {
      x: wall.start.x + ux * len,
      y: wall.start.y + uy * len,
    },
  };
  const centerTById = new Map<string, number>();
  for (const o of scene.objects) {
    if (isOpeningKind(o.kind) && o.wallId === wallId) {
      centerTById.set(o.id, projectOpeningOnWall(wall, o));
    }
  }
  const walls = [...scene.walls];
  walls[idx] = nextWall;
  const objects = reseatOpeningsOnWall(nextWall, scene.objects, centerTById);
  const clamped = clampWallAttachments(
    nextWall,
    scene.tileAreas ?? [],
    scene.wallFeatures ?? [],
  );
  commit({
    ...scene,
    walls,
    objects,
    tileAreas: clamped.tileAreas,
    wallFeatures: clamped.wallFeatures,
    selectedId: wallId,
    selectedIds: [wallId],
    activeWallId: wallId,
  });
  return true;
}

/** Move a wall endpoint (world mm). Propagates shared corners by default. */
export function setWallEndpoint(
  wallId: string,
  which: WallEnd,
  point: Vec2,
  opts?: { propagateCorners?: boolean; exact?: boolean },
): boolean {
  const moved = applyEndpointMove(scene, wallId, which, point, opts);
  if (!moved) return false;
  commit({
    ...scene,
    walls: moved.walls,
    objects: moved.objects,
    tileAreas: moved.tileAreas,
    wallFeatures: moved.wallFeatures,
    selectedId: wallId,
    selectedIds: [wallId],
    activeWallId: wallId,
  });
  return true;
}

/** Baseline for wall-endpoint drag (one undo on commit). */
let wallEndpointDragBaseline: CadScene | null = null;

export function beginWallEndpointDrag() {
  if (wallEndpointDragBaseline || objectDragBaseline) return;
  wallEndpointDragBaseline = cloneScene(scene);
}

export function patchWallEndpointLive(
  wallId: string,
  which: WallEnd,
  point: Vec2,
  opts?: { propagateCorners?: boolean },
): boolean {
  const moved = applyEndpointMove(scene, wallId, which, point, opts);
  if (!moved) return false;
  scene = {
    ...scene,
    walls: moved.walls,
    objects: moved.objects,
    tileAreas: moved.tileAreas,
    wallFeatures: moved.wallFeatures,
    selectedId: wallId,
    selectedIds: [wallId],
    activeWallId: wallId,
  };
  emit();
  return true;
}

export function commitWallEndpointDrag() {
  const baseline = wallEndpointDragBaseline;
  wallEndpointDragBaseline = null;
  if (!baseline) return;
  const changed =
    baseline.walls.length !== scene.walls.length ||
    baseline.walls.some((bw, i) => {
      const w = scene.walls[i];
      if (!w || w.id !== bw.id) return true;
      return (
        w.start.x !== bw.start.x ||
        w.start.y !== bw.start.y ||
        w.end.x !== bw.end.x ||
        w.end.y !== bw.end.y
      );
    });
  if (!changed) return;
  pushUndoBaseline(baseline, "Edit wall");
}

export function cancelWallEndpointDrag() {
  const baseline = wallEndpointDragBaseline;
  wallEndpointDragBaseline = null;
  if (!baseline) return;
  scene = baseline;
  emit();
}

export function isWallEndpointDragActive(): boolean {
  return wallEndpointDragBaseline !== null;
}

/**
 * Split wall at along-mm from start (or world point). First half keeps id so
 * sloping highWallId / survey refs stay stable.
 */
export function splitWall(
  wallId: string,
  alongOrPoint: number | Vec2,
): string | null {
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const alongMm =
    typeof alongOrPoint === "number"
      ? alongOrPoint
      : projectWorldOnWall(wall, alongOrPoint);
  const result = splitWallGeometry(scene, wallId, alongMm);
  if (!result) return null;
  commit({
    ...scene,
    walls: result.walls,
    objects: result.objects,
    tileAreas: result.tileAreas,
    wallFeatures: result.wallFeatures,
    selectedId: wallId,
    selectedIds: [wallId],
    activeWallId: wallId,
  });
  return result.newWallId;
}

/** Prompt for split distance; default mid-span. */
export function splitSelectedWall(): string | null {
  const wall =
    scene.walls.find((w) => w.id === scene.selectedId) ??
    scene.walls.find((w) => w.id === scene.activeWallId);
  if (!wall) return null;
  const cur = Math.round(wallLen(wall));
  const mid = Math.round(cur / 2);
  if (typeof window === "undefined") return splitWall(wall.id, mid);
  const raw = window.prompt(
    `Split "${wall.name}" at mm from start (50…${cur - 50})`,
    String(mid),
  );
  if (raw == null) return null;
  const next =
    parseCalculatorExpression(raw) ?? Number.parseFloat(raw);
  if (!Number.isFinite(next)) return null;
  return splitWall(wall.id, Math.round(next));
}

/** Join two walls; remaps openings. Fixes sloping refs that pointed at removed id. */
export function joinWalls(wallIdA: string, wallIdB: string): string | null {
  const prefer =
    scene.selectedId === wallIdA || scene.selectedId === wallIdB
      ? scene.selectedId
      : wallIdA;
  const result = joinWallGeometry(scene, wallIdA, wallIdB, prefer ?? undefined);
  if (!result) return null;
  let slopingCeiling = scene.slopingCeiling;
  if (slopingCeiling) {
    const sc = { ...slopingCeiling };
    let changed = false;
    if (sc.highWallId === result.removedId) {
      sc.highWallId = result.keptId;
      changed = true;
    }
    if (sc.highWallIdB === result.removedId) {
      sc.highWallIdB = result.keptId;
      changed = true;
    }
    if (changed) slopingCeiling = sc;
  }
  const activeWallId =
    scene.activeWallId === result.removedId
      ? result.keptId
      : scene.activeWallId;
  commit({
    ...scene,
    walls: result.walls,
    objects: result.objects,
    tileAreas: result.tileAreas,
    wallFeatures: result.wallFeatures,
    slopingCeiling,
    selectedId: result.keptId,
    selectedIds: [result.keptId],
    activeWallId,
    cursor: {
      ...scene.cursor,
      wallId: result.keptId,
    },
  });
  return result.keptId;
}

/**
 * Join selected wall with another selected wall, or with a colinear neighbor.
 */
export function joinSelectedWalls(): string | null {
  const ids = (scene.selectedIds ?? []).filter((id) =>
    scene.walls.some((w) => w.id === id),
  );
  if (ids.length >= 2) {
    return joinWalls(ids[0]!, ids[1]!);
  }
  const primary =
    scene.walls.find((w) => w.id === scene.selectedId)?.id ??
    scene.activeWallId;
  if (!primary) return null;
  const neighbor = findJoinNeighbor(scene.walls, primary);
  if (!neighbor) return null;
  return joinWalls(primary, neighbor);
}

export function hitTestWallEndpoint(
  wallId: string,
  world: Vec2,
): WallEnd | null {
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  return nearestWallEnd(wall, world);
}

/**
 * Manual laser-entry apply: stretch the selected / active wall edge to lengthMm.
 * No Bluetooth HID / LiDAR — typed mm only.
 */
export function applyLaserLengthToSelectedWall(lengthMm: number): boolean {
  const wall =
    scene.walls.find((w) => w.id === scene.selectedId) ??
    scene.walls.find((w) => w.id === scene.activeWallId) ??
    scene.walls[0];
  if (!wall) return false;
  if (!Number.isFinite(lengthMm) || lengthMm < 50) return false;
  return setWallLength(wall.id, Math.round(lengthMm));
}

/** Resolve selected / active wall for survey laser entry UI. */
export function resolveSurveyTargetWall(): Wall | null {
  return (
    scene.walls.find((w) => w.id === scene.selectedId) ??
    scene.walls.find((w) => w.id === scene.activeWallId) ??
    scene.walls[0] ??
    null
  );
}

export type SurveyLegInput = {
  lengthMm: number;
  /** Exterior turn AFTER this wall (CCW degrees). Default 90. */
  turnDeg?: number;
  label?: string;
};

export type RebuildRoomFromSurveyResult =
  | { ok: true; walls: number; closed: boolean }
  | { ok: false; error: string };

/**
 * Rebuild / replace room polygon from sequential wall lengths + optional turns.
 * Walks CCW from origin; closes to start when the gap is within tolerance.
 * Existing openings are remapped by wall index when counts match; else dropped.
 */
export function rebuildRoomFromSurveyLegs(
  legs: SurveyLegInput[],
  opts?: {
    thickness?: number;
    origin?: Vec2;
    startHeadingDeg?: number;
    closeToleranceMm?: number;
  },
): RebuildRoomFromSurveyResult {
  const parsed = legs
    .map((leg) => ({
      lengthMm: Math.round(leg.lengthMm),
      turnDeg:
        leg.turnDeg != null && Number.isFinite(leg.turnDeg)
          ? leg.turnDeg
          : 90,
      label: leg.label?.trim() || undefined,
    }))
    .filter((leg) => Number.isFinite(leg.lengthMm) && leg.lengthMm >= 50);
  if (parsed.length < 3) {
    return { ok: false, error: "Need at least 3 wall lengths (≥50 mm)" };
  }

  const origin = opts?.origin ?? { x: 0, y: 0 };
  let headingDeg = opts?.startHeadingDeg ?? 0;
  const pts: Vec2[] = [{ x: origin.x, y: origin.y }];
  for (let i = 0; i < parsed.length; i++) {
    const leg = parsed[i]!;
    const rad = (headingDeg * Math.PI) / 180;
    const prev = pts[pts.length - 1]!;
    pts.push({
      x: prev.x + Math.cos(rad) * leg.lengthMm,
      y: prev.y + Math.sin(rad) * leg.lengthMm,
    });
    // Turn after each leg except we still apply turns so heading is ready;
    // last turn is unused for geometry but kept for sequence honesty.
    headingDeg += leg.turnDeg;
  }

  const closeTol = opts?.closeToleranceMm ?? 80;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const gap = Math.hypot(last.x - first.x, last.y - first.y);
  let closed = false;
  if (gap <= closeTol) {
    pts[pts.length - 1] = { x: first.x, y: first.y };
    closed = true;
  } else {
    // Force-close with an implicit closing segment from last → first.
    pts.push({ x: first.x, y: first.y });
    closed = true;
  }

  const wallT = opts?.thickness ?? scene.walls[0]?.thickness ?? 100;
  const wallH = scene.roomHeightMm;
  const rectIds = ["wall-south", "wall-east", "wall-north", "wall-west"];
  const walls: Wall[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 50) continue;
    const id =
      pts.length - 1 === 4 && i < 4
        ? rectIds[i]!
        : `wall-survey-${i + 1}`;
    const name =
      parsed[i]?.label ??
      (pts.length - 1 === 4
        ? ["Wall 1 (South)", "Wall 2 (East)", "Wall 3 (North)", "Wall 4 (West)"][
            i
          ]!
        : `Wall ${i + 1}`);
    walls.push({
      id,
      name,
      start: { x: Math.round(a.x), y: Math.round(a.y) },
      end: { x: Math.round(b.x), y: Math.round(b.y) },
      thickness: wallT,
      height: wallH,
    });
  }
  if (walls.length < 3) {
    return { ok: false, error: "Survey legs did not produce ≥3 walls" };
  }

  const oldWalls = scene.walls;
  const idByIndex = new Map<string, string>();
  for (let i = 0; i < oldWalls.length && i < walls.length; i++) {
    idByIndex.set(oldWalls[i]!.id, walls[i]!.id);
  }
  const keepIds = new Set(walls.map((w) => w.id));

  const objects = scene.objects
    .map((o) => {
      if (!isOpeningKind(o.kind) || !o.wallId) {
        if (o.wallId && !keepIds.has(o.wallId)) {
          const remapped = idByIndex.get(o.wallId);
          return remapped ? { ...o, wallId: remapped } : { ...o, wallId: null };
        }
        return o;
      }
      const newWallId = idByIndex.get(o.wallId) ?? null;
      if (!newWallId) {
        // Drop openings that lost their wall after rebuild.
        return null;
      }
      const newWall = walls.find((w) => w.id === newWallId);
      if (!newWall) return null;
      const oldWall = oldWalls.find((w) => w.id === o.wallId);
      const centerT = oldWall
        ? projectOpeningOnWall(oldWall, o)
        : wallLen(newWall) / 2;
      return buildOpeningOnWall(newWall, o.kind, {
        id: o.id,
        centerT,
        width: o.width,
        height: o.height,
        depth: o.depth,
        z: o.z,
        swing: o.swing,
        name: o.name,
        sku: o.sku,
        color: o.color,
        ...openingFrameOptsFrom(o),
      });
    })
    .filter((o): o is SceneObject => o != null);

  commit({
    ...scene,
    walls,
    objects,
    selectedId: walls[0]?.id ?? null,
    selectedIds: walls[0] ? [walls[0].id] : [],
    activeWallId: walls[0]?.id ?? null,
    cursor: {
      ...scene.cursor,
      wallId: walls[0]?.id ?? null,
      nextObjectId: null,
    },
  });
  return { ok: true, walls: walls.length, closed };
}

/**
 * Apply width / height / sill to a wall opening, re-seating on its wall.
 * Returns false when the opening or wall is missing.
 */
export function applySurveyOpeningDims(
  openingId: string,
  dims: { widthMm?: number; heightMm?: number; sillMm?: number },
): boolean {
  const obj = scene.objects.find((o) => o.id === openingId);
  if (!obj || !isOpeningKind(obj.kind) || !obj.wallId) return false;
  const wall = scene.walls.find((w) => w.id === obj.wallId);
  if (!wall) return false;
  const width =
    dims.widthMm != null && Number.isFinite(dims.widthMm) && dims.widthMm >= 50
      ? Math.round(dims.widthMm)
      : obj.width;
  const height =
    dims.heightMm != null &&
    Number.isFinite(dims.heightMm) &&
    dims.heightMm >= 50
      ? Math.round(dims.heightMm)
      : obj.height;
  const sill =
    dims.sillMm != null && Number.isFinite(dims.sillMm) && dims.sillMm >= 0
      ? Math.round(dims.sillMm)
      : obj.z;
  const centerT = projectOpeningOnWall(wall, obj);
  const next = buildOpeningOnWall(wall, obj.kind, {
    id: obj.id,
    centerT,
    width,
    height,
    depth: obj.depth,
    z: sill,
    swing: obj.swing,
    name: obj.name,
    sku: obj.sku,
    color: obj.color,
    ...openingFrameOptsFrom(obj),
  });
  const objects = scene.objects.map((o) => (o.id === openingId ? next : o));
  commit({
    ...scene,
    objects,
    selectedId: openingId,
    selectedIds: [openingId],
    activeWallId: wall.id,
  });
  return true;
}

/** Snapshot current scene walls as survey leg inputs (length + exterior turn). */
export function sceneWallsToSurveyLegs(): SurveyLegInput[] {
  const walls = scene.walls;
  if (walls.length === 0) return [];
  const legs: SurveyLegInput[] = [];
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]!;
    const next = walls[(i + 1) % walls.length]!;
    const a1 = Math.atan2(w.end.y - w.start.y, w.end.x - w.start.x);
    const a2 = Math.atan2(next.end.y - next.start.y, next.end.x - next.start.x);
    let turn = ((a2 - a1) * 180) / Math.PI;
    while (turn <= -180) turn += 360;
    while (turn > 180) turn -= 360;
    legs.push({
      lengthMm: Math.round(wallLen(w)),
      turnDeg: Math.round(turn * 10) / 10,
      label: w.name,
    });
  }
  return legs;
}

/** Prompt for length of selected / active wall (accepts `=600+20` calculator). */
export function editSelectedWallLength(): boolean {
  const wall =
    scene.walls.find((w) => w.id === scene.selectedId) ??
    scene.walls.find((w) => w.id === scene.activeWallId);
  if (!wall) return false;
  const cur = Math.round(wallLen(wall));
  if (typeof window === "undefined") return false;
  const raw = window.prompt(
    `Wall length for "${wall.name}" (mm; =600+20 ok)`,
    String(cur),
  );
  if (raw == null) return false;
  const next =
    parseCalculatorExpression(raw) ?? Number.parseFloat(raw);
  if (!Number.isFinite(next) || next < 50) return false;
  return setWallLength(wall.id, Math.round(next));
}

/**
 * Prompt for plan nudge of selected object(s). Accepts calculator offsets
 * like `=600+20` for ΔX / ΔY (mm).
 */
export function nudgeSelectedByCalculator(): boolean {
  const ids = selectionObjectIds().filter((id) =>
    scene.objects.some((o) => o.id === id),
  );
  if (ids.length === 0 || typeof window === "undefined") return false;
  const rawX = window.prompt("Nudge ΔX mm (=600+20 ok)", "0");
  if (rawX == null) return false;
  const rawY = window.prompt("Nudge ΔY mm (=20-5 ok)", "0");
  if (rawY == null) return false;
  const dx =
    parseCalculatorExpression(rawX) ?? Number.parseFloat(rawX);
  const dy =
    parseCalculatorExpression(rawY) ?? Number.parseFloat(rawY);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
  if (dx === 0 && dy === 0) return false;
  if (objectPropBaseline) commitObjectPropEdit();
  const idSet = new Set(ids);
  const objects = scene.objects.map((o) => {
    if (!idSet.has(o.id)) return o;
    const next = { ...o, x: o.x + dx, y: o.y + dy };
    return o.kind === "worktop"
      ? translateWorktopPlanGeometry(next, dx, dy)
      : next;
  });
  commit({
    ...scene,
    objects:
      objects.some((o) => o.kind === "worktop")
        ? recomputeAllWorktopJoints(objects)
        : objects,
  });
  return true;
}

/** Resolve wall for placing openings: selected wall → active → object wall → first. */
export function resolveOpeningTargetWall(): Wall | null {
  const bySelected = scene.walls.find((w) => w.id === scene.selectedId);
  if (bySelected) return bySelected.boundary === "virtual" ? null : bySelected;
  const byActive = scene.walls.find((w) => w.id === scene.activeWallId);
  if (byActive && byActive.boundary !== "virtual") return byActive;
  const selObj = getSelectedObject();
  if (selObj?.wallId) {
    const byObj = scene.walls.find((w) => w.id === selObj.wallId);
    if (byObj && byObj.boundary !== "virtual") return byObj;
  }
  return scene.walls.find((wall) => wall.boundary !== "virtual") ?? null;
}

function commitOpening(obj: SceneObject): string {
  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    activeWallId: obj.wallId ?? scene.activeWallId,
    cursor: {
      ...scene.cursor,
      nextObjectId: obj.id,
      wallId: obj.wallId ?? null,
      worldX: Math.round(obj.x + obj.width / 2),
      worldY: Math.round(obj.y + obj.depth / 2),
      heightMm: Math.round(obj.z),
    },
  });
  return obj.id;
}

/**
 * Place a door / window / niche on the target wall. Records undo.
 * Optional size override; niche may prompt for W×H×D when `promptDims` is true.
 */
export function addOpeningOnSelectedWall(
  kind: OpeningKind,
  opts?: {
    width?: number;
    height?: number;
    depth?: number;
    z?: number;
    swing?: "left" | "right";
    promptDims?: boolean;
  },
): string | null {
  const wall = resolveOpeningTargetWall();
  if (!wall) return null;

  let width = opts?.width;
  let height = opts?.height;
  let depth = opts?.depth;
  let z = opts?.z;

  if (opts?.promptDims && typeof window !== "undefined") {
    if (kind === "niche") {
      const raw = window.prompt(
        "Niche size W×H×D (mm)",
        `${width ?? DEFAULT_NICHE_WIDTH_MM}×${height ?? DEFAULT_NICHE_HEIGHT_MM}×${depth ?? DEFAULT_NICHE_DEPTH_MM}`,
      );
      if (raw == null) return null;
      const parts = raw.split(/[×x,\s]+/).map((p) => Number.parseFloat(p.trim()));
      if (parts.length >= 3 && parts.every((n) => Number.isFinite(n) && n > 0)) {
        width = Math.round(parts[0]!);
        height = Math.round(parts[1]!);
        depth = Math.round(parts[2]!);
      }
    } else if (kind === "window") {
      const raw = window.prompt(
        "Window size W×H (mm)",
        `${width ?? DEFAULT_WINDOW_WIDTH_MM}×${height ?? DEFAULT_WINDOW_HEIGHT_MM}`,
      );
      if (raw == null) return null;
      const parts = raw.split(/[×x,\s]+/).map((p) => Number.parseFloat(p.trim()));
      if (parts.length >= 2 && parts.every((n) => Number.isFinite(n) && n > 0)) {
        width = Math.round(parts[0]!);
        height = Math.round(parts[1]!);
      }
    } else {
      const raw = window.prompt(
        "Door width × height (mm)",
        `${width ?? DEFAULT_DOOR_WIDTH_MM}×${height ?? DEFAULT_DOOR_HEIGHT_MM}`,
      );
      if (raw == null) return null;
      const parts = raw.split(/[×x,\s]+/).map((p) => Number.parseFloat(p.trim()));
      if (parts.length >= 2 && parts.every((n) => Number.isFinite(n) && n > 0)) {
        width = Math.round(parts[0]!);
        height = Math.round(parts[1]!);
      }
    }
  }

  const clearW =
    width ??
    (kind === "door"
      ? DEFAULT_DOOR_WIDTH_MM
      : kind === "window"
        ? DEFAULT_WINDOW_WIDTH_MM
        : DEFAULT_NICHE_WIDTH_MM);
  const centerT = nextFreeOpeningCenterT(wall, scene.objects, clearW);
  const obj = buildOpeningOnWall(wall, kind, {
    centerT,
    width,
    height,
    depth,
    z,
    swing: opts?.swing,
  });
  return commitOpening(obj);
}

export function addDoorOnSelectedWall(promptDims = false): string | null {
  return addOpeningOnSelectedWall("door", { promptDims });
}

export function addWindowOnSelectedWall(promptDims = false): string | null {
  return addOpeningOnSelectedWall("window", { promptDims });
}

export function addNicheOnSelectedWall(promptDims = true): string | null {
  return addOpeningOnSelectedWall("niche", { promptDims });
}

/** Place niche using a named preset (Wave 9 · W9-G). Optional custom prompt. */
export function addNicheFromPreset(
  presetIdOrPrompt: string | true = true,
): string | null {
  let presetId: string | null = null;
  if (presetIdOrPrompt === true) {
    if (typeof window === "undefined") return addNicheOnSelectedWall(false);
    const presets = listNichePresets();
    const menu = presets
      .map(
        (p, i) =>
          `${i + 1}. ${p.label} (${p.widthMm}×${p.heightMm}×${p.depthMm})`,
      )
      .join("\n");
    const raw = window.prompt(
      `Niche preset (number or id):\n${menu}\n\nOr type custom W×H×D`,
      "1",
    );
    if (raw == null) return null;
    const trimmed = raw.trim();
    const asNum = Number.parseInt(trimmed, 10);
    if (Number.isFinite(asNum) && asNum >= 1 && asNum <= presets.length) {
      presetId = presets[asNum - 1]!.id;
    } else if (/[×x,]/.test(trimmed)) {
      const parts = trimmed
        .split(/[×x,\s]+/)
        .map((p) => Number.parseFloat(p.trim()));
      if (
        parts.length >= 3 &&
        parts.every((n) => Number.isFinite(n) && n > 0)
      ) {
        return addOpeningOnSelectedWall("niche", {
          promptDims: false,
          width: Math.round(parts[0]!),
          height: Math.round(parts[1]!),
          depth: Math.round(parts[2]!),
        });
      }
      return addNicheOnSelectedWall(true);
    } else {
      presetId = trimmed;
    }
  } else {
    presetId = presetIdOrPrompt;
  }
  const preset = presetId ? getNichePreset(presetId) : undefined;
  if (!preset) {
    return addNicheOnSelectedWall(true);
  }
  return addOpeningOnSelectedWall("niche", {
    promptDims: false,
    width: preset.widthMm,
    height: preset.heightMm,
    depth: preset.depthMm,
    z: preset.sillMm,
  });
}

/**
 * Replace room outline with a rectangle (CCW). Keeps objects; remaps
 * wall-south/east/north/west ids so elevation + attachments stay coherent.
 */
export function addRectangularRoom(
  a: Vec2,
  b: Vec2,
  opts?: { thickness?: number },
): boolean {
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  if (x1 - x0 < 100 || y1 - y0 < 100) return false;
  const wallT = opts?.thickness ?? 100;
  const wallH = scene.roomHeightMm;
  const walls: Wall[] = [
    {
      id: "wall-south",
      name: "Wall 1 (South)",
      start: { x: x0, y: y0 },
      end: { x: x1, y: y0 },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-east",
      name: "Wall 2 (East)",
      start: { x: x1, y: y0 },
      end: { x: x1, y: y1 },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-north",
      name: "Wall 3 (North)",
      start: { x: x1, y: y1 },
      end: { x: x0, y: y1 },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-west",
      name: "Wall 4 (West)",
      start: { x: x0, y: y1 },
      end: { x: x0, y: y0 },
      thickness: wallT,
      height: wallH,
    },
  ];
  const keepIds = new Set(walls.map((w) => w.id));
  const objects = scene.objects.map((o) =>
    o.wallId && !keepIds.has(o.wallId) ? { ...o, wallId: null } : o,
  );
  commit({
    ...scene,
    walls,
    objects,
    selectedId: null,
    selectedIds: [],
    activeWallId: "wall-south",
    cursor: { ...scene.cursor, wallId: "wall-south", nextObjectId: null },
  });
  return true;
}

/** Delete selected or active wall (toolbar / Room menu). */
export function deleteSelectedWall(): boolean {
  const id =
    scene.walls.find((w) => w.id === scene.selectedId)?.id ??
    scene.activeWallId;
  if (!id) return false;
  return deleteWall(id);
}

export function copySelected() {
  const ids = selectionObjectIds();
  if (ids.length === 0) return false;
  const objs = ids
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o));
  if (objs.length === 0) return false;
  clipboard = objs.map((o) => structuredClone(o));
  emitHistory();
  return true;
}

export function cutSelected() {
  if (!copySelected()) return false;
  return deleteSelected();
}

/** Plan offset (mm) for duplicate / paste placement. */
const DUPLICATE_OFFSET_MM = 120;

export function pasteClipboard() {
  if (clipboard.length === 0) return false;
  const stamped = clipboard.map((obj, i) => ({
    ...structuredClone(obj),
    id: `${obj.id}-paste-${Date.now()}-${i}`,
    x: obj.x + DUPLICATE_OFFSET_MM,
    y: obj.y + DUPLICATE_OFFSET_MM,
    name: `${obj.name} (copy)`,
  }));
  const last = stamped[stamped.length - 1]!;
  const newIds = stamped.map((o) => o.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...stamped],
    selectedId: last.id,
    selectedIds: newIds,
    cursor: { ...scene.cursor, nextObjectId: last.id },
  });
  return true;
}

export function replaceObjects(objects: SceneObject[], selectedId: string | null) {
  commit({
    ...scene,
    objects,
    selectedId,
    selectedIds: selectedId ? [selectedId] : [],
    cursor: { ...scene.cursor, nextObjectId: selectedId },
  });
}

/** Baseline scene captured at drag start — one undo entry on commit. */
let objectDragBaseline: CadScene | null = null;

/** Baseline captured on first property focus — one undo entry on blur/Enter. */
let objectPropBaseline: CadScene | null = null;

/** Call once on pointer-down before live patches. */
export function beginObjectDrag() {
  if (objectDragBaseline || wallEndpointDragBaseline) return;
  objectDragBaseline = cloneScene(scene);
}

/**
 * Live pose update (no history). Plan / Elevation / Perspective all re-render
 * via useCadScene subscription.
 */
function applyPlanPosePatch(
  prev: SceneObject,
  patch: Partial<Pick<SceneObject, "x" | "y" | "z" | "wallId">>,
): SceneObject | null {
  let nextObj: SceneObject = { ...prev, ...patch };
  if (
    nextObj.x === prev.x &&
    nextObj.y === prev.y &&
    nextObj.z === prev.z &&
    nextObj.wallId === prev.wallId
  ) {
    return null;
  }
  const dx = nextObj.x - prev.x;
  const dy = nextObj.y - prev.y;
  // Keep absolute outline / cutouts / joints in sync when plan-dragging.
  if (prev.kind === "worktop" && (dx !== 0 || dy !== 0)) {
    nextObj = translateWorktopPlanGeometry(
      {
        ...nextObj,
        outline: prev.outline,
        cutouts: prev.cutouts,
        joints: prev.joints,
      },
      dx,
      dy,
    );
  } else if (
    prev.outline &&
    prev.outline.length >= 3 &&
    (dx !== 0 || dy !== 0)
  ) {
    nextObj = {
      ...nextObj,
      outline: prev.outline.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    };
  }
  return nextObj;
}

/**
 * Live pose update (no history). Plan / Elevation / Perspective all re-render
 * via useCadScene subscription.
 */
export function patchObjectLive(
  id: string,
  patch: Partial<Pick<SceneObject, "x" | "y" | "z" | "wallId">>,
) {
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return;
  const prev = scene.objects[idx]!;
  const nextObj = applyPlanPosePatch(prev, patch);
  if (!nextObj) return;
  const objects = [...scene.objects];
  objects[idx] = nextObj;
  scene = {
    ...scene,
    objects,
    selectedId: id,
    selectedIds: normalizeSelectedIds(id, scene.selectedIds ?? [id]),
    activeWallId: nextObj.wallId ?? scene.activeWallId,
    cursor: {
      ...scene.cursor,
      nextObjectId: id,
      worldX: Math.round(nextObj.x + nextObj.width / 2),
      worldY: Math.round(nextObj.y + nextObj.depth / 2),
      heightMm: Math.round(nextObj.z),
      wallId: nextObj.wallId ?? null,
    },
  };
  emit();
}

/**
 * Live rigid multi-object plan / elev move (Wave 12 · Lane 2 / 13). One emit;
 * preserves multi-selection with `primaryId` as the grab target. Optional
 * `z` / `wallId` support elevation group slide along a wall.
 */
export function patchObjectsLivePositions(
  moves: ReadonlyArray<{
    id: string;
    x: number;
    y: number;
    z?: number;
    wallId?: string | null;
  }>,
  primaryId: string,
) {
  if (!moves.length) return;
  const byId = new Map(moves.map((m) => [m.id, m] as const));
  let changed = false;
  let primaryObj: SceneObject | undefined;
  const objects = scene.objects.map((prev) => {
    const m = byId.get(prev.id);
    if (!m) return prev;
    const patch: Partial<Pick<SceneObject, "x" | "y" | "z" | "wallId">> = {
      x: m.x,
      y: m.y,
    };
    if (m.z !== undefined) patch.z = m.z;
    if (m.wallId !== undefined) patch.wallId = m.wallId;
    const nextObj = applyPlanPosePatch(prev, patch);
    if (!nextObj) {
      if (prev.id === primaryId) primaryObj = prev;
      return prev;
    }
    changed = true;
    if (prev.id === primaryId) primaryObj = nextObj;
    return nextObj;
  });
  if (!changed) return;
  if (!primaryObj) {
    primaryObj = objects.find((o) => o.id === primaryId);
  }
  const selectedIds = normalizeSelectedIds(
    primaryId,
    scene.selectedIds?.length
      ? scene.selectedIds
      : moves.map((m) => m.id),
  );
  scene = {
    ...scene,
    objects,
    selectedId: primaryId,
    selectedIds,
    activeWallId: primaryObj?.wallId ?? scene.activeWallId,
    cursor: {
      ...scene.cursor,
      nextObjectId: primaryId,
      worldX: primaryObj
        ? Math.round(primaryObj.x + primaryObj.width / 2)
        : scene.cursor.worldX,
      worldY: primaryObj
        ? Math.round(primaryObj.y + primaryObj.depth / 2)
        : scene.cursor.worldY,
      heightMm: primaryObj
        ? Math.round(primaryObj.z)
        : scene.cursor.heightMm,
      wallId: primaryObj?.wallId ?? scene.cursor.wallId,
    },
  };
  emit();
}

/**
 * Pointer-up: push a single undo entry from the pre-drag baseline (if anything
 * moved). No-op when the pose did not change.
 */
export function commitObjectDrag() {
  const baseline = objectDragBaseline;
  objectDragBaseline = null;
  if (!baseline) return;
  const changed =
    baseline.objects.length !== scene.objects.length ||
    baseline.objects.some((bo, i) => {
      const o = scene.objects[i];
      if (!o || o.id !== bo.id) return true;
      return o.x !== bo.x || o.y !== bo.y || o.z !== bo.z || o.wallId !== bo.wallId;
    });
  if (!changed) return;
  const movedWorktop = baseline.objects.some((bo, i) => {
    const o = scene.objects[i];
    return (
      o &&
      bo.kind === "worktop" &&
      (o.x !== bo.x || o.y !== bo.y)
    );
  });
  if (movedWorktop) {
    scene = { ...scene, objects: recomputeAllWorktopJoints(scene.objects) };
    emit();
  }
  pushUndoBaseline(baseline, "Move objects");
}

/** Escape / cancel: restore pre-drag scene without an undo entry. */
export function cancelObjectDrag() {
  const baseline = objectDragBaseline;
  objectDragBaseline = null;
  if (!baseline) return;
  scene = baseline;
  emit();
}

export function isObjectDragActive() {
  return objectDragBaseline !== null;
}

/** Editable object fields from Cursor tab property inspector. */
export type ObjectPropPatch = Partial<
  Pick<
    SceneObject,
    | "width"
    | "height"
    | "depth"
    | "rotYDeg"
    | "sku"
    | "name"
    | "description"
    | "z"
    | "wallId"
    | "x"
    | "y"
    | "swing"
    | "aisleClearanceMm"
    | "swingDepthMm"
    | "color"
    | "trimOffsetMm"
    | "finishId"
    | "veneer"
    | "handle"
    | "doorFront"
    | "applianceConfig"
    | "associatedProducts"
    | "hardwareFittings"
    | "lightEnabled"
    | "lightIntensity"
    | "lightColor"
    | "lightColorTemp"
    | "sillDepthMm"
    | "revealMm"
  >
>;

export function beginObjectPropEdit() {
  if (objectPropBaseline || objectDragBaseline) return;
  objectPropBaseline = cloneScene(scene);
}

function objectPropsChanged(a: SceneObject, b: SceneObject): boolean {
  return (
    a.width !== b.width ||
    a.height !== b.height ||
    a.depth !== b.depth ||
    a.rotYDeg !== b.rotYDeg ||
    a.sku !== b.sku ||
    a.name !== b.name ||
    a.description !== b.description ||
    a.z !== b.z ||
    a.wallId !== b.wallId ||
    a.x !== b.x ||
    a.y !== b.y ||
    a.swing !== b.swing ||
    a.aisleClearanceMm !== b.aisleClearanceMm ||
    a.swingDepthMm !== b.swingDepthMm ||
    a.color !== b.color ||
    a.trimOffsetMm !== b.trimOffsetMm ||
    a.finishId !== b.finishId ||
    a.veneer !== b.veneer ||
    !sameArticleHandle(a.handle, b.handle) ||
    !sameDoorFront(a.doorFront, b.doorFront) ||
    !sameApplianceConfig(a.applianceConfig, b.applianceConfig) ||
    JSON.stringify(a.associatedProducts) !==
      JSON.stringify(b.associatedProducts) ||
    JSON.stringify(a.hardwareFittings) !==
      JSON.stringify(b.hardwareFittings) ||
    a.lightEnabled !== b.lightEnabled ||
    a.lightIntensity !== b.lightIntensity ||
    a.lightColor !== b.lightColor ||
    a.lightColorTemp !== b.lightColorTemp ||
    a.sillDepthMm !== b.sillDepthMm ||
    a.revealMm !== b.revealMm
  );
}

function applyObjectPropPatch(
  prev: SceneObject,
  patch: ObjectPropPatch,
  objects: SceneObject[],
): SceneObject {
  const coveringPatch =
    isCoveringKind(prev.kind) &&
    (patch.width != null ||
      patch.height != null ||
      patch.depth != null ||
      patch.trimOffsetMm != null);
  if (coveringPatch) {
    const reshaped = reshapeCovering(
      prev,
      {
        width: patch.width,
        height: patch.height,
        depth: patch.depth,
        trimOffsetMm: patch.trimOffsetMm,
      },
      objects,
    );
    const { width: _w, height: _h, depth: _d, trimOffsetMm: _t, ...rest } =
      patch;
    return { ...reshaped, ...rest };
  }
  const next = { ...prev, ...patch };
  if (
    (prev.kind === "cabinet" || prev.kind === "island") && prev.outline &&
    patch.rotYDeg !== undefined && patch.rotYDeg !== prev.rotYDeg
  ) {
    const radians = (patch.rotYDeg - prev.rotYDeg) * Math.PI / 180;
    const cosine = Math.cos(radians);
    const sine = Math.sin(radians);
    next.outline = prev.outline.map(({ x, y }) => ({
      x: next.x + (x - prev.x) * cosine - (y - prev.y) * sine,
      y: next.y + (x - prev.x) * sine + (y - prev.y) * cosine,
    }));
  }
  return next;
}

/**
 * Live property patch (no history). Plan / Elevation / Perspective re-render
 * via useCadScene. Pair with beginObjectPropEdit + commitObjectPropEdit.
 */
export function patchObjectPropsLive(id: string, patch: ObjectPropPatch) {
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return;
  const prev = scene.objects[idx]!;
  const nextObj = applyObjectPropPatch(prev, patch, scene.objects);
  if (!objectPropsChanged(prev, nextObj)) return;

  const objects = [...scene.objects];
  objects[idx] = nextObj;
  scene = {
    ...scene,
    objects,
    selectedId: id,
    selectedIds: normalizeSelectedIds(id, scene.selectedIds ?? [id]),
    activeWallId: nextObj.wallId ?? scene.activeWallId,
    cursor: {
      ...scene.cursor,
      nextObjectId: id,
      worldX: Math.round(nextObj.x + nextObj.width / 2),
      worldY: Math.round(nextObj.y + nextObj.depth / 2),
      heightMm: Math.round(nextObj.z),
      wallId: nextObj.wallId ?? null,
    },
  };
  emit();
}

/**
 * Blur / Enter: push a single undo entry from the pre-edit baseline when
 * anything actually changed. No-op when unchanged.
 */
export function commitObjectPropEdit() {
  const baseline = objectPropBaseline;
  objectPropBaseline = null;
  if (!baseline) return;
  const changed =
    baseline.objects.length !== scene.objects.length ||
    baseline.objects.some((bo, i) => {
      const o = scene.objects[i];
      if (!o || o.id !== bo.id) return true;
      return objectPropsChanged(bo, o);
    }) ||
    baseline.selectedId !== scene.selectedId;
  if (!changed) return;
  pushUndoBaseline(baseline);
}

/** Escape / cancel property edit: restore baseline without undo. */
export function cancelObjectPropEdit() {
  const baseline = objectPropBaseline;
  objectPropBaseline = null;
  if (!baseline) return;
  scene = baseline;
  emit();
}

export function isObjectPropEditActive() {
  return objectPropBaseline !== null;
}

/**
 * Discrete property update with a single undo entry (wall select, etc.).
 * Flushes any in-progress prop-edit baseline first.
 */
export function updateObjectProps(id: string, patch: ObjectPropPatch) {
  if (objectPropBaseline) commitObjectPropEdit();
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  const nextObj = applyObjectPropPatch(prev, patch, scene.objects);
  if (!objectPropsChanged(prev, nextObj)) return false;
  const objects = [...scene.objects];
  objects[idx] = nextObj;
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
    activeWallId: nextObj.wallId ?? scene.activeWallId,
    cursor: {
      ...scene.cursor,
      nextObjectId: id,
      worldX: Math.round(nextObj.x + nextObj.width / 2),
      worldY: Math.round(nextObj.y + nextObj.depth / 2),
      heightMm: Math.round(nextObj.z),
      wallId: nextObj.wallId ?? null,
    },
  });
  return true;
}

/**
 * Assign a covering-filtered catalogue SKU onto the selected covering panel.
 * Updates code + default dims/color; keeps covering kind / parent linkage.
 */
export function assignCoveringCodeToSelected(articleCode: string): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = scene.selectedId;
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (!isCoveringKind(prev.kind)) return false;
  const article =
    coveringCatalogArticles(prev.kind).find((a) => a.code === articleCode) ??
    coveringCatalogArticles().find((a) => a.code === articleCode);
  if (!article) return false;
  const nextObj = assignCoveringCatalogCode(prev, article);
  if (!objectPropsChanged(prev, nextObj)) return false;
  const objects = [...scene.objects];
  objects[idx] = nextObj;
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return true;
}

/**
 * Apply catalog finish color (and optional veneer flag) to selected object.
 * Live-tints perspective materials via SceneObject.color.
 */
export function assignFinishToSelected(
  finishId: string,
  opts?: { veneer?: boolean },
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = scene.selectedId;
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const finish = getCatalogFinish(finishId);
  if (!finish) return false;
  const prev = scene.objects[idx]!;
  const nextObj = applyFinishToObject(prev, finish, opts);
  if (!objectPropsChanged(prev, nextObj)) return false;
  const objects = [...scene.objects];
  objects[idx] = nextObj;
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return true;
}

/** Toggle veneer flag on selected cabinet/island (keeps current finish/color). */
export function setSelectedVeneer(veneer: boolean): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = scene.selectedId;
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "cabinet" && prev.kind !== "island") return false;
  if (Boolean(prev.veneer) === veneer) return false;
  const objects = [...scene.objects];
  objects[idx] = { ...prev, veneer };
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return true;
}

/** Set / clear handle config on selected cabinet/island. */
export function setSelectedHandle(
  handle: SceneObject["handle"] | null,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = scene.selectedId;
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (!isCabinetLikeForOptions(prev)) return false;
  const nextHandle =
    handle == null ? undefined : defaultArticleHandle(handle);
  if (sameArticleHandle(prev.handle, nextHandle)) return false;
  const objects = [...scene.objects];
  if (nextHandle) objects[idx] = { ...prev, handle: nextHandle };
  else {
    const { handle: _h, ...rest } = prev;
    objects[idx] = rest;
  }
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return true;
}

/** Patch handle fields on selected cabinet (creates default if missing). */
export function patchSelectedHandle(
  patch: Partial<NonNullable<SceneObject["handle"]>>,
): boolean {
  const id = scene.selectedId;
  if (!id) return false;
  const prev = scene.objects.find((o) => o.id === id);
  if (!prev || !isCabinetLikeForOptions(prev)) return false;
  return setSelectedHandle(defaultArticleHandle({ ...prev.handle, ...patch }));
}

/** Set / clear door front on selected cabinet/island. */
export function setSelectedDoorFront(
  doorFront: SceneObject["doorFront"] | null,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = scene.selectedId;
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (!isCabinetLikeForOptions(prev)) return false;
  let nextFront = doorFront == null ? undefined : defaultDoorFront(doorFront);
  if (nextFront) {
    const preset = getCatalogDoorFront(nextFront.typeId);
    if (preset && !nextFront.finishId && preset.defaultFinishId) {
      nextFront = { ...nextFront, finishId: preset.defaultFinishId };
    }
  }
  if (sameDoorFront(prev.doorFront, nextFront)) return false;
  const objects = [...scene.objects];
  let nextObj: SceneObject;
  if (nextFront) {
    const finish = nextFront.finishId
      ? getCatalogFinish(nextFront.finishId)
      : undefined;
    nextObj = {
      ...prev,
      doorFront: nextFront,
      ...(finish
        ? { finishId: finish.id, color: finish.color, veneer: true }
        : {}),
    };
  } else {
    const { doorFront: _d, ...rest } = prev;
    nextObj = rest;
  }
  objects[idx] = nextObj;
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return true;
}

export type StyleLibraryApplyScope = "primary" | "selection" | "allCabinets";

function cabinetTargetsForStyleApply(
  scope: StyleLibraryApplyScope,
): SceneObject[] {
  if (scope === "allCabinets") {
    return scene.objects.filter(isCabinetLikeForOptions);
  }
  const ids =
    scope === "selection"
      ? scene.selectedIds?.length
        ? scene.selectedIds
        : scene.selectedId
          ? [scene.selectedId]
          : []
      : scene.selectedId
        ? [scene.selectedId]
        : [];
  return ids
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => !!o && isCabinetLikeForOptions(o));
}

function withDoorFrontApplied(
  prev: SceneObject,
  nextFront: NonNullable<SceneObject["doorFront"]>,
): SceneObject {
  const finish = nextFront.finishId
    ? getCatalogFinish(nextFront.finishId)
    : undefined;
  return {
    ...prev,
    doorFront: nextFront,
    ...(finish
      ? { finishId: finish.id, color: finish.color, veneer: true }
      : {}),
  };
}

/**
 * Apply a demo handle style-library preset to cabinets.
 * Returns how many cabinets were updated.
 */
export function applyHandleLibraryPreset(
  presetId: string,
  scope: StyleLibraryApplyScope = "selection",
): number {
  if (objectPropBaseline) commitObjectPropEdit();
  const preset = getHandleLibraryPreset(presetId);
  if (!preset) return 0;
  const targets = cabinetTargetsForStyleApply(scope);
  if (!targets.length) return 0;
  const nextHandle = articleHandleFromLibraryPreset(preset);
  const targetIds = new Set(targets.map((t) => t.id));
  let updated = 0;
  const objects = scene.objects.map((obj) => {
    if (!targetIds.has(obj.id)) return obj;
    if (sameArticleHandle(obj.handle, nextHandle)) return obj;
    updated += 1;
    if (nextHandle.style === "none") {
      return { ...obj, handle: nextHandle };
    }
    return { ...obj, handle: nextHandle };
  });
  if (!updated) return 0;
  commit({
    ...scene,
    objects,
    selectedId: scene.selectedId,
    selectedIds: scene.selectedIds,
  });
  return updated;
}

/**
 * Apply a demo door-front style-library preset to cabinets.
 * Returns how many cabinets were updated.
 */
export function applyDoorFrontLibraryPreset(
  presetId: string,
  scope: StyleLibraryApplyScope = "selection",
): number {
  if (objectPropBaseline) commitObjectPropEdit();
  const preset = getDoorFrontLibraryPreset(presetId);
  if (!preset) return 0;
  const targets = cabinetTargetsForStyleApply(scope);
  if (!targets.length) return 0;
  const nextFront = articleDoorFrontFromLibraryPreset(preset);
  const targetIds = new Set(targets.map((t) => t.id));
  let updated = 0;
  const objects = scene.objects.map((obj) => {
    if (!targetIds.has(obj.id)) return obj;
    if (sameDoorFront(obj.doorFront, nextFront)) return obj;
    updated += 1;
    return withDoorFrontApplied(obj, nextFront);
  });
  if (!updated) return 0;
  commit({
    ...scene,
    objects,
    selectedId: scene.selectedId,
    selectedIds: scene.selectedIds,
  });
  return updated;
}

/** Push a style-library preset into drawing defaults (new cabinets inherit). */
export function applyStyleLibraryToDrawingDefaults(opts: {
  handlePresetId?: string;
  doorFrontPresetId?: string;
}): boolean {
  const prev = scene.drawingDefaults;
  let next = { ...(prev ?? DEFAULT_DRAWING_DEFAULTS) };
  let changed = false;
  if (opts.handlePresetId) {
    const handle = articleHandleFromPresetId(opts.handlePresetId);
    if (handle) {
      next = {
        ...next,
        handleStyle: handle.style,
        handlePosition: handle.position,
        handlePresetId: opts.handlePresetId,
      };
      changed = true;
    }
  }
  if (opts.doorFrontPresetId) {
    const front = articleDoorFrontFromPresetId(opts.doorFrontPresetId);
    if (front) {
      next = {
        ...next,
        doorFront: front.typeId,
        frontFinish: front.finishId ?? "",
        doorFrontPresetId: opts.doorFrontPresetId,
      };
      changed = true;
    }
  }
  if (!changed) return false;
  return setDrawingDefaults(next);
}

function handleFromDrawingDefaults(): SceneObject["handle"] {
  const defaults = scene.drawingDefaults;
  if (defaults?.handlePresetId) {
    const fromLib = articleHandleFromPresetId(defaults.handlePresetId, {
      style: defaults.handleStyle,
      position: defaults.handlePosition,
    });
    if (fromLib) return fromLib;
  }
  return defaultArticleHandle({
    style: defaults?.handleStyle,
    position: defaults?.handlePosition,
  });
}

function doorFrontFromDrawingDefaults(): SceneObject["doorFront"] {
  const defaults = scene.drawingDefaults;
  if (defaults?.doorFrontPresetId) {
    const fromLib = articleDoorFrontFromPresetId(defaults.doorFrontPresetId, {
      typeId: defaults.doorFront,
      finishId: defaults.frontFinish || undefined,
    });
    if (fromLib) return fromLib;
  }
  return defaultDoorFront({
    typeId: defaults?.doorFront,
    finishId: defaults?.frontFinish,
  });
}

/** Set / patch appliance configuration on selected appliance/hood. */
export function setSelectedApplianceConfig(
  config: SceneObject["applianceConfig"] | null,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = scene.selectedId;
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (!isApplianceLikeForOptions(prev)) return false;
  const nextCfg =
    config == null ? undefined : defaultApplianceConfig(prev, config);
  if (sameApplianceConfig(prev.applianceConfig, nextCfg)) return false;
  const objects = [...scene.objects];
  if (nextCfg) objects[idx] = { ...prev, applianceConfig: nextCfg };
  else {
    const { applianceConfig: _a, ...rest } = prev;
    objects[idx] = rest;
  }
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return true;
}

/** Patch appliance config fields (creates defaults from object dims if missing). */
export function patchSelectedApplianceConfig(
  patch: Partial<NonNullable<SceneObject["applianceConfig"]>>,
): boolean {
  const id = scene.selectedId;
  if (!id) return false;
  const prev = scene.objects.find((o) => o.id === id);
  if (!prev || !isApplianceLikeForOptions(prev)) return false;
  const base = defaultApplianceConfig(prev, prev.applianceConfig);
  let next = { ...base, ...patch };
  if (patch.builtIn === true) {
    next = { ...next, builtIn: true, freestanding: false, nicheFit: true };
  } else if (patch.freestanding === true || patch.builtIn === false) {
    next = { ...next, builtIn: false, freestanding: true };
  }
  return setSelectedApplianceConfig(next);
}

/**
 * Wave 12 · Lane 6 — Duplicate selection (Ctrl+D / Edit › Duplicate).
 * Clones the full multi-selection with a plan offset; preserves handle,
 * doorFront, applianceConfig, and associatedProducts via structuredClone;
 * remaps coveringParentIds / groupId / islandRunId within the copy set so
 * associations stay coherent. One undo entry. Does not touch bulk replace.
 */
export function duplicateSelected(): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const ids = selectionObjectIds();
  if (ids.length === 0) return false;
  const objs = ids
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o));
  if (objs.length === 0) return false;

  const dx = DUPLICATE_OFFSET_MM;
  const dy = DUPLICATE_OFFSET_MM;
  const stamp = `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const idMap = new Map<string, string>();
  for (let i = 0; i < objs.length; i++) {
    const src = objs[i]!;
    idMap.set(src.id, `${src.id}-dup-${stamp}-${i}`);
  }
  const groupMap = new Map<string, string>();
  const islandRunMap = new Map<string, string>();

  const copies: SceneObject[] = objs.map((obj) => {
    let copy: SceneObject = {
      ...structuredClone(obj),
      id: idMap.get(obj.id)!,
      x: obj.x + dx,
      y: obj.y + dy,
      name: `${obj.name} (copy)`,
    };
    if (copy.kind === "worktop") {
      copy = translateWorktopPlanGeometry(copy, dx, dy);
    }
    if (copy.coveringParentIds?.length) {
      copy = {
        ...copy,
        coveringParentIds: copy.coveringParentIds.map(
          (pid) => idMap.get(pid) ?? pid,
        ),
      };
    }
    if (copy.groupId) {
      let nextGroup = groupMap.get(copy.groupId);
      if (!nextGroup) {
        nextGroup = `${copy.groupId}-dup-${stamp}`;
        groupMap.set(copy.groupId, nextGroup);
      }
      copy = { ...copy, groupId: nextGroup };
    }
    if (copy.islandRunId) {
      let nextRun = islandRunMap.get(copy.islandRunId);
      if (!nextRun) {
        nextRun = `${copy.islandRunId}-dup-${stamp}`;
        islandRunMap.set(copy.islandRunId, nextRun);
      }
      copy = { ...copy, islandRunId: nextRun };
    }
    return copy;
  });

  const hasWorktop = copies.some((c) => c.kind === "worktop");
  const objects = hasWorktop
    ? recomputeAllWorktopJoints([...scene.objects, ...copies])
    : [...scene.objects, ...copies];
  const newIds = copies.map((c) => c.id);
  const primary = newIds[newIds.length - 1]!;
  commit({
    ...scene,
    objects,
    selectedId: primary,
    selectedIds: newIds,
    activeWallId: copies[copies.length - 1]?.wallId ?? scene.activeWallId,
    cursor: { ...scene.cursor, nextObjectId: primary },
  });
  return true;
}

/** Plan mirror axis for Wave 12 · Lane 9. */
export type MirrorSelectionAxis = "x" | "y" | "wall";

function reflectPlanPoint(p: Vec2, pivot: Vec2, nx: number, ny: number): Vec2 {
  const dx = p.x - pivot.x;
  const dy = p.y - pivot.y;
  const dot = dx * nx + dy * ny;
  return { x: p.x - 2 * dot * nx, y: p.y - 2 * dot * ny };
}

function normalizePlanAxis(x: number, y: number): { x: number; y: number } | null {
  const len = Math.hypot(x, y);
  if (len < 1e-9) return null;
  return { x: x / len, y: y / len };
}

function flipHandleSide(
  position: NonNullable<SceneObject["handle"]>["position"],
): NonNullable<SceneObject["handle"]>["position"] {
  if (position === "left") return "right";
  if (position === "right") return "left";
  return position;
}

function flipHingeSide(
  hinge: NonNullable<SceneObject["applianceConfig"]>["hinge"],
): NonNullable<SceneObject["applianceConfig"]>["hinge"] {
  if (hinge === "left") return "right";
  if (hinge === "right") return "left";
  return hinge;
}

function flipHingeWords(text: string): string {
  return text.replace(/\b(Left|Right|left|right)\s+hinge\b/g, (_m, side: string) => {
    const lower = side.toLowerCase() === "left";
    const next = lower ? "right" : "left";
    if (side[0] === side[0]!.toUpperCase()) {
      return `${lower ? "Right" : "Left"} hinge`;
    }
    return `${next} hinge`;
  });
}

/**
 * Reflect one object across a plan line (pivot + unit normal).
 * Origin moves to the mirrored former right-front so local +X/+Y stay
 * right-handed with the same front; handle/hinge/swing flip L↔R when set.
 */
function mirrorSceneObjectAcross(
  obj: SceneObject,
  pivot: Vec2,
  nx: number,
  ny: number,
): SceneObject {
  const reflect = (p: Vec2) => reflectPlanPoint(p, pivot, nx, ny);
  const lf = localToWorld(obj.x, obj.y, obj.rotYDeg, 0, 0);
  const rf = localToWorld(obj.x, obj.y, obj.rotYDeg, obj.width, 0);
  const origin = reflect(rf);
  const leftFront = reflect(lf);
  const alongX = leftFront.x - origin.x;
  const alongY = leftFront.y - origin.y;
  const alongLen = Math.hypot(alongX, alongY);
  const rotYDeg =
    alongLen < 1e-6
      ? obj.rotYDeg
      : (Math.atan2(alongY, alongX) * 180) / Math.PI;

  let next: SceneObject = {
    ...obj,
    x: origin.x,
    y: origin.y,
    rotYDeg: ((rotYDeg % 360) + 360) % 360,
  };

  if (obj.outline && obj.outline.length >= 2) {
    next = { ...next, outline: obj.outline.map(reflect) };
  }
  if (obj.kind === "worktop") {
    next = {
      ...next,
      cutouts: obj.cutouts?.map((c) => {
        const a = reflect({ x: c.minX, y: c.minY });
        const b = reflect({ x: c.maxX, y: c.maxY });
        return {
          ...c,
          minX: Math.min(a.x, b.x),
          minY: Math.min(a.y, b.y),
          maxX: Math.max(a.x, b.x),
          maxY: Math.max(a.y, b.y),
        };
      }),
      joints: obj.joints?.map((j) => ({
        ...j,
        a: reflect(j.a),
        b: reflect(j.b),
      })),
    };
  }

  if (next.handle) {
    const position = flipHandleSide(next.handle.position);
    if (position !== next.handle.position) {
      next = { ...next, handle: { ...next.handle, position } };
    }
  }
  if (next.applianceConfig?.hinge) {
    const hinge = flipHingeSide(next.applianceConfig.hinge);
    if (hinge !== next.applianceConfig.hinge) {
      next = {
        ...next,
        applianceConfig: { ...next.applianceConfig, hinge },
      };
    }
  }
  if (next.swing === "left" || next.swing === "right") {
    next = {
      ...next,
      swing: next.swing === "left" ? "right" : "left",
    };
  }
  if (next.name) next = { ...next, name: flipHingeWords(next.name) };
  if (next.description) {
    next = { ...next, description: flipHingeWords(next.description) };
  }

  if (next.wallId) {
    const mid = localToWorld(
      next.x,
      next.y,
      next.rotYDeg,
      next.width / 2,
      next.depth / 2,
    );
    const hit = nearestWallProjection(scene.walls, mid, 900);
    next = { ...next, wallId: hit?.wall.id ?? null };
  }

  return next;
}

function selectionPlanPivot(objs: SceneObject[]): Vec2 {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const o of objs) {
    const box = objectPlanAabb(o);
    minX = Math.min(minX, box.minX);
    minY = Math.min(minY, box.minY);
    maxX = Math.max(maxX, box.maxX);
    maxY = Math.max(maxY, box.maxY);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0 };
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

function resolveMirrorNormal(
  axis: MirrorSelectionAxis,
): { nx: number; ny: number; label: string } | null {
  if (axis === "x") return { nx: 0, ny: 1, label: "X" };
  if (axis === "y") return { nx: 1, ny: 0, label: "Y" };
  const wall =
    scene.walls.find((w) => w.id === scene.activeWallId) ??
    (scene.selectedId
      ? scene.walls.find(
          (w) =>
            w.id ===
            scene.objects.find((o) => o.id === scene.selectedId)?.wallId,
        )
      : undefined);
  if (!wall) return null;
  const ux = wall.end.x - wall.start.x;
  const uy = wall.end.y - wall.start.y;
  // Mirror across the wall axis → reflect along-wall (normal = wall tangent).
  const n = normalizePlanAxis(ux, uy);
  if (!n) return null;
  return { nx: n.x, ny: n.y, label: wall.name || "wall" };
}

/**
 * Wave 12 · Lane 9 — Mirror selection across world X / Y or the active wall
 * axis. Flips hinge/handle/swing side when possible. One undo entry. Does not
 * alter Duplicate or bulk replace (SKU unchanged).
 */
export function mirrorSelected(axis: MirrorSelectionAxis = "x"): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const ids = selectionObjectIds();
  if (ids.length === 0) return false;
  const objs = ids
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o));
  if (objs.length === 0) return false;

  const resolved = resolveMirrorNormal(axis);
  if (!resolved) return false;
  const pivot = selectionPlanPivot(objs);
  const byId = new Map(
    objs.map((o) => [
      o.id,
      mirrorSceneObjectAcross(o, pivot, resolved.nx, resolved.ny),
    ]),
  );

  let changed = false;
  let objects = scene.objects.map((o) => {
    const next = byId.get(o.id);
    if (!next) return o;
    if (
      next.x !== o.x ||
      next.y !== o.y ||
      next.rotYDeg !== o.rotYDeg ||
      next.wallId !== o.wallId ||
      next.swing !== o.swing ||
      !sameArticleHandle(o.handle, next.handle) ||
      !sameApplianceConfig(o.applianceConfig, next.applianceConfig) ||
      o.name !== next.name ||
      o.description !== next.description
    ) {
      changed = true;
    }
    return next;
  });
  if (!changed) return false;

  if (objects.some((o) => o.kind === "worktop" && byId.has(o.id))) {
    objects = recomputeAllWorktopJoints(objects);
  }

  const primary = scene.selectedId && byId.has(scene.selectedId)
    ? scene.selectedId
    : ids[ids.length - 1]!;
  const primaryObj = objects.find((o) => o.id === primary);
  const label =
    objs.length === 1
      ? `Mirror ${objectBrief(objs[0]!)} (${resolved.label})`
      : `Mirror ${objs.length} objects (${resolved.label})`;
  commit(
    {
      ...scene,
      objects,
      selectedId: primary,
      selectedIds: ids,
      activeWallId: primaryObj?.wallId ?? scene.activeWallId,
      cursor: {
        ...scene.cursor,
        nextObjectId: primary,
        worldX: primaryObj
          ? Math.round(primaryObj.x + primaryObj.width / 2)
          : scene.cursor.worldX,
        worldY: primaryObj
          ? Math.round(primaryObj.y + primaryObj.depth / 2)
          : scene.cursor.worldY,
        wallId: primaryObj?.wallId ?? scene.cursor.wallId,
      },
    },
    label,
  );
  return true;
}

/**
 * Wave 12 · Lane 10 / 17 / 25 — Array / linear copy along the active wall.
 * CadShell UI uses ArrayAlongWallDialog; this keeps the programmatic API.
 * With `interactive` (default) and missing opts, falls back to prompt chain.
 * One undo entry. Does not alter Duplicate.
 */
export function arrayCopySelectedAlongWall(opts?: {
  count?: number;
  gapMm?: number;
  /** Forward = cabinet width axis; reverse = opposite along wall. */
  direction?: "forward" | "reverse";
  /** Drop copies whose footprint would leave the wall length. */
  clipToWall?: boolean;
  /**
   * When true (default), prompt for any missing options.
   * Dialog / scripted callers pass explicit opts with `interactive: false`.
   */
  interactive?: boolean;
}): {
  added: number;
  ids: string[];
  reason?: string;
  direction?: "forward" | "reverse";
  clippedCount?: number;
  requested?: number;
} {
  if (objectPropBaseline) commitObjectPropEdit();
  const ids = selectionObjectIds();
  const primaryId = scene.selectedId ?? ids[0] ?? null;
  if (!primaryId) {
    return { added: 0, ids: [], reason: "Select a cabinet first" };
  }
  const src = scene.objects.find((o) => o.id === primaryId);
  if (!src || !isCabinetLikeForRun(src)) {
    return { added: 0, ids: [], reason: "Select a cabinet first" };
  }

  const wall = resolveWallForCabinetFlush(src, scene.walls, {
    activeWallId: scene.activeWallId,
  });
  if (!wall) {
    return { added: 0, ids: [], reason: "No active wall to array along" };
  }

  const interactive = opts?.interactive !== false;
  let count = opts?.count;
  let gapMm = opts?.gapMm;
  let direction: "forward" | "reverse" = opts?.direction ?? "forward";
  let clipToWall = opts?.clipToWall === true;

  if (interactive && count == null) {
    const raw = window.prompt(
      "Array copies along wall (count)",
      "3",
    );
    if (raw == null) return { added: 0, ids: [], reason: "Cancelled" };
    const n = Math.round(Number(String(raw).trim()));
    if (!Number.isFinite(n) || n < 1) {
      return { added: 0, ids: [], reason: "Enter a copy count ≥ 1" };
    }
    count = n;
  }
  if (interactive && gapMm == null) {
    const raw = window.prompt(
      `Gap between copies (mm); blank or 0 = use width (${Math.round(src.width)} mm pitch)`,
      "0",
    );
    if (raw == null) return { added: 0, ids: [], reason: "Cancelled" };
    const trimmed = String(raw).trim();
    if (trimmed === "") {
      gapMm = 0;
    } else {
      const g = Math.round(Number(trimmed));
      if (!Number.isFinite(g) || g < 0) {
        return { added: 0, ids: [], reason: "Enter a gap ≥ 0 mm" };
      }
      gapMm = g;
    }
  }
  if (interactive && opts?.direction == null) {
    const raw = window.prompt(
      "Array direction along wall: f = forward, r = reverse",
      "f",
    );
    if (raw == null) return { added: 0, ids: [], reason: "Cancelled" };
    const key = String(raw).trim().toLowerCase();
    if (
      key === "" ||
      key === "f" ||
      key === "forward" ||
      key === "+" ||
      key === "1"
    ) {
      direction = "forward";
    } else if (
      key === "r" ||
      key === "reverse" ||
      key === "-" ||
      key === "2"
    ) {
      direction = "reverse";
    } else {
      return {
        added: 0,
        ids: [],
        reason: "Enter f (forward) or r (reverse)",
      };
    }
  }
  if (interactive && opts?.clipToWall == null) {
    const raw = window.prompt(
      "Clip array to wall length? y = yes, n = no",
      "n",
    );
    if (raw == null) return { added: 0, ids: [], reason: "Cancelled" };
    const key = String(raw).trim().toLowerCase();
    if (key === "" || key === "n" || key === "no" || key === "0") {
      clipToWall = false;
    } else if (key === "y" || key === "yes" || key === "1") {
      clipToWall = true;
    } else {
      return {
        added: 0,
        ids: [],
        reason: "Enter y (clip) or n (no clip)",
      };
    }
  }

  const n = Math.max(1, Math.min(48, Math.floor(count ?? 1)));
  const gap = Math.max(0, gapMm ?? 0);
  const copies = buildLinearArrayCopiesAlongWall(src, wall, n, gap, {
    direction,
    clipToWall,
  });
  const clippedCount = clipToWall ? Math.max(0, n - copies.length) : 0;
  if (copies.length === 0) {
    return {
      added: 0,
      ids: [],
      reason: clipToWall
        ? "No room along wall for array copies"
        : "Could not place array copies",
      direction,
      clippedCount: clipToWall ? n : 0,
      requested: n,
    };
  }

  const newIds = copies.map((c) => c.id);
  const last = newIds[newIds.length - 1]!;
  commit({
    ...scene,
    objects: [...scene.objects, ...copies],
    selectedId: last,
    selectedIds: newIds,
    activeWallId: wall.id,
    cursor: { ...scene.cursor, nextObjectId: last },
  });
  return {
    added: copies.length,
    ids: newIds,
    direction,
    clippedCount,
    requested: n,
  };
}

/** Toast / status line for {@link arrayCopySelectedAlongWall}. */
export function formatArrayAlongWallResult(r: {
  added: number;
  reason?: string;
  direction?: "forward" | "reverse";
  clippedCount?: number;
}): string {
  if (r.added <= 0) return r.reason ?? "Array along wall failed";
  const dir = r.direction === "reverse" ? " reverse" : "";
  const clip =
    r.clippedCount && r.clippedCount > 0
      ? ` · clipped ${r.clippedCount} past wall end`
      : "";
  return `Arrayed ${r.added}${dir} along wall${clip}`;
}

function articleToSceneObject(
  article: CatalogArticle,
  x: number,
  y: number,
  z: number,
  wallId: string | null,
  opts?: {
    idNonce?: string;
    groupId?: string;
    groupName?: string;
  },
): SceneObject {
  const nonce =
    opts?.idNonce ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const id = `cat-${article.code}-${nonce}`;
  const kind: SceneObjectKind =
    article.kind === "decor" || article.decorSubtype
      ? "decor"
      : article.kind;
  const mountZ =
    article.mountZMm != null && Number.isFinite(article.mountZMm)
      ? article.mountZMm
      : z;
  const base: SceneObject = {
    id,
    kind,
    name: article.description.replace(/\.$/, ""),
    sku: article.code,
    description: article.description,
    wallId,
    x,
    y,
    z: kind === "decor" && article.decorSubtype === "art" ? mountZ : z,
    width: article.width,
    depth: article.depth,
    height: article.height,
    rotYDeg: 0,
    color: article.color,
    ...(opts?.groupId
      ? {
          groupId: opts.groupId,
          ...(opts.groupName ? { groupName: opts.groupName } : {}),
        }
      : {}),
    ...(article.decorSubtype || kind === "decor"
      ? {
          decorSubtype:
            article.decorSubtype ??
            (article.code.startsWith("PLNT")
              ? ("plant" as const)
              : article.code.startsWith("ART")
                ? ("art" as const)
                : article.code.startsWith("STOOL")
                  ? ("stool" as const)
                  : ("accessory" as const)),
        }
      : {}),
  };
  if (article.kind === "cabinet" || article.kind === "island") {
    return {
      ...base,
      handle: handleFromDrawingDefaults(),
      doorFront: doorFrontFromDrawingDefaults(),
    };
  }
  if (article.kind === "appliance" || article.kind === "hood") {
    const builtIn = article.kind === "appliance" && article.purpose !== "Cooktops";
    return {
      ...base,
      applianceConfig: defaultApplianceConfig(base, {
        builtIn,
        freestanding: !builtIn,
        fuel:
          article.purpose === "Cooktops"
            ? "induction"
            : article.purpose === "Oven" || article.purpose === "Steamer"
              ? "electric"
              : "electric",
        hinge:
          article.purpose === "Left hinge"
            ? "left"
            : article.purpose === "Right hinge"
              ? "right"
              : article.purpose === "Cooktops" ||
                  article.purpose === "Sink" ||
                  article.purpose === "Microwave"
                ? "none"
                : "left",
      }),
    };
  }
  return base;
}

export type PlaceCatalogOptions = {
  /** Accepted mandatory / optional associated products (BOM / quote lines). */
  associatedProducts?: AssociatedProductLine[];
  /** Omit to keep the placement convention used by legacy callers. */
  wallPlacement?: boolean;
};

/** Place catalog article near selection (or room center). Returns new object id. */
export function addCatalogArticle(
  article: CatalogArticle,
  options?: PlaceCatalogOptions,
): string {
  const selected = getSelectedObject();
  const bounds = roomBounds(scene);
  let x: number;
  let y: number;
  let z = 0;
  let wallId: string | null = null;
  let rotation = 0;
  const wallHeight = scene.drawingDefaults?.wallUnitHeightMm ?? 1400;
  const elevation = article.kind === "hood" || article.unitType === "Wall unit"
    ? wallHeight
    : article.kind === "cabinet" && article.unitType === "Base unit"
      ? scene.drawingDefaults?.plinthHeightMm ?? 0
      : 0;

  if (selected) {
    x = selected.x + selected.width + 40;
    y = selected.y;
    z = elevation;
    wallId = selected.wallId ?? null;
  } else {
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    x = cx - article.width / 2;
    y = cy - article.depth / 2;
    z = elevation;
  }

  if (options?.wallPlacement === false) wallId = null;
  const wall = options?.wallPlacement && article.kind !== "island" &&
    (article.category === "cabinets" || article.category === "appliances")
    ? scene.walls.find((w) => w.id === (selected?.wallId ?? scene.activeWallId) && w.boundary !== "virtual")
    : undefined;
  if (wall && wallLen(wall) >= article.width) {
    const length = wallLen(wall);
    const ux = (wall.end.x - wall.start.x) / length;
    const uy = (wall.end.y - wall.start.y) / length;
    const boundary = getRoomBoundary(scene.walls).polygon;
    const offset = wall.thickness / 2;
    const forward = !boundary || pointInRoom({
      x: (wall.start.x + wall.end.x) / 2 - uy * (offset + 1),
      y: (wall.start.y + wall.end.y) / 2 + ux * (offset + 1),
    }, boundary);
    const origin = forward ? wall.start : wall.end;
    const dx = forward ? ux : -ux;
    const dy = forward ? uy : -uy;
    const continuesRun = selected?.wallId === wall.id && Math.abs(selected.z - z) < 1;
    const anchor = continuesRun ? selected : { x: scene.cursor.worldX, y: scene.cursor.worldY };
    const along = (anchor.x - origin.x) * dx + (anchor.y - origin.y) * dy +
      (continuesRun ? selected.width : 0);
    const t = Math.min(length - article.width, Math.max(0, along));
    x = origin.x + dx * t - dy * offset;
    y = origin.y + dy * t + dx * offset;
    wallId = wall.id;
    rotation = Math.atan2(dy, dx) * 180 / Math.PI;
  }
  const obj = articleToSceneObject(article, x, y, z, wallId);
  obj.rotYDeg = rotation;
  if (obj.kind === "island" && options?.wallPlacement !== undefined) obj.wallId = null;
  if (options?.associatedProducts?.length) {
    obj.associatedProducts = options.associatedProducts.map((l) => ({
      ...l,
      qty: Math.max(1, Math.floor(l.qty) || 1),
    }));
  }
  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: { ...scene.cursor, nextObjectId: obj.id },
  });
  return obj.id;
}

export type PlaceCatalogMacroOptions = {
  /** Stamp a shared groupId on every placed object (default true). */
  asGroup?: boolean;
  /** Optional display name stored on each object as groupName. */
  groupName?: string;
  /** Explicit group id; generated when asGroup and omitted. */
  groupId?: string;
};

/**
 * One-click place a macro / product set (e.g. sink base + sink + tap).
 * Items are positioned relative to an origin near the selection (or room center).
 * By default the placed set shares a groupId so it moves/selects as a group.
 */
export function placeCatalogMacro(
  items: ReadonlyArray<{
    article: CatalogArticle;
    offsetX?: number;
    offsetY?: number;
    offsetZ?: number;
  }>,
  options?: PlaceCatalogMacroOptions,
): string[] {
  if (!items.length) return [];
  const selected = getSelectedObject();
  const bounds = roomBounds(scene);
  let originX: number;
  let originY: number;
  let wallId: string | null = null;

  if (selected) {
    originX = selected.x + selected.width + 40;
    originY = selected.y;
    wallId = selected.wallId ?? null;
  } else {
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    originX = cx;
    originY = cy;
  }

  const asGroup = options?.asGroup !== false;
  const groupId = asGroup
    ? options?.groupId?.trim() ||
      `grp-macro-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    : undefined;
  const groupName = asGroup
    ? options?.groupName?.trim() || undefined
    : undefined;

  const placed: SceneObject[] = [];
  let i = 0;
  for (const row of items) {
    const { article } = row;
    const z =
      row.offsetZ != null
        ? row.offsetZ
        : article.kind === "hood" || article.unitType === "Wall unit"
          ? 1400
          : 0;
    const obj = articleToSceneObject(
      article,
      originX + (row.offsetX ?? 0),
      originY + (row.offsetY ?? 0),
      z,
      wallId,
      {
        idNonce: `${Date.now().toString(36)}-${i}`,
        groupId,
        groupName,
      },
    );
    placed.push(obj);
    i += 1;
  }

  const last = placed[placed.length - 1]!;
  commit({
    ...scene,
    objects: [...scene.objects, ...placed],
    selectedId: last.id,
    selectedIds: placed.map((o) => o.id),
    cursor: { ...scene.cursor, nextObjectId: last.id },
  });
  return placed.map((o) => o.id);
}

/** Expand selection to every object sharing the given groupId. */
export function selectObjectGroup(groupId: string): number {
  const gid = groupId.trim();
  if (!gid) return 0;
  const ids = scene.objects
    .filter((o) => o.groupId === gid)
    .map((o) => o.id);
  if (!ids.length) return 0;
  commit({
    ...scene,
    selectedId: ids[0]!,
    selectedIds: ids,
  });
  return ids.length;
}

/** Clear groupId/groupName on the current multi-selection. */
export function ungroupSelectedObjects(): number {
  const selected = new Set(
    (scene.selectedIds?.length
      ? scene.selectedIds
      : scene.selectedId
        ? [scene.selectedId]
        : []) as string[],
  );
  if (!selected.size) return 0;
  let n = 0;
  const objects = scene.objects.map((o) => {
    if (!selected.has(o.id) || !o.groupId) return o;
    n += 1;
    const next: SceneObject = { ...o };
    delete next.groupId;
    delete next.groupName;
    return next;
  });
  if (!n) return 0;
  commit({ ...scene, objects });
  return n;
}

/**
 * Adjust scene instance count for a picklist / BOM code.
 * Increasing qty duplicates the last matching object (or places from catalog);
 * decreasing removes trailing instances.
 */
export function setPicklistQtyForCode(
  code: string,
  qty: number,
  resolveArticle?: (code: string) => CatalogArticle | null | undefined,
): boolean {
  const target = Math.max(0, Math.floor(qty));
  const matches = scene.objects.filter((o) => (o.sku ?? o.id) === code);
  const current = matches.length;
  if (target === current) return false;

  if (target < current) {
    const removeIds = new Set(
      matches.slice(target).map((o) => o.id),
    );
    const removed = scene.objects.filter((o) => removeIds.has(o.id));
    let objects = scene.objects.filter((o) => !removeIds.has(o.id));
    if (removed.some((o) => o.kind === "worktop")) {
      objects = recomputeAllWorktopJoints(objects);
    }
    const selectedIds = (scene.selectedIds ?? []).filter(
      (sid) => !removeIds.has(sid),
    );
    const selectedId =
      scene.selectedId && removeIds.has(scene.selectedId)
        ? (selectedIds[0] ?? null)
        : scene.selectedId;
    commit({
      ...scene,
      objects,
      selectedId,
      selectedIds,
      cursor: { ...scene.cursor, nextObjectId: selectedId },
    });
    revokeOrphanGltfUrls(removed, objects);
    return true;
  }

  const toAdd = target - current;
  const template = matches[matches.length - 1];
  const article = resolveArticle?.(code) ?? null;
  const added: SceneObject[] = [];
  for (let i = 0; i < toAdd; i += 1) {
    if (template) {
      const id = `cat-${code}-${Date.now().toString(36)}-${i}`;
      added.push({
        ...template,
        id,
        x: template.x + (template.width + 40) * (i + 1),
      });
    } else if (article) {
      const bounds = roomBounds(scene);
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      added.push(
        articleToSceneObject(
          article,
          cx - article.width / 2 + (article.width + 40) * i,
          cy - article.depth / 2,
          article.kind === "hood" || article.unitType === "Wall unit" ? 1400 : 0,
          null,
        ),
      );
    }
  }
  if (!added.length) return false;
  const last = added[added.length - 1]!;
  commit({
    ...scene,
    objects: [...scene.objects, ...added],
    selectedId: last.id,
    selectedIds: added.map((o) => o.id),
    cursor: { ...scene.cursor, nextObjectId: last.id },
  });
  return true;
}

/** Replace selected scene object's sku / dims from catalog article. */
export function replaceSelectedWithCatalog(
  article: CatalogArticle,
  options?: PlaceCatalogOptions,
): boolean {
  const id = scene.selectedId;
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  const nextObj: SceneObject = {
    ...prev,
    kind: article.kind,
    name: article.description.replace(/\.$/, ""),
    sku: article.code,
    description: article.description,
    width: article.width,
    depth: article.depth,
    height: article.height,
    color: article.color,
    z:
      article.kind === "hood" || article.unitType === "Wall unit"
        ? prev.z || 1400
        : prev.z,
    associatedProducts: options?.associatedProducts?.length
      ? options.associatedProducts.map((l) => ({
          ...l,
          qty: Math.max(1, Math.floor(l.qty) || 1),
        }))
      : undefined,
  };
  const objects = [...scene.objects];
  objects[idx] = nextObj;
  commit({
    ...scene,
    objects,
    selectedId: nextObj.id,
    selectedIds: [nextObj.id],
    cursor: { ...scene.cursor, nextObjectId: nextObj.id },
  });
  return true;
}

/** Wave 11 · Lane 9 — bulk SKU swap options (pose always kept). */
export type BulkArticleReplaceOptions = {
  /** Keep instance W/D/H when positive (default true). */
  keepDimensions?: boolean;
  /** Keep handle + doorFront on cabinets/islands (default true). */
  keepHandles?: boolean;
  /** Keep associatedProducts lines (default true). */
  keepAssociations?: boolean;
  /** Keep finishId / veneer / instance color (default true). */
  keepFinish?: boolean;
};

export type BulkArticleReplaceScope =
  | { mode: "selection" }
  | { mode: "sku"; fromSku: string };

export type BulkArticleReplaceResult = {
  replacedIds: string[];
  skippedIds: string[];
  count: number;
};

const DEFAULT_BULK_REPLACE_OPTIONS: Required<BulkArticleReplaceOptions> = {
  keepDimensions: true,
  keepHandles: true,
  keepAssociations: true,
  keepFinish: true,
};

/** Unique SKUs currently placed (cabinets / islands / appliances with a code). */
export function listSceneArticleSkuCounts(): Array<{
  sku: string;
  count: number;
}> {
  const counts = new Map<string, number>();
  for (const o of scene.objects) {
    const sku = o.sku?.trim();
    if (!sku) continue;
    if (
      o.kind !== "cabinet" &&
      o.kind !== "island" &&
      o.kind !== "appliance" &&
      o.kind !== "hood"
    ) {
      continue;
    }
    counts.set(sku, (counts.get(sku) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([sku, count]) => ({ sku, count }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

function isBulkReplaceableObject(o: SceneObject): boolean {
  return (
    o.kind === "cabinet" ||
    o.kind === "island" ||
    o.kind === "appliance" ||
    o.kind === "hood"
  );
}

/** Resolve which scene objects a bulk replace would touch (no commit). */
export function resolveBulkReplaceTargets(
  scope: BulkArticleReplaceScope,
): SceneObject[] {
  if (scope.mode === "sku") {
    const code = scope.fromSku.trim();
    if (!code) return [];
    return scene.objects.filter(
      (o) => isBulkReplaceableObject(o) && o.sku === code,
    );
  }
  const ids = selectionObjectIds();
  const fromSel = ids
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isBulkReplaceableObject(o!));
  if (fromSel.length) return fromSel;
  const primary = getSelectedObject();
  if (primary && isBulkReplaceableObject(primary)) return [primary];
  return [];
}

function applyCatalogSkuKeepingPose(
  prev: SceneObject,
  article: CatalogArticle,
  opts: Required<BulkArticleReplaceOptions>,
): SceneObject {
  const next: SceneObject = {
    ...prev,
    kind: article.kind,
    name: article.description.replace(/\.$/, ""),
    sku: article.code,
    description: article.description,
    width: opts.keepDimensions && prev.width > 0 ? prev.width : article.width,
    depth: opts.keepDimensions && prev.depth > 0 ? prev.depth : article.depth,
    height:
      opts.keepDimensions && prev.height > 0 ? prev.height : article.height,
    color:
      opts.keepFinish && prev.color?.trim() ? prev.color : article.color,
  };
  /* Pose / wall / grouping fields come from ...prev (x,y,z,rotYDeg,wallId…). */
  if (!opts.keepFinish) {
    delete next.finishId;
    delete next.veneer;
  }
  if (!opts.keepHandles) {
    delete next.handle;
    delete next.doorFront;
  }
  if (!opts.keepAssociations) {
    delete next.associatedProducts;
  }
  return next;
}

/**
 * Bulk replace SKU on multi-selection or all instances of a code.
 * Keeps pose; optionally keeps dims / handles / associations / finish.
 * Does not open the place/assoc dialog (preserves existing lines when kept).
 */
export function bulkReplaceArticles(
  article: CatalogArticle,
  scope: BulkArticleReplaceScope,
  options?: BulkArticleReplaceOptions,
): BulkArticleReplaceResult {
  const opts: Required<BulkArticleReplaceOptions> = {
    ...DEFAULT_BULK_REPLACE_OPTIONS,
    ...options,
  };
  const targets = resolveBulkReplaceTargets(scope);
  if (!targets.length) {
    return { replacedIds: [], skippedIds: [], count: 0 };
  }
  const targetIds = new Set(targets.map((t) => t.id));
  const replacedIds: string[] = [];
  const skippedIds: string[] = [];
  const objects = scene.objects.map((o) => {
    if (!targetIds.has(o.id)) return o;
    if (o.sku === article.code) {
      skippedIds.push(o.id);
      return o;
    }
    replacedIds.push(o.id);
    return applyCatalogSkuKeepingPose(o, article, opts);
  });
  if (!replacedIds.length) {
    return { replacedIds: [], skippedIds, count: 0 };
  }
  const primary = replacedIds[0]!;
  commit({
    ...scene,
    objects,
    selectedId: primary,
    selectedIds: replacedIds,
    cursor: { ...scene.cursor, nextObjectId: primary },
  });
  return { replacedIds, skippedIds, count: replacedIds.length };
}

export function bulkReplaceToastMessage(
  result: BulkArticleReplaceResult,
  articleCode: string,
): string {
  if (result.count <= 0) {
    if (result.skippedIds.length) {
      return `No change — already ${articleCode}`;
    }
    return "No cabinets selected / matching code";
  }
  const skip =
    result.skippedIds.length > 0
      ? ` (${result.skippedIds.length} already ${articleCode})`
      : "";
  return `Replaced ${result.count} → ${articleCode}${skip}`;
}

/** Select first scene instance of article sku and request plan pan-to-center. */
export function centerOnCatalogArticle(article: CatalogArticle): boolean {
  const match = scene.objects.find((o) => o.sku === article.code);
  if (!match) return false;
  setSelectedId(match.id);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("studiocad:plan-center-on", {
        detail: {
          x: match.x + match.width / 2,
          y: match.y + match.depth / 2,
          id: match.id,
        },
      }),
    );
  }
  return true;
}

/**
 * Add a worktop spanning selected base cabinets/islands (multi-select),
 * else the single selection, else all base units on the active wall,
 * else every base unit in the scene.
 */
export function addWorktopSpanningSelection(): string | null {
  if (findWorktopLayoutClashes(scene.objects).length) return null;
  const multi = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isBaseCabinetLike(o!));
  let cabs: SceneObject[];
  if (multi.length > 0) {
    cabs = multi;
  } else {
    const selected = getSelectedObject();
    if (selected && isBaseCabinetLike(selected)) {
      cabs = [selected];
    } else if (scene.activeWallId) {
      cabs = scene.objects.filter(
        (o) => isBaseCabinetLike(o) && o.wallId === scene.activeWallId,
      );
      if (cabs.length === 0) {
        cabs = scene.objects.filter(isBaseCabinetLike);
      }
    } else {
      cabs = scene.objects.filter(isBaseCabinetLike);
    }
  }
  const defaults = worktopDrawingOptions();
  const bounds = spanCabinetsBounds(cabs, defaults.overhangMm);
  if (!bounds) return null;
  const obj = buildWorktopObject({
    ...defaults,
    minX: bounds.minX,
    minY: bounds.minY,
    maxX: bounds.maxX,
    maxY: bounds.maxY,
    z: bounds.zTop,
    name:
      cabs.length === 1
        ? `Worktop (${cabs[0]!.name})`
        : `Worktop (${cabs.length} units)`,
  });
  const objects = recomputeAllWorktopJoints([...scene.objects, obj]);
  commit({
    ...scene,
    objects,
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: { ...scene.cursor, nextObjectId: obj.id },
  });
  return obj.id;
}

/**
 * Auto-add recessed plinths under selected / wall / all base cabinets.
 * Prefer contiguous run strips (Wave 7 deepen); seats carcasses on plinth height.
 * Skips cabinets that already have a plinth.
 */
export function addPlinthsUnderBaseCabinets(opts?: {
  heightMm?: number;
  asRuns?: boolean;
}): {
  added: number;
  ids: string[];
} {
  const cabs = selectBaseCabinetsForPlinths(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasCoveringFor(scene.objects, "plinth", c.id));
  if (cabs.length === 0) return { added: 0, ids: [] };

  const height = opts?.heightMm ?? scene.drawingDefaults?.plinthHeightMm ?? DEFAULT_PLINTH_HEIGHT_MM;
  const asRuns = opts?.asRuns !== false;
  const plinths = asRuns
    ? buildPlinthsForBaseRuns(cabs, scene.objects, { heightMm: height })
    : cabs.map((c) => buildPlinthForCabinet(c, { heightMm: height }));
  if (plinths.length === 0) return { added: 0, ids: [] };
  const seated = seatCabinetsOnPlinths(cabs, height);
  const seatedById = new Map(seated.map((c) => [c.id, c]));
  const objects = [
    ...scene.objects.map((o) => seatedById.get(o.id) ?? o),
    ...plinths,
  ];
  const ids = plinths.map((p) => p.id);
  commit({
    ...scene,
    objects,
    selectedId: ids[0] ?? scene.selectedId,
    selectedIds: ids.length > 0 ? ids : scene.selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: ids[0] ?? scene.cursor.nextObjectId,
    },
  });
  return { added: plinths.length, ids };
}

/** Raise thin plinths to a deeper height (PL150) and reseat carcasses. */
export function deepenThinPlinthsInScene(opts?: {
  minHeightMm?: number;
  targetHeightMm?: number;
  /** When true, also sync skirting heights on the same base runs. */
  syncSkirtings?: boolean;
}): { updated: number; ids: string[]; skirtingIds: string[] } {
  const result = deepenThinPlinths(scene.objects, {
    minHeightMm: opts?.minHeightMm,
    targetHeightMm: opts?.targetHeightMm ?? DEEP_PLINTH_HEIGHT_MM,
    syncSkirtings: opts?.syncSkirtings,
  });
  if (result.updatedPlinthIds.length === 0) {
    return { updated: 0, ids: [], skirtingIds: [] };
  }
  const selectIds = [
    ...result.updatedPlinthIds,
    ...result.updatedSkirtingIds,
  ];
  commit({
    ...scene,
    objects: result.objects,
    selectedId: selectIds[0] ?? scene.selectedId,
    selectedIds: selectIds.length > 0 ? selectIds : scene.selectedIds,
  });
  return {
    updated: result.updatedPlinthIds.length,
    ids: result.updatedPlinthIds,
    skirtingIds: result.updatedSkirtingIds,
  };
}

/**
 * Continuous skirting / toe-kick along selected / wall / all base runs.
 * Optionally syncs height with existing plinths (default on).
 */
export function addSkirtingsAlongBaseRuns(opts?: {
  heightMm?: number;
  depthMm?: number;
  asRuns?: boolean;
  syncWithPlinthHeight?: boolean;
}): { added: number; ids: string[] } {
  const sync = opts?.syncWithPlinthHeight !== false;
  const cabs = selectBaseCabinetsForPlinths(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasCoveringFor(scene.objects, "skirting", c.id));
  if (cabs.length === 0) return { added: 0, ids: [] };

  const heightFallback =
    scene.drawingDefaults?.plinthHeightMm ?? DEFAULT_SKIRTING_HEIGHT_MM;
  const asRuns = opts?.asRuns !== false;
  const skirtings = asRuns
    ? buildSkirtingsForBaseRuns(cabs, scene.objects, {
        heightMm: opts?.heightMm,
        depthMm: opts?.depthMm,
        fallbackHeightMm: heightFallback,
        syncWithPlinthHeight: sync,
      })
    : cabs.map((c) => {
        const fromPlinth = sync
          ? scene.objects.find(
              (o) =>
                o.kind === "plinth" &&
                (o.coveringParentIds?.includes(c.id) ||
                  (o.description ?? "").includes(c.id)),
            )?.height
          : undefined;
        return buildSkirtingForCabinet(c, {
          heightMm: opts?.heightMm ?? fromPlinth ?? heightFallback,
          depthMm: opts?.depthMm,
        });
      });
  if (skirtings.length === 0) return { added: 0, ids: [] };
  const ids = skirtings.map((s) => s.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...skirtings],
    selectedId: ids[0] ?? scene.selectedId,
    selectedIds: ids.length > 0 ? ids : scene.selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: ids[0] ?? scene.cursor.nextObjectId,
    },
  });
  return { added: skirtings.length, ids };
}

/** Raise thin skirting / toe-kick to SK150; optional plinth height sync. */
export function deepenThinSkirtingsInScene(opts?: {
  minHeightMm?: number;
  targetHeightMm?: number;
  syncWithPlinth?: boolean;
}): { updated: number; ids: string[]; plinthIds: string[] } {
  const result = deepenThinSkirtings(scene.objects, {
    minHeightMm: opts?.minHeightMm,
    targetHeightMm: opts?.targetHeightMm ?? DEEP_SKIRTING_HEIGHT_MM,
    syncWithPlinth: opts?.syncWithPlinth,
  });
  if (result.updatedSkirtingIds.length === 0) {
    return { updated: 0, ids: [], plinthIds: [] };
  }
  const selectIds = [
    ...result.updatedSkirtingIds,
    ...result.updatedPlinthIds,
  ];
  commit({
    ...scene,
    objects: result.objects,
    selectedId: selectIds[0] ?? scene.selectedId,
    selectedIds: selectIds.length > 0 ? selectIds : scene.selectedIds,
  });
  return {
    updated: result.updatedSkirtingIds.length,
    ids: result.updatedSkirtingIds,
    plinthIds: result.updatedPlinthIds,
  };
}

/** Copy plinth heights onto skirting that shares the same base parents. */
export function syncSkirtingWithPlinthHeightsInScene(): {
  updated: number;
  ids: string[];
} {
  const result = syncSkirtingHeightsWithPlinths(scene.objects);
  if (result.updatedSkirtingIds.length === 0) {
    return { updated: 0, ids: [] };
  }
  commit({
    ...scene,
    objects: result.objects,
    selectedId: result.updatedSkirtingIds[0] ?? scene.selectedId,
    selectedIds: result.updatedSkirtingIds,
  });
  return {
    updated: result.updatedSkirtingIds.length,
    ids: result.updatedSkirtingIds,
  };
}

/** Project drawing-default plinth height (does not reshape coverings). */
export function setProjectPlinthHeightMm(heightMm: number): boolean {
  const height = clampPlinthHeightMm(heightMm);
  const prev = scene.drawingDefaults ?? DEFAULT_DRAWING_DEFAULTS;
  return setDrawingDefaults({ ...prev, plinthHeightMm: height });
}

/** Shop-wide default plinth height (browser prefs — not Flex Cloud org). */
export function setShopPlinthHeightMm(heightMm: number): number {
  const height = clampPlinthHeightMm(heightMm);
  useGlobalSettingsStore.getState().setDefaultPlinthHeightMm(height);
  return height;
}

export function getShopPlinthHeightMm(): number {
  return clampPlinthHeightMm(
    useGlobalSettingsStore.getState().defaultPlinthHeightMm,
  );
}

export function getProjectPlinthHeightMm(): number {
  return clampPlinthHeightMm(
    scene.drawingDefaults?.plinthHeightMm ??
      useGlobalSettingsStore.getState().defaultPlinthHeightMm ??
      DEFAULT_PLINTH_HEIGHT_MM,
  );
}


/** Shop-wide aisle clearance default (browser prefs). */
export function setShopAisleClearanceMm(mm: number): number {
  const depth = clampAisleClearanceMm(mm, DEFAULT_AISLE_CLEARANCE_MM);
  useGlobalSettingsStore.getState().setDefaultAisleClearanceMm(depth);
  return depth;
}

export function getShopAisleClearanceMm(): number {
  return clampAisleClearanceMm(
    useGlobalSettingsStore.getState().defaultAisleClearanceMm ??
      DEFAULT_AISLE_CLEARANCE_MM,
  );
}

/** Project aisle clearance (CadScene); falls back to shop then 1000. */
export function setProjectAisleClearanceMm(mm: number): boolean {
  const depth = clampAisleClearanceMm(mm, DEFAULT_AISLE_CLEARANCE_MM);
  if (scene.aisleClearanceMm === depth) return false;
  commit({ ...scene, aisleClearanceMm: depth }, "Aisle clearance");
  return true;
}

export function getProjectAisleClearanceMm(): number {
  return clampAisleClearanceMm(
    scene.aisleClearanceMm ??
      useGlobalSettingsStore.getState().defaultAisleClearanceMm ??
      DEFAULT_AISLE_CLEARANCE_MM,
  );
}

/** Depth resolver for plan bands / design-check (object → project → shop). */
export function resolveSceneAisleClearanceMm(obj: SceneObject): number {
  return resolveObjectAisleClearanceMm(
    obj,
    scene.aisleClearanceMm,
    useGlobalSettingsStore.getState().defaultAisleClearanceMm ??
      DEFAULT_AISLE_CLEARANCE_MM,
  );
}

/** Set / clear per-object aisle clearance override (null clears). */
export function setSelectedAisleClearanceMm(mm: number | null): boolean {
  const id = scene.selectedId;
  if (!id) return false;
  const obj = scene.objects.find((o) => o.id === id);
  if (!obj) return false;
  if (mm == null) {
    if (obj.aisleClearanceMm == null) return false;
    return updateObjectProps(id, { aisleClearanceMm: undefined });
  }
  const depth = clampAisleClearanceMm(mm, DEFAULT_AISLE_CLEARANCE_MM);
  if (obj.aisleClearanceMm === depth) return false;
  return updateObjectProps(id, { aisleClearanceMm: depth });
}

/** Set / clear plan swing depth override (null clears). */
export function setSelectedSwingDepthMm(mm: number | null): boolean {
  const id = scene.selectedId;
  if (!id) return false;
  const obj = scene.objects.find((o) => o.id === id);
  if (!obj) return false;
  if (mm == null) {
    let changed = false;
    if (obj.swingDepthMm != null) {
      changed = updateObjectProps(id, { swingDepthMm: undefined }) || changed;
    }
    if (obj.applianceConfig?.swingDepthMm != null) {
      const { swingDepthMm: _s, ...rest } = obj.applianceConfig;
      void _s;
      changed =
        patchSelectedApplianceConfig({
          ...rest,
          swingDepthMm: undefined,
        }) || changed;
      // patch may not clear — force via setSelectedApplianceConfig
      if (obj.applianceConfig.swingDepthMm != null) {
        const next = { ...obj.applianceConfig };
        delete next.swingDepthMm;
        setSelectedApplianceConfig(next);
        changed = true;
      }
    }
    return changed;
  }
  const depth = Math.max(1, Math.round(mm));
  if (obj.kind === "appliance" || obj.kind === "hood") {
    return patchSelectedApplianceConfig({ swingDepthMm: depth });
  }
  if (obj.swingDepthMm === depth) return false;
  return updateObjectProps(id, { swingDepthMm: depth });
}

/** Set cabinet / door swing hinge side (left/right). */
export function setSelectedSwingSide(
  side: "left" | "right" | null,
): boolean {
  const id = scene.selectedId;
  if (!id) return false;
  const obj = scene.objects.find((o) => o.id === id);
  if (!obj) return false;
  if (obj.kind === "appliance" || obj.kind === "hood") {
    if (side == null) {
      return patchSelectedApplianceConfig({ hinge: "none" });
    }
    return patchSelectedApplianceConfig({ hinge: side });
  }
  if (side == null) {
    if (obj.swing == null) return false;
    return updateObjectProps(id, { swing: undefined });
  }
  if (obj.swing === side) return false;
  return updateObjectProps(id, { swing: side });
}


/**
 * Set project (and optional shop) plinth default, then apply to all base
 * plinths / skirting present. Cornice / pelmet / filler runs are left alone.
 */
export function applyGlobalPlinthHeightInScene(opts?: {
  heightMm?: number;
  /** Persist into scene.drawingDefaults (default true). */
  updateProjectDefault?: boolean;
  /** Persist into shop Global settings (default false). */
  updateShopDefault?: boolean;
}): {
  updatedPlinths: number;
  updatedSkirtings: number;
  seatedCabs: number;
  heightMm: number;
  ids: string[];
} {
  const height = clampPlinthHeightMm(
    opts?.heightMm ?? getProjectPlinthHeightMm(),
  );
  if (opts?.updateShopDefault) {
    setShopPlinthHeightMm(height);
  }
  const result = applyGlobalPlinthHeight(scene.objects, height);
  const changed =
    result.updatedPlinthIds.length > 0 ||
    result.updatedSkirtingIds.length > 0 ||
    result.seatedCabIds.length > 0;
  const selectIds = [
    ...result.updatedPlinthIds,
    ...result.updatedSkirtingIds,
  ];
  const updateProject = opts?.updateProjectDefault !== false;
  const prevDefault = scene.drawingDefaults?.plinthHeightMm;
  const defaultsNeedWrite =
    updateProject &&
    (scene.drawingDefaults == null ||
      prevDefault == null ||
      Math.abs(prevDefault - height) >= 0.5);
  if (changed || defaultsNeedWrite) {
    commit({
      ...scene,
      objects: result.objects,
      drawingDefaults: defaultsNeedWrite
        ? {
            ...(scene.drawingDefaults ?? DEFAULT_DRAWING_DEFAULTS),
            plinthHeightMm: height,
          }
        : scene.drawingDefaults,
      selectedId: selectIds[0] ?? scene.selectedId,
      selectedIds: selectIds.length > 0 ? selectIds : scene.selectedIds,
    });
  }
  return {
    updatedPlinths: result.updatedPlinthIds.length,
    updatedSkirtings: result.updatedSkirtingIds.length,
    seatedCabs: result.seatedCabIds.length,
    heightMm: height,
    ids: selectIds,
  };
}

/** End fillers on the left/right of selected base/wall cabinets. */
export function addEndFillersForSelection(
  side: "left" | "right" = "left",
): { added: number; ids: string[] } {
  const targets = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter(
      (o): o is SceneObject =>
        Boolean(o) &&
        (o!.kind === "cabinet" || o!.kind === "island") &&
        !hasCoveringFor(scene.objects, "filler", o!.id, side),
    );
  if (targets.length === 0) return { added: 0, ids: [] };
  const fillers = targets.map((c) => buildEndFillerForCabinet(c, side));
  const ids = fillers.map((f) => f.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...fillers],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: fillers.length, ids };
}

function selectedRunCabinets(): SceneObject[] {
  const fromSel = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isCabinetLikeForRun(o!));
  if (fromSel.length > 0) {
    // Expand freestanding / island-run members so align/distribute/fillers
    // operate on the whole bank when any unit is selected.
    const expanded = new Map<string, SceneObject>();
    for (const c of fromSel) {
      if (isFreestandingForIslandRun(c)) {
        for (const m of resolveIslandRunMembers(c, scene.objects)) {
          if (isCabinetLikeForRun(m)) expanded.set(m.id, m);
        }
      } else {
        expanded.set(c.id, c);
      }
    }
    return [...expanded.values()];
  }
  if (scene.activeWallId) {
    const onWall = scene.objects.filter(
      (o) => isCabinetLikeForRun(o) && o.wallId === scene.activeWallId,
    );
    if (onWall.length > 0) return onWall;
  }
  return scene.objects.filter(isCabinetLikeForRun);
}

function selectedIslandRunCabinets(): SceneObject[] {
  const fromSel = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isIslandLikeForRun(o!));
  if (fromSel.length > 0) {
    const expanded = new Map<string, SceneObject>();
    for (const c of fromSel) {
      for (const m of resolveIslandRunMembers(c, scene.objects)) {
        if (isIslandLikeForRun(m)) expanded.set(m.id, m);
      }
    }
    return [...expanded.values()];
  }
  return scene.objects.filter(isIslandLikeForRun);
}

/**
 * Insert a filler in the gap between exactly two selected cabinets,
 * or prompt for a manual width when the gap is known.
 */
export function insertFillerBetweenSelection(
  widthMm?: number,
): { added: number; ids: string[]; reason?: string } {
  const cabs = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isCabinetLikeForRun(o!));
  if (cabs.length !== 2) {
    return {
      added: 0,
      ids: [],
      reason: "Select exactly two cabinets to fill the gap between them",
    };
  }
  let width = widthMm;
  if (width == null) {
    const raw = window.prompt("Filler width (mm)", "50");
    if (raw == null) return { added: 0, ids: [], reason: "Cancelled" };
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 10) {
      return { added: 0, ids: [], reason: "Width must be ≥ 10 mm" };
    }
    width = n;
  }
  const filler = buildGapFillerBetweenCabinets(cabs[0]!, cabs[1]!, {
    widthMm: width,
    maxGapMm: Math.max(400, width + 20),
  });
  if (!filler) {
    return {
      added: 0,
      ids: [],
      reason: "No fillable gap between the selected cabinets",
    };
  }
  commit({
    ...scene,
    objects: [...scene.objects, filler],
    selectedId: filler.id,
    selectedIds: [filler.id],
    cursor: { ...scene.cursor, nextObjectId: filler.id },
  });
  return { added: 1, ids: [filler.id] };
}

/** Wall-end filler on the open side of a selected cabinet. */
export function addWallEndFillerForSelection(
  side: "left" | "right" = "left",
  widthMm?: number,
): { added: number; ids: string[]; reason?: string } {
  const targets = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter(
      (o): o is SceneObject =>
        Boolean(o) &&
        (o!.kind === "cabinet" || o!.kind === "island") &&
        !hasCoveringFor(scene.objects, "filler", o!.id, side),
    );
  if (targets.length === 0) {
    return {
      added: 0,
      ids: [],
      reason: "Select a cabinet for wall-end filler",
    };
  }
  const fillers: SceneObject[] = [];
  for (const c of targets) {
    const f = buildWallEndFillerForCabinet(c, scene.walls, side, {
      widthMm,
    });
    if (f) fillers.push(f);
  }
  if (fillers.length === 0) {
    return {
      added: 0,
      ids: [],
      reason: "No wall-end gap found for selection",
    };
  }
  const ids = fillers.map((f) => f.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...fillers],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: fillers.length, ids };
}

/**
 * Auto-insert fillers for gaps in the selected (or active-wall / all) run.
 */
export function autoFillRunGaps(opts?: {
  includeWallEnds?: boolean;
}): { added: number; ids: string[] } {
  const cabs = selectedRunCabinets();
  if (cabs.length === 0) return { added: 0, ids: [] };
  const fillers = suggestRunFillers(cabs, scene.walls, scene.objects, {
    includeWallEnds: opts?.includeWallEnds !== false,
  });
  if (fillers.length === 0) return { added: 0, ids: [] };
  const ids = fillers.map((f) => f.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...fillers],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: fillers.length, ids };
}

/** Flush fronts of selected (or active-wall) cabinets to a shared front line. */
export function alignSelectedCabinetsFlushFront(): {
  moved: number;
  ids: string[];
} {
  const cabs = selectedRunCabinets();
  if (cabs.length < 2) return { moved: 0, ids: [] };
  const aligned = alignCabinetsFlushFront(cabs);
  const byId = new Map(aligned.map((c) => [c.id, c]));
  let moved = 0;
  const objects = scene.objects.map((o) => {
    const next = byId.get(o.id);
    if (!next) return o;
    if (next.x !== o.x || next.y !== o.y) moved += 1;
    return next;
  });
  if (moved === 0) return { moved: 0, ids: cabs.map((c) => c.id) };
  commit({
    ...scene,
    objects,
    selectedIds: cabs.map((c) => c.id),
    selectedId: cabs[0]!.id,
  });
  return { moved, ids: cabs.map((c) => c.id) };
}

/**
 * Wave 12 · Lane 18 / 27 — when true, Flush-to-wall also rotates so backs
 * face the wall first. Persisted in globalSettingsStore (localStorage +
 * project appPrefs). Default false keeps flush translate-only.
 * Island tools are unaffected.
 */
export function getWallFaceAlignRotate(): boolean {
  return useGlobalSettingsStore.getState().wallFaceAlignRotate;
}

export function setWallFaceAlignRotate(on: boolean): boolean {
  const next = Boolean(on);
  const store = useGlobalSettingsStore.getState();
  if (store.wallFaceAlignRotate === next) return store.wallFaceAlignRotate;
  store.setWallFaceAlignRotate(next);
  return useGlobalSettingsStore.getState().wallFaceAlignRotate;
}

export function toggleWallFaceAlignRotate(): boolean {
  return setWallFaceAlignRotate(!getWallFaceAlignRotate());
}

/** Subscribe to Design/toolbar "face wall when flushing" toggle. */
export function subscribeWallFaceAlignRotate(fn: () => void): () => void {
  return useGlobalSettingsStore.subscribe((state, prev) => {
    if (state.wallFaceAlignRotate !== prev.wallFaceAlignRotate) fn();
  });
}

export function useWallFaceAlignRotate(): boolean {
  return useGlobalSettingsStore((s) => s.wallFaceAlignRotate);
}

/**
 * Flush backs of selected cabinets to the active / assigned / nearest wall face.
 * Translate-only by default; pass `rotateToFace` (or enable the Design/toolbar
 * toggle) to orient backs toward the wall first. Does not touch island-run
 * tools; orphans (no wallId) are included.
 */
export function alignSelectedCabinetsToWallFace(opts?: {
  rotateToFace?: boolean;
}): {
  moved: number;
  ids: string[];
  reason?: string;
} {
  const rotateToFace = opts?.rotateToFace ?? getWallFaceAlignRotate();
  const fromSel = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter(
      (o): o is SceneObject =>
        Boolean(o) &&
        isCabinetLikeForRun(o!) &&
        o!.kind !== "island" &&
        !o!.islandRunId,
    );
  let cabs = fromSel;
  if (cabs.length === 0 && scene.activeWallId) {
    cabs = scene.objects.filter(
      (o) =>
        isCabinetLikeForRun(o) &&
        o.kind !== "island" &&
        !o.islandRunId &&
        o.wallId === scene.activeWallId,
    );
  }
  if (cabs.length === 0) {
    return {
      moved: 0,
      ids: [],
      reason: "Select cabinet(s) to flush back to a wall",
    };
  }
  const roomPolygon = getRoomBoundary(scene.walls).polygon;
  const aligned = alignCabinetsFlushToWallFace(cabs, scene.walls, {
    activeWallId: scene.activeWallId,
    roomPolygon,
    rotateToFace,
  });
  const byId = new Map(aligned.map((c) => [c.id, c]));
  let moved = 0;
  const objects = scene.objects.map((o) => {
    const next = byId.get(o.id);
    if (!next) return o;
    if (
      next.x !== o.x ||
      next.y !== o.y ||
      next.rotYDeg !== o.rotYDeg ||
      next.wallId !== o.wallId
    ) {
      moved += 1;
    }
    return next;
  });
  if (moved === 0) {
    return {
      moved: 0,
      ids: cabs.map((c) => c.id),
      reason: rotateToFace
        ? "Already facing and flush to wall (or no wall nearby)"
        : "Already flush to wall (or no wall nearby)",
    };
  }
  commit({
    ...scene,
    objects,
    selectedIds: cabs.map((c) => c.id),
    selectedId: cabs[0]!.id,
    activeWallId: aligned[0]?.wallId ?? scene.activeWallId,
  });
  return { moved, ids: cabs.map((c) => c.id) };
}

/**
 * Wave 12 · Lane 18 — rotate selected cabinets so backs face the wall, then
 * flush. Always rotates (ignores the toolbar toggle). Skips island runs.
 */
export function alignSelectedCabinetsFaceAndFlushToWall(): {
  moved: number;
  ids: string[];
  reason?: string;
} {
  return alignSelectedCabinetsToWallFace({ rotateToFace: true });
}

/** Equal-gap distribute along the run (keeps ends fixed). */
export function distributeSelectedCabinetsEqualGaps(): {
  moved: number;
  ids: string[];
} {
  const cabs = selectedRunCabinets();
  if (cabs.length < 3) return { moved: 0, ids: [] };
  const distributed = distributeCabinetsEqualGaps(cabs);
  const byId = new Map(distributed.map((c) => [c.id, c]));
  let moved = 0;
  const objects = scene.objects.map((o) => {
    const next = byId.get(o.id);
    if (!next) return o;
    if (
      Math.abs(next.x - o.x) > 0.5 ||
      Math.abs(next.y - o.y) > 0.5
    ) {
      moved += 1;
    }
    return next;
  });
  if (moved === 0) return { moved: 0, ids: cabs.map((c) => c.id) };
  commit({
    ...scene,
    objects,
    selectedIds: cabs.map((c) => c.id),
    selectedId: cabs[0]!.id,
  });
  return { moved, ids: cabs.map((c) => c.id) };
}

/**
 * Place an L-corner cabinet snapped to the nearest wall corner at (xMm, yMm).
 * Uses CR900 catalog dims when available; persists L outline for plan/3D cues.
 */
export function placeCornerCabinetAt(
  xMm: number,
  yMm: number,
  opts?: { code?: string; heightMm?: number; zMm?: number },
): string | null {
  const corner = nearestWallCorner(scene.walls.filter((wall) => !wall.boundary), { x: xMm, y: yMm }, 1400);
  if (!corner) return null;
  const code = opts?.code ?? "CR900";
  const article =
    CATALOG_ARTICLES.find((a) => a.code === code) ??
    CATALOG_ARTICLES.find((a) => a.purpose === "Corner");
  const legA = article?.width ?? 900;
  const legB = article?.depth ?? 900;
  const height = opts?.heightMm ?? article?.height ?? 720;
  const z = opts?.zMm ?? scene.drawingDefaults?.plinthHeightMm ?? DEFAULT_PLINTH_HEIGHT_MM;
  const placement = snapCornerPlacement(corner, {
    legAMm: legA,
    legBMm: legB,
    heightMm: height,
    zMm: z,
  });
  let obj: SceneObject = {
    id: `corner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: "cabinet",
    name: article?.description?.replace(/\.$/, "") ?? "Corner base",
    sku: article?.code ?? code,
    description: article?.description ?? "Corner L unit",
    wallId: placement.wallId,
    x: placement.x,
    y: placement.y,
    z,
    width: placement.width,
    depth: placement.depth,
    height,
    rotYDeg: placement.rotYDeg,
    color: article?.color ?? "#d2d8e0",
    outline: placement.outline,
    handle: handleFromDrawingDefaults(),
    doorFront: doorFrontFromDrawingDefaults(),
  };
  obj = applyCornerLFootprint(obj, {
    legAMm: legA,
    legBMm: legB,
  });
  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    activeWallId: placement.wallId,
    cursor: { ...scene.cursor, nextObjectId: obj.id },
  });
  return obj.id;
}

/** Apply / refresh L footprint on the selected corner-like cabinet. */
export function applyLFootprintToSelection(): {
  updated: number;
  ids: string[];
} {
  const ids = selectionObjectIds();
  let updated = 0;
  const objects = scene.objects.map((o) => {
    if (!ids.includes(o.id)) return o;
    if (o.kind !== "cabinet" && o.kind !== "island") return o;
    updated += 1;
    return applyCornerLFootprint(o);
  });
  if (updated === 0) return { updated: 0, ids: [] };
  commit({ ...scene, objects });
  return { updated, ids: ids.filter((id) => objects.some((o) => o.id === id)) };
}

/**
 * Place a freestanding island run centered on (xMm, yMm).
 * Multi-unit banks share islandRunId + groupId; solid mode places IS1800-style.
 * Persists in scene / .scproj; does not attach to walls.
 */
export function placeIslandRunAt(
  xMm: number,
  yMm: number,
  spec?: Partial<IslandRunPlaceSpec> & {
    code?: string;
    heightMm?: number;
    zMm?: number;
  },
): { ids: string[]; islandRunId: string } | null {
  const placeSpec: IslandRunPlaceSpec = {
    ...DEFAULT_ISLAND_PLACE_SPEC,
    ...spec,
    unitCount: Math.max(
      1,
      Math.floor(spec?.unitCount ?? DEFAULT_ISLAND_PLACE_SPEC.unitCount),
    ),
    unitWidthMm: Math.max(
      100,
      Math.round(spec?.unitWidthMm ?? DEFAULT_ISLAND_PLACE_SPEC.unitWidthMm),
    ),
    depthMm: Math.max(
      200,
      Math.round(spec?.depthMm ?? DEFAULT_ISLAND_PLACE_SPEC.depthMm),
    ),
    gapMm: Math.max(
      0,
      Math.round(spec?.gapMm ?? DEFAULT_ISLAND_PLACE_SPEC.gapMm),
    ),
    rotYDeg: (((spec?.rotYDeg ?? DEFAULT_ISLAND_PLACE_SPEC.rotYDeg) % 360) +
      360) %
      360,
    solidIsland: spec?.solidIsland ?? DEFAULT_ISLAND_PLACE_SPEC.solidIsland,
    solidWidthMm: Math.max(
      400,
      Math.round(
        spec?.solidWidthMm ?? DEFAULT_ISLAND_PLACE_SPEC.solidWidthMm,
      ),
    ),
    solidDepthMm: Math.max(
      400,
      Math.round(
        spec?.solidDepthMm ?? DEFAULT_ISLAND_PLACE_SPEC.solidDepthMm,
      ),
    ),
  };
  const poses = buildIslandRunUnitPoses({ x: xMm, y: yMm }, placeSpec);
  if (poses.length === 0) return null;

  const islandRunId = `island-run-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const groupId = islandRunId;
  const z =
    spec?.zMm ??
    scene.drawingDefaults?.plinthHeightMm ??
    DEFAULT_PLINTH_HEIGHT_MM;
  const height =
    spec?.heightMm ??
    (placeSpec.solidIsland ? 870 : 720);

  const unitCode = placeSpec.solidIsland
    ? (spec?.code ?? "IS1800")
    : (spec?.code ?? "BU600");
  const article =
    CATALOG_ARTICLES.find((a) => a.code === unitCode) ??
    (placeSpec.solidIsland
      ? CATALOG_ARTICLES.find((a) => a.kind === "island")
      : CATALOG_ARTICLES.find((a) => a.code === "BU600"));

  const carcassH = (() => {
    if (placeSpec.solidIsland && article?.height) {
      return Math.max(400, article.height - z);
    }
    if (article?.height && article.height > z) {
      return article.height > 1000 ? height : Math.max(400, article.height);
    }
    return height;
  })();

  const created: SceneObject[] = poses.map((pose, i) => {
    const name = placeSpec.solidIsland
      ? (article?.description?.replace(/\.$/, "") ?? "Kitchen island")
      : `Island unit ${i + 1}`;
    return {
      id: `island-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}-${i}`,
      kind: "island" as const,
      name,
      sku: article?.code ?? unitCode,
      description: placeSpec.solidIsland
        ? (article?.description ?? "Island 1800×900")
        : `Freestanding island run unit (${Math.round(pose.width)}×${Math.round(pose.depth)})`,
      wallId: null,
      x: pose.x,
      y: pose.y,
      z,
      width: pose.width,
      depth: pose.depth,
      height: carcassH,
      rotYDeg: pose.rotYDeg,
      color: article?.color ?? "#c4a574",
      outline: pose.outline,
      islandRunId,
      groupId,
      groupName: placeSpec.solidIsland
        ? "Island"
        : `Island run (${poses.length})`,
      handle: handleFromDrawingDefaults(),
      doorFront: doorFrontFromDrawingDefaults(),
      veneer: true,
      finishId: scene.drawingDefaults?.frontFinish,
    };
  });

  const ids = created.map((c) => c.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...created],
    selectedId: ids[0]!,
    selectedIds: ids,
    activeWallId: null,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { ids, islandRunId };
}

/** Align freestanding / island-run cabinets flush on the shared front. */
export function alignSelectedIslandRun(): {
  moved: number;
  ids: string[];
} {
  const cabs = selectedIslandRunCabinets();
  if (cabs.length < 2) return { moved: 0, ids: [] };
  const aligned = alignCabinetsFlushFront(cabs);
  const byId = new Map(aligned.map((c) => [c.id, c]));
  let moved = 0;
  const objects = scene.objects.map((o) => {
    const next = byId.get(o.id);
    if (!next) return o;
    if (next.x !== o.x || next.y !== o.y) moved += 1;
    return next;
  });
  if (moved === 0) return { moved: 0, ids: cabs.map((c) => c.id) };
  commit({
    ...scene,
    objects,
    selectedIds: cabs.map((c) => c.id),
    selectedId: cabs[0]!.id,
  });
  return { moved, ids: cabs.map((c) => c.id) };
}

/** Equal-gap distribute freestanding / island-run cabinets. */
export function distributeSelectedIslandRun(): {
  moved: number;
  ids: string[];
} {
  const cabs = selectedIslandRunCabinets();
  if (cabs.length < 3) return { moved: 0, ids: [] };
  const distributed = distributeCabinetsEqualGaps(cabs);
  const byId = new Map(distributed.map((c) => [c.id, c]));
  let moved = 0;
  const objects = scene.objects.map((o) => {
    const next = byId.get(o.id);
    if (!next) return o;
    if (Math.abs(next.x - o.x) > 0.5 || Math.abs(next.y - o.y) > 0.5) {
      moved += 1;
    }
    return next;
  });
  if (moved === 0) return { moved: 0, ids: cabs.map((c) => c.id) };
  commit({
    ...scene,
    objects,
    selectedIds: cabs.map((c) => c.id),
    selectedId: cabs[0]!.id,
  });
  return { moved, ids: cabs.map((c) => c.id) };
}

/**
 * Auto-insert fillers for gaps inside freestanding / island runs.
 * Never adds wall-end fillers (islands are not wall-backed).
 */
export function autoFillIslandRunGaps(): { added: number; ids: string[] } {
  const cabs = selectedIslandRunCabinets();
  if (cabs.length < 2) return { added: 0, ids: [] };
  const fillers = suggestIslandRunFillers(cabs, scene.objects);
  if (fillers.length === 0) return { added: 0, ids: [] };
  const ids = fillers.map((f) => f.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...fillers],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: fillers.length, ids };
}

/**
 * Auto worktop spanning the selected freestanding / island run
 * (expands by islandRunId). Falls back to all island-like base units.
 */
export function addWorktopOnIslandSelection(): string | null {
  if (findWorktopLayoutClashes(scene.objects).length) return null;
  let cabs = selectedIslandRunCabinets().filter(isBaseCabinetLike);
  if (cabs.length === 0) {
    cabs = scene.objects.filter(
      (o) => isIslandLikeForRun(o) && isBaseCabinetLike(o),
    );
  }
  if (cabs.length === 0) return null;
  const defaults = worktopDrawingOptions();
  const bounds = spanCabinetsBounds(cabs, defaults.overhangMm);
  if (!bounds) return null;
  const obj = buildWorktopObject({
    ...defaults,
    minX: bounds.minX,
    minY: bounds.minY,
    maxX: bounds.maxX,
    maxY: bounds.maxY,
    z: bounds.zTop,
    name:
      cabs.length === 1
        ? `Island worktop (${cabs[0]!.name})`
        : `Island worktop (${cabs.length} units)`,
  });
  // Tag worktop covering parents so BOM/run tools can resolve the bank.
  obj.coveringParentIds = cabs.map((c) => c.id);
  const objects = recomputeAllWorktopJoints([...scene.objects, obj]);
  commit({
    ...scene,
    objects,
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: { ...scene.cursor, nextObjectId: obj.id },
  });
  return obj.id;
}

function selectWallCabinetsForCoverings(): SceneObject[] {
  let cabs = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isWallCabinetLike(o!));
  if (cabs.length === 0 && scene.activeWallId) {
    cabs = scene.objects.filter(
      (o) => isWallCabinetLike(o) && o.wallId === scene.activeWallId,
    );
  }
  if (cabs.length === 0) {
    cabs = scene.objects.filter(isWallCabinetLike);
  }
  return cabs;
}

/**
 * Cornice along wall-cabinet runs (selection → active wall → all).
 * Contiguous banks get one continuous strip with BOM code CN60.
 */
export function addCorniceForWallCabinets(opts?: {
  asRuns?: boolean;
}): {
  added: number;
  ids: string[];
} {
  const cabs = selectWallCabinetsForCoverings();
  const asRuns = opts?.asRuns !== false;
  const cornices = asRuns
    ? buildCornicesForWallRuns(cabs, scene.objects)
    : cabs
        .filter((c) => !hasCoveringFor(scene.objects, "cornice", c.id))
        .map((c) => buildCorniceForCabinet(c));
  if (cornices.length === 0) return { added: 0, ids: [] };
  const ids = cornices.map((c) => c.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...cornices],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: cornices.length, ids };
}

/**
 * Light pelmets along wall-cabinet runs (selection → active wall → all).
 * Contiguous banks get one continuous strip with BOM code LP80.
 */
export function addLightPelmetsForWallCabinets(opts?: {
  asRuns?: boolean;
}): {
  added: number;
  ids: string[];
} {
  const cabs = selectWallCabinetsForCoverings();
  const asRuns = opts?.asRuns !== false;
  const pelmets = asRuns
    ? buildPelmetsForWallRuns(cabs, scene.objects)
    : cabs
        .filter((c) => !hasCoveringFor(scene.objects, "lightPelmet", c.id))
        .map((c) => buildLightPelmetForCabinet(c));
  if (pelmets.length === 0) return { added: 0, ids: [] };
  const ids = pelmets.map((p) => p.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...pelmets],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: pelmets.length, ids };
}

/**
 * One-shot covering auto: plinth + skirting runs on base cabinets + cornice
 * + pelmet on wall runs. Integrates with existing plinth seating helpers.
 * Uses whole-scene banks (ignores transient selection from prior steps).
 */
export function autoGenerateCoveringRuns(): {
  plinths: number;
  skirtings: number;
  cornices: number;
  pelmets: number;
  ids: string[];
} {
  const height = scene.drawingDefaults?.plinthHeightMm ?? DEFAULT_PLINTH_HEIGHT_MM;
  const baseHosts = selectBaseCabinetsForPlinths(
    scene.objects,
    scene.objects.map((o) => o.id),
    null,
  );
  const plinthHosts = baseHosts.filter(
    (c) => !hasCoveringFor(scene.objects, "plinth", c.id),
  );
  const plinths = buildPlinthsForBaseRuns(plinthHosts, scene.objects, {
    heightMm: height,
  });
  const afterPlinth = [...scene.objects, ...plinths];
  const skirtingHosts = baseHosts.filter(
    (c) => !hasCoveringFor(afterPlinth, "skirting", c.id),
  );
  const skirtings = buildSkirtingsForBaseRuns(skirtingHosts, afterPlinth, {
    fallbackHeightMm: height,
    syncWithPlinthHeight: true,
  });
  const wallAll = scene.objects.filter(isWallCabinetLike);
  const cornices = buildCornicesForWallRuns(wallAll, [
    ...afterPlinth,
    ...skirtings,
  ]);
  const pelmets = buildPelmetsForWallRuns(wallAll, [
    ...afterPlinth,
    ...skirtings,
    ...cornices,
  ]);
  if (
    plinths.length === 0 &&
    skirtings.length === 0 &&
    cornices.length === 0 &&
    pelmets.length === 0
  ) {
    return { plinths: 0, skirtings: 0, cornices: 0, pelmets: 0, ids: [] };
  }
  const seated = seatCabinetsOnPlinths(plinthHosts, height);
  const seatedById = new Map(seated.map((c) => [c.id, c]));
  const created = [...plinths, ...skirtings, ...cornices, ...pelmets];
  const ids = created.map((o) => o.id);
  commit({
    ...scene,
    objects: [
      ...scene.objects.map((o) => seatedById.get(o.id) ?? o),
      ...created,
    ],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return {
    plinths: plinths.length,
    skirtings: skirtings.length,
    cornices: cornices.length,
    pelmets: pelmets.length,
    ids,
  };
}

/** Ceiling light at room center, or at cursor / given plan point. */
export function addCeilingLightAt(
  xMm?: number,
  yMm?: number,
): string {
  const b = roomBounds(scene);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const x = xMm ?? (scene.cursor.worldX || cx);
  const y = yMm ?? (scene.cursor.worldY || cy);
  const obj = buildCeilingLight({
    x,
    y,
    roomHeightMm: scene.roomHeightMm,
  });
  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: {
      ...scene.cursor,
      nextObjectId: obj.id,
      worldX: Math.round(x),
      worldY: Math.round(y),
      heightMm: Math.round(obj.z),
    },
  });
  return obj.id;
}

/** Spot / pendant light near cursor or room center. */
export function addSpotLightAt(xMm?: number, yMm?: number, zMm?: number): string {
  const b = roomBounds(scene);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2 + 400;
  const x = xMm ?? (scene.cursor.worldX || cx);
  const y = yMm ?? (scene.cursor.worldY || cy);
  const obj = buildSpotLight({
    x,
    y,
    z: zMm ?? Math.min(2100, scene.roomHeightMm - 200),
  });
  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: {
      ...scene.cursor,
      nextObjectId: obj.id,
      worldX: Math.round(x),
      worldY: Math.round(y),
      heightMm: Math.round(obj.z),
    },
  });
  return obj.id;
}

/** Under-cabinet LED strips (selection → active wall → all wall cabinets). */
export function addUnderCabinetLights(): { added: number; ids: string[] } {
  const cabs = selectWallCabinetsForUnderLights(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter(
    (c) => !hasLightFor(scene.objects, "underCabinetLight", c.id),
  );
  if (cabs.length === 0) return { added: 0, ids: [] };
  const lights = cabs.map((c) => buildUnderCabinetLightForCabinet(c));
  const ids = lights.map((l) => l.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...lights],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: lights.length, ids };
}

/** Plinth / toe-kick LED strips along base cabinets. */
export function addPlinthLights(): { added: number; ids: string[] } {
  const cabs = selectBaseCabinetsForPlinthLights(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasLightFor(scene.objects, "plinthLight", c.id));
  if (cabs.length === 0) return { added: 0, ids: [] };
  const lights = cabs.map((c) => buildPlinthLightForCabinet(c));
  const ids = lights.map((l) => l.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...lights],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: lights.length, ids };
}

/** Integrated-handle LED strips (selection → wall → all integrated-handle cabs). */
export function addHandleLeds(): { added: number; ids: string[] } {
  const cabs = selectCabinetsForHandleLeds(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasLightFor(scene.objects, "handleLed", c.id));
  if (cabs.length === 0) return { added: 0, ids: [] };
  const lights = cabs.map((c) => buildHandleLedForCabinet(c));
  const ids = lights.map((l) => l.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...lights],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: lights.length, ids };
}

/** Internal vitrine lights for tall / display cabinets. */
export function addVitrineLights(): { added: number; ids: string[] } {
  const cabs = selectTallCabinetsForVitrine(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasLightFor(scene.objects, "vitrineLight", c.id));
  if (cabs.length === 0) return { added: 0, ids: [] };
  const lights = cabs.map((c) => buildVitrineLightForCabinet(c));
  const ids = lights.map((l) => l.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...lights],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: lights.length, ids };
}

/** Under-shelf LEDs inside wall / tall cabinets. */
export function addUnderShelfLights(): { added: number; ids: string[] } {
  const cabs = selectCabinetsForUnderShelf(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasLightFor(scene.objects, "underShelfLight", c.id));
  if (cabs.length === 0) return { added: 0, ids: [] };
  const lights = cabs.map((c) => buildUnderShelfLightForCabinet(c));
  const ids = lights.map((l) => l.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...lights],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: lights.length, ids };
}

/**
 * One-click auto lighting: under-cabinet LEDs on wall runs + plinth LEDs on
 * base runs when missing. Does not remove existing fixtures. Single undo step.
 */
export function autoAddKitchenLighting(): {
  underCabinet: number;
  plinth: number;
  ids: string[];
} {
  const wallCabs = selectWallCabinetsForUnderLights(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasLightFor(scene.objects, "underCabinetLight", c.id));
  const baseCabs = selectBaseCabinetsForPlinthLights(
    scene.objects,
    selectionObjectIds(),
    scene.activeWallId,
  ).filter((c) => !hasLightFor(scene.objects, "plinthLight", c.id));
  const underLights = wallCabs.map((c) => buildUnderCabinetLightForCabinet(c));
  const plinthLights = baseCabs.map((c) => buildPlinthLightForCabinet(c));
  const lights = [...underLights, ...plinthLights];
  if (lights.length === 0) {
    return { underCabinet: 0, plinth: 0, ids: [] };
  }
  const ids = lights.map((l) => l.id);
  commit({
    ...scene,
    objects: [...scene.objects, ...lights],
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return {
    underCabinet: underLights.length,
    plinth: plinthLights.length,
    ids,
  };
}

/**
 * Toggle a per-cabinet fixture kind: create when enabling, disable (or remove)
 * when turning off. Returns whether the fixture is now on.
 */
export function setCabinetLightToggle(
  cabinetId: string,
  kind: Extract<
    LightFixtureKind,
    "handleLed" | "vitrineLight" | "underShelfLight"
  >,
  enabled: boolean,
): boolean {
  const cab = scene.objects.find((o) => o.id === cabinetId);
  if (!cab) return false;
  const existing = findLightFor(scene.objects, kind, cabinetId);
  if (enabled) {
    if (existing) {
      if (existing.lightEnabled === false) {
        updateObjectProps(existing.id, { lightEnabled: true });
      }
      return true;
    }
    const built =
      kind === "handleLed"
        ? buildHandleLedForCabinet(cab)
        : kind === "vitrineLight"
          ? buildVitrineLightForCabinet(cab)
          : buildUnderShelfLightForCabinet(cab);
    commit({
      ...scene,
      objects: [...scene.objects, built],
      selectedId: cab.id,
      selectedIds: [cab.id],
    });
    return true;
  }
  if (!existing) return false;
  // Soft-disable so profiles / undo still see the fixture.
  updateObjectProps(existing.id, { lightEnabled: false });
  return false;
}

/** Save current fixture set as a named design-time lighting profile. */
export function saveDesignLightingProfile(name: string): DesignLightingProfile {
  const profile = buildDesignLightingProfile(name, scene.objects);
  const prev = scene.lightingProfiles ?? [];
  commit({
    ...scene,
    lightingProfiles: [...prev, profile],
    activeLightingProfileId: profile.id,
  });
  return profile;
}

/** Apply a saved design lighting profile by id (fixture intensities / colors). */
export function applyDesignLightingProfile(profileId: string): boolean {
  const profile = (scene.lightingProfiles ?? []).find((p) => p.id === profileId);
  if (!profile) return false;
  const objects = applyDesignLightingProfileToObjects(scene.objects, profile);
  commit({
    ...scene,
    objects,
    activeLightingProfileId: profile.id,
  });
  return true;
}

/** Rename or overwrite fixtures on an existing profile from the live scene. */
export function refreshDesignLightingProfile(profileId: string): boolean {
  const prev = scene.lightingProfiles ?? [];
  const idx = prev.findIndex((p) => p.id === profileId);
  if (idx < 0) return false;
  const refreshed = buildDesignLightingProfile(
    prev[idx]!.name,
    scene.objects,
    profileId,
  );
  const next = [...prev];
  next[idx] = refreshed;
  commit({
    ...scene,
    lightingProfiles: next,
    activeLightingProfileId: profileId,
  });
  return true;
}

export function deleteDesignLightingProfile(profileId: string): boolean {
  const prev = scene.lightingProfiles ?? [];
  if (!prev.some((p) => p.id === profileId)) return false;
  const next = prev.filter((p) => p.id !== profileId);
  commit({
    ...scene,
    lightingProfiles: next,
    activeLightingProfileId:
      scene.activeLightingProfileId === profileId
        ? null
        : scene.activeLightingProfileId,
  });
  return true;
}

/** Add rectangular worktop from two plan corners (mm). */
export function addWorktopFromRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thicknessMm?: number,
): string | null {
  const minX = Math.min(x0, x1);
  const minY = Math.min(y0, y1);
  const maxX = Math.max(x0, x1);
  const maxY = Math.max(y0, y1);
  if (maxX - minX < 50 || maxY - minY < 50) return null;
  // Sit on tallest intersecting base unit, else typical base height.
  let zTop = 720;
  for (const o of scene.objects) {
    if (!isBaseCabinetLike(o)) continue;
    const ox1 = o.x;
    const oy1 = o.y;
    const ox2 = o.x + o.width;
    const oy2 = o.y + o.depth;
    const overlaps =
      minX < ox2 && maxX > ox1 && minY < oy2 && maxY > oy1;
    if (overlaps) zTop = Math.max(zTop, o.z + o.height);
  }
  const obj = buildWorktopObject({
    ...worktopDrawingOptions(),
    minX,
    minY,
    maxX,
    maxY,
    z: zTop,
    thicknessMm: thicknessMm ?? scene.drawingDefaults?.worktopThicknessMm,
  });
  const objects = recomputeAllWorktopJoints([...scene.objects, obj]);
  commit({
    ...scene,
    objects,
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: { ...scene.cursor, nextObjectId: obj.id },
  });
  return obj.id;
}

function worktopDrawingOptions() {
  const defaults = scene.drawingDefaults;
  const article = defaults && worktopCatalogArticles().find((row) => row.code === defaults.worktopCode);
  return {
    sku: defaults?.worktopCode,
    color: article?.color,
    thicknessMm: defaults?.worktopThicknessMm,
    overhangMm: defaults?.worktopOverhangMm,
    alignedOnly: !!defaults,
    modelSize: article,
  };
}

/**
 * Add a sink/hob cut-out to a worktop from an appliance footprint.
 * When applianceId is omitted, uses another selected cutout-eligible object.
 */
export function addWorktopCutoutFromAppliance(
  worktopId?: string | null,
  applianceId?: string | null,
): { ok: true; cutoutId: string } | { ok: false; reason: string } {
  if (objectPropBaseline) commitObjectPropEdit();
  const wtId =
    worktopId ??
    (scene.objects.find((o) => o.id === scene.selectedId)?.kind === "worktop"
      ? scene.selectedId
      : (scene.selectedIds ?? []).find(
          (id) => scene.objects.find((o) => o.id === id)?.kind === "worktop",
        ) ?? null);
  if (!wtId) return { ok: false, reason: "Select a worktop first" };
  const worktop = scene.objects.find((o) => o.id === wtId);
  if (!worktop || worktop.kind !== "worktop") {
    return { ok: false, reason: "Select a worktop first" };
  }

  let appId = applianceId ?? null;
  if (!appId) {
    const ids = selectionObjectIds().filter((id) => id !== wtId);
    appId =
      ids.find((id) => {
        const o = scene.objects.find((x) => x.id === id);
        return o ? isCutoutEligibleObject(o) : false;
      }) ?? null;
  }
  if (!appId) {
    // Prefer overlapping sink/hob under the worktop.
    const under = scene.objects.find(
      (o) =>
        o.id !== wtId &&
        isCutoutEligibleObject(o) &&
        worktopOverlapsAppliance(worktop, o),
    );
    appId = under?.id ?? null;
  }
  if (!appId) {
    return {
      ok: false,
      reason: "Select a sink or hob (Cooktops) with the worktop",
    };
  }
  const appliance = scene.objects.find((o) => o.id === appId);
  if (!appliance || !isCutoutEligibleObject(appliance)) {
    return { ok: false, reason: "Selected object is not a sink or hob" };
  }
  if (
    (worktop.cutouts ?? []).some((c) => c.sourceObjectId === appliance.id)
  ) {
    return { ok: false, reason: "Cut-out for that appliance already exists" };
  }
  const cutout = cutoutFromApplianceFootprint(worktop, appliance);
  if (!cutout) {
    return {
      ok: false,
      reason: "Appliance footprint does not overlap the worktop",
    };
  }
  const objects = scene.objects.map((o) =>
    o.id === wtId
      ? { ...o, cutouts: [...(o.cutouts ?? []), cutout] }
      : o,
  );
  commit({
    ...scene,
    objects,
    selectedId: wtId,
    selectedIds: normalizeSelectedIds(wtId, scene.selectedIds ?? [wtId]),
    cursor: { ...scene.cursor, nextObjectId: wtId },
  });
  return { ok: true, cutoutId: cutout.id };
}

/**
 * Place a sink/hob cut-out from the local library preset onto a worktop.
 * Centres on the worktop AABB (or optional world centre). Persists on SceneObject.
 */
export function addWorktopCutoutFromPreset(
  presetId: string,
  worktopId?: string | null,
  opts?: { centerX?: number; centerY?: number },
): { ok: true; cutoutId: string } | { ok: false; reason: string } {
  if (objectPropBaseline) commitObjectPropEdit();
  const preset = getCutoutPreset(presetId);
  if (!preset) return { ok: false, reason: "Unknown cut-out preset" };
  const wtId =
    worktopId ??
    (scene.objects.find((o) => o.id === scene.selectedId)?.kind === "worktop"
      ? scene.selectedId
      : (scene.selectedIds ?? []).find(
          (id) => scene.objects.find((o) => o.id === id)?.kind === "worktop",
        ) ?? null);
  if (!wtId) return { ok: false, reason: "Select a worktop first" };
  const worktop = scene.objects.find((o) => o.id === wtId);
  if (!worktop || worktop.kind !== "worktop") {
    return { ok: false, reason: "Select a worktop first" };
  }
  const cutout = cutoutFromPreset(worktop, presetId, opts);
  if (!cutout) {
    return {
      ok: false,
      reason: `${preset.label} (${preset.widthMm}×${preset.depthMm}) does not fit this worktop`,
    };
  }
  const objects = scene.objects.map((o) =>
    o.id === wtId
      ? { ...o, cutouts: [...(o.cutouts ?? []), cutout] }
      : o,
  );
  commit({
    ...scene,
    objects,
    selectedId: wtId,
    selectedIds: normalizeSelectedIds(wtId, scene.selectedIds ?? [wtId]),
    cursor: { ...scene.cursor, nextObjectId: wtId },
  });
  return { ok: true, cutoutId: cutout.id };
}

export function removeWorktopCutout(
  worktopId: string,
  cutoutId: string,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const idx = scene.objects.findIndex((o) => o.id === worktopId);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") return false;
  const nextCutouts = (prev.cutouts ?? []).filter((c) => c.id !== cutoutId);
  if (nextCutouts.length === (prev.cutouts ?? []).length) return false;
  const objects = [...scene.objects];
  objects[idx] = { ...prev, cutouts: nextCutouts };
  commit({
    ...scene,
    objects,
    selectedId: worktopId,
    selectedIds: [worktopId],
  });
  return true;
}

/** Recompute abutting-span joints for all worktops. */
export function recomputeWorktopJoints(): number {
  if (objectPropBaseline) commitObjectPropEdit();
  const objects = recomputeAllWorktopJoints(scene.objects);
  const count = objects.reduce(
    (n, o) => n + (o.kind === "worktop" ? (o.joints?.length ?? 0) / 2 : 0),
    0,
  );
  commit({ ...scene, objects });
  return Math.round(count);
}

/**
 * Auto-generate worktops along contiguous base-cabinet banks.
 * Selection → active-wall bases → all bases. Skips banks already covered.
 * Reuses the joint engine after insert.
 */
export function autoGenerateWorktopRuns(options?: { wholeRoom?: boolean }): {
  added: number;
  ids: string[];
  banks: number;
  blocked?: boolean;
} {
  if (objectPropBaseline) commitObjectPropEdit();
  if (findWorktopLayoutClashes(scene.objects).length) {
    return { added: 0, ids: [], banks: 0, blocked: true };
  }
  const multi = selectionObjectIds()
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isBaseCabinetLike(o!));
  let cabs: SceneObject[];
  if (options?.wholeRoom) {
    cabs = scene.objects.filter(isBaseCabinetLike);
  } else if (multi.length > 0) {
    cabs = multi;
  } else {
    const selected = getSelectedObject();
    if (selected && isBaseCabinetLike(selected)) {
      cabs = [selected];
    } else if (scene.activeWallId) {
      cabs = scene.objects.filter(
        (o) => isBaseCabinetLike(o) && o.wallId === scene.activeWallId,
      );
      if (cabs.length === 0) cabs = scene.objects.filter(isBaseCabinetLike);
    } else {
      cabs = scene.objects.filter(isBaseCabinetLike);
    }
  }
  if (cabs.length === 0) return { added: 0, ids: [], banks: 0 };
  const created = buildWorktopsForCabinetBanks(cabs, scene.objects, worktopDrawingOptions());
  if (created.length === 0) return { added: 0, ids: [], banks: 0 };
  const objects = recomputeAllWorktopJoints([
    ...scene.objects,
    ...created,
  ]);
  const ids = created.map((o) => o.id);
  commit({
    ...scene,
    objects,
    selectedId: ids[0]!,
    selectedIds: ids,
    cursor: { ...scene.cursor, nextObjectId: ids[0]! },
  });
  return { added: created.length, ids, banks: created.length };
}

/**
 * Convert a worktop plan edge into a waterfall drop (or replace existing on
 * that edge). Drop height defaults to floor. Joints/cut-outs are preserved;
 * joints are recomputed afterward.
 */
export function addWorktopWaterfall(
  worktopId: string | null | undefined,
  edge: WorktopWaterfallEdge,
  dropHeightMm?: number,
): { ok: true; waterfallId: string } | { ok: false; reason: string } {
  if (objectPropBaseline) commitObjectPropEdit();
  const wtId =
    worktopId ??
    (scene.objects.find((o) => o.id === scene.selectedId)?.kind === "worktop"
      ? scene.selectedId
      : (scene.selectedIds ?? []).find(
          (id) => scene.objects.find((o) => o.id === id)?.kind === "worktop",
        ) ?? null);
  if (!wtId) return { ok: false, reason: "Select a worktop first" };
  const idx = scene.objects.findIndex((o) => o.id === wtId);
  if (idx < 0) return { ok: false, reason: "Select a worktop first" };
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") {
    return { ok: false, reason: "Select a worktop first" };
  }
  const wf = buildWorktopWaterfall(prev, edge, { dropHeightMm });
  const waterfalls = [
    ...(prev.waterfalls ?? []).filter((w) => w.edge !== edge),
    wf,
  ];
  // Waterfall owns the edge — drop any sideboard on the same edge.
  const sideboards = (prev.sideboards ?? []).filter((s) => s.edge !== edge);
  const objects = [...scene.objects];
  objects[idx] = { ...prev, waterfalls, sideboards };
  commit({
    ...scene,
    objects: recomputeAllWorktopJoints(objects),
    selectedId: wtId,
    selectedIds: [wtId],
  });
  return { ok: true, waterfallId: wf.id };
}

export function removeWorktopWaterfall(
  worktopId: string,
  waterfallId: string,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const idx = scene.objects.findIndex((o) => o.id === worktopId);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") return false;
  const nextList = (prev.waterfalls ?? []).filter((w) => w.id !== waterfallId);
  if (nextList.length === (prev.waterfalls ?? []).length) return false;
  const objects = [...scene.objects];
  objects[idx] = { ...prev, waterfalls: nextList };
  commit({
    ...scene,
    objects: recomputeAllWorktopJoints(objects),
    selectedId: worktopId,
    selectedIds: [worktopId],
  });
  return true;
}

/** Update waterfall drop height (mm); clamps to a usable minimum. */
export function setWorktopWaterfallDropHeight(
  worktopId: string,
  waterfallId: string,
  dropHeightMm: number,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const idx = scene.objects.findIndex((o) => o.id === worktopId);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") return false;
  const drop = Math.max(40, Math.round(dropHeightMm));
  let changed = false;
  const waterfalls = (prev.waterfalls ?? []).map((w) => {
    if (w.id !== waterfallId || w.dropHeightMm === drop) return w;
    changed = true;
    return { ...w, dropHeightMm: drop };
  });
  if (!changed) return false;
  const objects = [...scene.objects];
  objects[idx] = { ...prev, waterfalls };
  commit({
    ...scene,
    objects,
    selectedId: worktopId,
    selectedIds: [worktopId],
  });
  return true;
}

function resolveSelectedWorktopId(
  worktopId?: string | null,
): string | null {
  if (worktopId) return worktopId;
  if (
    scene.objects.find((o) => o.id === scene.selectedId)?.kind === "worktop"
  ) {
    return scene.selectedId;
  }
  return (
    (scene.selectedIds ?? []).find(
      (id) => scene.objects.find((o) => o.id === id)?.kind === "worktop",
    ) ?? null
  );
}

/**
 * Add (or replace on the same edge) a sideboard / dovetail return.
 * Skips edges that already carry a waterfall (use remove waterfall first).
 */
export function addWorktopSideboard(
  worktopId: string | null | undefined,
  edge: WorktopSideboardEdge,
  opts?: {
    heightMm?: number;
    thicknessMm?: number;
    overhangMm?: number;
    dovetail?: boolean;
    dovetailOverlapMm?: number;
  },
): { ok: true; sideboardId: string } | { ok: false; reason: string } {
  if (objectPropBaseline) commitObjectPropEdit();
  const wtId = resolveSelectedWorktopId(worktopId);
  if (!wtId) return { ok: false, reason: "Select a worktop first" };
  const idx = scene.objects.findIndex((o) => o.id === wtId);
  if (idx < 0) return { ok: false, reason: "Select a worktop first" };
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") {
    return { ok: false, reason: "Select a worktop first" };
  }
  if ((prev.waterfalls ?? []).some((w) => w.edge === edge)) {
    return {
      ok: false,
      reason: "Edge already has a waterfall — remove it first",
    };
  }
  const sb = buildWorktopSideboard(prev, edge, opts);
  const sideboards = [
    ...(prev.sideboards ?? []).filter((s) => s.edge !== edge),
    sb,
  ];
  const objects = [...scene.objects];
  objects[idx] = { ...prev, sideboards };
  commit({
    ...scene,
    objects: recomputeAllWorktopJoints(objects),
    selectedId: wtId,
    selectedIds: [wtId],
  });
  return { ok: true, sideboardId: sb.id };
}

export function removeWorktopSideboard(
  worktopId: string,
  sideboardId: string,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const idx = scene.objects.findIndex((o) => o.id === worktopId);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") return false;
  const nextList = (prev.sideboards ?? []).filter((s) => s.id !== sideboardId);
  if (nextList.length === (prev.sideboards ?? []).length) return false;
  const objects = [...scene.objects];
  objects[idx] = { ...prev, sideboards: nextList };
  commit({
    ...scene,
    objects: recomputeAllWorktopJoints(objects),
    selectedId: worktopId,
    selectedIds: [worktopId],
  });
  return true;
}

/** Patch height / thickness / overhang / dovetail on an existing sideboard. */
export function setWorktopSideboardParams(
  worktopId: string,
  sideboardId: string,
  patch: {
    heightMm?: number;
    thicknessMm?: number;
    overhangMm?: number;
    dovetail?: boolean;
    dovetailOverlapMm?: number;
  },
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const idx = scene.objects.findIndex((o) => o.id === worktopId);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") return false;
  let changed = false;
  const sideboards = (prev.sideboards ?? []).map((s) => {
    if (s.id !== sideboardId) return s;
    const next = { ...s };
    if (patch.heightMm != null) {
      const h = Math.max(20, Math.round(patch.heightMm));
      if (h !== next.heightMm) {
        next.heightMm = h;
        changed = true;
      }
    }
    if (patch.thicknessMm != null) {
      const t = Math.max(8, Math.round(patch.thicknessMm));
      if (t !== (next.thicknessMm ?? prev.height)) {
        next.thicknessMm = t;
        changed = true;
      }
    }
    if (patch.overhangMm != null) {
      const oh = Math.max(0, Math.round(patch.overhangMm));
      if (oh !== next.overhangMm) {
        next.overhangMm = oh;
        changed = true;
      }
    }
    if (patch.dovetail != null) {
      if (Boolean(next.dovetail) !== patch.dovetail) {
        next.dovetail = patch.dovetail;
        changed = true;
      }
      if (!patch.dovetail) {
        delete next.dovetail;
        delete next.dovetailOverlapMm;
      } else if (next.dovetailOverlapMm == null) {
        next.dovetailOverlapMm = DEFAULT_DOVETAIL_OVERLAP_MM;
        changed = true;
      }
    }
    if (patch.dovetailOverlapMm != null && next.dovetail) {
      const ov = Math.max(5, Math.round(patch.dovetailOverlapMm));
      if (ov !== next.dovetailOverlapMm) {
        next.dovetailOverlapMm = ov;
        changed = true;
      }
    }
    return next;
  });
  if (!changed) return false;
  const objects = [...scene.objects];
  objects[idx] = { ...prev, sideboards };
  commit({
    ...scene,
    objects: recomputeAllWorktopJoints(objects),
    selectedId: worktopId,
    selectedIds: [worktopId],
  });
  return true;
}

/**
 * Auto sideboard strips along wall-backed worktop edges + dovetail free ends.
 * Preserves existing sideboards / waterfalls.
 */
export function autoAddSideboardsAlongRuns(opts?: {
  overhangMm?: number;
  heightMm?: number;
}): { added: number } {
  if (objectPropBaseline) commitObjectPropEdit();
  const { objects, added } = buildAutoSideboardsForWorktops(
    scene.objects,
    scene.walls,
    opts,
  );
  if (added === 0) return { added: 0 };
  commit({
    ...scene,
    objects: recomputeAllWorktopJoints(objects),
  });
  return { added };
}

/** Set butt / dovetail style on a recomputed joint (both sides of the pair). */
export function setWorktopJointStyle(
  worktopId: string,
  jointId: string,
  style: WorktopJointStyle,
  overlapMm?: number,
): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const idx = scene.objects.findIndex((o) => o.id === worktopId);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") return false;
  const joint = (prev.joints ?? []).find((j) => j.id === jointId);
  if (!joint) return false;
  const neighborId = joint.otherWorktopId;
  const overlap =
    style === "dovetail"
      ? Math.max(
          5,
          Math.round(
            overlapMm ?? joint.overlapMm ?? DEFAULT_DOVETAIL_OVERLAP_MM,
          ),
        )
      : undefined;

  const patchJoint = (j: (typeof joint), ownerId: string) => {
    const matches =
      (ownerId === worktopId && j.id === jointId) ||
      (neighborId != null &&
        ownerId === neighborId &&
        j.otherWorktopId === worktopId) ||
      (ownerId === worktopId &&
        neighborId != null &&
        j.otherWorktopId === neighborId);
    if (!matches) return j;
    if (style === "butt") {
      return { ...j, style: "butt" as const, overlapMm: undefined };
    }
    return { ...j, style, overlapMm: overlap };
  };

  const objects = scene.objects.map((o) => {
    if (o.kind !== "worktop") return o;
    if (o.id !== worktopId && o.id !== neighborId) return o;
    return { ...o, joints: (o.joints ?? []).map((j) => patchJoint(j, o.id)) };
  });
  commit({
    ...scene,
    objects,
    selectedId: worktopId,
    selectedIds: [worktopId],
  });
  return true;
}

/**
 * Assign a worktop-filtered catalogue SKU (+ optional thickness/colour) onto
 * the selected worktop. Geometry (outline/cutouts/waterfalls/sideboards) kept.
 */
export function assignWorktopCodeToSelected(articleCode: string): boolean {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = resolveSelectedWorktopId(null);
  if (!id) return false;
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return false;
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") return false;
  const article = worktopCatalogArticles().find((a) => a.code === articleCode);
  if (!article) return false;
  // Prefer laminate finish id when code embeds a known finish token.
  const finishHint = /LAM-OAK/i.test(article.code)
    ? getCatalogFinish("LAM-OAK")
    : undefined;
  const nextObj = assignWorktopCatalogCode(prev, {
    code: article.code,
    description: article.description,
    height: article.height,
    color: article.color,
    finishId: finishHint?.id,
  });
  if (
    nextObj.sku === prev.sku &&
    nextObj.height === prev.height &&
    nextObj.color === prev.color &&
    nextObj.finishId === prev.finishId
  ) {
    return false;
  }
  const objects = [...scene.objects];
  objects[idx] = nextObj;
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return true;
}

/**
 * Apply local edge-profile catalogue preset to the selected worktop (W9-B).
 * Persists on SceneObject / .scproj; does not alter sideboard/waterfall tools.
 */
export function assignEdgeProfileToSelected(
  presetId: string,
): { ok: true } | { ok: false; reason: string } {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = resolveSelectedWorktopId(null);
  if (!id) return { ok: false, reason: "Select a worktop first" };
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return { ok: false, reason: "Worktop not found" };
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") {
    return { ok: false, reason: "Selection is not a worktop" };
  }
  const nextObj = assignWorktopEdgeProfile(prev, presetId);
  const objects = [...scene.objects];
  objects[idx] = nextObj;
  commit({
    ...scene,
    objects,
    selectedId: id,
    selectedIds: [id],
  });
  return { ok: true };
}

/**
 * Apply splash / upstand catalogue preset to the selected worktop (W9-B).
 * Upstand / combined sync wall-backed sideboards; tile / combined create a
 * tile band above the run. Existing waterfall / dovetail tools stay intact.
 */
export function assignSplashPresetToSelected(
  presetId: string,
): { ok: true; tileBandId?: string | null } | { ok: false; reason: string } {
  if (objectPropBaseline) commitObjectPropEdit();
  const id = resolveSelectedWorktopId(null);
  if (!id) return { ok: false, reason: "Select a worktop first" };
  const idx = scene.objects.findIndex((o) => o.id === id);
  if (idx < 0) return { ok: false, reason: "Worktop not found" };
  const prev = scene.objects[idx]!;
  if (prev.kind !== "worktop") {
    return { ok: false, reason: "Selection is not a worktop" };
  }
  const nextObj = assignWorktopSplash(prev, presetId, scene.walls);
  const objects = [...scene.objects];
  objects[idx] = nextObj;

  const splash = nextObj.splash;
  const preset = getSplashPreset(presetId);
  const wantTile =
    splash != null &&
    (splash.mode === "tile" || splash.mode === "combined");

  let tileAreas = scene.tileAreas ?? [];
  let tileBandId: string | null | undefined;

  if (wantTile && splash) {
    const finish = splash.finishId
      ? { materialId: splash.finishId }
      : preset?.finishId
        ? { materialId: preset.finishId }
        : undefined;
    const band = buildTileBandAboveWorktop(ensureFinishes(scene), nextObj, {
      heightMm: splash.heightMm,
      depthMm: splash.depthMm,
      finish,
      id: `tile-splash-${nextObj.id}`,
    });
    if (band) {
      tileAreas = [
        ...tileAreas.filter(
          (t) => t.sourceWorktopId !== nextObj.id && t.id !== band.id,
        ),
        band,
      ];
      tileBandId = band.id;
    }
  } else if (!presetId || presetId === "none") {
    // Clearing splash: drop auto splash tile for this worktop only.
    tileAreas = tileAreas.filter(
      (t) =>
        !(
          t.sourceWorktopId === nextObj.id &&
          t.id.startsWith("tile-splash-")
        ),
    );
  }

  commit({
    ...ensureFinishes(scene),
    objects,
    tileAreas,
    selectedId: id,
    selectedIds: [id],
  });
  return { ok: true, tileBandId };
}

export function listImportedModels(): SceneObject[] {
  return scene.objects.filter((o) => o.kind === "mesh" && o.gltfUrl);
}

/**
 * Insert a probed glTF/GLB as décor/mesh with transform + plan footprint.
 * Places near selection or room center.
 */
export function addImportedGltf(probe: GltfProbeResult): string {
  const bounds = roomBounds(scene);
  const selected = getSelectedObject();
  let x: number;
  let y: number;
  if (selected) {
    x = selected.x + selected.width + 80;
    y = selected.y;
  } else {
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    x = cx - probe.widthMm / 2;
    y = cy - probe.depthMm / 2;
  }

  const baseName =
    probe.sourceFileName.replace(/\.(gltf|glb)$/i, "") || "Imported model";
  const id = `mesh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const obj: SceneObject = {
    id,
    kind: "mesh",
    name: baseName,
    sku: "GLTF",
    description: `Imported ${probe.format.toUpperCase()}: ${probe.sourceFileName}`,
    wallId: null,
    x,
    y,
    z: 0,
    width: probe.widthMm,
    depth: probe.depthMm,
    height: probe.heightMm,
    rotYDeg: 0,
    color: "#8fbc8f",
    gltfUrl: probe.url,
    sourceFileName: probe.sourceFileName,
    gltfCompanionUrls:
      probe.companionUrlsByName &&
      Object.keys(probe.companionUrlsByName).length > 0
        ? probe.companionUrlsByName
        : undefined,
    gltfOriginOffset: probe.originOffset,
  };

  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: {
      ...scene.cursor,
      nextObjectId: obj.id,
      worldX: Math.round(x + probe.widthMm / 2),
      worldY: Math.round(y + probe.depthMm / 2),
      heightMm: 0,
    },
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("studiocad:plan-center-on", {
        detail: {
          x: x + probe.widthMm / 2,
          y: y + probe.depthMm / 2,
          id: obj.id,
        },
      }),
    );
    window.dispatchEvent(
      new CustomEvent("studiocad:gltf-imported", {
        detail: { id: obj.id, fileName: probe.sourceFileName },
      }),
    );
  }

  return obj.id;
}

function nextInstallId(kind: InstallSymbolKind): string {
  return `inst-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Place an install symbol at plan mm (snaps to nearest wall when close). */
export function addInstallSymbolAt(
  kind: InstallSymbolKind,
  x: number,
  y: number,
  opts?: { heightMm?: number; snapToWall?: boolean; mount?: InstallSymbol["mount"] },
): string {
  const sym = buildInstallSymbol(
    {
      kind,
      x,
      y,
      heightMm: opts?.heightMm,
      mount: opts?.mount,
      walls: scene.walls,
      snapToWall: opts?.snapToWall,
      roomHeightMm: scene.roomHeightMm,
    },
    nextInstallId(kind),
  );
  const installSymbols = [...(scene.installSymbols ?? []), sym];
  commit({
    ...scene,
    installSymbols,
    selectedId: sym.id,
    selectedIds: [sym.id],
    layers: { ...scene.layers, install: true },
    cursor: {
      ...scene.cursor,
      nextObjectId: sym.id,
      worldX: sym.x,
      worldY: sym.y,
      heightMm: sym.heightMm,
      wallId: sym.wallId ?? null,
    },
  });
  return sym.id;
}

/** Place on a wall (elevation / explicit wall attach). */
export function addInstallSymbolOnWall(
  kind: InstallSymbolKind,
  wallId: string,
  wallOffsetMm: number,
  heightMm: number,
  faceOffsetMm?: number,
): string | null {
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const sym = buildInstallSymbol(
    {
      kind,
      x: 0,
      y: 0,
      heightMm,
      mount: "wall",
      wallId,
      wallOffsetMm,
      faceOffsetMm,
      walls: scene.walls,
      snapToWall: false,
      roomHeightMm: scene.roomHeightMm,
    },
    nextInstallId(kind),
  );
  const installSymbols = [...(scene.installSymbols ?? []), sym];
  commit({
    ...scene,
    installSymbols,
    selectedId: sym.id,
    selectedIds: [sym.id],
    activeWallId: wallId,
    layers: { ...scene.layers, install: true },
    cursor: {
      ...scene.cursor,
      nextObjectId: sym.id,
      worldX: sym.x,
      worldY: sym.y,
      heightMm: sym.heightMm,
      wallId,
    },
  });
  return sym.id;
}

export function deleteInstallSymbol(id: string): boolean {
  const list = scene.installSymbols ?? [];
  if (!list.some((s) => s.id === id)) return false;
  const installSymbols = list.filter((s) => s.id !== id);
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  const selectedId =
    scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId;
  commit({
    ...scene,
    installSymbols,
    selectedId,
    selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: selectedId,
    },
  });
  return true;
}

export function updateInstallSymbol(
  id: string,
  patch: Partial<
    Pick<
      InstallSymbol,
      | "x"
      | "y"
      | "heightMm"
      | "mount"
      | "wallId"
      | "wallOffsetMm"
      | "faceOffsetMm"
      | "code"
      | "note"
      | "name"
    >
  >,
): boolean {
  const list = scene.installSymbols ?? [];
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return false;
  const prev = list[idx]!;
  const next: InstallSymbol = { ...prev, ...patch };
  if (
    next.wallId &&
    typeof next.wallOffsetMm === "number" &&
    (patch.wallOffsetMm !== undefined ||
      patch.faceOffsetMm !== undefined ||
      patch.wallId !== undefined)
  ) {
    const rebuilt = buildInstallSymbol(
      {
        kind: next.kind,
        x: next.x,
        y: next.y,
        heightMm: next.heightMm,
        mount: next.mount,
        wallId: next.wallId,
        wallOffsetMm: next.wallOffsetMm,
        faceOffsetMm: next.faceOffsetMm,
        walls: scene.walls,
        snapToWall: false,
        roomHeightMm: scene.roomHeightMm,
      },
      next.id,
    );
    Object.assign(next, {
      x: rebuilt.x,
      y: rebuilt.y,
      faceOffsetMm: rebuilt.faceOffsetMm,
      mount: rebuilt.mount,
    });
  }
  const installSymbols = [...list];
  installSymbols[idx] = next;
  commit({ ...scene, installSymbols });
  return true;
}

export function getSelectedInstallSymbol(): InstallSymbol | null {
  const id = scene.selectedId;
  if (!id) return null;
  return (scene.installSymbols ?? []).find((s) => s.id === id) ?? null;
}

export function isInstallLayerVisible(): boolean {
  return scene.layers.install !== false;
}

/* ── Whiteboard annotations / measure (Wave 6 · W6-C) ──────────────────── */

function nextAnnotationId(kind: AnnotationKind): string {
  return `ann-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function roundPt(p: Vec2): Vec2 {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

function commitAnnotation(ann: Annotation): string {
  const annotations = [...(scene.annotations ?? []), ann];
  commit({
    ...scene,
    annotations,
    selectedId: ann.id,
    selectedIds: [ann.id],
    layers: { ...scene.layers, annotations: true },
    cursor: {
      ...scene.cursor,
      nextObjectId: ann.id,
      worldX: ann.x,
      worldY: ann.y,
    },
  });
  return ann.id;
}

/** Place a text note at a point (plan or elevation coords). */
export function addTextAnnotation(
  x: number,
  y: number,
  text: string,
  opts?: {
    view?: AnnotationView;
    wallId?: string | null;
    color?: string;
  },
): string | null {
  const label = text.trim();
  if (!label) return null;
  const view = opts?.view ?? "plan";
  return commitAnnotation({
    id: nextAnnotationId("text"),
    kind: "text",
    text: label,
    x: Math.round(x),
    y: Math.round(y),
    view,
    wallId: view === "elevation" ? (opts?.wallId ?? null) : undefined,
    color: opts?.color,
  });
}

/** Callout: leader from tip → text anchor. */
export function addCalloutAnnotation(
  tip: Vec2,
  textAt: Vec2,
  text: string,
  opts?: {
    view?: AnnotationView;
    wallId?: string | null;
    color?: string;
  },
): string | null {
  const label = text.trim();
  if (!label) return null;
  const a = roundPt(tip);
  const b = roundPt(textAt);
  const view = opts?.view ?? "plan";
  return commitAnnotation({
    id: nextAnnotationId("callout"),
    kind: "callout",
    text: label,
    x: a.x,
    y: a.y,
    x2: b.x,
    y2: b.y,
    view,
    wallId: view === "elevation" ? (opts?.wallId ?? null) : undefined,
    color: opts?.color,
  });
}

/** Arrow from → to (optional label at midpoint). */
export function addArrowAnnotation(
  from: Vec2,
  to: Vec2,
  text = "",
  opts?: {
    view?: AnnotationView;
    wallId?: string | null;
    color?: string;
  },
): string | null {
  const a = roundPt(from);
  const b = roundPt(to);
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return null;
  const view = opts?.view ?? "plan";
  return commitAnnotation({
    id: nextAnnotationId("arrow"),
    kind: "arrow",
    text: text.trim(),
    x: a.x,
    y: a.y,
    x2: b.x,
    y2: b.y,
    view,
    wallId: view === "elevation" ? (opts?.wallId ?? null) : undefined,
    color: opts?.color,
  });
}

/** Freehand pen stroke (≥2 points). */
export function addPenAnnotation(
  points: Vec2[],
  opts?: {
    view?: AnnotationView;
    wallId?: string | null;
    color?: string;
    text?: string;
  },
): string | null {
  if (!points || points.length < 2) return null;
  const pts = points.map(roundPt);
  const view = opts?.view ?? "plan";
  return commitAnnotation({
    id: nextAnnotationId("pen"),
    kind: "pen",
    text: opts?.text?.trim() ?? "",
    x: pts[0]!.x,
    y: pts[0]!.y,
    x2: pts[pts.length - 1]!.x,
    y2: pts[pts.length - 1]!.y,
    points: pts,
    view,
    wallId: view === "elevation" ? (opts?.wallId ?? null) : undefined,
    color: opts?.color,
  });
}

/** Two-point measure dimension with auto mm label. */
export function addMeasureAnnotation(
  from: Vec2,
  to: Vec2,
  opts?: {
    view?: AnnotationView;
    wallId?: string | null;
    color?: string;
    text?: string;
  },
): string | null {
  const a = roundPt(from);
  const b = roundPt(to);
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  if (dist < 1) return null;
  const view = opts?.view ?? "plan";
  const label = opts?.text?.trim() || formatLengthFromSettings(dist);
  return commitAnnotation({
    id: nextAnnotationId("measure"),
    kind: "measure",
    text: label,
    x: a.x,
    y: a.y,
    x2: b.x,
    y2: b.y,
    view,
    wallId: view === "elevation" ? (opts?.wallId ?? null) : undefined,
    color: opts?.color ?? "#c62828",
  });
}

export function deleteAnnotation(id: string): boolean {
  const list = scene.annotations ?? [];
  if (!list.some((a) => a.id === id)) return false;
  const annotations = list.filter((a) => a.id !== id);
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  const selectedId =
    scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId;
  commit({
    ...scene,
    annotations,
    selectedId,
    selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: selectedId,
    },
  });
  return true;
}

/** Clear whiteboard marks. Optionally filter by view (plan / elevation). */
export function clearAnnotations(opts?: {
  view?: AnnotationView;
}): number {
  const list = scene.annotations ?? [];
  if (list.length === 0) return 0;
  const view = opts?.view;
  const annotations = view
    ? list.filter((a) => (a.view ?? "plan") !== view)
    : [];
  const removed = list.length - annotations.length;
  if (removed === 0) return 0;
  const keepIds = new Set(annotations.map((a) => a.id));
  const selectedIds = (scene.selectedIds ?? []).filter((id) => keepIds.has(id));
  const selectedId =
    scene.selectedId && keepIds.has(scene.selectedId)
      ? scene.selectedId
      : (selectedIds[0] ?? null);
  commit({
    ...scene,
    annotations,
    selectedId,
    selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: selectedId,
    },
  });
  return removed;
}

export function getSelectedAnnotation(): Annotation | null {
  const id = scene.selectedId;
  if (!id) return null;
  return (scene.annotations ?? []).find((a) => a.id === id) ?? null;
}

export function isAnnotationsLayerVisible(): boolean {
  return scene.layers.annotations !== false;
}

export function toggleAnnotationsLayer(): boolean {
  toggleLayerVisible("annotations");
  return scene.layers.annotations !== false;
}

/** Hit-test whiteboard marks near a plan/elev point (mm). */
export function hitTestAnnotation(
  annotations: Annotation[],
  x: number,
  y: number,
  opts?: {
    view?: AnnotationView;
    wallId?: string | null;
    tolMm?: number;
  },
): Annotation | null {
  const view = opts?.view ?? "plan";
  const tol = opts?.tolMm ?? 80;
  let best: Annotation | null = null;
  let bestD = tol;
  for (const a of annotations) {
    if ((a.view ?? "plan") !== view) continue;
    if (
      view === "elevation" &&
      opts?.wallId &&
      a.wallId &&
      a.wallId !== opts.wallId
    ) {
      continue;
    }
    const kind = a.kind ?? "text";
    if (kind === "pen" && a.points && a.points.length >= 2) {
      for (let i = 1; i < a.points.length; i++) {
        const p0 = a.points[i - 1]!;
        const p1 = a.points[i]!;
        const d = distPointToSeg(x, y, p0.x, p0.y, p1.x, p1.y);
        if (d < bestD) {
          bestD = d;
          best = a;
        }
      }
      continue;
    }
    if (
      (kind === "arrow" || kind === "measure" || kind === "callout") &&
      a.x2 != null &&
      a.y2 != null
    ) {
      const d = distPointToSeg(x, y, a.x, a.y, a.x2, a.y2);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
      continue;
    }
    const d = Math.hypot(a.x - x, a.y - y);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

function distPointToSeg(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-6) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/* ── Pipe runs (Wave 5 · W5-D) ─────────────────────────────────────────── */

function nextPipeId(media: PipeMediaType): string {
  return `pipe-${media}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Commit a pipe polyline (requires ≥2 points). */
export function addPipeRun(
  points: Vec2[],
  opts?: {
    media?: PipeMediaType;
    diameterMm?: number;
    route?: PipeRoute;
    heightMm?: number;
    fromSymbolId?: string | null;
    toSymbolId?: string | null;
    code?: string;
    note?: string;
  },
): string | null {
  if (!points || points.length < 2) return null;
  const media = opts?.media ?? "water";
  const pipe = buildPipeRun(
    {
      media,
      points,
      diameterMm: opts?.diameterMm,
      route: opts?.route,
      heightMm: opts?.heightMm,
      roomHeightMm: scene.roomHeightMm,
      fromSymbolId: opts?.fromSymbolId,
      toSymbolId: opts?.toSymbolId,
      code: opts?.code,
      note: opts?.note,
    },
    nextPipeId(media),
  );
  const pipeRuns = [...(scene.pipeRuns ?? []), pipe];
  commit({
    ...scene,
    pipeRuns,
    selectedId: pipe.id,
    selectedIds: [pipe.id],
    layers: { ...scene.layers, install: true },
    cursor: {
      ...scene.cursor,
      nextObjectId: pipe.id,
      worldX: pipe.points[0]?.x ?? 0,
      worldY: pipe.points[0]?.y ?? 0,
      heightMm: pipe.heightMm,
    },
  });
  return pipe.id;
}

export function deletePipeRun(id: string): boolean {
  const list = scene.pipeRuns ?? [];
  if (!list.some((p) => p.id === id)) return false;
  const pipeRuns = list.filter((p) => p.id !== id);
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  const selectedId =
    scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId;
  commit({
    ...scene,
    pipeRuns,
    selectedId,
    selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: selectedId,
    },
  });
  return true;
}

export function updatePipeRun(
  id: string,
  patch: Partial<
    Pick<
      PipeRun,
      | "media"
      | "diameterMm"
      | "points"
      | "heightMm"
      | "route"
      | "code"
      | "note"
      | "name"
      | "fromSymbolId"
      | "toSymbolId"
    >
  >,
): boolean {
  const list = scene.pipeRuns ?? [];
  const idx = list.findIndex((p) => p.id === id);
  if (idx < 0) return false;
  const prev = list[idx]!;
  const next: PipeRun = { ...prev, ...patch };
  if (patch.diameterMm != null) {
    next.diameterMm = Math.max(6, Math.round(patch.diameterMm));
  }
  if (patch.heightMm != null) {
    next.heightMm = Math.max(0, Math.round(patch.heightMm));
  }
  if (patch.points) {
    next.points = patch.points.map((p) => ({
      x: Math.round(p.x),
      y: Math.round(p.y),
    }));
  }
  const pipeRuns = [...list];
  pipeRuns[idx] = next;
  commit({ ...scene, pipeRuns });
  return true;
}

export function getSelectedPipeRun(): PipeRun | null {
  const id = scene.selectedId;
  if (!id) return null;
  return (scene.pipeRuns ?? []).find((p) => p.id === id) ?? null;
}

/* ── Reference points + fitting-plan lite (Wave 6 · W6-H) ─────────────── */

function nextReferencePointId(): string {
  return `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Place a named install reference / datum at plan mm. */
export function addInstallReferencePointAt(
  x: number,
  y: number,
  opts?: { name?: string; code?: string; note?: string },
): string {
  const existing = scene.installReferencePoints ?? [];
  const ref = buildInstallReferencePoint(
    {
      x,
      y,
      name: opts?.name,
      code: opts?.code,
      note: opts?.note,
      walls: scene.walls,
      existing,
    },
    nextReferencePointId(),
  );
  const installReferencePoints = [...existing, ref];
  commit({
    ...scene,
    installReferencePoints,
    selectedId: ref.id,
    selectedIds: [ref.id],
    layers: { ...scene.layers, install: true },
    cursor: {
      ...scene.cursor,
      nextObjectId: ref.id,
      worldX: ref.x,
      worldY: ref.y,
    },
  });
  return ref.id;
}

export function deleteInstallReferencePoint(id: string): boolean {
  const list = scene.installReferencePoints ?? [];
  if (!list.some((r) => r.id === id)) return false;
  const installReferencePoints = list.filter((r) => r.id !== id);
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  const selectedId =
    scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId;
  commit({
    ...scene,
    installReferencePoints,
    selectedId,
    selectedIds,
    cursor: {
      ...scene.cursor,
      nextObjectId: selectedId,
    },
  });
  return true;
}

export function updateInstallReferencePoint(
  id: string,
  patch: Partial<
    Pick<InstallReferencePoint, "x" | "y" | "name" | "code" | "note" | "wallId">
  >,
): boolean {
  const list = scene.installReferencePoints ?? [];
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) return false;
  const prev = list[idx]!;
  const next: InstallReferencePoint = {
    ...prev,
    ...patch,
    x: patch.x != null ? Math.round(patch.x) : prev.x,
    y: patch.y != null ? Math.round(patch.y) : prev.y,
  };
  if (patch.x != null || patch.y != null) {
    const rebuilt = buildInstallReferencePoint(
      {
        x: next.x,
        y: next.y,
        name: next.name,
        code: next.code,
        note: next.note,
        walls: scene.walls,
        existing: list.filter((r) => r.id !== id),
      },
      next.id,
    );
    next.wallId = rebuilt.wallId;
  }
  const installReferencePoints = [...list];
  installReferencePoints[idx] = next;
  commit({ ...scene, installReferencePoints });
  return true;
}

export function getSelectedInstallReferencePoint(): InstallReferencePoint | null {
  const id = scene.selectedId;
  if (!id) return null;
  return (scene.installReferencePoints ?? []).find((r) => r.id === id) ?? null;
}

/**
 * One-click fitting-plan lite: regenerate install-layer dim annotations for
 * symbols, pipes, and reference points. Persists on CadScene / .scproj.
 */
export function generateFittingPlanLite(): number {
  const dims = buildFittingPlanDims(scene);
  commit({
    ...scene,
    installDimAnnotations: dims,
    layers: { ...scene.layers, install: true, dimensions: true },
  });
  return dims.length;
}

export function clearFittingPlanDims(): boolean {
  const list = scene.installDimAnnotations ?? [];
  if (list.length === 0) return false;
  commit({ ...scene, installDimAnnotations: [] });
  return true;
}

export function getInstallDimAnnotations(): InstallDimAnnotation[] {
  return scene.installDimAnnotations ?? [];
}

/* ── Section planes + position numbers (Wave 4 · W4-B) ────────────────── */

function nextSectionId(): string {
  return `section-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function nextSectionLabel(existing: SectionPlane[]): string {
  const used = new Set(existing.map((s) => s.name.toUpperCase()));
  for (let i = 0; i < 26; i++) {
    const letter = String.fromCharCode(65 + i);
    if (!used.has(letter)) return letter;
  }
  return `S${existing.length + 1}`;
}

/** Place a section cut line in plan (two endpoints, world mm). */
export function addSectionPlane(
  a: Vec2,
  b: Vec2,
  opts?: Partial<Pick<SectionPlane, "name" | "lookSign" | "depthMm">>,
): string | null {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return null;
  const planes = scene.sectionPlanes ?? [];
  const plane: SectionPlane = {
    id: nextSectionId(),
    name: opts?.name ?? nextSectionLabel(planes),
    a: { x: a.x, y: a.y },
    b: { x: b.x, y: b.y },
    lookSign: opts?.lookSign ?? 1,
    depthMm: opts?.depthMm ?? DEFAULT_SECTION_DEPTH_MM,
  };
  commit({
    ...scene,
    sectionPlanes: [...planes, plane],
    activeSectionId: plane.id,
    selectedId: plane.id,
    selectedIds: [plane.id],
    layers: { ...scene.layers, sections: true },
  });
  return plane.id;
}

export function setActiveSectionId(id: string | null) {
  if (scene.activeSectionId === id) return;
  const ok =
    id == null || (scene.sectionPlanes ?? []).some((p) => p.id === id);
  if (!ok) return;
  commit({ ...scene, activeSectionId: id }, false);
}

export function getActiveSectionPlane(): SectionPlane | null {
  const id = scene.activeSectionId;
  if (!id) return null;
  return (scene.sectionPlanes ?? []).find((p) => p.id === id) ?? null;
}

export function deleteSectionPlane(id: string): boolean {
  const planes = scene.sectionPlanes ?? [];
  if (!planes.some((p) => p.id === id)) return false;
  const sectionPlanes = planes.filter((p) => p.id !== id);
  const activeSectionId =
    scene.activeSectionId === id
      ? (sectionPlanes[0]?.id ?? null)
      : scene.activeSectionId;
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  commit({
    ...scene,
    sectionPlanes,
    activeSectionId,
    selectedId:
      scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId,
    selectedIds,
  });
  return true;
}

export function flipSectionLook(id?: string): boolean {
  const targetId = id ?? scene.activeSectionId;
  if (!targetId) return false;
  const planes = scene.sectionPlanes ?? [];
  const idx = planes.findIndex((p) => p.id === targetId);
  if (idx < 0) return false;
  const prev = planes[idx]!;
  const next: SectionPlane = {
    ...prev,
    lookSign: prev.lookSign === 1 ? -1 : 1,
  };
  const sectionPlanes = [...planes];
  sectionPlanes[idx] = next;
  commit({ ...scene, sectionPlanes, activeSectionId: next.id });
  return true;
}

export function updateSectionPlane(
  id: string,
  patch: Partial<Pick<SectionPlane, "a" | "b" | "name" | "lookSign" | "depthMm">>,
): boolean {
  const planes = scene.sectionPlanes ?? [];
  const idx = planes.findIndex((p) => p.id === id);
  if (idx < 0) return false;
  const prev = planes[idx]!;
  const next: SectionPlane = { ...prev, ...patch };
  if (sectionLength(next) < 1) return false;
  const sectionPlanes = [...planes];
  sectionPlanes[idx] = next;
  commit({ ...scene, sectionPlanes });
  return true;
}

export function setPositionNumbersVisible(visible: boolean) {
  const positionNumbers = {
    ...(scene.positionNumbers ?? createDefaultPositionNumbers()),
    visible,
  };
  commit(
    {
      ...scene,
      positionNumbers,
      layers: { ...scene.layers, positionNumbers: visible },
    },
    false,
  );
}

export function togglePositionNumbersVisible() {
  const cur = scene.positionNumbers ?? createDefaultPositionNumbers();
  setPositionNumbersVisible(!cur.visible);
}

export function setPositionNumbersOnElevations(show: boolean) {
  const positionNumbers = {
    ...(scene.positionNumbers ?? createDefaultPositionNumbers()),
    showOnElevations: show,
  };
  commit({ ...scene, positionNumbers }, false);
}

/** Rebuild sequential article numbers (cabinets / islands / appliances / hoods). */
export function renumberPositionNumbers(): number {
  const assignments = buildPositionNumberAssignments(scene.objects);
  const positionNumbers = {
    ...(scene.positionNumbers ?? createDefaultPositionNumbers()),
    assignments,
    visible: true,
  };
  commit({
    ...scene,
    positionNumbers,
    layers: { ...scene.layers, positionNumbers: true },
  });
  return Object.keys(assignments).length;
}

export function isPositionNumbersVisible(): boolean {
  const pn = scene.positionNumbers;
  if (pn && pn.visible === false) return false;
  return scene.layers.positionNumbers !== false;
}

/* ── Room finishes / tile areas (Wave 3 · W3-D) ───────────────────────── */

export function getRoomFinishes(): RoomFinishes {
  return scene.roomFinishes ?? createDefaultRoomFinishes();
}

export function setRoomFinishes(patch: Partial<RoomFinishes>): void {
  const current = getRoomFinishes();
  commit({
    ...scene,
    roomFinishes: {
      walls: patch.walls ?? current.walls,
      floor: patch.floor ?? current.floor,
      ceiling: patch.ceiling ?? current.ceiling,
    },
  });
}

export function setRoomSurfaceFinish(
  surface: keyof RoomFinishes,
  finish: FinishRef,
): void {
  setRoomFinishes({ [surface]: finish });
}

export function setWallFinish(wallId: string, finish: FinishRef | null): boolean {
  const idx = scene.walls.findIndex((w) => w.id === wallId);
  if (idx < 0) return false;
  const walls = [...scene.walls];
  const prev = walls[idx]!;
  if (finish == null) {
    const { finish: _f, ...rest } = prev;
    walls[idx] = rest;
  } else {
    walls[idx] = { ...prev, finish };
  }
  commit({ ...scene, walls });
  return true;
}

/**
 * Patch albedo override on an existing per-wall finish (or promote room
 * default to a wall override with the given color).
 */
export function setWallFinishColor(
  wallId: string,
  color: string | null,
): boolean {
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return false;
  const room = getRoomFinishes();
  const base = wallFinish(wall, room);
  if (color == null || !color.trim()) {
    return setWallFinish(wallId, { materialId: base.materialId });
  }
  const hex = color.trim();
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)) return false;
  return setWallFinish(wallId, { materialId: base.materialId, color: hex });
}

/** Drop all per-wall finish overrides so walls use roomFinishes.walls. */
export function clearAllWallFinishOverrides(): number {
  let n = 0;
  const walls = scene.walls.map((w) => {
    if (!w.finish) return w;
    n += 1;
    const { finish: _f, ...rest } = w;
    return rest;
  });
  if (n > 0) commit({ ...scene, walls });
  return n;
}

/**
 * Apply a material-library preset to all currently selected objects
 * (sets finishId + color; veneer for cabinets/islands).
 */
export function applyMaterialToSelection(
  materialId: MaterialPresetId | string,
  opts?: { veneer?: boolean; color?: string },
): number {
  if (objectPropBaseline) commitObjectPropEdit();
  const preset = getMaterialPreset(materialId);
  if (!preset) return 0;
  const ids = new Set(
    (scene.selectedIds?.length ? scene.selectedIds : scene.selectedId
      ? [scene.selectedId]
      : []
    ).filter(Boolean),
  );
  if (ids.size === 0) return 0;
  const color = opts?.color ?? preset.color;
  let applied = 0;
  const objects = scene.objects.map((o) => {
    if (!ids.has(o.id)) return o;
    const veneer =
      opts?.veneer ??
      (o.kind === "cabinet" || o.kind === "island" ? true : o.veneer);
    applied += 1;
    return {
      ...o,
      finishId: preset.id,
      color,
      ...(veneer != null ? { veneer } : {}),
    };
  });
  if (applied === 0) return 0;
  commit({ ...scene, objects });
  return applied;
}

export function addTileArea(
  tile: Omit<TileArea, "id"> & { id?: string },
): string {
  const id =
    tile.id ??
    `tile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const next: TileArea = {
    id,
    name: tile.name,
    wallId: tile.wallId,
    surface: tile.surface ?? (tile.wallId === "floor" ? "floor" : "wall"),
    alongMm: tile.alongMm,
    widthMm: tile.widthMm,
    zMm: tile.zMm,
    heightMm: tile.heightMm,
    depthMm: tile.depthMm,
    finish: tile.finish,
    ...(tile.sourceWorktopId ? { sourceWorktopId: tile.sourceWorktopId } : {}),
    ...(tile.polygon && tile.polygon.length >= 3
      ? { polygon: tile.polygon.map((p) => ({ x: p.x, y: p.y })) }
      : {}),
  };
  commit({
    ...ensureFinishes(scene),
    tileAreas: [...(scene.tileAreas ?? []), next],
    selectedId: id,
    selectedIds: [id],
  });
  return id;
}

export function updateTileArea(
  id: string,
  patch: Partial<
    Pick<
      TileArea,
      | "name"
      | "alongMm"
      | "widthMm"
      | "zMm"
      | "heightMm"
      | "depthMm"
      | "finish"
      | "wallId"
      | "surface"
      | "polygon"
    >
  >,
): boolean {
  const list = scene.tileAreas ?? [];
  const idx = list.findIndex((t) => t.id === id);
  if (idx < 0) return false;
  const tileAreas = [...list];
  tileAreas[idx] = { ...tileAreas[idx]!, ...patch };
  commit({ ...scene, tileAreas });
  return true;
}

export function removeTileArea(id: string): boolean {
  const list = scene.tileAreas ?? [];
  if (!list.some((t) => t.id === id)) return false;
  commit({
    ...scene,
    tileAreas: list.filter((t) => t.id !== id),
    selectedId: scene.selectedId === id ? null : scene.selectedId,
    selectedIds: (scene.selectedIds ?? []).filter((x) => x !== id),
  });
  return true;
}

export function getSelectedTileArea(): TileArea | null {
  const id = scene.selectedId;
  if (!id) return null;
  return (scene.tileAreas ?? []).find((t) => t.id === id) ?? null;
}

/** Draw a free rectangle tile area on the active/selected wall. */
export function addTileAreaOnWall(
  alongMm: number,
  widthMm: number,
  zMm: number,
  heightMm: number,
  opts?: {
    wallId?: string;
    depthMm?: number;
    finish?: FinishRef;
    name?: string;
  },
): string | null {
  const wallId =
    opts?.wallId ??
    scene.activeWallId ??
    scene.walls.find((w) => w.id === scene.selectedId)?.id ??
    scene.walls[0]?.id;
  if (!wallId) return null;
  return addTileArea({
    name: opts?.name ?? "Tile area",
    wallId,
    surface: "wall",
    alongMm,
    widthMm: Math.max(50, widthMm),
    zMm: Math.max(0, zMm),
    heightMm: Math.max(50, heightMm),
    depthMm: opts?.depthMm ?? DEFAULT_TILE_DEPTH_MM,
    finish: opts?.finish ?? { materialId: "tile-ceramic-white" },
  });
}

function resolveTileFinish(finish?: FinishRef): FinishRef {
  return finish ?? { materialId: "tile-ceramic-white" };
}

/** Free-draw rectangle wall tile from two elevation corners (along, z). */
export function addFreeDrawWallTileRect(
  a: Vec2,
  b: Vec2,
  opts?: { wallId?: string; depthMm?: number; finish?: FinishRef; name?: string },
): string | null {
  const wallId =
    opts?.wallId ??
    scene.activeWallId ??
    scene.walls[0]?.id;
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const tile = buildRectWallTileArea(wall, a, b, {
    depthMm: opts?.depthMm,
    finish: resolveTileFinish(opts?.finish),
    name: opts?.name,
  });
  return addTileArea(tile);
}

/** Free-draw polygonal wall tile (elevation verts: along, heightFromFloor). */
export function addFreeDrawWallTilePoly(
  polygon: Vec2[],
  opts?: { wallId?: string; depthMm?: number; finish?: FinishRef; name?: string },
): string | null {
  const wallId =
    opts?.wallId ??
    scene.activeWallId ??
    scene.walls[0]?.id;
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const tile = buildPolyWallTileArea(wall, polygon, {
    depthMm: opts?.depthMm,
    finish: resolveTileFinish(opts?.finish),
    name: opts?.name,
  });
  if (!tile) return null;
  return addTileArea(tile);
}

/** Free-draw rectangle floor tile from two plan corners. */
export function addFreeDrawFloorTileRect(
  a: Vec2,
  b: Vec2,
  opts?: { depthMm?: number; finish?: FinishRef; name?: string },
): string | null {
  const tile = buildRectFloorTileArea(a, b, {
    depthMm: opts?.depthMm,
    finish: resolveTileFinish(opts?.finish),
    name: opts?.name,
  });
  return addTileArea(tile);
}

/** Free-draw polygonal floor tile (plan verts). */
export function addFreeDrawFloorTilePoly(
  polygon: Vec2[],
  opts?: { depthMm?: number; finish?: FinishRef; name?: string },
): string | null {
  const tile = buildPolyFloorTileArea(polygon, {
    depthMm: opts?.depthMm,
    finish: resolveTileFinish(opts?.finish),
    name: opts?.name,
  });
  if (!tile) return null;
  return addTileArea(tile);
}

/**
 * Place a décor catalogue article at a plan point.
 * Wall art snaps to the active/nearest wall when possible.
 */
export function placeDecorAt(
  code: string,
  xMm: number,
  yMm: number,
): string | null {
  const article = getDecorArticle(code);
  if (!article) return null;
  let wallId: string | null = scene.activeWallId;
  let x = xMm - article.width / 2;
  let y = yMm - article.depth / 2;
  let z = 0;
  if (article.decorSubtype === "art") {
    const wall =
      scene.walls.find((w) => w.id === scene.activeWallId) ?? scene.walls[0];
    if (wall) {
      wallId = wall.id;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
      const ux = len > 1e-6 ? (wall.end.x - wall.start.x) / len : 1;
      const uy = len > 1e-6 ? (wall.end.y - wall.start.y) / len : 0;
      const nx = -uy;
      const ny = ux;
      const t = Math.max(
        0,
        Math.min(
          len,
          (xMm - wall.start.x) * ux + (yMm - wall.start.y) * uy,
        ),
      );
      const inset = wall.thickness / 2 + article.depth / 2;
      x = wall.start.x + t * ux + nx * inset - article.width / 2;
      y = wall.start.y + t * uy + ny * inset - article.depth / 2;
      z = article.mountZMm ?? 1100;
    }
  }
  const obj = articleToSceneObject(article, x, y, z, wallId);
  commit({
    ...scene,
    objects: [...scene.objects, obj],
    selectedId: obj.id,
    selectedIds: [obj.id],
    cursor: { ...scene.cursor, nextObjectId: obj.id },
  });
  return obj.id;
}

/**
 * Auto-create tile bands above wall-run worktops.
 * Returns number of bands created/updated.
 */
export function autoCreateTileBandsAboveWorktops(
  params?: AutoTileBandParams,
): number {
  const next = autoTileBandsAboveWorktops(ensureFinishes(scene), {
    heightMm: params?.heightMm ?? DEFAULT_TILE_BAND_HEIGHT_MM,
    depthMm: params?.depthMm ?? DEFAULT_TILE_DEPTH_MM,
    gapMm: params?.gapMm,
    finish: params?.finish,
    replaceExisting: params?.replaceExisting,
  });
  const before = scene.tileAreas?.length ?? 0;
  commit({ ...ensureFinishes(scene), tileAreas: next });
  return Math.max(0, next.length - (params?.replaceExisting === false ? before : 0))
    || next.filter((t) => t.sourceWorktopId).length;
}

/** Create one tile band above the selected worktop (or first selected). */
export function addTileBandAboveSelectedWorktop(opts?: {
  heightMm?: number;
  depthMm?: number;
  finish?: FinishRef;
}): string | null {
  const id = scene.selectedId;
  const worktop =
    scene.objects.find((o) => o.id === id && o.kind === "worktop") ??
    scene.objects.find(
      (o) =>
        (scene.selectedIds ?? []).includes(o.id) && o.kind === "worktop",
    );
  if (!worktop) return null;
  const band = buildTileBandAboveWorktop(ensureFinishes(scene), worktop, opts);
  if (!band) return null;
  const existing = (scene.tileAreas ?? []).filter(
    (t) => t.sourceWorktopId !== worktop.id && t.id !== band.id,
  );
  commit({
    ...ensureFinishes(scene),
    tileAreas: [...existing, band],
    selectedId: band.id,
    selectedIds: [band.id],
  });
  return band.id;
}

/* ─── Feature panels / dado / picture rails / wall skirting ─────────── */

export function addWallFeature(
  feature: Omit<WallFeature, "id"> & { id?: string },
): string {
  const id =
    feature.id ??
    `wf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const next: WallFeature = {
    ...feature,
    id,
    widthMm: Math.max(20, feature.widthMm),
    heightMm: Math.max(10, feature.heightMm),
    depthMm: Math.max(2, feature.depthMm),
    zMm: Math.max(0, feature.zMm),
    alongMm: Math.max(0, feature.alongMm),
  };
  commit({
    ...ensureFinishes(scene),
    wallFeatures: [...(scene.wallFeatures ?? []), next],
    selectedId: id,
    selectedIds: [id],
    activeWallId: next.wallId,
  });
  return id;
}

/** Append many wall features in one commit (wall skirting segments). */
export function addWallFeatures(
  features: Array<Omit<WallFeature, "id"> & { id?: string }>,
): string[] {
  if (features.length === 0) return [];
  const created: WallFeature[] = features.map((feature, i) => {
    const id =
      feature.id ??
      `wf-${Date.now().toString(36)}-${i.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    return {
      ...feature,
      id,
      widthMm: Math.max(20, feature.widthMm),
      heightMm: Math.max(10, feature.heightMm),
      depthMm: Math.max(2, feature.depthMm),
      zMm: Math.max(0, feature.zMm),
      alongMm: Math.max(0, feature.alongMm),
    };
  });
  const ids = created.map((f) => f.id);
  const last = created[created.length - 1]!;
  commit({
    ...ensureFinishes(scene),
    wallFeatures: [...(scene.wallFeatures ?? []), ...created],
    selectedId: last.id,
    selectedIds: ids,
    activeWallId: last.wallId,
  });
  return ids;
}

export function updateWallFeature(
  id: string,
  patch: Partial<
    Pick<
      WallFeature,
      | "name"
      | "alongMm"
      | "widthMm"
      | "zMm"
      | "heightMm"
      | "depthMm"
      | "finish"
      | "sku"
      | "finishId"
      | "color"
      | "description"
      | "wallId"
    >
  >,
): boolean {
  const list = scene.wallFeatures ?? [];
  const idx = list.findIndex((f) => f.id === id);
  if (idx < 0) return false;
  const wallFeatures = [...list];
  const prev = wallFeatures[idx]!;
  const nextZ =
    prev.kind === "wallSkirting"
      ? 0
      : patch.zMm != null
        ? Math.max(0, Math.round(patch.zMm))
        : prev.zMm;
  wallFeatures[idx] = {
    ...prev,
    ...patch,
    widthMm:
      patch.widthMm != null
        ? Math.max(20, Math.round(patch.widthMm))
        : prev.widthMm,
    heightMm:
      patch.heightMm != null
        ? Math.max(10, Math.round(patch.heightMm))
        : prev.heightMm,
    depthMm:
      patch.depthMm != null
        ? Math.max(2, Math.round(patch.depthMm))
        : prev.depthMm,
    zMm: nextZ,
    alongMm:
      patch.alongMm != null
        ? Math.max(0, Math.round(patch.alongMm))
        : prev.alongMm,
  };
  commit({ ...scene, wallFeatures });
  return true;
}

export function removeWallFeature(id: string): boolean {
  const list = scene.wallFeatures ?? [];
  if (!list.some((f) => f.id === id)) return false;
  const selectedIds = (scene.selectedIds ?? []).filter((sid) => sid !== id);
  const selectedId =
    scene.selectedId === id ? (selectedIds[0] ?? null) : scene.selectedId;
  commit({
    ...scene,
    wallFeatures: list.filter((f) => f.id !== id),
    selectedId,
    selectedIds,
  });
  return true;
}

export function getSelectedWallFeature(): WallFeature | null {
  const id = scene.selectedId;
  if (!id) return null;
  return (scene.wallFeatures ?? []).find((f) => f.id === id) ?? null;
}

/** Place a dado / picture rail / feature panel / wall skirting on active wall. */
export function addWallFeatureOnSelectedWall(
  kind: WallFeatureKind,
  opts?: {
    alongMm?: number;
    widthMm?: number;
    zMm?: number;
    heightMm?: number;
    depthMm?: number;
    finish?: FinishRef;
    sku?: string;
    name?: string;
  },
): string | null {
  if (kind === "wallSkirting") {
    const ids = addWallSkirtingOnSelectedWall(opts);
    return ids[0] ?? null;
  }
  const wallId =
    scene.activeWallId ??
    scene.walls.find((w) => w.id === scene.selectedId)?.id ??
    scene.walls[0]?.id;
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const feature = buildWallFeatureOnWall(wall, kind, {
    ...opts,
    roomHeightMm: scene.roomHeightMm,
  });
  return addWallFeature(feature);
}

/**
 * Wall skirting boards on the active / selected wall (RE HasSkirting).
 * Gaps floor-band openings; independent of covering toe-kick skirting.
 */
export function addWallSkirtingOnSelectedWall(opts?: {
  heightMm?: number;
  depthMm?: number;
  finish?: FinishRef;
  sku?: string;
  name?: string;
}): string[] {
  const wallId =
    scene.activeWallId ??
    scene.walls.find((w) => w.id === scene.selectedId)?.id ??
    scene.walls[0]?.id;
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return [];
  const segments = buildWallSkirtingSegmentsOnWall(wall, scene.objects, {
    ...opts,
    roomHeightMm: scene.roomHeightMm,
  });
  return addWallFeatures(segments);
}

/**
 * Wall skirting on every wall that does not already have a wallSkirting strip.
 * Returns { added, ids }.
 */
export function addWallSkirtingOnAllWalls(opts?: {
  heightMm?: number;
  depthMm?: number;
  finish?: FinishRef;
  sku?: string;
}): { added: number; ids: string[] } {
  const existing = new Set(
    (scene.wallFeatures ?? [])
      .filter((f) => f.kind === "wallSkirting")
      .map((f) => f.wallId),
  );
  const all: WallFeature[] = [];
  for (const wall of scene.walls) {
    if (existing.has(wall.id)) continue;
    const segs = buildWallSkirtingSegmentsOnWall(wall, scene.objects, {
      ...opts,
      roomHeightMm: scene.roomHeightMm,
    });
    all.push(...segs);
  }
  const ids = addWallFeatures(all);
  return { added: ids.length, ids };
}

/** Assign a covering/finish catalogue code onto the selected wall feature. */
export function assignWallFeatureCodeToSelected(articleCode: string): boolean {
  const id = scene.selectedId;
  if (!id) return false;
  const list = scene.wallFeatures ?? [];
  const idx = list.findIndex((f) => f.id === id);
  if (idx < 0) return false;
  const prev = list[idx]!;
  const src =
    wallFeatureCatalogArticles(prev.kind).find((a) => a.code === articleCode) ??
    wallFeatureCatalogArticles().find((a) => a.code === articleCode) ??
    coveringCatalogArticles().find((a) => a.code === articleCode) ??
    null;
  if (!src) return false;
  const next = assignWallFeatureCatalogCode(prev, src);
  const wallFeatures = [...list];
  wallFeatures[idx] = next;
  commit({ ...scene, wallFeatures });
  return true;
}

/* ── Clash / collision detection (Wave 7 Lane 1) ─────────────────────────── */

/** Run AABB clash check; publish results for Plan highlight + Cursor list. */
export function runClashDetection(options?: {
  includeIgnored?: boolean;
}): ClashRunResult {
  const result = detectClashes(scene, {
    includeIgnored: options?.includeIgnored === true,
  });
  publishClashResults(result);
  return result;
}

/** Persist ignore for a clash pair and refresh active results. */
export function ignoreClash(key: string): ClashRunResult {
  const prev = scene.ignoredClashKeys ?? [];
  if (!prev.includes(key)) {
    commit({ ...scene, ignoredClashKeys: [...prev, key] }, false);
  }
  return runClashDetection({ includeIgnored: true });
}

/** Clear one or all ignored clash keys. */
export function clearIgnoredClashes(key?: string): ClashRunResult {
  if (!key) {
    if ((scene.ignoredClashKeys ?? []).length) {
      commit({ ...scene, ignoredClashKeys: [] }, false);
    }
  } else {
    const next = (scene.ignoredClashKeys ?? []).filter((k) => k !== key);
    if (next.length !== (scene.ignoredClashKeys ?? []).length) {
      commit({ ...scene, ignoredClashKeys: next }, false);
    }
  }
  return runClashDetection({ includeIgnored: true });
}

/** Select the entities involved in a clash (Fix → inspect / move). */
export function selectClashPair(hit: ClashHit): void {
  setSelectedIds([hit.aId, hit.bId], hit.aId);
  if (hit.aKind === "object" || hit.bKind === "object") {
    const objId = hit.aKind === "object" ? hit.aId : hit.bId;
    const obj = scene.objects.find((o) => o.id === objId);
    if (obj) {
      scene = {
        ...scene,
        cursor: {
          ...scene.cursor,
          nextObjectId: obj.id,
          worldX: Math.round(obj.x + obj.width / 2),
          worldY: Math.round(obj.y + obj.depth / 2),
          heightMm: Math.round(obj.z),
          wallId: obj.wallId ?? null,
        },
      };
      emit();
    }
  }
  window.dispatchEvent(new CustomEvent("studiocad:open-clash"));
}

/**
 * Auto-nudge the movable object of a clash along the shallow penetration axis.
 * Object↔object: moves `aId`. Object↔wall: moves the object away from the wall.
 */
export function fixClashByNudge(hit: ClashHit, gapMm = 10): boolean {
  const moveId = hit.aKind === "object" ? hit.aId : hit.bId;
  const obj = scene.objects.find((o) => o.id === moveId);
  if (!obj) return false;

  const aAabb = objectPlanAabb(obj);
  let bAabb;
  if (hit.bKind === "wall") {
    const wall = scene.walls.find((w) => w.id === hit.bId);
    if (!wall) return false;
    bAabb = wallPlanAabb(wall);
  } else if (hit.aKind === "wall") {
    const wall = scene.walls.find((w) => w.id === hit.aId);
    if (!wall) return false;
    bAabb = wallPlanAabb(wall);
  } else {
    const otherId = moveId === hit.aId ? hit.bId : hit.aId;
    const other = scene.objects.find((o) => o.id === otherId);
    if (!other) return false;
    bAabb = objectPlanAabb(other);
  }

  const { dx, dy } = separationNudge(aAabb, bAabb, hit.penX, hit.penY, gapMm);
  if (dx === 0 && dy === 0) return false;

  const objects = scene.objects.map((o) =>
    o.id === moveId
      ? {
          ...o,
          x: Math.round(o.x + dx),
          y: Math.round(o.y + dy),
          outline:
            o.outline && o.outline.length >= 3
              ? o.outline.map((p) => ({ x: p.x + dx, y: p.y + dy }))
              : o.outline,
        }
      : o,
  );
  commit({
    ...scene,
    objects,
    selectedId: moveId,
    selectedIds: [moveId],
  });
  runClashDetection({ includeIgnored: true });
  return true;
}

/**
 * Optional on-place toast helper: returns active clashes for newly placed ids.
 * Caller shows toast; also publishes results when any clash found.
 */
export function checkClashesAfterPlace(
  objectIds: readonly string[],
): ClashHit[] {
  const hits = clashesForObjectIds(scene, objectIds);
  if (hits.length > 0) {
    const full = detectClashes(scene, { includeIgnored: true });
    publishClashResults(full);
  }
  return hits;
}

export function clashToastMessage(hits: readonly ClashHit[]): string {
  if (hits.length === 0) return "No clashes";
  if (hits.length === 1) {
    const h = hits[0]!;
    return `Clash: ${h.aLabel} ↔ ${h.bLabel}`;
  }
  return `${hits.length} clashes detected — see Cursor → Clashes`;
}

export type { ClashHit, ClashRunResult };

/* ── Smart design error-check suite (Wave 8 · W8-C) ─────────────────────── */

function offerPricingForDesignCheck(): Partial<OfferPricingState> {
  try {
    return useShellModulesStore.getState().getOfferPricingState();
  } catch {
    return {};
  }
}

/** Run aggregated design checks; persist timestamp; open Cursor checklist. */
export function runDesignCheck(options?: {
  includeIgnoredClashes?: boolean;
}): DesignCheckResult {
  const pricing = offerPricingForDesignCheck();
  const result = runDesignChecks(scene, pricing, {
    includeIgnoredClashes: options?.includeIgnoredClashes === true,
    shopAisleClearanceMm: getShopAisleClearanceMm(),
  });
  // Also publish clash highlights for overlapping findings.
  publishClashResults(
    detectClashes(scene, {
      includeIgnored: options?.includeIgnoredClashes === true,
    }),
  );
  publishDesignCheckResults(result);
  commit({ ...scene, lastDesignCheckAt: result.ranAt }, false);
  window.dispatchEvent(new CustomEvent("studiocad:open-design-check"));
  return result;
}

export function selectDesignFinding(finding: DesignCheckFinding): void {
  const ids = finding.entityIds.filter(Boolean);
  if (ids.length === 0) return;
  const primary = ids[0]!;
  if (ids.length > 1) setSelectedIds(ids, primary);
  else setSelectedId(primary);

  const obj = scene.objects.find((o) => o.id === primary);
  if (obj) {
    scene = {
      ...scene,
      cursor: {
        ...scene.cursor,
        nextObjectId: obj.id,
        worldX: Math.round(obj.x + obj.width / 2),
        worldY: Math.round(obj.y + obj.depth / 2),
        heightMm: Math.round(obj.z),
        wallId: obj.wallId ?? null,
      },
    };
    emit();
    return;
  }
  const wall = scene.walls.find((w) => w.id === primary);
  if (wall) {
    scene = {
      ...scene,
      activeWallId: wall.id,
      cursor: {
        ...scene.cursor,
        wallId: wall.id,
        worldX: Math.round((wall.start.x + wall.end.x) / 2),
        worldY: Math.round((wall.start.y + wall.end.y) / 2),
      },
    };
    emit();
    return;
  }
  const sym = (scene.installSymbols ?? []).find((s) => s.id === primary);
  if (sym) {
    scene = {
      ...scene,
      cursor: {
        ...scene.cursor,
        worldX: Math.round(sym.x),
        worldY: Math.round(sym.y),
        heightMm: Math.round(sym.heightMm),
        wallId: sym.wallId ?? null,
      },
    };
    emit();
  }
}

/** Attach orphan opening to nearest wall and reseat geometry. */
export function attachOpeningToNearestWall(openingId: string): boolean {
  const obj = scene.objects.find((o) => o.id === openingId);
  if (!obj || !isOpeningKind(obj.kind) || scene.walls.length === 0) return false;
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  const near = nearestWallProjection(scene.walls, { x: cx, y: cy }, 8000);
  if (!near) return false;
  const next = buildOpeningOnWall(near.wall, obj.kind, {
    id: obj.id,
    centerT: near.t,
    width: obj.width,
    height: obj.height,
    depth: obj.depth,
    z: obj.z,
    swing: obj.swing,
    name: obj.name,
    sku: obj.sku,
    color: obj.color,
    ...openingFrameOptsFrom(obj),
  });
  const objects = scene.objects.map((o) => (o.id === openingId ? next : o));
  commit({
    ...scene,
    objects,
    selectedId: openingId,
    selectedIds: [openingId],
    activeWallId: near.wall.id,
  });
  return true;
}

/** Assign nearest wallId onto a wall cabinet (soft attach, no reseat). */
export function attachCabinetToNearestWall(cabinetId: string): boolean {
  const obj = scene.objects.find((o) => o.id === cabinetId);
  if (!obj || scene.walls.length === 0) return false;
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  const near = nearestWallProjection(scene.walls, { x: cx, y: cy }, 8000);
  if (!near) return false;
  return updateObjectProps(cabinetId, { wallId: near.wall.id });
}

/** Snap orphan wall-mount install symbol onto nearest wall. */
export function attachInstallToNearestWall(symbolId: string): boolean {
  const list = scene.installSymbols ?? [];
  const sym = list.find((s) => s.id === symbolId);
  if (!sym || scene.walls.length === 0) return false;
  const near = nearestWallProjection(
    scene.walls,
    { x: sym.x, y: sym.y },
    8000,
  );
  if (!near) return false;
  return updateInstallSymbol(symbolId, {
    wallId: near.wall.id,
    wallOffsetMm: near.t,
    faceOffsetMm: Math.abs(near.perp),
    mount: "wall",
  });
}

/**
 * Run Fix for a design-check finding. Returns a short status message.
 * Reuses clash nudge + quote reminder helpers where applicable.
 */
export function fixDesignFinding(finding: DesignCheckFinding): string {
  const action = finding.fixAction ?? "select_only";

  if (action === "nudge_clash" && finding.clashHit) {
    const ok = fixClashByNudge(finding.clashHit);
    runDesignCheck({ includeIgnoredClashes: true });
    return ok
      ? `Nudged clear: ${finding.clashHit.aLabel}`
      : "Could not auto-fix clash";
  }
  if (action === "ignore_clash" && finding.clashKey) {
    ignoreClash(finding.clashKey);
    runDesignCheck({ includeIgnoredClashes: true });
    return "Clash ignored";
  }
  if (action === "generate_worktop") {
    const { added } = autoGenerateWorktopRuns();
    runDesignCheck({ includeIgnoredClashes: true });
    return added
      ? `Auto-generated ${added} worktop run${added === 1 ? "" : "s"}`
      : "No worktop runs added";
  }
  if (action === "generate_plinth") {
    const { added } = addPlinthsUnderBaseCabinets({ asRuns: true });
    runDesignCheck({ includeIgnoredClashes: true });
    return added
      ? `Added ${added} plinth strip${added === 1 ? "" : "s"}`
      : "No plinths added";
  }
  if (action === "generate_cornice") {
    const { added } = addCorniceForWallCabinets({ asRuns: true });
    runDesignCheck({ includeIgnoredClashes: true });
    return added
      ? `Added ${added} cornice run${added === 1 ? "" : "s"}`
      : "No cornice added";
  }
  if (action === "generate_pelmet") {
    const { added } = addLightPelmetsForWallCabinets({ asRuns: true });
    runDesignCheck({ includeIgnoredClashes: true });
    return added
      ? `Added ${added} pelmet run${added === 1 ? "" : "s"}`
      : "No pelmets added";
  }
  if (action === "generate_coverings") {
    const r = autoGenerateCoveringRuns();
    runDesignCheck({ includeIgnoredClashes: true });
    const n = r.plinths + r.skirtings + r.cornices + r.pelmets;
    return n
      ? `Coverings: ${r.plinths} plinth, ${r.skirtings} skirting, ${r.cornices} cornice, ${r.pelmets} pelmet`
      : "No coverings added";
  }
  if (action === "attach_opening_wall" && finding.entityIds[0]) {
    const ok = attachOpeningToNearestWall(finding.entityIds[0]);
    runDesignCheck({ includeIgnoredClashes: true });
    return ok ? "Opening attached to nearest wall" : "No wall nearby for opening";
  }
  if (action === "attach_cabinet_wall" && finding.entityIds[0]) {
    const ok = attachCabinetToNearestWall(finding.entityIds[0]);
    runDesignCheck({ includeIgnoredClashes: true });
    return ok ? "Cabinet wallId set from nearest wall" : "No wall nearby";
  }
  if (action === "attach_install_wall" && finding.entityIds[0]) {
    const ok = attachInstallToNearestWall(finding.entityIds[0]);
    runDesignCheck({ includeIgnoredClashes: true });
    return ok ? "Install symbol attached to nearest wall" : "No wall nearby";
  }
  if (action === "open_materials") {
    selectDesignFinding(finding);
    window.dispatchEvent(new CustomEvent("studiocad:open-materials"));
    return "Open Materials to set room finishes";
  }
  if (action === "open_quote") {
    selectDesignFinding(finding);
    window.dispatchEvent(new CustomEvent("studiocad:open-quote"));
    return "Open Quote to price lines";
  }

  selectDesignFinding(finding);
  return "Selected finding";
}

export function exportLastDesignCheckCsv(): boolean {
  const { findings, ranAt } = getDesignCheckUi();
  if (!findings.length || ranAt == null) return false;
  exportDesignCheckCsv(
    { findings, ranAt, counts: {} as DesignCheckResult["counts"] },
    scene.projectName,
  );
  return true;
}

export { designCheckToastMessage };
export type { DesignCheckFinding, DesignCheckResult };

