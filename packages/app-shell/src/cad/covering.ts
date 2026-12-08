/** Covering panels: plinths, skirting/toe-kick, fillers, cornice, light pelmets (mm).
 * Also wall feature panels / dado / picture rails / wall skirting (§1 / §4).
 * Wave 7 Lane 3: run-spanning cornice / pelmet / plinth auto deepen.
 * Wave 10 Lane 9: continuous skirting / toe-kick deepen + optional plinth sync.
 * Wave 11 Lane 10: global plinth height sync (shop/project default → all base
 * plinths / skirting; cornice / pelmet runs untouched).
 * Wave 11 Lane 11: wall skirting boards (RE HasSkirting) — independent of
 * cabinet covering toe-kick `kind: "skirting"`.
 */

import type { FinishRef } from "@studiocad/drawing";
import type {
  SceneObject,
  SceneObjectKind,
  Vec2,
  Wall,
  WallFeature,
  WallFeatureKind,
} from "./sceneTypes.js";
import { WALL_FEATURE_KIND_LABELS } from "./sceneTypes.js";
import { wallFloorBandSolidSegments } from "./openings.js";
import {
  CABINET_BANK_GAP_MM,
  clusterContiguousCabinetBanks,
  isBaseCabinetLike,
} from "./worktop.js";

export const DEFAULT_PLINTH_HEIGHT_MM = 100;
/** Deeper plinth when thin toe-kick needs lifting (catalog PL150). */
export const DEEP_PLINTH_HEIGHT_MM = 150;
/** Plinths shorter than this are considered "thin" for deepen tools. */
export const THIN_PLINTH_HEIGHT_MM = 80;
/** Set-back from cabinet front face (toe-kick recess). */
export const DEFAULT_PLINTH_RECESS_MM = 50;
/** Skirting / toe-kick face board (defaults align with plinth height). */
export const DEFAULT_SKIRTING_HEIGHT_MM = DEFAULT_PLINTH_HEIGHT_MM;
export const DEEP_SKIRTING_HEIGHT_MM = DEEP_PLINTH_HEIGHT_MM;
export const THIN_SKIRTING_HEIGHT_MM = THIN_PLINTH_HEIGHT_MM;
/** Face-board thickness (mm) — plan/perspective depth cue. */
export const DEFAULT_SKIRTING_DEPTH_MM = 18;
/** Set-back from cabinet front face for skirting toe-kick. */
export const DEFAULT_SKIRTING_RECESS_MM = DEFAULT_PLINTH_RECESS_MM;
export const DEFAULT_FILLER_WIDTH_MM = 50;
export const DEFAULT_CORNICE_HEIGHT_MM = 60;
export const DEFAULT_CORNICE_DEPTH_MM = 55;
export const DEFAULT_LIGHT_PELMET_HEIGHT_MM = 80;
export const DEFAULT_LIGHT_PELMET_DEPTH_MM = 70;

/** Default trim label per covering kind (for property inspector). */
export function coveringTrimLabel(kind: SceneObjectKind): string {
  if (kind === "plinth") return "Recess (trim) mm";
  if (kind === "skirting") return "Recess (trim) mm";
  if (kind === "filler") return "Front inset mm";
  if (kind === "cornice") return "Front overhang mm";
  if (kind === "lightPelmet") return "Front overhang mm";
  return "Trim offset mm";
}

export function defaultTrimOffsetMm(kind: SceneObjectKind): number {
  if (kind === "plinth") return DEFAULT_PLINTH_RECESS_MM;
  if (kind === "skirting") return DEFAULT_SKIRTING_RECESS_MM;
  if (kind === "filler") return 0;
  if (kind === "cornice") return 0;
  if (kind === "lightPelmet") return 0;
  return 0;
}

export const COVERING_KINDS: readonly SceneObjectKind[] = [
  "plinth",
  "skirting",
  "filler",
  "cornice",
  "lightPelmet",
] as const;

export type CoveringKind = (typeof COVERING_KINDS)[number];

export const COVERING_KIND_LABELS: Record<CoveringKind, string> = {
  plinth: "Plinth",
  skirting: "Skirting / toe-kick",
  filler: "End filler",
  cornice: "Cornice",
  lightPelmet: "Light pelmet",
};

/** Catalog BOM codes for covering kinds (run length rides on object width). */
export const COVERING_BOM_CODES: Record<CoveringKind, string> = {
  plinth: "PL100",
  skirting: "SK100",
  filler: "FL50",
  cornice: "CN60",
  lightPelmet: "LP80",
};
export const COVERING_BOM_CODES_DEEP: Partial<Record<CoveringKind, string>> = {
  plinth: "PL150",
  skirting: "SK150",
  cornice: "CN80",
  lightPelmet: "LP100",
};

export function coveringBomCode(
  kind: CoveringKind,
  opts?: { deep?: boolean },
): string {
  if (opts?.deep && COVERING_BOM_CODES_DEEP[kind]) {
    return COVERING_BOM_CODES_DEEP[kind]!;
  }
  return COVERING_BOM_CODES[kind];
}

export function isCoveringKind(kind: SceneObjectKind): kind is CoveringKind {
  return (
    kind === "plinth" ||
    kind === "skirting" ||
    kind === "filler" ||
    kind === "cornice" ||
    kind === "lightPelmet"
  );
}

/** Covering panels in scene order (for plan sheets / BOM-like tables). */
export function listCoveringObjects(objects: SceneObject[]): SceneObject[] {
  return objects.filter((o) => isCoveringKind(o.kind));
}

export function coveringKindLabel(kind: SceneObjectKind): string {
  return isCoveringKind(kind) ? COVERING_KIND_LABELS[kind] : kind;
}

/** Wall-hung cabinets / hoods sit above ~400 mm. */
export function isWallCabinetLike(obj: SceneObject): boolean {
  if (obj.kind !== "cabinet") return false;
  return obj.z >= 400;
}

export function localToWorld(
  originX: number,
  originY: number,
  rotYDeg: number,
  lx: number,
  ly: number,
): Vec2 {
  const rad = (rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: originX + lx * cos - ly * sin,
    y: originY + lx * sin + ly * cos,
  };
}

