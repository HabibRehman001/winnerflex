/**
 * Room finishes + tile-area helpers (Master §5).
 * Material presets live in @studiocad/drawing decor material library.
 */

import {
  DEFAULT_CEILING_FINISH,
  DEFAULT_FLOOR_FINISH,
  DEFAULT_TILE_FINISH,
  DEFAULT_WALL_FINISH,
  getMaterialPreset,
  isMaterialPresetId,
  listMaterialPresets,
  resolveFinishColor,
  type FinishRef,
  type MaterialPreset,
  type MaterialPresetId,
} from "@studiocad/drawing";
import type {
  CadScene,
  RoomFinishes,
  SceneObject,
  TileArea,
  TileSurface,
  Vec2,
  Wall,
  WallFeature,
  WallFeatureKind,
} from "./sceneTypes.js";
import { isWallFeatureKind } from "./covering.js";

export const DEFAULT_TILE_BAND_HEIGHT_MM = 450;
export const DEFAULT_TILE_DEPTH_MM = 10;
/** Gap above worktop top before tile band starts (mm). */
export const DEFAULT_TILE_GAP_ABOVE_WORKTOP_MM = 0;

export function createDefaultRoomFinishes(): RoomFinishes {
  return {
    walls: { ...DEFAULT_WALL_FINISH },
    floor: { ...DEFAULT_FLOOR_FINISH },
    ceiling: { ...DEFAULT_CEILING_FINISH },
  };
}

export function normalizeFinishRef(raw: unknown): FinishRef | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  const materialId =
    typeof rec.materialId === "string" ? rec.materialId : undefined;
  if (!materialId || !isMaterialPresetId(materialId)) return undefined;
  const color =
    typeof rec.color === "string" && rec.color.trim()
      ? rec.color.trim()
      : undefined;
  return color
    ? { materialId: materialId as MaterialPresetId, color }
    : { materialId: materialId as MaterialPresetId };
}

export function normalizeRoomFinishes(raw: unknown): RoomFinishes {
  const defaults = createDefaultRoomFinishes();
  if (!raw || typeof raw !== "object") return defaults;
  const rec = raw as Record<string, unknown>;
  return {
    walls: normalizeFinishRef(rec.walls) ?? defaults.walls,
    floor: normalizeFinishRef(rec.floor) ?? defaults.floor,
    ceiling: normalizeFinishRef(rec.ceiling) ?? defaults.ceiling,
  };
}

