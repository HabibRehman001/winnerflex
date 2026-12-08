import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { hatchForFinish, hatchPatternId } from "@studiocad/drawing";
import {
  elevHandleMark,
  resolveDoorFront,
  resolveDoorFrontColor,
  resolveHandle,
} from "./articleOptions.js";
import { buildElevationDimensionChains } from "./dimensions.js";
import {
  EDIT_MODE_LABELS,
  tileDrawModeLabel,
  useEditStore,
} from "./editStore.js";
import {
  createDefaultRoomFinishes,
  finishColor,
  isFloorTile,
  wallFinish,
  wallTileElevationPolygon,
} from "./finishes.js";
import {
  formatLengthFromSettings,
  useGlobalSettingsStore,
} from "./globalSettingsStore.js";
import {
  installGlyphLetter,
  pipeLengthMm,
  pipeMediaStroke,
  resolveInstallMount,
} from "./install.js";
import { wallFeatureDrawSpans } from "./covering.js";
import {
  isDoorOrWindow,
  isOpeningKind,
  openingRevealMm,
  openingSillDepthMm,
  wallPierceHoles,
} from "./openings.js";
import { softLiveClashEntityIds } from "./clash.js";
import {
  addFreeDrawWallTilePoly,
  addFreeDrawWallTileRect,
  addInstallSymbolOnWall,
  addMeasureAnnotation,
  addTextAnnotation,
  beginObjectDrag,
  cancelObjectDrag,
  commitObjectDrag,
  getCadScene,
  getActiveSectionPlane,
  hitTestAnnotation,
  isIdSelected,
  isObjectLayerVisible,
  patchObjectLive,
  patchObjectsLivePositions,
  setActiveSectionId,
  setSelectedId,
  setSelectedIds,
  toggleLayerVisible,
  useCadScene,
} from "./sceneStore.js";
import {
  elevationCeilingClip,
  elevationCeilingZoneCues,
} from "./slopingCeiling.js";
import {
  resolvePositionNumber,
  sectionElevationItems,
  sectionLength,
} from "./sections.js";
import type {
  CadScene,
  SceneObject,
  SectionPlane,
  Vec2,
  Wall,
} from "./sceneTypes.js";
import {
  annotationDisplayText,
  INSTALL_KIND_LABELS,
  resolveAnnotationKind,
  resolveAnnotationView,
} from "./sceneTypes.js";
import type { ViewFocus } from "./editStore.js";

function ElevPosBadge({
  n,
  x,
  y,
}: {
  n: number | null;
  x: number;
  y: number;
}) {
  if (n == null) return null;
  return (
    <g
      className="cad-pos-number cad-elev-pos"
      transform={`translate(${x} ${y})`}
      pointerEvents="none"
    >
      <circle r={8} className="cad-pos-disk" />
      <text y={3} className="cad-pos-label">
        {n}
      </text>
    </g>
  );
}

/** Snap step along wall / height (mm). */
const SNAP_MM = 50;

/**
 * Active elevation wall = `scene.activeWallId` (dropdown or selection).
 * Default seed is wall-south ("Wall 1 (South)") — the Front cutaway wall.
 * Selecting a wall-attached object switches activeWallId via setSelectedId.
 * Wave 12 · Lane 21: select wall via title chrome / face label / Alt-click face;
 * plain face drag remains rubber-band marquee (Lane 13).
 * Wave 12 · Lane 28: elev wall dropdown also selects that wall for Cursor
 * properties (same setSelectedId path as chrome / label); marquee unchanged.
 */
function wallLength(w: Wall): number {
  return Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
}

function wallUnit(w: Wall): { ux: number; uy: number; len: number } {
  const len = wallLength(w);
  if (len < 1e-6) return { ux: 1, uy: 0, len: 0 };
  return {
    ux: (w.end.x - w.start.x) / len,
    uy: (w.end.y - w.start.y) / len,
    len,
  };
}

/** Object center projected onto wall axis (mm from wall.start). */
function projectOnWall(wall: Wall, obj: SceneObject): number {
  const { ux, uy } = wallUnit(wall);
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  return (cx - wall.start.x) * ux + (cy - wall.start.y) * uy;
}

/** Perpendicular offset from wall line (preserves depth from wall while sliding). */
function perpOffset(wall: Wall, obj: SceneObject): number {
  const { ux, uy } = wallUnit(wall);
  const nx = -uy;
  const ny = ux;
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  return (cx - wall.start.x) * nx + (cy - wall.start.y) * ny;
}

/** Apparent elevation width (mm) for the face of the object. */
function elevWidth(obj: SceneObject): number {
  return obj.rotYDeg % 180 === 0
    ? obj.width
    : Math.max(obj.width, obj.depth);
}

/** Floor-standing / base units stay on the floor; wall units & hoods move vertically. */
function canMoveVertically(obj: SceneObject): boolean {
  return (
    obj.z >= 400 ||
    obj.kind === "hood" ||
    obj.kind === "window" ||
    obj.kind === "niche"
  );
}

function snap(v: number, step = SNAP_MM): number {
  return Math.round(v / step) * step;
}

function placeAlongWall(
  wall: Wall,
  obj: SceneObject,
  centerT: number,
  perp: number,
): { x: number; y: number } {
  const { ux, uy } = wallUnit(wall);
  const nx = -uy;
  const ny = ux;
  const cx = wall.start.x + centerT * ux + perp * nx;
  const cy = wall.start.y + centerT * uy + perp * ny;
  return { x: cx - obj.width / 2, y: cy - obj.depth / 2 };
}

/** Click vs rubber-band: ignore tiny screen drags. */
const MARQUEE_MIN_PX = 4;

function normalizeElevRect(a: Vec2, b: Vec2): {
  minT: number;
  minZ: number;
  maxT: number;
  maxZ: number;
} {
  return {
    minT: Math.min(a.x, b.x),
    minZ: Math.min(a.y, b.y),
    maxT: Math.max(a.x, b.x),
    maxZ: Math.max(a.y, b.y),
  };
}

function elevAabbIntersects(
  a: { minT: number; minZ: number; maxT: number; maxZ: number },
  b: { minT: number; minZ: number; maxT: number; maxZ: number },
): boolean {
  return (
    a.minT <= b.maxT &&
    a.maxT >= b.minT &&
    a.minZ <= b.maxZ &&
    a.maxZ >= b.minZ
  );
}

/** Elevation face AABB in wall-t / floor-height mm. */
function objectElevAabb(
  wall: Wall,
  obj: SceneObject,
): { minT: number; minZ: number; maxT: number; maxZ: number } {
  const centerT = projectOnWall(wall, obj);
  const half = elevWidth(obj) / 2;
  return {
    minT: centerT - half,
    maxT: centerT + half,
    minZ: obj.z,
    maxZ: obj.z + obj.height,
  };
}

/**
 * Objects on the active elevation whose elev AABB intersects the rubber-band
 * wall-t / height rect (Wave 12 · Lane 13).
 */
function objectsInElevMarquee(
  wall: Wall,
  candidates: readonly SceneObject[],
  rect: { minT: number; minZ: number; maxT: number; maxZ: number },
): SceneObject[] {
  const hits: SceneObject[] = [];
  for (const o of candidates) {
    if (!isObjectLayerVisible(o)) continue;
    if (elevAabbIntersects(objectElevAabb(wall, o), rect)) hits.push(o);
  }
  return hits;
}

type ElevDragOrigin = {
  startT: number;
  startZ: number;
  perp: number;
  elevW: number;
  allowZ: boolean;
};

type ElevDrag = {
  /** Grab / primary object (soft-clash primary + cursor). */
  id: string;
  /** Full set moved rigidly along the wall (Wave 12 · Lane 13 group move). */
  ids: string[];
  /** Wall-t / z / perp at drag start, keyed by object id. */
  origins: Record<string, ElevDragOrigin>;
  pointerId: number;
  /** Grab offset: pointer wall-t minus primary center-t at down. */
  grabDT: number;
  /** Grab offset: pointer floor-height minus primary.z at down. */
  grabDZ: number;
  startT: number;
  startZ: number;
  elevW: number;
  allowZ: boolean;
};

