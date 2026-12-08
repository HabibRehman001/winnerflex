/**
 * Named kitchen room templates for CadShell (Wave 10).
 *
 * Starter layouts (galley / L / U / island) with rectangular walls + sample
 * cabinets. Apply replaces the *active* space only — parked multi-space
 * snapshots, spaceOrder, and project-level fields stay intact.
 */

import {
  defaultArticleHandle,
  defaultDoorFront,
} from "./articleOptions.js";
import {
  applySpaceToScene,
  ensureSpaceBookkeeping,
} from "./cadSpaces.js";
import { DEFAULT_PLINTH_HEIGHT_MM } from "./covering.js";
import { createDefaultRoomFinishes } from "./finishes.js";
import { createDefaultSlopingCeiling } from "./slopingCeiling.js";
import {
  createDefaultPositionNumbers,
  type CadScene,
  type CadSpaceSnapshot,
  type SceneObject,
  type Wall,
} from "./sceneTypes.js";

export type RoomTemplateId = "galley" | "l-shape" | "u-shape" | "island";

export type RoomTemplateInfo = {
  id: RoomTemplateId;
  name: string;
  /** Short plan description for menus / toasts. */
  description: string;
};

export const ROOM_TEMPLATES: readonly RoomTemplateInfo[] = [
  {
    id: "galley",
    name: "Galley",
    description: "Parallel runs on opposite walls",
  },
  {
    id: "l-shape",
    name: "L-shape",
    description: "Two adjacent wall runs + corner",
  },
  {
    id: "u-shape",
    name: "U-shape",
    description: "Three-sided wall run",
  },
  {
    id: "island",
    name: "Island",
    description: "Wall run plus freestanding island",
  },
] as const;

export const ROOM_TEMPLATE_HONESTY =
  "Starter room templates — local CadShell layouts, not manufacturer space library / BIM storeys.";

const WALL_T = 100;
const BASE_TOP = 720;
const ISLAND_TOP = 900;
const CAB_DEPTH = 560;
const WALL_CAB_DEPTH = 320;

export function listRoomTemplates(): readonly RoomTemplateInfo[] {
  return ROOM_TEMPLATES;
}

export function getRoomTemplate(
  id: string,
): RoomTemplateInfo | undefined {
  return ROOM_TEMPLATES.find((t) => t.id === id);
}

function rectWalls(
  spaceId: string,
  roomW: number,
  roomD: number,
  wallH: number,
): Wall[] {
  const p = `${spaceId}-wall`;
  return [
    {
      id: `${p}-south`,
      name: "Wall 1 (South)",
      start: { x: 0, y: 0 },
      end: { x: roomW, y: 0 },
      thickness: WALL_T,
      height: wallH,
    },
    {
      id: `${p}-east`,
      name: "Wall 2 (East)",
      start: { x: roomW, y: 0 },
      end: { x: roomW, y: roomD },
      thickness: WALL_T,
      height: wallH,
    },
    {
      id: `${p}-north`,
      name: "Wall 3 (North)",
      start: { x: roomW, y: roomD },
      end: { x: 0, y: roomD },
      thickness: WALL_T,
      height: wallH,
    },
    {
      id: `${p}-west`,
      name: "Wall 4 (West)",
      start: { x: 0, y: roomD },
      end: { x: 0, y: 0 },
      thickness: WALL_T,
      height: wallH,
    },
  ];
}

function baseCab(opts: {
  id: string;
  name: string;
  sku: string;
  description: string;
  wallId: string | null;
  x: number;
  y: number;
  width: number;
  depth?: number;
  height?: number;
  rotYDeg?: number;
  color?: string;
  kind?: "cabinet" | "island";
  z?: number;
}): SceneObject {
  const plinthH = DEFAULT_PLINTH_HEIGHT_MM;
  return {
    id: opts.id,
    kind: opts.kind ?? "cabinet",
    name: opts.name,
    sku: opts.sku,
    description: opts.description,
    wallId: opts.wallId,
    x: opts.x,
    y: opts.y,
    z: opts.z ?? plinthH,
    width: opts.width,
    depth: opts.depth ?? CAB_DEPTH,
    height: opts.height ?? BASE_TOP - plinthH,
    rotYDeg: opts.rotYDeg ?? 0,
    color: opts.color ?? "#d8dde3",
    handle: defaultArticleHandle({ style: "bar", position: "right" }),
    doorFront: defaultDoorFront({ typeId: "slab", finishId: "WHT" }),
  };
}