function normalizeTilePolygon(raw: unknown): Vec2[] | undefined {
  if (!Array.isArray(raw) || raw.length < 3) return undefined;
  const pts: Vec2[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const rec = p as Record<string, unknown>;
    const x = Number(rec.x);
    const y = Number(rec.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    pts.push({ x, y });
  }
  return pts.length >= 3 ? pts : undefined;
}

export function tileSurfaceOf(tile: TileArea): TileSurface {
  if (tile.surface === "floor") return "floor";
  if (tile.surface === "wall") return "wall";
  if (!tile.wallId || tile.wallId === "floor" || tile.wallId === "__floor__") {
    return "floor";
  }
  return "wall";
}

export function isFloorTile(tile: TileArea): boolean {
  return tileSurfaceOf(tile) === "floor";
}

/** Axis-aligned bounds of a polygon (mm). */
export function polygonAabb(pts: Vec2[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/** Closed SVG/path points string for a plan polygon. */
export function polygonPointsAttr(pts: Vec2[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(" ");
}

export function normalizeTileArea(raw: unknown): TileArea | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.id !== "string") return null;
  const surfaceRaw = rec.surface;
  const surface: TileSurface | undefined =
    surfaceRaw === "floor" || surfaceRaw === "wall" ? surfaceRaw : undefined;
  const wallId =
    typeof rec.wallId === "string"
      ? rec.wallId
      : surface === "floor"
        ? "floor"
        : "";
  if (!wallId && surface !== "floor") return null;
  const finish = normalizeFinishRef(rec.finish) ?? { ...DEFAULT_TILE_FINISH };
  const polygon = normalizeTilePolygon(rec.polygon);
  const alongMm = Number(rec.alongMm);
  const widthMm = Number(rec.widthMm);
  const zMm = Number(rec.zMm);
  const heightMm = Number(rec.heightMm);
  const depthMm = Number(rec.depthMm);
  if (
    ![alongMm, widthMm, zMm, heightMm, depthMm].every((n) => Number.isFinite(n))
  ) {
    return null;
  }
  const resolvedSurface: TileSurface =
    surface ??
    (wallId === "floor" || wallId === "__floor__" || wallId === ""
      ? "floor"
      : "wall");
  return {
    id: rec.id,
    name: typeof rec.name === "string" && rec.name.trim() ? rec.name : "Tile area",
    wallId: resolvedSurface === "floor" ? wallId || "floor" : wallId,
    surface: resolvedSurface,
    alongMm,
    widthMm: Math.max(1, widthMm),
    zMm: Math.max(0, zMm),
    heightMm: Math.max(1, heightMm),
    depthMm: Math.max(1, depthMm),
    finish,
    ...(typeof rec.sourceWorktopId === "string"
      ? { sourceWorktopId: rec.sourceWorktopId }
      : {}),
    ...(polygon ? { polygon } : {}),
  };
}

export function normalizeWallFeature(raw: unknown): WallFeature | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.id !== "string" || typeof rec.wallId !== "string") return null;
  const kindRaw = typeof rec.kind === "string" ? rec.kind : "";
  if (!isWallFeatureKind(kindRaw)) return null;
  const kind = kindRaw as WallFeatureKind;
  const finish =
    normalizeFinishRef(rec.finish) ??
    ({ materialId: "paint-warm" } as FinishRef);
  const alongMm = Number(rec.alongMm);
  const widthMm = Number(rec.widthMm);
  const zMm = Number(rec.zMm);
  const heightMm = Number(rec.heightMm);
  const depthMm = Number(rec.depthMm);
  if (
    ![alongMm, widthMm, zMm, heightMm, depthMm].every((n) => Number.isFinite(n))
  ) {
    return null;
  }
  return {
    id: rec.id,
    kind,
    name:
      typeof rec.name === "string" && rec.name.trim()
        ? rec.name
        : kind === "dadoRail"
          ? "Dado rail"
          : kind === "pictureRail"
            ? "Picture rail"
            : kind === "wallSkirting"
              ? "Wall skirting"
              : "Feature panel",
    wallId: rec.wallId,
    alongMm: Math.max(0, alongMm),
    widthMm: Math.max(20, widthMm),
    zMm: Math.max(0, zMm),
    heightMm: Math.max(10, heightMm),
    depthMm: Math.max(2, depthMm),
    finish,
    ...(typeof rec.sku === "string" && rec.sku.trim()
      ? { sku: rec.sku.trim() }
      : {}),
    ...(typeof rec.finishId === "string" && rec.finishId.trim()
      ? { finishId: rec.finishId.trim() }
      : {}),
    ...(typeof rec.color === "string" && rec.color.trim()
      ? { color: rec.color.trim() }
      : {}),
    ...(typeof rec.description === "string" && rec.description.trim()
      ? { description: rec.description.trim() }
      : {}),
  };
}

export function wallFinish(
  wall: Wall,
  room: RoomFinishes | undefined,
): FinishRef {
  return wall.finish ?? room?.walls ?? DEFAULT_WALL_FINISH;
}

/** True when the wall carries its own finish (not room default). */
export function wallHasFinishOverride(wall: Wall): boolean {
  return wall.finish != null && typeof wall.finish.materialId === "string";
}

/**
 * Paint / tile / all wall-applicable presets for the per-wall finish picker.
 * Room-global finishes stay on roomFinishes; this only lists assignable presets.
 */
export function listWallAssignablePresets(
  category: "paint" | "tile" | "all" = "all",
): MaterialPreset[] {
  const wallPresets = listMaterialPresets("wall");
  if (category === "all") return wallPresets;
  return wallPresets.filter((p) => p.category === category);
}

export function finishColor(
  finish: FinishRef | undefined,
  fallback = "#f4f1ea",
): string {
  return resolveFinishColor(finish) || fallback;
}

export function materialLabel(materialId: string | undefined): string {
  return getMaterialPreset(materialId)?.name ?? materialId ?? "—";
}

