/**
 * Interactive wall edit helpers (Wave 7 Lane 8).
 * Split / join / endpoint move with opening + wall-attachment sync.
 * Pure geometry — sceneStore commits history / sloping / survey stay intact.
 */

import {
  buildOpeningOnWall,
  isOpeningKind,
  openingFrameOptsFrom,
  projectOpeningOnWall,
  wallLength,
  wallUnit,
} from "./openings.js";
import type {
  CadScene,
  SceneObject,
  TileArea,
  Vec2,
  Wall,
  WallFeature,
} from "./sceneTypes.js";

export const WALL_JOIN_ANGLE_TOL_DEG = 8;
export const WALL_JOIN_GAP_TOL_MM = 40;
export const WALL_ENDPOINT_HIT_MM = 140;
export const MIN_WALL_SEG_MM = 50;

export type WallEnd = "start" | "end";

export function dist2(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function wallPointAt(wall: Wall, tMm: number): Vec2 {
  const { ux, uy } = wallUnit(wall);
  return {
    x: wall.start.x + ux * tMm,
    y: wall.start.y + uy * tMm,
  };
}

/** Project world point onto wall axis; returns along-mm (may be outside [0,len]). */
export function projectWorldOnWall(wall: Wall, p: Vec2): number {
  const { ux, uy } = wallUnit(wall);
  return (p.x - wall.start.x) * ux + (p.y - wall.start.y) * uy;
}

export function nearestWallEnd(
  wall: Wall,
  p: Vec2,
  hitMm = WALL_ENDPOINT_HIT_MM,
): WallEnd | null {
  const ds = dist2(p, wall.start);
  const de = dist2(p, wall.end);
  if (ds <= hitMm && ds <= de) return "start";
  if (de <= hitMm) return "end";
  return null;
}

export function headingDeg(wall: Wall): number {
  return (Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x) * 180) / Math.PI;
}

