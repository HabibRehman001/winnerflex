/**
 * StudioCAD room JSON schema — walls / openings / room dims for CadShell.
 *
 * Honest scope: not IFC room import, not full CadScene round-trip.
 * Use Design → Import room JSON… or Room → Import room JSON…
 * Export via Design → Export → Room JSON (lite) or Room → Export room JSON…
 *
 * Schema id: `studiocad.room/v1`
 */

import { buildOpeningOnWall, isOpeningKind, type OpeningKind } from "./openings.js";
import type {
  CadScene,
  SceneObject,
  Vec2,
  Wall,
} from "./sceneTypes.js";

export const ROOM_JSON_FORMAT = "studiocad.room/v1" as const;

export type RoomJsonWall = {
  id?: string;
  name?: string;
  start: Vec2;
  end: Vec2;
  thickness?: number;
  height?: number;
};

export type RoomJsonOpening = {
  id?: string;
  kind: OpeningKind;
  /** Target wall id (must match a wall in this document). */
  wallId: string;
  /** Center distance along wall from wall.start (mm). */
  centerTMm?: number;
  widthMm?: number;
  heightMm?: number;
  /** Sill / off-floor height (mm). */
  sillMm?: number;
  depthMm?: number;
  name?: string;
  sku?: string;
  swing?: "left" | "right";
};

export type RoomJsonDimensions = {
  /** Overall AABB width (mm) — informational; walls are authoritative. */
  widthMm?: number;
  /** Overall AABB depth (mm). */
  depthMm?: number;
  /** Room clear height (mm). */
  heightMm?: number;
};

/**
 * Portable room definition (walls + openings + dims).
 * Articles / finishes / install symbols are intentionally omitted.
 */
export type RoomDefinition = {
  format: typeof ROOM_JSON_FORMAT;
  projectName?: string;
  roomName?: string;
  roomHeightMm?: number;
  walls: RoomJsonWall[];
  openings?: RoomJsonOpening[];
  dimensions?: RoomJsonDimensions;
  /** Free-form note for contractors / honesty banner. */
  note?: string;
};

export type RoomJsonParseResult =
  | { ok: true; definition: RoomDefinition }
  | { ok: false; error: string };

export type ApplyRoomMode = "replace" | "merge";

export type ApplyRoomResult = {
  walls: number;
  openings: number;
  roomHeightMm: number;
  mode: ApplyRoomMode;
};

function isVec2(v: unknown): v is Vec2 {
  return (
    typeof v === "object" &&
    v != null &&
    typeof (v as Vec2).x === "number" &&
    Number.isFinite((v as Vec2).x) &&
    typeof (v as Vec2).y === "number" &&
    Number.isFinite((v as Vec2).y)
  );
}

function stampId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function wallLen(w: { start: Vec2; end: Vec2 }): number {
  return Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
}

function roomAabb(walls: Array<{ start: Vec2; end: Vec2 }>): {
  widthMm: number;
  depthMm: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of walls) {
    minX = Math.min(minX, w.start.x, w.end.x);
    minY = Math.min(minY, w.start.y, w.end.y);
    maxX = Math.max(maxX, w.start.x, w.end.x);
    maxY = Math.max(maxY, w.start.y, w.end.y);
  }
  if (!Number.isFinite(minX)) return { widthMm: 0, depthMm: 0 };
  return {
    widthMm: Math.round(maxX - minX),
    depthMm: Math.round(maxY - minY),
  };
}

/** Serialize active CadScene walls + openings into room JSON. */
export function sceneToRoomDefinition(scene: CadScene): RoomDefinition {
  const walls: RoomJsonWall[] = scene.walls.map((w) => ({
    id: w.id,
    name: w.name,
    start: { x: w.start.x, y: w.start.y },
    end: { x: w.end.x, y: w.end.y },
    thickness: w.thickness,
    height: w.height,
  }));
  const openings: RoomJsonOpening[] = [];
  for (const o of scene.objects) {
    if (!isOpeningKind(o.kind) || !o.wallId) continue;
    const wall = scene.walls.find((w) => w.id === o.wallId);
    if (!wall) continue;
    const { ux, uy } = (() => {
      const len = wallLen(wall);
      if (len < 1e-6) return { ux: 1, uy: 0 };
      return {
        ux: (wall.end.x - wall.start.x) / len,
        uy: (wall.end.y - wall.start.y) / len,
      };
    })();
    const cx = o.x + o.width / 2;
    const cy = o.y + o.depth / 2;
    const centerTMm = (cx - wall.start.x) * ux + (cy - wall.start.y) * uy;
    openings.push({
      id: o.id,
      kind: o.kind,
      wallId: o.wallId,
      centerTMm: Math.round(centerTMm),
      widthMm: Math.round(o.width),
      heightMm: Math.round(o.height),
      sillMm: Math.round(o.z),
      depthMm: Math.round(o.depth),
      name: o.name,
      sku: o.sku,
      ...(o.swing ? { swing: o.swing } : {}),
    });
  }
  const aabb = roomAabb(walls);
  return {
    format: ROOM_JSON_FORMAT,
    projectName: scene.projectName,
    roomName: scene.roomName,
    roomHeightMm: scene.roomHeightMm,
    walls,
    openings,
    dimensions: {
      ...aabb,
      heightMm: scene.roomHeightMm,
    },
    note: "StudioCAD room lite — walls/openings/dims only; not full BIM / CadScene",
  };
}

