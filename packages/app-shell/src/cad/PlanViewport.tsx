import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { hatchForFinish, hatchPatternId } from "@studiocad/drawing";
import { roomBounds } from "./demoKitchen.js";
import { isLightFixtureKind, resolveLightColor } from "./lighting.js";
import {
  buildDimensionChains,
  getSceneInstallDimStyle,
} from "./dimensions.js";
import {
  applyInstallDimStyleOffset,
  installDimArrowPoints,
  installDimTickSegment,
  type InstallDimStyle,
} from "./installDimStyles.js";
import {
  formatLengthFromSettings,
  useGlobalSettingsStore,
} from "./globalSettingsStore.js";
import {
  PRINT_SCALE_CHROME_HONESTY,
  buildScaleBarModel,
  preferredBarLengthFromSpanMm,
} from "./printScaleChrome.js";
import {
  drawPipeModeLabel,
  EDIT_MODE_LABELS,
  isWhiteboardMode,
  roomObjectPlaceModeLabel,
  tileDrawModeLabel,
  useEditStore,
} from "./editStore.js";
import {
  cornerPlaceGhostOutline,
  islandPlaceGhostOutline,
  isCabinetLikeForRun,
  isCornerCabinetLike,
  isFreestandingForIslandRun,
  runFrontGuidePolyline,
} from "./cabinetRunTools.js";
import {
  coveringPlanLabel,
  isCoveringKind,
  isCoveringRun,
  wallFeatureDrawSpans,
  wallFeaturePlanQuad,
} from "./covering.js";
import {
  createDefaultRoomFinishes,
  finishColor,
  floorTilePlanPolygon,
  isFloorTile,
  polygonPointsAttr,
  tileAreaPlanQuad,
  wallFinish,
} from "./finishes.js";
import { wallPlanSolidSegments } from "./openings.js";
import {
  FURNITURE_CLEARANCE_HONESTY,
  furnitureClearanceBand,
} from "./furnitureClearance.js";
import {
  FALSE_WALLS_HONESTY,
  falseWallDepthPreviewPointsAttr,
  isFalseWall,
} from "./falseWalls.js";
import {
  PLAN_SWING_ARCS_HONESTY,
  planSwingArcForObject,
} from "./planSwingArcs.js";
import {
  distPointToPolyline,
  installGlyphLetter,
  pipeLengthMm,
  pipeMediaStroke,
  referencePointLeader,
  resolveInstallMount,
  resolveInstallWorldPos,
  snapPointToInstall,
} from "./install.js";
import {
  addArrowAnnotation,
  addCalloutAnnotation,
  addCeilingHeightZoneFromRect,
  addFloorCeilingObjectAt,
  addFreeDrawFloorTilePoly,
  addFreeDrawFloorTileRect,
  addCameraPathPointAt,
  addInstallReferencePointAt,
  addInstallSymbolAt,
  addMeasureAnnotation,
  addPenAnnotation,
  addPipeRun,
  addRectangularRoom,
  addSectionPlane,
  addTextAnnotation,
  addFalseWall,
  addWall,
  addWorktopFromRect,
  beginCeilingZoneDrag,
  beginObjectDrag,
  beginPlanUnderlayPan,
  beginWallEndpointDrag,
  calibratePlanImageUnderlayFromSegment,
  cancelCeilingZoneDrag,
  cancelObjectDrag,
  cancelPlanUnderlayPan,
  cancelWallEndpointDrag,
  commitCeilingZoneDrag,
  commitObjectDrag,
  commitPlanUnderlayPan,
  commitWallEndpointDrag,
  getCadScene,
  hitTestAnnotation,
  isIdSelected,
  isObjectLayerVisible,
  isPlanUnderlayPanActive,
  isWallEndpointDragActive,
  patchCeilingHeightZoneLive,
  patchObjectLive,
  patchObjectsLivePositions,
  patchPlanUnderlayOffsetLive,
  patchWallEndpointLive,
  planUnderlayWorldOrigin,
  placeCornerCabinetAt,
  placeDecorAt,
  placeIslandRunAt,
  resolveSceneAisleClearanceMm,
  setActiveSectionId,
  setSelectedId,
  setSelectedIds,
  splitWall,
  updateCursor,
  useCadScene,
} from "./sceneStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  objectCenterPlan,
  resolvePositionNumber,
  sectionMarkGeometry,
} from "./sections.js";
import type {
  Annotation,
  CeilingHeightZone,
  InstallSymbol,
  PipeRun,
  SceneObject,
  Vec2,
  Wall,
} from "./sceneTypes.js";
import {
  annotationDisplayText,
  INSTALL_KIND_LABELS,
  resolveAnnotationKind,
  resolveAnnotationView,
} from "./sceneTypes.js";
import {
  ceilingHeightZoneAt,
  ceilingZonePlanCue,
  planPitchAnnotation,
} from "./slopingCeiling.js";
import type { WallEnd } from "./wallEdit.js";
import {
  cutoutPlanCue,
  dovetailMarkPolyline,
  edgeProfileCueEdges,
  edgeProfilePlanCue,
  objectPlanAabb,
  sideboardPlanFootprint,
  waterfallPlanFootprint,
  worktopEdgeSegment,
} from "./worktop.js";
import {
  clashEntityIds,
  softLiveClashEntityIds,
  useClashUi,
} from "./clash.js";
import { getRoomBoundary } from "./roomBoundary.js";
import { findWorktopLayoutClashes } from "./worktopLayout.js";
import { useWorkflow } from "./workflow.js";

/** World padding (mm) around room for fit / dimension clearance. */
const WORLD_PAD = 450;
const MIN_SCALE = 0.03;
const MAX_SCALE = 1.5;
/** Target on-screen label size (px) — inverse-scaled into world units. */
const LABEL_PX = 12;
const DIM_LABEL_PX = 11;
const ANN_LABEL_PX = 13;

type PlanView = { scale: number; panX: number; panY: number };

/** Arrowhead polygon pointing toward (x2,y2) from (x1,y1). */
function arrowHeadPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  size: number,
): string {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const a1 = ang + Math.PI * 0.82;
  const a2 = ang - Math.PI * 0.82;
  const p1x = x2 + Math.cos(a1) * size;
  const p1y = y2 + Math.sin(a1) * size;
  const p2x = x2 + Math.cos(a2) * size;
  const p2y = y2 + Math.sin(a2) * size;
  return `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`;
}

/** Install dim / leader terminators from active style (Wave 13 · W13-C). */
function InstallDimTerminators({
  x1,
  y1,
  x2,
  y2,
  style,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  style: InstallDimStyle;
}) {
  if (style.arrowStyle === "none") return null;
  const stroke = style.stroke;
  const sw = style.strokeWidth;
  if (style.arrowStyle === "filled" || style.arrowStyle === "open") {
    return (
      <>
        {[
          [x2, y2, x1, y1],
          [x1, y1, x2, y2],
        ].map(([fx, fy, tx, ty], i) => {
          const pts = installDimArrowPoints(fx!, fy!, tx!, ty!, style.arrowMm);
          if (!pts) return null;
          return style.arrowStyle === "filled" ? (
            <polygon
              key={`arr-${i}`}
              points={pts}
              className="cad-install-fdim-arrow"
              style={{ fill: stroke }}
            />
          ) : (
            <polyline
              key={`arr-${i}`}
              points={pts}
              className="cad-install-fdim-arrow-open"
              fill="none"
              style={{ stroke, strokeWidth: sw }}
            />
          );
        })}
      </>
    );
  }
  if (style.arrowStyle === "tick") {
    return (
      <>
        {[
          [x1, y1],
          [x2, y2],
        ].map(([ax, ay], i) => {
          const tick = installDimTickSegment(
            x1,
            y1,
            x2,
            y2,
            ax!,
            ay!,
            style.arrowMm,
          );
          if (!tick) return null;
          return (
            <line
              key={`tick-${i}`}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              className="cad-install-fdim-tick"
              style={{ stroke, strokeWidth: sw }}
            />
          );
        })}
      </>
    );
  }
  if (style.arrowStyle === "dot") {
    const r = Math.max(8, style.arrowMm * 0.22);
    return (
      <>
        <circle
          cx={x1}
          cy={y1}
          r={r}
          className="cad-install-fdim-dot"
          style={{ fill: stroke }}
        />
        <circle
          cx={x2}
          cy={y2}
          r={r}
          className="cad-install-fdim-dot"
          style={{ fill: stroke }}
        />
      </>
    );
  }
  return null;
}

function promptAnnotationText(defaultText: string): string | null {
  const raw = window.prompt("Annotation text", defaultText);
  if (raw == null) return null;
  const t = raw.trim();
  return t || null;
}

type PlanObjDrag = {
  /** Grab / primary object (soft-clash primary + cursor). */
  id: string;
  /** Full set moved rigidly (Wave 12 · Lane 2 group move). */
  ids: string[];
  /** World x/y at drag start, keyed by object id. */
  origins: Record<string, { x: number; y: number }>;
  pointerId: number;
  grabDX: number;
  grabDY: number;
  startX: number;
  startY: number;
};

type PlanMarquee = {
  pointerId: number;
  start: Vec2;
  current: Vec2;
  additive: boolean;
};

type PlanWallEndDrag = {
  wallId: string;
  which: WallEnd;
  pointerId: number;
};

type PlanUnderlayPanDrag = {
  pointerId: number;
  /** World point under cursor at drag start. */
  grabWorldX: number;
  grabWorldY: number;
  /** offsetX/Y at drag start. */
  startOffsetX: number;
  startOffsetY: number;
};

type CeilingZoneHandle =
  | "move"
  | "minXminY"
  | "maxXminY"
  | "minXmaxY"
  | "maxXmaxY"
  | "minX"
  | "maxX"
  | "minY"
  | "maxY";

type PlanCeilingZoneDrag = {
  id: string;
  pointerId: number;
  handle: CeilingZoneHandle;
  /** Zone AABB at drag start. */
  origin: Pick<CeilingHeightZone, "minX" | "minY" | "maxX" | "maxY">;
  /** World point under cursor at drag start. */
  grabX: number;
  grabY: number;
};

/** Click vs rubber-band: ignore tiny screen drags. */
const MARQUEE_MIN_PX = 4;

function normalizePlanRect(a: Vec2, b: Vec2): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  };
}

function planAabbIntersects(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  return (
    a.minX <= b.maxX &&
    a.maxX >= b.minX &&
    a.minY <= b.maxY &&
    a.maxY >= b.minY
  );
}

/** Objects whose plan AABB intersects the rubber-band world rect. */
function objectsInPlanMarquee(
  objects: readonly SceneObject[],
  rect: { minX: number; minY: number; maxX: number; maxY: number },
): SceneObject[] {
  const hits: SceneObject[] = [];
  for (const o of objects) {
    if (o.kind === "hood") continue;
    if (!isObjectLayerVisible(o)) continue;
    if (planAabbIntersects(objectPlanAabb(o), rect)) hits.push(o);
  }
  return hits;
}

function objectTransform(obj: SceneObject): string {
  return `translate(${obj.x} ${obj.y}) rotate(${obj.rotYDeg})`;
}

function snapValue(v: number, enabled: boolean, step: number): number {
  if (!enabled || step <= 0) return Math.round(v);
  return Math.round(v / step) * step;
}

/** Cap grid density so fine spacing (1–10 mm) cannot flood the SVG. */
const PLAN_GRID_MAX_LINES = 160;

type PlanGridLine = { pos: number; major: boolean };

/**
 * Axis-aligned plan grid in world mm. Origin (0) and every 5th step are major.
 * Spacing comes from Global settings `gridMm` — independent of snap step.
 */
function buildPlanGridLines(
  min: number,
  max: number,
  stepMm: number,
): PlanGridLine[] {
  const step = Math.max(1, Math.round(stepMm));
  const pad = WORLD_PAD;
  let start = Math.floor((min - pad) / step) * step;
  let end = Math.ceil((max + pad) / step) * step;
  const count = Math.floor((end - start) / step) + 1;
  if (count > PLAN_GRID_MAX_LINES) {
    const mid = (min + max) / 2;
    const half = Math.floor(PLAN_GRID_MAX_LINES / 2) * step;
    start = Math.floor((mid - half) / step) * step;
    end = start + (PLAN_GRID_MAX_LINES - 1) * step;
  }
  const lines: PlanGridLine[] = [];
  let i = 0;
  for (let pos = start; pos <= end + 0.5; pos += step) {
    const major = pos === 0 || i % 5 === 0;
    lines.push({ pos, major });
    i += 1;
    if (lines.length >= PLAN_GRID_MAX_LINES) break;
  }
  return lines;
}

function hitTestObject(
  objects: SceneObject[],
  wx: number,
  wy: number,
): SceneObject | null {
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i]!;
    if (o.kind === "hood") continue;
    if (!isObjectLayerVisible(o)) continue;
    const rad = (-o.rotYDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = wx - o.x;
    const dy = wy - o.y;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    if (lx >= 0 && lx <= o.width && ly >= 0 && ly <= o.depth) return o;
  }
  return null;
}

const INSTALL_HIT_MM = 90;
const PIPE_HIT_MM = 70;
const REF_HIT_MM = 90;

