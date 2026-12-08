/**
 * Furniture aisle clearance guides (Wave 11 · Lane 14 / Wave 13 · W13-B).
 *
 * Plan bands in front of base cabinets / islands / freestanding appliances.
 * Honesty: local StudioCAD aisle cues only — not manufacturer clearance
 * envelopes or code-checked egress widths. Separate from footprint clash.
 */

import { aabbOverlap, aabbPenetration, type PlanAabb } from "./clash.js";
import type { SceneObject, Vec2 } from "./sceneTypes.js";
import { isBaseCabinetLike, objectPlanAabb } from "./worktop.js";

/** Default aisle depth in front of base furniture (mm). */
export const DEFAULT_AISLE_CLEARANCE_MM = 1000;

/** Soft clamp range for editable aisle depth (mm). */
export const AISLE_CLEARANCE_MIN_MM = 100;
export const AISLE_CLEARANCE_MAX_MM = 3000;

/** Minimum overlap area (mm²) before a clearance finding is emitted. */
export const CLEARANCE_OVERLAP_EPS_MM2 = 400;

export const FURNITURE_CLEARANCE_HONESTY =
  "Local aisle clearance cue — not manufacturer or code egress checks.";

export type FurnitureClearanceBand = {
  /** Host object id. */
  hostId: string;
  /** Clearance depth along local +Y past the front face (mm). */
  depthMm: number;
  /** Object-local rect: front band (under objectTransform). */
  local: { x: number; y: number; width: number; height: number };
  /** World AABB of the clearance band. */
  aabb: PlanAabb;
};

export type ClearanceOverlapHit = {
  /** Stable key `clearance|hostId|otherId` or `clearance×clearance|a|b`. */
  key: string;
  hostId: string;
  otherId: string;
  /** `solid` = clearance vs furniture footprint; `clearance` = two aisle bands. */
  otherKind: "solid" | "clearance";
  hostLabel: string;
  otherLabel: string;
  overlapMm2: number;
};

/** Resolve depth per host (project/global/object cascade). */
export type ClearanceDepthResolver = (obj: SceneObject) => number;

function objectLabel(obj: SceneObject): string {
  return obj.sku || obj.name || obj.id;
}

/** Clamp editable aisle depth to a sensible guide range. */
export function clampAisleClearanceMm(
  mm: number,
  fallback: number = DEFAULT_AISLE_CLEARANCE_MM,
): number {
  if (!Number.isFinite(mm)) return Math.round(fallback);
  return Math.max(
    AISLE_CLEARANCE_MIN_MM,
    Math.min(AISLE_CLEARANCE_MAX_MM, Math.round(mm)),
  );
}

/**
 * Resolve aisle depth: object override → project → fallback (shop/default).
 */
export function resolveObjectAisleClearanceMm(
  obj: SceneObject,
  projectMm?: number | null,
  fallbackMm: number = DEFAULT_AISLE_CLEARANCE_MM,
): number {
  if (
    typeof obj.aisleClearanceMm === "number" &&
    Number.isFinite(obj.aisleClearanceMm) &&
    obj.aisleClearanceMm > 0
  ) {
    return clampAisleClearanceMm(obj.aisleClearanceMm, fallbackMm);
  }
  if (
    typeof projectMm === "number" &&
    Number.isFinite(projectMm) &&
    projectMm > 0
  ) {
    return clampAisleClearanceMm(projectMm, fallbackMm);
  }
  return clampAisleClearanceMm(fallbackMm);
}

function resolveDepth(
  obj: SceneObject,
  depthMm: number | ClearanceDepthResolver,
): number {
  if (typeof depthMm === "function") {
    return clampAisleClearanceMm(depthMm(obj));
  }
  return clampAisleClearanceMm(depthMm);
}

/**
 * Corner-L / freeform outline hosts skip local front bands (world outline
 * is not under objectTransform). Rectangular base furniture is supported.
 */
export function supportsFurnitureClearanceBand(obj: SceneObject): boolean {
  if (!isBaseCabinetLike(obj)) return false;
  if (obj.outline && obj.outline.length >= 6) return false;
  return obj.width > 0 && obj.depth > 0;
}

