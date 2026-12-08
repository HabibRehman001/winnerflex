/**
 * Plan-footprint clash / collision detection (clean-room).
 * AABB overlap between cabinets / appliances / walls; ignore list on CadScene.
 * Aggregated into Design → Check design… via designCheck.ts (Wave 8 · W8-C).
 */

import { useSyncExternalStore } from "react";
import type { CadScene, SceneObject, SceneObjectKind, Wall } from "./sceneTypes.js";
import { objectPlanAabb } from "./worktop.js";

/** Minimum penetration (mm) before a footprint pair counts as a clash. */
export const CLASH_EPS_MM = 2;

/** Solid kinds that participate in object↔object and object↔wall checks. */
export const CLASH_OBJECT_KINDS: ReadonlySet<SceneObjectKind> = new Set([
  "cabinet",
  "island",
  "appliance",
  "hood",
  "filler",
  "mesh",
  "decor",
  "floorObject",
]);

export type ClashEntityKind = "object" | "wall";

export type PlanAabb = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type ClashHit = {
  /** Stable key `idA|idB` with ids sorted. */
  key: string;
  aId: string;
  bId: string;
  aKind: ClashEntityKind;
  bKind: ClashEntityKind;
  aLabel: string;
  bLabel: string;
  /** Approximate plan overlap area (mm²). */
  overlapMm2: number;
  /** Penetration depths along X / Y (mm). */
  penX: number;
  penY: number;
  ignored: boolean;
};

export type ClashRunResult = {
  hits: ClashHit[];
  active: ClashHit[];
  ignored: ClashHit[];
  ranAt: number;
};

type ClashUiState = {
  hits: ClashHit[];
  ranAt: number | null;
  highlight: boolean;
};

const EMPTY_HITS: ClashHit[] = [];

let uiState: ClashUiState = {
  hits: EMPTY_HITS,
  ranAt: null,
  highlight: true,
};

const listeners = new Set<() => void>();

function emitUi() {
  for (const l of listeners) l();
}

