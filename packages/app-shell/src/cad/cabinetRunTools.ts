/**
 * Cabinet run helpers — gap fillers, flush-front / wall-face / equal-gap
 * alignment, and L-corner placement cues (Master §2; Wave 6 / Wave 12).
 * Clean-room; mm units; no manufacturer BTR rules.
 */

import {
  DEFAULT_FILLER_WIDTH_MM,
  isWallCabinetLike,
  localToWorld,
} from "./covering.js";
import { pointInRoom } from "./roomBoundary.js";
import type { SceneObject, Vec2, Wall } from "./sceneTypes.js";
import {
  CABINET_BANK_GAP_MM,
  clusterContiguousCabinetBanks,
  isBaseCabinetLike,
  objectPlanAabb,
} from "./worktop.js";

export const DEFAULT_CORNER_LEG_MM = 900;
export const DEFAULT_CORNER_DEPTH_MM = 600;
export const MIN_GAP_FILLER_MM = 10;
export const MAX_AUTO_GAP_FILLER_MM = 200;
/** Max plan gap (mm) to treat as a fillable run gap (not a walkway). */
export const RUN_FILLER_GAP_MM = 120;
/** Wall proximity (mm) for wall-end filler suggestion. */
export const WALL_END_PROXIMITY_MM = 150;

function stampId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function near(a: number, b: number, tol: number): boolean {
  return Math.abs(a - b) <= tol;
}

export function isCabinetLikeForRun(obj: SceneObject): boolean {
  return (
    (obj.kind === "cabinet" || obj.kind === "island") &&
    (isBaseCabinetLike(obj) || isWallCabinetLike(obj))
  );
}

/** True when outline looks like an L-corner footprint (≥6 verts). */
export function isCornerCabinetLike(obj: SceneObject): boolean {
  if (obj.kind !== "cabinet" && obj.kind !== "island") return false;
  if ((obj.outline?.length ?? 0) >= 6) return true;
  const d = (obj.description ?? "").toLowerCase();
  const n = obj.name.toLowerCase();
  return (
    /corner|l-corner|eck/i.test(obj.sku ?? "") ||
    d.includes("corner") ||
    n.includes("corner")
  );
}

export function wallLength(wall: Wall): number {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

export function wallUnit(wall: Wall): { ux: number; uy: number; nx: number; ny: number; len: number } {
  const len = wallLength(wall);
  if (len < 1e-6) return { ux: 1, uy: 0, nx: 0, ny: 1, len: 0 };
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  return { ux, uy, nx: -uy, ny: ux, len };
}

/** Project world point onto wall axis; returns along-mm and face offset. */
export function projectPointOnWall(
  wall: Wall,
  p: Vec2,
): { alongMm: number; faceMm: number } {
  const { ux, uy, nx, ny } = wallUnit(wall);
  const dx = p.x - wall.start.x;
  const dy = p.y - wall.start.y;
  return { alongMm: dx * ux + dy * uy, faceMm: dx * nx + dy * ny };
}

/**
 * L-shaped corner footprint in world mm (outer corner at origin of local frame).
 * Legs run +X (widthA × depthA) and +Y (depthB × widthB residual).
 */
export function buildCornerLOutline(
  originX: number,
  originY: number,
  rotYDeg: number,
  opts?: {
    legAMm?: number;
    legBMm?: number;
    depthAMm?: number;
    depthBMm?: number;
  },
): Vec2[] {
  const legA = opts?.legAMm ?? DEFAULT_CORNER_LEG_MM;
  const legB = opts?.legBMm ?? DEFAULT_CORNER_LEG_MM;
  const depthA = opts?.depthAMm ?? DEFAULT_CORNER_DEPTH_MM;
  const depthB = opts?.depthBMm ?? DEFAULT_CORNER_DEPTH_MM;
  // Local L ring (CCW), outer corner at (0,0):
  // (0,0) → (legA,0) → (legA,depthA) → (depthB,depthA) → (depthB,legB) → (0,legB)
  const local: Vec2[] = [
    { x: 0, y: 0 },
    { x: legA, y: 0 },
    { x: legA, y: depthA },
    { x: depthB, y: depthA },
    { x: depthB, y: legB },
    { x: 0, y: legB },
  ];
  return local.map((p) => localToWorld(originX, originY, rotYDeg, p.x, p.y));
}

/** AABB + L outline for a corner cabinet instance. */
export function applyCornerLFootprint(
  obj: SceneObject,
  opts?: {
    legAMm?: number;
    legBMm?: number;
    depthAMm?: number;
    depthBMm?: number;
  },
): SceneObject {
  const legA = opts?.legAMm ?? Math.max(obj.width, DEFAULT_CORNER_LEG_MM);
  const legB = opts?.legBMm ?? Math.max(obj.depth, DEFAULT_CORNER_LEG_MM);
  const depthA = opts?.depthAMm ?? Math.min(DEFAULT_CORNER_DEPTH_MM, legB);
  const depthB = opts?.depthBMm ?? Math.min(DEFAULT_CORNER_DEPTH_MM, legA);
  const outline = buildCornerLOutline(obj.x, obj.y, obj.rotYDeg, {
    legAMm: legA,
    legBMm: legB,
    depthAMm: depthA,
    depthBMm: depthB,
  });
  return {
    ...obj,
    width: legA,
    depth: legB,
    outline,
    description:
      obj.description?.toLowerCase().includes("corner")
        ? obj.description
        : `Corner L unit (${Math.round(legA)}×${Math.round(legB)})`,
  };
}

/** Pair of walls that meet at a shared endpoint (room corner). */
export type WallCorner = {
  point: Vec2;
  wallA: Wall;
  wallB: Wall;
  /** Suggested cabinet rotation so legs track wallA then wallB. */
  rotYDeg: number;
};

const CORNER_ENDPOINT_TOL_MM = 8;

export function findWallCorners(walls: Wall[]): WallCorner[] {
  const corners: WallCorner[] = [];
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i]!;
      const b = walls[j]!;
      const ptsA: Vec2[] = [a.start, a.end];
      const ptsB: Vec2[] = [b.start, b.end];
      for (const pa of ptsA) {
        for (const pb of ptsB) {
          if (!near(pa.x, pb.x, CORNER_ENDPOINT_TOL_MM) || !near(pa.y, pb.y, CORNER_ENDPOINT_TOL_MM)) {
            continue;
          }
          const point = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
          const ua = wallUnit(a);
          const ub = wallUnit(b);
          // Prefer rotation of wallA into the room (inward normal of a).
          const rotYDeg = (Math.atan2(ua.uy, ua.ux) * 180) / Math.PI;
          // Avoid duplicate corners
          if (
            corners.some(
              (c) =>
                near(c.point.x, point.x, CORNER_ENDPOINT_TOL_MM) &&
                near(c.point.y, point.y, CORNER_ENDPOINT_TOL_MM),
            )
          ) {
            continue;
          }
          // Reject near-parallel walls
          const cross = Math.abs(ua.ux * ub.uy - ua.uy * ub.ux);
          if (cross < 0.5) continue;
          corners.push({ point, wallA: a, wallB: b, rotYDeg });
        }
      }
    }
  }
  return corners;
}