function wallCab(opts: {
  id: string;
  wallId: string;
  x: number;
  y: number;
  width: number;
  rotYDeg?: number;
}): SceneObject {
  return {
    id: opts.id,
    kind: "cabinet",
    name: "Wall cabinet",
    sku: `WC${opts.width}`,
    description: `Wall unit ${opts.width}`,
    wallId: opts.wallId,
    x: opts.x,
    y: opts.y,
    z: 1400,
    width: opts.width,
    depth: WALL_CAB_DEPTH,
    height: 720,
    rotYDeg: opts.rotYDeg ?? 0,
    color: "#e2e6eb",
    handle: defaultArticleHandle({ style: "bar", position: "bottom" }),
    doorFront: defaultDoorFront({ typeId: "slab", finishId: "WHT" }),
  };
}

function emptySpaceFields(
  id: string,
  name: string,
  walls: Wall[],
  objects: SceneObject[],
  roomHeightMm: number,
): CadSpaceSnapshot {
  const south = walls.find((w) => w.id.endsWith("-south")) ?? walls[0]!;
  return {
    id,
    name,
    walls,
    objects,
    annotations: [],
    installSymbols: [],
    pipeRuns: [],
    installReferencePoints: [],
    installDimAnnotations: [],
    roomFinishes: createDefaultRoomFinishes(),
    tileAreas: [],
    wallFeatures: [],
    slopingCeiling: createDefaultSlopingCeiling(
      walls.find((w) => w.id.endsWith("-north"))?.id ?? null,
    ),
    ceilingHeightZones: [],
    sectionPlanes: [],
    activeSectionId: null,
    positionNumbers: createDefaultPositionNumbers(),
    roomHeightMm,
    selectedId: objects[0]?.id ?? null,
    selectedIds: objects[0] ? [objects[0].id] : [],
    activeWallId: south.id,
  };
}

function buildGalley(spaceId: string, wallH: number): CadSpaceSnapshot {
  const roomW = 4200;
  const roomD = 2400;
  const walls = rectWalls(spaceId, roomW, roomD, wallH);
  const north = walls[2]!.id;
  const south = walls[0]!.id;
  const objects: SceneObject[] = [
    baseCab({
      id: `${spaceId}-cab-n1`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: north,
      x: 400,
      y: roomD - CAB_DEPTH - 20,
      width: 600,
    }),
    baseCab({
      id: `${spaceId}-cab-n2`,
      name: "Sink base",
      sku: "SK1000",
      description: "Sink unit 1000",
      wallId: north,
      x: 1000,
      y: roomD - CAB_DEPTH - 20,
      width: 1000,
      color: "#cfd6de",
    }),
    baseCab({
      id: `${spaceId}-cab-n3`,
      name: "Base cabinet",
      sku: "BO800",
      description: "Base unit 800",
      wallId: north,
      x: 2000,
      y: roomD - CAB_DEPTH - 20,
      width: 800,
    }),
    baseCab({
      id: `${spaceId}-cab-s1`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: south,
      x: 600,
      y: 20,
      width: 600,
      rotYDeg: 180,
    }),
    baseCab({
      id: `${spaceId}-cab-s2`,
      name: "Base cabinet",
      sku: "BO800",
      description: "Base unit 800",
      wallId: south,
      x: 1200,
      y: 20,
      width: 800,
      rotYDeg: 180,
    }),
    baseCab({
      id: `${spaceId}-cab-s3`,
      name: "Tall pantry",
      sku: "TL600",
      description: "Tall unit 600",
      wallId: south,
      x: 2000,
      y: 20,
      width: 600,
      height: 2100,
      z: 0,
      rotYDeg: 180,
      color: "#c8ced6",
    }),
    wallCab({
      id: `${spaceId}-wcab-n1`,
      wallId: north,
      x: 400,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 600,
    }),
    wallCab({
      id: `${spaceId}-wcab-n2`,
      wallId: north,
      x: 1000,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 1000,
    }),
  ];
  return emptySpaceFields(spaceId, "Galley", walls, objects, wallH);
}