function hitTestReferencePoint(
  refs: InstallReferencePoint[],
  wx: number,
  wy: number,
  layerVisible: boolean,
): InstallReferencePoint | null {
  if (!layerVisible) return null;
  let best: InstallReferencePoint | null = null;
  let bestDist = REF_HIT_MM;
  for (const r of refs) {
    const d = Math.hypot(wx - r.x, wy - r.y);
    if (d <= bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function hitTestInstall(
  symbols: InstallSymbol[],
  walls: Wall[],
  wx: number,
  wy: number,
  layerVisible: boolean,
): InstallSymbol | null {
  if (!layerVisible) return null;
  let best: InstallSymbol | null = null;
  let bestDist = INSTALL_HIT_MM;
  for (let i = symbols.length - 1; i >= 0; i--) {
    const s = symbols[i]!;
    const pos = resolveInstallWorldPos(s, walls);
    const d = Math.hypot(wx - pos.x, wy - pos.y);
    if (d <= bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

function hitTestPipe(
  pipes: PipeRun[],
  wx: number,
  wy: number,
  layerVisible: boolean,
): PipeRun | null {
  if (!layerVisible) return null;
  let best: PipeRun | null = null;
  let bestDist = PIPE_HIT_MM;
  for (let i = pipes.length - 1; i >= 0; i--) {
    const p = pipes[i]!;
    const d = distPointToPolyline(p.points, { x: wx, y: wy });
    if (d <= bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function computeFitView(
  svgW: number,
  svgH: number,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
): PlanView {
  const contentW = bounds.maxX - bounds.minX + WORLD_PAD * 2;
  const contentH = bounds.maxY - bounds.minY + WORLD_PAD * 2;
  if (svgW < 40 || svgH < 40 || contentW <= 0 || contentH <= 0) {
    return { scale: 0.12, panX: 40, panY: 40 };
  }
  const scale = Math.min(svgW / contentW, svgH / contentH) * 0.92;
  const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
  const worldCx = (bounds.minX + bounds.maxX) / 2;
  const worldCy = (bounds.minY + bounds.maxY) / 2;
  // screen = (world + WORLD_PAD - bounds.min) * scale + pan
  const panX = svgW / 2 - (worldCx + WORLD_PAD - bounds.minX) * clamped;
  const panY = svgH / 2 - (worldCy + WORLD_PAD - bounds.minY) * clamped;
  return { scale: clamped, panX, panY };
}

function WhiteboardMark({
  a,
  selected,
  annFs,
  inv,
  onSelect,
}: {
  a: Annotation;
  selected: boolean;
  annFs: number;
  inv: number;
  onSelect: () => void;
}) {
  const kind = resolveAnnotationKind(a);
  const label = annotationDisplayText(a);
  const stroke = a.color ?? (kind === "measure" ? "#c62828" : "#1e5aab");
  const head = 28 * inv;
  const strokeW = Math.max(1.5 * inv, 10 * inv);
  const cls = selected ? "cad-wb-mark cad-selected" : "cad-wb-mark";

  if (kind === "pen" && a.points && a.points.length >= 2) {
    return (
      <g className={cls} onPointerDown={(e) => {
        e.stopPropagation();
        onSelect();
      }}>
        <polyline
          points={a.points.map((p) => `${p.x},${p.y}`).join(" ")}
          className="cad-wb-pen"
          style={{ stroke, strokeWidth: strokeW }}
          fill="none"
        />
      </g>
    );
  }

  if (kind === "arrow" && a.x2 != null && a.y2 != null) {
    return (
      <g className={cls} onPointerDown={(e) => {
        e.stopPropagation();
        onSelect();
      }}>
        <line
          x1={a.x}
          y1={a.y}
          x2={a.x2}
          y2={a.y2}
          className="cad-wb-arrow"
          style={{ stroke, strokeWidth: strokeW }}
        />
        <polygon
          points={arrowHeadPoints(a.x, a.y, a.x2, a.y2, head)}
          className="cad-wb-arrowhead"
          style={{ fill: stroke }}
        />
        {label ? (
          <text
            x={(a.x + a.x2) / 2}
            y={(a.y + a.y2) / 2 - 12 * inv}
            className="cad-annotation"
            style={{ fontSize: annFs, fill: stroke }}
          >
            {label}
          </text>
        ) : null}
      </g>
    );
  }

  if (kind === "measure" && a.x2 != null && a.y2 != null) {
    const mx = (a.x + a.x2) / 2;
    const my = (a.y + a.y2) / 2;
    return (
      <g className={cls} onPointerDown={(e) => {
        e.stopPropagation();
        onSelect();
      }}>
        <line
          x1={a.x}
          y1={a.y}
          x2={a.x2}
          y2={a.y2}
          className="cad-wb-measure"
          style={{ stroke, strokeWidth: strokeW }}
        />
        <circle cx={a.x} cy={a.y} r={4 * inv} style={{ fill: stroke }} />
        <circle cx={a.x2} cy={a.y2} r={4 * inv} style={{ fill: stroke }} />
        <text
          x={mx}
          y={my - 10 * inv}
          className="cad-annotation cad-wb-measure-label"
          style={{ fontSize: annFs, fill: stroke }}
        >
          {label}
        </text>
      </g>
    );
  }

  if (kind === "callout" && a.x2 != null && a.y2 != null) {
    return (
      <g className={cls} onPointerDown={(e) => {
        e.stopPropagation();
        onSelect();
      }}>
        <line
          x1={a.x}
          y1={a.y}
          x2={a.x2}
          y2={a.y2}
          className="cad-wb-callout-leader"
          style={{ stroke, strokeWidth: strokeW }}
        />
        <circle cx={a.x} cy={a.y} r={5 * inv} style={{ fill: stroke }} />
        <text
          x={a.x2}
          y={a.y2}
          className="cad-annotation cad-wb-callout-text"
          style={{ fontSize: annFs, fill: stroke, textAnchor: "start" }}
        >
          {label}
        </text>
      </g>
    );
  }

  return (
    <g className={cls} onPointerDown={(e) => {
      e.stopPropagation();
      onSelect();
    }}>
      <text
        x={a.x}
        y={a.y}
        className="cad-annotation"
        style={{ fontSize: annFs, fill: stroke }}
      >
        {label}
      </text>
    </g>
  );
}

export function PlanViewport() {
  const scene = useCadScene();
  const stage = useWorkflow((state) => state.stage);
  const boundary = useMemo(() => getRoomBoundary(scene.walls), [scene.walls]);
  const layoutClashIds = useMemo(() => new Set(
    (stage === "furnishing" || stage === "worktops" ? findWorktopLayoutClashes(scene.objects) : [])
      .flatMap((pair) => pair.map((object) => object.id)),
  ), [stage, scene.objects]);
  const clashUi = useClashUi();
  const clashIds = useMemo(
    () =>
      clashUi.highlight && clashUi.hits.length
        ? clashEntityIds(clashUi.hits)
        : null,
    [clashUi.highlight, clashUi.hits],
  );
  const mode = useEditStore((s) => s.mode);
  const setMode = useEditStore((s) => s.setMode);
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const installPlaceKind = useEditStore((s) => s.installPlaceKind);
  const roomObjectPlace = useEditStore((s) => s.roomObjectPlace);
  const tileDrawFinishId = useEditStore((s) => s.tileDrawFinishId);
  const decorPlaceCode = useEditStore((s) => s.decorPlaceCode);
  const pipeMedia = useEditStore((s) => s.pipeMedia);
  const pipeDiameterMm = useEditStore((s) => s.pipeDiameterMm);
  const pipeRoute = useEditStore((s) => s.pipeRoute);
  const ceilingZoneDraftHeightMm = useEditStore(
    (s) => s.ceilingZoneDraftHeightMm,
  );
  const layers = scene.layers;
  const displayUnit = useGlobalSettingsStore((s) => s.displayUnit);
  const locale = useGlobalSettingsStore((s) => s.locale);
  const gridMm = useGlobalSettingsStore((s) => s.gridMm);
  const gridVisible = useGlobalSettingsStore((s) => s.gridVisible);
  const showPlanScaleChrome = useGlobalSettingsStore(
    (s) => s.showPlanScaleChrome,
  );
  const svgRef = useRef<SVGSVGElement>(null);
  const bounds = useMemo(() => roomBounds(scene), [scene]);
  const planGrid = useMemo(() => {
    if (!gridVisible) {
      return { vertical: [] as PlanGridLine[], horizontal: [] as PlanGridLine[] };
    }
    return {
      vertical: buildPlanGridLines(bounds.minX, bounds.maxX, gridMm),
      horizontal: buildPlanGridLines(bounds.minY, bounds.maxY, gridMm),
    };
  }, [bounds.maxX, bounds.maxY, bounds.minX, bounds.minY, gridMm, gridVisible]);
  const dims = useMemo(
    () => buildDimensionChains(scene, formatLengthFromSettings),
    [scene, displayUnit, locale],
  );
  const [view, setView] = useState<PlanView>({ scale: 0.12, panX: 40, panY: 40 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  const fittedOnce = useRef(false);
  const panDragRef = useRef<{
    sx: number;
    sy: number;
    panX: number;
    panY: number;
  } | null>(null);
  /** Space held → left-drag pans (Shift reserved for multi-select add). */
  const spacePanHeldRef = useRef(false);
  const [spacePanHeld, setSpacePanHeld] = useState(false);
  const [panActive, setPanActive] = useState(false);
  const objDragRef = useRef<PlanObjDrag | null>(null);
  const ceilZoneDragRef = useRef<PlanCeilingZoneDrag | null>(null);
  const marqueeRef = useRef<PlanMarquee | null>(null);
  const wallEndDragRef = useRef<PlanWallEndDrag | null>(null);
  const underlayPanDragRef = useRef<PlanUnderlayPanDrag | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [dragTick, setDragTick] = useState(0);
  const [draftStart, setDraftStart] = useState<Vec2 | null>(null);
  const [draftCursor, setDraftCursor] = useState<Vec2 | null>(null);
  const [polyDraft, setPolyDraft] = useState<Vec2[]>([]);
  const [draftPipeFromId, setDraftPipeFromId] = useState<string | null>(null);
  const [draftPipeToId, setDraftPipeToId] = useState<string | null>(null);
  const penStrokeRef = useRef(false);
  const penPointsRef = useRef<Vec2[]>([]);

  const whiteboard = isWhiteboardMode(mode);
  const drawing =
    mode === "draw-wall" ||
    mode === "draw-false-wall" ||
    mode === "draw-room" ||
    mode === "draw-worktop" ||
    mode === "draw-section" ||
    mode === "draw-pipe" ||
    mode === "draw-tile-rect" ||
    mode === "draw-tile-poly" ||
    mode === "draw-ceiling-zone" ||
    mode === "measure" ||
    mode === "calibrate-underlay" ||
    mode === "pan-underlay" ||
    mode === "annotate-callout" ||
    mode === "annotate-arrow";
  const placingInstall = mode === "place-install";
  const placingReference = mode === "place-reference-point";
  const placingCameraPath = mode === "place-camera-path-point";
  const placingRoomObject = mode === "place-room-object";
  const placingDecor = mode === "place-decor";
  const placingCorner = mode === "place-corner-cabinet";
  const placingIsland = mode === "place-island-run";
  const islandPlaceSpec = useEditStore((s) => s.islandPlaceSpec);
  const drawingPipe = mode === "draw-pipe";
  const annotatingPen = mode === "annotate-pen";
  const tileFinish = { materialId: tileDrawFinishId } as const;
  const posNumbers = scene.positionNumbers;
  const showPosNumbers =
    layers.positionNumbers !== false && posNumbers?.visible !== false;

  const snapPoint = useCallback(
    (p: Vec2): Vec2 => ({
      x: snapValue(p.x, scene.snapEnabled, scene.snapMm),
      y: snapValue(p.y, scene.snapEnabled, scene.snapMm),
    }),
    [scene.snapEnabled, scene.snapMm],
  );

  const clearDraft = useCallback(() => {
    setDraftStart(null);
    setDraftCursor(null);
    setPolyDraft([]);
    setDraftPipeFromId(null);
    setDraftPipeToId(null);
    penStrokeRef.current = false;
    penPointsRef.current = [];
  }, []);

  useEffect(() => {
    if (!drawing && !annotatingPen && mode !== "annotate-text") clearDraft();
  }, [drawing, annotatingPen, mode, clearDraft]);

  /* Space+drag pan: track Space (do not steal from draw-finish shortcuts). */
  useEffect(() => {
    const spaceFinishesDraw =
      mode === "draw-wall" ||
      mode === "draw-false-wall" ||
      mode === "draw-tile-poly" ||
      mode === "draw-pipe";
    const isTypingTarget = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el || typeof el.closest !== "function") return false;
      return Boolean(
        el.closest("input, textarea, select, [contenteditable='true']"),
      );
    };
    const clearSpacePan = () => {
      spacePanHeldRef.current = false;
      setSpacePanHeld(false);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (spaceFinishesDraw) return;
      if (isTypingTarget(e.target)) return;
      if (e.repeat) return;
      e.preventDefault();
      spacePanHeldRef.current = true;
      setSpacePanHeld(true);
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      clearSpacePan();
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", clearSpacePan);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", clearSpacePan);
      clearSpacePan();
    };
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (
          drawing ||
          annotatingPen ||
          whiteboard ||
          placingDecor ||
          placingInstall ||
          placingReference ||
          placingCameraPath ||
          placingRoomObject ||
          placingCorner ||
          placingIsland
        ) {
          clearDraft();
          setMode("select");
        }
        return;
      }
      if (
        (mode === "draw-wall" || mode === "draw-false-wall") &&
        (e.key === "Enter" || e.key === " ")
      ) {
        e.preventDefault();
        clearDraft();
        setMode("select");
        return;
      }
      if (
        mode === "draw-tile-poly" &&
        (e.key === "Enter" || e.key === " ") &&
        polyDraft.length >= 3
      ) {
        e.preventDefault();
        const id = addFreeDrawFloorTilePoly(polyDraft, { finish: tileFinish });
        clearDraft();
        setMode("select");
        if (id) setSelectedId(id);
        return;
      }
      if (
        mode === "draw-pipe" &&
        (e.key === "Enter" || e.key === " ") &&
        polyDraft.length >= 2
      ) {
        e.preventDefault();
        const id = addPipeRun(polyDraft, {
          media: pipeMedia,
          diameterMm: pipeDiameterMm,
          route: pipeRoute,
          fromSymbolId: draftPipeFromId,
          toSymbolId: draftPipeToId,
        });
        clearDraft();
        setMode("select");
        if (id) setSelectedId(id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    drawing,
    annotatingPen,
    whiteboard,
    placingDecor,
    placingInstall,
    placingReference,
    placingCameraPath,
    placingRoomObject,
    placingCorner,
    placingIsland,
    mode,
    polyDraft,
    tileFinish,
    pipeMedia,
    pipeDiameterMm,
    pipeRoute,
    draftPipeFromId,
    draftPipeToId,
    clearDraft,
    setMode,
  ]);

  const fitToRoom = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    setView(computeFitView(rect.width, rect.height, bounds));
  }, [bounds]);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const applyFit = () => {
      const rect = svg.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) return;
      setView(computeFitView(rect.width, rect.height, bounds));
      fittedOnce.current = true;
    };

    applyFit();

    const ro = new ResizeObserver(() => {
      if (!fittedOnce.current) {
        applyFit();
        return;
      }
      const rect = svg.getBoundingClientRect();
      const fitted = computeFitView(rect.width, rect.height, bounds);
      const v = viewRef.current;
      const ratio = v.scale / fitted.scale;
      if (ratio > 0.85 && ratio < 1.15) {
        setView(fitted);
      }
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, [bounds]);

  useEffect(() => {
    const zoomAroundCenter = (factor: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const mx = rect.width / 2;
      const my = rect.height / 2;
      setView((v) => {
        const fitted = computeFitView(rect.width, rect.height, bounds);
        let newScale = Math.min(
          MAX_SCALE,
          Math.max(MIN_SCALE, v.scale * factor),
        );
        if (factor < 1 && newScale <= fitted.scale * 1.02) {
          return fitted;
        }
        const wx = (mx - v.panX) / v.scale;
        const wy = (my - v.panY) / v.scale;
        return {
          scale: newScale,
          panX: mx - wx * newScale,
          panY: my - wy * newScale,
        };
      });
    };

    const pushZoomHistory = () => {
      const cur = viewRef.current;
      const stack = (window as unknown as {
        __scPlanZoomHist?: Array<{ scale: number; panX: number; panY: number }>;
      }).__scPlanZoomHist ?? [];
      stack.push({ ...cur });
      if (stack.length > 12) stack.shift();
      (window as unknown as {
        __scPlanZoomHist?: Array<{ scale: number; panX: number; panY: number }>;
      }).__scPlanZoomHist = stack;
    };

    const onZoomAll = () => {
      pushZoomHistory();
      fitToRoom();
    };
    const onZoomIn = () => {
      pushZoomHistory();
      zoomAroundCenter(1.25);
    };
    const onZoomOut = () => {
      pushZoomHistory();
      zoomAroundCenter(0.8);
    };
    const onZoomPrev = () => {
      const stack = (window as unknown as {
        __scPlanZoomHist?: Array<{ scale: number; panX: number; panY: number }>;
      }).__scPlanZoomHist;
      const prev = stack?.pop();
      if (prev) setView(prev);
      else fitToRoom();
    };
    const onZoomSelection = () => {
      pushZoomHistory();
      const sel =
        scene.selectedId != null
          ? scene.objects.find((o) => o.id === scene.selectedId)
          : null;
      if (!sel) {
        fitToRoom();
        return;
      }
      const cx = sel.x;
      const cy = sel.y;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      setView((v) => {
        const scale = v.scale * 1.45;
        return {
          scale,
          panX: rect.width / 2 - (cx + WORLD_PAD - bounds.minX) * scale,
          panY: rect.height / 2 - (cy + WORLD_PAD - bounds.minY) * scale,
        };
      });
    };

    const onCenterOn = (ev: Event) => {
      const detail = (ev as CustomEvent<{ x: number; y: number }>).detail;
      if (!detail || !Number.isFinite(detail.x) || !Number.isFinite(detail.y)) {
        return;
      }
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      setView((v) => {
        const scale = v.scale;
        const panX =
          rect.width / 2 - (detail.x + WORLD_PAD - bounds.minX) * scale;
        const panY =
          rect.height / 2 - (detail.y + WORLD_PAD - bounds.minY) * scale;
        return { scale, panX, panY };
      });
    };

    window.addEventListener("studiocad:plan-zoom-all", onZoomAll);
    window.addEventListener("studiocad:plan-zoom-in", onZoomIn);
    window.addEventListener("studiocad:plan-zoom-out", onZoomOut);
    window.addEventListener("studiocad:plan-zoom-prev", onZoomPrev);
    window.addEventListener("studiocad:plan-zoom-selection", onZoomSelection);
    window.addEventListener("studiocad:plan-center-on", onCenterOn);
    return () => {
      window.removeEventListener("studiocad:plan-zoom-all", onZoomAll);
      window.removeEventListener("studiocad:plan-zoom-in", onZoomIn);
      window.removeEventListener("studiocad:plan-zoom-out", onZoomOut);
      window.removeEventListener("studiocad:plan-zoom-prev", onZoomPrev);
      window.removeEventListener(
        "studiocad:plan-zoom-selection",
        onZoomSelection,
      );
      window.removeEventListener("studiocad:plan-center-on", onCenterOn);
    };
  }, [fitToRoom, bounds, scene.selectedId, scene.objects]);

  const clientToWorld = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const v = viewRef.current;
    const b = boundsRef.current;
    const sx = (clientX - rect.left - v.panX) / v.scale;
    const sy = (clientY - rect.top - v.panY) / v.scale;
    return {
      x: sx + b.minX - WORLD_PAD,
      y: sy + b.minY - WORLD_PAD,
    };
  }, []);

  const applyObjDragAt = useCallback(
    (clientX: number, clientY: number) => {
      const drag = objDragRef.current;
      if (!drag) return;
      const live = getCadScene();
      const w = clientToWorld(clientX, clientY);
      const primaryX = snapValue(
        w.x - drag.grabDX,
        live.snapEnabled,
        live.snapMm,
      );
      const primaryY = snapValue(
        w.y - drag.grabDY,
        live.snapEnabled,
        live.snapMm,
      );
      const dx = primaryX - drag.startX;
      const dy = primaryY - drag.startY;
      const moves = drag.ids.map((id) => {
        const origin = drag.origins[id] ?? { x: primaryX, y: primaryY };
        return { id, x: origin.x + dx, y: origin.y + dy };
      });
      if (moves.length === 1) {
        patchObjectLive(drag.id, { x: primaryX, y: primaryY });
      } else {
        patchObjectsLivePositions(moves, drag.id);
      }
    },
    [clientToWorld],
  );

  const endObjDrag = useCallback((commit: boolean) => {
    if (!objDragRef.current) return;
    objDragRef.current = null;
    const cleanup = dragCleanupRef.current;
    dragCleanupRef.current = null;
    cleanup?.();
    setDragTick((n) => n + 1);
    if (commit) commitObjectDrag();
    else cancelObjectDrag();
  }, []);

  const endMarquee = useCallback(
    (commit: boolean) => {
      const m = marqueeRef.current;
      if (!m) return;
      marqueeRef.current = null;
      const cleanup = dragCleanupRef.current;
      dragCleanupRef.current = null;
      cleanup?.();
      setDragTick((n) => n + 1);
      if (!commit) return;
      const live = getCadScene();
      const w = viewRef.current.scale;
      const dxPx = Math.abs(m.current.x - m.start.x) * w;
      const dyPx = Math.abs(m.current.y - m.start.y) * w;
      if (dxPx < MARQUEE_MIN_PX && dyPx < MARQUEE_MIN_PX) {
        if (!m.additive) setSelectedId(null);
        return;
      }
      const rect = normalizePlanRect(m.start, m.current);
      const hits = objectsInPlanMarquee(live.objects, rect);
      const hitIds = hits.map((o) => o.id);
      if (m.additive) {
        const prev = live.selectedIds ?? [];
        const merged = [...new Set([...prev, ...hitIds])];
        if (merged.length === 0) return;
        setSelectedIds(merged, hitIds[0] ?? live.selectedId);
        return;
      }
      if (hitIds.length === 0) {
        setSelectedId(null);
        return;
      }
      setSelectedIds(hitIds, hitIds[0] ?? null);
    },
    [],
  );

  const endWallEndDrag = useCallback((commit: boolean) => {
    if (!wallEndDragRef.current) return;
    wallEndDragRef.current = null;
    const cleanup = dragCleanupRef.current;
    dragCleanupRef.current = null;
    cleanup?.();
    setDragTick((n) => n + 1);
    if (commit) commitWallEndpointDrag();
    else cancelWallEndpointDrag();
  }, []);

  const endUnderlayPanDrag = useCallback((commit: boolean) => {
    if (!underlayPanDragRef.current) return;
    underlayPanDragRef.current = null;
    const cleanup = dragCleanupRef.current;
    dragCleanupRef.current = null;
    cleanup?.();
    setDragTick((n) => n + 1);
    if (commit) commitPlanUnderlayPan();
    else cancelPlanUnderlayPan();
  }, []);

  const startUnderlayPanDrag = useCallback(
    (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      const live = getCadScene();
      const underlay = live.planUnderlay;
      if (!underlay?.dataUrl || underlay.locked) return;
      e.stopPropagation();
      e.preventDefault();
      setViewFocus("plan");
      const w = clientToWorld(e.clientX, e.clientY);
      const pointerId = e.pointerId;
      dragCleanupRef.current?.();
      beginPlanUnderlayPan();
      underlayPanDragRef.current = {
        pointerId,
        grabWorldX: w.x,
        grabWorldY: w.y,
        startOffsetX: underlay.offsetX ?? 0,
        startOffsetY: underlay.offsetY ?? 0,
      };
      setDragTick((n) => n + 1);

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const drag = underlayPanDragRef.current;
        if (!drag) return;
        const cur = clientToWorld(ev.clientX, ev.clientY);
        const dx = cur.x - drag.grabWorldX;
        const dy = cur.y - drag.grabWorldY;
        patchPlanUnderlayOffsetLive(
          drag.startOffsetX + dx,
          drag.startOffsetY + dy,
        );
        setDragTick((n) => n + 1);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        endUnderlayPanDrag(true);
      };
      const onCancel = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        endUnderlayPanDrag(false);
      };
      const cleanup = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
      };
      dragCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    },
    [clientToWorld, endUnderlayPanDrag, setViewFocus],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (underlayPanDragRef.current || isPlanUnderlayPanActive()) {
        e.preventDefault();
        endUnderlayPanDrag(false);
        return;
      }
      if (wallEndDragRef.current || isWallEndpointDragActive()) {
        e.preventDefault();
        endWallEndDrag(false);
        return;
      }
      if (objDragRef.current) {
        e.preventDefault();
        endObjDrag(false);
        return;
      }
      if (ceilZoneDragRef.current) {
        e.preventDefault();
        ceilZoneDragRef.current = null;
        const cleanup = dragCleanupRef.current;
        dragCleanupRef.current = null;
        cleanup?.();
        setDragTick((n) => n + 1);
        cancelCeilingZoneDrag();
        return;
      }
      if (marqueeRef.current) {
        e.preventDefault();
        endMarquee(false);
        return;
      }
      if (drawing) {
        e.preventDefault();
        if (draftStart) clearDraft();
        else setMode("select");
        return;
      }
      if (
        placingInstall ||
        placingReference ||
        placingCameraPath ||
        placingRoomObject
      ) {
        e.preventDefault();
        setMode("select");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, [
    endObjDrag,
    endMarquee,
    endWallEndDrag,
    endUnderlayPanDrag,
    drawing,
    placingInstall,
    placingReference,
    placingCameraPath,
    placingRoomObject,
    draftStart,
    clearDraft,
    setMode,
  ]);

  const beginPanDrag = (e: ReactPointerEvent) => {
    panDragRef.current = {
      sx: e.clientX,
      sy: e.clientY,
      panX: viewRef.current.panX,
      panY: viewRef.current.panY,
    };
    setPanActive(true);
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  /** Space+left-drag pans even over objects/walls (Shift stays multi-select). */
  const tryBeginSpacePan = (e: ReactPointerEvent): boolean => {
    if (e.button !== 0 || !spacePanHeldRef.current) return false;
    e.preventDefault();
    e.stopPropagation();
    setViewFocus("plan");
    beginPanDrag(e);
    return true;
  };

  const startWallEndpointDrag = (
    e: ReactPointerEvent,
    wall: Wall,
    which: WallEnd,
  ) => {
    if (e.button !== 0) return;
    if (drawing) return;
    if (tryBeginSpacePan(e)) return;
    e.stopPropagation();
    e.preventDefault();
    setViewFocus("plan");
    setSelectedId(wall.id);

    const pointerId = e.pointerId;
    dragCleanupRef.current?.();
    beginWallEndpointDrag();
    wallEndDragRef.current = { wallId: wall.id, which, pointerId };
    setDragTick((n) => n + 1);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const live = getCadScene();
      const w = clientToWorld(ev.clientX, ev.clientY);
      const pt = {
        x: snapValue(w.x, live.snapEnabled, live.snapMm),
        y: snapValue(w.y, live.snapEnabled, live.snapMm),
      };
      patchWallEndpointLive(wall.id, which, pt);
      setDragTick((n) => n + 1);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endWallEndDrag(true);
    };
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endWallEndDrag(false);
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const startObjectDrag = (e: ReactPointerEvent, obj: SceneObject) => {
    if (e.button !== 0) return;
    if (drawing) return;
    if (tryBeginSpacePan(e)) return;
    e.stopPropagation();
    e.preventDefault();
    setViewFocus("plan");

    const live = getCadScene();
    const prevIds = live.selectedIds ?? [];
    /* Shift-add: toggle into multi-select without starting a move. */
    if (e.shiftKey) {
      if (prevIds.includes(obj.id)) {
        const next = prevIds.filter((id) => id !== obj.id);
        if (next.length === 0) setSelectedId(null);
        else setSelectedIds(next, next[0] ?? null);
      } else {
        setSelectedIds([...prevIds, obj.id], obj.id);
      }
      return;
    }

    const objectIdSet = new Set(live.objects.map((o) => o.id));
    const moveIds =
      prevIds.includes(obj.id) && prevIds.length > 1
        ? prevIds.filter((id) => objectIdSet.has(id))
        : [obj.id];
    if (!moveIds.includes(obj.id)) moveIds.push(obj.id);
    if (moveIds.length === 1) setSelectedId(obj.id);
    else setSelectedIds(moveIds, obj.id);

    const origins: Record<string, { x: number; y: number }> = {};
    for (const id of moveIds) {
      const o = live.objects.find((x) => x.id === id);
      if (o) origins[id] = { x: o.x, y: o.y };
    }
    origins[obj.id] = { x: obj.x, y: obj.y };

    const w = clientToWorld(e.clientX, e.clientY);
    const pointerId = e.pointerId;

    dragCleanupRef.current?.();
    beginObjectDrag();
    objDragRef.current = {
      id: obj.id,
      ids: moveIds,
      origins,
      pointerId,
      grabDX: w.x - obj.x,
      grabDY: w.y - obj.y,
      startX: obj.x,
      startY: obj.y,
    };
    setDragTick((n) => n + 1);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      applyObjDragAt(ev.clientX, ev.clientY);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endObjDrag(true);
    };
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endObjDrag(false);
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const applyCeilingZoneDragAt = (clientX: number, clientY: number) => {
    const drag = ceilZoneDragRef.current;
    if (!drag) return;
    const w = snapPoint(clientToWorld(clientX, clientY));
    const dx = w.x - drag.grabX;
    const dy = w.y - drag.grabY;
    const o = drag.origin;
    let minX = o.minX;
    let minY = o.minY;
    let maxX = o.maxX;
    let maxY = o.maxY;
    if (drag.handle === "move") {
      minX = o.minX + dx;
      minY = o.minY + dy;
      maxX = o.maxX + dx;
      maxY = o.maxY + dy;
    } else {
      if (drag.handle.includes("minX")) minX = o.minX + dx;
      if (drag.handle.includes("maxX")) maxX = o.maxX + dx;
      if (drag.handle.includes("minY")) minY = o.minY + dy;
      if (drag.handle.includes("maxY")) maxY = o.maxY + dy;
      if (maxX - minX < 50) {
        if (drag.handle.includes("minX")) minX = maxX - 50;
        else maxX = minX + 50;
      }
      if (maxY - minY < 50) {
        if (drag.handle.includes("minY")) minY = maxY - 50;
        else maxY = minY + 50;
      }
    }
    patchCeilingHeightZoneLive(drag.id, {
      minX: Math.round(minX),
      minY: Math.round(minY),
      maxX: Math.round(maxX),
      maxY: Math.round(maxY),
    });
  };

  const startCeilingZoneDrag = (
    e: ReactPointerEvent,
    zone: CeilingHeightZone,
    handle: CeilingZoneHandle,
  ) => {
    if (e.button !== 0) return;
    if (drawing) return;
    if (tryBeginSpacePan(e)) return;
    e.stopPropagation();
    e.preventDefault();
    setViewFocus("plan");
    setSelectedId(zone.id);
    const w = clientToWorld(e.clientX, e.clientY);
    const pointerId = e.pointerId;
    dragCleanupRef.current?.();
    beginCeilingZoneDrag();
    ceilZoneDragRef.current = {
      id: zone.id,
      pointerId,
      handle,
      origin: {
        minX: zone.minX,
        minY: zone.minY,
        maxX: zone.maxX,
        maxY: zone.maxY,
      },
      grabX: w.x,
      grabY: w.y,
    };
    setDragTick((n) => n + 1);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      applyCeilingZoneDragAt(ev.clientX, ev.clientY);
    };
    const endDrag = (commit: boolean) => {
      ceilZoneDragRef.current = null;
      setDragTick((n) => n + 1);
      if (commit) commitCeilingZoneDrag(
        handle === "move" ? "Move ceiling height zone" : "Resize ceiling height zone",
      );
      else cancelCeilingZoneDrag();
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endDrag(true);
    };
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endDrag(false);
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const startMarqueeSelect = (
    e: ReactPointerEvent,
    world: Vec2,
    additive: boolean,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setViewFocus("plan");
    const pointerId = e.pointerId;
    dragCleanupRef.current?.();
    marqueeRef.current = {
      pointerId,
      start: world,
      current: world,
      additive,
    };
    setDragTick((n) => n + 1);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const m = marqueeRef.current;
      if (!m) return;
      m.current = clientToWorld(ev.clientX, ev.clientY);
      setDragTick((n) => n + 1);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const m = marqueeRef.current;
      if (m) m.current = clientToWorld(ev.clientX, ev.clientY);
      endMarquee(true);
    };
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endMarquee(false);
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const onWheel = (e: ReactWheelEvent) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const zoomingOut = e.deltaY > 0;
    const raw = Math.exp(-e.deltaY * 0.0015);
    const factor = Math.min(1.25, Math.max(0.8, raw));

    setView((v) => {
      const fitted = computeFitView(rect.width, rect.height, bounds);
      let newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));

      if (zoomingOut && newScale <= fitted.scale * 1.02) {
        return fitted;
      }

      const wx = (mx - v.panX) / v.scale;
      const wy = (my - v.panY) / v.scale;
      return {
        scale: newScale,
        panX: mx - wx * newScale,
        panY: my - wy * newScale,
      };
    });
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    setViewFocus("plan");
    /* Pan: Space+left-drag, or middle / right. Shift stays multi-select add. */
    if (e.button === 1 || e.button === 2) {
      e.preventDefault();
      beginPanDrag(e);
      return;
    }
    if (tryBeginSpacePan(e)) return;
    if (
      objDragRef.current ||
      wallEndDragRef.current ||
      underlayPanDragRef.current ||
      marqueeRef.current
    )
      return;

    const raw = clientToWorld(e.clientX, e.clientY);
    const w = snapPoint(raw);

    if (mode === "annotate-text") {
      e.stopPropagation();
      const text = promptAnnotationText("Note");
      if (text) addTextAnnotation(w.x, w.y, text, { view: "plan" });
      setMode("select");
      return;
    }

    if (mode === "annotate-pen") {
      e.stopPropagation();
      penStrokeRef.current = true;
      penPointsRef.current = [w];
      setPolyDraft([w]);
      setDraftCursor(w);
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }

    if (mode === "calibrate-underlay") {
      e.stopPropagation();
      const underlay = scene.planUnderlay;
      if (!underlay?.dataUrl) {
        usePerspectiveStore
          .getState()
          .showToast("Import a plan underlay before calibrating scale");
        setMode("select");
        return;
      }
      if (underlay.locked) {
        usePerspectiveStore
          .getState()
          .showToast("Unlock plan underlay to calibrate scale");
        setMode("select");
        return;
      }
      // Use unsnapped world coords so image features map more accurately to px.
      const pt = raw;
      if (!draftStart) {
        setDraftStart(pt);
        setDraftCursor(pt);
        return;
      }
      const worldDist = Math.hypot(pt.x - draftStart.x, pt.y - draftStart.y);
      const entered = window.prompt(
        "Known real-world length for this underlay segment (mm):",
        String(Math.max(1, Math.round(worldDist))),
      );
      if (entered != null && entered.trim() !== "") {
        const known = Number(entered);
        const result = calibratePlanImageUnderlayFromSegment(
          draftStart,
          pt,
          known,
        );
        usePerspectiveStore
          .getState()
          .showToast(
            result.ok
              ? `Underlay scale set · ${result.mmPerPx.toFixed(3)} mm/px`
              : `Underlay calibrate failed: ${result.error}`,
          );
      }
      clearDraft();
      setMode("select");
      return;
    }

    if (mode === "pan-underlay") {
      e.stopPropagation();
      const underlay = scene.planUnderlay;
      if (!underlay?.dataUrl) {
        usePerspectiveStore
          .getState()
          .showToast("Import a plan underlay before panning");
        setMode("select");
        return;
      }
      if (underlay.locked) {
        usePerspectiveStore
          .getState()
          .showToast("Unlock plan underlay to pan");
        setMode("select");
        return;
      }
      startUnderlayPanDrag(e);
      return;
    }

    if (
      mode === "measure" ||
      mode === "annotate-arrow" ||
      mode === "annotate-callout"
    ) {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      if (mode === "measure") {
        addMeasureAnnotation(draftStart, w, { view: "plan" });
      } else if (mode === "annotate-arrow") {
        addArrowAnnotation(draftStart, w, "", { view: "plan" });
      } else {
        const text = promptAnnotationText("Callout");
        if (text) addCalloutAnnotation(draftStart, w, text, { view: "plan" });
      }
      clearDraft();
      setMode("select");
      return;
    }

    if (mode === "draw-wall") {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      // Continuous corner chain: each click adds a segment; stay in draw-wall.
      if (addWall(draftStart, w)) {
        setDraftStart(w);
        setDraftCursor(w);
      }
      return;
    }

    if (mode === "draw-false-wall") {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      // Continuous partition chain; each click adds a false-wall segment.
      if (addFalseWall(draftStart, w)) {
        setDraftStart(w);
        setDraftCursor(w);
      }
      return;
    }

    if (mode === "draw-room") {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      if (addRectangularRoom(draftStart, w)) {
        clearDraft();
        setMode("select");
        window.dispatchEvent(new Event("studiocad:plan-zoom-all"));
      }
      return;
    }

    if (mode === "draw-worktop") {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      if (addWorktopFromRect(draftStart.x, draftStart.y, w.x, w.y)) {
        clearDraft();
        setMode("select");
      }
      return;
    }

    if (mode === "draw-tile-rect") {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      const id = addFreeDrawFloorTileRect(draftStart, w, { finish: tileFinish });
      clearDraft();
      setMode("select");
      if (id) setSelectedId(id);
      return;
    }

    if (mode === "draw-ceiling-zone") {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      const draftH = useEditStore.getState().ceilingZoneDraftHeightMm;
      const id = addCeilingHeightZoneFromRect(draftStart, w, {
        heightMm: draftH ?? getCadScene().roomHeightMm,
      });
      clearDraft();
      setMode("select");
      if (id) setSelectedId(id);
      return;
    }

    if (mode === "draw-tile-poly") {
      e.stopPropagation();
      if (
        polyDraft.length >= 3 &&
        Math.hypot(w.x - polyDraft[0]!.x, w.y - polyDraft[0]!.y) <
          Math.max(40, scene.snapMm * 2)
      ) {
        const id = addFreeDrawFloorTilePoly(polyDraft, { finish: tileFinish });
        clearDraft();
        setMode("select");
        if (id) setSelectedId(id);
        return;
      }
      setPolyDraft((pts) => [...pts, w]);
      setDraftCursor(w);
      return;
    }

    if (mode === "place-decor") {
      e.stopPropagation();
      if (decorPlaceCode) {
        placeDecorAt(decorPlaceCode, w.x, w.y);
      }
      setMode("select");
      return;
    }

    if (mode === "place-corner-cabinet") {
      e.stopPropagation();
      const id = placeCornerCabinetAt(w.x, w.y);
      clearDraft();
      setMode("select");
      if (id) setSelectedId(id);
      return;
    }

    if (mode === "place-island-run") {
      e.stopPropagation();
      const result = placeIslandRunAt(w.x, w.y, islandPlaceSpec);
      clearDraft();
      setMode("select");
      if (result?.ids[0]) setSelectedId(result.ids[0]);
      return;
    }

    if (mode === "place-install") {
      e.stopPropagation();
      addInstallSymbolAt(installPlaceKind, w.x, w.y);
      setMode("select");
      return;
    }

    if (mode === "place-reference-point") {
      e.stopPropagation();
      addInstallReferencePointAt(w.x, w.y);
      setMode("select");
      return;
    }

    if (mode === "place-camera-path-point") {
      e.stopPropagation();
      /* Stay in place mode so multiple path points can be clicked. */
      addCameraPathPointAt(w.x, w.y);
      return;
    }

    if (mode === "place-room-object") {
      e.stopPropagation();
      addFloorCeilingObjectAt(
        roomObjectPlace.surface,
        roomObjectPlace.subtype,
        w.x,
        w.y,
      );
      setMode("select");
      return;
    }

    if (mode === "draw-pipe") {
      e.stopPropagation();
      const snapped = snapPointToInstall(
        scene.installSymbols ?? [],
        scene.walls,
        w,
      );
      const pt = snapped.point;
      setPolyDraft((pts) => {
        if (pts.length === 0 && snapped.symbol) {
          setDraftPipeFromId(snapped.symbol.id);
        }
        if (pts.length >= 1 && snapped.symbol) {
          setDraftPipeToId(snapped.symbol.id);
        }
        return [...pts, pt];
      });
      setDraftCursor(pt);
      return;
    }

    if (mode === "draw-section") {
      e.stopPropagation();
      if (!draftStart) {
        setDraftStart(w);
        setDraftCursor(w);
        return;
      }
      const id = addSectionPlane(draftStart, w);
      clearDraft();
      if (id) {
        setActiveSectionId(id);
        setViewFocus("section");
      }
      setMode("select");
      return;
    }

    if (layers.annotations !== false) {
      const hitAnn = hitTestAnnotation(scene.annotations ?? [], raw.x, raw.y, {
        view: "plan",
        tolMm: Math.max(60, 14 / view.scale),
      });
      if (hitAnn) {
        e.stopPropagation();
        setSelectedId(hitAnn.id);
        return;
      }
    }

    const hitRef = hitTestReferencePoint(
      scene.installReferencePoints ?? [],
      raw.x,
      raw.y,
      scene.layers.install !== false,
    );
    if (hitRef) {
      e.stopPropagation();
      setSelectedId(hitRef.id);
      return;
    }

    const hitInstall = hitTestInstall(
      scene.installSymbols ?? [],
      scene.walls,
      raw.x,
      raw.y,
      scene.layers.install !== false,
    );
    if (hitInstall) {
      e.stopPropagation();
      setSelectedId(hitInstall.id);
      return;
    }

    const hitPipe = hitTestPipe(
      scene.pipeRuns ?? [],
      raw.x,
      raw.y,
      scene.layers.install !== false,
    );
    if (hitPipe) {
      e.stopPropagation();
      setSelectedId(hitPipe.id);
      return;
    }

    const hit = hitTestObject(scene.objects, raw.x, raw.y);
    if (hit) {
      startObjectDrag(e, hit);
      return;
    }

    if (layers.ceilingZones !== false) {
      const hitZone = ceilingHeightZoneAt(scene, raw.x, raw.y);
      if (hitZone) {
        startCeilingZoneDrag(e, hitZone, "move");
        return;
      }
    }

    /* Empty plan: rubber-band multi-select (Shift = additive). Skip while
       drawing / placing so wall-draw and place tools stay click-driven. */
    if (
      mode === "select" &&
      !drawing &&
      !annotatingPen &&
      !whiteboard &&
      !placingInstall &&
      !placingReference &&
      !placingCameraPath &&
      !placingRoomObject &&
      !placingDecor &&
      !placingCorner &&
      !placingIsland
    ) {
      startMarqueeSelect(e, raw, e.shiftKey);
      return;
    }
    if (!e.shiftKey) setSelectedId(null);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const raw = clientToWorld(e.clientX, e.clientY);
    const w = snapPoint(raw);
    const penActive = penStrokeRef.current && mode === "annotate-pen";
    updateCursor({
      worldX: Math.round(w.x),
      worldY: Math.round(w.y),
      distanceMm: draftStart
        ? Math.round(Math.hypot(w.x - draftStart.x, w.y - draftStart.y))
        : penActive && polyDraft.length > 0
          ? Math.round(
              Math.hypot(
                w.x - polyDraft[polyDraft.length - 1]!.x,
                w.y - polyDraft[polyDraft.length - 1]!.y,
              ),
            )
          : 0,
      angleDeg: draftStart
        ? Math.round(
            (Math.atan2(w.y - draftStart.y, w.x - draftStart.x) * 180) / Math.PI,
          )
        : 0,
    });
    if (penActive) {
      const pts = penPointsRef.current;
      const last = pts[pts.length - 1];
      if (
        !last ||
        Math.hypot(w.x - last.x, w.y - last.y) >= Math.max(8, scene.snapMm * 0.25)
      ) {
        penPointsRef.current = [...pts, w];
        setPolyDraft(penPointsRef.current);
      }
      setDraftCursor(w);
      return;
    }
    if (drawing && (draftStart || polyDraft.length > 0)) {
      setDraftCursor(mode === "calibrate-underlay" ? raw : w);
    }
    if (placingCorner || placingIsland) setDraftCursor(w);
    const pan = panDragRef.current;
    if (pan) {
      setView((v) => ({
        ...v,
        panX: pan.panX + (e.clientX - pan.sx),
        panY: pan.panY + (e.clientY - pan.sy),
      }));
    }
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    if (panDragRef.current) {
      panDragRef.current = null;
      setPanActive(false);
    }
    if (penStrokeRef.current && mode === "annotate-pen") {
      penStrokeRef.current = false;
      const pts =
        penPointsRef.current.length >= 2 ? [...penPointsRef.current] : null;
      clearDraft();
      if (pts) addPenAnnotation(pts, { view: "plan" });
      try {
        (e.target as Element).releasePointerCapture?.(e.pointerId);
      } catch {
        /* ignore */
      }
    }
  };

  const onDoubleClick = (e: ReactPointerEvent) => {
    if (mode === "draw-pipe" && polyDraft.length >= 2) {
      e.stopPropagation();
      const id = addPipeRun(polyDraft, {
        media: pipeMedia,
        diameterMm: pipeDiameterMm,
        route: pipeRoute,
        fromSymbolId: draftPipeFromId,
        toSymbolId: draftPipeToId,
      });
      clearDraft();
      setMode("select");
      if (id) setSelectedId(id);
      return;
    }
    if (drawing) return;
    const w = clientToWorld(e.clientX, e.clientY);
    const hit = hitTestObject(scene.objects, w.x, w.y);
    if (!hit) fitToRoom();
  };

  const inv = 1 / view.scale;
  const labelFs = LABEL_PX * inv;
  const dimFs = DIM_LABEL_PX * inv;
  const annFs = ANN_LABEL_PX * inv;
  /* Compact red ticks — Winner uses thin endpoints, not oversized disks */
  const dimMarkerR = Math.max(1.25 * inv, 0.8);
  const dimTextOff = 8 * inv;

  const printScale = Math.max(1, Math.round(1 / (view.scale * 0.05)));
  const planSpanMm = Math.max(
    1,
    bounds.maxX - bounds.minX,
    bounds.maxY - bounds.minY,
  );
  const scaleChromeModel = buildScaleBarModel({
    preferredLengthMm: preferredBarLengthFromSpanMm(planSpanMm),
    pxPerMm: view.scale,
    displayUnit,
    locale,
  });
  const scaleBarPx = Math.max(
    48,
    Math.min(220, scaleChromeModel.lengthMm * view.scale),
  );
  const objDrag = dragTick >= 0 ? objDragRef.current : null;
  const marquee = dragTick >= 0 ? marqueeRef.current : null;
  const wallEndDrag = dragTick >= 0 ? wallEndDragRef.current : null;
  const isDragging = objDrag !== null || wallEndDrag !== null;
  const isMarqueeing = marquee !== null;
  /* Soft live AABB clash while dragging — advisory only; never blocks drop. */
  const softLiveClashIds = (() => {
    if (!objDrag) return null;
    const ids = softLiveClashEntityIds(scene, objDrag.ids);
    return ids.size > 0 ? ids : null;
  })();
  const softClashActive = softLiveClashIds != null;
  const marqueeRect = marquee
    ? normalizePlanRect(marquee.start, marquee.current)
    : null;
  const snapHint = scene.snapEnabled
    ? `snap ${scene.snapMm}mm · grid ${gridMm}mm${gridVisible ? "" : " (hidden)"}`
    : `snap off · grid ${gridMm}mm${gridVisible ? "" : " (hidden)"}`;
  const snapPtR = 4 * inv;
  const snapCross = 14 * inv;
  const showSnapVisual =
    scene.snapEnabled &&
    draftCursor != null &&
    (drawing ||
      placingInstall ||
      placingReference ||
      placingCameraPath ||
      placingRoomObject ||
      placingDecor ||
      placingCorner ||
      placingIsland);
  const draftLenMm =
    draftStart && draftCursor
      ? Math.hypot(
          draftCursor.x - draftStart.x,
          draftCursor.y - draftStart.y,
        )
      : 0;
  const draftLen = Math.round(draftLenMm);
  const draftLenLabel =
    draftLenMm > 0 ? formatLengthFromSettings(draftLenMm) : "";

  let hint = `Drag move · Drag box select · Shift-add · Space+drag / Mid/right pan · Scroll zoom · Esc cancel · ${snapHint} · Scale ~1:${printScale}`;
  if (mode === "draw-wall") {
    hint = draftStart
      ? `Wall chain: click next corner (${draftLenLabel}) · Enter finish · Esc cancel · ${snapHint}`
      : `Wall chain: click first corner · Esc exit · ${snapHint}`;
  } else if (mode === "draw-false-wall") {
    hint = draftStart
      ? `False wall: click next corner (${draftLenLabel}) · Enter finish · Esc cancel · ${snapHint}`
      : `False wall / partition: click first corner · Esc exit · ${snapHint}`;
  } else if (mode === "draw-room") {
    hint = draftStart
      ? `Rectangular room: click opposite corner · Esc cancel · ${snapHint}`
      : `Rectangular room: click first corner · Esc exit · ${snapHint}`;
  } else if (mode === "draw-worktop") {
    hint = draftStart
      ? `Draw worktop: click opposite corner · Esc cancel · ${snapHint}`
      : `Draw worktop: click first corner · Esc exit · ${snapHint}`;
  } else if (mode === "draw-tile-rect") {
    hint = draftStart
      ? `Floor tile rect: click opposite corner · Esc cancel · ${snapHint}`
      : `Floor tile rect: click first corner · Esc exit · ${snapHint}`;
  } else if (mode === "draw-ceiling-zone") {
    const hLabel = `${Math.round(ceilingZoneDraftHeightMm ?? scene.roomHeightMm)} mm`;
    hint = draftStart
      ? `Ceiling height zone (${hLabel}): click opposite corner · Esc cancel · ${snapHint}`
      : `Ceiling height zone (${hLabel}): click first corner · Esc exit · local zones not BIM`;
  } else if (mode === "draw-tile-poly") {
    hint =
      polyDraft.length === 0
        ? `Floor tile polygon: click vertices · Enter/close to finish · Esc exit · ${snapHint}`
        : `Floor tile polygon: ${polyDraft.length} pts · click near start or Enter to close · Esc cancel · ${snapHint}`;
  } else if (mode === "draw-section") {
    hint = draftStart
      ? `Section cut: click end of cut line (${draftLenLabel}) · Esc cancel · ${snapHint}`
      : `Section cut: click start of cut line · Esc exit · ${snapHint}`;
  } else if (mode === "measure") {
    hint = draftStart
      ? `Measure: click end (${draftLenLabel}) · Esc cancel · local whiteboard`
      : `Measure: click start · Esc exit · local overlay (not Flex Cloud)`;
  } else if (mode === "calibrate-underlay") {
    hint = draftStart
      ? `Underlay calibrate: click end of known length (${draftLenLabel}) · Esc cancel`
      : `Underlay calibrate: click start of known length on image · Esc exit`;
  } else if (mode === "pan-underlay") {
    const ox = scene.planUnderlay?.offsetX ?? 0;
    const oy = scene.planUnderlay?.offsetY ?? 0;
    hint = underlayPanDragRef.current
      ? `Underlay pan: drag to offset · Esc cancel · offset ${Math.round(ox)}, ${Math.round(oy)} mm`
      : `Underlay pan: drag image to offset · Esc exit · offset ${Math.round(ox)}, ${Math.round(oy)} mm`;
  } else if (mode === "annotate-text") {
    hint = `Text note: click plan to place · Esc exit · local whiteboard`;
  } else if (mode === "annotate-callout") {
    hint = draftStart
      ? `Callout: click text anchor (${draftLenLabel}) · Esc cancel`
      : `Callout: click tip · Esc exit · local whiteboard`;
  } else if (mode === "annotate-arrow") {
    hint = draftStart
      ? `Arrow: click tip (${draftLenLabel}) · Esc cancel`
      : `Arrow: click start · Esc exit · local whiteboard`;
  } else if (mode === "annotate-pen") {
    hint = penStrokeRef.current
      ? `Pen: drag to draw · release to finish · Esc cancel`
      : `Pen: drag freehand stroke · Esc exit · local whiteboard`;
  } else if (drawingPipe) {
    const draftLenPipeMm =
      polyDraft.length > 0
        ? pipeLengthMm([
            ...polyDraft,
            ...(draftCursor ? [draftCursor] : []),
          ])
        : 0;
    const draftLenPipeLabel =
      draftLenPipeMm > 0 ? formatLengthFromSettings(draftLenPipeMm) : "";
    hint =
      polyDraft.length === 0
        ? `${drawPipeModeLabel(pipeMedia, pipeRoute, pipeDiameterMm)}: click vertices (snaps to install) · Enter/dbl-click finish · Esc exit · ${snapHint}`
        : `Pipe ${polyDraft.length} pts · ${draftLenPipeLabel} · Enter/dbl-click finish · Esc cancel · ${snapHint}`;
  } else if (placingInstall) {
    hint = `Place ${INSTALL_KIND_LABELS[installPlaceKind].toLowerCase()}: click plan · Esc exit · ${snapHint}`;
  } else if (placingReference) {
    hint = `Place reference / datum point: click plan · Esc exit · ${snapHint}`;
  } else if (placingCameraPath) {
    const n = scene.cameraPath?.points.length ?? 0;
    hint = `Camera path point (${n} placed): click plan · Esc exit · local WebGL path not Flex Cloud · ${snapHint}`;
  } else if (placingRoomObject) {
    hint = `${roomObjectPlaceModeLabel(roomObjectPlace)}: click plan · Esc exit · ${snapHint}`;
  } else if (placingDecor) {
    hint = `Place décor${decorPlaceCode ? ` (${decorPlaceCode})` : ""}: click plan · Esc exit · ${snapHint}`;
  } else if (placingIsland) {
    const n = islandPlaceSpec.solidIsland
      ? 1
      : Math.max(1, islandPlaceSpec.unitCount);
    hint = islandPlaceSpec.solidIsland
      ? `Place solid island (${Math.round(islandPlaceSpec.solidWidthMm)}×${Math.round(islandPlaceSpec.solidDepthMm)}): click plan · Esc exit · ${snapHint}`
      : `Place island run (${n}×${Math.round(islandPlaceSpec.unitWidthMm)}): click plan · Esc exit · ${snapHint}`;
  }
  if (objDrag && softClashActive) {
    hint = `Soft clash — overlapping (drop still allowed) · Esc cancel · ${snapHint}`;
  } else if (isMarqueeing) {
    hint = marquee?.additive
      ? `Rubber-band add · release to select · Esc cancel · ${snapHint}`
      : `Rubber-band select · release to select · Esc cancel · ${snapHint}`;
  }

  /* Compact install symbols — Winner plan uses small markers, not large disks */
  const installSymR = Math.max(10 * inv, 8);
  const installFs = Math.max(labelFs * 0.85, 9 * inv);
  const installDimStyle = getSceneInstallDimStyle(scene);
  const installDimFs = installFs * installDimStyle.textSize;
  const selectedIds = scene.selectedIds ?? [];
  const selectedRunCabs = selectedIds
    .map((id) => scene.objects.find((obj) => obj.id === id))
    .filter(
      (obj): obj is SceneObject =>
        obj !== undefined &&
        isCabinetLikeForRun(obj) &&
        isObjectLayerVisible(obj),
    );
  const runGuide =
    selectedRunCabs.length >= 2
      ? runFrontGuidePolyline(selectedRunCabs)
      : null;
  const runGuideIsIsland =
    Boolean(runGuide) && selectedRunCabs.every(isFreestandingForIslandRun);
  const cornerGhost =
    placingCorner && draftCursor
      ? cornerPlaceGhostOutline(scene.walls, draftCursor)
      : null;
  const islandGhost =
    placingIsland && draftCursor
      ? islandPlaceGhostOutline(draftCursor, islandPlaceSpec)
      : null;

  return (
    <div
      className={`cad-viewport cad-plan${isDragging ? " cad-plan-dragging" : ""}${isMarqueeing ? " cad-plan-marquee-active" : ""}${panActive ? " cad-plan-panning" : ""}${spacePanHeld && !panActive ? " cad-plan-space-pan" : ""}${softClashActive ? " cad-plan-soft-clash-active" : ""}`}
      id="plan-viewport"
      data-soft-clash={softClashActive ? "1" : "0"}
      data-marquee={isMarqueeing ? "1" : "0"}
      data-marquee-additive={
        isMarqueeing && marquee?.additive ? "1" : "0"
      }
      data-space-pan={spacePanHeld ? "1" : "0"}
      data-panning={panActive ? "1" : "0"}
      data-testid="plan-viewport"
    >
      <div className="cad-viewport-title">
        <span id="plan-viewport-title-label">
          Plan - All units with codes and measures
        </span>
        {drawing ||
        annotatingPen ||
        whiteboard ||
        placingInstall ||
        placingReference ||
        placingCameraPath ||
        placingRoomObject ||
        placingDecor ||
        placingCorner ||
        placingIsland ? (
          <span className="cad-viewport-badge">
            {whiteboard
              ? EDIT_MODE_LABELS[mode]
              : mode === "draw-wall"
                ? "Add wall"
                : mode === "draw-false-wall"
                  ? "Add false wall"
                : mode === "draw-room"
                  ? "Add room"
                  : mode === "draw-worktop"
                    ? "Draw worktop"
                    : mode === "draw-tile-rect" || mode === "draw-tile-poly"
                      ? tileDrawModeLabel(mode)
                      : mode === "draw-ceiling-zone"
                        ? "Ceiling height zone"
                      : mode === "draw-section"
                        ? "Section cut"
                        : drawingPipe
                          ? drawPipeModeLabel(pipeMedia, pipeRoute, pipeDiameterMm)
                          : placingCameraPath
                            ? "Camera path"
                          : placingReference
                            ? "Place reference point"
                          : placingIsland
                            ? "Island run"
                          : placingCorner
                            ? "Corner L-snap"
                            : placingDecor
                              ? `Place décor${decorPlaceCode ? `: ${decorPlaceCode}` : ""}`
                              : placingRoomObject
                                ? roomObjectPlaceModeLabel(roomObjectPlace)
                                : `Place ${INSTALL_KIND_LABELS[installPlaceKind]}`}
          </span>
        ) : null}
      </div>
      <svg
        ref={svgRef}
        className={`cad-plan-svg${drawing || annotatingPen || whiteboard || placingInstall || placingReference || placingCameraPath || placingRoomObject || placingDecor || placingCorner || placingIsland ? " cad-drawing" : ""}`}
        width="100%"
        height="100%"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${view.panX} ${view.panY}) scale(${view.scale})`}>
          <g
            transform={`translate(${WORLD_PAD - bounds.minX} ${WORLD_PAD - bounds.minY})`}
          >
            <defs>
              <pattern
                id={hatchPatternId("diagonal")}
                width="40"
                height="40"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="40"
                  stroke="#000"
                  strokeOpacity="0.18"
                  strokeWidth="4"
                />
              </pattern>
              <pattern
                id={hatchPatternId("cross")}
                width="36"
                height="36"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 18 H36 M18 0 V36"
                  stroke="#000"
                  strokeOpacity="0.16"
                  strokeWidth="3"
                  fill="none"
                />
              </pattern>
              <pattern
                id={hatchPatternId("dots")}
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="6" cy="6" r="3" fill="#000" fillOpacity="0.2" />
              </pattern>
              <pattern
                id={hatchPatternId("brick")}
                width="80"
                height="40"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 20 H80 M0 40 H80 M40 0 V20 M0 20 V40 M80 20 V40"
                  stroke="#000"
                  strokeOpacity="0.2"
                  strokeWidth="3"
                  fill="none"
                />
              </pattern>
              <pattern
                id={hatchPatternId("wood-grain")}
                width="60"
                height="24"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 6 Q15 0 30 6 T60 6 M0 18 Q15 12 30 18 T60 18"
                  stroke="#000"
                  strokeOpacity="0.14"
                  strokeWidth="3"
                  fill="none"
                />
              </pattern>
            </defs>

            {/* Floorplan image underlay (scan-to-trace lite) — behind floor/walls */}
            {scene.planUnderlay?.visible !== false &&
            scene.planUnderlay?.dataUrl ? (
              (() => {
                const underlay = scene.planUnderlay!;
                const origin = planUnderlayWorldOrigin(underlay);
                const panEnabled =
                  mode === "pan-underlay" && underlay.locked !== true;
                return (
                  <image
                    id="plan-image-underlay"
                    data-testid="plan-image-underlay"
                    data-locked={underlay.locked ? "true" : "false"}
                    data-offset-x={String(underlay.offsetX ?? 0)}
                    data-offset-y={String(underlay.offsetY ?? 0)}
                    data-mm-per-px={
                      underlay.mmPerPx != null
                        ? String(underlay.mmPerPx)
                        : undefined
                    }
                    href={underlay.dataUrl}
                    x={origin.x}
                    y={origin.y}
                    width={underlay.widthMm}
                    height={underlay.heightMm}
                    opacity={underlay.opacity}
                    preserveAspectRatio="none"
                    pointerEvents={panEnabled ? "all" : "none"}
                    style={panEnabled ? { cursor: "move" } : undefined}
                    onPointerDown={
                      panEnabled
                        ? (ev) => {
                            startUnderlayPanDrag(ev);
                          }
                        : undefined
                    }
                  />
                );
              })()
            ) : null}

            {/* Floor with finish fill + hatch cue */}
            {boundary.polygon ? (() => {
              const room = scene.roomFinishes ?? createDefaultRoomFinishes();
              const hatch = hatchForFinish(room.floor);
              const fill = finishColor(room.floor, "#eceff2");
              const points = polygonPointsAttr(boundary.polygon);
              return (
                <g>
                  <polygon
                    points={points}
                    className="cad-floor"
                    style={{ fill }}
                  />
                  {hatch !== "solid" ? (
                    <polygon
                      points={points}
                      fill={`url(#${hatchPatternId(hatch)})`}
                      pointerEvents="none"
                    />
                  ) : null}
                </g>
              );
            })() : null}

            {/* Drawn plan grid — Global settings gridMm; above floor, under walls */}
            {gridVisible &&
            (planGrid.vertical.length > 0 || planGrid.horizontal.length > 0) ? (
              <g
                id="plan-grid-overlay"
                className="cad-plan-grid"
                pointerEvents="none"
                aria-hidden
              >
                {planGrid.vertical.map((line) => (
                  <line
                    key={`gv-${line.pos}`}
                    x1={line.pos}
                    y1={bounds.minY - WORLD_PAD}
                    x2={line.pos}
                    y2={bounds.maxY + WORLD_PAD}
                    className={
                      line.major
                        ? "cad-plan-grid-line cad-plan-grid-major"
                        : "cad-plan-grid-line"
                    }
                  />
                ))}
                {planGrid.horizontal.map((line) => (
                  <line
                    key={`gh-${line.pos}`}
                    x1={bounds.minX - WORLD_PAD}
                    y1={line.pos}
                    x2={bounds.maxX + WORLD_PAD}
                    y2={line.pos}
                    className={
                      line.major
                        ? "cad-plan-grid-line cad-plan-grid-major"
                        : "cad-plan-grid-line"
                    }
                  />
                ))}
              </g>
            ) : null}

            {/* Walls (segmented around door/window/passage holes) */}
            {layers.walls !== false
              ? scene.walls.map((wall) => {
                  const dx = wall.end.x - wall.start.x;
                  const dy = wall.end.y - wall.start.y;
                  const len = Math.hypot(dx, dy);
                  const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
                  const selected = isIdSelected(wall.id);
                  const clashing =
                    clashIds?.has(wall.id) === true ||
                    softLiveClashIds?.has(wall.id) === true;
                  const solids = wallPlanSolidSegments(wall, scene.objects);
                  const room = scene.roomFinishes ?? createDefaultRoomFinishes();
                  const wf = wallFinish(wall, room);
                  const hatch = hatchForFinish(wf);
                  const fill = selected
                    ? undefined
                    : finishColor(wf, "#6e7781");
                  const hasOverride = wall.finish != null;
                  const handleR = Math.max(wall.thickness * 0.35, 6 * inv);
                  const midX = (wall.start.x + wall.end.x) / 2;
                  const midY = (wall.start.y + wall.end.y) / 2;
                  return (
                    <g key={wall.id} id={`plan-wall-${wall.id}`}>
                      <g
                        transform={`translate(${wall.start.x} ${wall.start.y}) rotate(${ang})`}
                        onPointerDown={(e) => {
                          if (drawing) return;
                          if (tryBeginSpacePan(e)) return;
                          e.stopPropagation();
                          setViewFocus("plan");
                          setSelectedId(wall.id);
                          // Alt-click splits at the click along the wall.
                          if (e.altKey && stage === "room") {
                            const world = clientToWorld(e.clientX, e.clientY);
                            const id = splitWall(wall.id, world);
                            if (id) return;
                          }
                        }}
                      >
                        {solids.map((seg, i) => (
                          <g key={`${wall.id}-seg-${i}`}>
                            <rect
                              x={seg.t0}
                              y={-wall.thickness / 2}
                              width={Math.max(1, seg.t1 - seg.t0)}
                              height={wall.thickness}
                              className={[
                                "cad-wall",
                                wall.boundary === "virtual"
                                  ? "cad-wall-virtual"
                                  : "",
                                isFalseWall(wall) ? "cad-wall-partition" : "",
                                selected ? "cad-selected" : "",
                                clashing ? "cad-clash" : "",
                                hasOverride ? "cad-wall-finish-override" : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                              data-wall-role={
                                wall.boundary === "virtual"
                                  ? "virtual"
                                  : isFalseWall(wall)
                                    ? "partition"
                                    : "perimeter"
                              }
                              style={
                                fill && wall.boundary !== "virtual"
                                  ? { fill }
                                  : undefined
                              }
                            />
                            {!selected &&
                            wall.boundary !== "virtual" &&
                            hatch !== "solid" ? (
                              <rect
                                x={seg.t0}
                                y={-wall.thickness / 2}
                                width={Math.max(1, seg.t1 - seg.t0)}
                                height={wall.thickness}
                                className="cad-wall-finish-hatch"
                                fill={`url(#${hatchPatternId(hatch)})`}
                                pointerEvents="none"
                              />
                            ) : null}
                          </g>
                        ))}
                        {selected ? (
                          <text
                            className="cad-wall-survey-len"
                            x={len / 2}
                            y={-wall.thickness / 2 - 40}
                            textAnchor="middle"
                            dominantBaseline="auto"
                          >
                            {formatLengthFromSettings(len)}
                          </text>
                        ) : null}
                      </g>
                      {hasOverride && wall.boundary !== "virtual" ? (
                        <circle
                          id={`plan-wall-finish-cue-${wall.id}`}
                          className="cad-wall-finish-cue"
                          cx={midX}
                          cy={midY}
                          r={Math.max(wall.thickness * 0.12, 4.5 * inv)}
                          fill={finishColor(wf, "#6e7781")}
                          pointerEvents="none"
                        />
                      ) : null}
                      {selected && !drawing && stage === "room" ? (
                        <g className="cad-wall-endpoints">
                          <circle
                            className="cad-wall-endpoint"
                            cx={wall.start.x}
                            cy={wall.start.y}
                            r={handleR}
                            onPointerDown={(e) =>
                              startWallEndpointDrag(e, wall, "start")
                            }
                          />
                          <circle
                            className="cad-wall-endpoint"
                            cx={wall.end.x}
                            cy={wall.end.y}
                            r={handleR}
                            onPointerDown={(e) =>
                              startWallEndpointDrag(e, wall, "end")
                            }
                          />
                        </g>
                      ) : null}
                      {isFalseWall(wall) && layers.walls !== false
                        ? (() => {
                            const pts = falseWallDepthPreviewPointsAttr(wall);
                            if (!pts) return null;
                            return (
                              <polygon
                                id={`plan-false-wall-depth-${wall.id}`}
                                className="cad-false-wall-depth-preview"
                                points={pts}
                                pointerEvents="none"
                              >
                                <title>{FALSE_WALLS_HONESTY}</title>
                              </polygon>
                            );
                          })()
                        : null}
                    </g>
                  );
                })
              : null}

            {/* Compact wall identifiers (Winner: black disk + white index) */}
            {layers.walls !== false
              ? scene.walls.map((wall, wallIdx) => {
                  if (wall.boundary === "virtual") return null;
                  const midX = (wall.start.x + wall.end.x) / 2;
                  const midY = (wall.start.y + wall.end.y) / 2;
                  const r = Math.max(7 * inv, 5);
                  return (
                    <g
                      key={`wall-id-${wall.id}`}
                      className="cad-wall-id"
                      transform={`translate(${midX} ${midY})`}
                      pointerEvents="none"
                    >
                      <circle r={r} className="cad-wall-id-disk" />
                      <text
                        y={r * 0.35}
                        className="cad-wall-id-label"
                        style={{ fontSize: Math.max(8 * inv, 7) }}
                      >
                        {wallIdx + 1}
                      </text>
                    </g>
                  );
                })
              : null}

            {/* Tile area plan strips + floor polygons */}
            {layers.tiles !== false
              ? (scene.tileAreas ?? []).map((tile) => {
                  const selected = isIdSelected(tile.id);
                  const hatch = hatchForFinish(tile.finish);
                  const fill = finishColor(tile.finish, "#9aa3ad");
                  if (isFloorTile(tile)) {
                    const poly = floorTilePlanPolygon(tile);
                    if (!poly) return null;
                    return (
                      <g
                        key={tile.id}
                        onPointerDown={(e) => {
                          if (drawing) return;
                          e.stopPropagation();
                          setSelectedId(tile.id);
                        }}
                      >
                        <polygon
                          points={polygonPointsAttr(poly)}
                          className={
                            selected
                              ? "cad-tile-area cad-tile-floor cad-selected"
                              : "cad-tile-area cad-tile-floor"
                          }
                          style={{ fill, fillOpacity: 0.55 }}
                        />
                        {hatch !== "solid" ? (
                          <polygon
                            points={polygonPointsAttr(poly)}
                            fill={`url(#${hatchPatternId(hatch)})`}
                            pointerEvents="none"
                          />
                        ) : null}
                      </g>
                    );
                  }
                  const wall = scene.walls.find((w) => w.id === tile.wallId);
                  if (!wall) return null;
                  const quad = tileAreaPlanQuad(wall, tile);
                  if (!quad) return null;
                  return (
                    <g
                      key={tile.id}
                      transform={`translate(${quad.x} ${quad.y}) rotate(${quad.angleDeg})`}
                      onPointerDown={(e) => {
                        if (drawing) return;
                        e.stopPropagation();
                        setSelectedId(tile.id);
                      }}
                    >
                      <rect
                        x={0}
                        y={-quad.height / 2}
                        width={quad.width}
                        height={quad.height}
                        className={
                          selected
                            ? "cad-tile-area cad-selected"
                            : "cad-tile-area"
                        }
                        style={{ fill }}
                      />
                      {hatch !== "solid" ? (
                        <rect
                          x={0}
                          y={-quad.height / 2}
                          width={quad.width}
                          height={quad.height}
                          fill={`url(#${hatchPatternId(hatch)})`}
                          pointerEvents="none"
                        />
                      ) : null}
                    </g>
                  );
                })
              : null}

            {/* Feature panels / dado / picture rails / wall skirting */}
            {layers.wallFeatures !== false
              ? (scene.wallFeatures ?? []).flatMap((feat) => {
                  const wall = scene.walls.find((w) => w.id === feat.wallId);
                  if (!wall) return [];
                  const spans = wallFeatureDrawSpans(
                    wall,
                    feat,
                    scene.objects,
                  );
                  const selected = isIdSelected(feat.id);
                  const fill =
                    feat.color ?? finishColor(feat.finish, "#b8956a");
                  return spans.map((span, si) => {
                    const quad = wallFeaturePlanQuad(wall, {
                      alongMm: span.alongMm,
                      widthMm: span.widthMm,
                      depthMm: feat.depthMm,
                    });
                    if (!quad) return null;
                    return (
                      <g
                        key={`${feat.id}-${si}`}
                        transform={`translate(${quad.x} ${quad.y}) rotate(${quad.angleDeg})`}
                        onPointerDown={(e) => {
                          if (drawing) return;
                          e.stopPropagation();
                          setSelectedId(feat.id);
                        }}
                      >
                        <rect
                          x={0}
                          y={-quad.height / 2}
                          width={quad.width}
                          height={quad.height}
                          className={
                            selected
                              ? "cad-wall-feature cad-selected"
                              : "cad-wall-feature"
                          }
                          style={{ fill }}
                          data-kind={feat.kind}
                          data-testid={
                            feat.kind === "wallSkirting"
                              ? `plan-wall-skirting-${feat.id}`
                              : undefined
                          }
                        />
                      </g>
                    );
                  });
                })
              : null}

            {/* Ghost at drag-start pose (turns red on soft live clash) */}
            {objDrag
              ? objDrag.ids.map((gid) => {
                  const obj = scene.objects.find((o) => o.id === gid);
                  const origin = objDrag.origins[gid];
                  if (!obj || !origin) return null;
                  return (
                    <g
                      key={`ghost-${gid}`}
                      id={
                        gid === objDrag.id
                          ? "plan-drag-ghost"
                          : `plan-drag-ghost-${gid}`
                      }
                      transform={`translate(${origin.x} ${origin.y}) rotate(${obj.rotYDeg})`}
                      pointerEvents="none"
                      data-soft-clash={softClashActive ? "1" : "0"}
                      data-drag-group={objDrag.ids.length > 1 ? "1" : "0"}
                    >
                      <rect
                        width={obj.width}
                        height={obj.depth}
                        className={[
                          "cad-plan-ghost",
                          softClashActive ? "cad-plan-ghost-clash" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      />
                    </g>
                  );
                })
              : null}

            {/* Rubber-band multi-select box (Wave 12 · Lane 2) */}
            {marqueeRect ? (
              <rect
                id="plan-rubber-band"
                data-testid="plan-rubber-band"
                data-additive={marquee?.additive ? "1" : "0"}
                x={marqueeRect.minX}
                y={marqueeRect.minY}
                width={Math.max(0, marqueeRect.maxX - marqueeRect.minX)}
                height={Math.max(0, marqueeRect.maxY - marqueeRect.minY)}
                className={[
                  "cad-plan-rubber-band",
                  marquee?.additive ? "cad-plan-rubber-band-additive" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                pointerEvents="none"
              />
            ) : null}

            {/* Furniture aisle clearance bands (under objects; non-interactive) */}
            {layers.clearances !== false
              ? scene.objects.map((obj) => {
                  const band = furnitureClearanceBand(
                    obj,
                    resolveSceneAisleClearanceMm(obj),
                  );
                  if (!band) return null;
                  return (
                    <g
                      key={`clearance-${obj.id}`}
                      id={`plan-clearance-${obj.id}`}
                      className="cad-plan-clearance"
                      transform={objectTransform(obj)}
                      pointerEvents="none"
                      data-clearance-mm={band.depthMm}
                      data-host-id={obj.id}
                    >
                      <title>{FURNITURE_CLEARANCE_HONESTY}</title>
                      <rect
                        x={band.local.x}
                        y={band.local.y}
                        width={band.local.width}
                        height={band.local.height}
                        className="cad-clearance-band"
                      />
                      <text
                        x={band.local.x + band.local.width / 2}
                        y={
                          band.local.y +
                          band.local.height / 2 +
                          labelFs * 0.35
                        }
                        className="cad-clearance-label"
                        style={{ fontSize: labelFs }}
                      >
                        {`${band.depthMm} mm aisle`}
                      </text>
                    </g>
                  );
                })
              : null}

            {/* Objects */}
            {scene.objects.map((obj) => {
              if (!isObjectLayerVisible(obj)) return null;
              const selected = isIdSelected(obj.id);
              const softClashing = softLiveClashIds?.has(obj.id) === true;
              const clashing =
                layoutClashIds.has(obj.id) ||
                clashIds?.has(obj.id) === true ||
                softClashing;
              const dragging = objDrag?.ids.includes(obj.id) === true;
              const dragClashCls =
                dragging && softClashing ? "cad-soft-clash" : "";
              if (obj.kind === "door") {
                const swing =
                  layers.swings !== false ? planSwingArcForObject(obj) : null;
                return (
                  <g
                    key={obj.id}
                    id={`plan-door-${obj.id}`}
                    transform={objectTransform(obj)}
                    data-swing-side={swing?.side ?? obj.swing ?? "left"}
                  >
                    <rect
                      width={obj.width}
                      height={Math.max(40, obj.depth)}
                      className={[
                        "cad-door",
                        selected ? "cad-selected" : "",
                        clashing ? "cad-clash" : "",
                        dragging ? "cad-plan-obj-dragging" : "",
                        dragClashCls,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onPointerDown={(e) => startObjectDrag(e, obj)}
                    />
                    {swing ? (
                      <g
                        id={`plan-swing-${obj.id}`}
                        className="cad-plan-swing"
                        data-swing-kind="door"
                        data-swing-side={swing.side}
                        pointerEvents="none"
                      >
                        <title>{PLAN_SWING_ARCS_HONESTY}</title>
                        <path
                          d={swing.d}
                          className="cad-door-swing"
                          fill="none"
                        />
                      </g>
                    ) : null}
                    {obj.sku ? (
                      <text
                        x={obj.width / 2}
                        y={-12 * inv}
                        className="cad-label"
                        style={{ fontSize: labelFs }}
                      >
                        {obj.sku}
                      </text>
                    ) : null}
                  </g>
                );
              }
              if (obj.kind === "window") {
                const d = Math.max(40, obj.depth);
                return (
                  <g key={obj.id} transform={objectTransform(obj)}>
                    <rect
                      width={obj.width}
                      height={d}
                      className={[
                        "cad-window-opening",
                        selected ? "cad-selected" : "",
                        dragging ? "cad-plan-obj-dragging" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onPointerDown={(e) => startObjectDrag(e, obj)}
                    />
                    <line
                      x1={0}
                      y1={d / 2}
                      x2={obj.width}
                      y2={d / 2}
                      className="cad-window-glass"
                    />
                    {obj.sku ? (
                      <text
                        x={obj.width / 2}
                        y={-12 * inv}
                        className="cad-label"
                        style={{ fontSize: labelFs }}
                      >
                        {obj.sku}
                      </text>
                    ) : null}
                  </g>
                );
              }
              if (obj.kind === "niche") {
                const d = Math.max(40, obj.depth);
                return (
                  <g key={obj.id} transform={objectTransform(obj)}>
                    <rect
                      width={obj.width}
                      height={d}
                      className={[
                        "cad-niche-opening",
                        selected ? "cad-selected" : "",
                        dragging ? "cad-plan-obj-dragging" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onPointerDown={(e) => startObjectDrag(e, obj)}
                    />
                    <rect
                      x={4}
                      y={4}
                      width={Math.max(1, obj.width - 8)}
                      height={Math.max(1, d - 8)}
                      className="cad-niche-recess"
                      pointerEvents="none"
                    />
                    {obj.sku ? (
                      <text
                        x={obj.width / 2}
                        y={-12 * inv}
                        className="cad-label"
                        style={{ fontSize: labelFs }}
                      >
                        {obj.sku}
                      </text>
                    ) : null}
                  </g>
                );
              }
              if (obj.kind === "worktop") {
                const pts =
                  obj.outline && obj.outline.length >= 3
                    ? obj.outline.map((p) => `${p.x},${p.y}`).join(" ")
                    : null;
                const cls = [
                  "cad-obj cad-obj-worktop",
                  selected ? "cad-selected" : "",
                  dragging ? "cad-plan-obj-dragging" : "",
                  dragClashCls,
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <g key={obj.id}>
                    {pts ? (
                      <polygon
                        points={pts}
                        fill={obj.color ?? "#6e757c"}
                        className={cls}
                        onPointerDown={(e) => startObjectDrag(e, obj)}
                      />
                    ) : (
                      <rect
                        x={obj.x}
                        y={obj.y}
                        width={obj.width}
                        height={obj.depth}
                        fill={obj.color ?? "#6e757c"}
                        className={cls}
                        onPointerDown={(e) => startObjectDrag(e, obj)}
                      />
                    )}
                    {(obj.cutouts ?? []).map((c) => {
                      const cue = cutoutPlanCue(c);
                      return (
                        <g
                          key={c.id}
                          className="cad-worktop-cutout-group"
                          pointerEvents="none"
                        >
                          <rect
                            x={c.minX}
                            y={c.minY}
                            width={Math.max(1, c.maxX - c.minX)}
                            height={Math.max(1, c.maxY - c.minY)}
                            className={`cad-worktop-cutout cad-worktop-cutout-${c.purpose === "Sink" ? "sink" : "hob"}`}
                          />
                          {cue.inset ? (
                            <rect
                              x={cue.inset.minX}
                              y={cue.inset.minY}
                              width={Math.max(
                                1,
                                cue.inset.maxX - cue.inset.minX,
                              )}
                              height={Math.max(
                                1,
                                cue.inset.maxY - cue.inset.minY,
                              )}
                              className="cad-worktop-cutout-inset"
                            />
                          ) : null}
                          {cue.divider ? (
                            <line
                              x1={cue.divider.a.x}
                              y1={cue.divider.a.y}
                              x2={cue.divider.b.x}
                              y2={cue.divider.b.y}
                              className="cad-worktop-cutout-divider"
                            />
                          ) : null}
                          <text
                            x={cue.cx}
                            y={cue.cy}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            className="cad-worktop-cutout-label"
                            style={{ fontSize: labelFs * 0.85 }}
                          >
                            {cue.label}
                            {c.code ? ` · ${c.code}` : ""}
                          </text>
                        </g>
                      );
                    })}
                    {(obj.joints ?? []).map((j) =>
                      j.style === "dovetail" ? (
                        <polyline
                          key={j.id}
                          points={dovetailMarkPolyline(
                            j.a,
                            j.b,
                            j.overlapMm,
                          )
                            .map((p) => `${p.x},${p.y}`)
                            .join(" ")}
                          className="cad-worktop-joint cad-worktop-joint-dovetail"
                          fill="none"
                          pointerEvents="none"
                        />
                      ) : (
                        <line
                          key={j.id}
                          x1={j.a.x}
                          y1={j.a.y}
                          x2={j.b.x}
                          y2={j.b.y}
                          className="cad-worktop-joint"
                          pointerEvents="none"
                        />
                      ),
                    )}
                    {(obj.waterfalls ?? []).map((w) => {
                      const fp = waterfallPlanFootprint(obj, w);
                      return (
                        <rect
                          key={w.id}
                          x={fp.minX}
                          y={fp.minY}
                          width={Math.max(1, fp.maxX - fp.minX)}
                          height={Math.max(1, fp.maxY - fp.minY)}
                          className="cad-worktop-waterfall"
                          pointerEvents="none"
                        />
                      );
                    })}
                    {(obj.sideboards ?? []).map((s) => {
                      const fp = sideboardPlanFootprint(obj, s);
                      const mark =
                        s.dovetail
                          ? (() => {
                              const seg = worktopEdgeSegment(obj, s.edge);
                              return dovetailMarkPolyline(
                                seg.a,
                                seg.b,
                                s.dovetailOverlapMm,
                              );
                            })()
                          : null;
                      return (
                        <g key={s.id}>
                          <rect
                            x={fp.minX}
                            y={fp.minY}
                            width={Math.max(1, fp.maxX - fp.minX)}
                            height={Math.max(1, fp.maxY - fp.minY)}
                            className={
                              s.dovetail
                                ? "cad-worktop-sideboard cad-worktop-sideboard-dovetail"
                                : "cad-worktop-sideboard"
                            }
                            pointerEvents="none"
                          />
                          {mark ? (
                            <polyline
                              points={mark
                                .map((p) => `${p.x},${p.y}`)
                                .join(" ")}
                              className="cad-worktop-joint cad-worktop-joint-dovetail"
                              fill="none"
                              pointerEvents="none"
                            />
                          ) : null}
                        </g>
                      );
                    })}
                    {edgeProfileCueEdges(obj).map((edge) => {
                      const cue = edgeProfilePlanCue(obj, edge);
                      if (!cue) return null;
                      return (
                        <polyline
                          key={`edge-profile-${obj.id}-${edge}`}
                          points={cue.points
                            .map((p) => `${p.x},${p.y}`)
                            .join(" ")}
                          className={`cad-worktop-edge-profile cad-worktop-edge-profile-${cue.kind}`}
                          fill="none"
                          pointerEvents="none"
                        />
                      );
                    })}
                    {obj.sku ||
                    obj.edgeProfile?.code ||
                    obj.splash?.code ||
                    (obj.cutouts ?? []).some((c) => c.code) ? (
                      <text
                        x={obj.x + obj.width / 2}
                        y={obj.y + obj.depth / 2 + labelFs * 0.35}
                        className="cad-label"
                        style={{ fontSize: labelFs }}
                      >
                        {[
                          obj.sku,
                          obj.edgeProfile?.code,
                          obj.splash?.code,
                          ...(obj.cutouts ?? [])
                            .map((c) => c.code)
                            .filter(Boolean),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </text>
                    ) : null}
                  </g>
                );
              }
              if (isLightFixtureKind(obj.kind)) {
                const fill = resolveLightColor(obj);
                const off = obj.lightEnabled === false;
                const cx = obj.width / 2;
                const cy = obj.depth / 2;
                const r = Math.max(18, Math.min(obj.width, obj.depth) / 2);
                const strip =
                  obj.kind === "underCabinetLight" ||
                  obj.kind === "plinthLight" ||
                  obj.kind === "handleLed" ||
                  obj.kind === "underShelfLight";
                return (
                  <g
                    key={obj.id}
                    transform={objectTransform(obj)}
                    className={[
                      "cad-light-symbol",
                      `cad-light-symbol-${obj.kind}`,
                      selected ? "cad-selected" : "",
                      dragging ? "cad-plan-obj-dragging" : "",
                      off ? "cad-light-off" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onPointerDown={(e) => startObjectDrag(e, obj)}
                  >
                    {strip ? (
                      <rect
                        width={obj.width}
                        height={Math.max(20, obj.depth)}
                        fill={fill}
                        className={`cad-obj cad-obj-${obj.kind}`}
                      />
                    ) : (
                      <>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={fill}
                          className={`cad-obj cad-obj-${obj.kind}`}
                        />
                        <line x1={cx} y1={cy - r - 10} x2={cx} y2={cy - r - 2} className="cad-light-ray" />
                        <line x1={cx} y1={cy + r + 2} x2={cx} y2={cy + r + 10} className="cad-light-ray" />
                        <line x1={cx - r - 10} y1={cy} x2={cx - r - 2} y2={cy} className="cad-light-ray" />
                        <line x1={cx + r + 2} y1={cy} x2={cx + r + 10} y2={cy} className="cad-light-ray" />
                      </>
                    )}
                    {obj.sku ? (
                      <text
                        x={cx}
                        y={cy + labelFs * 0.35}
                        className="cad-label"
                        style={{ fontSize: labelFs }}
                      >
                        {obj.sku}
                      </text>
                    ) : null}
                  </g>
                );
              }
              const planLabel =
                obj.kind === "mesh"
                  ? (obj.name.length > 18
                      ? `${obj.name.slice(0, 16)}…`
                      : obj.name)
                  : isCoveringKind(obj.kind)
                    ? coveringPlanLabel(obj)
                    : obj.sku;
              if (isCoveringKind(obj.kind)) {
                const run = isCoveringRun(obj);
                return (
                  <g key={obj.id} transform={objectTransform(obj)}>
                    <rect
                      width={obj.width}
                      height={obj.depth}
                      fill={obj.color ?? "#d0d5db"}
                      className={[
                        `cad-obj cad-obj-${obj.kind}`,
                        run ? "cad-obj-covering-run" : "",
                        selected ? "cad-selected" : "",
                        clashing ? "cad-clash" : "",
                        dragging ? "cad-plan-obj-dragging" : "",
                        dragClashCls,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onPointerDown={(e) => startObjectDrag(e, obj)}
                    />
                    {run ? (
                      <line
                        x1={0}
                        y1={2}
                        x2={obj.width}
                        y2={2}
                        className="cad-covering-run-cue"
                        pointerEvents="none"
                      />
                    ) : null}
                    {planLabel ? (
                      <text
                        x={obj.width / 2}
                        y={obj.depth / 2 + labelFs * 0.35}
                        className={[
                          "cad-label",
                          run ? "cad-covering-run-label" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        style={{ fontSize: labelFs }}
                      >
                        {planLabel}
                      </text>
                    ) : null}
                  </g>
                );
              }
              const cornerL =
                (obj.kind === "cabinet" || obj.kind === "island") &&
                obj.outline &&
                obj.outline.length >= 6 &&
                isCornerCabinetLike(obj);
              if (cornerL) {
                const pts = obj.outline!.map((p) => `${p.x},${p.y}`).join(" ");
                const cx =
                  obj.outline!.reduce((s, p) => s + p.x, 0) /
                  obj.outline!.length;
                const cy =
                  obj.outline!.reduce((s, p) => s + p.y, 0) /
                  obj.outline!.length;
                return (
                  <g key={obj.id}>
                    <polygon
                      points={pts}
                      fill={obj.color ?? "#d0d5db"}
                      className={[
                        `cad-obj cad-obj-${obj.kind} cad-obj-corner-l`,
                        selected ? "cad-selected" : "",
                        clashing ? "cad-clash" : "",
                        dragging ? "cad-plan-obj-dragging" : "",
                        dragClashCls,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onPointerDown={(e) => startObjectDrag(e, obj)}
                    />
                    {planLabel ? (
                      <text
                        x={cx}
                        y={cy + labelFs * 0.35}
                        className="cad-label"
                        style={{ fontSize: labelFs }}
                      >
                        {planLabel}
                      </text>
                    ) : null}
                  </g>
                );
              }
              const planSwing =
                layers.swings !== false &&
                (obj.kind === "appliance" ||
                  obj.kind === "cabinet" ||
                  obj.kind === "island")
                  ? planSwingArcForObject(obj)
                  : null;
              return (
                <g
                  key={obj.id}
                  id={
                    obj.kind === "appliance"
                      ? `plan-appliance-${obj.id}`
                      : obj.kind === "cabinet" || obj.kind === "island"
                        ? `plan-${obj.kind}-${obj.id}`
                        : undefined
                  }
                  transform={objectTransform(obj)}
                  data-swing-side={planSwing?.side}
                  data-swing-depth={planSwing?.depthMm}
                >
                  <rect
                    width={obj.width}
                    height={obj.depth}
                    fill={obj.color ?? "#d0d5db"}
                    className={[
                      `cad-obj cad-obj-${obj.kind}`,
                      selected ? "cad-selected" : "",
                      clashing ? "cad-clash" : "",
                      dragging ? "cad-plan-obj-dragging" : "",
                      dragClashCls,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onPointerDown={(e) => startObjectDrag(e, obj)}
                  />
                  {planSwing ? (
                    <g
                      id={`plan-swing-${obj.id}`}
                      className={[
                        "cad-plan-swing",
                        planSwing.kind === "cabinet"
                          ? "cad-cabinet-swing"
                          : "cad-appliance-swing",
                      ].join(" ")}
                      data-swing-kind={planSwing.kind}
                      data-swing-side={planSwing.side}
                      data-swing-depth={planSwing.depthMm}
                      pointerEvents="none"
                    >
                      <title>{PLAN_SWING_ARCS_HONESTY}</title>
                      <path
                        d={planSwing.d}
                        className={
                          planSwing.kind === "cabinet"
                            ? "cad-cabinet-swing-arc"
                            : "cad-appliance-swing-arc"
                        }
                        fill="none"
                      />
                      <circle
                        cx={planSwing.hinge.x}
                        cy={planSwing.hinge.y}
                        r={Math.max(8, planSwing.handle?.r ?? 12) * 0.45}
                        className={
                          planSwing.kind === "cabinet"
                            ? "cad-cabinet-swing-hinge"
                            : "cad-appliance-swing-hinge"
                        }
                      />
                      {planSwing.handle ? (
                        <circle
                          cx={planSwing.handle.x}
                          cy={planSwing.handle.y}
                          r={planSwing.handle.r}
                          className={
                            planSwing.kind === "cabinet"
                              ? "cad-cabinet-swing-handle"
                              : "cad-appliance-swing-handle"
                          }
                        />
                      ) : null}
                    </g>
                  ) : null}
                  {planLabel ? (
                    <text
                      x={obj.width / 2}
                      y={obj.depth / 2 + labelFs * 0.35}
                      className="cad-label"
                      style={{ fontSize: labelFs }}
                    >
                      {planLabel}
                    </text>
                  ) : null}
                </g>
              );
            })}

            {/* Run flush-front guide for multi-selected cabinets / island runs */}
            {runGuide ? (
              <line
                x1={runGuide[0]!.x}
                y1={runGuide[0]!.y}
                x2={runGuide[1]!.x}
                y2={runGuide[1]!.y}
                className={
                  runGuideIsIsland
                    ? "cad-run-front-guide cad-island-run-front-guide"
                    : "cad-run-front-guide"
                }
                pointerEvents="none"
              />
            ) : null}

            {/* Corner L-snap ghost */}
            {cornerGhost ? (
              <g className="cad-corner-ghost" pointerEvents="none">
                <polygon
                  points={cornerGhost.outline
                    .map((p) => `${p.x},${p.y}`)
                    .join(" ")}
                  className="cad-corner-ghost-poly"
                />
                <circle
                  cx={cornerGhost.corner.point.x}
                  cy={cornerGhost.corner.point.y}
                  r={10 * inv}
                  className="cad-corner-ghost-pivot"
                />
              </g>
            ) : null}

            {/* Island / freestanding run place ghost */}
            {islandGhost ? (
              <g className="cad-island-ghost" pointerEvents="none">
                <polygon
                  points={islandGhost.outline
                    .map((p) => `${p.x},${p.y}`)
                    .join(" ")}
                  className="cad-island-ghost-poly"
                />
                {islandGhost.dividers.map((div, i) => (
                  <line
                    key={`island-div-${i}`}
                    x1={div[0]!.x}
                    y1={div[0]!.y}
                    x2={div[1]!.x}
                    y2={div[1]!.y}
                    className="cad-island-ghost-divider"
                  />
                ))}
                <circle
                  cx={draftCursor!.x}
                  cy={draftCursor!.y}
                  r={8 * inv}
                  className="cad-island-ghost-pivot"
                />
              </g>
            ) : null}

            {/* Flat ceiling height zones + sloping pitch annotation */}
            {layers.ceilingZones !== false
              ? (scene.ceilingHeightZones ?? []).map((zone) => {
                  const selected = isIdSelected(zone.id);
                  const cue = ceilingZonePlanCue(zone);
                  const fs = Math.max(annFs * 1.05, 12 * inv);
                  const hr = Math.max(18 * inv, 40);
                  const cx = cue.cx;
                  const cy = cue.cy;
                  const handles: {
                    id: CeilingZoneHandle;
                    x: number;
                    y: number;
                    cursor: string;
                  }[] = [
                    { id: "minXminY", x: cue.minX, y: cue.minY, cursor: "nwse-resize" },
                    { id: "maxXminY", x: cue.maxX, y: cue.minY, cursor: "nesw-resize" },
                    { id: "minXmaxY", x: cue.minX, y: cue.maxY, cursor: "nesw-resize" },
                    { id: "maxXmaxY", x: cue.maxX, y: cue.maxY, cursor: "nwse-resize" },
                    { id: "minX", x: cue.minX, y: cy, cursor: "ew-resize" },
                    { id: "maxX", x: cue.maxX, y: cy, cursor: "ew-resize" },
                    { id: "minY", x: cx, y: cue.minY, cursor: "ns-resize" },
                    { id: "maxY", x: cx, y: cue.maxY, cursor: "ns-resize" },
                  ];
                  return (
                    <g
                      key={zone.id}
                      id={`ceiling-height-zone-${zone.id}`}
                      data-testid={`ceiling-height-zone-${zone.id}`}
                      data-zone-kind="flat"
                      data-height-mm={Math.round(zone.heightMm)}
                      className={
                        selected
                          ? "cad-ceiling-zone cad-selected"
                          : "cad-ceiling-zone"
                      }
                      onPointerDown={(e) => {
                        if (drawing || whiteboard || placingInstall) return;
                        const raw = clientToWorld(e.clientX, e.clientY);
                        const objHit = hitTestObject(
                          getCadScene().objects,
                          raw.x,
                          raw.y,
                        );
                        if (objHit) {
                          startObjectDrag(e, objHit);
                          return;
                        }
                        startCeilingZoneDrag(e, zone, "move");
                      }}
                    >
                      <rect
                        x={cue.minX}
                        y={cue.minY}
                        width={cue.maxX - cue.minX}
                        height={cue.maxY - cue.minY}
                        className="cad-ceiling-zone-rect"
                      />
                      <text
                        x={cue.cx}
                        y={cue.cy}
                        className="cad-ceiling-zone-label"
                        style={{ fontSize: fs }}
                      >
                        {cue.label}
                      </text>
                      {selected
                        ? handles.map((h) => (
                            <rect
                              key={h.id}
                              x={h.x - hr / 2}
                              y={h.y - hr / 2}
                              width={hr}
                              height={hr}
                              className="cad-ceiling-zone-handle"
                              data-testid={`ceiling-zone-handle-${h.id}-${zone.id}`}
                              data-handle={h.id}
                              style={{ cursor: h.cursor }}
                              onPointerDown={(e) => {
                                if (drawing || whiteboard) return;
                                startCeilingZoneDrag(e, zone, h.id);
                              }}
                            />
                          ))
                        : null}
                    </g>
                  );
                })
              : null}
            {(() => {
              const pitch = planPitchAnnotation(scene);
              if (!pitch) return null;
              const fs = Math.max(annFs * 1.1, 14 * inv);
              return (
                <g
                  className="cad-pitch-annotation"
                  id="plan-pitch-annotation"
                  data-testid="plan-pitch-annotation"
                  pointerEvents="none"
                >
                  <line
                    x1={pitch.from.x}
                    y1={pitch.from.y}
                    x2={pitch.to.x}
                    y2={pitch.to.y}
                    className="cad-pitch-arrow"
                  />
                  <polygon
                    points={`${pitch.to.x},${pitch.to.y} ${pitch.to.x - 40 * inv},${pitch.to.y - 18 * inv} ${pitch.to.x - 40 * inv},${pitch.to.y + 18 * inv}`}
                    className="cad-pitch-arrowhead"
                  />
                  <text
                    x={pitch.mid.x}
                    y={pitch.mid.y - 20 * inv}
                    className="cad-pitch-label"
                    style={{ fontSize: fs }}
                  >
                    {pitch.label}
                  </text>
                </g>
              );
            })()}

            {/* Whiteboard annotations (plan view) */}
            {layers.annotations !== false
              ? scene.annotations
                  .filter((a) => resolveAnnotationView(a) === "plan")
                  .map((a) => (
                    <WhiteboardMark
                      key={a.id}
                      a={a}
                      selected={isIdSelected(a.id)}
                      annFs={annFs}
                      inv={inv}
                      onSelect={() => {
                        if (drawing || whiteboard || placingInstall) return;
                        setSelectedId(a.id);
                      }}
                    />
                  ))
              : null}

            {/* Pipe / service runs */}
            {layers.install !== false
              ? (scene.pipeRuns ?? []).map((pipe) => {
                  if (pipe.points.length < 2) return null;
                  const selected = isIdSelected(pipe.id);
                  const pts = pipe.points
                    .map((p) => `${p.x},${p.y}`)
                    .join(" ");
                  const mid = pipe.points[Math.floor(pipe.points.length / 2)]!;
                  const strokeW = Math.max(
                    8 * inv,
                    Math.min(pipe.diameterMm * 0.9, 36 * inv),
                  );
                  return (
                    <g
                      key={pipe.id}
                      className={
                        selected
                          ? "cad-pipe-run cad-selected"
                          : "cad-pipe-run"
                      }
                      onPointerDown={(e) => {
                        if (drawing || placingInstall || drawingPipe) return;
                        e.stopPropagation();
                        setSelectedId(pipe.id);
                      }}
                    >
                      <polyline
                        points={pts}
                        className={`cad-pipe-line cad-pipe-${pipe.media}`}
                        style={{
                          stroke: pipeMediaStroke(pipe.media),
                          strokeWidth: strokeW,
                        }}
                        fill="none"
                      />
                      <text
                        x={mid.x}
                        y={mid.y - installFs}
                        className="cad-pipe-label"
                        style={{ fontSize: installFs * 0.9 }}
                      >
                        {pipe.media.toUpperCase()} Ø{pipe.diameterMm} ·{" "}
                        {Math.round(pipeLengthMm(pipe.points))}
                      </text>
                    </g>
                  );
                })
              : null}

            {/* Install / electrical / plumbing symbols */}
            {layers.install !== false
              ? (scene.installSymbols ?? []).map((sym) => {
                  const pos = resolveInstallWorldPos(sym, scene.walls);
                  const selected = isIdSelected(sym.id);
                  const mount = resolveInstallMount(sym);
                  const isCeil = mount === "ceiling";
                  const isFloor = mount === "floor";
                  return (
                    <g
                      key={sym.id}
                      className={
                        selected
                          ? "cad-install-symbol cad-selected"
                          : "cad-install-symbol"
                      }
                      transform={`translate(${pos.x} ${pos.y})`}
                      onPointerDown={(e) => {
                        if (drawing || placingInstall || drawingPipe) return;
                        e.stopPropagation();
                        setSelectedId(sym.id);
                      }}
                    >
                      {isCeil ? (
                        <rect
                          x={-installSymR}
                          y={-installSymR}
                          width={installSymR * 2}
                          height={installSymR * 2}
                          rx={installSymR * 0.25}
                          className={`cad-install-disk cad-install-${sym.kind} cad-install-ceiling`}
                        />
                      ) : (
                        <circle
                          r={installSymR}
                          className={`cad-install-disk cad-install-${sym.kind}${isFloor ? " cad-install-floor" : ""}`}
                        />
                      )}
                      {sym.kind === "drain" || sym.kind === "floorDrain" ? (
                        <>
                          <line
                            x1={-installSymR * 0.55}
                            y1={-installSymR * 0.55}
                            x2={installSymR * 0.55}
                            y2={installSymR * 0.55}
                            className="cad-install-mark"
                          />
                          <line
                            x1={installSymR * 0.55}
                            y1={-installSymR * 0.55}
                            x2={-installSymR * 0.55}
                            y2={installSymR * 0.55}
                            className="cad-install-mark"
                          />
                          {sym.kind === "floorDrain" ? (
                            <circle
                              r={installSymR * 0.35}
                              className="cad-install-mark"
                              fill="none"
                            />
                          ) : null}
                        </>
                      ) : null}
                      {sym.kind === "floorSupply" ? (
                        <>
                          <line
                            x1={0}
                            y1={-installSymR * 0.55}
                            x2={0}
                            y2={installSymR * 0.55}
                            className="cad-install-mark"
                          />
                          <line
                            x1={-installSymR * 0.55}
                            y1={0}
                            x2={installSymR * 0.55}
                            y2={0}
                            className="cad-install-mark"
                          />
                        </>
                      ) : null}
                      {sym.kind === "extract" || sym.kind === "ceilingVent" ? (
                        <>
                          <line
                            x1={-installSymR * 0.5}
                            y1={0}
                            x2={installSymR * 0.5}
                            y2={0}
                            className="cad-install-mark"
                          />
                          <line
                            x1={0}
                            y1={-installSymR * 0.5}
                            x2={0}
                            y2={installSymR * 0.5}
                            className="cad-install-mark"
                          />
                        </>
                      ) : null}
                      {sym.kind === "socket" || sym.kind === "ceilingOutlet" ? (
                        <>
                          <circle
                            cx={-installSymR * 0.28}
                            cy={installSymR * 0.1}
                            r={installSymR * 0.14}
                            className="cad-install-fill"
                          />
                          <circle
                            cx={installSymR * 0.28}
                            cy={installSymR * 0.1}
                            r={installSymR * 0.14}
                            className="cad-install-fill"
                          />
                        </>
                      ) : null}
                      <text
                        y={installSymR * 0.2}
                        className="cad-install-label"
                        style={{ fontSize: installFs }}
                      >
                        {installGlyphLetter(sym.kind)}
                      </text>
                      <text
                        y={installSymR + installFs * 1.2}
                        className="cad-install-code"
                        style={{ fontSize: installFs * 0.85 }}
                      >
                        {sym.code ?? sym.kind}
                        {isFloor ? " · fl" : isCeil ? " · cl" : ""}
                      </text>
                    </g>
                  );
                })
              : null}

            {/* Install reference / datum points + live leaders */}
            {layers.install !== false
              ? (scene.installReferencePoints ?? []).map((ref) => {
                  const selected = isIdSelected(ref.id);
                  const leader = referencePointLeader(
                    ref,
                    scene.walls,
                    scene.objects,
                  );
                  const r = installSymR * 0.75;
                  return (
                    <g
                      key={ref.id}
                      className={
                        selected
                          ? "cad-install-ref cad-selected"
                          : "cad-install-ref"
                      }
                      onPointerDown={(e) => {
                        if (drawing || placingInstall || drawingPipe || placingReference)
                          return;
                        e.stopPropagation();
                        setSelectedId(ref.id);
                      }}
                    >
                      {leader ? (
                        (() => {
                          const geo = applyInstallDimStyleOffset(
                            {
                              x1: leader.from.x,
                              y1: leader.from.y,
                              x2: leader.to.x,
                              y2: leader.to.y,
                            },
                            installDimStyle,
                          );
                          return (
                            <>
                              <line
                                x1={geo.x1}
                                y1={geo.y1}
                                x2={geo.x2}
                                y2={geo.y2}
                                className="cad-install-ref-leader"
                                stroke={installDimStyle.stroke}
                                strokeWidth={installDimStyle.strokeWidth}
                                strokeDasharray={
                                  installDimStyle.dashArray ?? undefined
                                }
                              />
                              <InstallDimTerminators
                                x1={geo.x1}
                                y1={geo.y1}
                                x2={geo.x2}
                                y2={geo.y2}
                                style={installDimStyle}
                              />
                              <text
                                x={(geo.x1 + geo.x2) / 2}
                                y={(geo.y1 + geo.y2) / 2 - installDimFs * 0.4}
                                className="cad-install-ref-dim"
                                style={{
                                  fontSize: installDimFs * 0.85,
                                  fill: installDimStyle.labelFill,
                                  paintOrder: installDimStyle.labelHalo
                                    ? "stroke"
                                    : undefined,
                                  stroke: installDimStyle.labelHalo
                                    ? "#fff"
                                    : undefined,
                                  strokeWidth: installDimStyle.labelHalo
                                    ? 3
                                    : undefined,
                                }}
                              >
                                {leader.label}
                              </text>
                            </>
                          );
                        })()
                      ) : null}
                      <g transform={`translate(${ref.x} ${ref.y})`}>
                        <circle r={r} className="cad-install-ref-disk" />
                        <line
                          x1={-r * 1.15}
                          y1={0}
                          x2={r * 1.15}
                          y2={0}
                          className="cad-install-ref-cross"
                        />
                        <line
                          x1={0}
                          y1={-r * 1.15}
                          x2={0}
                          y2={r * 1.15}
                          className="cad-install-ref-cross"
                        />
                        <text
                          y={r + installFs * 1.15}
                          className="cad-install-ref-label"
                          style={{ fontSize: installFs }}
                        >
                          {ref.name}
                        </text>
                      </g>
                    </g>
                  );
                })
              : null}

            {/* Local walkthrough / camera path (plan authoring) */}
            {(scene.cameraPath?.points.length ?? 0) > 0 ? (
              <g
                className="cad-camera-path"
                id="plan-camera-path"
                pointerEvents={placingCameraPath ? "none" : "auto"}
              >
                {(scene.cameraPath?.points.length ?? 0) >= 2 ? (
                  <polyline
                    className="cad-camera-path-line"
                    fill="none"
                    points={scene
                      .cameraPath!.points.map((p) => `${p.x},${p.y}`)
                      .join(" ")}
                  />
                ) : null}
                {scene.cameraPath!.points.map((pt, idx) => {
                  const selected = isIdSelected(pt.id);
                  const r = installSymR * 0.7;
                  return (
                    <g
                      key={pt.id}
                      className={
                        selected
                          ? "cad-camera-path-pt cad-selected"
                          : "cad-camera-path-pt"
                      }
                      transform={`translate(${pt.x} ${pt.y})`}
                      onPointerDown={(e) => {
                        if (
                          drawing ||
                          placingInstall ||
                          drawingPipe ||
                          placingReference ||
                          placingCameraPath
                        ) {
                          return;
                        }
                        e.stopPropagation();
                        setSelectedId(pt.id);
                      }}
                    >
                      <circle r={r} className="cad-camera-path-disk" />
                      <text
                        className="cad-camera-path-idx"
                        style={{ fontSize: installFs }}
                        dy="0.35em"
                      >
                        {idx + 1}
                      </text>
                      <text
                        y={r + installFs * 1.1}
                        className="cad-camera-path-label"
                        style={{ fontSize: installFs * 0.9 }}
                      >
                        {pt.name ?? `P${idx + 1}`}
                        {pt.viewpointId ? " · vp" : ""}
                      </text>
                    </g>
                  );
                })}
              </g>
            ) : null}

            {/* Fitting-plan lite dim annotations (W13-C style templates) */}
            {layers.install !== false
              ? (scene.installDimAnnotations ?? []).map((dim) => {
                  const mx = (dim.x1 + dim.x2) / 2;
                  const my = (dim.y1 + dim.y2) / 2;
                  return (
                    <g
                      key={dim.id}
                      className="cad-install-fdim"
                      data-dim-style={
                        scene.activeInstallDimStyleId ?? "standard"
                      }
                      data-arrow-style={installDimStyle.arrowStyle}
                      pointerEvents="none"
                    >
                      <line
                        x1={dim.x1}
                        y1={dim.y1}
                        x2={dim.x2}
                        y2={dim.y2}
                        className="cad-install-fdim-line"
                        stroke={installDimStyle.stroke}
                        strokeWidth={installDimStyle.strokeWidth}
                        strokeDasharray={
                          installDimStyle.dashArray ?? undefined
                        }
                      />
                      <InstallDimTerminators
                        x1={dim.x1}
                        y1={dim.y1}
                        x2={dim.x2}
                        y2={dim.y2}
                        style={installDimStyle}
                      />
                      <text
                        x={mx}
                        y={my - installDimFs * 0.35}
                        className="cad-install-fdim-label"
                        style={{
                          fontSize: installDimFs * 0.85,
                          fill: installDimStyle.labelFill,
                          paintOrder: installDimStyle.labelHalo
                            ? "stroke"
                            : undefined,
                          stroke: installDimStyle.labelHalo
                            ? "#fff"
                            : undefined,
                          strokeWidth: installDimStyle.labelHalo
                            ? 3
                            : undefined,
                        }}
                      >
                        {dim.label}
                      </text>
                    </g>
                  );
                })
              : null}

            {/* Section cut marks */}
            {layers.sections !== false
              ? (scene.sectionPlanes ?? []).map((plane) => {
                  const geo = sectionMarkGeometry(plane);
                  const active = scene.activeSectionId === plane.id;
                  const selected = isIdSelected(plane.id);
                  const endR = 18 * inv;
                  return (
                    <g
                      key={plane.id}
                      className={[
                        "cad-section-mark",
                        active ? "cad-section-active" : "",
                        selected ? "cad-selected" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onPointerDown={(e) => {
                        if (drawing || placingInstall) return;
                        e.stopPropagation();
                        setSelectedId(plane.id);
                        setActiveSectionId(plane.id);
                      }}
                    >
                      <line
                        x1={plane.a.x}
                        y1={plane.a.y}
                        x2={plane.b.x}
                        y2={plane.b.y}
                        className="cad-section-line"
                      />
                      <circle
                        cx={plane.a.x}
                        cy={plane.a.y}
                        r={endR}
                        className="cad-section-end"
                      />
                      <circle
                        cx={plane.b.x}
                        cy={plane.b.y}
                        r={endR}
                        className="cad-section-end"
                      />
                      <text
                        x={plane.a.x}
                        y={plane.a.y + labelFs * 0.35}
                        className="cad-section-label"
                        style={{ fontSize: labelFs }}
                      >
                        {plane.name}
                      </text>
                      <text
                        x={plane.b.x}
                        y={plane.b.y + labelFs * 0.35}
                        className="cad-section-label"
                        style={{ fontSize: labelFs }}
                      >
                        {plane.name}
                      </text>
                      <line
                        x1={geo.mid.x}
                        y1={geo.mid.y}
                        x2={geo.look.x}
                        y2={geo.look.y}
                        className="cad-section-look"
                      />
                      <circle
                        cx={geo.look.x}
                        cy={geo.look.y}
                        r={10 * inv}
                        className="cad-section-arrow"
                      />
                    </g>
                  );
                })
              : null}

            {/* Object position numbers */}
            {showPosNumbers
              ? scene.objects.map((obj) => {
                  const n = resolvePositionNumber(posNumbers, obj.id);
                  if (n == null) return null;
                  const c = objectCenterPlan(obj);
                  const r = Math.max(9 * inv, labelFs * 0.55);
                  return (
                    <g
                      key={`pos-${obj.id}`}
                      className="cad-pos-number"
                      transform={`translate(${c.x} ${c.y})`}
                      pointerEvents="none"
                    >
                      <circle r={r} className="cad-pos-disk" />
                      <text
                        y={labelFs * 0.32}
                        className="cad-pos-label"
                        style={{ fontSize: Math.max(8 * inv, labelFs * 0.7) }}
                      >
                        {n}
                      </text>
                    </g>
                  );
                })
              : null}

            {/* Dimension chains — markers/labels stay screen-readable */}
            {layers.dimensions !== false
              ? dims.map((d) => {
                  const mx = (d.x1 + d.x2) / 2;
                  const my = (d.y1 + d.y2) / 2;
                  return (
                    <g key={d.id} className="cad-dim">
                      <line x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} />
                      <circle cx={d.x1} cy={d.y1} r={dimMarkerR} />
                      <circle cx={d.x2} cy={d.y2} r={dimMarkerR} />
                      <text
                        x={mx}
                        y={my - dimTextOff}
                        className="cad-dim-text"
                        style={{ fontSize: dimFs }}
                      >
                        {d.label}
                      </text>
                    </g>
                  );
                })
              : null}

            {/* Live wall / room / tile / whiteboard draft */}
            {draftStart ? (
              <g className="cad-draft" pointerEvents="none">
                <circle
                  cx={draftStart.x}
                  cy={draftStart.y}
                  r={snapPtR}
                  className="cad-snap-pt"
                />
                {draftCursor ? (
                  <>
                    {mode === "draw-wall" ||
                    mode === "draw-false-wall" ||
                    mode === "draw-section" ||
                    mode === "measure" ||
                    mode === "calibrate-underlay" ||
                    mode === "annotate-arrow" ||
                    mode === "annotate-callout" ? (
                      <line
                        id={
                          mode === "calibrate-underlay"
                            ? "plan-underlay-calibrate-draft"
                            : mode === "draw-false-wall"
                              ? "plan-false-wall-draft"
                              : undefined
                        }
                        x1={draftStart.x}
                        y1={draftStart.y}
                        x2={draftCursor.x}
                        y2={draftCursor.y}
                        className={
                          mode === "measure" || mode === "calibrate-underlay"
                            ? "cad-wb-measure-draft"
                            : mode === "annotate-arrow" ||
                                mode === "annotate-callout"
                              ? "cad-wb-arrow-draft"
                              : mode === "draw-false-wall"
                                ? "cad-wall-draft cad-false-wall-draft"
                                : "cad-wall-draft"
                        }
                      />
                    ) : (
                      <rect
                        x={Math.min(draftStart.x, draftCursor.x)}
                        y={Math.min(draftStart.y, draftCursor.y)}
                        width={Math.abs(draftCursor.x - draftStart.x)}
                        height={Math.abs(draftCursor.y - draftStart.y)}
                        className={
                          mode === "draw-worktop"
                            ? "cad-worktop-draft"
                            : mode === "draw-tile-rect"
                              ? "cad-tile-draft"
                              : mode === "draw-ceiling-zone"
                                ? "cad-ceiling-zone-draft"
                                : "cad-room-draft"
                        }
                      />
                    )}
                    <circle
                      cx={draftCursor.x}
                      cy={draftCursor.y}
                      r={snapPtR}
                      className="cad-snap-pt"
                    />
                    {showSnapVisual ? (
                      <g
                        id="plan-snap-visual"
                        className="cad-snap-visual"
                        pointerEvents="none"
                      >
                        <line
                          x1={draftCursor.x - snapCross}
                          y1={draftCursor.y}
                          x2={draftCursor.x + snapCross}
                          y2={draftCursor.y}
                          className="cad-snap-cross"
                        />
                        <line
                          x1={draftCursor.x}
                          y1={draftCursor.y - snapCross}
                          x2={draftCursor.x}
                          y2={draftCursor.y + snapCross}
                          className="cad-snap-cross"
                        />
                      </g>
                    ) : null}
                    {draftLen > 0 ? (
                      <text
                        x={(draftStart.x + draftCursor.x) / 2}
                        y={(draftStart.y + draftCursor.y) / 2 - dimTextOff}
                        className="cad-dim-text"
                        style={{ fontSize: dimFs }}
                      >
                        {draftLenLabel || String(draftLen)}
                      </text>
                    ) : null}
                  </>
                ) : null}
              </g>
            ) : null}
            {/* Snap crosshair when placing (no draftStart yet) */}
            {showSnapVisual && !draftStart && draftCursor ? (
              <g
                id="plan-snap-visual"
                className="cad-snap-visual"
                pointerEvents="none"
              >
                <circle
                  cx={draftCursor.x}
                  cy={draftCursor.y}
                  r={snapPtR}
                  className="cad-snap-pt"
                />
                <line
                  x1={draftCursor.x - snapCross}
                  y1={draftCursor.y}
                  x2={draftCursor.x + snapCross}
                  y2={draftCursor.y}
                  className="cad-snap-cross"
                />
                <line
                  x1={draftCursor.x}
                  y1={draftCursor.y - snapCross}
                  x2={draftCursor.x}
                  y2={draftCursor.y + snapCross}
                  className="cad-snap-cross"
                />
              </g>
            ) : null}
            {annotatingPen && polyDraft.length > 0 ? (
              <g className="cad-draft cad-wb-pen-draft" pointerEvents="none">
                <polyline
                  points={[
                    ...polyDraft,
                    ...(draftCursor ? [draftCursor] : []),
                  ]
                    .map((p) => `${p.x},${p.y}`)
                    .join(" ")}
                  className="cad-wb-pen"
                  fill="none"
                />
              </g>
            ) : null}
            {mode === "draw-tile-poly" && polyDraft.length > 0 ? (
              <g className="cad-draft cad-tile-poly-draft" pointerEvents="none">
                <polyline
                  points={polygonPointsAttr([
                    ...polyDraft,
                    ...(draftCursor ? [draftCursor] : []),
                  ])}
                  className="cad-tile-draft"
                  fill="none"
                />
                {polyDraft.map((p, i) => (
                  <circle
                    key={`tp-${i}`}
                    cx={p.x}
                    cy={p.y}
                    r={snapPtR}
                    className="cad-snap-pt"
                  />
                ))}
              </g>
            ) : null}
            {drawingPipe && (polyDraft.length > 0 || draftCursor) ? (
              <g className="cad-draft cad-pipe-draft" pointerEvents="none">
                <polyline
                  points={[
                    ...polyDraft,
                    ...(draftCursor ? [draftCursor] : []),
                  ]
                    .map((p) => `${p.x},${p.y}`)
                    .join(" ")}
                  className={`cad-pipe-line cad-pipe-${pipeMedia}`}
                  style={{
                    stroke: pipeMediaStroke(pipeMedia),
                    strokeWidth: Math.max(6 * inv, pipeDiameterMm * 0.7),
                  }}
                  fill="none"
                />
                {polyDraft.map((p, i) => (
                  <circle
                    key={`pp-${i}`}
                    cx={p.x}
                    cy={p.y}
                    r={snapPtR}
                    className="cad-snap-pt"
                  />
                ))}
              </g>
            ) : null}
          </g>
        </g>
      </svg>
      {showPlanScaleChrome ? (
        <div
          className="cad-plan-scale-chrome"
          id="plan-scale-chrome"
          title={PRINT_SCALE_CHROME_HONESTY}
        >
          <div
            className="cad-plan-north-arrow"
            title="Plan +Y = north (local)"
            aria-hidden
          >
            <svg width="28" height="28" viewBox="0 0 40 40">
              <circle
                cx="20"
                cy="20"
                r="18"
                fill="#fff"
                stroke="#222"
                strokeWidth="1.4"
              />
              {/* Tip toward plan +Y (screen down) — matches wall-north. */}
              <path d="M20 34 L26 12 L20 16 L14 12 Z" fill="#1a1f24" />
              <text
                x="20"
                y="28"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#fff"
              >
                N
              </text>
            </svg>
            <span className="cad-plan-north-lbl">N</span>
          </div>
          <div className="cad-plan-scale-bar">
            <div
              className="cad-plan-scale-track"
              style={{ width: `${Math.round(scaleBarPx)}px` }}
              role="img"
              aria-label={`Scale bar ${scaleChromeModel.lengthLabel}`}
            />
            <div className="cad-plan-scale-meta">
              <span>0</span>
              <span className="ratio">{scaleChromeModel.ratioLabel}</span>
              <span>{scaleChromeModel.lengthLabel}</span>
            </div>
          </div>
        </div>
      ) : null}
      <div className="cad-viewport-hint">{hint}</div>
    </div>
  );
}
