/**
 * Wave 13 · Lane B — False walls / interior partitions (CadShell).
 *
 * RE roomdef/view strings mention false-wall surfaces + depth preview.
 * Local StudioCAD only — not manufacturer room libraries / arced false walls.
 */

import { wallInwardNormal } from "./cabinetRunTools.js";
import { wallLength, wallUnit } from "./openings.js";
import { getRoomBoundary } from "./roomBoundary.js";
import type {
  FalseWallConstruction,
  FalseWallMeta,
  FinishRef,
  Vec2,
  Wall,
} from "./sceneTypes.js";

export type { FalseWallConstruction, FalseWallMeta };

export const FALSE_WALLS_HONESTY =
  "Local CadShell false walls / interior partitions — not manufacturer room libraries, arced false walls, or BIM storeys.";

export const FALSE_WALL_CONSTRUCTION_LABELS: Record<
  FalseWallConstruction,
  string
> = {
  stud: "Stud / drywall",
  block: "Block / masonry",
  panel: "Panel / board",
};

export const DEFAULT_FALSE_WALL_THICKNESS_MM: Record<
  FalseWallConstruction,
  number
> = {
  stud: 70,
  block: 100,
  panel: 50,
};

export const DEFAULT_FALSE_WALL_DEPTH_PREVIEW_MM = 40;

export function isFalseWall(wall: Wall): boolean {
  return wall.boundary === "partition" || !!wall.falseWall;
}

export function defaultFalseWallMeta(
  patch?: Partial<FalseWallMeta>,
): FalseWallMeta {
  const construction = patch?.construction ?? "stud";
  return {
    construction,
    depthPreviewMm:
      patch?.depthPreviewMm ?? DEFAULT_FALSE_WALL_DEPTH_PREVIEW_MM,
    ...(patch?.backFinish ? { backFinish: patch.backFinish } : {}),
  };
}

export function sameFalseWallMeta(
  a: FalseWallMeta | undefined,
  b: FalseWallMeta | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (a.construction !== b.construction) return false;
  if ((a.depthPreviewMm ?? 0) !== (b.depthPreviewMm ?? 0)) return false;
  const af = a.backFinish?.materialId ?? "";
  const bf = b.backFinish?.materialId ?? "";
  return af === bf;
}

/** Build a partition wall payload (caller assigns id / commits). */
export function buildFalseWallSegment(
  start: Vec2,
  end: Vec2,
  opts?: {
    name?: string;
    thickness?: number;
    height?: number;
    finish?: FinishRef;
    falseWall?: Partial<FalseWallMeta>;
  },
): Omit<Wall, "id"> | null {
  const len = Math.hypot(end.x - start.x, end.y - start.y);
  if (len < 1) return null;
  const meta = defaultFalseWallMeta(opts?.falseWall);
  const thickness =
    opts?.thickness ?? DEFAULT_FALSE_WALL_THICKNESS_MM[meta.construction];
  return {
    name: opts?.name ?? "False wall",
    start: { x: start.x, y: start.y },
    end: { x: end.x, y: end.y },
    thickness: Math.max(20, Math.round(thickness)),
    height: Math.max(100, Math.round(opts?.height ?? 2400)),
    boundary: "partition",
    ...(opts?.finish ? { finish: opts.finish } : {}),
    falseWall: meta,
  };
}

export type FalseWallOffsetSpec = {
  /** Distance from host wall face into the room (mm). */
  offsetMm: number;
  /** Start along host wall from wall.start (mm). */
  alongMm: number;
  /** Segment length along host (mm). */
  lengthMm: number;
  construction?: FalseWallConstruction;
  thickness?: number;
  height?: number;
  depthPreviewMm?: number;
  name?: string;
};

/**
 * Parallel false wall inset from a host perimeter (or other) wall.
 * Offset uses inward room normal when a closed perimeter exists.
 */
export function offsetFalseWallFromHost(
  host: Wall,
  walls: Wall[],
  spec: FalseWallOffsetSpec,
): Omit<Wall, "id"> | null {
  const hostLen = wallLength(host);
  if (hostLen < 50) return null;
  const along = Math.max(0, Math.min(hostLen - 20, Math.round(spec.alongMm)));
  const length = Math.max(
    50,
    Math.min(hostLen - along, Math.round(spec.lengthMm)),
  );
  const offset = Math.max(20, Math.round(spec.offsetMm));
  const { ux, uy } = wallUnit(host);
  const poly = getRoomBoundary(walls).polygon;
  const inward = wallInwardNormal(host, poly);
  const a: Vec2 = {
    x: host.start.x + ux * along + inward.x * offset,
    y: host.start.y + uy * along + inward.y * offset,
  };
  const b: Vec2 = {
    x: a.x + ux * length,
    y: a.y + uy * length,
  };
  return buildFalseWallSegment(a, b, {
    name: spec.name ?? `False wall @ ${host.name}`,
    thickness: spec.thickness,
    height: spec.height ?? host.height,
    falseWall: {
      construction: spec.construction ?? "stud",
      depthPreviewMm: spec.depthPreviewMm,
    },
  });
}

/** Plan depth-preview outline: outer rectangle beyond thickness (both faces). */
export function falseWallDepthPreviewQuad(
  wall: Wall,
): { outer: Vec2[]; inner: Vec2[] } | null {
  if (!isFalseWall(wall)) return null;
  const depth = Math.max(0, wall.falseWall?.depthPreviewMm ?? 0);
  if (depth <= 0) return null;
  const { ux, uy } = wallUnit(wall);
  // Left-hand normal of wall axis (matches wallUnit / openings convention).
  const nx = -uy;
  const ny = ux;
  const halfT = wall.thickness / 2;
  const outerHalf = halfT + depth;
  const s = wall.start;
  const e = wall.end;
  const outer: Vec2[] = [
    { x: s.x - nx * outerHalf, y: s.y - ny * outerHalf },
    { x: e.x - nx * outerHalf, y: e.y - ny * outerHalf },
    { x: e.x + nx * outerHalf, y: e.y + ny * outerHalf },
    { x: s.x + nx * outerHalf, y: s.y + ny * outerHalf },
  ];
  const inner: Vec2[] = [
    { x: s.x - nx * halfT, y: s.y - ny * halfT },
    { x: e.x - nx * halfT, y: e.y - ny * halfT },
    { x: e.x + nx * halfT, y: e.y + ny * halfT },
    { x: s.x + nx * halfT, y: s.y + ny * halfT },
  ];
  return { outer, inner };
}

export function falseWallDepthPreviewPointsAttr(wall: Wall): string | null {
  const q = falseWallDepthPreviewQuad(wall);
  if (!q) return null;
  return q.outer.map((p) => `${p.x},${p.y}`).join(" ");
}