function buildLShape(spaceId: string, wallH: number): CadSpaceSnapshot {
  const roomW = 4000;
  const roomD = 3600;
  const walls = rectWalls(spaceId, roomW, roomD, wallH);
  const north = walls[2]!.id;
  const east = walls[1]!.id;
  const objects: SceneObject[] = [
    baseCab({
      id: `${spaceId}-cab-n1`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: north,
      x: 200,
      y: roomD - CAB_DEPTH - 20,
      width: 600,
    }),
    baseCab({
      id: `${spaceId}-cab-n2`,
      name: "Base cabinet",
      sku: "BO800",
      description: "Base unit 800",
      wallId: north,
      x: 800,
      y: roomD - CAB_DEPTH - 20,
      width: 800,
    }),
    baseCab({
      id: `${spaceId}-cab-n3`,
      name: "Sink base",
      sku: "SK1000",
      description: "Sink unit 1000",
      wallId: north,
      x: 1600,
      y: roomD - CAB_DEPTH - 20,
      width: 1000,
      color: "#cfd6de",
    }),
    // Corner placeholder at NE (L footprint cue — outer 900×900 with 600 mm legs).
    {
      ...baseCab({
        id: `${spaceId}-cab-corner`,
        name: "Corner base",
        sku: "CR900",
        description: "Corner unit",
        wallId: east,
        x: roomW - 900,
        y: roomD - 900,
        width: 900,
        depth: 900,
        color: "#d2d8e0",
      }),
      outline: [
        { x: roomW - 900, y: roomD - 900 },
        { x: roomW, y: roomD - 900 },
        { x: roomW, y: roomD - 900 + 600 },
        { x: roomW - 900 + 600, y: roomD - 900 + 600 },
        { x: roomW - 900 + 600, y: roomD },
        { x: roomW - 900, y: roomD },
      ],
    },
    baseCab({
      id: `${spaceId}-cab-e1`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: east,
      x: roomW - CAB_DEPTH - 20,
      y: 1600,
      width: CAB_DEPTH,
      depth: 600,
      rotYDeg: 90,
    }),
    baseCab({
      id: `${spaceId}-cab-e2`,
      name: "Base cabinet",
      sku: "BO800",
      description: "Base unit 800",
      wallId: east,
      x: roomW - CAB_DEPTH - 20,
      y: 800,
      width: CAB_DEPTH,
      depth: 800,
      rotYDeg: 90,
    }),
    wallCab({
      id: `${spaceId}-wcab-n1`,
      wallId: north,
      x: 200,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 600,
    }),
    wallCab({
      id: `${spaceId}-wcab-n2`,
      wallId: north,
      x: 800,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 800,
    }),
  ];
  return emptySpaceFields(spaceId, "L-shape", walls, objects, wallH);
}

function buildUShape(spaceId: string, wallH: number): CadSpaceSnapshot {
  const roomW = 4200;
  const roomD = 3400;
  const walls = rectWalls(spaceId, roomW, roomD, wallH);
  const north = walls[2]!.id;
  const east = walls[1]!.id;
  const west = walls[3]!.id;
  const objects: SceneObject[] = [
    baseCab({
      id: `${spaceId}-cab-w1`,
      name: "Tall pantry",
      sku: "TL600",
      description: "Tall unit 600",
      wallId: west,
      x: 20,
      y: roomD - 620,
      width: CAB_DEPTH,
      depth: 600,
      height: 2100,
      z: 0,
      rotYDeg: 270,
      color: "#c8ced6",
    }),
    baseCab({
      id: `${spaceId}-cab-w2`,
      name: "Base cabinet",
      sku: "BO800",
      description: "Base unit 800",
      wallId: west,
      x: 20,
      y: roomD - 1420,
      width: CAB_DEPTH,
      depth: 800,
      rotYDeg: 270,
    }),
    baseCab({
      id: `${spaceId}-cab-n1`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: north,
      x: 700,
      y: roomD - CAB_DEPTH - 20,
      width: 600,
    }),
    baseCab({
      id: `${spaceId}-cab-n2`,
      name: "Sink base",
      sku: "SK1200",
      description: "Sink unit 1200",
      wallId: north,
      x: 1300,
      y: roomD - CAB_DEPTH - 20,
      width: 1200,
      color: "#cfd6de",
    }),
    baseCab({
      id: `${spaceId}-cab-n3`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: north,
      x: 2500,
      y: roomD - CAB_DEPTH - 20,
      width: 600,
    }),
    baseCab({
      id: `${spaceId}-cab-e1`,
      name: "Base cabinet",
      sku: "BO800",
      description: "Base unit 800",
      wallId: east,
      x: roomW - CAB_DEPTH - 20,
      y: roomD - 1420,
      width: CAB_DEPTH,
      depth: 800,
      rotYDeg: 90,
    }),
    baseCab({
      id: `${spaceId}-cab-e2`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: east,
      x: roomW - CAB_DEPTH - 20,
      y: roomD - 2020,
      width: CAB_DEPTH,
      depth: 600,
      rotYDeg: 90,
    }),
    wallCab({
      id: `${spaceId}-wcab-n1`,
      wallId: north,
      x: 700,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 600,
    }),
    wallCab({
      id: `${spaceId}-wcab-n2`,
      wallId: north,
      x: 1300,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 1200,
    }),
  ];
  return emptySpaceFields(spaceId, "U-shape", walls, objects, wallH);
}