function stampId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Recessed plinth under a base cabinet / island footprint. */
export function buildPlinthForCabinet(
  cab: SceneObject,
  opts?: { heightMm?: number; recessMm?: number; id?: string; sku?: string },
): SceneObject {
  const height = opts?.heightMm ?? DEFAULT_PLINTH_HEIGHT_MM;
  const recess = opts?.recessMm ?? DEFAULT_PLINTH_RECESS_MM;
  const depth = Math.max(20, cab.depth - recess);
  const origin = localToWorld(cab.x, cab.y, cab.rotYDeg, 0, recess);
  const deep = height >= DEEP_PLINTH_HEIGHT_MM - 0.5;
  return {
    id: opts?.id ?? stampId("plinth"),
    kind: "plinth",
    name: `Plinth (${cab.name})`,
    sku: opts?.sku ?? coveringBomCode("plinth", { deep }),
    description: `Plinth for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: origin.x,
    y: origin.y,
    z: 0,
    width: cab.width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    color: "#2c3036",
    trimOffsetMm: recess,
    coveringParentIds: [cab.id],
  };
}

/**
 * Skirting / toe-kick face board along a base cabinet front.
 * Height/depth/finish ride on the object; BOM SK100 / SK150.
 */
export function buildSkirtingForCabinet(
  cab: SceneObject,
  opts?: {
    heightMm?: number;
    depthMm?: number;
    recessMm?: number;
    id?: string;
    sku?: string;
    finishId?: string;
    color?: string;
  },
): SceneObject {
  const height = opts?.heightMm ?? DEFAULT_SKIRTING_HEIGHT_MM;
  const recess = opts?.recessMm ?? DEFAULT_SKIRTING_RECESS_MM;
  const depth = Math.max(8, opts?.depthMm ?? DEFAULT_SKIRTING_DEPTH_MM);
  const origin = localToWorld(cab.x, cab.y, cab.rotYDeg, 0, recess);
  const deep = height >= DEEP_SKIRTING_HEIGHT_MM - 0.5;
  return {
    id: opts?.id ?? stampId("skirting"),
    kind: "skirting",
    name: `Skirting (${cab.name})`,
    sku: opts?.sku ?? coveringBomCode("skirting", { deep }),
    description: `Skirting for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: origin.x,
    y: origin.y,
    z: 0,
    width: cab.width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    color: opts?.color ?? "#3a3f46",
    ...(opts?.finishId ? { finishId: opts.finishId } : {}),
    trimOffsetMm: recess,
    coveringParentIds: [cab.id],
  };
}

/** Vertical end filler on the local −X (left) or +X (right) side of a unit. */
export function buildEndFillerForCabinet(
  cab: SceneObject,
  side: "left" | "right",
  opts?: { widthMm?: number; id?: string },
): SceneObject {
  const width = opts?.widthMm ?? DEFAULT_FILLER_WIDTH_MM;
  const lx = side === "left" ? -width : cab.width;
  const origin = localToWorld(cab.x, cab.y, cab.rotYDeg, lx, 0);
  return {
    id: opts?.id ?? stampId("filler"),
    kind: "filler",
    name: `Filler (${cab.name} ${side})`,
    sku: "FL50",
    description: `Filler for ${cab.id} ${side}`,
    wallId: cab.wallId ?? null,
    x: origin.x,
    y: origin.y,
    z: cab.z,
    width,
    depth: cab.depth,
    height: cab.height,
    rotYDeg: cab.rotYDeg,
    color: "#c8ced6",
    trimOffsetMm: 0,
    coveringParentIds: [cab.id],
  };
}

/** Cornice strip along the top front of a wall cabinet. */
export function buildCorniceForCabinet(
  cab: SceneObject,
  opts?: { heightMm?: number; depthMm?: number; id?: string; sku?: string },
): SceneObject {
  const height = opts?.heightMm ?? DEFAULT_CORNICE_HEIGHT_MM;
  const depth = opts?.depthMm ?? DEFAULT_CORNICE_DEPTH_MM;
  // Sit on the front edge (local y ≈ 0), flush with cabinet top.
  return {
    id: opts?.id ?? stampId("cornice"),
    kind: "cornice",
    name: `Cornice (${cab.name})`,
    sku: opts?.sku ?? coveringBomCode("cornice"),
    description: `Cornice for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: cab.x,
    y: cab.y,
    z: cab.z + cab.height,
    width: cab.width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    color: "#d6dbe2",
    trimOffsetMm: 0,
    coveringParentIds: [cab.id],
  };
}

/** Light pelmet under the front of a wall cabinet. */
export function buildLightPelmetForCabinet(
  cab: SceneObject,
  opts?: { heightMm?: number; depthMm?: number; id?: string; sku?: string },
): SceneObject {
  const height = opts?.heightMm ?? DEFAULT_LIGHT_PELMET_HEIGHT_MM;
  const depth = opts?.depthMm ?? DEFAULT_LIGHT_PELMET_DEPTH_MM;
  return {
    id: opts?.id ?? stampId("pelmet"),
    kind: "lightPelmet",
    name: `Light pelmet (${cab.name})`,
    sku: opts?.sku ?? coveringBomCode("lightPelmet"),
    description: `Light pelmet for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: cab.x,
    y: cab.y,
    z: Math.max(0, cab.z - height),
    width: cab.width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    color: "#3a3f46",
    trimOffsetMm: 0,
    coveringParentIds: [cab.id],
  };
}

export function coveringParentId(obj: SceneObject): string | null {
  const ids = coveringParentIds(obj);
  return ids[0] ?? null;
}

