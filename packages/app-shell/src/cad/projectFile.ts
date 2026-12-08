import { normalizeDrawingDefaults } from "./drawingDefaults.js";
/**
 * CAD project file format (.studiocad.json / .json).
 *
 * Envelope carries walls, objects, meta (mirrors @studiocad/shared Project),
 * catalog picklist, and lighting preset. Also accepts legacy raw CadScene JSON.
 * Complements .scproj (ProjectWorkspace) used by projectStore / unify path.
 */

import {
  normalizeRoomFinishes,
  normalizeTileArea,
  normalizeWallFeature,
  normalizeFinishRef,
} from "./finishes.js";
import type { LightingPresetId } from "./perspectiveStore.js";
import {
  normalizeViewpointList,
  usePerspectiveStore,
} from "./perspectiveStore.js";
import { normalizeCameraPath } from "./cameraPath.js";
import {
  normalizeCeilingHeightZones,
  normalizeSlopingCeiling,
} from "./slopingCeiling.js";
import type {
  DeliveryChecklistDoc,
  OfferCustomer,
  ProjectAttachmentMeta,
  ProjectNote,
  SurveyMeasuresSnapshot,
  SurveyPhotoStub,
} from "./shellModulesStore.js";
import {
  normalizeDeliveryChecklist,
  normalizeOfferCustomer,
  normalizeProjectNote,
  normalizeSurveyMeasuresSnapshot,
} from "./shellModulesStore.js";
import {
  parseMacrosList,
  type CatalogMacro,
} from "./catalogMacros.js";
import {
  normalizePresentationBranding,
  type PresentationBranding,
} from "./printSheets.js";
import {
  DEFAULT_PLAN_LAYERS,
  INSTALL_DEFAULT_CODE,
  INSTALL_DEFAULT_HEIGHT_MM,
  INSTALL_DEFAULT_MOUNT,
  INSTALL_KIND_LABELS,
  PIPE_DEFAULT_CODE,
  PIPE_DEFAULT_DIAMETER_MM,
  PIPE_MEDIA_LABELS,
  createDefaultPositionNumbers,
  type Annotation,
  type AnnotationKind,
  type AnnotationView,
  type CadScene,
  type CursorInfo,
  type DesignLightingFixtureSnap,
  type DesignLightingProfile,
  type InstallDimAnnotation,
  type InstallMount,
  type InstallReferencePoint,
  type InstallSymbol,
  type InstallSymbolKind,
  type PipeMediaType,
  type PipeRoute,
  type PipeRun,
  type PositionNumberSettings,
  type SceneObject,
  type SceneObjectKind,
  type SectionPlane,
  type Wall,
} from "./sceneTypes.js";
import { ensureSectionSceneFields } from "./sections.js";
import {
  normalizeCadSpacesFields,
  normalizeSpaceBookmarks,
  normalizeSpaceViewBookmarks,
} from "./cadSpaces.js";
import { normalizeCustomLayerPresets } from "./layerPresets.js";
import {
  isBuiltinInstallDimStyleId,
  normalizeInstallDimStylePreset,
  type InstallDimStylePreset,
} from "./installDimStyles.js";
import { normalizeHardwareFittingsOverride } from "./hardwareFittings.js";

const INSTALL_KINDS = new Set<InstallSymbolKind>([
  "socket",
  "switch",
  "water",
  "drain",
  "gas",
  "floorDrain",
  "floorSupply",
  "extract",
  "ceilingOutlet",
  "ceilingVent",
]);

const PIPE_MEDIA = new Set<PipeMediaType>(["water", "gas", "drain"]);
const PIPE_ROUTES = new Set<PipeRoute>(["wall", "floor", "ceiling"]);
const INSTALL_MOUNTS = new Set<InstallMount>(["wall", "floor", "ceiling"]);
const ANNOTATION_KINDS = new Set<AnnotationKind>([
  "text",
  "callout",
  "arrow",
  "pen",
  "measure",
]);
const ANNOTATION_VIEWS = new Set<AnnotationView>(["plan", "elevation"]);

export const STUDIOCAD_PROJECT_KIND = "studiocad-project" as const;
export const STUDIOCAD_PROJECT_SCHEMA_VERSION = 1;
export const STUDIOCAD_PROJECT_EXT = ".studiocad.json";

export const AUTOSAVE_STORAGE_KEY = "studiocad:cad-autosave";
export const RECENT_STORAGE_KEY = "studiocad:cad-recent";
export const FILE_META_STORAGE_KEY = "studiocad:cad-file-meta";
/** ISO timestamp of last clean CadShell open / recovery ack (Wave 11 · Lane 15). */
export const LAST_OPEN_STORAGE_KEY = "studiocad:cad-last-open";

export interface StudioCadProjectMeta {
  /** Mirrors @studiocad/shared Project.id */
  id: string;
  /** Mirrors @studiocad/shared Project.number */
  number: number;
  /** Mirrors @studiocad/shared Project.name */
  name: string;
  description?: string;
  customer?: OfferCustomer;
  savedAt: string;
  app: "studiocad-cad-shell";
  /**
   * Optional presentation / print title-block branding snapshot.
   * Local only — not Flex Cloud brand kit sync.
   */
  branding?: PresentationBranding;
}

export interface CatalogPicklistRow {
  code: string;
  description: string;
  qty: number;
}

/** One named design alternative persisted inside .studiocad.json. */
export interface StudioCadAlternativeSlot {
  id: string;
  name: string;
  scene: CadScene;
  catalogPicklist?: CatalogPicklistRow[];
  lightingPreset?: LightingPresetId;
  /** Optional Offer snapshot (mirrors .scproj workspace.offer). */
  offer?: unknown;
}

