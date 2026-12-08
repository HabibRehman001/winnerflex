/**
 * Section cut planes + object position numbers (clean-room §8 docs).
 */

import type {
  CadScene,
  PositionNumberSettings,
  SceneObject,
  SceneObjectKind,
  SectionPlane,
  Vec2,
} from "./sceneTypes.js";
import { createDefaultPositionNumbers } from "./sceneTypes.js";

/** Kinds that receive sequential position / article numbers. */
export const POSITION_NUMBER_KINDS: ReadonlySet<SceneObjectKind> = new Set([
  "cabinet",
  "island",
  "appliance",
  "hood",
]);

export const DEFAULT_SECTION_DEPTH_MM = 600;

export function isPositionNumberKind(kind: SceneObjectKind): boolean {
  return POSITION_NUMBER_KINDS.has(kind);
}

export function sectionLength(plane: SectionPlane): number {
  return Math.hypot(plane.b.x - plane.a.x, plane.b.y - plane.a.y);
}

export function sectionAxis(plane: SectionPlane): {
  ux: number;
  uy: number;
  nx: number;
  ny: number;
  len: number;
} {
  const len = sectionLength(plane);
  if (len < 1e-6) {
    return { ux: 1, uy: 0, nx: 0, ny: plane.lookSign, len: 0 };
  }
  const ux = (plane.b.x - plane.a.x) / len;
  const uy = (plane.b.y - plane.a.y) / len;
  // Left normal of a→b, flipped by lookSign.
  const nx = -uy * plane.lookSign;
  const ny = ux * plane.lookSign;
  return { ux, uy, nx, ny, len };
}

/** Project world point onto section local (t along cut, d into look direction). */
export function projectOnSection(
  plane: SectionPlane,
  x: number,
  y: number,
): { t: number; d: number } {
  const { ux, uy, nx, ny } = sectionAxis(plane);
  const dx = x - plane.a.x;
  const dy = y - plane.a.y;
  return { t: dx * ux + dy * uy, d: dx * nx + dy * ny };
}

function objectPlanCorners(obj: SceneObject): Vec2[] {
  if (obj.outline && obj.outline.length >= 3) {
    return obj.outline;
  }
  const rad = (obj.rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const local: Vec2[] = [
    { x: 0, y: 0 },
    { x: obj.width, y: 0 },
    { x: obj.width, y: obj.depth },
    { x: 0, y: obj.depth },
  ];
  return local.map((p) => ({
    x: obj.x + p.x * cos - p.y * sin,
    y: obj.y + p.x * sin + p.y * cos,
  }));
}

export function objectCenterPlan(obj: SceneObject): Vec2 {
  const corners = objectPlanCorners(obj);
  let sx = 0;
  let sy = 0;
  for (const c of corners) {
    sx += c.x;
    sy += c.y;
  }
  const n = Math.max(1, corners.length);
  return { x: sx / n, y: sy / n };
}

/** True when the object footprint intersects the section cut band. */
export function objectCrossesSection(
  plane: SectionPlane,
  obj: SceneObject,
): boolean {
  const depth = Math.max(50, plane.depthMm);
  const corners = objectPlanCorners(obj);
  let minD = Infinity;
  let maxD = -Infinity;
  let minT = Infinity;
  let maxT = -Infinity;
  for (const c of corners) {
    const { t, d } = projectOnSection(plane, c.x, c.y);
    minD = Math.min(minD, d);
    maxD = Math.max(maxD, d);
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  const { len } = sectionAxis(plane);
  // Overlaps band around plane (objects on either side within depth).
  const overlapsDepth = minD <= depth && maxD >= -depth * 0.15;
  const overlapsSpan = maxT >= -50 && minT <= len + 50;
  return overlapsDepth && overlapsSpan;
}

export interface SectionElevItem {
  obj: SceneObject;
  /** Along-cut center (mm from plane.a). */
  t: number;
  /** Apparent width along the cut (mm). */
  elevW: number;
  /** Signed depth from plane (positive = toward camera / look). */
  d: number;
}

/** Objects visible in the sectional elevation for a cut plane. */
export function sectionElevationItems(
  scene: CadScene,
  plane: SectionPlane,
): SectionElevItem[] {
  const items: SectionElevItem[] = [];
  for (const obj of scene.objects) {
    if (obj.kind === "annotation") continue;
    if (!objectCrossesSection(plane, obj)) continue;
    const corners = objectPlanCorners(obj);
    let minT = Infinity;
    let maxT = -Infinity;
    let sumD = 0;
    for (const c of corners) {
      const p = projectOnSection(plane, c.x, c.y);
      minT = Math.min(minT, p.t);
      maxT = Math.max(maxT, p.t);
      sumD += p.d;
    }
    const elevW = Math.max(20, maxT - minT);
    const t = (minT + maxT) / 2;
    items.push({
      obj,
      t,
      elevW,
      d: sumD / Math.max(1, corners.length),
    });
  }
  // Draw farther (into look dir) first so nearer faces paint on top.
  items.sort((a, b) => b.d - a.d);
  return items;
}

/** Arrow tip + label anchor for plan section mark. */
export function sectionMarkGeometry(plane: SectionPlane): {
  mid: Vec2;
  look: Vec2;
  labelAt: Vec2;
  angleDeg: number;
} {
  const { ux, uy, nx, ny, len } = sectionAxis(plane);
  const mid = {
    x: (plane.a.x + plane.b.x) / 2,
    y: (plane.a.y + plane.b.y) / 2,
  };
  const arrow = Math.min(220, Math.max(80, len * 0.12));
  const look = {
    x: mid.x + nx * arrow,
    y: mid.y + ny * arrow,
  };
  const labelAt = {
    x: mid.x + nx * (arrow + 40) - uy * 0,
    y: mid.y + ny * (arrow + 40) + ux * 0,
  };
  const angleDeg = (Math.atan2(uy, ux) * 180) / Math.PI;
  return { mid, look, labelAt, angleDeg };
}

export function createDefaultPositionNumberSettings(): PositionNumberSettings {
  return createDefaultPositionNumbers();
}

/** Build sequential assignments sorted by plan Y then X (reading order). */
export function buildPositionNumberAssignments(
  objects: SceneObject[],
): Record<string, number> {
  const articles = objects
    .filter((o) => isPositionNumberKind(o.kind))
    .map((o) => {
      const c = objectCenterPlan(o);
      return { id: o.id, x: c.x, y: c.y };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  const assignments: Record<string, number> = {};
  articles.forEach((a, i) => {
    assignments[a.id] = i + 1;
  });
  return assignments;
}

export function resolvePositionNumber(
  settings: PositionNumberSettings | undefined,
  objectId: string,
): number | null {
  if (!settings) return null;
  const n = settings.assignments[objectId];
  return typeof n === "number" && n > 0 ? n : null;
}

export function ensureSectionSceneFields<T extends Partial<CadScene>>(
  s: T,
): T & {
  sectionPlanes: SectionPlane[];
  activeSectionId: string | null;
  positionNumbers: PositionNumberSettings;
} {
  return {
    ...s,
    sectionPlanes: Array.isArray(s.sectionPlanes) ? s.sectionPlanes : [],
    activeSectionId:
      typeof s.activeSectionId === "string" || s.activeSectionId === null
        ? (s.activeSectionId as string | null)
        : null,
    positionNumbers: s.positionNumbers
      ? {
          visible: s.positionNumbers.visible !== false,
          showOnElevations: s.positionNumbers.showOnElevations !== false,
          assignments: { ...(s.positionNumbers.assignments ?? {}) },
        }
      : createDefaultPositionNumbers(),
  };
}
