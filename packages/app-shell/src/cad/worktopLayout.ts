import { ShapeUtils, Vector2 } from "three";
import type { SceneObject, Vec2 } from "./sceneTypes.js";

const TOLERANCE_MM = 0.01;

export function planFootprint(object: SceneObject): Vec2[] {
  if (object.outline && object.outline.length >= 3) return object.outline;
  const rad = object.rotYDeg * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    { x: 0, y: 0 },
    { x: object.width, y: 0 },
    { x: object.width, y: object.depth },
    { x: 0, y: object.depth },
  ].map(({ x, y }) => ({
    x: object.x + x * cos - y * sin,
    y: object.y + x * sin + y * cos,
  }));
}

function footprintPieces(object: SceneObject): Vec2[][] {
  const points = planFootprint(object);
  if (!object.outline || points.length <= 3) return [points];
  const triangles = ShapeUtils.triangulateShape(points.map((p) => new Vector2(p.x, p.y)), []);
  return triangles.map((triangle) => triangle.map((index) => points[index]!));
}

function overlapOnAxes(axesOf: Vec2[], a: Vec2[], b: Vec2[]): boolean {
  for (let i = 0; i < axesOf.length; i++) {
    const start = axesOf[i]!;
    const end = axesOf[(i + 1) % axesOf.length]!;
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    if (length <= TOLERANCE_MM) continue;
    const nx = (start.y - end.y) / length;
    const ny = (end.x - start.x) / length;
    const pa = a.map((p) => p.x * nx + p.y * ny);
    const pb = b.map((p) => p.x * nx + p.y * ny);
    if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= TOLERANCE_MM) {
      return false;
    }
  }
  return true;
}

/** Exact footprint overlap for units that define the worktop layout. */
export function findWorktopLayoutClashes(objects: SceneObject[]): [SceneObject, SceneObject][] {
  const units = objects
    .filter((o) => o.kind === "cabinet" || o.kind === "island" || o.kind === "filler")
    .map((object) => ({ object, pieces: footprintPieces(object) }));
  const pairs: [SceneObject, SceneObject][] = [];
  for (const [i, a] of units.entries()) {
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j]!;
      if (Math.min(a.object.z + a.object.height, b.object.z + b.object.height) -
          Math.max(a.object.z, b.object.z) <= TOLERANCE_MM) continue;
      if (a.pieces.some((p) => b.pieces.some((q) => overlapOnAxes(p, p, q) && overlapOnAxes(q, p, q)))) {
        pairs.push([a.object, b.object]);
      }
    }
  }
  return pairs;
}
