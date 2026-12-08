import type { Vec2, Wall } from "./sceneTypes.js";

export const ROOM_JOIN_TOLERANCE_MM = 0.01;

type WallEnd = { wallId: string; end: "start" | "end"; point: Vec2 };
type Boundary = {
  polygon: Vec2[] | null;
  issue: string | null;
  ends?: [WallEnd, WallEnd];
  wallId?: string;
};

const distance = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.y - a.y);
const turn = (a: Vec2, b: Vec2, c: Vec2) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function onSegment(p: Vec2, a: Vec2, b: Vec2): boolean {
  return (
    Math.abs(turn(a, b, p)) <= ROOM_JOIN_TOLERANCE_MM * distance(a, b) &&
    p.x >= Math.min(a.x, b.x) - ROOM_JOIN_TOLERANCE_MM &&
    p.x <= Math.max(a.x, b.x) + ROOM_JOIN_TOLERANCE_MM &&
    p.y >= Math.min(a.y, b.y) - ROOM_JOIN_TOLERANCE_MM &&
    p.y <= Math.max(a.y, b.y) + ROOM_JOIN_TOLERANCE_MM
  );
}

function cross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  return turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
}

export function pointInRoom(point: Vec2, polygon: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j]!;
    const b = polygon[i]!;
    if (onSegment(point, a, b)) return true;
    if (
      (a.y > point.y) !== (b.y > point.y) &&
      point.x < a.x + ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y)
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Follow the perimeter using shared endpoints, including virtual edges. */
export function getRoomBoundary(walls: Wall[]): Boundary {
  const perimeter = walls.filter((wall) => wall.boundary !== "partition");
  if (perimeter.length < 2) {
    return { polygon: null, issue: "Draw a room or add walls to define the perimeter." };
  }

  const nodes: { point: Vec2; ends: WallEnd[]; adjacent: number[] }[] = [];
  function nodeIndex(end: WallEnd): number {
    const index = nodes.findIndex((node) => distance(node.point, end.point) <= ROOM_JOIN_TOLERANCE_MM);
    if (index >= 0) {
      nodes[index]!.ends.push(end);
      return index;
    }
    return nodes.push({ point: end.point, ends: [end], adjacent: [] }) - 1;
  }
  for (const wall of perimeter) {
    const a = nodeIndex({ wallId: wall.id, end: "start", point: wall.start });
    const b = nodeIndex({ wallId: wall.id, end: "end", point: wall.end });
    if (a === b || nodes[a]!.adjacent.includes(b)) {
      return { polygon: null, issue: "Remove the duplicate or zero-length perimeter wall.", wallId: wall.id };
    }
    nodes[a]!.adjacent.push(b);
    nodes[b]!.adjacent.push(a);
  }

  const branch = nodes.find((node) => node.adjacent.length > 2);
  if (branch) {
    return {
      polygon: null,
      issue: "The perimeter branches at a corner. Mark any interior wall as a partition.",
      wallId: branch.ends[0]?.wallId,
    };
  }
  const open = nodes.flatMap((node, index) => node.adjacent.length === 1 ? [index] : []);
  const visited = new Set<number>();
  const polygon: Vec2[] = [];
  let current = open[0] ?? 0;
  let previous = -1;
  while (!visited.has(current)) {
    visited.add(current);
    const node = nodes[current]!;
    polygon.push(node.point);
    const next = node.adjacent.find((index) => index !== previous);
    if (next === undefined) break;
    previous = current;
    current = next;
  }
  if (visited.size !== nodes.length) {
    return {
      polygon: null,
      issue: "Connect the perimeter into one continuous room. Mark separate interior walls as partitions.",
      wallId: nodes.find((_, index) => !visited.has(index))?.ends[0]?.wallId,
    };
  }
  if (open.length === 2) {
    const a = nodes[open[0]!]!.ends[0]!;
    const b = nodes[open[1]!]!.ends[0]!;
    const gap = distance(a.point, b.point);
    return {
      polygon: null,
      issue: `The perimeter has a ${gap.toLocaleString(undefined, { maximumFractionDigits: 2 })} mm gap. Join the open ends to continue.`,
      ends: [a, b],
      wallId: a.wallId,
    };
  }

  let doubleArea = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    doubleArea += a.x * b.y - b.x * a.y;
    for (let j = i + 2; j < polygon.length; j++) {
      if (i === 0 && j === polygon.length - 1) continue;
      const c = polygon[j]!;
      const d = polygon[(j + 1) % polygon.length]!;
      if (cross(a, b, c, d) || onSegment(c, a, b) || onSegment(d, a, b) || onSegment(a, c, d) || onSegment(b, c, d)) {
        return { polygon: null, issue: "Perimeter walls cross or overlap. Adjust their endpoints to make a simple room outline." };
      }
    }
  }
  if (Math.abs(doubleArea) < 1) {
    return { polygon: null, issue: "The perimeter needs to enclose a floor area." };
  }
  const outside = walls.find((wall) =>
    wall.boundary === "partition" &&
    (!pointInRoom(wall.start, polygon) || !pointInRoom(wall.end, polygon) ||
      !pointInRoom({ x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 }, polygon) ||
      polygon.some((point, i) => cross(wall.start, wall.end, point, polygon[(i + 1) % polygon.length]!))),
  );
  return outside
    ? { polygon, issue: `${outside.name} extends outside the perimeter. Move its endpoints into the room.`, wallId: outside.id }
    : { polygon, issue: null };
}