export interface StudioCadProjectFile {
  kind: typeof STUDIOCAD_PROJECT_KIND;
  schemaVersion: typeof STUDIOCAD_PROJECT_SCHEMA_VERSION;
  meta: StudioCadProjectMeta;
  /** Active alternative scene (mirrors alternatives[active].scene). */
  scene: CadScene;
  catalogPicklist: CatalogPicklistRow[];
  lightingPreset: LightingPresetId;
  /**
   * Project-scoped My Macros library (place-sets). User macros stay in
   * localStorage; this array round-trips with the .studiocad.json file.
   */
  catalogMacros?: CatalogMacro[];
  /**
   * Attachment metadata only (id refs). Blob bytes live in IndexedDB
   * keyed by attachment id + project id — never embedded here.
   */
  attachments?: ProjectAttachmentMeta[];
  /** Survey photo metadata (id refs into IndexedDB). */
  surveyPhotos?: SurveyPhotoStub[];
  /**
   * Survey measure sequence + checklist (no photo blobs).
   * Applied walls also live in `scene.walls`.
   */
  surveyMeasures?: SurveyMeasuresSnapshot;
  /**
   * Delivery / install checklist (tick state). Local only — not Flex field-service.
   */
  deliveryChecklist?: DeliveryChecklistDoc;
  /** Timestamped project notes / design changelog (local — not Flex audit). */
  projectNotes?: ProjectNote[];
  /** All design alternatives; omitted on legacy single-scene files. */
  alternatives?: StudioCadAlternativeSlot[];
  activeAlternativeId?: string;
  /**
   * Local app prefs snapshot (units / snap / locale / layers / autosave).
   * Mirrors Global settings localStorage — not Flex Cloud org policy.
   */
  appPrefs?: import("./globalSettingsStore.js").GlobalAppPrefs;
}

export interface RecentProjectStub {
  id: string;
  name: string;
  fileName: string;
  savedAt: string;
}

export type ProjectParseResult =
  | { ok: true; value: StudioCadProjectFile; source: "studiocad" | "legacy-scene" }
  | { ok: false; error: string };

const LIGHTING_IDS: ReadonlySet<string> = new Set([
  "day-interior-on",
  "twilight-cloudy",
  "sunrise-sunset",
  "noon-interior-off-cloudy",
  "noon-interior-off",
  "night",
  "custom",
]);

const MAX_RECENT = 8;

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isVec2(v: unknown): boolean {
  return isRecord(v) && typeof v.x === "number" && typeof v.y === "number";
}

function isWall(v: unknown): v is Wall {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    isVec2(v.start) &&
    isVec2(v.end) &&
    typeof v.thickness === "number" &&
    typeof v.height === "number"
  );
}

function isSceneObject(v: unknown): v is SceneObject {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.kind === "string" &&
    typeof v.name === "string" &&
    typeof v.x === "number" &&
    typeof v.y === "number" &&
    typeof v.z === "number" &&
    typeof v.width === "number" &&
    typeof v.depth === "number" &&
    typeof v.height === "number" &&
    typeof v.rotYDeg === "number"
  );
}

/** Sanitize Wave 13 hardware qty overrides on loaded objects (.scproj round-trip). */
function normalizeSceneObjectHardware(obj: SceneObject): SceneObject {
  const hardwareFittings = normalizeHardwareFittingsOverride(
    obj.hardwareFittings,
  );
  if (hardwareFittings) {
    return { ...obj, hardwareFittings };
  }
  if (obj.hardwareFittings != null) {
    const { hardwareFittings: _drop, ...rest } = obj;
    return rest;
  }
  return obj;
}

function normalizeSceneObjects(objects: SceneObject[]): SceneObject[] {
  return objects.map(normalizeSceneObjectHardware);
}

function isAnnotation(v: unknown): v is Annotation {
  if (
    !isRecord(v) ||
    typeof v.id !== "string" ||
    typeof v.text !== "string" ||
    typeof v.x !== "number" ||
    typeof v.y !== "number"
  ) {
    return false;
  }
  if (
    v.kind != null &&
    (typeof v.kind !== "string" ||
      !ANNOTATION_KINDS.has(v.kind as AnnotationKind))
  ) {
    return false;
  }
  if (
    v.view != null &&
    (typeof v.view !== "string" ||
      !ANNOTATION_VIEWS.has(v.view as AnnotationView))
  ) {
    return false;
  }
  if (v.points != null) {
    if (!Array.isArray(v.points)) return false;
    for (const p of v.points) {
      if (
        !isRecord(p) ||
        typeof p.x !== "number" ||
        typeof p.y !== "number"
      ) {
        return false;
      }
    }
  }
  return true;
}

function normalizeAnnotation(raw: Annotation): Annotation {
  const kind =
    raw.kind && ANNOTATION_KINDS.has(raw.kind) ? raw.kind : undefined;
  const view =
    raw.view && ANNOTATION_VIEWS.has(raw.view) ? raw.view : undefined;
  const points =
    Array.isArray(raw.points) && raw.points.length >= 2
      ? raw.points.map((p) => ({
          x: Math.round(Number(p.x) || 0),
          y: Math.round(Number(p.y) || 0),
        }))
      : undefined;
  return {
    id: raw.id,
    kind,
    text: String(raw.text ?? ""),
    x: Math.round(Number(raw.x) || 0),
    y: Math.round(Number(raw.y) || 0),
    x2: typeof raw.x2 === "number" ? Math.round(raw.x2) : undefined,
    y2: typeof raw.y2 === "number" ? Math.round(raw.y2) : undefined,
    points,
    view,
    wallId:
      typeof raw.wallId === "string" || raw.wallId === null
        ? raw.wallId
        : undefined,
    color: typeof raw.color === "string" ? raw.color : undefined,
  };
}

function isInstallSymbol(v: unknown): v is InstallSymbol {
  if (
    !isRecord(v) ||
    typeof v.id !== "string" ||
    typeof v.kind !== "string" ||
    !INSTALL_KINDS.has(v.kind as InstallSymbolKind) ||
    typeof v.x !== "number" ||
    typeof v.y !== "number"
  ) {
    return false;
  }
  return true;
}