function wallLength(wall: Wall): number {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

function wallUnit(wall: Wall): { ux: number; uy: number; len: number } {
  const len = wallLength(wall);
  if (len < 1e-6) return { ux: 1, uy: 0, len: 0 };
  return {
    ux: (wall.end.x - wall.start.x) / len,
    uy: (wall.end.y - wall.start.y) / len,
    len,
  };
}

/** Project object AABB center onto wall axis (mm from start). */
export function projectObjectAlongWall(wall: Wall, obj: SceneObject): number {
  const { ux, uy } = wallUnit(wall);
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  return (cx - wall.start.x) * ux + (cy - wall.start.y) * uy;
}

/**
 * Build a tile band above a wall-attached worktop span.
 * Uses worktop AABB projected onto the nearest/selected wall.
 */
export function buildTileBandAboveWorktop(
  scene: CadScene,
  worktop: SceneObject,
  opts?: {
    heightMm?: number;
    depthMm?: number;
    gapMm?: number;
    finish?: FinishRef;
    wallId?: string;
    id?: string;
  },
): TileArea | null {
  if (worktop.kind !== "worktop") return null;
  const wallId = opts?.wallId ?? worktop.wallId ?? scene.activeWallId;
  const wall = scene.walls.find((w) => w.id === wallId)
    ?? (worktop.wallId
      ? scene.walls.find((w) => w.id === worktop.wallId)
      : undefined)
    ?? pickNearestWall(scene.walls, worktop);
  if (!wall) return null;

  const { ux, uy, len } = wallUnit(wall);
  if (len < 1) return null;

  const corners: { x: number; y: number }[] = worktop.outline?.length
    ? worktop.outline
    : [
        { x: worktop.x, y: worktop.y },
        { x: worktop.x + worktop.width, y: worktop.y },
        { x: worktop.x + worktop.width, y: worktop.y + worktop.depth },
        { x: worktop.x, y: worktop.y + worktop.depth },
      ];

  let minT = Infinity;
  let maxT = -Infinity;
  for (const c of corners) {
    const t = (c.x - wall.start.x) * ux + (c.y - wall.start.y) * uy;
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  if (!Number.isFinite(minT) || maxT - minT < 20) return null;

  const alongMm = Math.max(0, Math.min(len, minT));
  const widthMm = Math.max(50, Math.min(len - alongMm, maxT - minT));
  const heightMm = opts?.heightMm ?? DEFAULT_TILE_BAND_HEIGHT_MM;
  const depthMm = opts?.depthMm ?? DEFAULT_TILE_DEPTH_MM;
  const gapMm = opts?.gapMm ?? DEFAULT_TILE_GAP_ABOVE_WORKTOP_MM;
  const zMm = worktop.z + worktop.height + gapMm;

  return {
    id: opts?.id ?? `tile-${worktop.id}`,
    name: `Tile above ${worktop.name}`,
    wallId: wall.id,
    alongMm,
    widthMm,
    zMm,
    heightMm,
    depthMm,
    finish: opts?.finish ?? { ...DEFAULT_TILE_FINISH },
    sourceWorktopId: worktop.id,
  };
}

function pickNearestWall(walls: Wall[], obj: SceneObject): Wall | undefined {
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  let best: Wall | undefined;
  let bestDist = Infinity;
  for (const wall of walls) {
    const { ux, uy, len } = wallUnit(wall);
    if (len < 1) continue;
    const t = Math.max(
      0,
      Math.min(len, (cx - wall.start.x) * ux + (cy - wall.start.y) * uy),
    );
    const px = wall.start.x + t * ux;
    const py = wall.start.y + t * uy;
    const d = Math.hypot(cx - px, cy - py);
    if (d < bestDist) {
      bestDist = d;
      best = wall;
    }
  }
  return best;
}

export interface AutoTileBandParams {
  heightMm?: number;
  depthMm?: number;
  gapMm?: number;
  finish?: FinishRef;
  /** Replace existing auto bands for the same worktop ids. */
  replaceExisting?: boolean;
}

/**
 * Auto-create tile bands above wall-run worktops (not freestanding islands
 * far from walls). Returns new TileArea list for the scene.
 */
export function autoTileBandsAboveWorktops(
  scene: CadScene,
  params?: AutoTileBandParams,
): TileArea[] {
  const heightMm = params?.heightMm ?? DEFAULT_TILE_BAND_HEIGHT_MM;
  const depthMm = params?.depthMm ?? DEFAULT_TILE_DEPTH_MM;
  const gapMm = params?.gapMm ?? DEFAULT_TILE_GAP_ABOVE_WORKTOP_MM;
  const finish = params?.finish ?? { ...DEFAULT_TILE_FINISH };
  const replace = params?.replaceExisting !== false;

  const worktops = scene.objects.filter((o) => o.kind === "worktop");
  const created: TileArea[] = [];
  const keepSource = new Set<string>();

  for (const wt of worktops) {
    const wall = wt.wallId
      ? scene.walls.find((w) => w.id === wt.wallId)
      : pickNearestWall(scene.walls, wt);
    if (!wall) continue;
    /* Skip island-like tops more than ~900mm from any wall face. */
    const cx = wt.x + wt.width / 2;
    const cy = wt.y + wt.depth / 2;
    const { ux, uy, len } = wallUnit(wall);
    const t = Math.max(
      0,
      Math.min(len, (cx - wall.start.x) * ux + (cy - wall.start.y) * uy),
    );
    const px = wall.start.x + t * ux;
    const py = wall.start.y + t * uy;
    if (Math.hypot(cx - px, cy - py) > 900) continue;

    const band = buildTileBandAboveWorktop(scene, wt, {
      heightMm,
      depthMm,
      gapMm,
      finish,
      wallId: wall.id,
      id: `tile-auto-${wt.id}`,
    });
    if (!band) continue;
    created.push(band);
    keepSource.add(wt.id);
  }

  const prev = scene.tileAreas ?? [];
  const retained = replace
    ? prev.filter(
        (t) =>
          !t.sourceWorktopId ||
          !keepSource.has(t.sourceWorktopId) ||
          !created.some((c) => c.sourceWorktopId === t.sourceWorktopId),
      )
    : prev;

  /* Drop replaced auto ids then append. */
  const retainedIds = new Set(retained.map((t) => t.id));
  const merged = [
    ...retained.filter((t) => !created.some((c) => c.id === t.id)),
    ...created.filter((c) => !retainedIds.has(c.id) || replace),
  ];
  /* Prefer created over retained with same id. */
  const byId = new Map<string, TileArea>();
  for (const t of retained) byId.set(t.id, t);
  for (const t of created) byId.set(t.id, t);
  return [...byId.values()];
}

/** Plan-space rectangle for a tile area along a wall (thin strip inside room). */
export function tileAreaPlanQuad(
  wall: Wall,
  tile: TileArea,
): { x: number; y: number; width: number; height: number; angleDeg: number } | null {
  if (isFloorTile(tile)) return null;
  const { ux, uy, len } = wallUnit(wall);
  if (len < 1) return null;
  const nx = -uy;
  const ny = ux;
  const along = Math.max(0, Math.min(len, tile.alongMm));
  const width = Math.max(1, Math.min(len - along, tile.widthMm));
  const inset = wall.thickness / 2 + tile.depthMm / 2;
  const x0 = wall.start.x + along * ux + nx * inset;
  const y0 = wall.start.y + along * uy + ny * inset;
  const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
  return {
    x: x0,
    y: y0,
    width,
    height: Math.max(tile.depthMm, 20),
    angleDeg: ang,
  };
}

/** Plan polygon for a floor tile area (world mm). */
export function floorTilePlanPolygon(tile: TileArea): Vec2[] | null {
  if (!isFloorTile(tile)) return null;
  if (tile.polygon && tile.polygon.length >= 3) return tile.polygon;
  /* Legacy/AABB fallback: alongMm/widthMm = X; heightMm = plan Y span at y=0. */
  const x0 = tile.alongMm;
  const y0 = 0;
  const w = tile.widthMm;
  const h = tile.heightMm;
  return [
    { x: x0, y: y0 },
    { x: x0 + w, y: y0 },
    { x: x0 + w, y: y0 + h },
    { x: x0, y: y0 + h },
  ];
}

/**
 * Build a rectangular wall tile area from two elevation corners
 * (alongMm, heightFromFloorMm).
 */
export function buildRectWallTileArea(
  wall: Wall,
  a: Vec2,
  b: Vec2,
  opts?: {
    depthMm?: number;
    finish?: FinishRef;
    name?: string;
    id?: string;
  },
): TileArea {
  const alongMm = Math.min(a.x, b.x);
  const zMm = Math.min(a.y, b.y);
  const widthMm = Math.max(50, Math.abs(b.x - a.x));
  const heightMm = Math.max(50, Math.abs(b.y - a.y));
  return {
    id: opts?.id ?? `tile-wall-${Date.now().toString(36)}`,
    name: opts?.name ?? `Tile on ${wall.name}`,
    wallId: wall.id,
    surface: "wall",
    alongMm: Math.max(0, alongMm),
    widthMm,
    zMm: Math.max(0, zMm),
    heightMm,
    depthMm: opts?.depthMm ?? DEFAULT_TILE_DEPTH_MM,
    finish: opts?.finish ?? { ...DEFAULT_TILE_FINISH },
  };
}

/**
 * Build a free-draw polygonal wall tile from elevation verts
 * `{ x: alongMm, y: heightFromFloorMm }`.
 */
export function buildPolyWallTileArea(
  wall: Wall,
  polygon: Vec2[],
  opts?: {
    depthMm?: number;
    finish?: FinishRef;
    name?: string;
    id?: string;
  },
): TileArea | null {
  if (polygon.length < 3) return null;
  const box = polygonAabb(polygon);
  return {
    id: opts?.id ?? `tile-wall-poly-${Date.now().toString(36)}`,
    name: opts?.name ?? `Free tile on ${wall.name}`,
    wallId: wall.id,
    surface: "wall",
    alongMm: Math.max(0, box.minX),
    widthMm: box.width,
    zMm: Math.max(0, box.minY),
    heightMm: box.height,
    depthMm: opts?.depthMm ?? DEFAULT_TILE_DEPTH_MM,
    finish: opts?.finish ?? { ...DEFAULT_TILE_FINISH },
    polygon: polygon.map((p) => ({ x: p.x, y: p.y })),
  };
}

/** Build a rectangular floor tile from two plan corners. */
export function buildRectFloorTileArea(
  a: Vec2,
  b: Vec2,
  opts?: {
    depthMm?: number;
    finish?: FinishRef;
    name?: string;
    id?: string;
  },
): TileArea {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const widthMm = Math.max(50, Math.abs(b.x - a.x));
  const depthPlanMm = Math.max(50, Math.abs(b.y - a.y));
  const polygon: Vec2[] = [
    { x: minX, y: minY },
    { x: minX + widthMm, y: minY },
    { x: minX + widthMm, y: minY + depthPlanMm },
    { x: minX, y: minY + depthPlanMm },
  ];
  return {
    id: opts?.id ?? `tile-floor-${Date.now().toString(36)}`,
    name: opts?.name ?? "Floor tile area",
    wallId: "floor",
    surface: "floor",
    alongMm: minX,
    widthMm,
    zMm: 0,
    heightMm: depthPlanMm,
    depthMm: opts?.depthMm ?? DEFAULT_TILE_DEPTH_MM,
    finish: opts?.finish ?? { ...DEFAULT_TILE_FINISH },
    polygon,
  };
}

/** Build a free-draw polygonal floor tile from plan verts. */
export function buildPolyFloorTileArea(
  polygon: Vec2[],
  opts?: {
    depthMm?: number;
    finish?: FinishRef;
    name?: string;
    id?: string;
  },
): TileArea | null {
  if (polygon.length < 3) return null;
  const box = polygonAabb(polygon);
  return {
    id: opts?.id ?? `tile-floor-poly-${Date.now().toString(36)}`,
    name: opts?.name ?? "Free floor tile",
    wallId: "floor",
    surface: "floor",
    alongMm: box.minX,
    widthMm: box.width,
    zMm: box.minY,
    heightMm: box.height,
    depthMm: opts?.depthMm ?? DEFAULT_TILE_DEPTH_MM,
    finish: opts?.finish ?? { ...DEFAULT_TILE_FINISH },
    polygon: polygon.map((p) => ({ x: p.x, y: p.y })),
  };
}

/** Elevation polygon verts for a wall tile (along, heightFromFloor). */
export function wallTileElevationPolygon(tile: TileArea): Vec2[] {
  if (tile.polygon && tile.polygon.length >= 3) return tile.polygon;
  return [
    { x: tile.alongMm, y: tile.zMm },
    { x: tile.alongMm + tile.widthMm, y: tile.zMm },
    { x: tile.alongMm + tile.widthMm, y: tile.zMm + tile.heightMm },
    { x: tile.alongMm, y: tile.zMm + tile.heightMm },
  ];
}