/** Nearest wall corner to a plan click (mm). */
export function nearestWallCorner(
  walls: Wall[],
  click: Vec2,
  maxDistMm = 900,
): WallCorner | null {
  let best: WallCorner | null = null;
  let bestD = maxDistMm;
  for (const c of findWallCorners(walls)) {
    const d = Math.hypot(c.point.x - click.x, c.point.y - click.y);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

/**
 * Snap a corner cabinet so its outer corner sits on the wall corner,
 * legs along the two walls (inward).
 */
export function snapCornerPlacement(
  corner: WallCorner,
  dims: {
    legAMm?: number;
    legBMm?: number;
    depthAMm?: number;
    depthBMm?: number;
    heightMm?: number;
    zMm?: number;
  } = {},
): {
  x: number;
  y: number;
  rotYDeg: number;
  wallId: string;
  outline: Vec2[];
  width: number;
  depth: number;
} {
  const legA = dims.legAMm ?? DEFAULT_CORNER_LEG_MM;
  const legB = dims.legBMm ?? DEFAULT_CORNER_LEG_MM;
  const depthA = dims.depthAMm ?? DEFAULT_CORNER_DEPTH_MM;
  const depthB = dims.depthBMm ?? DEFAULT_CORNER_DEPTH_MM;
  const ua = wallUnit(corner.wallA);
  const ub = wallUnit(corner.wallB);

  // Inward normals (toward room): pick the pair that points roughly into the bisector.
  // Heuristic: offset corner point by both inward normals and check which orientation
  // keeps the L inside the angle.
  const candidates: { rotYDeg: number; nx: number; ny: number }[] = [
    { rotYDeg: (Math.atan2(ua.uy, ua.ux) * 180) / Math.PI, nx: ua.nx, ny: ua.ny },
    { rotYDeg: (Math.atan2(ua.uy, ua.ux) * 180) / Math.PI + 180, nx: -ua.nx, ny: -ua.ny },
    { rotYDeg: (Math.atan2(ub.uy, ub.ux) * 180) / Math.PI, nx: ub.nx, ny: ub.ny },
    { rotYDeg: (Math.atan2(ub.uy, ub.ux) * 180) / Math.PI + 180, nx: -ub.nx, ny: -ub.ny },
  ];

  // Score by how well +X tracks wallA and +Y tracks wallB (dot products).
  let best = candidates[0]!;
  let bestScore = -Infinity;
  for (const c of candidates) {
    const rad = (c.rotYDeg * Math.PI) / 180;
    const fx = Math.cos(rad);
    const fy = Math.sin(rad);
    const lx = -fy; // local +Y in world
    const ly = fx;
    const score =
      Math.abs(fx * ua.ux + fy * ua.uy) +
      Math.abs(fx * ub.ux + fy * ub.uy) +
      Math.abs(lx * ua.ux + ly * ua.uy) +
      Math.abs(lx * ub.ux + ly * ub.uy);
    // Prefer inward: midpoint of L should move into room
    const mid = localToWorld(
      corner.point.x,
      corner.point.y,
      c.rotYDeg,
      depthB / 2,
      depthA / 2,
    );
    const intoA =
      (mid.x - corner.point.x) * ua.nx + (mid.y - corner.point.y) * ua.ny;
    const intoB =
      (mid.x - corner.point.x) * ub.nx + (mid.y - corner.point.y) * ub.ny;
    const inwardBoost = Math.max(0, intoA) + Math.max(0, intoB);
    const total = score + inwardBoost;
    if (total > bestScore) {
      bestScore = total;
      best = c;
    }
  }

  const rotYDeg = ((best.rotYDeg % 360) + 360) % 360;
  const outline = buildCornerLOutline(corner.point.x, corner.point.y, rotYDeg, {
    legAMm: legA,
    legBMm: legB,
    depthAMm: depthA,
    depthBMm: depthB,
  });
  return {
    x: corner.point.x,
    y: corner.point.y,
    rotYDeg,
    wallId: corner.wallA.id,
    outline,
    width: legA,
    depth: legB,
  };
}

/** Midpoint of front edge (local y=0) in world mm. */
export function cabinetFrontMid(obj: SceneObject): Vec2 {
  return localToWorld(obj.x, obj.y, obj.rotYDeg, obj.width / 2, 0);
}

/** Midpoint of back edge (local y=depth) in world mm. */
export function cabinetBackMid(obj: SceneObject): Vec2 {
  return localToWorld(obj.x, obj.y, obj.rotYDeg, obj.width / 2, obj.depth);
}

/** Unit along cabinet width (local +X) in world. */
export function cabinetAlongDir(obj: SceneObject): Vec2 {
  const rad = (obj.rotYDeg * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
}

/** Unit into cabinet depth (local +Y / back) in world. */
export function cabinetDepthDir(obj: SceneObject): Vec2 {
  const rad = (obj.rotYDeg * Math.PI) / 180;
  return { x: -Math.sin(rad), y: Math.cos(rad) };
}

/** Plan points used to judge wall proximity (outline or AABB ring). */
export function cabinetFootprintPoints(obj: SceneObject): Vec2[] {
  if (obj.outline && obj.outline.length >= 3) return obj.outline;
  return [
    localToWorld(obj.x, obj.y, obj.rotYDeg, 0, 0),
    localToWorld(obj.x, obj.y, obj.rotYDeg, obj.width, 0),
    localToWorld(obj.x, obj.y, obj.rotYDeg, obj.width, obj.depth),
    localToWorld(obj.x, obj.y, obj.rotYDeg, 0, obj.depth),
  ];
}

/**
 * Inward unit normal for a wall (into the room when a boundary is known).
 * Falls back to the geometric left-hand normal of the wall axis.
 */
export function wallInwardNormal(
  wall: Wall,
  roomPolygon?: Vec2[] | null,
): Vec2 {
  const { nx, ny } = wallUnit(wall);
  if (!roomPolygon || roomPolygon.length < 3) return { x: nx, y: ny };
  const mid = {
    x: (wall.start.x + wall.end.x) / 2,
    y: (wall.start.y + wall.end.y) / 2,
  };
  const test = { x: mid.x + nx, y: mid.y + ny };
  return pointInRoom(test, roomPolygon)
    ? { x: nx, y: ny }
    : { x: -nx, y: -ny };
}

/** Pick assigned wallId, else active wall, else nearest physical wall for flush. */
export function resolveWallForCabinetFlush(
  cab: SceneObject,
  walls: Wall[],
  opts?: { activeWallId?: string | null; maxDistMm?: number },
): Wall | null {
  const physical = walls.filter((w) => w.boundary !== "virtual");
  if (physical.length === 0) return null;
  if (cab.wallId) {
    const assigned = physical.find((w) => w.id === cab.wallId);
    if (assigned) return assigned;
  }
  const activeId = opts?.activeWallId ?? null;
  if (activeId) {
    const active = physical.find((w) => w.id === activeId);
    if (active) return active;
  }
  const maxDist = opts?.maxDistMm ?? 4000;
  const probe = cabinetBackMid(cab);
  let best: Wall | null = null;
  let bestD = maxDist;
  for (const w of physical) {
    const { faceMm, alongMm } = projectPointOnWall(w, probe);
    const len = wallLength(w);
    if (alongMm < -80 || alongMm > len + 80) continue;
    const d = Math.abs(faceMm);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return best;
}

/**
 * Plan rotation (deg) so cabinet depth (+local Y / back) points at the wall
 * — i.e. back faces the wall, front faces into the room.
 */
export function wallFacingCabinetRotationDeg(
  wall: Wall,
  roomPolygon?: Vec2[] | null,
): number {
  const inward = wallInwardNormal(wall, roomPolygon);
  /* depthDir = (-sin θ, cos θ) = -inward → θ = atan2(inward.x, -inward.y) */
  const deg = (Math.atan2(inward.x, -inward.y) * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

/**
 * Rotate a cabinet about its footprint centre so the back faces `wall`.
 * Rebuilds L-corner outlines; rigidly rotates other world outlines.
 * Does not translate to the face (pair with flush).
 */
export function orientCabinetBackToWall(
  cab: SceneObject,
  wall: Wall,
  opts?: { roomPolygon?: Vec2[] | null },
): SceneObject {
  const targetRot = wallFacingCabinetRotationDeg(wall, opts?.roomPolygon);
  const cur = ((cab.rotYDeg % 360) + 360) % 360;
  let spin = targetRot - cur;
  while (spin > 180) spin -= 360;
  while (spin < -180) spin += 360;
  if (Math.abs(spin) < 0.05) {
    return Math.abs(cab.rotYDeg - targetRot) < 0.05
      ? cab
      : { ...cab, rotYDeg: targetRot };
  }

  const center = localToWorld(
    cab.x,
    cab.y,
    cab.rotYDeg,
    cab.width / 2,
    cab.depth / 2,
  );
  const rad = (targetRot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const next: SceneObject = {
    ...cab,
    x: center.x - (cab.width / 2) * cos + (cab.depth / 2) * sin,
    y: center.y - (cab.width / 2) * sin - (cab.depth / 2) * cos,
    rotYDeg: targetRot,
  };

  if (isCornerCabinetLike(cab)) {
    return applyCornerLFootprint(next);
  }
  if (cab.outline && cab.outline.length >= 2) {
    const dRad = (spin * Math.PI) / 180;
    const dc = Math.cos(dRad);
    const ds = Math.sin(dRad);
    return {
      ...next,
      outline: cab.outline.map((p) => {
        const dx = p.x - center.x;
        const dy = p.y - center.y;
        return {
          x: center.x + dx * dc - dy * ds,
          y: center.y + dx * ds + dy * dc,
        };
      }),
    };
  }
  return next;
}

/**
 * Translate cabinets so their backs sit flush on the inner face of the
 * active / assigned / nearest wall. Default is translate-only; pass
 * `rotateToFace` to orient backs toward the wall first, then flush.
 * Skips islands / island-run members (use island align instead).
 * Orphan wall cabinets (wallId null) are intentionally included.
 */
export function alignCabinetsFlushToWallFace(
  cabinets: SceneObject[],
  walls: Wall[],
  opts?: {
    activeWallId?: string | null;
    roomPolygon?: Vec2[] | null;
    /** Rotate so back faces the wall before flush translate (Wave 12 · Lane 18). */
    rotateToFace?: boolean;
  },
): SceneObject[] {
  if (cabinets.length === 0 || walls.length === 0) return cabinets;
  const patched = new Map<string, SceneObject>();
  for (const c of cabinets) {
    if (
      !isCabinetLikeForRun(c) ||
      c.kind === "island" ||
      Boolean(c.islandRunId)
    ) {
      patched.set(c.id, c);
      continue;
    }
    const wall = resolveWallForCabinetFlush(c, walls, {
      activeWallId: opts?.activeWallId,
    });
    if (!wall) {
      patched.set(c.id, c);
      continue;
    }
    const oriented = opts?.rotateToFace
      ? orientCabinetBackToWall(c, wall, { roomPolygon: opts.roomPolygon })
      : c;
    const inward = wallInwardNormal(wall, opts?.roomPolygon);
    const targetFace = Math.max(0, wall.thickness / 2);
    /* Nearest footprint extent toward the wall (min inward offset). */
    let nearFace = Infinity;
    for (const p of cabinetFootprintPoints(oriented)) {
      const dx = p.x - wall.start.x;
      const dy = p.y - wall.start.y;
      const face = dx * inward.x + dy * inward.y;
      if (face < nearFace) nearFace = face;
    }
    if (!Number.isFinite(nearFace)) {
      patched.set(c.id, oriented);
      continue;
    }
    const delta = targetFace - nearFace;
    if (Math.abs(delta) < 0.05) {
      patched.set(
        c.id,
        oriented.wallId === wall.id
          ? oriented
          : { ...oriented, wallId: wall.id },
      );
      continue;
    }
    patched.set(c.id, {
      ...oriented,
      x: oriented.x + inward.x * delta,
      y: oriented.y + inward.y * delta,
      wallId: wall.id,
      outline: oriented.outline
        ? oriented.outline.map((p) => ({
            x: p.x + inward.x * delta,
            y: p.y + inward.y * delta,
          }))
        : oriented.outline,
    });
  }
  return cabinets.map((c) => patched.get(c.id) ?? c);
}

/**
 * Align selected cabinets so fronts share one flush line.
 * Uses the median front offset along depth direction of the dominant rotation.
 */
export function alignCabinetsFlushFront(cabinets: SceneObject[]): SceneObject[] {
  if (cabinets.length < 2) return cabinets;
  // Group by rounded rotation (15°)
  const buckets = new Map<number, SceneObject[]>();
  for (const c of cabinets) {
    const key = Math.round(c.rotYDeg / 15) * 15;
    const list = buckets.get(key) ?? [];
    list.push(c);
    buckets.set(key, list);
  }
  const patched = new Map<string, SceneObject>();
  for (const group of buckets.values()) {
    if (group.length < 2) {
      for (const c of group) patched.set(c.id, c);
      continue;
    }
    const depth = cabinetDepthDir(group[0]!);
    const fronts = group.map((c) => {
      const mid = cabinetFrontMid(c);
      return mid.x * depth.x + mid.y * depth.y;
    });
    const sorted = [...fronts].sort((a, b) => a - b);
    const target = sorted[Math.floor(sorted.length / 2)]!;
    for (let i = 0; i < group.length; i++) {
      const c = group[i]!;
      const delta = target - fronts[i]!;
      patched.set(c.id, {
        ...c,
        x: c.x + depth.x * delta,
        y: c.y + depth.y * delta,
        outline: c.outline
          ? c.outline.map((p) => ({
              x: p.x + depth.x * delta,
              y: p.y + depth.y * delta,
            }))
          : c.outline,
      });
    }
  }
  return cabinets.map((c) => patched.get(c.id) ?? c);
}

/**
 * Distribute cabinets with equal gaps along their shared along-axis.
 * Keeps first/last fixed; redistributes intermediates. Returns patched copies.
 */
export function distributeCabinetsEqualGaps(
  cabinets: SceneObject[],
): SceneObject[] {
  if (cabinets.length < 3) return cabinets;
  const key = Math.round(cabinets[0]!.rotYDeg / 15) * 15;
  const group = cabinets.filter(
    (c) => Math.round(c.rotYDeg / 15) * 15 === key,
  );
  if (group.length < 3) return cabinets;

  const along = cabinetAlongDir(group[0]!);
  const ranked = [...group].sort((a, b) => {
    const aa = a.x * along.x + a.y * along.y;
    const bb = b.x * along.x + b.y * along.y;
    return aa - bb;
  });
  const first = ranked[0]!;
  const last = ranked[ranked.length - 1]!;
  const start = first.x * along.x + first.y * along.y;
  const end = last.x * along.x + last.y * along.y + last.width;
  const totalWidth = ranked.reduce((s, c) => s + c.width, 0);
  const free = end - start - totalWidth;
  const gap = free / (ranked.length - 1);

  let cursor = start;
  const patched = new Map<string, SceneObject>();
  for (const c of ranked) {
    const cur = c.x * along.x + c.y * along.y;
    const delta = cursor - cur;
    patched.set(c.id, {
      ...c,
      x: c.x + along.x * delta,
      y: c.y + along.y * delta,
      outline: c.outline
        ? c.outline.map((p) => ({
            x: p.x + along.x * delta,
            y: p.y + along.y * delta,
          }))
        : c.outline,
    });
    cursor += c.width + gap;
  }
  return cabinets.map((c) => patched.get(c.id) ?? c);
}

type GapHit = {
  a: SceneObject;
  b: SceneObject;
  gapMm: number;
  /** World origin of filler (front-left of strip). */
  x: number;
  y: number;
  rotYDeg: number;
  depth: number;
  height: number;
  z: number;
  wallId: string | null;
};

/**
 * Detect a fillable gap between two cabinets that share a near-collinear front.
 */
export function detectGapBetweenCabinets(
  a: SceneObject,
  b: SceneObject,
  maxGapMm = RUN_FILLER_GAP_MM,
): GapHit | null {
  if (a.id === b.id) return null;
  {
    const dRot = Math.abs(((a.rotYDeg - b.rotYDeg) % 360 + 360) % 360);
    const dRot2 = Math.min(dRot, 360 - dRot);
    if (dRot2 > 20) return null;
  }
  const along = cabinetAlongDir(a);
  const depth = cabinetDepthDir(a);
  const a0 = a.x * along.x + a.y * along.y;
  const a1 = a0 + a.width;
  const b0 = b.x * along.x + b.y * along.y;
  const b1 = b0 + b.width;
  let left = a;
  let right = b;
  let leftEnd = a1;
  let rightStart = b0;
  if (b0 < a0) {
    left = b;
    right = a;
    leftEnd = b1;
    rightStart = a0;
  }
  const gapMm = rightStart - leftEnd;
  if (gapMm < MIN_GAP_FILLER_MM || gapMm > maxGapMm) return null;

  // Require front offsets roughly aligned
  const fa = cabinetFrontMid(left);
  const fb = cabinetFrontMid(right);
  const fOff = Math.abs(
    fa.x * depth.x + fa.y * depth.y - (fb.x * depth.x + fb.y * depth.y),
  );
  if (fOff > 80) return null;

  const originAlong = leftEnd;
  // Place filler origin at leftEnd along + front line of left
  const frontOff = left.x * depth.x + left.y * depth.y;
  const x = along.x * originAlong + depth.x * frontOff;
  const y = along.y * originAlong + depth.y * frontOff;
  return {
    a: left,
    b: right,
    gapMm,
    x,
    y,
    rotYDeg: left.rotYDeg,
    depth: Math.min(left.depth, right.depth),
    height: Math.min(left.height, right.height),
    z: Math.min(left.z, right.z),
    wallId: left.wallId ?? right.wallId ?? null,
  };
}

/** Build a filler strip that fills the gap between two cabinets. */
export function buildGapFillerBetweenCabinets(
  a: SceneObject,
  b: SceneObject,
  opts?: { widthMm?: number; id?: string; maxGapMm?: number },
): SceneObject | null {
  const hit = detectGapBetweenCabinets(a, b, opts?.maxGapMm ?? RUN_FILLER_GAP_MM);
  if (!hit) return null;
  const width = opts?.widthMm ?? hit.gapMm;
  if (width < MIN_GAP_FILLER_MM) return null;
  // Re-centre if width differs from gap (manual override)
  const along = cabinetAlongDir(hit.a);
  const extra = (hit.gapMm - width) / 2;
  const x = hit.x + along.x * Math.max(0, extra);
  const y = hit.y + along.y * Math.max(0, extra);
  return {
    id: opts?.id ?? stampId("filler"),
    kind: "filler",
    name: `Filler (${hit.a.name}–${hit.b.name})`,
    sku: width <= 55 ? "FL50" : width <= 110 ? "FL100" : "FL-CUSTOM",
    description: `Filler for ${hit.a.id} ${hit.b.id}`,
    wallId: hit.wallId,
    x,
    y,
    z: hit.z,
    width: Math.round(width),
    depth: hit.depth,
    height: hit.height,
    rotYDeg: hit.rotYDeg,
    color: "#c8ced6",
    trimOffsetMm: 0,
  };
}

/**
 * Wall-end filler: gap from cabinet side to nearest wall endpoint along the run.
 */
export function buildWallEndFillerForCabinet(
  cab: SceneObject,
  walls: Wall[],
  side: "left" | "right",
  opts?: { widthMm?: number; id?: string },
): SceneObject | null {
  const wall =
    (cab.wallId ? walls.find((w) => w.id === cab.wallId) : undefined) ??
    nearestWallToCabinet(cab, walls);
  if (!wall) return null;
  const along = cabinetAlongDir(cab);
  const cab0 = cab.x * along.x + cab.y * along.y;
  const cab1 = cab0 + cab.width;
  const { ux, uy, len } = wallUnit(wall);
  // Project wall ends onto cabinet along axis
  const w0 = wall.start.x * along.x + wall.start.y * along.y;
  const w1 = wall.end.x * along.x + wall.end.y * along.y;
  const wallMin = Math.min(w0, w1);
  const wallMax = Math.max(w0, w1);

  let gapMm: number;
  let originAlong: number;
  if (side === "left") {
    gapMm = cab0 - wallMin;
    originAlong = cab0 - Math.max(MIN_GAP_FILLER_MM, opts?.widthMm ?? gapMm);
    // Prefer wall endpoint closer to left
  } else {
    gapMm = wallMax - cab1;
    originAlong = cab1;
  }
  if (gapMm < MIN_GAP_FILLER_MM || gapMm > MAX_AUTO_GAP_FILLER_MM) {
    // Fallback: fixed-width end filler against wall if cabinet is near wall end
    const nearStart = Math.hypot(cab.x - wall.start.x, cab.y - wall.start.y);
    const nearEnd = Math.hypot(
      cab.x + along.x * cab.width - wall.end.x,
      cab.y + along.y * cab.width - wall.end.y,
    );
    const dist = side === "left" ? nearStart : nearEnd;
    if (dist > WALL_END_PROXIMITY_MM + cab.width) return null;
    const width = opts?.widthMm ?? DEFAULT_FILLER_WIDTH_MM;
    const lx = side === "left" ? -width : cab.width;
    const origin = localToWorld(cab.x, cab.y, cab.rotYDeg, lx, 0);
    return {
      id: opts?.id ?? stampId("filler"),
      kind: "filler",
      name: `Filler (${cab.name} ${side}/wall)`,
      sku: width <= 55 ? "FL50" : "FL100",
      description: `Filler for ${cab.id} ${side}`,
      wallId: wall.id,
      x: origin.x,
      y: origin.y,
      z: cab.z,
      width,
      depth: cab.depth,
      height: cab.height,
      rotYDeg: cab.rotYDeg,
      color: "#c8ced6",
      trimOffsetMm: 0,
    };
  }

  const width = opts?.widthMm ?? Math.min(gapMm, MAX_AUTO_GAP_FILLER_MM);
  const depthDir = cabinetDepthDir(cab);
  const frontOff = cab.x * depthDir.x + cab.y * depthDir.y;
  const x = along.x * originAlong + depthDir.x * frontOff;
  const y = along.y * originAlong + depthDir.y * frontOff;
  // Ensure we stay within wall span roughly
  void ux;
  void uy;
  void len;
  return {
    id: opts?.id ?? stampId("filler"),
    kind: "filler",
    name: `Filler (${cab.name} ${side}/wall)`,
    sku: width <= 55 ? "FL50" : width <= 110 ? "FL100" : "FL-CUSTOM",
    description: `Filler for ${cab.id} ${side}`,
    wallId: wall.id,
    x,
    y,
    z: cab.z,
    width: Math.round(width),
    depth: cab.depth,
    height: cab.height,
    rotYDeg: cab.rotYDeg,
    color: "#c8ced6",
    trimOffsetMm: 0,
  };
}

function nearestWallToCabinet(cab: SceneObject, walls: Wall[]): Wall | null {
  let best: Wall | null = null;
  let bestD = Infinity;
  const mid = cabinetFrontMid(cab);
  for (const w of walls) {
    const { faceMm, alongMm } = projectPointOnWall(w, mid);
    if (alongMm < -50 || alongMm > wallLength(w) + 50) continue;
    const d = Math.abs(faceMm);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return best;
}

/**
 * Suggest fillers for gaps inside contiguous banks + optional wall-end gaps.
 */
export function suggestRunFillers(
  cabinets: SceneObject[],
  walls: Wall[],
  existing: SceneObject[],
  opts?: { includeWallEnds?: boolean; maxGapMm?: number },
): SceneObject[] {
  const cabs = cabinets.filter(isCabinetLikeForRun);
  const banks = clusterContiguousCabinetBanks(
    cabs.filter(isBaseCabinetLike).length
      ? cabs.filter((c) => isBaseCabinetLike(c) || isWallCabinetLike(c))
      : cabs,
    Math.max(CABINET_BANK_GAP_MM, opts?.maxGapMm ?? RUN_FILLER_GAP_MM),
    40,
  );
  // Also cluster wall cabinets similarly by using all run cabinets as one pool
  // when banks empty (tall-only selections).
  const groups =
    banks.length > 0
      ? banks
      : cabs.length
        ? [cabs]
        : [];

  const out: SceneObject[] = [];
  const maxGap = opts?.maxGapMm ?? RUN_FILLER_GAP_MM;

  for (const bank of groups) {
    const sorted = [...bank].sort((a, b) => {
      const along = cabinetAlongDir(a);
      return (
        a.x * along.x + a.y * along.y - (b.x * along.x + b.y * along.y)
      );
    });
    for (let i = 0; i < sorted.length - 1; i++) {
      const filler = buildGapFillerBetweenCabinets(sorted[i]!, sorted[i + 1]!, {
        maxGapMm: maxGap,
      });
      if (!filler) continue;
      if (fillerOverlapsExisting(filler, existing) || fillerOverlapsExisting(filler, out)) {
        continue;
      }
      out.push(filler);
    }
    if (opts?.includeWallEnds !== false && sorted.length > 0) {
      const left = buildWallEndFillerForCabinet(sorted[0]!, walls, "left");
      const right = buildWallEndFillerForCabinet(
        sorted[sorted.length - 1]!,
        walls,
        "right",
      );
      for (const f of [left, right]) {
        if (!f) continue;
        if (fillerOverlapsExisting(f, existing) || fillerOverlapsExisting(f, out)) {
          continue;
        }
        out.push(f);
      }
    }
  }
  return out;
}

function fillerOverlapsExisting(
  filler: SceneObject,
  existing: SceneObject[],
): boolean {
  const A = objectPlanAabb(filler);
  for (const o of existing) {
    if (o.kind !== "filler") continue;
    const B = objectPlanAabb(o);
    const ox = Math.min(A.maxX, B.maxX) - Math.max(A.minX, B.minX);
    const oy = Math.min(A.maxY, B.maxY) - Math.max(A.minY, B.minY);
    if (ox > 5 && oy > 5) return true;
  }
  return false;
}

/** Plan cue: dashed front line through a cabinet run. */
export function runFrontGuidePolyline(cabinets: SceneObject[]): Vec2[] | null {
  if (cabinets.length < 2) return null;
  const aligned = alignCabinetsFlushFront(cabinets);
  const along = cabinetAlongDir(aligned[0]!);
  const ranked = [...aligned].sort(
    (a, b) =>
      a.x * along.x + a.y * along.y - (b.x * along.x + b.y * along.y),
  );
  const first = cabinetFrontMid({
    ...ranked[0]!,
    x: ranked[0]!.x,
    y: ranked[0]!.y,
    width: 0.01,
  });
  // Left front corner of first, right front corner of last
  const left = localToWorld(
    ranked[0]!.x,
    ranked[0]!.y,
    ranked[0]!.rotYDeg,
    0,
    0,
  );
  const last = ranked[ranked.length - 1]!;
  const right = localToWorld(last.x, last.y, last.rotYDeg, last.width, 0);
  void first;
  return [left, right];
}

/** Ghost L outline for place-corner hover near a wall corner. */
export function cornerPlaceGhostOutline(
  walls: Wall[],
  cursor: Vec2,
  dims?: {
    legAMm?: number;
    legBMm?: number;
    depthAMm?: number;
    depthBMm?: number;
  },
): { outline: Vec2[]; corner: WallCorner; placement: ReturnType<typeof snapCornerPlacement> } | null {
  const corner = nearestWallCorner(walls.filter((wall) => !wall.boundary), cursor, 1200);
  if (!corner) return null;
  const placement = snapCornerPlacement(corner, dims);
  return { outline: placement.outline, corner, placement };
}

/* ─── Island / freestanding run tools (Wave 10 Lane 2) ─── */

export const DEFAULT_ISLAND_UNIT_WIDTH_MM = 600;
export const DEFAULT_ISLAND_DEPTH_MM = 600;
export const DEFAULT_ISLAND_UNIT_COUNT = 3;
/** Gap between abutting island-run carcasses (mm); 0 = tight bank. */
export const DEFAULT_ISLAND_UNIT_GAP_MM = 0;
export const DEFAULT_SOLID_ISLAND_WIDTH_MM = 1800;
export const DEFAULT_SOLID_ISLAND_DEPTH_MM = 900;

/**
 * True for freestanding island banks: kind island, or base/wall cabinet with
 * null wallId and/or an islandRunId stamp.
 */
export function isFreestandingForIslandRun(obj: SceneObject): boolean {
  if (obj.kind === "island") return true;
  if (obj.kind !== "cabinet") return false;
  if (!(isBaseCabinetLike(obj) || isWallCabinetLike(obj))) return false;
  return obj.wallId == null || Boolean(obj.islandRunId);
}

export function isIslandLikeForRun(obj: SceneObject): boolean {
  return isFreestandingForIslandRun(obj) && isCabinetLikeForRun(obj);
}

export type IslandRunPlaceSpec = {
  unitCount: number;
  unitWidthMm: number;
  depthMm: number;
  gapMm: number;
  rotYDeg: number;
  /** When true, place one solid island footprint (IS1800-style). */
  solidIsland: boolean;
  solidWidthMm: number;
  solidDepthMm: number;
};

export const DEFAULT_ISLAND_PLACE_SPEC: IslandRunPlaceSpec = {
  unitCount: DEFAULT_ISLAND_UNIT_COUNT,
  unitWidthMm: DEFAULT_ISLAND_UNIT_WIDTH_MM,
  depthMm: DEFAULT_ISLAND_DEPTH_MM,
  gapMm: DEFAULT_ISLAND_UNIT_GAP_MM,
  rotYDeg: 0,
  solidIsland: false,
  solidWidthMm: DEFAULT_SOLID_ISLAND_WIDTH_MM,
  solidDepthMm: DEFAULT_SOLID_ISLAND_DEPTH_MM,
};

export type IslandRunUnitPose = {
  x: number;
  y: number;
  width: number;
  depth: number;
  rotYDeg: number;
  outline: Vec2[];
};

/** Total along-run length of an island place spec. */
export function islandRunTotalWidthMm(spec: IslandRunPlaceSpec): number {
  if (spec.solidIsland) return spec.solidWidthMm;
  const n = Math.max(1, Math.floor(spec.unitCount));
  const gap = Math.max(0, spec.gapMm);
  return n * spec.unitWidthMm + (n - 1) * gap;
}

/**
 * Lay out freestanding island units centered on a plan click.
 * Local +X = along run; local +Y = depth (back).
 */
export function buildIslandRunUnitPoses(
  center: Vec2,
  spec: IslandRunPlaceSpec,
): IslandRunUnitPose[] {
  const rot = ((spec.rotYDeg % 360) + 360) % 360;
  const depth = spec.solidIsland ? spec.solidDepthMm : spec.depthMm;
  if (spec.solidIsland) {
    const w = spec.solidWidthMm;
    const origin = localToWorld(
      center.x,
      center.y,
      rot,
      -w / 2,
      -depth / 2,
    );
    const outline = [
      localToWorld(origin.x, origin.y, rot, 0, 0),
      localToWorld(origin.x, origin.y, rot, w, 0),
      localToWorld(origin.x, origin.y, rot, w, depth),
      localToWorld(origin.x, origin.y, rot, 0, depth),
    ];
    return [
      {
        x: origin.x,
        y: origin.y,
        width: w,
        depth,
        rotYDeg: rot,
        outline,
      },
    ];
  }

  const n = Math.max(1, Math.floor(spec.unitCount));
  const gap = Math.max(0, spec.gapMm);
  const total = islandRunTotalWidthMm({ ...spec, unitCount: n, gapMm: gap });
  const poses: IslandRunUnitPose[] = [];
  let along = -total / 2;
  for (let i = 0; i < n; i++) {
    const w = spec.unitWidthMm;
    const origin = localToWorld(
      center.x,
      center.y,
      rot,
      along,
      -depth / 2,
    );
    const outline = [
      localToWorld(origin.x, origin.y, rot, 0, 0),
      localToWorld(origin.x, origin.y, rot, w, 0),
      localToWorld(origin.x, origin.y, rot, w, depth),
      localToWorld(origin.x, origin.y, rot, 0, depth),
    ];
    poses.push({
      x: origin.x,
      y: origin.y,
      width: w,
      depth,
      rotYDeg: rot,
      outline,
    });
    along += w + gap;
  }
  return poses;
}

/** Outer AABB outline + optional unit divider polylines for place-island ghost. */
export function islandPlaceGhostOutline(
  cursor: Vec2,
  spec: IslandRunPlaceSpec = DEFAULT_ISLAND_PLACE_SPEC,
): {
  outline: Vec2[];
  dividers: Vec2[][];
  poses: IslandRunUnitPose[];
  totalWidthMm: number;
  depthMm: number;
} {
  const poses = buildIslandRunUnitPoses(cursor, spec);
  const depth = spec.solidIsland ? spec.solidDepthMm : spec.depthMm;
  const totalWidthMm = islandRunTotalWidthMm(spec);
  const rot = ((spec.rotYDeg % 360) + 360) % 360;
  const outline = [
    localToWorld(cursor.x, cursor.y, rot, -totalWidthMm / 2, -depth / 2),
    localToWorld(cursor.x, cursor.y, rot, totalWidthMm / 2, -depth / 2),
    localToWorld(cursor.x, cursor.y, rot, totalWidthMm / 2, depth / 2),
    localToWorld(cursor.x, cursor.y, rot, -totalWidthMm / 2, depth / 2),
  ];
  const dividers: Vec2[][] = [];
  if (!spec.solidIsland && poses.length > 1) {
    for (let i = 1; i < poses.length; i++) {
      const p = poses[i]!;
      dividers.push([
        localToWorld(p.x, p.y, p.rotYDeg, 0, 0),
        localToWorld(p.x, p.y, p.rotYDeg, 0, p.depth),
      ]);
    }
  }
  return { outline, dividers, poses, totalWidthMm, depthMm: depth };
}

/**
 * Suggest gap fillers for freestanding / island banks only.
 * Never inserts wall-end fillers (islands are not wall-backed).
 */
export function suggestIslandRunFillers(
  cabinets: SceneObject[],
  existing: SceneObject[],
  opts?: { maxGapMm?: number },
): SceneObject[] {
  const cabs = cabinets.filter(isIslandLikeForRun);
  if (cabs.length < 2) return [];
  // Prefer grouping by islandRunId when present.
  const byRun = new Map<string, SceneObject[]>();
  const loose: SceneObject[] = [];
  for (const c of cabs) {
    const rid = c.islandRunId?.trim();
    if (rid) {
      const list = byRun.get(rid) ?? [];
      list.push(c);
      byRun.set(rid, list);
    } else {
      loose.push(c);
    }
  }
  const groups: SceneObject[][] = [...byRun.values()];
  if (loose.length > 0) {
    const banks = clusterContiguousCabinetBanks(
      loose,
      Math.max(CABINET_BANK_GAP_MM, opts?.maxGapMm ?? RUN_FILLER_GAP_MM),
      40,
    );
    groups.push(...(banks.length > 0 ? banks : [loose]));
  }
  const out: SceneObject[] = [];
  const maxGap = opts?.maxGapMm ?? RUN_FILLER_GAP_MM;
  for (const bank of groups) {
    if (bank.length < 2) continue;
    const sorted = [...bank].sort((a, b) => {
      const along = cabinetAlongDir(a);
      return (
        a.x * along.x + a.y * along.y - (b.x * along.x + b.y * along.y)
      );
    });
    for (let i = 0; i < sorted.length - 1; i++) {
      const filler = buildGapFillerBetweenCabinets(sorted[i]!, sorted[i + 1]!, {
        maxGapMm: maxGap,
      });
      if (!filler) continue;
      if (
        fillerOverlapsExisting(filler, existing) ||
        fillerOverlapsExisting(filler, out)
      ) {
        continue;
      }
      // Stamp covering parents so island fillers persist with the run.
      filler.coveringParentIds = [sorted[i]!.id, sorted[i + 1]!.id];
      filler.wallId = null;
      out.push(filler);
    }
  }
  return out;
}

/** Members of the same island run (by islandRunId), else contiguous freestanding bank. */
export function resolveIslandRunMembers(
  seed: SceneObject,
  all: SceneObject[],
): SceneObject[] {
  if (!isFreestandingForIslandRun(seed)) return [seed];
  const rid = seed.islandRunId?.trim();
  if (rid) {
    const members = all.filter(
      (o) => o.islandRunId === rid && isFreestandingForIslandRun(o),
    );
    if (members.length > 0) return members;
  }
  const freestanding = all.filter(isIslandLikeForRun);
  const banks = clusterContiguousCabinetBanks(
    freestanding,
    CABINET_BANK_GAP_MM,
    40,
  );
  for (const bank of banks) {
    if (bank.some((c) => c.id === seed.id)) return bank;
  }
  return [seed];
}

/** Array along wall: forward = cabinet width axis; reverse = opposite. */
export type ArrayAlongWallDirection = "forward" | "reverse";

/** True when object footprint stays within the wall axis [0, len] (mm). */
function arrayCopyFitsOnWall(
  obj: SceneObject,
  wall: Wall,
  len: number,
): boolean {
  const pts = cabinetFootprintPoints(obj);
  let minT = Infinity;
  let maxT = -Infinity;
  for (const p of pts) {
    const { alongMm } = projectPointOnWall(wall, p);
    minT = Math.min(minT, alongMm);
    maxT = Math.max(maxT, alongMm);
  }
  if (!Number.isFinite(minT)) return false;
  // 1 mm slack for float noise at wall ends.
  return minT >= -1 && maxT <= len + 1;
}

/**
 * Wave 12 · Lane 10 / 17 — Linear array copies along a wall axis.
 * Pitch = along-width + gap (gap 0 → abutting / use width as step).
 * Direction follows the wall unit, signed to match the cabinet width axis
 * (reverse flips). Optional clipToWall stops before copies leave the wall.
 * Pure geometry — caller commits / undo.
 */
export function buildLinearArrayCopiesAlongWall(
  source: SceneObject,
  wall: Wall,
  count: number,
  gapMm: number,
  opts?: {
    stamp?: string;
    direction?: ArrayAlongWallDirection;
    clipToWall?: boolean;
  },
): SceneObject[] {
  const n = Math.max(0, Math.min(48, Math.floor(count)));
  if (n <= 0) return [];
  const { ux, uy, len } = wallUnit(wall);
  if (len < 1e-6) return [];
  const cabAlong = cabinetAlongDir(source);
  let sign = cabAlong.x * ux + cabAlong.y * uy >= 0 ? 1 : -1;
  if (opts?.direction === "reverse") sign = -sign;
  const alongW = Math.max(1, source.width);
  const gap = Math.max(0, gapMm);
  const pitch = alongW + gap;
  const dx = ux * sign * pitch;
  const dy = uy * sign * pitch;
  const stamp =
    opts?.stamp ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const clip = opts?.clipToWall === true;
  const copies: SceneObject[] = [];
  for (let i = 1; i <= n; i++) {
    const ox = dx * i;
    const oy = dy * i;
    let copy: SceneObject = {
      ...structuredClone(source),
      id: `${source.id}-arr-${stamp}-${i}`,
      x: source.x + ox,
      y: source.y + oy,
      wallId: wall.id,
      name: `${source.name} (${i + 1})`,
    };
    if (copy.outline?.length) {
      copy = {
        ...copy,
        outline: copy.outline.map((p) => ({ x: p.x + ox, y: p.y + oy })),
      };
    }
    // Independent units in the array — do not inherit bank / island linkage.
    if (copy.groupId) copy = { ...copy, groupId: undefined };
    if (copy.islandRunId) copy = { ...copy, islandRunId: undefined };
    if (clip && !arrayCopyFitsOnWall(copy, wall, len)) {
      // Further indices only move farther along the same axis.
      break;
    }
    copies.push(copy);
  }
  return copies;
}
