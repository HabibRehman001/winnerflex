/**
 * Install / electrical / plumbing symbol helpers (plan + elevation).
 * Wave 5: floor/ceiling mounts + pipe/run polylines.
 * Wave 6 · W6-H: reference / datum points + fitting-plan lite dims.
 */

import type {
  CadScene,
  InstallDimAnnotation,
  InstallMount,
  InstallReferencePoint,
  InstallSymbol,
  InstallSymbolKind,
  PipeMediaType,
  PipeRoute,
  PipeRun,
  SceneObject,
  Vec2,
  Wall,
} from "./sceneTypes.js";
import {
  INSTALL_DEFAULT_CODE,
  INSTALL_DEFAULT_HEIGHT_MM,
  INSTALL_DEFAULT_MOUNT,
  INSTALL_KIND_LABELS,
  PIPE_DEFAULT_CODE,
  PIPE_DEFAULT_DIAMETER_MM,
  PIPE_MEDIA_LABELS,
} from "./sceneTypes.js";
import {
  applyInstallDimStyleOffset,
  resolveActiveInstallDimStyle,
  type InstallDimStyle,
} from "./installDimStyles.js";

/** Snap to wall if within this distance (mm). */
export const INSTALL_WALL_SNAP_MM = 350;

/** Default offset from wall face into room (mm). */
export const INSTALL_FACE_OFFSET_MM = 60;

/** Snap pipe vertices to nearby install symbols (mm). */
export const PIPE_SYMBOL_SNAP_MM = 120;

export type WallProjection = {
  wall: Wall;
  /** Distance along wall from start (mm). */
  t: number;
  /** Signed perpendicular distance from wall line (mm); room side depends on wall winding. */
  perp: number;
  /** Closest point on the infinite wall line. */
  onLine: Vec2;
};

export function wallLength(w: Wall): number {
  return Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
}

export function projectPointToWall(wall: Wall, p: Vec2): WallProjection {
  const len = wallLength(wall);
  if (len < 1e-6) {
    return {
      wall,
      t: 0,
      perp: 0,
      onLine: { x: wall.start.x, y: wall.start.y },
    };
  }
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  const dx = p.x - wall.start.x;
  const dy = p.y - wall.start.y;
  const t = dx * ux + dy * uy;
  const onLine = {
    x: wall.start.x + t * ux,
    y: wall.start.y + t * uy,
  };
  const nx = -uy;
  const ny = ux;
  const perp = (p.x - wall.start.x) * nx + (p.y - wall.start.y) * ny;
  return { wall, t, perp, onLine };
}

export function nearestWallProjection(
  walls: Wall[],
  p: Vec2,
  maxDist = INSTALL_WALL_SNAP_MM,
): WallProjection | null {
  let best: WallProjection | null = null;
  let bestDist = maxDist;
  for (const wall of walls) {
    const proj = projectPointToWall(wall, p);
    const len = wallLength(wall);
    // Clamp t to segment for distance, but keep raw t for offset storage.
    const tClamped = Math.min(Math.max(proj.t, 0), len);
    const ux = len > 1e-6 ? (wall.end.x - wall.start.x) / len : 1;
    const uy = len > 1e-6 ? (wall.end.y - wall.start.y) / len : 0;
    const cx = wall.start.x + tClamped * ux;
    const cy = wall.start.y + tClamped * uy;
    const dist = Math.hypot(p.x - cx, p.y - cy);
    if (dist <= bestDist) {
      bestDist = dist;
      best = {
        ...proj,
        t: tClamped,
        onLine: { x: cx, y: cy },
        perp: proj.perp,
      };
    }
  }
  return best;
}

/** Point along wall at offset t with face offset into the room (positive perp side). */
export function pointAlongWall(
  wall: Wall,
  t: number,
  faceOffsetMm: number,
): Vec2 {
  const len = wallLength(wall);
  const ux = len > 1e-6 ? (wall.end.x - wall.start.x) / len : 1;
  const uy = len > 1e-6 ? (wall.end.y - wall.start.y) / len : 0;
  const nx = -uy;
  const ny = ux;
  // Prefer the inward (+perp for CCW rooms). Use absolute face offset on +n.
  return {
    x: wall.start.x + t * ux + faceOffsetMm * nx,
    y: wall.start.y + t * uy + faceOffsetMm * ny,
  };
}

export function installMountForKind(kind: InstallSymbolKind): InstallMount {
  return INSTALL_DEFAULT_MOUNT[kind];
}