function angleDeltaDeg(a: number, b: number): number {
  let d = a - b;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function nearlyColinear(a: Wall, b: Wall, tolDeg = WALL_JOIN_ANGLE_TOL_DEG): boolean {
  const d = Math.abs(angleDeltaDeg(headingDeg(a), headingDeg(b)));
  return d <= tolDeg || Math.abs(d - 180) <= tolDeg;
}

function ptsEqual(a: Vec2, b: Vec2, tol = WALL_JOIN_GAP_TOL_MM): boolean {
  return dist2(a, b) <= tol;
}

/** Reseat openings that belong to `wall` using preserved along-wall centers. */
export function reseatOpeningsOnWall(
  wall: Wall,
  objects: SceneObject[],
  centerTById?: Map<string, number>,
): SceneObject[] {
  const len = wallLength(wall);
  return objects.map((o) => {
    if (!isOpeningKind(o.kind) || o.wallId !== wall.id) return o;
    const centerT =
      centerTById?.get(o.id) ?? projectOpeningOnWall(wall, o);
    return buildOpeningOnWall(wall, o.kind, {
      id: o.id,
      centerT: Math.max(o.width / 2, Math.min(len - o.width / 2, centerT)),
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
  });
}

function clampAlongBand(
  alongMm: number,
  widthMm: number,
  len: number,
): { alongMm: number; widthMm: number } {
  const w = Math.max(1, Math.min(widthMm, Math.max(1, len - 1)));
  const a = Math.max(0, Math.min(len - w, alongMm));
  return { alongMm: a, widthMm: w };
}

/** Remap wall-attached tiles/features whose wallId matches. */
export function clampWallAttachments(
  wall: Wall,
  tileAreas: TileArea[],
  wallFeatures: WallFeature[],
): { tileAreas: TileArea[]; wallFeatures: WallFeature[] } {
  const len = wallLength(wall);
  return {
    tileAreas: tileAreas.map((t) => {
      if (t.wallId !== wall.id || t.surface === "floor") return t;
      const next = clampAlongBand(t.alongMm, t.widthMm, len);
      return { ...t, ...next };
    }),
    wallFeatures: wallFeatures.map((f) => {
      if (f.wallId !== wall.id) return f;
      const next = clampAlongBand(f.alongMm, f.widthMm, len);
      return { ...f, ...next };
    }),
  };
}

export type SplitWallResult = {
  walls: Wall[];
  objects: SceneObject[];
  tileAreas: TileArea[];
  wallFeatures: WallFeature[];
  /** Second segment id (first keeps original id). */
  newWallId: string;
  splitT: number;
};

/**
 * Split wall at along-mm from start. First half keeps original id (sloping
 * highWallId / survey refs stay stable).
 */
export function splitWallGeometry(
  scene: CadScene,
  wallId: string,
  alongMm: number,
): SplitWallResult | null {
  const wall = scene.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const len = wallLength(wall);
  const t = Math.round(alongMm);
  if (t < MIN_WALL_SEG_MM || t > len - MIN_WALL_SEG_MM) return null;
  const mid = wallPointAt(wall, t);
  const a: Wall = {
    ...wall,
    end: { x: Math.round(mid.x), y: Math.round(mid.y) },
  };
  const newWallId = `wall-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
  const b: Wall = {
    id: newWallId,
    name: `${wall.name} (b)`,
    start: { x: Math.round(mid.x), y: Math.round(mid.y) },
    end: { ...wall.end },
    thickness: wall.thickness,
    height: wall.height,
    ...(wall.boundary ? { boundary: wall.boundary } : {}),
    ...(wall.finish ? { finish: { ...wall.finish } } : {}),
    ...(wall.falseWall
      ? { falseWall: structuredClone(wall.falseWall) }
      : {}),
  };

  const walls = scene.walls.map((w) => (w.id === wallId ? a : w));
  walls.push(b);

  const objects = scene.objects.map((o) => {
    if (o.wallId !== wallId) return o;
    if (isOpeningKind(o.kind)) {
      const centerT = projectOpeningOnWall(wall, o);
      if (centerT < t) {
        return buildOpeningOnWall(a, o.kind, {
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
      }
      return buildOpeningOnWall(b, o.kind, {
        id: o.id,
        centerT: centerT - t,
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
    }
    // Cabinets / install refs: assign by plan projection onto halves.
    const cx = o.x + o.width / 2;
    const cy = o.y + o.depth / 2;
    const along = projectWorldOnWall(wall, { x: cx, y: cy });
    return { ...o, wallId: along < t ? a.id : b.id };
  });

  const tileAreas = (scene.tileAreas ?? []).map((tile) => {
    if (tile.wallId !== wallId || tile.surface === "floor") return tile;
    const end = tile.alongMm + tile.widthMm;
    if (end <= t + 1) {
      return { ...tile, ...clampAlongBand(tile.alongMm, tile.widthMm, wallLength(a)) };
    }
    if (tile.alongMm >= t - 1) {
      return {
        ...tile,
        wallId: b.id,
        ...clampAlongBand(tile.alongMm - t, tile.widthMm, wallLength(b)),
      };
    }
    // Spans split point — keep on first half, clamp width.
    return {
      ...tile,
      ...clampAlongBand(tile.alongMm, Math.min(tile.widthMm, t - tile.alongMm), wallLength(a)),
    };
  });

  const wallFeatures = (scene.wallFeatures ?? []).map((feat) => {
    if (feat.wallId !== wallId) return feat;
    const end = feat.alongMm + feat.widthMm;
    if (end <= t + 1) {
      return { ...feat, ...clampAlongBand(feat.alongMm, feat.widthMm, wallLength(a)) };
    }
    if (feat.alongMm >= t - 1) {
      return {
        ...feat,
        wallId: b.id,
        ...clampAlongBand(feat.alongMm - t, feat.widthMm, wallLength(b)),
      };
    }
    return {
      ...feat,
      ...clampAlongBand(feat.alongMm, Math.min(feat.widthMm, t - feat.alongMm), wallLength(a)),
    };
  });

  return { walls, objects, tileAreas, wallFeatures, newWallId, splitT: t };
}

/**
 * Canonical join: ordered chain first→second sharing first.end ≈ second.start
 * (after optional reverse of second), both colinear.
 */
export function orderWallsForJoin(
  a: Wall,
  b: Wall,
): {
  first: Wall;
  second: Wall;
  reverseSecond: boolean;
  /** True when `first` geometry was reversed vs the stored wall. */
  reverseFirst: boolean;
} | null {
  if (!nearlyColinear(a, b)) return null;
  if (wallLength(a) < MIN_WALL_SEG_MM || wallLength(b) < MIN_WALL_SEG_MM) {
    return null;
  }
  // Prefer leaving `a` as first when possible.
  if (ptsEqual(a.end, b.start)) {
    return { first: a, second: b, reverseSecond: false, reverseFirst: false };
  }
  if (ptsEqual(a.end, b.end)) {
    return { first: a, second: b, reverseSecond: true, reverseFirst: false };
  }
  if (ptsEqual(b.end, a.start)) {
    return { first: b, second: a, reverseSecond: false, reverseFirst: false };
  }
  if (ptsEqual(b.end, a.end)) {
    return { first: b, second: a, reverseSecond: true, reverseFirst: false };
  }
  // Shared start: flip the first segment so its end meets the shared corner.
  if (ptsEqual(a.start, b.start)) {
    const flippedA: Wall = { ...a, start: a.end, end: a.start };
    return {
      first: flippedA,
      second: b,
      reverseSecond: false,
      reverseFirst: true,
    };
  }
  if (ptsEqual(a.start, b.end)) {
    const flippedA: Wall = { ...a, start: a.end, end: a.start };
    return {
      first: flippedA,
      second: b,
      reverseSecond: true,
      reverseFirst: true,
    };
  }
  return null;
}

/** True when two walls share an endpoint and are nearly colinear. */
export function resolveJoinOrientation(a: Wall, b: Wall): boolean {
  return orderWallsForJoin(a, b) != null;
}

export type JoinWallResult = {
  walls: Wall[];
  objects: SceneObject[];
  tileAreas: TileArea[];
  wallFeatures: WallFeature[];
  keptId: string;
  removedId: string;
};

/**
 * Join two colinear abutting walls into one.
 * Surviving id = preferKeepId when it participates, else `first` id.
 */
export function joinWallGeometry(
  scene: CadScene,
  wallIdA: string,
  wallIdB: string,
  preferKeepId?: string,
): JoinWallResult | null {
  const wallA = scene.walls.find((w) => w.id === wallIdA);
  const wallB = scene.walls.find((w) => w.id === wallIdB);
  if (!wallA || !wallB || wallIdA === wallIdB) return null;

  const ordered = orderWallsForJoin(wallA, wallB);
  if (!ordered) return null;
  const { first, second, reverseSecond, reverseFirst } = ordered;
  const lenFirst = wallLength(first);
  const lenSecond = wallLength(second);
  const secondEnd = reverseSecond ? second.start : second.end;
  // Original (unflipped) first wall — used to project existing openings/bands.
  const firstStored =
    scene.walls.find((w) => w.id === first.id) ?? first;

  const keptId =
    preferKeepId === first.id || preferKeepId === second.id
      ? preferKeepId
      : first.id;
  const removedId = keptId === first.id ? second.id : first.id;

  const merged: Wall = {
    ...(keptId === first.id ? firstStored : second),
    id: keptId,
    name: keptId === first.id ? firstStored.name : second.name,
    start: { x: Math.round(first.start.x), y: Math.round(first.start.y) },
    end: { x: Math.round(secondEnd.x), y: Math.round(secondEnd.y) },
    thickness: first.thickness,
    height: first.height,
  };

  const walls = scene.walls
    .filter((w) => w.id !== removedId)
    .map((w) => (w.id === keptId ? merged : w));

  const lenMerged = wallLength(merged);

  const mapAlong = (
    sourceWallId: string,
    alongMm: number,
    widthMm: number,
  ): number => {
    if (sourceWallId === first.id) {
      if (reverseFirst) return lenFirst - alongMm - widthMm;
      return alongMm;
    }
    if (reverseSecond) {
      return lenFirst + (lenSecond - alongMm - widthMm);
    }
    return lenFirst + alongMm;
  };

  const mapCenterT = (sourceWallId: string, centerTOnStored: number): number => {
    if (sourceWallId === first.id) {
      if (reverseFirst) return lenFirst - centerTOnStored;
      return centerTOnStored;
    }
    if (reverseSecond) return lenFirst + (lenSecond - centerTOnStored);
    return lenFirst + centerTOnStored;
  };

  const objects = scene.objects.map((o) => {
    if (o.wallId !== first.id && o.wallId !== second.id) return o;
    if (isOpeningKind(o.kind)) {
      const src = o.wallId === first.id ? firstStored : second;
      const centerT = mapCenterT(o.wallId, projectOpeningOnWall(src, o));
      return buildOpeningOnWall(merged, o.kind, {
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
    }
    return { ...o, wallId: keptId };
  });

  const tileAreas = (scene.tileAreas ?? []).map((tile) => {
    if (tile.surface === "floor") return tile;
    if (tile.wallId !== first.id && tile.wallId !== second.id) return tile;
    const along = mapAlong(tile.wallId, tile.alongMm, tile.widthMm);
    return {
      ...tile,
      wallId: keptId,
      ...clampAlongBand(along, tile.widthMm, lenMerged),
    };
  });

  const wallFeatures = (scene.wallFeatures ?? []).map((feat) => {
    if (feat.wallId !== first.id && feat.wallId !== second.id) return feat;
    const along = mapAlong(feat.wallId, feat.alongMm, feat.widthMm);
    return {
      ...feat,
      wallId: keptId,
      ...clampAlongBand(along, feat.widthMm, lenMerged),
    };
  });

  return { walls, objects, tileAreas, wallFeatures, keptId, removedId };
}

/**
 * Apply endpoint move; optionally propagate shared corners to adjoining walls.
 * Returns updated walls + reseated openings/attachments for all touched walls.
 */
export function applyEndpointMove(
  scene: CadScene,
  wallId: string,
  which: WallEnd,
  point: Vec2,
  opts?: { propagateCorners?: boolean; exact?: boolean },
): {
  walls: Wall[];
  objects: SceneObject[];
  tileAreas: TileArea[];
  wallFeatures: WallFeature[];
} | null {
  const idx = scene.walls.findIndex((w) => w.id === wallId);
  if (idx < 0) return null;
  const wall = scene.walls[idx]!;
  const nextPt = opts?.exact ? point : { x: Math.round(point.x), y: Math.round(point.y) };
  const fixed = which === "start" ? wall.end : wall.start;
  if (dist2(nextPt, fixed) < MIN_WALL_SEG_MM) return null;

  const oldCorner = which === "start" ? wall.start : wall.end;
  let walls = [...scene.walls];
  const touched = new Set<string>([wallId]);

  walls[idx] = {
    ...wall,
    start: which === "start" ? nextPt : wall.start,
    end: which === "end" ? nextPt : wall.end,
  };

  if (opts?.propagateCorners !== false) {
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i]!;
      if (w.id === wallId) continue;
      if (ptsEqual(w.start, oldCorner, WALL_JOIN_GAP_TOL_MM)) {
        walls[i] = { ...w, start: nextPt };
        touched.add(w.id);
      } else if (ptsEqual(w.end, oldCorner, WALL_JOIN_GAP_TOL_MM)) {
        walls[i] = { ...w, end: nextPt };
        touched.add(w.id);
      }
    }
  }

  // Capture relative opening T before reseat (from previous wall geometry).
  const centerTByWall = new Map<string, Map<string, number>>();
  for (const id of touched) {
    const prev = scene.walls.find((w) => w.id === id);
    if (!prev) continue;
    const map = new Map<string, number>();
    for (const o of scene.objects) {
      if (isOpeningKind(o.kind) && o.wallId === id) {
        map.set(o.id, projectOpeningOnWall(prev, o));
      }
    }
    centerTByWall.set(id, map);
  }

  let objects = scene.objects;
  let tileAreas = scene.tileAreas ?? [];
  let wallFeatures = scene.wallFeatures ?? [];
  for (const id of touched) {
    const w = walls.find((x) => x.id === id);
    if (!w) continue;
    objects = reseatOpeningsOnWall(w, objects, centerTByWall.get(id));
    const clamped = clampWallAttachments(w, tileAreas, wallFeatures);
    tileAreas = clamped.tileAreas;
    wallFeatures = clamped.wallFeatures;
  }

  return { walls, objects, tileAreas, wallFeatures };
}

/** Find a joinable neighbor for a wall (shared endpoint + colinear). */
export function findJoinNeighbor(
  walls: Wall[],
  wallId: string,
): string | null {
  const wall = walls.find((w) => w.id === wallId);
  if (!wall) return null;
  for (const other of walls) {
    if (other.id === wallId) continue;
    if (orderWallsForJoin(wall, other)) return other.id;
  }
  return null;
}