export function roomDefinitionToJson(def: RoomDefinition): string {
  return `${JSON.stringify(def, null, 2)}\n`;
}

/** Parse and validate a StudioCAD room JSON document. */
export function parseRoomJson(raw: unknown): RoomJsonParseResult {
  let data: unknown = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, error: "Invalid JSON" };
    }
  }
  if (typeof data !== "object" || data == null || Array.isArray(data)) {
    return { ok: false, error: "Room JSON must be an object" };
  }
  const obj = data as Record<string, unknown>;

  // Accept full CadScene-ish docs that embed walls (common accidental pick).
  const format =
    typeof obj.format === "string"
      ? obj.format
      : obj.walls && Array.isArray(obj.walls)
        ? ROOM_JSON_FORMAT
        : null;
  if (format !== ROOM_JSON_FORMAT && format !== "studiocad.room/v1") {
    // Still allow bare { walls, openings } without format for contractor dumps.
    if (!Array.isArray(obj.walls)) {
      return {
        ok: false,
        error: `Expected format "${ROOM_JSON_FORMAT}" or a walls[] array`,
      };
    }
  }

  const wallsIn = obj.walls;
  if (!Array.isArray(wallsIn) || wallsIn.length === 0) {
    return { ok: false, error: "walls[] is required and must be non-empty" };
  }

  const walls: RoomJsonWall[] = [];
  for (let i = 0; i < wallsIn.length; i++) {
    const w = wallsIn[i];
    if (typeof w !== "object" || w == null) {
      return { ok: false, error: `walls[${i}] is not an object` };
    }
    const rec = w as Record<string, unknown>;
    if (!isVec2(rec.start) || !isVec2(rec.end)) {
      return { ok: false, error: `walls[${i}] needs numeric start/end {x,y}` };
    }
    if (wallLen({ start: rec.start, end: rec.end }) < 1) {
      return { ok: false, error: `walls[${i}] is degenerate (zero length)` };
    }
    walls.push({
      id: typeof rec.id === "string" ? rec.id : undefined,
      name: typeof rec.name === "string" ? rec.name : undefined,
      start: { x: rec.start.x, y: rec.start.y },
      end: { x: rec.end.x, y: rec.end.y },
      thickness:
        typeof rec.thickness === "number" && Number.isFinite(rec.thickness)
          ? rec.thickness
          : undefined,
      height:
        typeof rec.height === "number" && Number.isFinite(rec.height)
          ? rec.height
          : undefined,
    });
  }

  const openings: RoomJsonOpening[] = [];
  const openingsIn = obj.openings;
  if (openingsIn != null) {
    if (!Array.isArray(openingsIn)) {
      return { ok: false, error: "openings must be an array when present" };
    }
    for (let i = 0; i < openingsIn.length; i++) {
      const o = openingsIn[i];
      if (typeof o !== "object" || o == null) {
        return { ok: false, error: `openings[${i}] is not an object` };
      }
      const rec = o as Record<string, unknown>;
      const kind = rec.kind;
      if (kind !== "door" && kind !== "window" && kind !== "niche") {
        return {
          ok: false,
          error: `openings[${i}].kind must be door|window|niche`,
        };
      }
      if (typeof rec.wallId !== "string" || !rec.wallId) {
        return { ok: false, error: `openings[${i}].wallId is required` };
      }
      openings.push({
        id: typeof rec.id === "string" ? rec.id : undefined,
        kind,
        wallId: rec.wallId,
        centerTMm:
          typeof rec.centerTMm === "number" ? rec.centerTMm : undefined,
        widthMm: typeof rec.widthMm === "number" ? rec.widthMm : undefined,
        heightMm: typeof rec.heightMm === "number" ? rec.heightMm : undefined,
        sillMm: typeof rec.sillMm === "number" ? rec.sillMm : undefined,
        depthMm: typeof rec.depthMm === "number" ? rec.depthMm : undefined,
        name: typeof rec.name === "string" ? rec.name : undefined,
        sku: typeof rec.sku === "string" ? rec.sku : undefined,
        swing:
          rec.swing === "left" || rec.swing === "right" ? rec.swing : undefined,
      });
    }
  }

  let dimensions: RoomJsonDimensions | undefined;
  if (obj.dimensions && typeof obj.dimensions === "object") {
    const d = obj.dimensions as Record<string, unknown>;
    dimensions = {
      widthMm: typeof d.widthMm === "number" ? d.widthMm : undefined,
      depthMm: typeof d.depthMm === "number" ? d.depthMm : undefined,
      heightMm: typeof d.heightMm === "number" ? d.heightMm : undefined,
    };
  }

  const roomHeightMm =
    typeof obj.roomHeightMm === "number" && Number.isFinite(obj.roomHeightMm)
      ? obj.roomHeightMm
      : dimensions?.heightMm;

  const definition: RoomDefinition = {
    format: ROOM_JSON_FORMAT,
    projectName:
      typeof obj.projectName === "string" ? obj.projectName : undefined,
    roomName: typeof obj.roomName === "string" ? obj.roomName : undefined,
    roomHeightMm,
    walls,
    openings,
    dimensions,
    note: typeof obj.note === "string" ? obj.note : undefined,
  };
  return { ok: true, definition };
}