/** World AABB of the aisle band in front of a rectangular host. */
export function clearancePlanAabb(
  obj: SceneObject,
  depthMm: number = DEFAULT_AISLE_CLEARANCE_MM,
): PlanAabb | null {
  if (!supportsFurnitureClearanceBand(obj)) return null;
  const depth = Math.max(1, Math.round(depthMm));
  const rad = (obj.rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Vec2[] = [
    { x: 0, y: obj.depth },
    { x: obj.width, y: obj.depth },
    { x: obj.width, y: obj.depth + depth },
    { x: 0, y: obj.depth + depth },
  ].map((p) => ({
    x: obj.x + p.x * cos - p.y * sin,
    y: obj.y + p.x * sin + p.y * cos,
  }));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  return { minX, minY, maxX, maxY };
}

/** Build a plan clearance band for a host, or null when unsupported. */
export function furnitureClearanceBand(
  obj: SceneObject,
  depthMm: number = DEFAULT_AISLE_CLEARANCE_MM,
): FurnitureClearanceBand | null {
  const aabb = clearancePlanAabb(obj, depthMm);
  if (!aabb) return null;
  const depth = Math.max(1, Math.round(depthMm));
  return {
    hostId: obj.id,
    depthMm: depth,
    local: { x: 0, y: obj.depth, width: obj.width, height: depth },
    aabb,
  };
}

/** All clearance bands for a scene (base furniture only). */
export function collectFurnitureClearanceBands(
  objects: readonly SceneObject[],
  depthMm: number | ClearanceDepthResolver = DEFAULT_AISLE_CLEARANCE_MM,
): FurnitureClearanceBand[] {
  const out: FurnitureClearanceBand[] = [];
  for (const obj of objects) {
    const band = furnitureClearanceBand(obj, resolveDepth(obj, depthMm));
    if (band) out.push(band);
  }
  return out;
}

/**
 * Solids that can block an aisle band (same kinds as clash participants,
 * excluding coverings / openings). Host itself is always skipped by caller.
 */
function isClearanceBlocker(obj: SceneObject): boolean {
  return (
    obj.kind === "cabinet" ||
    obj.kind === "island" ||
    obj.kind === "appliance" ||
    obj.kind === "hood" ||
    obj.kind === "filler" ||
    obj.kind === "mesh" ||
    obj.kind === "decor" ||
    obj.kind === "floorObject"
  );
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Detect aisle-band overlaps (advisory design-check only — does not mutate
 * clash results).
 */
export function findClearanceOverlaps(
  objects: readonly SceneObject[],
  depthMm: number | ClearanceDepthResolver = DEFAULT_AISLE_CLEARANCE_MM,
): ClearanceOverlapHit[] {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const bands = collectFurnitureClearanceBands(objects, depthMm);
  if (bands.length === 0) return [];

  const hits: ClearanceOverlapHit[] = [];
  const seen = new Set<string>();

  // Clearance band vs solid footprints
  const blockers = objects.filter(isClearanceBlocker);
  for (const band of bands) {
    const host = byId.get(band.hostId);
    if (!host) continue;
    for (const solid of blockers) {
      if (solid.id === band.hostId) continue;
      const solidAabb = objectPlanAabb(solid);
      if (!aabbOverlap(band.aabb, solidAabb)) continue;
      const { overlapMm2 } = aabbPenetration(band.aabb, solidAabb);
      if (overlapMm2 < CLEARANCE_OVERLAP_EPS_MM2) continue;
      const key = `clearance|${pairKey(band.hostId, solid.id)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({
        key,
        hostId: band.hostId,
        otherId: solid.id,
        otherKind: "solid",
        hostLabel: objectLabel(host),
        otherLabel: objectLabel(solid),
        overlapMm2,
      });
    }
  }

  // Clearance band vs clearance band (facing / insufficient aisle)
  for (let i = 0; i < bands.length; i++) {
    const a = bands[i]!;
    const hostA = byId.get(a.hostId);
    if (!hostA) continue;
    for (let j = i + 1; j < bands.length; j++) {
      const b = bands[j]!;
      if (!aabbOverlap(a.aabb, b.aabb)) continue;
      const { overlapMm2 } = aabbPenetration(a.aabb, b.aabb);
      if (overlapMm2 < CLEARANCE_OVERLAP_EPS_MM2) continue;
      const key = `clearance×clearance|${pairKey(a.hostId, b.hostId)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const hostB = byId.get(b.hostId);
      hits.push({
        key,
        hostId: a.hostId,
        otherId: b.hostId,
        otherKind: "clearance",
        hostLabel: objectLabel(hostA),
        otherLabel: objectLabel(hostB ?? b.hostId),
        overlapMm2,
      });
    }
  }

  hits.sort((x, y) => y.overlapMm2 - x.overlapMm2);
  return hits;
}
