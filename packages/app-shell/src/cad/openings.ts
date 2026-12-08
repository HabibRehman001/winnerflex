/** Wall openings: doors, windows, niches / passages (mm). */

import type { SceneObject, SceneObjectKind, Vec2, Wall } from "./sceneTypes.js";

export const DEFAULT_DOOR_WIDTH_MM = 900;
export const DEFAULT_DOOR_HEIGHT_MM = 2100;
export const DEFAULT_DOOR_LEAF_DEPTH_MM = 40;
/** Door sill ledge into room (mm). Floor-level doors default to none. */
export const DEFAULT_DOOR_SILL_DEPTH_MM = 0;

export const DEFAULT_WINDOW_WIDTH_MM = 1200;
export const DEFAULT_WINDOW_HEIGHT_MM = 1400;
export const DEFAULT_WINDOW_SILL_MM = 900;
export const DEFAULT_WINDOW_FRAME_DEPTH_MM = 80;
/** Window sill ledge into room (mm). Local cue — not manufacturer sill rules. */
export const DEFAULT_WINDOW_SILL_DEPTH_MM = 40;

/** Plaster / frame reveal around clear opening (mm). Door + window. */
export const DEFAULT_OPENING_REVEAL_MM = 15;

export const OPENING_FRAME_HONESTY =
  "Local lintel / sill depth / reveal cues — not manufacturer frame rules.";

export const DEFAULT_NICHE_WIDTH_MM = 600;
export const DEFAULT_NICHE_HEIGHT_MM = 600;
/** Recess depth; set ≥ wall thickness for a through-passage. */
export const DEFAULT_NICHE_DEPTH_MM = 80;
export const DEFAULT_NICHE_SILL_MM = 400;

/**
 * Named appliance / passage niche presets (Wave 9 · W9-G).
 * Honesty: local presets — not manufacturer niche rules.
 */
export type NichePresetId =
  | "generic"
  | "oven"
  | "fridge"
  | "dishwasher"
  | "microwave"
  | "passage"
  | "custom";

export type NichePreset = {
  id: NichePresetId;
  label: string;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  sillMm: number;
};

export const BUILTIN_NICHE_PRESETS: readonly NichePreset[] = [
  {
    id: "generic",
    label: "Generic niche 600×600",
    widthMm: 600,
    heightMm: 600,
    depthMm: 80,
    sillMm: 400,
  },
  {
    id: "oven",
    label: "Oven niche 600×600",
    widthMm: 600,
    heightMm: 600,
    depthMm: 560,
    sillMm: 0,
  },
  {
    id: "fridge",
    label: "Fridge niche 600×1800",
    widthMm: 600,
    heightMm: 1800,
    depthMm: 580,
    sillMm: 0,
  },
  {
    id: "dishwasher",
    label: "Dishwasher niche 600×820",
    widthMm: 600,
    heightMm: 820,
    depthMm: 570,
    sillMm: 0,
  },
  {
    id: "microwave",
    label: "Microwave niche 600×380",
    widthMm: 600,
    heightMm: 380,
    depthMm: 400,
    sillMm: 1200,
  },
  {
    id: "passage",
    label: "Passage / through-opening 900×2100",
    widthMm: 900,
    heightMm: 2100,
    depthMm: 200,
    sillMm: 0,
  },
] as const;

const NICHE_PRESET_STORAGE_KEY = "studiocad.niche-presets.custom.v1";

export function listNichePresets(): NichePreset[] {
  const custom = loadCustomNichePresets();
  return [...BUILTIN_NICHE_PRESETS, ...custom];
}

export function getNichePreset(id: string): NichePreset | undefined {
  return listNichePresets().find((p) => p.id === id);
}

function loadCustomNichePresets(): NichePreset[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(NICHE_PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row): NichePreset | null => {
        if (!row || typeof row !== "object") return null;
        const o = row as Record<string, unknown>;
        if (typeof o.id !== "string" || typeof o.label !== "string") return null;
        const widthMm = Number(o.widthMm);
        const heightMm = Number(o.heightMm);
        const depthMm = Number(o.depthMm);
        const sillMm = Number(o.sillMm);
        if (
          ![widthMm, heightMm, depthMm, sillMm].every(
            (n) => Number.isFinite(n) && n >= 0,
          )
        ) {
          return null;
        }
        return {
          id: o.id as NichePresetId,
          label: o.label,
          widthMm,
          heightMm,
          depthMm,
          sillMm,
        };
      })
      .filter((x): x is NichePreset => x != null);
  } catch {
    return [];
  }
}