function normalizeInstallSymbol(raw: InstallSymbol): InstallSymbol {
  const kind = raw.kind;
  const mountRaw = (raw as InstallSymbol).mount;
  const mount: InstallMount | undefined =
    typeof mountRaw === "string" && INSTALL_MOUNTS.has(mountRaw as InstallMount)
      ? (mountRaw as InstallMount)
      : INSTALL_DEFAULT_MOUNT[kind];
  return {
    id: raw.id,
    kind,
    name:
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name
        : INSTALL_KIND_LABELS[kind],
    x: Number(raw.x) || 0,
    y: Number(raw.y) || 0,
    heightMm:
      typeof raw.heightMm === "number" && Number.isFinite(raw.heightMm)
        ? raw.heightMm
        : INSTALL_DEFAULT_HEIGHT_MM[kind],
    mount,
    wallId:
      typeof raw.wallId === "string" || raw.wallId === null
        ? raw.wallId
        : null,
    wallOffsetMm:
      typeof raw.wallOffsetMm === "number" ? raw.wallOffsetMm : undefined,
    faceOffsetMm:
      typeof raw.faceOffsetMm === "number" ? raw.faceOffsetMm : undefined,
    code:
      typeof raw.code === "string" && raw.code.trim()
        ? raw.code
        : INSTALL_DEFAULT_CODE[kind],
    note: typeof raw.note === "string" ? raw.note : undefined,
  };
}

function isPipeRun(v: unknown): v is PipeRun {
  if (!isRecord(v) || typeof v.id !== "string" || !v.id) return false;
  if (typeof v.media !== "string" || !PIPE_MEDIA.has(v.media as PipeMediaType)) {
    return false;
  }
  if (!Array.isArray(v.points) || v.points.length < 2) return false;
  if (!v.points.every(isVec2)) return false;
  return true;
}

function normalizePipeRun(raw: PipeRun): PipeRun {
  const media = raw.media;
  const route: PipeRoute =
    typeof raw.route === "string" && PIPE_ROUTES.has(raw.route as PipeRoute)
      ? (raw.route as PipeRoute)
      : "floor";
  return {
    id: raw.id,
    name:
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name
        : `${PIPE_MEDIA_LABELS[media]} run`,
    media,
    diameterMm:
      typeof raw.diameterMm === "number" && raw.diameterMm > 0
        ? Math.round(raw.diameterMm)
        : PIPE_DEFAULT_DIAMETER_MM[media],
    points: raw.points.map((p) => ({
      x: Number(p.x) || 0,
      y: Number(p.y) || 0,
    })),
    heightMm:
      typeof raw.heightMm === "number" && Number.isFinite(raw.heightMm)
        ? Math.round(raw.heightMm)
        : route === "ceiling"
          ? 2400
          : route === "wall"
            ? 300
            : 50,
    route,
    code:
      typeof raw.code === "string" && raw.code.trim()
        ? raw.code
        : PIPE_DEFAULT_CODE[media],
    note: typeof raw.note === "string" ? raw.note : undefined,
    fromSymbolId:
      typeof raw.fromSymbolId === "string" || raw.fromSymbolId === null
        ? raw.fromSymbolId
        : null,
    toSymbolId:
      typeof raw.toSymbolId === "string" || raw.toSymbolId === null
        ? raw.toSymbolId
        : null,
  };
}

function isInstallReferencePoint(v: unknown): v is InstallReferencePoint {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    !!v.id &&
    typeof v.name === "string" &&
    typeof v.x === "number" &&
    typeof v.y === "number"
  );
}

function normalizeInstallReferencePoint(
  raw: InstallReferencePoint,
): InstallReferencePoint {
  const name =
    typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "RP";
  return {
    id: raw.id,
    name,
    x: Math.round(Number(raw.x) || 0),
    y: Math.round(Number(raw.y) || 0),
    code:
      typeof raw.code === "string" && raw.code.trim()
        ? raw.code.trim()
        : name,
    note: typeof raw.note === "string" ? raw.note : undefined,
    wallId:
      typeof raw.wallId === "string" || raw.wallId === null
        ? raw.wallId
        : null,
  };
}

const INSTALL_DIM_KINDS = new Set<InstallDimAnnotation["targetKind"]>([
  "symbol",
  "pipe",
  "ref",
  "chain",
]);

function isInstallDimAnnotation(v: unknown): v is InstallDimAnnotation {
  if (!isRecord(v) || typeof v.id !== "string" || !v.id) return false;
  if (typeof v.targetId !== "string") return false;
  if (
    typeof v.targetKind !== "string" ||
    !INSTALL_DIM_KINDS.has(v.targetKind as InstallDimAnnotation["targetKind"])
  ) {
    return false;
  }
  return (
    typeof v.x1 === "number" &&
    typeof v.y1 === "number" &&
    typeof v.x2 === "number" &&
    typeof v.y2 === "number" &&
    typeof v.label === "string"
  );
}

function normalizeInstallDimAnnotation(
  raw: InstallDimAnnotation,
): InstallDimAnnotation {
  return {
    id: raw.id,
    targetId: raw.targetId,
    targetKind: raw.targetKind,
    x1: Math.round(Number(raw.x1) || 0),
    y1: Math.round(Number(raw.y1) || 0),
    x2: Math.round(Number(raw.x2) || 0),
    y2: Math.round(Number(raw.y2) || 0),
    label: String(raw.label ?? ""),
    wallId:
      typeof raw.wallId === "string" || raw.wallId === null
        ? raw.wallId
        : null,
  };
}

function defaultCursor(): CursorInfo {
  return {
    worldX: 0,
    worldY: 0,
    distanceMm: 0,
    angleDeg: 0,
    heightMm: 0,
    wallId: null,
    nextObjectId: null,
  };
}