type ElevMarquee = {
  pointerId: number;
  /** Wall-t (x) + height-from-floor mm (y). */
  start: Vec2;
  current: Vec2;
  additive: boolean;
};

export function ElevationViewport() {
  const scene = useCadScene();
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const viewFocus = useEditStore((s) => s.viewFocus);
  const mode = useEditStore((s) => s.mode);
  const setMode = useEditStore((s) => s.setMode);
  const installPlaceKind = useEditStore((s) => s.installPlaceKind);
  const tileDrawFinishId = useEditStore((s) => s.tileDrawFinishId);
  const displayUnit = useGlobalSettingsStore((s) => s.displayUnit);
  const locale = useGlobalSettingsStore((s) => s.locale);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<ElevDrag | null>(null);
  const marqueeRef = useRef<ElevMarquee | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  /** Local tick so ghost / cursor / marquee update on drag start/end. */
  const [dragTick, setDragTick] = useState(0);
  const [tileDraftStart, setTileDraftStart] = useState<Vec2 | null>(null);
  const [tileDraftCursor, setTileDraftCursor] = useState<Vec2 | null>(null);
  const [tilePolyDraft, setTilePolyDraft] = useState<Vec2[]>([]);
  const [wbDraftStart, setWbDraftStart] = useState<Vec2 | null>(null);
  const [wbDraftCursor, setWbDraftCursor] = useState<Vec2 | null>(null);
  const tileFinish = { materialId: tileDrawFinishId } as const;
  const drawingTile =
    mode === "draw-tile-rect" || mode === "draw-tile-poly";
  const whiteboard =
    mode === "annotate-text" || mode === "measure";

  const sectionMode = viewFocus === "section";
  const activeSection =
    getActiveSectionPlane() ?? (scene.sectionPlanes ?? [])[0] ?? null;

  const physicalWalls = scene.walls.filter((wall) => wall.boundary !== "virtual");
  const wall = physicalWalls.find((w) => w.id === scene.activeWallId) ?? physicalWalls[0] ?? {
    id: "", name: "", start: { x: 0, y: 0 }, end: { x: 1, y: 0 },
    height: scene.roomHeightMm, thickness: 0,
  };

  const items = useMemo(() => {
    const attached = scene.objects.filter((o) => o.wallId === wall.id);
    const near = scene.objects.filter((o) => {
      if (o.wallId === wall.id) return false;
      if (o.kind === "island") return false;
      const t = projectOnWall(wall, o);
      const p = Math.abs(perpOffset(wall, o));
      // Along-wall + close to the wall face (mm).
      return t >= -100 && t <= wallLength(wall) + 100 && p < 900;
    });
    return [...attached, ...near].filter(
      (o, i, arr) => arr.findIndex((x) => x.id === o.id) === i,
    );
  }, [scene.objects, wall]);

  const installMarks = useMemo(() => {
    if (scene.layers.install === false) return [];
    return (scene.installSymbols ?? []).filter((s) => {
      if (s.wallId === wall.id) return true;
      // Floor / ceiling freestanding symbols near this wall also appear.
      const { ux, uy } = wallUnit(wall);
      const t = (s.x - wall.start.x) * ux + (s.y - wall.start.y) * uy;
      const p = Math.abs(
        (s.x - wall.start.x) * -uy + (s.y - wall.start.y) * ux,
      );
      const mount = resolveInstallMount(s);
      const maxPerp = mount === "wall" ? 500 : 900;
      return (
        (s.wallId == null || s.wallId === wall.id) &&
        t >= -80 &&
        t <= wallLength(wall) + 80 &&
        p < maxPerp
      );
    });
  }, [scene.installSymbols, scene.layers.install, wall]);

  const pipeElevMarks = useMemo(() => {
    if (scene.layers.install === false) return [];
    const { ux, uy } = wallUnit(wall);
    const len = wallLength(wall);
    return (scene.pipeRuns ?? [])
      .map((pipe) => {
        const projected = pipe.points
          .map((pt) => {
            const t = (pt.x - wall.start.x) * ux + (pt.y - wall.start.y) * uy;
            const p = Math.abs(
              (pt.x - wall.start.x) * -uy + (pt.y - wall.start.y) * ux,
            );
            return { t, p };
          })
          .filter((v) => v.t >= -80 && v.t <= len + 80 && v.p < 700);
        if (projected.length < 2) return null;
        return {
          pipe,
          t0: projected[0]!.t,
          t1: projected[projected.length - 1]!.t,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v != null);
  }, [scene.pipeRuns, scene.layers.install, wall]);

  /** Flat ceiling height-zone underside bands projected onto this wall. */
  const ceilingZoneElevCues = useMemo(() => {
    if (scene.layers.ceilingZones === false) return [];
    return elevationCeilingZoneCues(scene, wall);
  }, [scene, wall]);

  const len = wallLength(wall);
  const H = scene.roomHeightMm;
  const padX = 80;
  const padY = 40;
  const scale = 0.14;
  /** Clearance for outer elev dim chains (mm → svg). */
  const dimClearMm = 320;
  const svgW = padX + (len + dimClearMm) * scale + 48;
  const svgH = padY + (H + dimClearMm) * scale + 24;
  const showElevDims = scene.layers.dimensions !== false;
  const elevDims = useMemo(
    () =>
      buildElevationDimensionChains(
        wall,
        items,
        H,
        formatLengthFromSettings,
      ),
    [wall, items, H, displayUnit, locale],
  );

  const clientToElev = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return { x: 0, y: 0 };
      return {
        x: ((clientX - rect.left) / rect.width) * svgW,
        y: ((clientY - rect.top) / rect.height) * svgH,
      };
    },
    [svgW, svgH],
  );

  const elevToWallTZ = useCallback(
    (elevX: number, elevY: number) => {
      const t = (elevX - padX) / scale;
      const heightFromFloor = H - (elevY - padY) / scale;
      return { t, heightFromFloor };
    },
    [H],
  );

  const applyDragAt = useCallback(
    (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      if (!drag) return;
      const live = getCadScene();
      const primary = live.objects.find((o) => o.id === drag.id);
      if (!primary) return;
      const active =
        live.walls.find((w) => w.id === live.activeWallId) ?? live.walls[0];
      if (!active) return;
      const wallLen = wallLength(active);

      const elev = clientToElev(clientX, clientY);
      const { t: pointerT, heightFromFloor } = elevToWallTZ(elev.x, elev.y);

      let primaryCenterT = snap(pointerT - drag.grabDT);
      const half = drag.elevW / 2;
      primaryCenterT = Math.min(
        Math.max(primaryCenterT, half),
        Math.max(half, wallLen - half),
      );

      let primaryZ = primary.z;
      if (drag.allowZ) {
        primaryZ = snap(heightFromFloor - drag.grabDZ);
        primaryZ = Math.min(
          Math.max(primaryZ, 0),
          Math.max(0, live.roomHeightMm - primary.height),
        );
      }

      const deltaT = primaryCenterT - drag.startT;
      const deltaZ = primaryZ - drag.startZ;

      const moves: Array<{
        id: string;
        x: number;
        y: number;
        z: number;
        wallId: string;
      }> = [];
      for (const id of drag.ids) {
        const obj = live.objects.find((o) => o.id === id);
        const origin = drag.origins[id];
        if (!obj || !origin) continue;
        let centerT = origin.startT + deltaT;
        const oh = origin.elevW / 2;
        centerT = Math.min(
          Math.max(centerT, oh),
          Math.max(oh, wallLen - oh),
        );
        let z = origin.startZ;
        if (origin.allowZ) {
          z = origin.startZ + deltaZ;
          z = Math.min(
            Math.max(z, 0),
            Math.max(0, live.roomHeightMm - obj.height),
          );
        }
        const { x, y } = placeAlongWall(active, obj, centerT, origin.perp);
        moves.push({ id, x, y, z, wallId: active.id });
      }
      if (moves.length === 1) {
        const m = moves[0]!;
        patchObjectLive(m.id, {
          x: m.x,
          y: m.y,
          z: m.z,
          wallId: m.wallId,
        });
      } else if (moves.length > 1) {
        patchObjectsLivePositions(moves, drag.id);
      }
    },
    [clientToElev, elevToWallTZ],
  );

  const endDrag = useCallback((commit: boolean) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    const cleanup = dragCleanupRef.current;
    dragCleanupRef.current = null;
    cleanup?.();
    setDragTick((n) => n + 1);
    if (commit) commitObjectDrag();
    else cancelObjectDrag();
  }, []);

  const endMarquee = useCallback((commit: boolean) => {
    const m = marqueeRef.current;
    if (!m) return;
    marqueeRef.current = null;
    const cleanup = dragCleanupRef.current;
    dragCleanupRef.current = null;
    cleanup?.();
    setDragTick((n) => n + 1);
    if (!commit) return;
    const live = getCadScene();
    const svg = svgRef.current;
    const rect = svg?.getBoundingClientRect();
    const svgWLive = svgW;
    const svgHLive = svgH;
    const dxMm = Math.abs(m.current.x - m.start.x);
    const dyMm = Math.abs(m.current.y - m.start.y);
    const dxPx =
      rect && svgWLive > 0 ? (dxMm * scale * rect.width) / svgWLive : dxMm;
    const dyPx =
      rect && svgHLive > 0 ? (dyMm * scale * rect.height) / svgHLive : dyMm;
    if (dxPx < MARQUEE_MIN_PX && dyPx < MARQUEE_MIN_PX) {
      if (!m.additive) setSelectedId(null);
      return;
    }
    const band = normalizeElevRect(m.start, m.current);
    const active =
      live.walls.find((w) => w.id === live.activeWallId) ?? live.walls[0];
    if (!active) return;
    /* Same candidate set as the elev face: wall-attached + near-wall objects. */
    const attached = live.objects.filter((o) => o.wallId === active.id);
    const near = live.objects.filter((o) => {
      if (o.wallId === active.id) return false;
      if (o.kind === "island") return false;
      const t = projectOnWall(active, o);
      const p = Math.abs(perpOffset(active, o));
      return t >= -100 && t <= wallLength(active) + 100 && p < 900;
    });
    const candidates = [...attached, ...near].filter(
      (o, i, arr) => arr.findIndex((x) => x.id === o.id) === i,
    );
    const hits = objectsInElevMarquee(active, candidates, band);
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
  }, [svgW, svgH, scale]);

  useEffect(() => {
    if (!drawingTile) {
      setTileDraftStart(null);
      setTileDraftCursor(null);
      setTilePolyDraft([]);
    }
  }, [drawingTile]);

  useEffect(() => {
    if (!whiteboard) {
      setWbDraftStart(null);
      setWbDraftCursor(null);
    }
  }, [whiteboard]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (dragRef.current) {
          e.preventDefault();
          endDrag(false);
          return;
        }
        if (marqueeRef.current) {
          e.preventDefault();
          endMarquee(false);
          return;
        }
        if (drawingTile || whiteboard) {
          e.preventDefault();
          setTileDraftStart(null);
          setTileDraftCursor(null);
          setTilePolyDraft([]);
          setWbDraftStart(null);
          setWbDraftCursor(null);
          setMode("select");
        }
        return;
      }
      if (
        mode === "draw-tile-poly" &&
        (e.key === "Enter" || e.key === " ") &&
        tilePolyDraft.length >= 3
      ) {
        e.preventDefault();
        const id = addFreeDrawWallTilePoly(tilePolyDraft, {
          wallId: wall.id,
          finish: tileFinish,
        });
        setTilePolyDraft([]);
        setTileDraftCursor(null);
        setMode("select");
        if (id) setSelectedId(id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, [
    endDrag,
    endMarquee,
    drawingTile,
    whiteboard,
    mode,
    tilePolyDraft,
    tileFinish,
    wall.id,
    setMode,
  ]);

  const wallToElevSvg = useCallback(
    (alongMm: number, heightMm: number) => ({
      x: padX + alongMm * scale,
      y: padY + (H - heightMm) * scale,
    }),
    [H],
  );

  const startMarqueeSelect = (
    e: ReactPointerEvent,
    wallTZ: Vec2,
    additive: boolean,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setViewFocus("elevation");
    const pointerId = e.pointerId;
    dragCleanupRef.current?.();
    marqueeRef.current = {
      pointerId,
      start: wallTZ,
      current: wallTZ,
      additive,
    };
    setDragTick((n) => n + 1);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const m = marqueeRef.current;
      if (!m) return;
      const elev = clientToElev(ev.clientX, ev.clientY);
      const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
      m.current = { x: t, y: heightFromFloor };
      setDragTick((n) => n + 1);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const m = marqueeRef.current;
      if (m) {
        const elev = clientToElev(ev.clientX, ev.clientY);
        const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
        m.current = { x: t, y: heightFromFloor };
      }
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

  const onObjectPointerDown = (e: ReactPointerEvent, obj: SceneObject) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setViewFocus("elevation");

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

    const elevItemIds = new Set(items.map((o) => o.id));
    const moveIds =
      prevIds.includes(obj.id) && prevIds.length > 1
        ? prevIds.filter((id) => elevItemIds.has(id))
        : [obj.id];
    if (!moveIds.includes(obj.id)) moveIds.push(obj.id);
    if (moveIds.length === 1) setSelectedId(obj.id);
    else setSelectedIds(moveIds, obj.id);

    const elev = clientToElev(e.clientX, e.clientY);
    const { t: pointerT, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
    const centerT = projectOnWall(wall, obj);
    const pointerId = e.pointerId;

    const origins: Record<string, ElevDragOrigin> = {};
    for (const id of moveIds) {
      const o = live.objects.find((x) => x.id === id) ?? (id === obj.id ? obj : null);
      if (!o) continue;
      origins[id] = {
        startT: projectOnWall(wall, o),
        startZ: o.z,
        perp: perpOffset(wall, o),
        elevW: elevWidth(o),
        allowZ: canMoveVertically(o),
      };
    }
    origins[obj.id] = {
      startT: centerT,
      startZ: obj.z,
      perp: perpOffset(wall, obj),
      elevW: elevWidth(obj),
      allowZ: canMoveVertically(obj),
    };

    dragCleanupRef.current?.();
    beginObjectDrag();
    dragRef.current = {
      id: obj.id,
      ids: moveIds,
      origins,
      pointerId,
      grabDT: pointerT - centerT,
      grabDZ: heightFromFloor - obj.z,
      startT: centerT,
      startZ: obj.z,
      elevW: elevWidth(obj),
      allowZ: canMoveVertically(obj),
    };
    setDragTick((n) => n + 1);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      applyDragAt(ev.clientX, ev.clientY);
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

  const drag = dragTick >= 0 ? dragRef.current : null;
  const marquee = dragTick >= 0 ? marqueeRef.current : null;
  const isDragging = drag !== null;
  const isMarqueeing = marquee !== null;
  /* Soft live AABB clash while elev-dragging — advisory only; never blocks drop. */
  const softLiveClashIds = (() => {
    if (!drag) return null;
    const ids = softLiveClashEntityIds(scene, drag.ids);
    return ids.size > 0 ? ids : null;
  })();
  const softClashActive = softLiveClashIds != null;
  const wallSelected = isIdSelected(wall.id);
  const marqueeRect = marquee
    ? normalizeElevRect(marquee.start, marquee.current)
    : null;
  const showPosNumbers =
    scene.layers.positionNumbers !== false &&
    scene.positionNumbers?.visible !== false &&
    scene.positionNumbers?.showOnElevations !== false;

  if (sectionMode) {
    return (
      <SectionCutViewport
        scene={scene}
        plane={activeSection}
        setViewFocus={setViewFocus}
      />
    );
  }

  if (!wall.id) {
    return (
      <div className="cad-viewport cad-elevation" id="elevation-viewport">
        <div className="cad-viewport-titlebar">Elevation</div>
        <p className="workflow-empty-view">Add a wall to see its elevation.</p>
      </div>
    );
  }

  return (
    <div
      className={`cad-viewport cad-elevation${isDragging ? " cad-elev-dragging" : ""}${isMarqueeing ? " cad-elev-marquee-active" : ""}${softClashActive ? " cad-elev-soft-clash-active" : ""}`}
      id="elevation-viewport"
      data-soft-clash={softClashActive ? "1" : "0"}
      data-marquee={isMarqueeing ? "1" : "0"}
      data-marquee-additive={
        isMarqueeing && marquee?.additive ? "1" : "0"
      }
    >
      <div className="cad-viewport-titlebar">
        <button
          type="button"
          id="elev-wall-chrome"
          data-testid="elev-wall-chrome"
          data-wall-id={wall.id}
          className={[
            "cad-elev-wall-chrome",
            wallSelected ? "cad-elev-wall-chrome-selected" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          title="Select wall for properties. Alt-click wall face also selects; drag face for marquee."
          onClick={(e) => {
            e.stopPropagation();
            setViewFocus("elevation");
            setSelectedId(wall.id);
          }}
        >
          Front Elevation - 1 : {wall.name}, Elevation with codes and measures
        </button>
        {mode === "place-install" ? (
          <span className="cad-viewport-badge">
            Place {INSTALL_KIND_LABELS[installPlaceKind]}
          </span>
        ) : drawingTile ? (
          <span className="cad-viewport-badge">{tileDrawModeLabel(mode)}</span>
        ) : whiteboard ? (
          <span className="cad-viewport-badge">{EDIT_MODE_LABELS[mode]}</span>
        ) : null}
        <select
          className="cad-wall-select"
          value={wall.id}
          onChange={(e) => {
            const wallId = e.target.value;
            setViewFocus("elevation");
            /* Lane 28: select wall for Cursor props (also sets activeWallId). */
            setSelectedId(wallId);
          }}
          id="elevation-wall-select"
          data-testid="elevation-wall-select"
          title="Elevation wall — sets activeWallId and selects wall for Cursor properties. Default: Wall 1 South / front."
        >
          {physicalWalls.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <label
          className="cad-elev-dim-toggle"
          id="elevation-dims-toggle"
          title="Show / hide elevation dimension chains (persists with Dimensions layer)"
        >
          <input
            type="checkbox"
            id="elevation-dims-checkbox"
            checked={showElevDims}
            onChange={() => toggleLayerVisible("dimensions")}
          />
          Dims
        </label>
      </div>
      <svg
        ref={svgRef}
        className={`cad-elevation-svg${mode === "place-install" || drawingTile || whiteboard ? " cad-drawing" : ""}`}
        viewBox={`0 0 ${svgW} ${svgH}`}
        width="100%"
        height="100%"
        onPointerMove={(e) => {
          if (!drawingTile && mode !== "measure") return;
          const elev = clientToElev(e.clientX, e.clientY);
          const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
          const pt = {
            x: snap(t),
            y: snap(Math.max(0, heightFromFloor)),
          };
          if (drawingTile) setTileDraftCursor(pt);
          if (mode === "measure" && wbDraftStart) setWbDraftCursor(pt);
        }}
        onPointerDown={(e) => {
          setViewFocus("elevation");
          if (dragRef.current || marqueeRef.current) return;
          if (mode === "annotate-text") {
            e.stopPropagation();
            const elev = clientToElev(e.clientX, e.clientY);
            const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
            const along = snap(t);
            const heightMm = snap(Math.max(0, heightFromFloor));
            const raw = window.prompt("Annotation text", "Note");
            const text = raw?.trim();
            if (text) {
              addTextAnnotation(along, heightMm, text, {
                view: "elevation",
                wallId: wall.id,
              });
            }
            setMode("select");
            return;
          }
          if (mode === "measure") {
            e.stopPropagation();
            const elev = clientToElev(e.clientX, e.clientY);
            const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
            const pt = {
              x: snap(t),
              y: snap(Math.max(0, heightFromFloor)),
            };
            if (!wbDraftStart) {
              setWbDraftStart(pt);
              setWbDraftCursor(pt);
              return;
            }
            addMeasureAnnotation(wbDraftStart, pt, {
              view: "elevation",
              wallId: wall.id,
            });
            setWbDraftStart(null);
            setWbDraftCursor(null);
            setMode("select");
            return;
          }
          if (mode === "place-install") {
            e.stopPropagation();
            const elev = clientToElev(e.clientX, e.clientY);
            const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
            const wallLen = wallLength(wall);
            const offset = snap(Math.min(Math.max(t, 0), wallLen));
            const heightMm = snap(
              Math.min(Math.max(heightFromFloor, 0), scene.roomHeightMm),
            );
            addInstallSymbolOnWall(
              installPlaceKind,
              wall.id,
              offset,
              heightMm,
            );
            setMode("select");
            return;
          }
          if (mode === "draw-tile-rect") {
            e.stopPropagation();
            const elev = clientToElev(e.clientX, e.clientY);
            const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
            const pt = {
              x: snap(t),
              y: snap(Math.max(0, heightFromFloor)),
            };
            if (!tileDraftStart) {
              setTileDraftStart(pt);
              setTileDraftCursor(pt);
              return;
            }
            const id = addFreeDrawWallTileRect(tileDraftStart, pt, {
              wallId: wall.id,
              finish: tileFinish,
            });
            setTileDraftStart(null);
            setTileDraftCursor(null);
            setMode("select");
            if (id) setSelectedId(id);
            return;
          }
          if (mode === "draw-tile-poly") {
            e.stopPropagation();
            const elev = clientToElev(e.clientX, e.clientY);
            const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
            const pt = {
              x: snap(t),
              y: snap(Math.max(0, heightFromFloor)),
            };
            if (
              tilePolyDraft.length >= 3 &&
              Math.hypot(pt.x - tilePolyDraft[0]!.x, pt.y - tilePolyDraft[0]!.y) <
                SNAP_MM * 1.5
            ) {
              const id = addFreeDrawWallTilePoly(tilePolyDraft, {
                wallId: wall.id,
                finish: tileFinish,
              });
              setTilePolyDraft([]);
              setTileDraftCursor(null);
              setMode("select");
              if (id) setSelectedId(id);
              return;
            }
            setTilePolyDraft((pts) => [...pts, pt]);
            setTileDraftCursor(pt);
            return;
          }
          if (scene.layers.annotations !== false) {
            const elev = clientToElev(e.clientX, e.clientY);
            const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
            const hitAnn = hitTestAnnotation(
              scene.annotations ?? [],
              t,
              heightFromFloor,
              { view: "elevation", wallId: wall.id, tolMm: 80 },
            );
            if (hitAnn) {
              e.stopPropagation();
              setSelectedId(hitAnn.id);
              return;
            }
          }
          /* Wave 12 · Lane 21: Alt-click wall face selects wall; plain drag stays marquee. */
          if (
            mode === "select" &&
            !drawingTile &&
            !whiteboard &&
            e.button === 0 &&
            e.altKey
          ) {
            const el = e.target as Element;
            if (el.classList?.contains("cad-elev-wall")) {
              e.stopPropagation();
              setSelectedId(wall.id);
              return;
            }
          }
          /* Empty elev / wall face: rubber-band multi-select (Shift = additive). */
          if (
            mode === "select" &&
            !drawingTile &&
            !whiteboard &&
            e.button === 0
          ) {
            const el = e.target as Element;
            if (
              el === e.currentTarget ||
              el.classList?.contains("cad-elev-wall")
            ) {
              const elev = clientToElev(e.clientX, e.clientY);
              const { t, heightFromFloor } = elevToWallTZ(elev.x, elev.y);
              startMarqueeSelect(e, { x: t, y: heightFromFloor }, e.shiftKey);
              return;
            }
          }
          if (!e.shiftKey) {
            const el = e.target as Element;
            if (
              el === e.currentTarget ||
              el.classList?.contains("cad-elev-wall")
            ) {
              setSelectedId(null);
            }
          }
        }}
      >
        {/* Floor line */}
        <line
          x1={padX}
          y1={padY + H * scale}
          x2={padX + len * scale}
          y2={padY + H * scale}
          className="cad-elev-floor"
        />
        {/* Ceiling (flat, height-zone steps, or sloping clip) */}
        {(() => {
          const clip = elevationCeilingClip(scene, wall);
          const pitched =
            !!scene.slopingCeiling && scene.slopingCeiling.mode !== "flat";
          const hasZones = (scene.ceilingHeightZones ?? []).length > 0;
          // Use sampled underside when pitched and/or flat height zones exist
          // so elev shows region steps; plain flat rooms keep a single line.
          if ((!pitched && !hasZones) || clip.length < 2) {
            return (
              <line
                x1={padX}
                y1={padY}
                x2={padX + len * scale}
                y2={padY}
                className="cad-elev-ceil"
              />
            );
          }
          const pts = clip
            .map(
              (p) =>
                `${padX + p.t * scale},${padY + (H - p.heightMm) * scale}`,
            )
            .join(" ");
          const first = clip[0]!;
          const last = clip[clip.length - 1]!;
          const poly = [
            `${padX},${padY}`,
            `${padX + len * scale},${padY}`,
            `${padX + last.t * scale},${padY + (H - last.heightMm) * scale}`,
            ...[...clip]
              .reverse()
              .map(
                (p) =>
                  `${padX + p.t * scale},${padY + (H - p.heightMm) * scale}`,
              ),
            `${padX + first.t * scale},${padY + (H - first.heightMm) * scale}`,
          ].join(" ");
          return (
            <g
              className={
                pitched
                  ? "cad-elev-sloping-ceil"
                  : "cad-elev-sloping-ceil cad-elev-zone-ceil"
              }
              data-testid="elev-ceiling-clip"
            >
              <polygon points={poly} className="cad-elev-ceil-clip" />
              <polyline
                points={pts}
                className={
                  pitched
                    ? "cad-elev-ceil cad-elev-ceil-slope"
                    : "cad-elev-ceil cad-elev-ceil-zone"
                }
                fill="none"
              />
            </g>
          );
        })()}
        {/* Flat ceiling height-zone elev cues (overlay; slopingCeiling clip unchanged) */}
        {ceilingZoneElevCues.map((cue) => {
          const y = padY + (H - cue.heightMm) * scale;
          const x0 = padX + Math.min(cue.t0, cue.t1) * scale;
          const x1 = padX + Math.max(cue.t0, cue.t1) * scale;
          return (
            <g
              key={`elev-ceil-zone-${cue.zoneId}`}
              id={`elev-ceiling-zone-${cue.zoneId}`}
              data-testid={`elev-ceiling-zone-${cue.zoneId}`}
              data-height-mm={cue.heightMm}
              className={
                cue.selected
                  ? "cad-elev-ceiling-zone cad-selected"
                  : "cad-elev-ceiling-zone"
              }
              pointerEvents="none"
            >
              <line
                x1={x0}
                y1={y}
                x2={x1}
                y2={y}
                className="cad-elev-ceiling-zone-line"
              />
              <text
                x={(x0 + x1) / 2}
                y={y - 8}
                className="cad-elev-ceiling-zone-label"
              >
                {cue.label}
              </text>
            </g>
          );
        })}
        {/* Wall face with room/wall finish fill */}
        {(() => {
          const room = scene.roomFinishes ?? createDefaultRoomFinishes();
          const wf = wallFinish(wall, room);
          const fill = finishColor(wf, "#e8ecef");
          const hatch = hatchForFinish(wf);
          return (
            <g>
              <defs>
                <pattern
                  id={`elev-${hatchPatternId("brick")}`}
                  width="24"
                  height="12"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M0 6 H24 M0 12 H24 M12 0 V6 M0 6 V12 M24 6 V12"
                    stroke="#000"
                    strokeOpacity="0.12"
                    strokeWidth="1"
                    fill="none"
                  />
                </pattern>
              </defs>
              <rect
                id={`elev-wall-face-${wall.id}`}
                data-testid="elev-wall-face"
                data-wall-id={wall.id}
                x={padX}
                y={padY}
                width={len * scale}
                height={H * scale}
                className={[
                  "cad-elev-wall",
                  wallSelected ? "cad-selected" : "",
                  softLiveClashIds?.has(wall.id) === true ? "cad-clash" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ fill }}
              />
              {hatch === "brick" || hatch === "cross" ? (
                <rect
                  x={padX}
                  y={padY}
                  width={len * scale}
                  height={H * scale}
                  fill={`url(#elev-${hatchPatternId("brick")})`}
                  pointerEvents="none"
                />
              ) : null}
              {/* Wall name label — click selects wall without starting marquee (Lane 21). */}
              <text
                id={`elev-wall-label-${wall.id}`}
                data-testid="elev-wall-label"
                data-wall-id={wall.id}
                className={[
                  "cad-elev-wall-label",
                  wallSelected ? "cad-selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                x={padX + (len * scale) / 2}
                y={padY + H * scale + 16}
                textAnchor="middle"
                dominantBaseline="hanging"
                onPointerDown={(ev) => {
                  if (mode !== "select" || drawingTile || whiteboard) return;
                  if (ev.button !== 0) return;
                  ev.stopPropagation();
                  setViewFocus("elevation");
                  setSelectedId(wall.id);
                }}
              >
                {wall.name}
              </text>
            </g>
          );
        })()}

        {/* Pierce holes punched through the wall face */}
        {wallPierceHoles(wall, scene.objects).map((hole) => {
          const x = padX + hole.t0 * scale;
          const y = padY + (H - hole.z1) * scale;
          const w = (hole.t1 - hole.t0) * scale;
          const h = (hole.z1 - hole.z0) * scale;
          return (
            <rect
              key={`hole-${hole.id}`}
              x={x}
              y={y}
              width={Math.max(1, w)}
              height={Math.max(1, h)}
              className="cad-elev-wall-hole"
              pointerEvents="none"
            />
          );
        })}

        {/* Tile areas on elevation (rect + free-draw polygon) */}
        {(scene.layers.tiles !== false ? scene.tileAreas ?? [] : [])
          .filter((t) => !isFloorTile(t) && t.wallId === wall.id)
          .map((tile) => {
            const selected = isIdSelected(tile.id);
            const fill = finishColor(tile.finish, "#9aa3ad");
            const elevPoly = wallTileElevationPolygon(tile);
            if (tile.polygon && tile.polygon.length >= 3) {
              const pts = elevPoly
                .map((p) => {
                  const sx = padX + p.x * scale;
                  const sy = padY + (H - p.y) * scale;
                  return `${sx},${sy}`;
                })
                .join(" ");
              return (
                <polygon
                  key={tile.id}
                  points={pts}
                  className={
                    selected ? "cad-elev-tile cad-selected" : "cad-elev-tile"
                  }
                  style={{ fill }}
                  onPointerDown={(ev) => {
                    if (drawingTile) return;
                    ev.stopPropagation();
                    setSelectedId(tile.id);
                  }}
                />
              );
            }
            const x = padX + tile.alongMm * scale;
            const y = padY + (H - tile.zMm - tile.heightMm) * scale;
            const w = tile.widthMm * scale;
            const h = tile.heightMm * scale;
            return (
              <rect
                key={tile.id}
                x={x}
                y={y}
                width={Math.max(2, w)}
                height={Math.max(2, h)}
                className={
                  selected ? "cad-elev-tile cad-selected" : "cad-elev-tile"
                }
                style={{ fill }}
                onPointerDown={(ev) => {
                  if (drawingTile) return;
                  ev.stopPropagation();
                  setSelectedId(tile.id);
                }}
              />
            );
          })}

        {/* Feature panels / dado / picture rails / wall skirting on elevation */}
        {(scene.layers.wallFeatures !== false ? scene.wallFeatures ?? [] : [])
          .filter((f) => f.wallId === wall.id)
          .flatMap((feat) => {
            const spans = wallFeatureDrawSpans(wall, feat, scene.objects);
            const selected = isIdSelected(feat.id);
            const fill =
              feat.color ?? finishColor(feat.finish, "#b8956a");
            const h = feat.heightMm * scale;
            const y = padY + (H - feat.zMm - feat.heightMm) * scale;
            return spans.map((span, si) => {
              const x = padX + span.alongMm * scale;
              const w = span.widthMm * scale;
              return (
                <g key={`${feat.id}-${si}`}>
                  <rect
                    x={x}
                    y={y}
                    width={Math.max(2, w)}
                    height={Math.max(2, h)}
                    className={
                      selected
                        ? "cad-elev-wall-feature cad-selected"
                        : "cad-elev-wall-feature"
                    }
                    style={{ fill }}
                    data-kind={feat.kind}
                    data-testid={
                      feat.kind === "wallSkirting"
                        ? `elev-wall-skirting-${feat.id}`
                        : undefined
                    }
                    onPointerDown={(ev) => {
                      if (drawingTile) return;
                      ev.stopPropagation();
                      setSelectedId(feat.id);
                    }}
                  />
                  {feat.sku ? (
                    <text
                      x={x + Math.max(2, w) / 2}
                      y={y + Math.max(2, h) / 2 + 3}
                      className="cad-label-sm"
                      pointerEvents="none"
                    >
                      {feat.sku}
                    </text>
                  ) : null}
                </g>
              );
            });
          })}

        {/* Live tile draft on elevation */}
        {drawingTile && tileDraftStart && tileDraftCursor ? (
          <rect
            x={padX + Math.min(tileDraftStart.x, tileDraftCursor.x) * scale}
            y={
              padY +
              (H - Math.max(tileDraftStart.y, tileDraftCursor.y)) * scale
            }
            width={
              Math.max(2, Math.abs(tileDraftCursor.x - tileDraftStart.x) * scale)
            }
            height={
              Math.max(2, Math.abs(tileDraftCursor.y - tileDraftStart.y) * scale)
            }
            className="cad-elev-tile-draft"
            pointerEvents="none"
          />
        ) : null}
        {mode === "draw-tile-poly" && tilePolyDraft.length > 0 ? (
          <g className="cad-elev-tile-poly-draft" pointerEvents="none">
            <polyline
              points={[
                ...tilePolyDraft,
                ...(tileDraftCursor ? [tileDraftCursor] : []),
              ]
                .map((p) => {
                  const sx = padX + p.x * scale;
                  const sy = padY + (H - p.y) * scale;
                  return `${sx},${sy}`;
                })
                .join(" ")}
              className="cad-elev-tile-draft"
              fill="none"
            />
          </g>
        ) : null}

        {/* Ghost at drag-start pose (turns red on soft live clash) */}
        {drag
          ? (() => {
              const gw = drag.elevW * scale;
              const obj = scene.objects.find((o) => o.id === drag.id);
              const hMm = obj?.height ?? 720;
              const gh = hMm * scale;
              const gx = padX + drag.startT * scale - gw / 2;
              const gy = padY + (H - drag.startZ - hMm) * scale;
              return (
                <g
                  id="elev-drag-ghost"
                  pointerEvents="none"
                  data-soft-clash={softClashActive ? "1" : "0"}
                >
                  <rect
                    x={gx}
                    y={gy}
                    width={gw}
                    height={gh}
                    className={[
                      "cad-elev-ghost",
                      softClashActive ? "cad-elev-ghost-clash" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  />
                </g>
              );
            })()
          : null}

        {items.map((obj) => {
          const t = projectOnWall(wall, obj);
          const w = elevWidth(obj);
          const x = padX + t * scale - (w * scale) / 2;
          const y = padY + (H - obj.z - obj.height) * scale;
          const selected = isIdSelected(obj.id);
          const softClashing = softLiveClashIds?.has(obj.id) === true;
          const dragging = drag?.ids.includes(obj.id) === true;
          const dragClashCls =
            dragging && softClashing ? "cad-soft-clash" : "";
          if (isOpeningKind(obj.kind)) {
            const cls = [
              "cad-elev-opening",
              `cad-elev-opening-${obj.kind}`,
              selected ? "cad-selected" : "",
              softClashing ? "cad-clash" : "",
              dragging ? "cad-elev-obj-dragging" : "",
              dragClashCls,
            ]
              .filter(Boolean)
              .join(" ");
            const ow = w * scale;
            const oh = obj.height * scale;
            const revealPx = isDoorOrWindow(obj.kind)
              ? Math.min(ow / 2 - 1, oh / 2 - 1, openingRevealMm(obj) * scale)
              : 0;
            const sillDepth = isDoorOrWindow(obj.kind)
              ? openingSillDepthMm(obj)
              : 0;
            /* Elev cue thickness for sill ledge (visual band, not plan depth). */
            const sillBand = Math.min(
              oh * 0.2,
              Math.max(2, (sillDepth > 0 ? Math.max(20, sillDepth) : 0) * scale * 0.35),
            );
            return (
              <g key={obj.id} id={`elev-opening-${obj.id}`}>
                <rect
                  x={x}
                  y={y}
                  width={ow}
                  height={oh}
                  className={cls}
                  onPointerDown={(ev) => onObjectPointerDown(ev, obj)}
                />
                {revealPx > 0.5 ? (
                  <rect
                    x={x + revealPx}
                    y={y + revealPx}
                    width={Math.max(1, ow - revealPx * 2)}
                    height={Math.max(1, oh - revealPx * 2)}
                    className="cad-elev-opening-reveal"
                    data-opening-cue="reveal"
                    pointerEvents="none"
                  />
                ) : null}
                {sillBand > 0.5 ? (
                  <rect
                    x={x}
                    y={y + oh - sillBand}
                    width={ow}
                    height={sillBand}
                    className="cad-elev-opening-sill"
                    data-opening-cue="sill"
                    pointerEvents="none"
                  />
                ) : null}
                {isDoorOrWindow(obj.kind) ? (
                  <line
                    x1={x}
                    y1={y}
                    x2={x + ow}
                    y2={y}
                    className="cad-elev-opening-lintel"
                    data-opening-cue="lintel"
                    pointerEvents="none"
                  />
                ) : null}
                {obj.kind === "window" ? (
                  <>
                    <line
                      x1={x + ow / 2}
                      y1={y}
                      x2={x + ow / 2}
                      y2={y + oh}
                      className="cad-elev-opening-mullion"
                      pointerEvents="none"
                    />
                    <line
                      x1={x}
                      y1={y + oh / 2}
                      x2={x + ow}
                      y2={y + oh / 2}
                      className="cad-elev-opening-mullion"
                      pointerEvents="none"
                    />
                  </>
                ) : null}
                {obj.sku ? (
                  <text
                    x={x + ow / 2}
                    y={y + oh / 2 + 4}
                    className="cad-label-sm"
                  >
                    {obj.sku}
                  </text>
                ) : null}
                {showPosNumbers ? (
                  <ElevPosBadge
                    n={resolvePositionNumber(scene.positionNumbers, obj.id)}
                    x={x + ow - 8}
                    y={y + 10}
                  />
                ) : null}
              </g>
            );
          }
          const faceW = w;
          const faceH = obj.height;
          const front = resolveDoorFront(obj);
          const fill = front
            ? resolveDoorFrontColor(obj)
            : (obj.color ?? "#d5dae0");
          const handle = resolveHandle(obj);
          const mark =
            handle && handle.style !== "none"
              ? elevHandleMark(faceW, faceH, handle)
              : null;
          const isGlass =
            front?.typeId === "glass" || front?.typeId === "highgloss";
          const isShaker =
            front?.typeId === "shaker" || front?.typeId === "frame";
          const isReeded = front?.typeId === "reeded";
          return (
            <g key={obj.id}>
              <rect
                x={x}
                y={y}
                width={w * scale}
                height={obj.height * scale}
                fill={fill}
                className={[
                  "cad-elev-obj",
                  front ? "cad-elev-obj-front" : "",
                  isGlass ? "cad-elev-obj-glass" : "",
                  selected ? "cad-selected" : "",
                  softClashing ? "cad-clash" : "",
                  dragging ? "cad-elev-obj-dragging" : "",
                  dragClashCls,
                ]
                  .filter(Boolean)
                  .join(" ")}
                onPointerDown={(ev) => onObjectPointerDown(ev, obj)}
              />
              {isShaker ? (
                <rect
                  x={x + w * scale * 0.12}
                  y={y + faceH * scale * 0.12}
                  width={w * scale * 0.76}
                  height={faceH * scale * 0.76}
                  className="cad-elev-front-inset"
                  pointerEvents="none"
                />
              ) : null}
              {isReeded
                ? [-0.3, -0.15, 0, 0.15, 0.3].map((ox) => (
                    <rect
                      key={ox}
                      x={x + w * scale * (0.5 + ox) - w * scale * 0.02}
                      y={y + faceH * scale * 0.08}
                      width={Math.max(1, w * scale * 0.04)}
                      height={faceH * scale * 0.84}
                      className="cad-elev-front-inset"
                      pointerEvents="none"
                    />
                  ))
                : null}
              {mark ? (
                mark.kind === "knob" ? (
                  <circle
                    cx={x + mark.cx * scale}
                    cy={y + mark.cy * scale}
                    r={Math.max(2.5, (mark.w * scale) / 2)}
                    className="cad-elev-handle cad-elev-handle-knob"
                    style={mark.color ? { fill: mark.color } : undefined}
                    pointerEvents="none"
                  />
                ) : (
                  <rect
                    x={x + (mark.cx - mark.w / 2) * scale}
                    y={y + (mark.cy - mark.h / 2) * scale}
                    width={Math.max(2, mark.w * scale)}
                    height={Math.max(2, mark.h * scale)}
                    className={
                      mark.kind === "integrated"
                        ? "cad-elev-handle cad-elev-handle-int"
                        : mark.kind === "cup"
                          ? "cad-elev-handle cad-elev-handle-cup"
                          : mark.kind === "bow"
                            ? "cad-elev-handle cad-elev-handle-bow"
                            : "cad-elev-handle cad-elev-handle-bar"
                    }
                    style={mark.color ? { fill: mark.color } : undefined}
                    pointerEvents="none"
                  />
                )
              ) : null}
              {obj.sku ? (
                <text
                  x={x + (w * scale) / 2}
                  y={y + (obj.height * scale) / 2 + 4}
                  className="cad-label-sm"
                >
                  {obj.sku}
                </text>
              ) : null}
              {showPosNumbers ? (
                <ElevPosBadge
                  n={resolvePositionNumber(scene.positionNumbers, obj.id)}
                  x={x + w * scale - 8}
                  y={y + 10}
                />
              ) : null}
            </g>
          );
        })}

        {/* Pipe elevation cues (height band along wall) */}
        {pipeElevMarks.map(({ pipe, t0, t1 }) => {
          const y = padY + (H - pipe.heightMm) * scale;
          const x0 = padX + Math.min(t0, t1) * scale;
          const x1 = padX + Math.max(t0, t1) * scale;
          const selected = isIdSelected(pipe.id);
          return (
            <g
              key={`elev-pipe-${pipe.id}`}
              className={
                selected ? "cad-elev-pipe cad-selected" : "cad-elev-pipe"
              }
              onPointerDown={(ev) => {
                if (mode === "place-install") return;
                ev.stopPropagation();
                setSelectedId(pipe.id);
              }}
            >
              <line
                x1={x0}
                y1={y}
                x2={x1}
                y2={y}
                className={`cad-elev-pipe-line cad-pipe-${pipe.media}`}
                style={{ stroke: pipeMediaStroke(pipe.media) }}
              />
              <text
                x={(x0 + x1) / 2}
                y={y - 6}
                className="cad-elev-install-label"
              >
                {pipe.media} Ø{pipe.diameterMm} ·{" "}
                {Math.round(pipeLengthMm(pipe.points))}mm @{" "}
                {Math.round(pipe.heightMm)}
              </text>
            </g>
          );
        })}

        {/* Install elevation marks */}
        {installMarks.map((sym) => {
          const { ux, uy } = wallUnit(wall);
          const t =
            typeof sym.wallOffsetMm === "number" && sym.wallId === wall.id
              ? sym.wallOffsetMm
              : (sym.x - wall.start.x) * ux + (sym.y - wall.start.y) * uy;
          const markR = 7;
          const cx = padX + t * scale;
          const cy = padY + (H - sym.heightMm) * scale;
          const selected = isIdSelected(sym.id);
          const mount = resolveInstallMount(sym);
          return (
            <g
              key={sym.id}
              className={
                selected
                  ? "cad-elev-install cad-selected"
                  : "cad-elev-install"
              }
              onPointerDown={(ev) => {
                if (mode === "place-install") return;
                ev.stopPropagation();
                setSelectedId(sym.id);
              }}
            >
              <line
                x1={cx}
                y1={
                  mount === "ceiling"
                    ? padY
                    : mount === "floor"
                      ? padY + H * scale
                      : padY + H * scale
                }
                x2={cx}
                y2={cy}
                className="cad-elev-install-leader"
                pointerEvents="none"
              />
              {mount === "ceiling" ? (
                <rect
                  x={cx - markR}
                  y={cy - markR}
                  width={markR * 2}
                  height={markR * 2}
                  rx={2}
                  className={`cad-elev-install-disk cad-install-${sym.kind}`}
                />
              ) : (
                <circle
                  cx={cx}
                  cy={cy}
                  r={markR}
                  className={`cad-elev-install-disk cad-install-${sym.kind}`}
                />
              )}
              <text
                x={cx + markR + 4}
                y={cy + 4}
                className="cad-elev-install-label"
              >
                {installGlyphLetter(sym.kind)} {Math.round(sym.heightMm)}
                {mount !== "wall" ? ` · ${mount}` : ""}
              </text>
            </g>
          );
        })}

        {/* Vertical / horizontal dims */}
        {/* Whiteboard marks (elevation) */}
        {scene.layers.annotations !== false
          ? (scene.annotations ?? [])
              .filter(
                (a) =>
                  resolveAnnotationView(a) === "elevation" &&
                  (!a.wallId || a.wallId === wall.id),
              )
              .map((a) => {
                const kind = resolveAnnotationKind(a);
                const p0 = wallToElevSvg(a.x, a.y);
                const p1 =
                  a.x2 != null && a.y2 != null
                    ? wallToElevSvg(a.x2, a.y2)
                    : null;
                const label = annotationDisplayText(a);
                const selected = isIdSelected(a.id);
                const stroke =
                  a.color ?? (kind === "measure" ? "#c62828" : "#1e5aab");
                return (
                  <g
                    key={a.id}
                    className={
                      selected ? "cad-wb-mark cad-selected" : "cad-wb-mark"
                    }
                    onPointerDown={(ev) => {
                      ev.stopPropagation();
                      setSelectedId(a.id);
                    }}
                  >
                    {kind === "measure" && p1 ? (
                      <>
                        <line
                          x1={p0.x}
                          y1={p0.y}
                          x2={p1.x}
                          y2={p1.y}
                          className="cad-wb-measure"
                          style={{ stroke }}
                        />
                        <text
                          x={(p0.x + p1.x) / 2}
                          y={(p0.y + p1.y) / 2 - 6}
                          className="cad-annotation"
                          style={{ fill: stroke, fontSize: 11 }}
                        >
                          {label}
                        </text>
                      </>
                    ) : (
                      <text
                        x={p0.x}
                        y={p0.y}
                        className="cad-annotation"
                        style={{ fill: stroke, fontSize: 11 }}
                      >
                        {label}
                      </text>
                    )}
                  </g>
                );
              })
          : null}

        {mode === "measure" && wbDraftStart && wbDraftCursor ? (
          <g className="cad-draft" pointerEvents="none">
            <line
              x1={wallToElevSvg(wbDraftStart.x, wbDraftStart.y).x}
              y1={wallToElevSvg(wbDraftStart.x, wbDraftStart.y).y}
              x2={wallToElevSvg(wbDraftCursor.x, wbDraftCursor.y).x}
              y2={wallToElevSvg(wbDraftCursor.x, wbDraftCursor.y).y}
              className="cad-wb-measure-draft"
            />
            <text
              x={
                (wallToElevSvg(wbDraftStart.x, wbDraftStart.y).x +
                  wallToElevSvg(wbDraftCursor.x, wbDraftCursor.y).x) /
                2
              }
              y={
                (wallToElevSvg(wbDraftStart.x, wbDraftStart.y).y +
                  wallToElevSvg(wbDraftCursor.x, wbDraftCursor.y).y) /
                  2 -
                6
              }
              className="cad-dim-text"
            >
              {Math.round(
                Math.hypot(
                  wbDraftCursor.x - wbDraftStart.x,
                  wbDraftCursor.y - wbDraftStart.y,
                ),
              )}{" "}
              mm
            </text>
          </g>
        ) : null}

        {/* Rubber-band multi-select box (Wave 12 · Lane 13) — above objects, under dims */}
        {marqueeRect ? (
          <rect
            id="elev-rubber-band"
            data-testid="elev-rubber-band"
            data-additive={marquee?.additive ? "1" : "0"}
            x={padX + marqueeRect.minT * scale}
            y={padY + (H - marqueeRect.maxZ) * scale}
            width={Math.max(0, (marqueeRect.maxT - marqueeRect.minT) * scale)}
            height={Math.max(0, (marqueeRect.maxZ - marqueeRect.minZ) * scale)}
            className={[
              "cad-elev-rubber-band",
              marquee?.additive ? "cad-elev-rubber-band-additive" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            pointerEvents="none"
          />
        ) : null}

        {/* Auto elev dim chains — cabinets + openings; pointer-events none so drag stays intact */}
        {showElevDims ? (
          <g
            id="elevation-dim-chains"
            className="cad-dim cad-elev-dim-chains"
            pointerEvents="none"
          >
            {elevDims.map((d) => {
              const p1 = {
                x: padX + d.x1 * scale,
                y: padY + (H - d.y1) * scale,
              };
              const p2 = {
                x: padX + d.x2 * scale,
                y: padY + (H - d.y2) * scale,
              };
              const mx = (p1.x + p2.x) / 2;
              const my = (p1.y + p2.y) / 2;
              const markerR = 2.5;
              return (
                <g
                  key={d.id}
                  id={`elev-dim-${d.id}`}
                  data-elev-dim={d.id}
                  data-elev-dim-axis={d.axis}
                  className="cad-elev-dim"
                >
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />
                  <circle cx={p1.x} cy={p1.y} r={markerR} />
                  <circle cx={p2.x} cy={p2.y} r={markerR} />
                  {d.axis === "width" ? (
                    <text
                      x={mx}
                      y={my + 12}
                      className="cad-dim-text"
                    >
                      {d.label}
                    </text>
                  ) : (
                    <text
                      x={mx + 10}
                      y={my + 4}
                      className="cad-dim-text cad-elev-dim-text-v"
                    >
                      {d.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ) : null}
      </svg>
      <div className="cad-viewport-hint">
        {drag && softClashActive
          ? `Soft clash — overlapping (drop still allowed) · Esc cancel · snap ${SNAP_MM}mm`
          : mode === "place-install"
            ? `Click wall face to place ${INSTALL_KIND_LABELS[installPlaceKind].toLowerCase()} at height · Esc via Select`
            : mode === "annotate-text"
              ? "Text note: click elevation · Esc cancel · local whiteboard"
              : mode === "measure"
                ? wbDraftStart
                  ? "Measure: click end · Esc cancel · local whiteboard"
                  : "Measure: click start on elevation · Esc exit"
                : isMarqueeing
                  ? marquee?.additive
                    ? "Marquee add · release to select · Esc cancel"
                    : "Marquee select · release to select · Esc cancel"
                  : `Drag face = marquee · Alt-click face / click label = select wall · snap ${SNAP_MM}mm · Esc cancel`}
      </div>
    </div>
  );
}

/** Elevation-like sectional cut through the active section plane. */
function SectionCutViewport({
  scene,
  plane,
  setViewFocus,
}: {
  scene: CadScene;
  plane: SectionPlane | null;
  setViewFocus: (f: ViewFocus) => void;
}) {
  const H = scene.roomHeightMm;
  const padX = 80;
  const padY = 40;
  const scale = 0.14;
  const len = plane ? sectionLength(plane) : 2000;
  const svgW = len * scale + padX * 2;
  const svgH = H * scale + padY * 2 + 40;
  const items = useMemo(
    () => (plane ? sectionElevationItems(scene, plane) : []),
    [scene, plane],
  );
  const showPosNumbers =
    scene.layers.positionNumbers !== false &&
    scene.positionNumbers?.visible !== false &&
    scene.positionNumbers?.showOnElevations !== false;
  const planes = scene.sectionPlanes ?? [];

  return (
    <div className="cad-viewport cad-elevation cad-section-view" id="elevation-viewport">
      <div className="cad-viewport-titlebar">
        <span>
          Section {plane ? plane.name : "—"}
          {plane ? ` · cut ${Math.round(len)} mm` : ""}
        </span>
        <select
          className="cad-wall-select"
          id="section-plane-select"
          value={plane?.id ?? ""}
          disabled={planes.length === 0}
          onChange={(e) => {
            const id = e.target.value || null;
            setActiveSectionId(id);
            setViewFocus("section");
          }}
          title="Active section plane"
        >
          {planes.length === 0 ? (
            <option value="">No sections</option>
          ) : (
            planes.map((p) => (
              <option key={p.id} value={p.id}>
                Section {p.name}
              </option>
            ))
          )}
        </select>
      </div>
      {plane ? (
        <svg
          className="cad-elevation-svg cad-section-svg"
          viewBox={`0 0 ${svgW} ${svgH}`}
          width="100%"
          height="100%"
          onPointerDown={() => setViewFocus("section")}
        >
          <line
            x1={padX}
            y1={padY + H * scale}
            x2={padX + len * scale}
            y2={padY + H * scale}
            className="cad-elev-floor"
          />
          <line
            x1={padX}
            y1={padY}
            x2={padX + len * scale}
            y2={padY}
            className="cad-elev-ceil"
          />
          <rect
            x={padX}
            y={padY}
            width={len * scale}
            height={H * scale}
            className="cad-section-band"
          />
          {/* Cut plane indicator (center vertical dash) */}
          <line
            x1={padX}
            y1={padY}
            x2={padX}
            y2={padY + H * scale}
            className="cad-section-cut-edge"
          />
          <line
            x1={padX + len * scale}
            y1={padY}
            x2={padX + len * scale}
            y2={padY + H * scale}
            className="cad-section-cut-edge"
          />

          {items.map(({ obj, t, elevW }) => {
            const x = padX + t * scale - (elevW * scale) / 2;
            const y = padY + (H - obj.z - obj.height) * scale;
            const selected = isIdSelected(obj.id);
            const n = showPosNumbers
              ? resolvePositionNumber(scene.positionNumbers, obj.id)
              : null;
            return (
              <g key={obj.id}>
                <rect
                  x={x}
                  y={y}
                  width={Math.max(2, elevW * scale)}
                  height={Math.max(2, obj.height * scale)}
                  fill={obj.color ?? "#d5dae0"}
                  className={
                    selected ? "cad-elev-obj cad-selected" : "cad-elev-obj"
                  }
                  onPointerDown={(ev) => {
                    ev.stopPropagation();
                    setSelectedId(obj.id);
                    setViewFocus("section");
                  }}
                />
                {obj.sku ? (
                  <text
                    x={x + (elevW * scale) / 2}
                    y={y + (obj.height * scale) / 2 + 4}
                    className="cad-label-sm"
                  >
                    {obj.sku}
                  </text>
                ) : null}
                {n != null ? (
                  <g
                    className="cad-pos-number cad-elev-pos"
                    transform={`translate(${x + elevW * scale - 8} ${y + 10})`}
                    pointerEvents="none"
                  >
                    <circle r={8} className="cad-pos-disk" />
                    <text y={3} className="cad-pos-label">
                      {n}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}

          <g className="cad-dim">
            <line
              x1={padX + len * scale + 28}
              y1={padY}
              x2={padX + len * scale + 28}
              y2={padY + H * scale}
            />
            <text
              x={padX + len * scale + 40}
              y={padY + (H * scale) / 2}
              className="cad-dim-text"
            >
              {H}
            </text>
            <line
              x1={padX}
              y1={padY + H * scale + 24}
              x2={padX + len * scale}
              y2={padY + H * scale + 24}
            />
            <text
              x={padX + (len * scale) / 2}
              y={padY + H * scale + 40}
              className="cad-dim-text"
            >
              {Math.round(len)}
            </text>
          </g>
        </svg>
      ) : (
        <div className="cad-viewport-hint">
          No section plane — use Plan tool “Section cut” (two clicks) to place one.
        </div>
      )}
      <div className="cad-viewport-hint">
        {plane
          ? `Sectional cut ${plane.name} · looking ${plane.lookSign === 1 ? "left" : "right"} of cut · updates with scene`
          : "Place a section line in Plan to open the cut view"}
      </div>
    </div>
  );
}