export function saveCustomNichePreset(
  preset: Omit<NichePreset, "id"> & { id?: string },
): NichePreset {
  const id =
    preset.id?.trim() ||
    `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const next: NichePreset = {
    id: id as NichePresetId,
    label: preset.label.trim() || "Custom niche",
    widthMm: Math.max(50, Math.round(preset.widthMm)),
    heightMm: Math.max(50, Math.round(preset.heightMm)),
    depthMm: Math.max(10, Math.round(preset.depthMm)),
    sillMm: Math.max(0, Math.round(preset.sillMm)),
  };
  const others = loadCustomNichePresets().filter((p) => p.id !== next.id);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(
        NICHE_PRESET_STORAGE_KEY,
        JSON.stringify([...others, next]),
      );
    } catch {
      /* quota */
    }
  }
  return next;
}

export const OPENING_KINDS: readonly SceneObjectKind[] = [
  "door",
  "window",
  "niche",
] as const;

export type OpeningKind = "door" | "window" | "niche";

export function isOpeningKind(kind: SceneObjectKind): kind is OpeningKind {
  return kind === "door" || kind === "window" || kind === "niche";
}

/** Doors / windows support lintel · sill-depth · reveal frame extras. */
export function isDoorOrWindow(kind: SceneObjectKind): boolean {
  return kind === "door" || kind === "window";
}

/** Absolute lintel / head height from floor (mm) = sill + clear height. */
export function openingLintelHeightMm(obj: SceneObject): number {
  return Math.max(0, Math.round(obj.z + obj.height));
}

/** Clear opening height implied by lintel + sill (mm). */
export function clearHeightFromLintelMm(
  sillMm: number,
  lintelMm: number,
): number {
  return Math.max(50, Math.round(lintelMm) - Math.max(0, Math.round(sillMm)));
}

export function defaultSillDepthMm(kind: OpeningKind): number {
  if (kind === "window") return DEFAULT_WINDOW_SILL_DEPTH_MM;
  if (kind === "door") return DEFAULT_DOOR_SILL_DEPTH_MM;
  return 0;
}

/** Resolved sill ledge depth (mm) for elev / perspective cues. */
export function openingSillDepthMm(obj: SceneObject): number {
  if (!isDoorOrWindow(obj.kind)) return 0;
  if (obj.sillDepthMm != null && Number.isFinite(obj.sillDepthMm)) {
    return Math.max(0, Math.round(obj.sillDepthMm));
  }
  return defaultSillDepthMm(obj.kind);
}

/** Resolved reveal around clear opening (mm). */
export function openingRevealMm(obj: SceneObject): number {
  if (!isDoorOrWindow(obj.kind)) return 0;
  if (obj.revealMm != null && Number.isFinite(obj.revealMm)) {
    return Math.max(0, Math.round(obj.revealMm));
  }
  return DEFAULT_OPENING_REVEAL_MM;
}

export function wallLength(w: Wall): number {
  return Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
}

export function wallUnit(w: Wall): { ux: number; uy: number; len: number } {
  const len = wallLength(w);
  if (len < 1e-6) return { ux: 1, uy: 0, len: 0 };
  return {
    ux: (w.end.x - w.start.x) / len,
    uy: (w.end.y - w.start.y) / len,
    len,
  };
}

/** Opening center projected onto wall axis (mm from wall.start). */
export function projectOpeningOnWall(wall: Wall, obj: SceneObject): number {
  const { ux, uy } = wallUnit(wall);
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  return (cx - wall.start.x) * ux + (cy - wall.start.y) * uy;
}

/** Clear opening width along the wall (mm). */
export function openingClearWidth(obj: SceneObject): number {
  return Math.max(1, obj.width);
}

/**
 * True when the opening should cut a through-hole in the wall mesh.
 * Doors/windows always pierce; niches pierce when depth reaches wall thickness
 * (passage). Shallower niches are recesses only.
 */
export function openingPiercesWall(obj: SceneObject, wall: Wall): boolean {
  if (obj.kind === "door" || obj.kind === "window") return true;
  if (obj.kind === "niche") {
    return obj.depth >= wall.thickness * 0.85;
  }
  return false;
}

/** Interval of an opening along the wall axis (mm from start). */
export function openingWallInterval(
  wall: Wall,
  obj: SceneObject,
): { t0: number; t1: number } {
  const t = projectOpeningOnWall(wall, obj);
  const half = openingClearWidth(obj) / 2;
  return { t0: t - half, t1: t + half };
}

export interface WallHoleSpec {
  id: string;
  /** Along-wall start (mm from wall.start). */
  t0: number;
  t1: number;
  /** Height from floor (mm). */
  z0: number;
  z1: number;
  kind: OpeningKind;
}

export function openingsOnWall(
  objects: SceneObject[],
  wallId: string,
): SceneObject[] {
  return objects.filter(
    (o) => o.wallId === wallId && isOpeningKind(o.kind),
  );
}

/** Through-holes for plan / elevation / perspective wall piercing. */
export function wallPierceHoles(
  wall: Wall,
  objects: SceneObject[],
): WallHoleSpec[] {
  const holes: WallHoleSpec[] = [];
  for (const obj of openingsOnWall(objects, wall.id)) {
    if (!openingPiercesWall(obj, wall)) continue;
    const { t0, t1 } = openingWallInterval(wall, obj);
    const z0 = Math.max(0, obj.z);
    const z1 = Math.min(wall.height, obj.z + obj.height);
    if (t1 - t0 < 1 || z1 - z0 < 1) continue;
    holes.push({
      id: obj.id,
      t0,
      t1,
      z0,
      z1,
      kind: obj.kind,
    });
  }
  return holes;
}

/** Merge hole intervals then invert to solid spans along a wall length. */
function solidSpansFromHoles(
  len: number,
  holes: Array<{ t0: number; t1: number }>,
): Array<{ t0: number; t1: number }> {
  const clipped = holes
    .map((h) => ({
      t0: Math.max(0, Math.min(len, h.t0)),
      t1: Math.max(0, Math.min(len, h.t1)),
    }))
    .filter((h) => h.t1 > h.t0)
    .sort((a, b) => a.t0 - b.t0);

  const merged: Array<{ t0: number; t1: number }> = [];
  for (const h of clipped) {
    const last = merged[merged.length - 1];
    if (!last || h.t0 > last.t1) merged.push({ ...h });
    else last.t1 = Math.max(last.t1, h.t1);
  }

  const solids: Array<{ t0: number; t1: number }> = [];
  let cursor = 0;
  for (const h of merged) {
    if (h.t0 > cursor + 0.5) solids.push({ t0: cursor, t1: h.t0 });
    cursor = Math.max(cursor, h.t1);
  }
  if (len > cursor + 0.5) solids.push({ t0: cursor, t1: len });
  return solids;
}

/** Merged solid wall segments in plan (along-wall intervals that remain). */
export function wallPlanSolidSegments(
  wall: Wall,
  objects: SceneObject[],
): Array<{ t0: number; t1: number }> {
  return solidSpansFromHoles(
    wallLength(wall),
    wallPierceHoles(wall, objects).map((h) => ({ t0: h.t0, t1: h.t1 })),
  );
}

/**
 * Solid spans along a wall for a floor-band feature (wall skirting board).
 * Only openings that intersect [0, bandHeightMm] cut the band — windows above
 * the skirting stay clear of the board; doors / floor niches leave gaps.
 */
export function wallFloorBandSolidSegments(
  wall: Wall,
  objects: SceneObject[],
  bandHeightMm: number,
): Array<{ t0: number; t1: number }> {
  const bandH = Math.max(1, bandHeightMm);
  const holes = wallPierceHoles(wall, objects)
    .filter((h) => h.z0 < bandH && h.z1 > 0)
    .map((h) => ({ t0: h.t0, t1: h.t1 }));
  return solidSpansFromHoles(wallLength(wall), holes);
}

function stampId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function wallAngleDeg(wall: Wall): number {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/**
 * Place opening origin so local +X runs along the wall and local +Y is
 * perpendicular (depth centered on the wall centerline).
 */
export function placeOpeningOrigin(
  wall: Wall,
  centerT: number,
  width: number,
  depth: number,
): Vec2 {
  const { ux, uy } = wallUnit(wall);
  const nx = -uy;
  const ny = ux;
  const t0 = centerT - width / 2;
  return {
    x: wall.start.x + t0 * ux + (-depth / 2) * nx,
    y: wall.start.y + t0 * uy + (-depth / 2) * ny,
  };
}

export interface BuildOpeningOpts {
  id?: string;
  /** Center distance along wall from start (mm). Default: wall mid. */
  centerT?: number;
  width?: number;
  height?: number;
  depth?: number;
  /** Sill / off-floor height (mm). */
  z?: number;
  /** Door/window sill ledge into room (mm). */
  sillDepthMm?: number;
  /** Door/window reveal around clear opening (mm). */
  revealMm?: number;
  swing?: "left" | "right";
  name?: string;
  sku?: string;
  color?: string;
}

/** Frame extras to pass through reseat / rebuild without dropping UI values. */
export function openingFrameOptsFrom(
  o: SceneObject,
): Pick<BuildOpeningOpts, "sillDepthMm" | "revealMm"> {
  const out: Pick<BuildOpeningOpts, "sillDepthMm" | "revealMm"> = {};
  if (o.sillDepthMm != null && Number.isFinite(o.sillDepthMm)) {
    out.sillDepthMm = Math.max(0, Math.round(o.sillDepthMm));
  }
  if (o.revealMm != null && Number.isFinite(o.revealMm)) {
    out.revealMm = Math.max(0, Math.round(o.revealMm));
  }
  return out;
}

export function buildOpeningOnWall(
  wall: Wall,
  kind: OpeningKind,
  opts: BuildOpeningOpts = {},
): SceneObject {
  const len = wallLength(wall);
  let width: number;
  let height: number;
  let depth: number;
  let z: number;
  let name: string;
  let sku: string;
  let color: string;
  let swing: "left" | "right" | undefined;

  if (kind === "door") {
    width = opts.width ?? DEFAULT_DOOR_WIDTH_MM;
    height = opts.height ?? DEFAULT_DOOR_HEIGHT_MM;
    depth = opts.depth ?? DEFAULT_DOOR_LEAF_DEPTH_MM;
    z = opts.z ?? 0;
    name = opts.name ?? "Door";
    sku = opts.sku ?? "DR900";
    color = opts.color ?? "#8b5a2b";
    swing = opts.swing ?? "left";
  } else if (kind === "window") {
    width = opts.width ?? DEFAULT_WINDOW_WIDTH_MM;
    height = opts.height ?? DEFAULT_WINDOW_HEIGHT_MM;
    depth = opts.depth ?? DEFAULT_WINDOW_FRAME_DEPTH_MM;
    z = opts.z ?? DEFAULT_WINDOW_SILL_MM;
    name = opts.name ?? "Window";
    sku = opts.sku ?? "WN1200";
    color = opts.color ?? "#8ecae6";
  } else {
    width = opts.width ?? DEFAULT_NICHE_WIDTH_MM;
    height = opts.height ?? DEFAULT_NICHE_HEIGHT_MM;
    depth = opts.depth ?? DEFAULT_NICHE_DEPTH_MM;
    z = opts.z ?? DEFAULT_NICHE_SILL_MM;
    name = opts.name ?? "Niche";
    sku = opts.sku ?? "NC600";
    color = opts.color ?? "#b8a070";
  }

  const half = width / 2;
  const centerT = Math.max(
    half,
    Math.min(len - half, opts.centerT ?? len / 2),
  );
  const origin = placeOpeningOrigin(wall, centerT, width, depth);

  const obj: SceneObject = {
    id: opts.id ?? stampId(kind),
    kind,
    name,
    sku,
    description:
      kind === "door"
        ? `Swing door ${Math.round(width)}`
        : kind === "window"
          ? `Window ${Math.round(width)}×${Math.round(height)}`
          : `Niche ${Math.round(width)}×${Math.round(height)}×${Math.round(depth)}`,
    wallId: wall.id,
    x: origin.x,
    y: origin.y,
    z,
    width,
    depth,
    height,
    rotYDeg: wallAngleDeg(wall),
    color,
  };
  if (swing) obj.swing = swing;
  if (kind === "door" || kind === "window") {
    const sillDepth =
      opts.sillDepthMm != null && Number.isFinite(opts.sillDepthMm)
        ? Math.max(0, Math.round(opts.sillDepthMm))
        : defaultSillDepthMm(kind);
    const reveal =
      opts.revealMm != null && Number.isFinite(opts.revealMm)
        ? Math.max(0, Math.round(opts.revealMm))
        : DEFAULT_OPENING_REVEAL_MM;
    obj.sillDepthMm = sillDepth;
    obj.revealMm = reveal;
  }
  return obj;
}

/** Find a free center-T along the wall that avoids overlapping openings. */
export function nextFreeOpeningCenterT(
  wall: Wall,
  objects: SceneObject[],
  width: number,
  preferT?: number,
): number {
  const len = wallLength(wall);
  const half = width / 2;
  const existing = openingsOnWall(objects, wall.id).map((o) =>
    openingWallInterval(wall, o),
  );

  const candidates = [
    preferT ?? len / 2,
    len * 0.25,
    len * 0.75,
    len * 0.4,
    len * 0.6,
    half + 50,
    len - half - 50,
  ];

  for (const raw of candidates) {
    const t = Math.max(half, Math.min(len - half, raw));
    const t0 = t - half;
    const t1 = t + half;
    const overlaps = existing.some(
      (e) => !(t1 <= e.t0 + 20 || t0 >= e.t1 - 20),
    );
    if (!overlaps) return t;
  }
  return Math.max(half, Math.min(len - half, preferT ?? len / 2));
}