export function resolveInstallMount(sym: InstallSymbol): InstallMount {
  if (sym.mount === "wall" || sym.mount === "floor" || sym.mount === "ceiling") {
    return sym.mount;
  }
  // Legacy drain with wall attach → wall; otherwise kind default.
  if (sym.kind === "drain" && sym.wallId) return "wall";
  return installMountForKind(sym.kind);
}

export function isFloorCeilingInstallKind(kind: InstallSymbolKind): boolean {
  const m = installMountForKind(kind);
  return m === "floor" || m === "ceiling";
}

export function shouldSnapInstallToWall(
  kind: InstallSymbolKind,
  mount?: InstallMount,
): boolean {
  const m = mount ?? installMountForKind(kind);
  return m === "wall";
}

export function resolveInstallWorldPos(
  sym: InstallSymbol,
  walls: Wall[],
): Vec2 {
  if (sym.wallId) {
    const wall = walls.find((w) => w.id === sym.wallId);
    if (wall && typeof sym.wallOffsetMm === "number") {
      return pointAlongWall(
        wall,
        sym.wallOffsetMm,
        sym.faceOffsetMm ?? INSTALL_FACE_OFFSET_MM,
      );
    }
  }
  return { x: sym.x, y: sym.y };
}

export type PlaceInstallInput = {
  kind: InstallSymbolKind;
  x: number;
  y: number;
  heightMm?: number;
  mount?: InstallMount;
  wallId?: string | null;
  wallOffsetMm?: number;
  faceOffsetMm?: number;
  walls: Wall[];
  snapToWall?: boolean;
  roomHeightMm?: number;
};

export function buildInstallSymbol(
  input: PlaceInstallInput,
  id: string,
): InstallSymbol {
  const label = INSTALL_KIND_LABELS[input.kind];
  const mount = input.mount ?? installMountForKind(input.kind);
  let x = input.x;
  let y = input.y;
  let wallId = input.wallId ?? null;
  let wallOffsetMm = input.wallOffsetMm;
  let faceOffsetMm = input.faceOffsetMm;

  const snap =
    input.snapToWall !== undefined
      ? input.snapToWall
      : shouldSnapInstallToWall(input.kind, mount);

  if (snap && !wallId) {
    const near = nearestWallProjection(input.walls, { x, y });
    if (near) {
      wallId = near.wall.id;
      wallOffsetMm = Math.round(near.t);
      // Keep symbol on the side of the click (sign of perp), min face offset.
      const signed =
        near.perp >= 0
          ? Math.max(INSTALL_FACE_OFFSET_MM, Math.round(Math.abs(near.perp)))
          : -Math.max(INSTALL_FACE_OFFSET_MM, Math.round(Math.abs(near.perp)));
      faceOffsetMm = signed;
      const pos = pointAlongWall(near.wall, wallOffsetMm, faceOffsetMm);
      x = Math.round(pos.x);
      y = Math.round(pos.y);
    }
  } else if (wallId && typeof wallOffsetMm === "number") {
    const wall = input.walls.find((w) => w.id === wallId);
    if (wall) {
      const fo = faceOffsetMm ?? INSTALL_FACE_OFFSET_MM;
      const pos = pointAlongWall(wall, wallOffsetMm, fo);
      x = Math.round(pos.x);
      y = Math.round(pos.y);
      faceOffsetMm = fo;
    }
  } else if (mount !== "wall") {
    // Floor / ceiling freestanding — clear wall attach.
    wallId = null;
    wallOffsetMm = undefined;
    faceOffsetMm = undefined;
  }

  let heightMm =
    input.heightMm ?? INSTALL_DEFAULT_HEIGHT_MM[input.kind];
  if (input.heightMm == null && mount === "ceiling" && input.roomHeightMm) {
    heightMm = Math.max(0, Math.round(input.roomHeightMm - 20));
  }
  if (input.heightMm == null && mount === "floor") {
    heightMm = 0;
  }

  return {
    id,
    kind: input.kind,
    name: label,
    x: Math.round(x),
    y: Math.round(y),
    heightMm: Math.round(heightMm),
    mount,
    wallId,
    wallOffsetMm:
      typeof wallOffsetMm === "number" ? Math.round(wallOffsetMm) : undefined,
    faceOffsetMm:
      typeof faceOffsetMm === "number" ? Math.round(faceOffsetMm) : undefined,
    code: INSTALL_DEFAULT_CODE[input.kind],
  };
}