function subscribeUi(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getUiSnapshot(): ClashUiState {
  return uiState;
}

export function useClashUi(): ClashUiState {
  return useSyncExternalStore(subscribeUi, getUiSnapshot, getUiSnapshot);
}

export function getClashUi(): ClashUiState {
  return uiState;
}

export function setClashHighlight(enabled: boolean): void {
  if (uiState.highlight === enabled) return;
  uiState = { ...uiState, highlight: enabled };
  emitUi();
}

export function clearClashResults(): void {
  if (uiState.hits.length === 0 && uiState.ranAt == null) return;
  uiState = { hits: EMPTY_HITS, ranAt: null, highlight: uiState.highlight };
  emitUi();
}

export function clashPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

export function normalizeIgnoredClashKeys(raw: unknown): string[] {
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

export function wallPlanAabb(wall: Wall): PlanAabb {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ht = Math.max(1, wall.thickness) / 2;
  const corners = [
    { x: wall.start.x + nx * ht, y: wall.start.y + ny * ht },
    { x: wall.start.x - nx * ht, y: wall.start.y - ny * ht },
    { x: wall.end.x + nx * ht, y: wall.end.y + ny * ht },
    { x: wall.end.x - nx * ht, y: wall.end.y - ny * ht },
  ];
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

export function aabbOverlap(
  a: PlanAabb,
  b: PlanAabb,
  eps = CLASH_EPS_MM,
): boolean {
  return (
    a.minX < b.maxX - eps &&
    a.maxX > b.minX + eps &&
    a.minY < b.maxY - eps &&
    a.maxY > b.minY + eps
  );
}

export function aabbPenetration(
  a: PlanAabb,
  b: PlanAabb,
): { penX: number; penY: number; overlapMm2: number } {
  const penX = Math.max(
    0,
    Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX),
  );
  const penY = Math.max(
    0,
    Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY),
  );
  return { penX, penY, overlapMm2: penX * penY };
}

function zRangesOverlap(
  z0: number,
  h0: number,
  z1: number,
  h1: number,
  eps = CLASH_EPS_MM,
): boolean {
  return z0 < z1 + h1 - eps && z0 + h0 > z1 + eps;
}

function objectLabel(obj: SceneObject): string {
  return obj.sku || obj.name || obj.id;
}

function wallLabel(wall: Wall): string {
  return wall.name || wall.id;
}

export function isClashParticipant(obj: SceneObject): boolean {
  return CLASH_OBJECT_KINDS.has(obj.kind);
}

/**
 * Detect plan AABB clashes among cabinets/appliances/walls.
 * Touching-but-not-penetrating edges (≤ EPS) are ignored.
 */
export function detectClashes(
  scene: CadScene,
  options?: { includeIgnored?: boolean },
): ClashRunResult {
  const ignoredSet = new Set(scene.ignoredClashKeys ?? []);
  const includeIgnored = options?.includeIgnored === true;
  const solids = scene.objects.filter(isClashParticipant);
  const hits: ClashHit[] = [];

  for (let i = 0; i < solids.length; i++) {
    const a = solids[i]!;
    const aAabb = objectPlanAabb(a);
    for (let j = i + 1; j < solids.length; j++) {
      const b = solids[j]!;
      if (!zRangesOverlap(a.z, a.height, b.z, b.height)) continue;
      const bAabb = objectPlanAabb(b);
      if (!aabbOverlap(aAabb, bAabb)) continue;
      const { penX, penY, overlapMm2 } = aabbPenetration(aAabb, bAabb);
      if (overlapMm2 <= 0) continue;
      const key = clashPairKey(a.id, b.id);
      const ignored = ignoredSet.has(key);
      if (ignored && !includeIgnored) continue;
      hits.push({
        key,
        aId: a.id,
        bId: b.id,
        aKind: "object",
        bKind: "object",
        aLabel: objectLabel(a),
        bLabel: objectLabel(b),
        overlapMm2,
        penX,
        penY,
        ignored,
      });
    }
  }

  for (const obj of solids) {
    const oAabb = objectPlanAabb(obj);
    for (const wall of scene.walls) {
      if (wall.boundary === "virtual") continue;
      if (!zRangesOverlap(obj.z, obj.height, 0, wall.height)) continue;
      const wAabb = wallPlanAabb(wall);
      if (!aabbOverlap(oAabb, wAabb)) continue;
      const { penX, penY, overlapMm2 } = aabbPenetration(oAabb, wAabb);
      if (overlapMm2 <= 0) continue;
      const key = clashPairKey(obj.id, wall.id);
      const ignored = ignoredSet.has(key);
      if (ignored && !includeIgnored) continue;
      hits.push({
        key,
        aId: obj.id,
        bId: wall.id,
        aKind: "object",
        bKind: "wall",
        aLabel: objectLabel(obj),
        bLabel: wallLabel(wall),
        overlapMm2,
        penX,
        penY,
        ignored,
      });
    }
  }

  hits.sort((x, y) => y.overlapMm2 - x.overlapMm2);
  const active = hits.filter((h) => !h.ignored);
  const ignored = hits.filter((h) => h.ignored);
  return { hits, active, ignored, ranAt: Date.now() };
}

/** Publish detection results into the UI store (highlight + list). */
export function publishClashResults(result: ClashRunResult): void {
  uiState = {
    hits: result.hits,
    ranAt: result.ranAt,
    highlight: true,
  };
  emitUi();
}

export function clashEntityIds(hits: readonly ClashHit[]): Set<string> {
  const ids = new Set<string>();
  for (const h of hits) {
    if (h.ignored) continue;
    ids.add(h.aId);
    ids.add(h.bId);
  }
  return ids;
}

/** Clashes involving any of the given object ids (active only). */
export function clashesForObjectIds(
  scene: CadScene,
  objectIds: readonly string[],
): ClashHit[] {
  if (!objectIds.length) return [];
  const want = new Set(objectIds);
  const { active } = detectClashes(scene);
  return active.filter((h) => want.has(h.aId) || want.has(h.bId));
}

/**
 * Soft live-drag feedback (Wave 11 / Wave 12): entity ids that currently
 * overlap the dragged object(s) via the same plan AABB rules as on-demand
 * clash. Accepts a single id or a group (rubber-band multi-move). Overlaps
 * entirely inside the drag set are ignored so group members don't flash each
 * other. Empty when none participate / not overlapping. Advisory only —
 * callers must not block drop/commit.
 */
export function softLiveClashEntityIds(
  scene: CadScene,
  objectIds: string | readonly string[],
): Set<string> {
  const ids = (
    typeof objectIds === "string" ? [objectIds] : [...objectIds]
  ).filter(Boolean);
  if (!ids.length) return new Set();
  const dragSet = new Set(ids);
  const participants = ids.filter((id) => {
    const obj = scene.objects.find((o) => o.id === id);
    return obj != null && isClashParticipant(obj);
  });
  if (!participants.length) return new Set();
  const hits = clashesForObjectIds(scene, participants).filter((h) => {
    /* Skip pairs wholly inside the moving group. */
    if (dragSet.has(h.aId) && dragSet.has(h.bId)) return false;
    return true;
  });
  return clashEntityIds(hits);
}

/**
 * Nudge vector to separate object A from B along the shallow penetration axis.
 * Positive values move A away from B in world mm.
 */
export function separationNudge(
  aAabb: PlanAabb,
  bAabb: PlanAabb,
  penX: number,
  penY: number,
  gapMm = 10,
): { dx: number; dy: number } {
  const aCx = (aAabb.minX + aAabb.maxX) / 2;
  const aCy = (aAabb.minY + aAabb.maxY) / 2;
  const bCx = (bAabb.minX + bAabb.maxX) / 2;
  const bCy = (bAabb.minY + bAabb.maxY) / 2;
  if (penX <= penY) {
    const dir = aCx >= bCx ? 1 : -1;
    return { dx: dir * (penX + gapMm), dy: 0 };
  }
  const dir = aCy >= bCy ? 1 : -1;
  return { dx: 0, dy: dir * (penY + gapMm) };
}