export async function parseRoomJsonFile(file: File): Promise<RoomJsonParseResult> {
  const text = await file.text();
  return parseRoomJson(text);
}

/**
 * Apply a room definition onto a CadScene (pure).
 * replace — swap walls; drop existing openings; place imported openings.
 * merge — append walls (id-remapped) + openings; keep existing geometry.
 */
export function applyRoomDefinitionToScene(
  scene: CadScene,
  def: RoomDefinition,
  mode: ApplyRoomMode = "replace",
): { scene: CadScene; result: ApplyRoomResult } {
  const roomHeight =
    def.roomHeightMm && def.roomHeightMm > 0
      ? def.roomHeightMm
      : scene.roomHeightMm;

  const idMap = new Map<string, string>();
  const builtWalls: Wall[] = def.walls.map((w, i) => {
    const id =
      mode === "merge"
        ? stampId("wall")
        : w.id && w.id.trim()
          ? w.id
          : stampId("wall");
    if (w.id) idMap.set(w.id, id);
    return {
      id,
      name: w.name ?? `Wall ${i + 1}`,
      start: { x: w.start.x, y: w.start.y },
      end: { x: w.end.x, y: w.end.y },
      thickness: w.thickness && w.thickness > 0 ? w.thickness : 100,
      height: w.height && w.height > 0 ? w.height : roomHeight,
    };
  });

  const openingObjects: SceneObject[] = [];
  for (const op of def.openings ?? []) {
    const mappedWallId = idMap.get(op.wallId) ?? op.wallId;
    const wall = builtWalls.find((w) => w.id === mappedWallId);
    if (!wall) continue;
    openingObjects.push(
      buildOpeningOnWall(wall, op.kind, {
        id: mode === "merge" ? stampId(op.kind) : op.id,
        centerT: op.centerTMm,
        width: op.widthMm,
        height: op.heightMm,
        depth: op.depthMm,
        z: op.sillMm,
        swing: op.swing,
        name: op.name,
        sku: op.sku,
      }),
    );
  }

  let walls: Wall[];
  let objects: SceneObject[];

  if (mode === "replace") {
    walls = builtWalls;
    const keepFurniture = scene.objects.filter((o) => !isOpeningKind(o.kind));
    // Drop wallId refs that no longer exist.
    const wallIds = new Set(walls.map((w) => w.id));
    objects = [
      ...keepFurniture.map((o) =>
        o.wallId && !wallIds.has(o.wallId) ? { ...o, wallId: null } : o,
      ),
      ...openingObjects,
    ];
  } else {
    walls = [...scene.walls, ...builtWalls];
    objects = [...scene.objects, ...openingObjects];
  }

  const activeWallId = walls[0]?.id ?? null;
  const next: CadScene = {
    ...scene,
    projectName: def.projectName?.trim() || scene.projectName,
    roomName: def.roomName?.trim() || scene.roomName,
    roomHeightMm: roomHeight,
    walls,
    objects,
    activeWallId,
    selectedId: null,
    selectedIds: [],
    cursor: {
      ...scene.cursor,
      wallId: activeWallId,
      nextObjectId: null,
    },
  };

  return {
    scene: next,
    result: {
      walls: builtWalls.length,
      openings: openingObjects.length,
      roomHeightMm: roomHeight,
      mode,
    },
  };
}