function buildIsland(spaceId: string, wallH: number): CadSpaceSnapshot {
  const roomW = 4200;
  const roomD = 3600;
  const walls = rectWalls(spaceId, roomW, roomD, wallH);
  const north = walls[2]!.id;
  const plinthH = DEFAULT_PLINTH_HEIGHT_MM;
  const objects: SceneObject[] = [
    baseCab({
      id: `${spaceId}-cab-n1`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: north,
      x: 400,
      y: roomD - CAB_DEPTH - 20,
      width: 600,
    }),
    baseCab({
      id: `${spaceId}-cab-n2`,
      name: "Base cabinet",
      sku: "BO800",
      description: "Base unit 800",
      wallId: north,
      x: 1000,
      y: roomD - CAB_DEPTH - 20,
      width: 800,
    }),
    baseCab({
      id: `${spaceId}-cab-n3`,
      name: "Sink base",
      sku: "SK1000",
      description: "Sink unit 1000",
      wallId: north,
      x: 1800,
      y: roomD - CAB_DEPTH - 20,
      width: 1000,
      color: "#cfd6de",
    }),
    baseCab({
      id: `${spaceId}-cab-n4`,
      name: "Base cabinet",
      sku: "BO600",
      description: "Base unit 600",
      wallId: north,
      x: 2800,
      y: roomD - CAB_DEPTH - 20,
      width: 600,
    }),
    wallCab({
      id: `${spaceId}-wcab-n1`,
      wallId: north,
      x: 400,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 600,
    }),
    wallCab({
      id: `${spaceId}-wcab-n2`,
      wallId: north,
      x: 1000,
      y: roomD - WALL_CAB_DEPTH - 20,
      width: 800,
    }),
    {
      id: `${spaceId}-island`,
      kind: "island",
      name: "Kitchen island",
      sku: "IS1800",
      description: "Island 1800×900",
      wallId: null,
      x: 1200,
      y: 1100,
      z: plinthH,
      width: 1800,
      depth: 900,
      height: ISLAND_TOP - plinthH,
      rotYDeg: 0,
      color: "#c4a574",
      handle: defaultArticleHandle({
        style: "knob",
        position: "bottom",
        offsetMm: 50,
      }),
      doorFront: defaultDoorFront({ typeId: "laminate", finishId: "LAM-OAK" }),
      veneer: true,
      finishId: "LAM-OAK",
    },
  ];
  return emptySpaceFields(spaceId, "Island kitchen", walls, objects, wallH);
}

/** Build a space snapshot for a named template (unique ids scoped to spaceId). */
export function buildRoomTemplateSnapshot(
  templateId: RoomTemplateId,
  spaceId: string,
  opts?: { roomHeightMm?: number },
): CadSpaceSnapshot {
  const wallH =
    typeof opts?.roomHeightMm === "number" && opts.roomHeightMm > 0
      ? opts.roomHeightMm
      : 2500;
  switch (templateId) {
    case "galley":
      return buildGalley(spaceId, wallH);
    case "l-shape":
      return buildLShape(spaceId, wallH);
    case "u-shape":
      return buildUShape(spaceId, wallH);
    case "island":
      return buildIsland(spaceId, wallH);
    default: {
      const _exhaustive: never = templateId;
      return _exhaustive;
    }
  }
}

/**
 * Replace active-space geometry with a starter template.
 * Preserves parked spaces, spaceOrder, activeSpaceId, and project-level fields.
 */
export function applyRoomTemplateToScene(
  scene: CadScene,
  templateId: RoomTemplateId,
): CadScene | null {
  const info = getRoomTemplate(templateId);
  if (!info) return null;
  const base = ensureSpaceBookkeeping(scene);
  const activeId = base.activeSpaceId!;
  const snap = buildRoomTemplateSnapshot(templateId, activeId, {
    roomHeightMm: base.roomHeightMm,
  });
  return applySpaceToScene(base, snap);
}