/** Coerce unknown JSON into a full CadScene (fills fields added by Room/layers work). */
export function normalizeCadScene(raw: unknown): CadScene | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.walls) || !raw.walls.every(isWall)) return null;
  if (!Array.isArray(raw.objects) || !raw.objects.every(isSceneObject)) return null;

  /* Multi-room spaces (optional; legacy single-room omits). */
  const spaceFields = normalizeCadSpacesFields(raw);

  const annotations = Array.isArray(raw.annotations)
    ? raw.annotations.filter(isAnnotation).map(normalizeAnnotation)
    : [];

  const installSymbols = Array.isArray(raw.installSymbols)
    ? raw.installSymbols.filter(isInstallSymbol).map(normalizeInstallSymbol)
    : [];

  const pipeRuns = Array.isArray(raw.pipeRuns)
    ? raw.pipeRuns.filter(isPipeRun).map(normalizePipeRun)
    : [];

  const installReferencePoints = Array.isArray(raw.installReferencePoints)
    ? raw.installReferencePoints
        .filter(isInstallReferencePoint)
        .map(normalizeInstallReferencePoint)
    : [];

  const installDimAnnotations = Array.isArray(raw.installDimAnnotations)
    ? raw.installDimAnnotations
        .filter(isInstallDimAnnotation)
        .map(normalizeInstallDimAnnotation)
    : [];

  const cursor =
    isRecord(raw.cursor) && typeof raw.cursor.worldX === "number"
      ? ({
          worldX: Number(raw.cursor.worldX) || 0,
          worldY: Number(raw.cursor.worldY) || 0,
          distanceMm: Number(raw.cursor.distanceMm) || 0,
          angleDeg: Number(raw.cursor.angleDeg) || 0,
          heightMm: Number(raw.cursor.heightMm) || 0,
          wallId:
            typeof raw.cursor.wallId === "string" || raw.cursor.wallId === null
              ? (raw.cursor.wallId as string | null)
              : null,
          nextObjectId:
            typeof raw.cursor.nextObjectId === "string" ||
            raw.cursor.nextObjectId === null
              ? (raw.cursor.nextObjectId as string | null)
              : null,
        } satisfies CursorInfo)
      : defaultCursor();

  const selectedId =
    typeof raw.selectedId === "string" || raw.selectedId === null
      ? (raw.selectedId as string | null)
      : null;

  const selectedIds = Array.isArray(raw.selectedIds)
    ? raw.selectedIds.filter((id): id is string => typeof id === "string")
    : selectedId
      ? [selectedId]
      : [];

  const layers = {
    ...DEFAULT_PLAN_LAYERS,
    ...(isRecord(raw.layers) ? (raw.layers as CadScene["layers"]) : {}),
  };

  const walls = (raw.walls as Wall[]).map((w) => {
    const finish = normalizeFinishRef(
      isRecord(w) ? (w as unknown as Record<string, unknown>).finish : undefined,
    );
    return finish ? { ...w, finish } : { ...w };
  });

  const tileAreas = Array.isArray(raw.tileAreas)
    ? raw.tileAreas
        .map(normalizeTileArea)
        .filter((t): t is NonNullable<typeof t> => t != null)
    : [];

  const wallFeatures = Array.isArray(raw.wallFeatures)
    ? raw.wallFeatures
        .map(normalizeWallFeature)
        .filter((f): f is NonNullable<typeof f> => f != null)
    : [];

  const slopingCeiling = normalizeSlopingCeiling(raw.slopingCeiling);
  const ceilingHeightZones = normalizeCeilingHeightZones(
    raw.ceilingHeightZones,
  );
  const viewpoints = normalizeViewpointList(raw.viewpoints);
  const activeViewpointIdRaw =
    typeof raw.activeViewpointId === "string" || raw.activeViewpointId === null
      ? (raw.activeViewpointId as string | null)
      : null;
  const activeViewpointId =
    activeViewpointIdRaw &&
    viewpoints.some((v) => v.id === activeViewpointIdRaw)
      ? activeViewpointIdRaw
      : (viewpoints[0]?.id ?? null);
  const cameraPath =
    raw.cameraPath === null || raw.cameraPath === undefined
      ? null
      : normalizeCameraPath(raw.cameraPath);

  const sectionPlanes = Array.isArray(raw.sectionPlanes)
    ? raw.sectionPlanes
        .map(normalizeSectionPlane)
        .filter((p): p is SectionPlane => p != null)
    : [];
  const activeSectionIdRaw =
    typeof raw.activeSectionId === "string" || raw.activeSectionId === null
      ? (raw.activeSectionId as string | null)
      : null;
  const activeSectionId =
    activeSectionIdRaw &&
    sectionPlanes.some((p) => p.id === activeSectionIdRaw)
      ? activeSectionIdRaw
      : (sectionPlanes[0]?.id ?? null);

  return ensureSectionSceneFields({
    drawingDefaults: normalizeDrawingDefaults(raw.drawingDefaults),
    projectName:
      typeof raw.projectName === "string" && raw.projectName.trim()
        ? raw.projectName
        : "Untitled project",
    roomName:
      typeof raw.roomName === "string" && raw.roomName.trim()
        ? raw.roomName
        : "Room 1",
    selectedId,
    selectedIds,
    activeWallId:
      typeof raw.activeWallId === "string" || raw.activeWallId === null
        ? (raw.activeWallId as string | null)
        : null,
    walls,
    objects: normalizeSceneObjects(raw.objects as SceneObject[]),
    annotations,
    installSymbols,
    pipeRuns,
    installReferencePoints,
    installDimAnnotations,
    roomFinishes: normalizeRoomFinishes(raw.roomFinishes),
    tileAreas,
    wallFeatures,
    slopingCeiling,
    ceilingHeightZones,
    viewpoints,
    activeViewpointId,
    cameraPath,
    sectionPlanes,
    activeSectionId,
    positionNumbers: normalizePositionNumbers(raw.positionNumbers),
    cursor,
    roomHeightMm:
      typeof raw.roomHeightMm === "number" && raw.roomHeightMm > 0
        ? raw.roomHeightMm
        : 2500,
    snapEnabled: typeof raw.snapEnabled === "boolean" ? raw.snapEnabled : true,
    snapMm: typeof raw.snapMm === "number" && raw.snapMm > 0 ? raw.snapMm : 50,
    layers: {
      ...layers,
      floorCeiling: layers.floorCeiling !== false,
      ceilingZones: layers.ceilingZones !== false,
      sections: layers.sections !== false,
      positionNumbers: layers.positionNumbers !== false,
      swings: layers.swings !== false,
      clearances: layers.clearances !== false,
    },
    activeLayerPresetId:
      typeof raw.activeLayerPresetId === "string" ||
      raw.activeLayerPresetId === null
        ? (raw.activeLayerPresetId as string | null)
        : null,
    customLayerPresets: normalizeCustomLayerPresets(raw.customLayerPresets),
    activeInstallDimStyleId: normalizeActiveInstallDimStyleId(
      raw.activeInstallDimStyleId,
    ),
    installDimStyleLibrary: normalizeInstallDimStyleLibrary(
      raw.installDimStyleLibrary,
    ),
    lightingProfiles: normalizeLightingProfiles(raw.lightingProfiles),
    activeLightingProfileId: normalizeActiveLightingProfileId(
      raw.activeLightingProfileId,
      normalizeLightingProfiles(raw.lightingProfiles),
    ),
    spaceBookmarks: normalizeSpaceBookmarks(raw.spaceBookmarks),
    spaceViewBookmarks: normalizeSpaceViewBookmarks(raw.spaceViewBookmarks),
    ...spaceFields,
    ignoredClashKeys: normalizeIgnoredClashKeysField(raw.ignoredClashKeys),
    aisleClearanceMm: normalizeAisleClearanceMmField(raw.aisleClearanceMm),
    lastDesignCheckAt: normalizeLastDesignCheckAt(raw.lastDesignCheckAt),
    planUnderlay: normalizePlanImageUnderlay(raw.planUnderlay),
  });
}