/** Short plan/elev glyph letter. */
export function installGlyphLetter(kind: InstallSymbolKind): string {
  switch (kind) {
    case "socket":
      return "Sok";
    case "switch":
      return "Sw";
    case "water":
      return "W";
    case "drain":
      return "Dr";
    case "gas":
      return "G";
    case "floorDrain":
      return "FD";
    case "floorSupply":
      return "FS";
    case "extract":
      return "Ex";
    case "ceilingOutlet":
      return "CO";
    case "ceilingVent":
      return "CV";
    default:
      return "?";
  }
}

/** Plan stroke colour hint for CSS / SVG. */
export function installKindStroke(kind: InstallSymbolKind): string {
  switch (kind) {
    case "socket":
    case "switch":
    case "ceilingOutlet":
      return "#1e5aab";
    case "water":
    case "floorSupply":
      return "#0277bd";
    case "drain":
    case "floorDrain":
      return "#546e7a";
    case "gas":
      return "#ef6c00";
    case "extract":
    case "ceilingVent":
      return "#00897b";
    default:
      return "#1e5aab";
  }
}

export function pipeMediaStroke(media: PipeMediaType): string {
  switch (media) {
    case "water":
      return "#0277bd";
    case "gas":
      return "#ef6c00";
    case "drain":
      return "#546e7a";
    default:
      return "#64748b";
  }
}