/** All parent cabinet ids for a covering (single unit or run strip). */
export function coveringParentIds(obj: SceneObject): string[] {
  if (obj.coveringParentIds && obj.coveringParentIds.length > 0) {
    return [...obj.coveringParentIds];
  }
  const desc = obj.description ?? "";
  const run = /^(.+) run for (.+)$/i.exec(desc);
  if (run?.[2]) {
    return run[2]
      .split(/[+,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const m = /^(.+) for (.+?)(?:\s+(left|right))?$/i.exec(desc);
  return m?.[2] ? [m[2]] : [];
}

/** True when covering spans a contiguous cabinet run (2+ parents). */
export function isCoveringRun(obj: SceneObject): boolean {
  if (!isCoveringKind(obj.kind)) return false;
  if ((obj.coveringParentIds?.length ?? 0) > 1) return true;
  return /\brun\b/i.test(obj.name) || /\brun for\b/i.test(obj.description ?? "");
}

export function hasCoveringFor(
  objects: SceneObject[],
  kind: SceneObjectKind,
  parentId: string,
  side?: "left" | "right",
): boolean {
  return objects.some((o) => {
    if (o.kind !== kind) return false;
    const pids = coveringParentIds(o);
    if (!pids.includes(parentId)) return false;
    if (!side) return true;
    return (o.description ?? "").toLowerCase().endsWith(` ${side}`);
  });
}

function alongDir(rotYDeg: number): Vec2 {
  const rad = (rotYDeg * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
}

function sortBankAlongRun(bank: SceneObject[]): SceneObject[] {
  if (bank.length <= 1) return [...bank];
  const along = alongDir(bank[0]!.rotYDeg);
  return [...bank].sort((a, b) => {
    const aa = a.x * along.x + a.y * along.y;
    const bb = b.x * along.x + b.y * along.y;
    return aa - bb;
  });
}

/**
 * Contiguous run strip footprint in the local frame of the first (along-sorted)
 * cabinet: origin at front-left (+ optional recess), width = bank span.
 */
function runStripPlacement(
  bank: SceneObject[],
  opts?: { recessMm?: number },
): {
  origin: Vec2;
  width: number;
  depth: number;
  rotYDeg: number;
  wallId: string | null;
  parentIds: string[];
  zTop: number;
  zBottom: number;
  avgDepth: number;
} | null {
  if (bank.length === 0) return null;
  const ranked = sortBankAlongRun(bank);
  const ref = ranked[0]!;
  const along = alongDir(ref.rotYDeg);
  const start = ref.x * along.x + ref.y * along.y;
  const last = ranked[ranked.length - 1]!;
  const end = last.x * along.x + last.y * along.y + last.width;
  const width = Math.max(20, end - start);
  const recess = opts?.recessMm ?? 0;
  const avgDepth =
    ranked.reduce((s, c) => s + c.depth, 0) / Math.max(1, ranked.length);
  const origin = localToWorld(ref.x, ref.y, ref.rotYDeg, 0, recess);
  let zTop = -Infinity;
  let zBottom = Infinity;
  for (const c of ranked) {
    zTop = Math.max(zTop, c.z + c.height);
    zBottom = Math.min(zBottom, c.z);
  }
  const wallId =
    ranked.find((c) => c.wallId)?.wallId ?? ref.wallId ?? null;
  return {
    origin,
    width,
    depth: Math.max(20, avgDepth - recess),
    rotYDeg: ref.rotYDeg,
    wallId,
    parentIds: ranked.map((c) => c.id),
    zTop,
    zBottom,
    avgDepth,
  };
}

/** Continuous recessed plinth under a contiguous base-cabinet run. */
export function buildPlinthForCabinetRun(
  bank: SceneObject[],
  opts?: { heightMm?: number; recessMm?: number; id?: string; sku?: string },
): SceneObject | null {
  if (bank.length === 0) return null;
  if (bank.length === 1) {
    return buildPlinthForCabinet(bank[0]!, opts);
  }
  const recess = opts?.recessMm ?? DEFAULT_PLINTH_RECESS_MM;
  const place = runStripPlacement(bank, { recessMm: recess });
  if (!place) return null;
  const height = opts?.heightMm ?? DEFAULT_PLINTH_HEIGHT_MM;
  const deep = height >= DEEP_PLINTH_HEIGHT_MM - 0.5;
  return {
    id: opts?.id ?? stampId("plinth-run"),
    kind: "plinth",
    name: `Plinth run (${bank.length} units)`,
    sku: opts?.sku ?? coveringBomCode("plinth", { deep }),
    description: `Plinth run for ${place.parentIds.join("+")}`,
    wallId: place.wallId,
    x: place.origin.x,
    y: place.origin.y,
    z: 0,
    width: place.width,
    depth: place.depth,
    height,
    rotYDeg: place.rotYDeg,
    color: "#2c3036",
    trimOffsetMm: recess,
    coveringParentIds: place.parentIds,
  };
}

/** Continuous skirting / toe-kick along a contiguous base-cabinet run. */
export function buildSkirtingForCabinetRun(
  bank: SceneObject[],
  opts?: {
    heightMm?: number;
    depthMm?: number;
    recessMm?: number;
    id?: string;
    sku?: string;
    finishId?: string;
    color?: string;
  },
): SceneObject | null {
  if (bank.length === 0) return null;
  if (bank.length === 1) {
    return buildSkirtingForCabinet(bank[0]!, opts);
  }
  const recess = opts?.recessMm ?? DEFAULT_SKIRTING_RECESS_MM;
  const place = runStripPlacement(bank, { recessMm: recess });
  if (!place) return null;
  const height = opts?.heightMm ?? DEFAULT_SKIRTING_HEIGHT_MM;
  const depth = Math.max(8, opts?.depthMm ?? DEFAULT_SKIRTING_DEPTH_MM);
  const deep = height >= DEEP_SKIRTING_HEIGHT_MM - 0.5;
  return {
    id: opts?.id ?? stampId("skirting-run"),
    kind: "skirting",
    name: `Skirting run (${bank.length} units)`,
    sku: opts?.sku ?? coveringBomCode("skirting", { deep }),
    description: `Skirting run for ${place.parentIds.join("+")}`,
    wallId: place.wallId,
    x: place.origin.x,
    y: place.origin.y,
    z: 0,
    width: place.width,
    depth,
    height,
    rotYDeg: place.rotYDeg,
    color: opts?.color ?? "#3a3f46",
    ...(opts?.finishId ? { finishId: opts.finishId } : {}),
    trimOffsetMm: recess,
    coveringParentIds: place.parentIds,
  };
}

/** Continuous cornice along the top front of a wall-cabinet run. */
export function buildCorniceForCabinetRun(
  bank: SceneObject[],
  opts?: { heightMm?: number; depthMm?: number; id?: string; sku?: string },
): SceneObject | null {
  if (bank.length === 0) return null;
  if (bank.length === 1) {
    return buildCorniceForCabinet(bank[0]!, opts);
  }
  const place = runStripPlacement(bank, { recessMm: 0 });
  if (!place) return null;
  const height = opts?.heightMm ?? DEFAULT_CORNICE_HEIGHT_MM;
  const depth = opts?.depthMm ?? DEFAULT_CORNICE_DEPTH_MM;
  return {
    id: opts?.id ?? stampId("cornice-run"),
    kind: "cornice",
    name: `Cornice run (${bank.length} units)`,
    sku: opts?.sku ?? coveringBomCode("cornice"),
    description: `Cornice run for ${place.parentIds.join("+")}`,
    wallId: place.wallId,
    x: place.origin.x,
    y: place.origin.y,
    z: place.zTop,
    width: place.width,
    depth,
    height,
    rotYDeg: place.rotYDeg,
    color: "#d6dbe2",
    trimOffsetMm: 0,
    coveringParentIds: place.parentIds,
  };
}

/** Continuous light pelmet under the front of a wall-cabinet run. */
export function buildLightPelmetForCabinetRun(
  bank: SceneObject[],
  opts?: { heightMm?: number; depthMm?: number; id?: string; sku?: string },
): SceneObject | null {
  if (bank.length === 0) return null;
  if (bank.length === 1) {
    return buildLightPelmetForCabinet(bank[0]!, opts);
  }
  const place = runStripPlacement(bank, { recessMm: 0 });
  if (!place) return null;
  const height = opts?.heightMm ?? DEFAULT_LIGHT_PELMET_HEIGHT_MM;
  const depth = opts?.depthMm ?? DEFAULT_LIGHT_PELMET_DEPTH_MM;
  return {
    id: opts?.id ?? stampId("pelmet-run"),
    kind: "lightPelmet",
    name: `Light pelmet run (${bank.length} units)`,
    sku: opts?.sku ?? coveringBomCode("lightPelmet"),
    description: `Light pelmet run for ${place.parentIds.join("+")}`,
    wallId: place.wallId,
    x: place.origin.x,
    y: place.origin.y,
    z: Math.max(0, place.zBottom - height),
    width: place.width,
    depth,
    height,
    rotYDeg: place.rotYDeg,
    color: "#3a3f46",
    trimOffsetMm: 0,
    coveringParentIds: place.parentIds,
  };
}

/**
 * Auto-build cornice strips for contiguous wall-cabinet banks that lack cornice.
 */
export function buildCornicesForWallRuns(
  cabinets: SceneObject[],
  existing: SceneObject[],
  opts?: { heightMm?: number; depthMm?: number },
): SceneObject[] {
  const uncovered = cabinets.filter(
    (c) => isWallCabinetLike(c) && !hasCoveringFor(existing, "cornice", c.id),
  );
  const banks = clusterContiguousCabinetBanks(
    uncovered,
    CABINET_BANK_GAP_MM,
  );
  const out: SceneObject[] = [];
  for (const bank of banks) {
    const strip = buildCorniceForCabinetRun(bank, opts);
    if (strip) out.push(strip);
  }
  return out;
}

/**
 * Auto-build light pelmets for contiguous wall-cabinet banks that lack pelmets.
 */
export function buildPelmetsForWallRuns(
  cabinets: SceneObject[],
  existing: SceneObject[],
  opts?: { heightMm?: number; depthMm?: number },
): SceneObject[] {
  const uncovered = cabinets.filter(
    (c) =>
      isWallCabinetLike(c) && !hasCoveringFor(existing, "lightPelmet", c.id),
  );
  const banks = clusterContiguousCabinetBanks(
    uncovered,
    CABINET_BANK_GAP_MM,
  );
  const out: SceneObject[] = [];
  for (const bank of banks) {
    const strip = buildLightPelmetForCabinetRun(bank, opts);
    if (strip) out.push(strip);
  }
  return out;
}

/**
 * Auto-build plinths for contiguous base-cabinet banks that lack plinths.
 * Prefer run strips for banks of 2+; single units stay per-cabinet.
 */
export function buildPlinthsForBaseRuns(
  cabinets: SceneObject[],
  existing: SceneObject[],
  opts?: { heightMm?: number; recessMm?: number },
): SceneObject[] {
  const uncovered = cabinets.filter(
    (c) =>
      (c.kind === "cabinet" || c.kind === "island") &&
      isBaseCabinetLike(c) &&
      !hasCoveringFor(existing, "plinth", c.id),
  );
  const banks = clusterContiguousCabinetBanks(
    uncovered,
    CABINET_BANK_GAP_MM,
  );
  const out: SceneObject[] = [];
  for (const bank of banks) {
    const strip = buildPlinthForCabinetRun(bank, opts);
    if (strip) out.push(strip);
  }
  return out;
}

/**
 * Auto-build skirting / toe-kick strips for contiguous base banks that lack them.
 */
export function buildSkirtingsForBaseRuns(
  cabinets: SceneObject[],
  existing: SceneObject[],
  opts?: {
    heightMm?: number;
    depthMm?: number;
    recessMm?: number;
    /** Fallback when no explicit height and no sibling plinth. */
    fallbackHeightMm?: number;
    /** When true (default), prefer sibling plinth height for each bank. */
    syncWithPlinthHeight?: boolean;
  },
): SceneObject[] {
  const uncovered = cabinets.filter(
    (c) =>
      (c.kind === "cabinet" || c.kind === "island") &&
      isBaseCabinetLike(c) &&
      !hasCoveringFor(existing, "skirting", c.id),
  );
  const banks = clusterContiguousCabinetBanks(
    uncovered,
    CABINET_BANK_GAP_MM,
  );
  const out: SceneObject[] = [];
  for (const bank of banks) {
    let heightMm = opts?.heightMm;
    if (opts?.syncWithPlinthHeight !== false && heightMm == null) {
      heightMm = resolvePlinthHeightForParents(
        existing,
        bank.map((c) => c.id),
      );
    }
    heightMm =
      heightMm ??
      opts?.fallbackHeightMm ??
      DEFAULT_SKIRTING_HEIGHT_MM;
    const strip = buildSkirtingForCabinetRun(bank, {
      heightMm,
      depthMm: opts?.depthMm,
      recessMm: opts?.recessMm,
    });
    if (strip) out.push(strip);
  }
  return out;
}

/** Max plinth height among coverings that share any of the given parent ids. */
export function resolvePlinthHeightForParents(
  objects: SceneObject[],
  parentIds: string[],
): number | undefined {
  if (parentIds.length === 0) return undefined;
  const want = new Set(parentIds);
  let best = 0;
  for (const o of objects) {
    if (o.kind !== "plinth") continue;
    if (!coveringParentIds(o).some((id) => want.has(id))) continue;
    best = Math.max(best, o.height);
  }
  return best > 0 ? best : undefined;
}

/**
 * Raise thin plinths to a deeper target height; seats parent carcasses.
 * Optionally syncs matching skirting heights (Wave 10 Lane 9).
 * Returns patched plinths + any cabinets that needed a lift.
 */
export function deepenThinPlinths(
  objects: SceneObject[],
  opts?: {
    minHeightMm?: number;
    targetHeightMm?: number;
    /** When true, raise sibling skirting to the same target height. */
    syncSkirtings?: boolean;
  },
): {
  objects: SceneObject[];
  updatedPlinthIds: string[];
  seatedCabIds: string[];
  updatedSkirtingIds: string[];
} {
  const minH = opts?.minHeightMm ?? THIN_PLINTH_HEIGHT_MM;
  const target = opts?.targetHeightMm ?? DEEP_PLINTH_HEIGHT_MM;
  const updatedPlinthIds: string[] = [];
  const seatIds = new Set<string>();
  let next = objects.map((o) => {
    if (o.kind !== "plinth") return o;
    if (o.height >= minH - 0.5) return o;
    updatedPlinthIds.push(o.id);
    for (const pid of coveringParentIds(o)) seatIds.add(pid);
    return {
      ...o,
      height: target,
      sku: coveringBomCode("plinth", { deep: true }),
      name: isCoveringRun(o)
        ? o.name.replace(/\bPlinth\b/i, "Plinth")
        : o.name,
    };
  });
  if (updatedPlinthIds.length === 0) {
    return {
      objects,
      updatedPlinthIds: [],
      seatedCabIds: [],
      updatedSkirtingIds: [],
    };
  }
  const cabs = next.filter(
    (o) =>
      seatIds.has(o.id) &&
      (o.kind === "cabinet" || o.kind === "island") &&
      isBaseCabinetLike(o),
  );
  const seated = seatCabinetsOnPlinths(cabs, target);
  const seatedById = new Map(seated.map((c) => [c.id, c]));
  next = next.map((o) => seatedById.get(o.id) ?? o);

  let updatedSkirtingIds: string[] = [];
  if (opts?.syncSkirtings) {
    const synced = syncSkirtingHeightsWithPlinths(next, {
      onlyParentIds: [...seatIds],
      forceHeightMm: target,
    });
    next = synced.objects;
    updatedSkirtingIds = synced.updatedSkirtingIds;
  }

  return {
    objects: next,
    updatedPlinthIds,
    seatedCabIds: [...seatIds],
    updatedSkirtingIds,
  };
}

/**
 * Raise thin skirting / toe-kick boards to a deeper height (SK150).
 * Optionally mirrors height onto sibling plinths without reseating unless asked.
 */
export function deepenThinSkirtings(
  objects: SceneObject[],
  opts?: {
    minHeightMm?: number;
    targetHeightMm?: number;
    /** When true, also deepen sibling plinths and reseat carcasses. */
    syncWithPlinth?: boolean;
  },
): {
  objects: SceneObject[];
  updatedSkirtingIds: string[];
  updatedPlinthIds: string[];
  seatedCabIds: string[];
} {
  const minH = opts?.minHeightMm ?? THIN_SKIRTING_HEIGHT_MM;
  const target = opts?.targetHeightMm ?? DEEP_SKIRTING_HEIGHT_MM;
  const updatedSkirtingIds: string[] = [];
  const parentIds = new Set<string>();
  let next = objects.map((o) => {
    if (o.kind !== "skirting") return o;
    if (o.height >= minH - 0.5) return o;
    updatedSkirtingIds.push(o.id);
    for (const pid of coveringParentIds(o)) parentIds.add(pid);
    return {
      ...o,
      height: target,
      sku: coveringBomCode("skirting", { deep: true }),
    };
  });
  if (updatedSkirtingIds.length === 0) {
    return {
      objects,
      updatedSkirtingIds: [],
      updatedPlinthIds: [],
      seatedCabIds: [],
    };
  }

  let updatedPlinthIds: string[] = [];
  let seatedCabIds: string[] = [];
  if (opts?.syncWithPlinth) {
    const plinthResult = deepenThinPlinths(next, {
      minHeightMm: minH,
      targetHeightMm: target,
      syncSkirtings: false,
    });
    // Force sibling plinths under the same parents even if already ≥ minH.
    const forced: string[] = [];
    next = plinthResult.objects.map((o) => {
      if (o.kind !== "plinth") return o;
      if (!coveringParentIds(o).some((id) => parentIds.has(id))) return o;
      if (o.height >= target - 0.5 && o.sku === coveringBomCode("plinth", { deep: true })) {
        return o;
      }
      forced.push(o.id);
      return {
        ...o,
        height: target,
        sku: coveringBomCode("plinth", { deep: true }),
      };
    });
    updatedPlinthIds = [
      ...new Set([...plinthResult.updatedPlinthIds, ...forced]),
    ];
    if (updatedPlinthIds.length > 0 || plinthResult.seatedCabIds.length > 0) {
      const cabs = next.filter(
        (o) =>
          parentIds.has(o.id) &&
          (o.kind === "cabinet" || o.kind === "island") &&
          isBaseCabinetLike(o),
      );
      const seated = seatCabinetsOnPlinths(cabs, target);
      const seatedById = new Map(seated.map((c) => [c.id, c]));
      next = next.map((o) => seatedById.get(o.id) ?? o);
      seatedCabIds = [...parentIds];
    }
  }

  return {
    objects: next,
    updatedSkirtingIds,
    updatedPlinthIds,
    seatedCabIds,
  };
}

/**
 * Copy plinth heights onto skirting that shares parent cabinet ids.
 * When forceHeightMm is set, use that instead of each plinth's height.
 */
export function syncSkirtingHeightsWithPlinths(
  objects: SceneObject[],
  opts?: { onlyParentIds?: string[]; forceHeightMm?: number },
): { objects: SceneObject[]; updatedSkirtingIds: string[] } {
  const only =
    opts?.onlyParentIds && opts.onlyParentIds.length > 0
      ? new Set(opts.onlyParentIds)
      : null;
  const updatedSkirtingIds: string[] = [];
  const next = objects.map((o) => {
    if (o.kind !== "skirting") return o;
    const pids = coveringParentIds(o);
    if (only && !pids.some((id) => only.has(id))) return o;
    const fromPlinth =
      opts?.forceHeightMm ??
      resolvePlinthHeightForParents(objects, pids);
    if (fromPlinth == null || fromPlinth <= 0) return o;
    if (Math.abs(o.height - fromPlinth) < 0.5) return o;
    updatedSkirtingIds.push(o.id);
    const deep = fromPlinth >= DEEP_SKIRTING_HEIGHT_MM - 0.5;
    return {
      ...o,
      height: fromPlinth,
      sku: coveringBomCode("skirting", { deep }),
    };
  });
  return { objects: next, updatedSkirtingIds };
}

/** Plan/perspective cue label for a covering (SKU + run length). */
export function coveringPlanLabel(obj: SceneObject): string {
  const sku = obj.sku ?? coveringBomCode(obj.kind as CoveringKind);
  if (isCoveringRun(obj)) {
    return `${sku} · ${Math.round(obj.width)}`;
  }
  return sku;
}

/**
 * Raise base cabinets so carcass sits on plinth; keep top elevation.
 * Returns patched cabinet list (only those that needed a lift).
 */
export function seatCabinetsOnPlinths(
  cabinets: SceneObject[],
  plinthHeightMm: number,
): SceneObject[] {
  return cabinets.map((cab) => {
    if (cab.z >= plinthHeightMm - 0.5) return cab;
    const top = cab.z + cab.height;
    return {
      ...cab,
      z: plinthHeightMm,
      height: Math.max(200, top - plinthHeightMm),
    };
  });
}

/**
 * Bidirectional seat: raise or lower carcass onto plinth height; keep top.
 * Used by global plinth height sync (Wave 11 Lane 10).
 */
export function seatCabinetsToPlinthHeight(
  cabinets: SceneObject[],
  plinthHeightMm: number,
): SceneObject[] {
  return cabinets.map((cab) => {
    if (Math.abs(cab.z - plinthHeightMm) < 0.5) return cab;
    const top = cab.z + cab.height;
    return {
      ...cab,
      z: plinthHeightMm,
      height: Math.max(200, top - plinthHeightMm),
    };
  });
}

/**
 * Clamp shop/project plinth height into the drawing-defaults range.
 */
export function clampPlinthHeightMm(heightMm: number): number {
  if (!Number.isFinite(heightMm)) return DEFAULT_PLINTH_HEIGHT_MM;
  return Math.min(500, Math.max(0, Math.round(heightMm)));
}

/**
 * Apply one plinth height to every base plinth + skirting present.
 * Leaves cornice / pelmet / filler / worktop geometry untouched (run strips stay).
 * Reseats parent base carcasses onto the new height (raise or lower).
 */
export function applyGlobalPlinthHeight(
  objects: SceneObject[],
  heightMm: number,
): {
  objects: SceneObject[];
  updatedPlinthIds: string[];
  updatedSkirtingIds: string[];
  seatedCabIds: string[];
  heightMm: number;
} {
  const height = clampPlinthHeightMm(heightMm);
  const deep = height >= DEEP_PLINTH_HEIGHT_MM - 0.5;
  const plinthSku = coveringBomCode("plinth", { deep });
  const updatedPlinthIds: string[] = [];
  const seatIds = new Set<string>();

  let next = objects.map((o) => {
    if (o.kind !== "plinth") return o;
    for (const pid of coveringParentIds(o)) seatIds.add(pid);
    if (Math.abs(o.height - height) < 0.5 && o.sku === plinthSku) return o;
    updatedPlinthIds.push(o.id);
    return {
      ...o,
      height,
      sku: plinthSku,
    };
  });

  /* Force skirting (toe-kick) onto the same global height when present. */
  const skirtSynced = syncSkirtingHeightsWithPlinths(next, {
    forceHeightMm: height,
  });
  next = skirtSynced.objects;
  for (const o of next) {
    if (o.kind !== "skirting") continue;
    for (const pid of coveringParentIds(o)) seatIds.add(pid);
  }

  const cabs = next.filter(
    (o) =>
      seatIds.has(o.id) &&
      (o.kind === "cabinet" || o.kind === "island") &&
      isBaseCabinetLike(o),
  );
  const seated = seatCabinetsToPlinthHeight(cabs, height);
  const seatedById = new Map(seated.map((c) => [c.id, c]));
  const seatedCabIds = seated
    .filter((c) => {
      const prev = objects.find((o) => o.id === c.id);
      return !prev || Math.abs(prev.z - c.z) >= 0.5 || Math.abs(prev.height - c.height) >= 0.5;
    })
    .map((c) => c.id);
  next = next.map((o) => seatedById.get(o.id) ?? o);

  return {
    objects: next,
    updatedPlinthIds,
    updatedSkirtingIds: skirtSynced.updatedSkirtingIds,
    seatedCabIds,
    heightMm: height,
  };
}

function isPlinthHost(obj: SceneObject): boolean {
  return (
    (obj.kind === "cabinet" || obj.kind === "island") && isBaseCabinetLike(obj)
  );
}

export function selectBaseCabinetsForPlinths(
  objects: SceneObject[],
  selectedIds: string[],
  activeWallId: string | null,
): SceneObject[] {
  const fromSel = selectedIds
    .map((id) => objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isPlinthHost(o!));
  if (fromSel.length > 0) return fromSel;
  if (activeWallId) {
    const onWall = objects.filter(
      (o) => isPlinthHost(o) && o.wallId === activeWallId,
    );
    if (onWall.length > 0) return onWall;
  }
  return objects.filter(isPlinthHost);
}

export type CoveringReshapePatch = {
  width?: number;
  depth?: number;
  height?: number;
  trimOffsetMm?: number;
};

/**
 * Apply W×D×H and/or trim offset. For plinths with a known parent cabinet,
 * trim (recess) recomputes plan origin + depth from the carcass footprint.
 */
export function reshapeCovering(
  covering: SceneObject,
  patch: CoveringReshapePatch,
  objects: SceneObject[] = [],
): SceneObject {
  if (!isCoveringKind(covering.kind)) {
    return { ...covering, ...patch };
  }

  const next: SceneObject = { ...covering };
  if (patch.width != null && patch.width > 0) next.width = patch.width;
  if (patch.height != null && patch.height > 0) next.height = patch.height;
  if (patch.depth != null && patch.depth > 0) next.depth = patch.depth;

  const trim =
    patch.trimOffsetMm != null
      ? Math.max(0, Math.round(patch.trimOffsetMm))
      : (covering.trimOffsetMm ?? defaultTrimOffsetMm(covering.kind));
  next.trimOffsetMm = trim;

  if (covering.kind === "plinth" && patch.trimOffsetMm != null) {
    const parentId = coveringParentId(covering);
    const parent = parentId
      ? objects.find((o) => o.id === parentId)
      : undefined;
    if (parent) {
      const depth = Math.max(20, parent.depth - trim);
      const origin = localToWorld(parent.x, parent.y, parent.rotYDeg, 0, trim);
      next.x = origin.x;
      next.y = origin.y;
      next.depth = depth;
      next.width = patch.width ?? parent.width;
      next.rotYDeg = parent.rotYDeg;
    } else if (patch.depth == null) {
      // No parent: keep footprint area roughly stable when recess changes.
      const prevTrim =
        covering.trimOffsetMm ?? defaultTrimOffsetMm("plinth");
      const delta = trim - prevTrim;
      next.depth = Math.max(20, covering.depth - delta);
    }
  }

  if (covering.kind === "skirting" && patch.trimOffsetMm != null) {
    const parentId = coveringParentId(covering);
    const parent = parentId
      ? objects.find((o) => o.id === parentId)
      : undefined;
    if (parent) {
      const origin = localToWorld(parent.x, parent.y, parent.rotYDeg, 0, trim);
      next.x = origin.x;
      next.y = origin.y;
      next.width = patch.width ?? parent.width;
      next.rotYDeg = parent.rotYDeg;
      if (patch.depth == null) {
        next.depth = Math.max(
          8,
          covering.depth > 0 ? covering.depth : DEFAULT_SKIRTING_DEPTH_MM,
        );
      }
    }
  }

  if (
    (covering.kind === "cornice" || covering.kind === "lightPelmet") &&
    patch.trimOffsetMm != null &&
    patch.depth == null
  ) {
    const base =
      covering.kind === "cornice"
        ? DEFAULT_CORNICE_DEPTH_MM
        : DEFAULT_LIGHT_PELMET_DEPTH_MM;
    next.depth = Math.max(20, base + trim);
  }

  if (
    covering.kind === "filler" &&
    patch.trimOffsetMm != null &&
    patch.depth == null
  ) {
    const parentId = coveringParentId(covering);
    const parent = parentId
      ? objects.find((o) => o.id === parentId)
      : undefined;
    if (parent) {
      next.depth = Math.max(20, parent.depth - trim);
    }
  }

  // End-filler width edit: keep attached to parent left/right edge.
  if (covering.kind === "filler" && patch.width != null && patch.width > 0) {
    const parentId = coveringParentId(covering);
    const parent = parentId
      ? objects.find((o) => o.id === parentId)
      : undefined;
    const sideMatch = /(left|right)\s*$/i.exec(covering.description ?? "");
    const side = (sideMatch?.[1]?.toLowerCase() ?? null) as
      | "left"
      | "right"
      | null;
    if (parent && side) {
      const lx = side === "left" ? -next.width : parent.width;
      const origin = localToWorld(parent.x, parent.y, parent.rotYDeg, lx, 0);
      next.x = origin.x;
      next.y = origin.y;
      next.rotYDeg = parent.rotYDeg;
      next.depth = patch.depth ?? parent.depth;
      next.height = patch.height ?? parent.height;
      next.z = parent.z;
    }
  }

  return next;
}

/** Apply catalog finish color + id; optionally mark cabinet front as veneered. */
export function applyFinishToObject(
  obj: SceneObject,
  finish: { id: string; color: string },
  opts?: { veneer?: boolean },
): SceneObject {
  const veneer =
    opts?.veneer ??
    (obj.kind === "cabinet" || obj.kind === "island" ? true : obj.veneer);
  return {
    ...obj,
    finishId: finish.id,
    color: finish.color,
    ...(veneer != null ? { veneer } : {}),
  };
}

/** Assign catalogue SKU / dims onto a covering (keeps covering kind). */
export function assignCoveringCatalogCode(
  covering: SceneObject,
  article: {
    code: string;
    description: string;
    width: number;
    height: number;
    depth: number;
    color: string;
    kind?: SceneObjectKind;
  },
): SceneObject {
  const kind =
    article.kind && isCoveringKind(article.kind)
      ? article.kind
      : covering.kind;
  return {
    ...covering,
    kind,
    sku: article.code,
    name: article.description.replace(/\.$/, ""),
    description: covering.description?.startsWith(
      article.description.split(" ")[0] ?? "",
    )
      ? covering.description
      : article.description,
    width: article.width > 0 ? article.width : covering.width,
    height: article.height > 0 ? article.height : covering.height,
    depth: article.depth > 0 ? article.depth : covering.depth,
    color: article.color || covering.color,
  };
}

/* ─── Feature panels / dado / picture rails / wall skirting ─────────── */

export const DEFAULT_DADO_HEIGHT_FROM_FLOOR_MM = 900;
export const DEFAULT_DADO_PROFILE_HEIGHT_MM = 80;
export const DEFAULT_DADO_PROFILE_DEPTH_MM = 20;

export const DEFAULT_PICTURE_RAIL_DROP_FROM_CEILING_MM = 300;
export const DEFAULT_PICTURE_RAIL_PROFILE_HEIGHT_MM = 40;
export const DEFAULT_PICTURE_RAIL_PROFILE_DEPTH_MM = 25;

export const DEFAULT_FEATURE_PANEL_WIDTH_MM = 600;
export const DEFAULT_FEATURE_PANEL_HEIGHT_MM = 900;
export const DEFAULT_FEATURE_PANEL_Z_MM = 900;
export const DEFAULT_FEATURE_PANEL_DEPTH_MM = 15;

/** Wall skirting board (RE HasSkirting) — independent of covering SK100/SK150. */
export const DEFAULT_WALL_SKIRTING_HEIGHT_MM = 100;
export const DEEP_WALL_SKIRTING_HEIGHT_MM = 150;
export const DEFAULT_WALL_SKIRTING_DEPTH_MM = 18;

export const DEFAULT_WALL_FEATURE_SKUS: Record<WallFeatureKind, string> = {
  featurePanel: "FP-600x900",
  dadoRail: "DR-80",
  pictureRail: "PR-40",
  wallSkirting: "WS-100",
};

export const WALL_FEATURE_KINDS: readonly WallFeatureKind[] = [
  "featurePanel",
  "dadoRail",
  "pictureRail",
  "wallSkirting",
] as const;

export function isWallFeatureKind(kind: string): kind is WallFeatureKind {
  return (
    kind === "featurePanel" ||
    kind === "dadoRail" ||
    kind === "pictureRail" ||
    kind === "wallSkirting"
  );
}

export function wallFeatureDefaultFinish(kind: WallFeatureKind): FinishRef {
  if (kind === "featurePanel") {
    return { materialId: "paint-warm" };
  }
  return { materialId: "wood-oak" };
}

function wallLen(wall: Wall): number {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

export type WallFeatureBuildOpts = {
  id?: string;
  alongMm?: number;
  widthMm?: number;
  zMm?: number;
  heightMm?: number;
  depthMm?: number;
  finish?: FinishRef;
  sku?: string;
  finishId?: string;
  color?: string;
  name?: string;
  description?: string;
  roomHeightMm?: number;
};

/** Build a wall feature placed on a wall (defaults vary by kind). */
export function buildWallFeatureOnWall(
  wall: Wall,
  kind: WallFeatureKind,
  opts?: WallFeatureBuildOpts,
): WallFeature {
  const len = wallLen(wall);
  const roomH = opts?.roomHeightMm ?? wall.height ?? 2500;
  let alongMm = opts?.alongMm;
  let widthMm = opts?.widthMm;
  let zMm = opts?.zMm;
  let heightMm = opts?.heightMm;
  let depthMm = opts?.depthMm;
  let sku = opts?.sku ?? DEFAULT_WALL_FEATURE_SKUS[kind];

  if (kind === "dadoRail") {
    heightMm = heightMm ?? DEFAULT_DADO_PROFILE_HEIGHT_MM;
    depthMm = depthMm ?? DEFAULT_DADO_PROFILE_DEPTH_MM;
    zMm = zMm ?? Math.max(0, DEFAULT_DADO_HEIGHT_FROM_FLOOR_MM - heightMm / 2);
    alongMm = alongMm ?? 0;
    widthMm = widthMm ?? Math.max(100, len);
  } else if (kind === "pictureRail") {
    heightMm = heightMm ?? DEFAULT_PICTURE_RAIL_PROFILE_HEIGHT_MM;
    depthMm = depthMm ?? DEFAULT_PICTURE_RAIL_PROFILE_DEPTH_MM;
    const top =
      roomH - DEFAULT_PICTURE_RAIL_DROP_FROM_CEILING_MM;
    zMm = zMm ?? Math.max(0, top - heightMm);
    alongMm = alongMm ?? 0;
    widthMm = widthMm ?? Math.max(100, len);
  } else if (kind === "wallSkirting") {
    heightMm = heightMm ?? DEFAULT_WALL_SKIRTING_HEIGHT_MM;
    depthMm = depthMm ?? DEFAULT_WALL_SKIRTING_DEPTH_MM;
    zMm = zMm ?? 0;
    alongMm = alongMm ?? 0;
    widthMm = widthMm ?? Math.max(100, len);
  } else {
    heightMm = heightMm ?? DEFAULT_FEATURE_PANEL_HEIGHT_MM;
    depthMm = depthMm ?? DEFAULT_FEATURE_PANEL_DEPTH_MM;
    zMm = zMm ?? DEFAULT_FEATURE_PANEL_Z_MM;
    widthMm = widthMm ?? DEFAULT_FEATURE_PANEL_WIDTH_MM;
    alongMm =
      alongMm ?? Math.max(0, (len - widthMm) / 2);
  }

  const finish = opts?.finish ?? wallFeatureDefaultFinish(kind);
  const label = WALL_FEATURE_KIND_LABELS[kind];
  const idPrefix =
    kind === "featurePanel"
      ? "fpanel"
      : kind === "wallSkirting"
        ? "wskirt"
        : kind;
  return {
    id: opts?.id ?? stampId(idPrefix),
    kind,
    name: opts?.name ?? `${label} (${wall.name})`,
    wallId: wall.id,
    alongMm: Math.max(0, alongMm ?? 0),
    widthMm: Math.max(20, widthMm ?? 100),
    zMm: Math.max(0, zMm ?? 0),
    heightMm: Math.max(10, heightMm ?? 40),
    depthMm: Math.max(2, depthMm ?? 15),
    finish,
    sku,
    ...(opts?.finishId ? { finishId: opts.finishId } : {}),
    ...(opts?.color ? { color: opts.color } : {}),
    description:
      opts?.description ??
      `${label} on ${wall.name}`,
  };
}

/**
 * Wall skirting board segments along a wall, gapped for floor-band openings
 * (doors / floor niches). Height/depth/finish are independent of covering
 * toe-kick skirting (`kind: "skirting"`).
 */
export function buildWallSkirtingSegmentsOnWall(
  wall: Wall,
  objects: SceneObject[],
  opts?: WallFeatureBuildOpts,
): WallFeature[] {
  const heightMm = opts?.heightMm ?? DEFAULT_WALL_SKIRTING_HEIGHT_MM;
  const depthMm = opts?.depthMm ?? DEFAULT_WALL_SKIRTING_DEPTH_MM;
  const solids = wallFloorBandSolidSegments(wall, objects, heightMm);
  if (solids.length === 0) return [];
  return solids
    .filter((s) => s.t1 - s.t0 >= 20)
    .map((s, i) =>
      buildWallFeatureOnWall(wall, "wallSkirting", {
        ...opts,
        id: opts?.id ? `${opts.id}-${i}` : undefined,
        alongMm: s.t0,
        widthMm: s.t1 - s.t0,
        zMm: 0,
        heightMm,
        depthMm,
        name:
          opts?.name ??
          (solids.length > 1
            ? `Wall skirting (${wall.name}) · ${i + 1}`
            : undefined),
      }),
    );
}

/**
 * Visible along-wall spans for plan/elev/3D. Wall skirting re-gaps against
 * current floor-band openings so doors stay clear after later edits.
 */
export function wallFeatureDrawSpans(
  wall: Wall,
  feature: Pick<
    WallFeature,
    "kind" | "alongMm" | "widthMm" | "heightMm"
  >,
  objects: SceneObject[],
): Array<{ alongMm: number; widthMm: number }> {
  const feat0 = Math.max(0, feature.alongMm);
  const feat1 = feat0 + Math.max(1, feature.widthMm);
  if (feature.kind !== "wallSkirting") {
    return [{ alongMm: feat0, widthMm: Math.max(1, feature.widthMm) }];
  }
  const solids = wallFloorBandSolidSegments(
    wall,
    objects,
    feature.heightMm,
  );
  const spans: Array<{ alongMm: number; widthMm: number }> = [];
  for (const s of solids) {
    const a = Math.max(feat0, s.t0);
    const b = Math.min(feat1, s.t1);
    if (b - a >= 1) spans.push({ alongMm: a, widthMm: b - a });
  }
  return spans;
}

/** Assign catalogue code / profile dims onto a wall feature. */
export function assignWallFeatureCatalogCode(
  feature: WallFeature,
  article: {
    code: string;
    description: string;
    width: number;
    height: number;
    depth: number;
    color: string;
  },
): WallFeature {
  const profileKinds =
    feature.kind === "dadoRail" ||
    feature.kind === "pictureRail" ||
    feature.kind === "wallSkirting";
  return {
    ...feature,
    sku: article.code,
    name: article.description.replace(/\.$/, ""),
    description: article.description,
    // Rails / wall skirting keep wall span; only profile H/D update.
    heightMm:
      article.height > 0 && profileKinds
        ? article.height
        : feature.kind === "featurePanel" && article.height > 0
          ? article.height
          : feature.heightMm,
    depthMm: article.depth > 0 ? article.depth : feature.depthMm,
    widthMm:
      feature.kind === "featurePanel" && article.width > 0
        ? article.width
        : feature.widthMm,
    // Wall skirting stays on the floor when height changes.
    zMm: feature.kind === "wallSkirting" ? 0 : feature.zMm,
    color: article.color || feature.color,
  };
}

/** Plan-space strip for a wall feature (same geometry model as tile areas). */
export function wallFeaturePlanQuad(
  wall: Wall,
  feature: Pick<WallFeature, "alongMm" | "widthMm" | "depthMm">,
): { x: number; y: number; width: number; height: number; angleDeg: number } | null {
  const len = wallLen(wall);
  if (len < 1) return null;
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  const nx = -uy;
  const ny = ux;
  const along = Math.max(0, Math.min(len, feature.alongMm));
  const width = Math.max(1, Math.min(len - along, feature.widthMm));
  const inset = wall.thickness / 2 + feature.depthMm / 2;
  const x0 = wall.start.x + along * ux + nx * inset;
  const y0 = wall.start.y + along * uy + ny * inset;
  const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
  return {
    x: x0,
    y: y0,
    width,
    height: Math.max(feature.depthMm, 12),
    angleDeg: ang,
  };
}