function normalizeAisleClearanceMmField(raw: unknown): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return undefined;
  }
  return Math.max(100, Math.min(3000, Math.round(raw)));
}

function normalizePlanImageUnderlay(
  raw: unknown,
): import("./sceneTypes.js").PlanImageUnderlay | null {
  if (raw == null) return null;
  if (typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.dataUrl !== "string" || !o.dataUrl.startsWith("data:image/")) {
    return null;
  }
  const opacity =
    typeof o.opacity === "number" && Number.isFinite(o.opacity)
      ? Math.min(1, Math.max(0.05, o.opacity))
      : 0.45;
  const x = typeof o.x === "number" && Number.isFinite(o.x) ? o.x : 0;
  const y = typeof o.y === "number" && Number.isFinite(o.y) ? o.y : 0;
  const widthMm =
    typeof o.widthMm === "number" && o.widthMm > 10 ? o.widthMm : 4000;
  const heightMm =
    typeof o.heightMm === "number" && o.heightMm > 10 ? o.heightMm : 3000;
  const naturalWidthPx =
    typeof o.naturalWidthPx === "number" &&
    Number.isFinite(o.naturalWidthPx) &&
    o.naturalWidthPx > 0
      ? Math.round(o.naturalWidthPx)
      : undefined;
  const naturalHeightPx =
    typeof o.naturalHeightPx === "number" &&
    Number.isFinite(o.naturalHeightPx) &&
    o.naturalHeightPx > 0
      ? Math.round(o.naturalHeightPx)
      : undefined;
  let mmPerPx =
    typeof o.mmPerPx === "number" &&
    Number.isFinite(o.mmPerPx) &&
    o.mmPerPx > 0
      ? o.mmPerPx
      : undefined;
  if (mmPerPx == null && naturalWidthPx) {
    mmPerPx = widthMm / naturalWidthPx;
  }
  return {
    dataUrl: o.dataUrl,
    ...(typeof o.fileName === "string" ? { fileName: o.fileName } : {}),
    opacity,
    x,
    y,
    widthMm,
    heightMm,
    visible: o.visible !== false,
    locked: o.locked === true,
    ...(naturalWidthPx != null ? { naturalWidthPx } : {}),
    ...(naturalHeightPx != null ? { naturalHeightPx } : {}),
    ...(mmPerPx != null ? { mmPerPx } : {}),
  };
}

function normalizeLastDesignCheckAt(raw: unknown): number | null | undefined {
  if (raw == null) return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  return null;
}

function normalizeIgnoredClashKeysField(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== "string") continue;
    const t = v.trim();
    if (!t || !t.includes("|") || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

function normalizeLightingProfiles(raw: unknown): DesignLightingProfile[] {
  if (!Array.isArray(raw)) return [];
  const out: DesignLightingProfile[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || !item.id) continue;
    if (typeof item.name !== "string") continue;
    const fixtures: DesignLightingFixtureSnap[] = [];
    if (Array.isArray(item.fixtures)) {
      for (const f of item.fixtures) {
        if (!isRecord(f)) continue;
        if (typeof f.objectId !== "string" || !f.objectId) continue;
        if (typeof f.kind !== "string") continue;
        fixtures.push({
          objectId: f.objectId,
          kind: f.kind as SceneObjectKind,
          lightEnabled: f.lightEnabled !== false,
          lightIntensity:
            typeof f.lightIntensity === "number" ? f.lightIntensity : 1,
          lightColor:
            typeof f.lightColor === "string" ? f.lightColor : "#fff2df",
          lightColorTemp:
            typeof f.lightColorTemp === "number"
              ? f.lightColorTemp
              : undefined,
          parentId:
            typeof f.parentId === "string" ? f.parentId : undefined,
        });
      }
    }
    out.push({
      id: item.id,
      name: item.name.trim() || "Lighting profile",
      fixtures,
      savedAt: typeof item.savedAt === "string" ? item.savedAt : undefined,
    });
  }
  return out;
}

function normalizeActiveLightingProfileId(
  raw: unknown,
  profiles: DesignLightingProfile[],
): string | null {
  if (typeof raw !== "string" || !raw) return null;
  return profiles.some((p) => p.id === raw) ? raw : null;
}

function normalizeActiveInstallDimStyleId(raw: unknown): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string" || !raw.trim()) return "standard";
  return raw.trim();
}