export function pipeLengthMm(points: Vec2[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

export function defaultPipeHeightMm(
  route: PipeRoute,
  roomHeightMm: number,
): number {
  if (route === "floor") return 50;
  if (route === "ceiling") return Math.max(0, roomHeightMm - 80);
  return 300;
}

export type BuildPipeRunInput = {
  media: PipeMediaType;
  points: Vec2[];
  diameterMm?: number;
  route?: PipeRoute;
  heightMm?: number;
  roomHeightMm?: number;
  code?: string;
  note?: string;
  fromSymbolId?: string | null;
  toSymbolId?: string | null;
  name?: string;
};

export function buildPipeRun(input: BuildPipeRunInput, id: string): PipeRun {
  const media = input.media;
  const route = input.route ?? "floor";
  const roomH = input.roomHeightMm ?? 2500;
  const points = input.points.map((p) => ({
    x: Math.round(p.x),
    y: Math.round(p.y),
  }));
  return {
    id,
    name: input.name ?? `${PIPE_MEDIA_LABELS[media]} run`,
    media,
    diameterMm: Math.max(
      6,
      Math.round(input.diameterMm ?? PIPE_DEFAULT_DIAMETER_MM[media]),
    ),
    points,
    heightMm: Math.round(
      input.heightMm ?? defaultPipeHeightMm(route, roomH),
    ),
    route,
    code: input.code ?? PIPE_DEFAULT_CODE[media],
    note: input.note,
    fromSymbolId: input.fromSymbolId ?? null,
    toSymbolId: input.toSymbolId ?? null,
  };
}

/** Nearest install symbol within maxDist (mm), or null. */
export function nearestInstallSymbol(
  symbols: InstallSymbol[],
  walls: Wall[],
  p: Vec2,
  maxDist = PIPE_SYMBOL_SNAP_MM,
): InstallSymbol | null {
  let best: InstallSymbol | null = null;
  let bestDist = maxDist;
  for (const s of symbols) {
    const pos = resolveInstallWorldPos(s, walls);
    const d = Math.hypot(p.x - pos.x, p.y - pos.y);
    if (d <= bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/** Snap a draft point to a nearby install symbol world position when close. */
export function snapPointToInstall(
  symbols: InstallSymbol[],
  walls: Wall[],
  p: Vec2,
  maxDist = PIPE_SYMBOL_SNAP_MM,
): { point: Vec2; symbol: InstallSymbol | null } {
  const near = nearestInstallSymbol(symbols, walls, p, maxDist);
  if (!near) return { point: p, symbol: null };
  const pos = resolveInstallWorldPos(near, walls);
  return { point: { x: Math.round(pos.x), y: Math.round(pos.y) }, symbol: near };
}

/** Distance from point to polyline (for hit-testing). */
export function distPointToPolyline(points: Vec2[], p: Vec2): number {
  if (points.length === 0) return Infinity;
  if (points.length === 1) {
    return Math.hypot(p.x - points[0]!.x, p.y - points[0]!.y);
  }
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = 0;
    if (len2 > 1e-6) {
      t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
      t = Math.min(1, Math.max(0, t));
    }
    const cx = a.x + t * dx;
    const cy = a.y + t * dy;
    best = Math.min(best, Math.hypot(p.x - cx, p.y - cy));
  }
  return best;
}

/* ── Reference / datum points + fitting-plan lite (Wave 6 · W6-H) ──────── */

/** Leader from a plan point to nearest wall (or nearest object corner). */
export type InstallLeader = {
  from: Vec2;
  to: Vec2;
  label: string;
  wallId: string | null;
  /** "wall" when snapped to wall face; "object" when nearer a cabinet/etc. */
  target: "wall" | "object";
  objectId?: string | null;
};

function objectFootprintCenter(obj: SceneObject): Vec2 {
  return {
    x: obj.x + obj.width / 2,
    y: obj.y + obj.depth / 2,
  };
}

/** Nearest wall projection or object centre within maxDist. */
export function computeInstallLeader(
  p: Vec2,
  walls: Wall[],
  objects: SceneObject[] = [],
  maxWallDist = 5000,
  maxObjectDist = 800,
): InstallLeader | null {
  const nearWall = nearestWallProjection(walls, p, maxWallDist);
  let bestObject: { obj: SceneObject; dist: number; at: Vec2 } | null = null;
  for (const obj of objects) {
    if (
      obj.kind === "annotation" ||
      obj.kind === "plinth" ||
      obj.kind === "skirting" ||
      obj.kind === "cornice" ||
      obj.kind === "lightPelmet" ||
      obj.kind === "ceilingLight" ||
      obj.kind === "spotLight" ||
      obj.kind === "underCabinetLight" ||
      obj.kind === "plinthLight" ||
      obj.kind === "handleLed" ||
      obj.kind === "vitrineLight" ||
      obj.kind === "underShelfLight"
    ) {
      continue;
    }
    const at = objectFootprintCenter(obj);
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d <= maxObjectDist && (!bestObject || d < bestObject.dist)) {
      bestObject = { obj, dist: d, at };
    }
  }

  const wallDist = nearWall
    ? Math.hypot(p.x - nearWall.onLine.x, p.y - nearWall.onLine.y)
    : Infinity;
  const objDist = bestObject?.dist ?? Infinity;

  // Prefer wall when both exist unless object is clearly closer.
  if (bestObject && objDist + 40 < wallDist) {
    return {
      from: { x: Math.round(p.x), y: Math.round(p.y) },
      to: {
        x: Math.round(bestObject.at.x),
        y: Math.round(bestObject.at.y),
      },
      label: String(Math.round(objDist)),
      wallId: null,
      target: "object",
      objectId: bestObject.obj.id,
    };
  }

  if (!nearWall) return null;
  return {
    from: { x: Math.round(p.x), y: Math.round(p.y) },
    to: {
      x: Math.round(nearWall.onLine.x),
      y: Math.round(nearWall.onLine.y),
    },
    label: String(Math.round(wallDist)),
    wallId: nearWall.wall.id,
    target: "wall",
    objectId: null,
  };
}

export function nextReferencePointName(
  existing: InstallReferencePoint[],
): string {
  const used = new Set(
    existing.map((r) => r.name.trim().toUpperCase()).filter(Boolean),
  );
  for (let i = 1; i < 500; i++) {
    const name = `RP${i}`;
    if (!used.has(name)) return name;
  }
  return `RP${existing.length + 1}`;
}

export function buildInstallReferencePoint(
  input: {
    x: number;
    y: number;
    name?: string;
    code?: string;
    note?: string;
    walls?: Wall[];
    existing?: InstallReferencePoint[];
  },
  id: string,
): InstallReferencePoint {
  const existing = input.existing ?? [];
  const name =
    input.name?.trim() || nextReferencePointName(existing);
  const near = input.walls
    ? nearestWallProjection(input.walls, { x: input.x, y: input.y }, 5000)
    : null;
  return {
    id,
    name,
    x: Math.round(input.x),
    y: Math.round(input.y),
    code: input.code?.trim() || name,
    note: input.note,
    wallId: near?.wall.id ?? null,
  };
}

/**
 * Build fitting-plan lite dim annotations:
 * - each install symbol → nearest wall/object leader
 * - each reference point → nearest wall/object leader
 * - pipe run length labels at mid-segment
 * - wall-chain gaps between symbols sharing a wall
 *
 * Applies active install dim style offset (Wave 13 · W13-C).
 */
export function buildFittingPlanDims(
  scene: CadScene,
  styleOverride?: InstallDimStyle | null,
): InstallDimAnnotation[] {
  const dims: InstallDimAnnotation[] = [];
  const walls = scene.walls ?? [];
  const objects = scene.objects ?? [];
  const style =
    styleOverride ??
    resolveActiveInstallDimStyle(
      scene.activeInstallDimStyleId,
      scene.installDimStyleLibrary,
    );
  let n = 0;
  const nextId = (prefix: string) =>
    `fdim-${prefix}-${Date.now().toString(36)}-${(n++).toString(36)}`;

  const pushDim = (
    partial: Omit<InstallDimAnnotation, "x1" | "y1" | "x2" | "y2"> & {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    },
  ) => {
    const geo = applyInstallDimStyleOffset(partial, style);
    dims.push({ ...partial, ...geo });
  };

  for (const sym of scene.installSymbols ?? []) {
    const pos = resolveInstallWorldPos(sym, walls);
    const leader = computeInstallLeader(pos, walls, objects);
    if (!leader) continue;
    pushDim({
      id: nextId("sym"),
      targetId: sym.id,
      targetKind: "symbol",
      x1: leader.from.x,
      y1: leader.from.y,
      x2: leader.to.x,
      y2: leader.to.y,
      label: `${leader.label}`,
      wallId: leader.wallId,
    });
  }

  for (const ref of scene.installReferencePoints ?? []) {
    const leader = computeInstallLeader(
      { x: ref.x, y: ref.y },
      walls,
      objects,
    );
    if (!leader) continue;
    pushDim({
      id: nextId("ref"),
      targetId: ref.id,
      targetKind: "ref",
      x1: leader.from.x,
      y1: leader.from.y,
      x2: leader.to.x,
      y2: leader.to.y,
      label: `${ref.name} ${leader.label}`,
      wallId: leader.wallId,
    });
  }

  for (const pipe of scene.pipeRuns ?? []) {
    if (!pipe.points || pipe.points.length < 2) continue;
    const len = Math.round(pipeLengthMm(pipe.points));
    const mid = pipe.points[Math.floor(pipe.points.length / 2)]!;
    const a = pipe.points[0]!;
    const b = pipe.points[pipe.points.length - 1]!;
    pushDim({
      id: nextId("pipe"),
      targetId: pipe.id,
      targetKind: "pipe",
      x1: Math.round(a.x),
      y1: Math.round(a.y),
      x2: Math.round(b.x),
      y2: Math.round(b.y),
      label: `L${len}`,
      wallId: null,
    });
    // Midpoint tick so label has a place when ends coincide with symbols.
    if (mid !== a && mid !== b) {
      pushDim({
        id: nextId("pipe-mid"),
        targetId: pipe.id,
        targetKind: "pipe",
        x1: Math.round(mid.x),
        y1: Math.round(mid.y),
        x2: Math.round(mid.x + 1),
        y2: Math.round(mid.y),
        label: `Ø${pipe.diameterMm}`,
        wallId: null,
      });
    }
  }

  // Along-wall chain: sort wall-attached symbols by offset and dim gaps.
  const byWall = new Map<string, Array<{ id: string; t: number; pos: Vec2 }>>();
  for (const sym of scene.installSymbols ?? []) {
    if (!sym.wallId || typeof sym.wallOffsetMm !== "number") continue;
    const wall = walls.find((w) => w.id === sym.wallId);
    if (!wall) continue;
    const pos = resolveInstallWorldPos(sym, walls);
    const list = byWall.get(sym.wallId) ?? [];
    list.push({ id: sym.id, t: sym.wallOffsetMm, pos });
    byWall.set(sym.wallId, list);
  }
  for (const [wallId, list] of byWall) {
    list.sort((a, b) => a.t - b.t);
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1]!;
      const cur = list[i]!;
      const gap = Math.round(cur.t - prev.t);
      if (gap < 30) continue;
      pushDim({
        id: nextId("chain"),
        targetId: `${prev.id}+${cur.id}`,
        targetKind: "chain",
        x1: prev.pos.x,
        y1: prev.pos.y,
        x2: cur.pos.x,
        y2: cur.pos.y,
        label: String(gap),
        wallId,
      });
    }
  }

  return dims;
}

/** Live leader geometry for a reference point (plan overlay). */
export function referencePointLeader(
  ref: InstallReferencePoint,
  walls: Wall[],
  objects: SceneObject[] = [],
): InstallLeader | null {
  return computeInstallLeader({ x: ref.x, y: ref.y }, walls, objects);
}

/** Re-export W13-C dim/leader style helpers for install consumers. */
export {
  INSTALL_DIM_STYLE_HONESTY,
  resolveActiveInstallDimStyle,
  resolveInstallDimStylePreset,
  listInstallDimStyles,
  type InstallDimStyle,
  type InstallDimStylePreset,
} from "./installDimStyles.js";