function normalizeInstallDimStyleLibrary(raw: unknown): InstallDimStylePreset[] {
  if (!Array.isArray(raw)) return [];
  const out: InstallDimStylePreset[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const p = normalizeInstallDimStylePreset(item);
    if (!p || isBuiltinInstallDimStyleId(p.id) || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

function normalizeSectionPlane(raw: unknown): SectionPlane | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id) return null;
  if (!isRecord(raw.a) || !isRecord(raw.b)) return null;
  if (typeof raw.a.x !== "number" || typeof raw.a.y !== "number") return null;
  if (typeof raw.b.x !== "number" || typeof raw.b.y !== "number") return null;
  const lookSign = raw.lookSign === -1 ? -1 : 1;
  const depthMm =
    typeof raw.depthMm === "number" && raw.depthMm > 0 ? raw.depthMm : 600;
  return {
    id: raw.id,
    name:
      typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "A",
    a: { x: raw.a.x, y: raw.a.y },
    b: { x: raw.b.x, y: raw.b.y },
    lookSign,
    depthMm,
  };
}

function normalizePositionNumbers(raw: unknown): PositionNumberSettings {
  const base = createDefaultPositionNumbers();
  if (!isRecord(raw)) return base;
  const assignments: Record<string, number> = {};
  if (isRecord(raw.assignments)) {
    for (const [k, v] of Object.entries(raw.assignments)) {
      if (typeof v === "number" && v > 0) assignments[k] = Math.round(v);
    }
  }
  return {
    visible: raw.visible !== false,
    showOnElevations: raw.showOnElevations !== false,
    assignments,
  };
}

export function buildCatalogPicklist(objects: SceneObject[]): CatalogPicklistRow[] {
  const map = new Map<string, CatalogPicklistRow>();
  for (const o of objects) {
    const code = o.sku ?? o.id;
    const prev = map.get(code);
    if (prev) {
      prev.qty += 1;
    } else {
      map.set(code, {
        code,
        description: o.description ?? o.name,
        qty: 1,
      });
    }
  }
  return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export function currentLightingPreset(): LightingPresetId {
  try {
    return usePerspectiveStore.getState().lightingPreset ?? "day-interior-on";
  } catch {
    return "day-interior-on";
  }
}

export function applyLightingPreset(id: LightingPresetId) {
  if (!LIGHTING_IDS.has(id)) return;
  try {
    usePerspectiveStore.getState().setLightingPreset(id);
  } catch {
    /* SSR / store not ready */
  }
}

/** Hydrate Perspective store bookmarks from a CadScene / project load. */
export function applyViewpointsFromScene(scene: CadScene) {
  try {
    usePerspectiveStore
      .getState()
      .hydrateViewpointsFromScene(
        scene.viewpoints ?? [],
        scene.activeViewpointId ?? null,
      );
  } catch {
    /* SSR / store not ready */
  }
}

/** Push live Perspective bookmarks into a CadScene clone before serialize. */
export function mergeLiveViewpointsIntoScene(scene: CadScene): CadScene {
  try {
    const persp = usePerspectiveStore.getState();
    return {
      ...scene,
      viewpoints: structuredClone(persp.viewpoints),
      activeViewpointId: persp.activeViewpointId,
    };
  } catch {
    return scene;
  }
}

export function buildStudioCadProjectFile(args: {
  scene: CadScene;
  meta?: Partial<StudioCadProjectMeta> & { id?: string; number?: number };
  lightingPreset?: LightingPresetId;
  catalogMacros?: CatalogMacro[];
  attachments?: ProjectAttachmentMeta[];
  surveyPhotos?: SurveyPhotoStub[];
  surveyMeasures?: SurveyMeasuresSnapshot | null;
  deliveryChecklist?: DeliveryChecklistDoc | null;
  projectNotes?: ProjectNote[];
  alternatives?: StudioCadAlternativeSlot[];
  activeAlternativeId?: string;
  appPrefs?: import("./globalSettingsStore.js").GlobalAppPrefs;
}): StudioCadProjectFile {
  const scene = structuredClone(args.scene);
  const lighting = args.lightingPreset ?? currentLightingPreset();
  const meta: StudioCadProjectMeta = {
    id: args.meta?.id ?? newId(),
    number: args.meta?.number ?? Math.floor(Date.now() / 1000) % 10_000_000,
    name: args.meta?.name ?? scene.projectName,
    description: args.meta?.description ?? "",
    customer: normalizeOfferCustomer(args.meta?.customer) ?? undefined,
    savedAt: new Date().toISOString(),
    app: "studiocad-cad-shell",
    ...(args.meta?.branding
      ? { branding: structuredClone(args.meta.branding) }
      : {}),
  };
  const alternatives =
    args.alternatives && args.alternatives.length > 0
      ? args.alternatives.map((slot) => ({
          id: slot.id,
          name: slot.name.trim() || slot.id,
          scene: structuredClone(slot.scene),
          catalogPicklist:
            slot.catalogPicklist ?? buildCatalogPicklist(slot.scene.objects),
          lightingPreset: slot.lightingPreset ?? lighting,
          offer: slot.offer,
        }))
      : [
          {
            id: args.activeAlternativeId ?? "alt-1",
            name: "Design 1",
            scene: structuredClone(scene),
            catalogPicklist: buildCatalogPicklist(scene.objects),
            lightingPreset: lighting,
          },
        ];
  const activeAlternativeId =
    (args.activeAlternativeId &&
      alternatives.some((a) => a.id === args.activeAlternativeId) &&
      args.activeAlternativeId) ||
    alternatives[0]!.id;
  const activeScene =
    alternatives.find((a) => a.id === activeAlternativeId)?.scene ?? scene;
  const catalogMacros = args.catalogMacros
    ? parseMacrosList(args.catalogMacros).map((m) => ({
        ...m,
        scope: "project" as const,
      }))
    : undefined;
  return {
    kind: STUDIOCAD_PROJECT_KIND,
    schemaVersion: STUDIOCAD_PROJECT_SCHEMA_VERSION,
    meta,
    scene: structuredClone(activeScene),
    catalogPicklist: buildCatalogPicklist(activeScene.objects),
    lightingPreset: lighting,
    ...(catalogMacros && catalogMacros.length
      ? { catalogMacros: structuredClone(catalogMacros) }
      : {}),
    attachments: structuredClone(args.attachments ?? []),
    surveyPhotos: structuredClone(args.surveyPhotos ?? []),
    surveyMeasures: args.surveyMeasures
      ? structuredClone(args.surveyMeasures)
      : undefined,
    deliveryChecklist: args.deliveryChecklist
      ? structuredClone(args.deliveryChecklist)
      : undefined,
    projectNotes: structuredClone(args.projectNotes ?? []),
    alternatives,
    activeAlternativeId,
    ...(args.appPrefs ? { appPrefs: { ...args.appPrefs } } : {}),
  };
}

export function serializeStudioCadProjectFile(doc: StudioCadProjectFile): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export function parseStudioCadProjectFile(text: string): ProjectParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "Invalid JSON" };
  }
  if (!isRecord(parsed)) {
    return { ok: false, error: "Project root must be an object" };
  }

  if (parsed.kind === STUDIOCAD_PROJECT_KIND) {
    const version = parsed.schemaVersion;
    if (version !== STUDIOCAD_PROJECT_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Unsupported schemaVersion: ${String(version)}`,
      };
    }
    const scene = normalizeCadScene(parsed.scene);
    if (!scene) {
      return { ok: false, error: "Invalid scene (walls/objects)" };
    }
    const metaRaw = isRecord(parsed.meta) ? parsed.meta : {};
    const lighting =
      typeof parsed.lightingPreset === "string" &&
      LIGHTING_IDS.has(parsed.lightingPreset)
        ? (parsed.lightingPreset as LightingPresetId)
        : "day-interior-on";
    const picklist = Array.isArray(parsed.catalogPicklist)
      ? (parsed.catalogPicklist as CatalogPicklistRow[]).filter(
          (r) =>
            isRecord(r) &&
            typeof r.code === "string" &&
            typeof r.description === "string" &&
            typeof r.qty === "number",
        )
      : buildCatalogPicklist(scene.objects);

    const alternatives: StudioCadAlternativeSlot[] = [];
    if (Array.isArray(parsed.alternatives)) {
      for (const raw of parsed.alternatives) {
        if (!isRecord(raw) || typeof raw.id !== "string" || !raw.id) continue;
        const altScene = normalizeCadScene(raw.scene);
        if (!altScene) continue;
        alternatives.push({
          id: raw.id,
          name:
            typeof raw.name === "string" && raw.name.trim()
              ? raw.name.trim()
              : raw.id,
          scene: altScene,
          catalogPicklist: Array.isArray(raw.catalogPicklist)
            ? (raw.catalogPicklist as CatalogPicklistRow[])
            : buildCatalogPicklist(altScene.objects),
          lightingPreset:
            typeof raw.lightingPreset === "string" &&
            LIGHTING_IDS.has(raw.lightingPreset)
              ? (raw.lightingPreset as LightingPresetId)
              : lighting,
          offer: raw.offer,
        });
      }
    }
    if (alternatives.length === 0) {
      alternatives.push({
        id:
          typeof parsed.activeAlternativeId === "string" &&
          parsed.activeAlternativeId
            ? parsed.activeAlternativeId
            : "alt-1",
        name: "Design 1",
        scene,
        catalogPicklist: picklist,
        lightingPreset: lighting,
      });
    }
    const activeAlternativeId =
      typeof parsed.activeAlternativeId === "string" &&
      alternatives.some((a) => a.id === parsed.activeAlternativeId)
        ? parsed.activeAlternativeId
        : alternatives[0]!.id;
    const activeScene =
      alternatives.find((a) => a.id === activeAlternativeId)?.scene ?? scene;

    const catalogMacros = parseMacrosList(parsed.catalogMacros).map((m) => ({
      ...m,
      scope: "project" as const,
    }));

    return {
      ok: true,
      source: "studiocad",
      value: {
        kind: STUDIOCAD_PROJECT_KIND,
        schemaVersion: STUDIOCAD_PROJECT_SCHEMA_VERSION,
        meta: {
          id: typeof metaRaw.id === "string" ? metaRaw.id : newId(),
          number: typeof metaRaw.number === "number" ? metaRaw.number : 0,
          name:
            typeof metaRaw.name === "string" && metaRaw.name.trim()
              ? metaRaw.name
              : activeScene.projectName,
          description:
            typeof metaRaw.description === "string" ? metaRaw.description : "",
          customer: normalizeOfferCustomer(metaRaw.customer) ?? undefined,
          savedAt:
            typeof metaRaw.savedAt === "string"
              ? metaRaw.savedAt
              : new Date().toISOString(),
          app: "studiocad-cad-shell",
          ...(metaRaw.branding != null
            ? { branding: normalizePresentationBranding(metaRaw.branding) }
            : {}),
        },
        scene: activeScene,
        catalogPicklist: buildCatalogPicklist(activeScene.objects),
        lightingPreset: lighting,
        ...(catalogMacros.length ? { catalogMacros } : {}),
        attachments: Array.isArray(parsed.attachments)
          ? (parsed.attachments as ProjectAttachmentMeta[])
          : [],
        surveyPhotos: Array.isArray(parsed.surveyPhotos)
          ? (parsed.surveyPhotos as SurveyPhotoStub[])
          : [],
        surveyMeasures:
          normalizeSurveyMeasuresSnapshot(parsed.surveyMeasures) ?? undefined,
        deliveryChecklist:
          normalizeDeliveryChecklist(parsed.deliveryChecklist) ?? undefined,
        projectNotes: Array.isArray(parsed.projectNotes)
          ? (parsed.projectNotes as unknown[])
              .map(normalizeProjectNote)
              .filter((x): x is ProjectNote => x != null)
          : [],
        alternatives,
        activeAlternativeId,
        ...(isRecord(parsed.appPrefs)
          ? {
              appPrefs: parsed.appPrefs as import("./globalSettingsStore.js").GlobalAppPrefs,
            }
          : {}),
      },
    };
  }

  /* Legacy toolbar dump: raw CadScene */
  const legacy = normalizeCadScene(parsed);
  if (legacy) {
    return {
      ok: true,
      source: "legacy-scene",
      value: buildStudioCadProjectFile({
        scene: legacy,
        meta: {
          name: legacy.projectName,
          description: "Imported legacy CadScene JSON",
        },
      }),
    };
  }

  return {
    ok: false,
    error: "Unrecognized project file (expected studiocad-project or CadScene)",
  };
}

export function makeStudioCadDownloadName(projectName: string): string {
  const cleaned = projectName
    .replace(/[^\w\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return `${cleaned || "project"}${STUDIOCAD_PROJECT_EXT}`;
}

export function downloadTextFile(text: string, fileName: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function writeAutosaveDocument(doc: StudioCadProjectFile) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      AUTOSAVE_STORAGE_KEY,
      serializeStudioCadProjectFile(doc),
    );
  } catch {
    /* quota / private mode */
  }
}

export function readAutosaveDocument(): ProjectParseResult | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    return parseStudioCadProjectFile(raw);
  } catch {
    return null;
  }
}

/** Last clean session open / recovery dismiss-or-restore ack. */
export function readLastOpenAt(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_OPEN_STORAGE_KEY);
    if (!raw) return null;
    const t = Date.parse(raw);
    return Number.isFinite(t) ? new Date(t).toISOString() : null;
  } catch {
    return null;
  }
}

export function writeLastOpenAt(iso?: string) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      LAST_OPEN_STORAGE_KEY,
      iso ?? new Date().toISOString(),
    );
  } catch {
    /* ignore */
  }
}

export function getRecentProjects(): RecentProjectStub[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as RecentProjectStub[];
    return Array.isArray(list) ? list.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function pushRecentProject(entry: RecentProjectStub) {
  if (typeof localStorage === "undefined") return;
  try {
    const prev = getRecentProjects().filter((r) => r.id !== entry.id);
    const next = [entry, ...prev].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function persistDownloadName(fileName: string | null) {
  if (typeof localStorage === "undefined") return;
  try {
    const prev = localStorage.getItem(FILE_META_STORAGE_KEY);
    const parsed = prev ? (JSON.parse(prev) as Record<string, unknown>) : {};
    localStorage.setItem(
      FILE_META_STORAGE_KEY,
      JSON.stringify({ ...parsed, lastDownloadName: fileName }),
    );
  } catch {
    /* ignore */
  }
}

export function readPersistedDownloadName(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(FILE_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lastDownloadName?: unknown };
    return typeof parsed.lastDownloadName === "string"
      ? parsed.lastDownloadName
      : null;
  } catch {
    return null;
  }
}

/** Deep-clone a design alternative with fresh id (scene + offer). */
export function cloneAlternativeSlot(
  slot: StudioCadAlternativeSlot,
  options?: { name?: string; id?: string },
): StudioCadAlternativeSlot {
  const id = options?.id ?? newId();
  const name =
    options?.name?.trim() ||
    (slot.name.endsWith(" (copy)") ? slot.name : `${slot.name} (copy)`);
  return {
    id,
    name,
    scene: structuredClone(slot.scene),
    catalogPicklist: slot.catalogPicklist
      ? structuredClone(slot.catalogPicklist)
      : buildCatalogPicklist(slot.scene.objects),
    lightingPreset: slot.lightingPreset,
    offer: slot.offer != null ? structuredClone(slot.offer) : undefined,
  };
}

/**
 * Deep-clone an entire StudioCad project document (all alternatives + offer
 * snapshots) with new project / alternative ids — local copy, not Flex Cloud.
 */
export function cloneStudioCadProjectDocument(
  doc: StudioCadProjectFile,
  options?: { nameSuffix?: string; name?: string },
): StudioCadProjectFile {
  const suffix = options?.nameSuffix ?? " (copy)";
  const baseName =
    options?.name?.trim() ||
    (doc.meta.name.endsWith(suffix.trim())
      ? doc.meta.name
      : `${doc.meta.name}${suffix}`);
  const slots = (doc.alternatives ?? []).map((slot) =>
    cloneAlternativeSlot(slot, {
      name: slot.name,
      id: newId(),
    }),
  );
  const active =
    slots.find((s) => s.name === doc.alternatives?.find(
      (a) => a.id === doc.activeAlternativeId,
    )?.name)?.id ?? slots[0]?.id;
  /* Remap active by index when names collide after clone. */
  const srcAlts = doc.alternatives ?? [];
  const srcIdx = srcAlts.findIndex((a) => a.id === doc.activeAlternativeId);
  const activeAlternativeId =
    (srcIdx >= 0 && slots[srcIdx]?.id) || active || slots[0]?.id || "alt-1";

  return buildStudioCadProjectFile({
    scene: structuredClone(
      slots.find((s) => s.id === activeAlternativeId)?.scene ?? doc.scene,
    ),
    meta: {
      id: newId(),
      number: Math.floor(Date.now() / 1000) % 10_000_000,
      name: baseName,
      description: doc.meta.description
        ? `${doc.meta.description}${suffix}`
        : baseName,
    },
    lightingPreset: doc.lightingPreset,
    catalogMacros: doc.catalogMacros
      ? structuredClone(doc.catalogMacros)
      : undefined,
    attachments: structuredClone(doc.attachments ?? []),
    surveyPhotos: structuredClone(doc.surveyPhotos ?? []),
    surveyMeasures: doc.surveyMeasures
      ? structuredClone(doc.surveyMeasures)
      : undefined,
    deliveryChecklist: doc.deliveryChecklist
      ? structuredClone(doc.deliveryChecklist)
      : undefined,
    projectNotes: structuredClone(doc.projectNotes ?? []),
    alternatives: slots.map((s) => ({
      ...s,
      scene: {
        ...s.scene,
        projectName: baseName,
      },
    })),
    activeAlternativeId,
  });
}

/** Append a cloned design slot into a target project document. */
export function appendAlternativeToProjectDocument(
  target: StudioCadProjectFile,
  slot: StudioCadAlternativeSlot,
  options?: { name?: string },
): StudioCadProjectFile {
  const cloned = cloneAlternativeSlot(slot, { name: options?.name });
  cloned.scene = {
    ...cloned.scene,
    projectName: target.meta.name || cloned.scene.projectName,
  };
  const alternatives = [
    ...(target.alternatives && target.alternatives.length > 0
      ? target.alternatives
      : [
          {
            id: target.activeAlternativeId ?? "alt-1",
            name: "Design 1",
            scene: structuredClone(target.scene),
            catalogPicklist: target.catalogPicklist,
            lightingPreset: target.lightingPreset,
          } satisfies StudioCadAlternativeSlot,
        ]),
    cloned,
  ];
  return {
    ...target,
    alternatives,
    meta: {
      ...target.meta,
      savedAt: new Date().toISOString(),
    },
  };
}

export function removeRecentProject(projectId: string): RecentProjectStub | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const prev = getRecentProjects();
    const removed = prev.find((r) => r.id === projectId) ?? null;
    const next = prev.filter((r) => r.id !== projectId);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    return removed;
  } catch {
    return null;
  }
}
