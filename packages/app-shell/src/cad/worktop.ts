/** Worktop geometry helpers (clean-room; mm units). */

import { CATALOG_ARTICLES } from "./catalogBrowserData.js";
import { planFootprint } from "./worktopLayout.js";
import type {
  SceneObject,
  Vec2,
  Wall,
  WorktopCutout,
  WorktopCutoutPresetKind,
  WorktopCutoutPurpose,
  WorktopEdgeProfile,
  WorktopEdgeProfileKind,
  WorktopJoint,
  WorktopJointStyle,
  WorktopSideboard,
  WorktopSideboardEdge,
  WorktopSplashAssignment,
  WorktopSplashMode,
  WorktopWaterfall,
  WorktopWaterfallEdge,
} from "./sceneTypes.js";

export const DEFAULT_WORKTOP_THICKNESS_MM = 38;
/** Front overhang past cabinet face (mm). */
export const WORKTOP_OVERHANG_MM = 20;
/** Max gap (mm) between worktop AABBs to treat as a joint. */
export const WORKTOP_JOINT_GAP_MM = 4;
/** Min shared edge length (mm) to emit a joint. */
export const WORKTOP_JOINT_MIN_LEN_MM = 80;
/** Max plan gap (mm) between base cabinets to treat as one contiguous bank. */
export const CABINET_BANK_GAP_MM = 40;
/** Min shared abut length (mm) for cabinet bank adjacency. */
export const CABINET_BANK_MIN_OVERLAP_MM = 80;
/** Default sideboard / upstand rise above worktop top (mm). */
export const DEFAULT_SIDEBOARD_HEIGHT_MM = 100;
/** Default outward overhang of a sideboard strip (mm). */
export const DEFAULT_SIDEBOARD_OVERHANG_MM = 20;
/** Default dovetail finger / overlap depth (mm). */
export const DEFAULT_DOVETAIL_OVERLAP_MM = 25;
/** Max plan distance (mm) from a worktop edge to a wall to treat as wall-backed. */
export const SIDEBOARD_WALL_PROXIMITY_MM = 80;

export function isBaseCabinetLike(obj: SceneObject): boolean {
  if (obj.kind === "worktop") return false;
  if (
    obj.kind === "hood" ||
    obj.kind === "door" ||
    obj.kind === "window" ||
    obj.kind === "niche" ||
    obj.kind === "annotation" ||
    obj.kind === "plinth" ||
    obj.kind === "skirting" ||
    obj.kind === "filler" ||
    obj.kind === "cornice" ||
    obj.kind === "lightPelmet" ||
    obj.kind === "mesh"
  ) {
    return false;
  }
  if (obj.kind === "cabinet" || obj.kind === "island") return obj.z < 400;
  if (obj.kind === "appliance") return obj.z < 400 && obj.height <= 1000;
  return false;
}

/** Axis-aligned world AABB of a scene object footprint. */
export function objectPlanAabb(obj: SceneObject): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (obj.outline && obj.outline.length >= 3) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of obj.outline) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    return { minX, minY, maxX, maxY };
  }
  const rad = (obj.rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Vec2[] = [
    { x: 0, y: 0 },
    { x: obj.width, y: 0 },
    { x: obj.width, y: obj.depth },
    { x: 0, y: obj.depth },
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

export function rectOutline(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): Vec2[] {
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
}

/** Union AABB of cabinets + optional overhang on all sides. */
export function spanCabinetsBounds(
  cabinets: SceneObject[],
  overhangMm = WORKTOP_OVERHANG_MM,
): { minX: number; minY: number; maxX: number; maxY: number; zTop: number } | null {
  if (cabinets.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let zTop = 0;
  for (const c of cabinets) {
    const a = objectPlanAabb(c);
    minX = Math.min(minX, a.minX);
    minY = Math.min(minY, a.minY);
    maxX = Math.max(maxX, a.maxX);
    maxY = Math.max(maxY, a.maxY);
    zTop = Math.max(zTop, c.z + c.height);
  }
  return {
    minX: minX - overhangMm,
    minY: minY - overhangMm,
    maxX: maxX + overhangMm,
    maxY: maxY + overhangMm,
    zTop,
  };
}

export function buildWorktopObject(opts: {
  id?: string;
  name?: string;
  sku?: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  z: number;
  thicknessMm?: number;
  outline?: Vec2[];
  color?: string;
  finishId?: string;
  cutouts?: WorktopCutout[];
  joints?: WorktopJoint[];
  waterfalls?: WorktopWaterfall[];
  sideboards?: WorktopSideboard[];
}): SceneObject {
  const thickness = opts.thicknessMm ?? DEFAULT_WORKTOP_THICKNESS_MM;
  const minX = Math.min(opts.minX, opts.maxX);
  const minY = Math.min(opts.minY, opts.maxY);
  const maxX = Math.max(opts.minX, opts.maxX);
  const maxY = Math.max(opts.minY, opts.maxY);
  const width = Math.max(1, maxX - minX);
  const depth = Math.max(1, maxY - minY);
  const outline = opts.outline ?? rectOutline(minX, minY, maxX, maxY);
  const stamp = Date.now().toString(36);
  return {
    id: opts.id ?? `worktop-${stamp}`,
    kind: "worktop",
    name: opts.name ?? "Worktop",
    sku: opts.sku ?? "WT38",
    description: `Worktop ${Math.round(width)}×${Math.round(depth)}×${thickness}`,
    wallId: null,
    x: minX,
    y: minY,
    z: opts.z,
    width,
    depth,
    height: thickness,
    rotYDeg: 0,
    color: opts.color ?? "#6e757c",
    ...(opts.finishId ? { finishId: opts.finishId } : {}),
    outline,
    cutouts: opts.cutouts ?? [],
    joints: opts.joints ?? [],
    waterfalls: opts.waterfalls ?? [],
    sideboards: opts.sideboards ?? [],
  };
}

export const WATERFALL_EDGE_LABELS: Record<WorktopWaterfallEdge, string> = {
  minX: "Left (−X)",
  maxX: "Right (+X)",
  minY: "Front (−Y)",
  maxY: "Back (+Y)",
};

/** Default drop reaches the floor from the worktop top face. */
export function defaultWaterfallDropHeightMm(worktop: SceneObject): number {
  return Math.max(120, Math.round(worktop.z + worktop.height));
}

export function waterfallThicknessMm(
  worktop: SceneObject,
  wf: WorktopWaterfall,
): number {
  return Math.max(8, wf.thicknessMm ?? worktop.height);
}

/**
 * Plan strip for a waterfall: thin rectangle just outside the parent edge so
 * the drop reads clearly against the horizontal slab.
 */
export function waterfallPlanFootprint(
  worktop: SceneObject,
  wf: WorktopWaterfall,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const box = objectPlanAabb(worktop);
  const t = waterfallThicknessMm(worktop, wf);
  switch (wf.edge) {
    case "minX":
      return {
        minX: box.minX - t,
        minY: box.minY,
        maxX: box.minX,
        maxY: box.maxY,
      };
    case "maxX":
      return {
        minX: box.maxX,
        minY: box.minY,
        maxX: box.maxX + t,
        maxY: box.maxY,
      };
    case "minY":
      return {
        minX: box.minX,
        minY: box.minY - t,
        maxX: box.maxX,
        maxY: box.minY,
      };
    case "maxY":
      return {
        minX: box.minX,
        minY: box.maxY,
        maxX: box.maxX,
        maxY: box.maxY + t,
      };
  }
}

export function buildWorktopWaterfall(
  worktop: SceneObject,
  edge: WorktopWaterfallEdge,
  opts?: { dropHeightMm?: number; thicknessMm?: number; id?: string },
): WorktopWaterfall {
  return {
    id: opts?.id ?? `wf-${edge}-${Date.now().toString(36)}`,
    edge,
    dropHeightMm: Math.max(
      40,
      opts?.dropHeightMm ?? defaultWaterfallDropHeightMm(worktop),
    ),
    thicknessMm: opts?.thicknessMm ?? worktop.height,
  };
}

/**
 * World-mm box for a waterfall slab (perspective). Top flush with worktop top.
 */
export function waterfallWorldBox(
  worktop: SceneObject,
  wf: WorktopWaterfall,
): {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
} {
  const fp = waterfallPlanFootprint(worktop, wf);
  const drop = Math.max(40, wf.dropHeightMm);
  const top = worktop.z + worktop.height;
  return {
    x: fp.minX,
    y: fp.minY,
    z: top - drop,
    width: Math.max(1, fp.maxX - fp.minX),
    depth: Math.max(1, fp.maxY - fp.minY),
    height: drop,
  };
}

function cabinetsAbut(
  a: SceneObject,
  b: SceneObject,
  gapTol: number,
  minOverlap: number,
): boolean {
  if (a.id === b.id) return false;
  const A = objectPlanAabb(a);
  const B = objectPlanAabb(b);
  // Touching / near on X with Y overlap
  if (near(A.maxX, B.minX, gapTol) || near(B.maxX, A.minX, gapTol)) {
    const y0 = Math.max(A.minY, B.minY);
    const y1 = Math.min(A.maxY, B.maxY);
    if (y1 - y0 >= minOverlap) return true;
  }
  // Touching / near on Y with X overlap
  if (near(A.maxY, B.minY, gapTol) || near(B.maxY, A.minY, gapTol)) {
    const x0 = Math.max(A.minX, B.minX);
    const x1 = Math.min(A.maxX, B.maxX);
    if (x1 - x0 >= minOverlap) return true;
  }
  // Also treat overlapping footprints as contiguous (island abut / slight overlap).
  if (aabbsOverlap(A, B, gapTol)) {
    const ox = Math.min(A.maxX, B.maxX) - Math.max(A.minX, B.minX);
    const oy = Math.min(A.maxY, B.maxY) - Math.max(A.minY, B.minY);
    if (ox >= minOverlap || oy >= minOverlap) return true;
  }
  return false;
}

/**
 * Group base cabinets into contiguous banks (union-find on AABB adjacency).
 * Banks are sorted left→right / bottom→top for stable naming.
 */
export function clusterContiguousCabinetBanks(
  cabinets: SceneObject[],
  gapTol = CABINET_BANK_GAP_MM,
  minOverlap = CABINET_BANK_MIN_OVERLAP_MM,
  canJoin?: (a: SceneObject, b: SceneObject) => boolean,
): SceneObject[][] {
  if (cabinets.length === 0) return [];
  const parent = new Map<string, string>();
  for (const c of cabinets) parent.set(c.id, c.id);
  const find = (id: string): string => {
    let p = parent.get(id)!;
    while (p !== parent.get(p)) p = parent.get(p)!;
    parent.set(id, p);
    return p;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (let i = 0; i < cabinets.length; i++) {
    for (let j = i + 1; j < cabinets.length; j++) {
      if (canJoin
        ? canJoin(cabinets[i]!, cabinets[j]!)
        : cabinetsAbut(cabinets[i]!, cabinets[j]!, gapTol, minOverlap)) {
        union(cabinets[i]!.id, cabinets[j]!.id);
      }
    }
  }
  const groups = new Map<string, SceneObject[]>();
  for (const c of cabinets) {
    const root = find(c.id);
    const list = groups.get(root) ?? [];
    list.push(c);
    groups.set(root, list);
  }
  const banks = [...groups.values()];
  for (const bank of banks) {
    bank.sort((a, b) => a.x - b.x || a.y - b.y);
  }
  banks.sort((a, b) => {
    const aa = objectPlanAabb(a[0]!);
    const bb = objectPlanAabb(b[0]!);
    return aa.minX - bb.minX || aa.minY - bb.minY;
  });
  return banks;
}

/** Cabinet runs only share a slab when their ends, fronts and top heights agree. */
export function worktopCabinetsAlign(a: SceneObject, b: SceneObject): boolean {
  const angle = Math.abs((((a.rotYDeg - b.rotYDeg) % 360) + 540) % 360 - 180);
  if (angle > 0.1 || Math.abs(a.z + a.height - b.z - b.height) > 0.5) return false;
  const rad = a.rotYDeg * Math.PI / 180;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const along = dx * Math.cos(rad) + dy * Math.sin(rad);
  const depth = -dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(depth + b.depth - a.depth) <= 0.5 &&
    (Math.abs(along - a.width) <= 0.5 || Math.abs(along + b.width) <= 0.5);
}

function orientedWorktopBounds(bank: SceneObject[], overhang: number) {
  const first = bank[0]!;
  const radians = first.rotYDeg * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const points = bank.flatMap(planFootprint).map((point) => {
    const x = point.x - first.x;
    const y = point.y - first.y;
    return { x: x * cos + y * sin, y: -x * sin + y * cos };
  });
  const loX = Math.min(...points.map((p) => p.x)) - overhang;
  const hiX = Math.max(...points.map((p) => p.x)) + overhang;
  const loY = Math.min(...points.map((p) => p.y)) - overhang;
  const hiY = Math.max(...points.map((p) => p.y)) + overhang;
  const outline = rectOutline(loX, loY, hiX, hiY).map(({ x, y }) => ({
    x: first.x + x * cos - y * sin,
    y: first.y + x * sin + y * cos,
  }));
  return {
    minX: Math.min(...outline.map((p) => p.x)),
    maxX: Math.max(...outline.map((p) => p.x)),
    minY: Math.min(...outline.map((p) => p.y)),
    maxY: Math.max(...outline.map((p) => p.y)),
    zTop: Math.max(...bank.map((object) => object.z + object.height)),
    outline,
    length: hiX - loX,
    depth: hiY - loY,
  };
}

/** True when an existing worktop already covers most of the bank footprint. */
export function bankHasCoveringWorktop(
  bank: SceneObject[],
  objects: SceneObject[],
  coverage = 0.55,
): boolean {
  const bounds = spanCabinetsBounds(bank, 0);
  if (!bounds) return false;
  const bankArea =
    Math.max(1, bounds.maxX - bounds.minX) *
    Math.max(1, bounds.maxY - bounds.minY);
  for (const o of objects) {
    if (o.kind !== "worktop") continue;
    const a = objectPlanAabb(o);
    const ox = Math.min(a.maxX, bounds.maxX) - Math.max(a.minX, bounds.minX);
    const oy = Math.min(a.maxY, bounds.maxY) - Math.max(a.minY, bounds.minY);
    if (ox <= 0 || oy <= 0) continue;
    if ((ox * oy) / bankArea >= coverage) return true;
  }
  return false;
}

/**
 * Build one worktop per contiguous cabinet bank (skipping banks that already
 * have covering worktops). Caller should run joint recompute on the result.
 */
export function buildWorktopsForCabinetBanks(
  cabinets: SceneObject[],
  existingObjects: SceneObject[],
  opts?: {
    overhangMm?: number;
    skipCovered?: boolean;
    thicknessMm?: number;
    sku?: string;
    color?: string;
    alignedOnly?: boolean;
    modelSize?: { width: number; depth: number; height: number };
  },
): SceneObject[] {
  const overhang = opts?.overhangMm ?? WORKTOP_OVERHANG_MM;
  const skipCovered = opts?.skipCovered !== false;
  const banks = clusterContiguousCabinetBanks(
    cabinets, undefined, undefined, opts?.alignedOnly ? worktopCabinetsAlign : undefined,
  );
  const stamp = Date.now().toString(36);
  const created: SceneObject[] = [];
  let idx = 0;
  for (const bank of banks) {
    if (skipCovered && bankHasCoveringWorktop(bank, existingObjects)) continue;
    const oriented = opts?.alignedOnly ? orientedWorktopBounds(bank, overhang) : null;
    const bounds = oriented ?? spanCabinetsBounds(bank, overhang);
    if (!bounds) continue;
    idx += 1;
    const worktop = buildWorktopObject({
        id: `worktop-run-${stamp}-${idx}`,
        name:
          bank.length === 1
            ? `Worktop (${bank[0]!.name})`
            : `Worktop run (${bank.length} units)`,
        minX: bounds.minX,
        minY: bounds.minY,
        maxX: bounds.maxX,
        maxY: bounds.maxY,
        z: bounds.zTop,
        thicknessMm: opts?.thicknessMm,
        sku: opts?.sku,
        color: opts?.color,
        outline: oriented?.outline,
    });
    if (opts?.alignedOnly && oriented) {
      const model = opts.modelSize;
      if (!model || oriented.length > model.width + 0.5 ||
          oriented.depth > model.depth + 0.5 || Math.abs(worktop.height - model.height) > 0.5) {
        delete worktop.sku;
      }
      worktop.cutouts = existingObjects
        .filter((object) => Math.abs(object.z + object.height - worktop.z) <= 100 && isCutoutEligibleObject(object))
        .flatMap((object) => {
          const cutout = cutoutFromApplianceFootprint(worktop, object);
          return cutout ? [cutout] : [];
        });
    }
    created.push(worktop);
  }
  return created;
}

/** Resolve Sink / Cooktops purpose from catalog SKU or name heuristics. */
export function resolveCutoutPurpose(
  obj: SceneObject,
): WorktopCutoutPurpose | null {
  if (obj.sku) {
    const article = CATALOG_ARTICLES.find((a) => a.code === obj.sku);
    if (article?.purpose === "Sink" || article?.purpose === "Cooktops") {
      return article.purpose;
    }
  }
  const blob = `${obj.name} ${obj.description ?? ""} ${obj.sku ?? ""}`.toLowerCase();
  if (/\b(sink|bowl|basin)\b/.test(blob)) return "Sink";
  if (/\b(hob|cooktop|cook top|induction|gas hob)\b/.test(blob)) {
    return "Cooktops";
  }
  return null;
}

export function isCutoutEligibleObject(obj: SceneObject): boolean {
  // Cabinets with purpose "Sink" are bases, not bowls — use the appliance/bowl.
  if (
    obj.kind === "worktop" ||
    obj.kind === "wall" ||
    obj.kind === "door" ||
    obj.kind === "cabinet" ||
    obj.kind === "island" ||
    obj.kind === "hood" ||
    obj.kind === "plinth" ||
    obj.kind === "skirting" ||
    obj.kind === "filler" ||
    obj.kind === "cornice" ||
    obj.kind === "lightPelmet" ||
    obj.kind === "mesh" ||
    obj.kind === "annotation"
  ) {
    return false;
  }
  return resolveCutoutPurpose(obj) != null;
}

function aabbsOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
  pad = 0,
): boolean {
  return (
    a.minX < b.maxX + pad &&
    a.maxX > b.minX - pad &&
    a.minY < b.maxY + pad &&
    a.maxY > b.minY - pad
  );
}

function clipRectToWorktop(
  cut: { minX: number; minY: number; maxX: number; maxY: number },
  wt: SceneObject,
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const wtBox = objectPlanAabb(wt);
  const minX = Math.max(cut.minX, wtBox.minX);
  const minY = Math.max(cut.minY, wtBox.minY);
  const maxX = Math.min(cut.maxX, wtBox.maxX);
  const maxY = Math.min(cut.maxY, wtBox.maxY);
  if (maxX - minX < 40 || maxY - minY < 40) return null;
  return { minX, minY, maxX, maxY };
}

/** Build a cut-out rect from an appliance / sink footprint (clipped to worktop). */
export function cutoutFromApplianceFootprint(
  worktop: SceneObject,
  appliance: SceneObject,
): WorktopCutout | null {
  const purpose = resolveCutoutPurpose(appliance);
  if (!purpose) return null;
  const footprint = objectPlanAabb(appliance);
  // Slight inset so the cut-out sits inside the appliance rim.
  const inset = purpose === "Sink" ? 40 : 20;
  const raw = {
    minX: footprint.minX + inset,
    minY: footprint.minY + inset,
    maxX: footprint.maxX - inset,
    maxY: footprint.maxY - inset,
  };
  if (raw.maxX - raw.minX < 50 || raw.maxY - raw.minY < 50) {
    // Fall back to full footprint when appliance is small.
    const clipped = clipRectToWorktop(footprint, worktop);
    if (!clipped) return null;
    return {
      id: `cutout-${Date.now().toString(36)}`,
      ...clipped,
      purpose,
      sourceObjectId: appliance.id,
    };
  }
  const clipped = clipRectToWorktop(raw, worktop);
  if (!clipped) return null;
  return {
    id: `cutout-${Date.now().toString(36)}`,
    ...clipped,
    purpose,
    sourceObjectId: appliance.id,
  };
}

/* ─── Wave 11 · Lane 2 — sink/hob cut-out library presets ─── */

export const WORKTOP_CUTOUT_HONESTY =
  "Local sink/hob cut-out library — not manufacturer CNC / template catalogue.";

/** Built-in sink/hob cut-out catalogue row. */
export type WorktopCutoutPreset = {
  id: WorktopCutoutPresetKind;
  label: string;
  purpose: WorktopCutoutPurpose;
  code: string;
  /** Clear opening width (mm). */
  widthMm: number;
  /** Clear opening depth (mm). */
  depthMm: number;
  listPrice?: number;
  description?: string;
  /** Double-bowl divider cue in plan (sink-double). */
  bowlDivider?: boolean;
};

/**
 * Local sink/hob cut-out presets (single/double sink, hob 600/750).
 * Honesty: demo sizes — not manufacturer template library.
 */
export const WORKTOP_CUTOUT_CATALOGUE: readonly WorktopCutoutPreset[] = [
  {
    id: "sink-single",
    label: "Sink single",
    purpose: "Sink",
    code: "WT-CUT-SNK1",
    widthMm: 450,
    depthMm: 400,
    listPrice: 35,
    description: "Single-bowl sink cut-out 450×400",
  },
  {
    id: "sink-double",
    label: "Sink double",
    purpose: "Sink",
    code: "WT-CUT-SNK2",
    widthMm: 790,
    depthMm: 460,
    listPrice: 48,
    description: "Double-bowl sink cut-out 790×460",
    bowlDivider: true,
  },
  {
    id: "hob-600",
    label: "Hob 600",
    purpose: "Cooktops",
    code: "WT-CUT-HB600",
    widthMm: 560,
    depthMm: 490,
    listPrice: 28,
    description: "Hob cut-out for 600 mm appliance 560×490",
  },
  {
    id: "hob-750",
    label: "Hob 750",
    purpose: "Cooktops",
    code: "WT-CUT-HB750",
    widthMm: 710,
    depthMm: 490,
    listPrice: 32,
    description: "Hob cut-out for 750 mm appliance 710×490",
  },
];

export function getCutoutPreset(
  id: string | null | undefined,
): WorktopCutoutPreset | undefined {
  if (!id) return undefined;
  return WORKTOP_CUTOUT_CATALOGUE.find((p) => p.id === id);
}

/**
 * Place a catalogue cut-out centred on the worktop AABB (optionally offset).
 * Clipped to the worktop; returns null when the opening cannot fit.
 */
export function cutoutFromPreset(
  worktop: SceneObject,
  presetId: string,
  opts?: { centerX?: number; centerY?: number; id?: string },
): WorktopCutout | null {
  if (worktop.kind !== "worktop") return null;
  const preset = getCutoutPreset(presetId);
  if (!preset) return null;
  const box = objectPlanAabb(worktop);
  const cx = opts?.centerX ?? (box.minX + box.maxX) / 2;
  const cy = opts?.centerY ?? (box.minY + box.maxY) / 2;
  const halfW = preset.widthMm / 2;
  const halfD = preset.depthMm / 2;
  const raw = {
    minX: cx - halfW,
    minY: cy - halfD,
    maxX: cx + halfW,
    maxY: cy + halfD,
  };
  const clipped = clipRectToWorktop(raw, worktop);
  if (!clipped) return null;
  // Require most of the opening to survive clipping (avoid tiny remnants).
  const keptW = clipped.maxX - clipped.minX;
  const keptD = clipped.maxY - clipped.minY;
  if (keptW < preset.widthMm * 0.55 || keptD < preset.depthMm * 0.55) {
    return null;
  }
  return {
    id: opts?.id ?? `cutout-${Date.now().toString(36)}`,
    ...clipped,
    purpose: preset.purpose,
    presetId: preset.id,
    code: preset.code,
    label: preset.label,
  };
}

/** Plan cue geometry for a cut-out (divider / hob inset / label anchor). */
export function cutoutPlanCue(cutout: WorktopCutout): {
  divider?: { a: Vec2; b: Vec2 };
  inset?: { minX: number; minY: number; maxX: number; maxY: number };
  label: string;
  cx: number;
  cy: number;
} {
  const w = cutout.maxX - cutout.minX;
  const d = cutout.maxY - cutout.minY;
  const cx = (cutout.minX + cutout.maxX) / 2;
  const cy = (cutout.minY + cutout.maxY) / 2;
  const preset = getCutoutPreset(cutout.presetId);
  const label =
    cutout.label ??
    preset?.label ??
    (cutout.purpose === "Sink" ? "Sink" : "Hob");
  const cue: {
    divider?: { a: Vec2; b: Vec2 };
    inset?: { minX: number; minY: number; maxX: number; maxY: number };
    label: string;
    cx: number;
    cy: number;
  } = { label, cx, cy };
  if (preset?.bowlDivider || cutout.presetId === "sink-double") {
    cue.divider = {
      a: { x: cx, y: cutout.minY + Math.min(20, d * 0.08) },
      b: { x: cx, y: cutout.maxY - Math.min(20, d * 0.08) },
    };
  }
  if (cutout.purpose === "Cooktops") {
    const inset = Math.min(28, w * 0.08, d * 0.08);
    cue.inset = {
      minX: cutout.minX + inset,
      minY: cutout.minY + inset,
      maxX: cutout.maxX - inset,
      maxY: cutout.maxY - inset,
    };
  }
  return cue;
}

/** BOM / option codes contributed by cut-out presets on a worktop. */
export function worktopCutoutBomCodes(worktop: SceneObject): string[] {
  const codes: string[] = [];
  for (const c of worktop.cutouts ?? []) {
    if (c.code) codes.push(c.code);
  }
  return codes;
}

/** Catalogue rows suitable for price-book / BOM lookup. */
export function worktopCutoutCatalogArticles(): {
  code: string;
  description: string;
  listPrice?: number;
  kind: "worktop";
}[] {
  return WORKTOP_CUTOUT_CATALOGUE.map((p) => ({
    code: p.code,
    description: p.description ?? p.label,
    listPrice: p.listPrice,
    kind: "worktop" as const,
  }));
}

function near(a: number, b: number, tol: number): boolean {
  return Math.abs(a - b) <= tol;
}

/**
 * Detect abutting edges between two worktop AABBs and return a joint segment
 * (or null). Prefers the longest shared edge when multiple sides touch.
 */
export function jointBetweenWorktops(
  a: SceneObject,
  b: SceneObject,
  gapTol = WORKTOP_JOINT_GAP_MM,
  minLen = WORKTOP_JOINT_MIN_LEN_MM,
): WorktopJoint | null {
  if (a.id === b.id || a.kind !== "worktop" || b.kind !== "worktop") return null;
  const A = objectPlanAabb(a);
  const B = objectPlanAabb(b);
  const candidates: { len: number; seg: { a: Vec2; b: Vec2 } }[] = [];

  // A right ↔ B left
  if (near(A.maxX, B.minX, gapTol) || near(B.maxX, A.minX, gapTol)) {
    const x = near(A.maxX, B.minX, gapTol)
      ? (A.maxX + B.minX) / 2
      : (B.maxX + A.minX) / 2;
    const y0 = Math.max(A.minY, B.minY);
    const y1 = Math.min(A.maxY, B.maxY);
    const len = y1 - y0;
    if (len >= minLen) {
      candidates.push({
        len,
        seg: { a: { x, y: y0 }, b: { x, y: y1 } },
      });
    }
  }
  // A top ↔ B bottom (plan Y)
  if (near(A.maxY, B.minY, gapTol) || near(B.maxY, A.minY, gapTol)) {
    const y = near(A.maxY, B.minY, gapTol)
      ? (A.maxY + B.minY) / 2
      : (B.maxY + A.minY) / 2;
    const x0 = Math.max(A.minX, B.minX);
    const x1 = Math.min(A.maxX, B.maxX);
    const len = x1 - x0;
    if (len >= minLen) {
      candidates.push({
        len,
        seg: { a: { x: x0, y }, b: { x: x1, y } },
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((u, v) => v.len - u.len);
  const best = candidates[0]!;
  const stamp = `${a.id}:${b.id}`;
  return {
    id: `joint-${stamp}`,
    a: best.seg.a,
    b: best.seg.b,
    otherWorktopId: b.id,
  };
}

/** Look up a prior joint style between two worktops (either direction). */
function priorJointStyle(
  a: SceneObject,
  b: SceneObject,
): { style: WorktopJointStyle; overlapMm?: number } | null {
  for (const j of a.joints ?? []) {
    if (j.otherWorktopId === b.id && j.style) {
      return { style: j.style, overlapMm: j.overlapMm };
    }
  }
  for (const j of b.joints ?? []) {
    if (j.otherWorktopId === a.id && j.style) {
      return { style: j.style, overlapMm: j.overlapMm };
    }
  }
  // Inherit dovetail when either abutting edge carries a dovetailed sideboard.
  const aDovetail = (a.sideboards ?? []).some((s) => s.dovetail);
  const bDovetail = (b.sideboards ?? []).some((s) => s.dovetail);
  if (aDovetail || bDovetail) {
    const overlap =
      (a.sideboards ?? []).find((s) => s.dovetail)?.dovetailOverlapMm ??
      (b.sideboards ?? []).find((s) => s.dovetail)?.dovetailOverlapMm ??
      DEFAULT_DOVETAIL_OVERLAP_MM;
    return { style: "dovetail", overlapMm: overlap };
  }
  return null;
}

/** Recompute joints for every worktop pair; returns updated objects array. */
export function recomputeAllWorktopJoints(
  objects: SceneObject[],
): SceneObject[] {
  const worktops = objects.filter((o) => o.kind === "worktop");
  const jointsById = new Map<string, WorktopJoint[]>();
  for (const w of worktops) jointsById.set(w.id, []);

  for (let i = 0; i < worktops.length; i++) {
    for (let j = i + 1; j < worktops.length; j++) {
      const wa = worktops[i]!;
      const wb = worktops[j]!;
      const joint = jointBetweenWorktops(wa, wb);
      if (!joint) continue;
      const prior = priorJointStyle(wa, wb);
      const styleFields = prior
        ? {
            style: prior.style,
            ...(prior.overlapMm != null ? { overlapMm: prior.overlapMm } : {}),
          }
        : {};
      jointsById.get(wa.id)!.push({
        ...joint,
        id: `joint-${wa.id}-${wb.id}`,
        otherWorktopId: wb.id,
        ...styleFields,
      });
      jointsById.get(wb.id)!.push({
        ...joint,
        id: `joint-${wb.id}-${wa.id}`,
        a: { ...joint.a },
        b: { ...joint.b },
        otherWorktopId: wa.id,
        ...styleFields,
      });
    }
  }

  return objects.map((o) => {
    if (o.kind !== "worktop") return o;
    return { ...o, joints: jointsById.get(o.id) ?? [] };
  });
}

/** Translate absolute plan geometry when a worktop is dragged. */
export function translateWorktopPlanGeometry(
  obj: SceneObject,
  dx: number,
  dy: number,
): SceneObject {
  if (dx === 0 && dy === 0) return obj;
  return {
    ...obj,
    outline: obj.outline?.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    cutouts: obj.cutouts?.map((c) => ({
      ...c,
      minX: c.minX + dx,
      minY: c.minY + dy,
      maxX: c.maxX + dx,
      maxY: c.maxY + dy,
    })),
    joints: obj.joints?.map((j) => ({
      ...j,
      a: { x: j.a.x + dx, y: j.a.y + dy },
      b: { x: j.b.x + dx, y: j.b.y + dy },
    })),
  };
}

export function worktopOverlapsAppliance(
  worktop: SceneObject,
  appliance: SceneObject,
): boolean {
  return aabbsOverlap(objectPlanAabb(worktop), objectPlanAabb(appliance), 20);
}

export const SIDEBOARD_EDGE_LABELS: Record<WorktopSideboardEdge, string> = {
  minX: "Left (−X)",
  maxX: "Right (+X)",
  minY: "Front (−Y)",
  maxY: "Back (+Y)",
};

export function sideboardThicknessMm(
  worktop: SceneObject,
  sb: WorktopSideboard,
): number {
  return Math.max(8, sb.thicknessMm ?? worktop.height);
}

/**
 * Plan strip for a sideboard: thickness + overhang just outside the parent edge.
 */
export function sideboardPlanFootprint(
  worktop: SceneObject,
  sb: WorktopSideboard,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const box = objectPlanAabb(worktop);
  const t = sideboardThicknessMm(worktop, sb);
  const oh = Math.max(0, sb.overhangMm);
  const span = t + oh;
  switch (sb.edge) {
    case "minX":
      return {
        minX: box.minX - span,
        minY: box.minY,
        maxX: box.minX,
        maxY: box.maxY,
      };
    case "maxX":
      return {
        minX: box.maxX,
        minY: box.minY,
        maxX: box.maxX + span,
        maxY: box.maxY,
      };
    case "minY":
      return {
        minX: box.minX,
        minY: box.minY - span,
        maxX: box.maxX,
        maxY: box.minY,
      };
    case "maxY":
      return {
        minX: box.minX,
        minY: box.maxY,
        maxX: box.maxX,
        maxY: box.maxY + span,
      };
  }
}

export function buildWorktopSideboard(
  worktop: SceneObject,
  edge: WorktopSideboardEdge,
  opts?: {
    heightMm?: number;
    thicknessMm?: number;
    overhangMm?: number;
    dovetail?: boolean;
    dovetailOverlapMm?: number;
    id?: string;
  },
): WorktopSideboard {
  const dovetail = Boolean(opts?.dovetail);
  return {
    id: opts?.id ?? `sb-${edge}-${Date.now().toString(36)}`,
    edge,
    heightMm: Math.max(
      20,
      opts?.heightMm ?? DEFAULT_SIDEBOARD_HEIGHT_MM,
    ),
    thicknessMm: opts?.thicknessMm ?? worktop.height,
    overhangMm: Math.max(
      0,
      opts?.overhangMm ?? DEFAULT_SIDEBOARD_OVERHANG_MM,
    ),
    ...(dovetail
      ? {
          dovetail: true,
          dovetailOverlapMm: Math.max(
            5,
            opts?.dovetailOverlapMm ?? DEFAULT_DOVETAIL_OVERLAP_MM,
          ),
        }
      : {}),
  };
}

/**
 * World-mm box for a sideboard strip (perspective).
 * Sits on the worktop top face and rises `heightMm`.
 */
export function sideboardWorldBox(
  worktop: SceneObject,
  sb: WorktopSideboard,
): {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
} {
  const fp = sideboardPlanFootprint(worktop, sb);
  const rise = Math.max(20, sb.heightMm);
  const top = worktop.z + worktop.height;
  return {
    x: fp.minX,
    y: fp.minY,
    z: top,
    width: Math.max(1, fp.maxX - fp.minX),
    depth: Math.max(1, fp.maxY - fp.minY),
    height: rise,
  };
}

/** Midpoint of a worktop AABB edge (world mm). */
export function worktopEdgeMidpoint(
  worktop: SceneObject,
  edge: WorktopSideboardEdge,
): Vec2 {
  const box = objectPlanAabb(worktop);
  switch (edge) {
    case "minX":
      return { x: box.minX, y: (box.minY + box.maxY) / 2 };
    case "maxX":
      return { x: box.maxX, y: (box.minY + box.maxY) / 2 };
    case "minY":
      return { x: (box.minX + box.maxX) / 2, y: box.minY };
    case "maxY":
      return { x: (box.minX + box.maxX) / 2, y: box.maxY };
  }
}

/** Plan segment for a worktop AABB edge. */
export function worktopEdgeSegment(
  worktop: SceneObject,
  edge: WorktopSideboardEdge,
): { a: Vec2; b: Vec2 } {
  const box = objectPlanAabb(worktop);
  switch (edge) {
    case "minX":
      return {
        a: { x: box.minX, y: box.minY },
        b: { x: box.minX, y: box.maxY },
      };
    case "maxX":
      return {
        a: { x: box.maxX, y: box.minY },
        b: { x: box.maxX, y: box.maxY },
      };
    case "minY":
      return {
        a: { x: box.minX, y: box.minY },
        b: { x: box.maxX, y: box.minY },
      };
    case "maxY":
      return {
        a: { x: box.minX, y: box.maxY },
        b: { x: box.maxX, y: box.maxY },
      };
  }
}

function distPointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = a.x + t * dx;
  const qy = a.y + t * dy;
  return Math.hypot(p.x - qx, p.y - qy);
}

/** True when a worktop edge midpoint sits near any wall centreline. */
export function worktopEdgeNearWall(
  worktop: SceneObject,
  edge: WorktopSideboardEdge,
  walls: Wall[],
  proximityMm = SIDEBOARD_WALL_PROXIMITY_MM,
): boolean {
  if (walls.length === 0) return false;
  const mid = worktopEdgeMidpoint(worktop, edge);
  for (const w of walls) {
    if (distPointToSegment(mid, w.start, w.end) <= proximityMm) return true;
  }
  return false;
}

/**
 * Suggest sideboard edges for a worktop: wall-backed edges first; free run ends
 * (no abutting worktop joint covering the edge) as dovetail candidates.
 */
export function suggestSideboardEdges(
  worktop: SceneObject,
  allObjects: SceneObject[],
  walls: Wall[],
): { edge: WorktopSideboardEdge; dovetail: boolean }[] {
  const edges: WorktopSideboardEdge[] = ["minX", "maxX", "minY", "maxY"];
  const existing = new Set((worktop.sideboards ?? []).map((s) => s.edge));
  const waterfallEdges = new Set((worktop.waterfalls ?? []).map((w) => w.edge));
  const suggestions: { edge: WorktopSideboardEdge; dovetail: boolean }[] = [];

  for (const edge of edges) {
    if (existing.has(edge) || waterfallEdges.has(edge)) continue;
    if (worktopEdgeNearWall(worktop, edge, walls)) {
      suggestions.push({ edge, dovetail: false });
      continue;
    }
    // Free end: no joint covering this edge → optional dovetail sideboard.
    const seg = worktopEdgeSegment(worktop, edge);
    const hasJointOnEdge = (worktop.joints ?? []).some((j) => {
      const along =
        edge === "minX" || edge === "maxX"
          ? near(j.a.x, seg.a.x, WORKTOP_JOINT_GAP_MM + 2) &&
            near(j.b.x, seg.a.x, WORKTOP_JOINT_GAP_MM + 2)
          : near(j.a.y, seg.a.y, WORKTOP_JOINT_GAP_MM + 2) &&
            near(j.b.y, seg.a.y, WORKTOP_JOINT_GAP_MM + 2);
      return along;
    });
    if (!hasJointOnEdge) {
      // Only mark free ends when the edge is "exposed" (not mid-run against another span).
      const neighborTouches = allObjects.some((o) => {
        if (o.kind !== "worktop" || o.id === worktop.id) return false;
        return jointBetweenWorktops(worktop, o) != null;
      });
      // Prefer wall-backed; for free ends only suggest when worktop has at least
      // one neighbor (run end) OR is a solitary bank end near room extent.
      if (neighborTouches) {
        // Check if THIS edge is the free one (not the jointed side).
        const jointedTowardNeighbor = (worktop.joints ?? []).some((j) => {
          const mx = (j.a.x + j.b.x) / 2;
          const my = (j.a.y + j.b.y) / 2;
          const mid = worktopEdgeMidpoint(worktop, edge);
          return Math.hypot(mx - mid.x, my - mid.y) < 40;
        });
        if (!jointedTowardNeighbor) {
          suggestions.push({ edge, dovetail: true });
        }
      }
    }
  }
  return suggestions;
}

/**
 * Build sideboard strips for worktops that lack them on wall-backed / free-end
 * edges. Does not remove existing sideboards or waterfalls.
 */
export function buildAutoSideboardsForWorktops(
  objects: SceneObject[],
  walls: Wall[],
  opts?: { overhangMm?: number; heightMm?: number },
): { objects: SceneObject[]; added: number } {
  let added = 0;
  const next = objects.map((o) => {
    if (o.kind !== "worktop") return o;
    const suggestions = suggestSideboardEdges(o, objects, walls);
    if (suggestions.length === 0) return o;
    const sideboards = [...(o.sideboards ?? [])];
    for (const s of suggestions) {
      if (sideboards.some((sb) => sb.edge === s.edge)) continue;
      sideboards.push(
        buildWorktopSideboard(o, s.edge, {
          heightMm: opts?.heightMm,
          overhangMm: opts?.overhangMm,
          dovetail: s.dovetail,
        }),
      );
      added += 1;
    }
    return { ...o, sideboards };
  });
  return { objects: next, added };
}

/** Assign catalogue countertop code + finish tint onto a worktop (keeps geometry). */
export function assignWorktopCatalogCode(
  worktop: SceneObject,
  article: {
    code: string;
    description: string;
    height?: number;
    color?: string;
    finishId?: string;
  },
): SceneObject {
  if (worktop.kind !== "worktop") return worktop;
  const thickness =
    typeof article.height === "number" && article.height > 0
      ? article.height
      : worktop.height;
  return {
    ...worktop,
    sku: article.code,
    name: article.description.replace(/\.$/, "") || worktop.name,
    description:
      worktop.description?.startsWith("Worktop ")
        ? `Worktop ${Math.round(worktop.width)}×${Math.round(worktop.depth)}×${Math.round(thickness)} · ${article.code}`
        : article.description,
    height: thickness,
    ...(article.color ? { color: article.color } : {}),
    ...(article.finishId ? { finishId: article.finishId } : {}),
  };
}

/* ─── Wave 9 · W9-B — edge profile / splash catalogue (local JSON) ─── */

export const WORKTOP_EDGE_SPLASH_HONESTY =
  "Local edge-profile / splash catalogue — not manufacturer worktop CNC edge library.";

/** Built-in edge-profile catalogue row. */
export type WorktopEdgeProfilePreset = {
  id: string;
  label: string;
  kind: WorktopEdgeProfileKind;
  code: string;
  /** Radius / bevel / ogee cue (mm). */
  detailMm: number;
  listPrice?: number;
  description?: string;
};

/** Built-in splash / upstand catalogue row. */
export type WorktopSplashPreset = {
  id: string;
  label: string;
  mode: WorktopSplashMode;
  code: string;
  heightMm: number;
  depthMm: number;
  finishId?: string;
  listPrice?: number;
  description?: string;
};

/**
 * Local edge-profile presets (bullnose, square, bevel, …).
 * Honesty: demo catalogue — not manufacturer CNC edge library.
 */
export const WORKTOP_EDGE_PROFILE_CATALOGUE: readonly WorktopEdgeProfilePreset[] =
  [
    {
      id: "square",
      label: "Square edge",
      kind: "square",
      code: "WT-EDGE-SQR",
      detailMm: 0,
      listPrice: 0,
      description: "Square cut edge (no profile)",
    },
    {
      id: "bullnose",
      label: "Full bullnose",
      kind: "bullnose",
      code: "WT-EDGE-BN",
      detailMm: 19,
      listPrice: 18,
      description: "Full bullnose rounded edge",
    },
    {
      id: "demi-bullnose",
      label: "Demi-bullnose",
      kind: "demiBullnose",
      code: "WT-EDGE-DBN",
      detailMm: 10,
      listPrice: 14,
      description: "Half-round demi-bullnose",
    },
    {
      id: "bevel",
      label: "Bevel 45°",
      kind: "bevel",
      code: "WT-EDGE-BVL",
      detailMm: 6,
      listPrice: 12,
      description: "45° bevel / arris",
    },
    {
      id: "chamfer",
      label: "Chamfer",
      kind: "chamfer",
      code: "WT-EDGE-CHF",
      detailMm: 4,
      listPrice: 10,
      description: "Small chamfered edge",
    },
    {
      id: "ogee",
      label: "Ogee",
      kind: "ogee",
      code: "WT-EDGE-OGEE",
      detailMm: 12,
      listPrice: 22,
      description: "Classic ogee moulded edge",
    },
    {
      id: "pencil",
      label: "Pencil round",
      kind: "pencil",
      code: "WT-EDGE-PEN",
      detailMm: 3,
      listPrice: 8,
      description: "Pencil-round eased edge",
    },
    {
      id: "dupont",
      label: "Dupont / waterfall nose",
      kind: "dupont",
      code: "WT-EDGE-DUP",
      detailMm: 25,
      listPrice: 28,
      description: "Dupont-style waterfall nose profile",
    },
  ] as const;

/**
 * Local splash / upstand presets (tile band, laminate upstand, combined).
 * Honesty: local catalogue — not manufacturer splash CNC / BTR.
 */
export const WORKTOP_SPLASH_CATALOGUE: readonly WorktopSplashPreset[] = [
  {
    id: "none",
    label: "No splash / upstand",
    mode: "tile",
    code: "",
    heightMm: 0,
    depthMm: 0,
    description: "Clear splash assignment",
  },
  {
    id: "upstand-60",
    label: "Laminate upstand 60 mm",
    mode: "upstand",
    code: "WT-SPL-U60",
    heightMm: 60,
    depthMm: 18,
    listPrice: 24,
    description: "Short laminate upstand along wall-backed edges",
  },
  {
    id: "upstand-100",
    label: "Laminate upstand 100 mm",
    mode: "upstand",
    code: "WT-SPL-U100",
    heightMm: 100,
    depthMm: 18,
    listPrice: 32,
    description: "Standard laminate upstand / sideboard strip",
  },
  {
    id: "tile-100",
    label: "Tile splash 100 mm",
    mode: "tile",
    code: "WT-SPL-T100",
    heightMm: 100,
    depthMm: 10,
    finishId: "tile-ceramic-white",
    listPrice: 28,
    description: "Low tile splash band above worktop",
  },
  {
    id: "tile-200",
    label: "Tile splash 200 mm",
    mode: "tile",
    code: "WT-SPL-T200",
    heightMm: 200,
    depthMm: 10,
    finishId: "tile-ceramic-white",
    listPrice: 42,
    description: "Mid tile splash band above worktop",
  },
  {
    id: "tile-300",
    label: "Full splashback 300 mm",
    mode: "tile",
    code: "WT-SPL-T300",
    heightMm: 300,
    depthMm: 10,
    finishId: "tile-ceramic-white",
    listPrice: 58,
    description: "Tall tile splashback above worktop",
  },
  {
    id: "combined-100",
    label: "Upstand 60 + tile 100",
    mode: "combined",
    code: "WT-SPL-COM100",
    heightMm: 100,
    depthMm: 10,
    finishId: "tile-ceramic-white",
    listPrice: 48,
    description: "Laminate upstand with tile splash above",
  },
] as const;

export function getEdgeProfilePreset(
  id: string,
): WorktopEdgeProfilePreset | undefined {
  return WORKTOP_EDGE_PROFILE_CATALOGUE.find((p) => p.id === id);
}

export function getSplashPreset(
  id: string,
): WorktopSplashPreset | undefined {
  return WORKTOP_SPLASH_CATALOGUE.find((p) => p.id === id);
}

/** Build SceneObject.edgeProfile from a catalogue preset id. */
export function edgeProfileFromPreset(
  presetId: string,
  edges?: WorktopWaterfallEdge[],
): WorktopEdgeProfile | null {
  const preset = getEdgeProfilePreset(presetId);
  if (!preset) return null;
  return {
    presetId: preset.id,
    kind: preset.kind,
    code: preset.code,
    label: preset.label,
    detailMm: preset.detailMm,
    ...(edges && edges.length ? { edges: [...edges] } : {}),
  };
}

/** Build SceneObject.splash from a catalogue preset id (null = clear). */
export function splashFromPreset(
  presetId: string,
): WorktopSplashAssignment | null {
  if (!presetId || presetId === "none") return null;
  const preset = getSplashPreset(presetId);
  if (!preset || !preset.code) return null;
  return {
    presetId: preset.id,
    code: preset.code,
    label: preset.label,
    mode: preset.mode,
    heightMm: preset.heightMm,
    depthMm: preset.depthMm,
    ...(preset.finishId ? { finishId: preset.finishId } : {}),
  };
}

/**
 * Apply edge-profile preset onto a worktop (geometry of sideboards/waterfalls kept).
 */
export function assignWorktopEdgeProfile(
  worktop: SceneObject,
  presetId: string,
  edges?: WorktopWaterfallEdge[],
): SceneObject {
  if (worktop.kind !== "worktop") return worktop;
  if (!presetId) {
    const next = { ...worktop };
    delete next.edgeProfile;
    return next;
  }
  const profile = edgeProfileFromPreset(presetId, edges);
  if (!profile) return worktop;
  return { ...worktop, edgeProfile: profile };
}

/**
 * Sync wall-backed sideboards for upstand / combined splash presets.
 * Preserves dovetail flags and waterfalls; does not remove unrelated sideboards
 * on free ends unless they were auto-created for a previous splash.
 */
export function syncSplashSideboards(
  worktop: SceneObject,
  splash: WorktopSplashAssignment | null,
  walls: Wall[],
): SceneObject {
  if (worktop.kind !== "worktop") return worktop;
  const wantUpstand =
    splash != null &&
    (splash.mode === "upstand" || splash.mode === "combined");
  const heightMm = splash
    ? splash.mode === "combined"
      ? Math.min(60, Math.max(40, Math.round(splash.heightMm * 0.6)))
      : splash.heightMm
    : DEFAULT_SIDEBOARD_HEIGHT_MM;
  const thicknessMm = splash?.depthMm
    ? Math.max(12, splash.depthMm)
    : undefined;

  const edges: WorktopSideboardEdge[] = ["minX", "maxX", "minY", "maxY"];
  const wallEdges = edges.filter((e) => worktopEdgeNearWall(worktop, e, walls));
  const waterfallEdges = new Set((worktop.waterfalls ?? []).map((w) => w.edge));
  let sideboards = [...(worktop.sideboards ?? [])];

  if (wantUpstand && wallEdges.length > 0) {
    for (const edge of wallEdges) {
      if (waterfallEdges.has(edge)) continue;
      const existing = sideboards.find((s) => s.edge === edge);
      if (existing) {
        sideboards = sideboards.map((s) =>
          s.edge === edge
            ? {
                ...s,
                heightMm,
                ...(thicknessMm != null ? { thicknessMm } : {}),
              }
            : s,
        );
      } else {
        sideboards.push(
          buildWorktopSideboard(worktop, edge, {
            heightMm,
            thicknessMm,
            overhangMm: 0,
          }),
        );
      }
    }
  }

  return { ...worktop, sideboards };
}

/**
 * Apply splash / upstand preset onto a worktop and sync wall-backed sideboards
 * when mode is upstand or combined. Tile bands are created by the scene store
 * (needs CadScene.tileAreas).
 */
export function assignWorktopSplash(
  worktop: SceneObject,
  presetId: string,
  walls: Wall[],
): SceneObject {
  if (worktop.kind !== "worktop") return worktop;
  const splash = splashFromPreset(presetId);
  let withSplash: SceneObject;
  if (splash == null) {
    withSplash = { ...worktop };
    delete withSplash.splash;
  } else {
    withSplash = { ...worktop, splash };
  }
  return syncSplashSideboards(withSplash, splash, walls);
}

/** Edges that should show an edge-profile plan/3D cue. */
export function edgeProfileCueEdges(
  worktop: SceneObject,
): WorktopWaterfallEdge[] {
  const ep = worktop.edgeProfile;
  if (!ep) return [];
  if (ep.edges && ep.edges.length) return ep.edges;
  return ["minX", "maxX", "minY", "maxY"];
}

/**
 * Plan cue polyline(s) for an edge profile along one AABB edge.
 * Simplified manufacturing mark — not true CNC profile geometry.
 */
export function edgeProfilePlanCue(
  worktop: SceneObject,
  edge: WorktopWaterfallEdge,
): { points: Vec2[]; kind: WorktopEdgeProfileKind; code: string } | null {
  const ep = worktop.edgeProfile;
  if (!ep) return null;
  const seg = worktopEdgeSegment(worktop, edge);
  const detail = Math.max(2, ep.detailMm ?? 6);
  const dx = seg.b.x - seg.a.x;
  const dy = seg.b.y - seg.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const ux = dx / len;
  const uy = dy / len;
  // Outward normal from AABB center.
  const aabb = objectPlanAabb(worktop);
  const mid = { x: (seg.a.x + seg.b.x) / 2, y: (seg.a.y + seg.b.y) / 2 };
  const cx = (aabb.minX + aabb.maxX) / 2;
  const cy = (aabb.minY + aabb.maxY) / 2;
  let nx = -uy;
  let ny = ux;
  if ((mid.x + nx - cx) * (mid.x - cx) + (mid.y + ny - cy) * (mid.y - cy) < 0) {
    nx = -nx;
    ny = -ny;
  }

  const points: Vec2[] = [];
  if (ep.kind === "square" || ep.kind === "pencil") {
    points.push(seg.a, seg.b);
  } else if (ep.kind === "bevel" || ep.kind === "chamfer") {
    const inset = Math.min(detail, len * 0.15);
    points.push(
      seg.a,
      {
        x: seg.a.x + ux * inset + nx * detail,
        y: seg.a.y + uy * inset + ny * detail,
      },
      {
        x: seg.b.x - ux * inset + nx * detail,
        y: seg.b.y - uy * inset + ny * detail,
      },
      seg.b,
    );
  } else if (ep.kind === "ogee" || ep.kind === "dupont") {
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const wave = Math.sin(t * Math.PI) * detail;
      points.push({
        x: seg.a.x + ux * len * t + nx * wave,
        y: seg.a.y + uy * len * t + ny * wave,
      });
    }
  } else {
    // bullnose / demiBullnose — semicircle bulge
    const n = 8;
    const amp = ep.kind === "demiBullnose" ? detail * 0.55 : detail;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const bulge = Math.sin(t * Math.PI) * amp;
      points.push({
        x: seg.a.x + ux * len * t + nx * bulge,
        y: seg.a.y + uy * len * t + ny * bulge,
      });
    }
  }
  return { points, kind: ep.kind, code: ep.code };
}

/** BOM / option codes contributed by edge profile + splash on a worktop. */
export function worktopEdgeSplashBomCodes(worktop: SceneObject): string[] {
  const codes: string[] = [];
  if (worktop.edgeProfile?.code) codes.push(worktop.edgeProfile.code);
  if (worktop.splash?.code) codes.push(worktop.splash.code);
  return codes;
}

/** Catalogue rows suitable for price-book / BOM lookup. */
export function worktopEdgeSplashCatalogArticles(): {
  code: string;
  description: string;
  listPrice?: number;
  kind: "worktop";
}[] {
  const rows: {
    code: string;
    description: string;
    listPrice?: number;
    kind: "worktop";
  }[] = [];
  for (const p of WORKTOP_EDGE_PROFILE_CATALOGUE) {
    rows.push({
      code: p.code,
      description: p.description ?? p.label,
      listPrice: p.listPrice,
      kind: "worktop",
    });
  }
  for (const p of WORKTOP_SPLASH_CATALOGUE) {
    if (!p.code) continue;
    rows.push({
      code: p.code,
      description: p.description ?? p.label,
      listPrice: p.listPrice,
      kind: "worktop",
    });
  }
  return rows;
}

/**
 * Zigzag polyline points along a joint/end segment for plan dovetail marks.
 */
export function dovetailMarkPolyline(
  a: Vec2,
  b: Vec2,
  overlapMm = DEFAULT_DOVETAIL_OVERLAP_MM,
  teeth = 4,
): Vec2[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return [a, b];
  const ux = dx / len;
  const uy = dy / len;
  // Perpendicular unit.
  const px = -uy;
  const py = ux;
  const amp = Math.max(4, overlapMm * 0.45);
  const n = Math.max(2, Math.min(8, teeth));
  const pts: Vec2[] = [{ ...a }];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const side = i % 2 === 0 ? 1 : -1;
    pts.push({
      x: a.x + ux * len * t + px * amp * side,
      y: a.y + uy * len * t + py * amp * side,
    });
  }
  pts.push({ ...b });
  return pts;
}

/* ─── Wave 13 · Lane E — Worktop manufacturing schedule (print / tech pack) ─── */

/**
 * Honesty for the dedicated manufacturing HTML/print sheet.
 * Browser print only — not CNC post / stone CAM.
 */
export const WORKTOP_MANUFACTURING_HONESTY =
  "Browser print sheet — not CNC post / stone CAM.";

/** One slab row for the manufacturing schedule (codes match BOM helpers). */
export type WorktopManufacturingSlab = {
  objectId: string;
  sku: string;
  name: string;
  widthMm: number;
  depthMm: number;
  thicknessMm: number;
  edgeCode: string | null;
  edgeLabel: string | null;
  splashCode: string | null;
  splashLabel: string | null;
  cutoutCodes: string[];
  cutoutSummaries: string[];
  jointSummaries: string[];
  sideboardSummaries: string[];
  waterfallSummaries: string[];
  /** Drawing-default / run front overhang cue (mm). */
  overhangMm: number;
  /** Max sideboard outward overhang on this slab (mm). */
  sideboardOverhangMm: number;
  /** Union of SKU + edge/splash + cut-out codes (same sources as quote BOM). */
  bomCodes: string[];
};

/** Cut-out detail row for the manufacturing sheet. */
export type WorktopManufacturingCutout = {
  worktopId: string;
  worktopSku: string;
  cutoutId: string;
  code: string;
  label: string;
  purpose: string;
  widthMm: number;
  depthMm: number;
  cx: number;
  cy: number;
};

/** Joint detail row for the manufacturing sheet. */
export type WorktopManufacturingJoint = {
  worktopId: string;
  worktopSku: string;
  jointId: string;
  style: WorktopJointStyle;
  lengthMm: number;
  overlapMm: number | null;
  otherWorktopId: string | null;
};

/**
 * BOM / option codes for a worktop manufacturing line — SKU plus the same
 * edge/splash/cut-out helpers used by quote BOM (W9-B).
 */
export function worktopManufacturingBomCodes(worktop: SceneObject): string[] {
  const codes: string[] = [];
  const seen = new Set<string>();
  const push = (c: string | undefined | null) => {
    const t = (c ?? "").trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    codes.push(t);
  };
  push(worktop.sku);
  for (const c of worktopEdgeSplashBomCodes(worktop)) push(c);
  for (const c of worktopCutoutBomCodes(worktop)) push(c);
  return codes;
}

function jointLengthMm(j: WorktopJoint): number {
  return Math.round(Math.hypot(j.b.x - j.a.x, j.b.y - j.a.y));
}

function formatJointSummary(j: WorktopJoint): string {
  const style = j.style === "dovetail" ? "Dovetail" : "Butt";
  const len = jointLengthMm(j);
  const ov =
    j.style === "dovetail" && j.overlapMm != null
      ? ` ov${Math.round(j.overlapMm)}`
      : "";
  return `${style} ${len}mm${ov}`;
}

function formatSideboardSummary(s: WorktopSideboard): string {
  return `${s.edge}${s.dovetail ? " dovetail" : ""} H${Math.round(s.heightMm)} OH${Math.round(s.overhangMm)}`;
}

function formatWaterfallSummary(wf: WorktopWaterfall): string {
  const th =
    wf.thicknessMm != null ? ` th${Math.round(wf.thicknessMm)}` : "";
  return `${wf.edge} drop ${Math.round(wf.dropHeightMm)}${th}`;
}

function formatCutoutSummary(c: WorktopCutout): string {
  const w = Math.round(c.maxX - c.minX);
  const d = Math.round(c.maxY - c.minY);
  const label = c.label ?? c.purpose;
  const code = c.code ? ` (${c.code})` : "";
  return `${label}${code} ${w}×${d}`;
}

/**
 * Build manufacturing schedule rows for every worktop slab in the scene.
 * `overhangMm` is the drawing-default front overhang (falls back to WORKTOP_OVERHANG_MM).
 */
export function buildWorktopManufacturingSchedule(
  objects: readonly SceneObject[],
  opts?: { overhangMm?: number },
): WorktopManufacturingSlab[] {
  const defaultOh = Math.max(
    0,
    Math.round(opts?.overhangMm ?? WORKTOP_OVERHANG_MM),
  );
  return objects
    .filter((o) => o.kind === "worktop")
    .map((w) => {
      const sideboards = w.sideboards ?? [];
      const sideboardOverhangMm =
        sideboards.length === 0
          ? 0
          : Math.max(...sideboards.map((s) => Math.max(0, s.overhangMm)));
      return {
        objectId: w.id,
        sku: w.sku ?? "—",
        name: w.name,
        widthMm: Math.round(w.width),
        depthMm: Math.round(w.depth),
        thicknessMm: Math.round(w.height),
        edgeCode: w.edgeProfile?.code ?? null,
        edgeLabel: w.edgeProfile?.label ?? w.edgeProfile?.kind ?? null,
        splashCode: w.splash?.code ?? null,
        splashLabel: w.splash?.label ?? w.splash?.mode ?? null,
        cutoutCodes: worktopCutoutBomCodes(w),
        cutoutSummaries: (w.cutouts ?? []).map(formatCutoutSummary),
        jointSummaries: (w.joints ?? []).map(formatJointSummary),
        sideboardSummaries: sideboards.map(formatSideboardSummary),
        waterfallSummaries: (w.waterfalls ?? []).map(formatWaterfallSummary),
        overhangMm: defaultOh,
        sideboardOverhangMm,
        bomCodes: worktopManufacturingBomCodes(w),
      };
    });
}

/** Flatten cut-out details across worktops (codes match BOM). */
export function buildWorktopManufacturingCutouts(
  objects: readonly SceneObject[],
): WorktopManufacturingCutout[] {
  const rows: WorktopManufacturingCutout[] = [];
  for (const w of objects) {
    if (w.kind !== "worktop") continue;
    for (const c of w.cutouts ?? []) {
      const cue = cutoutPlanCue(c);
      rows.push({
        worktopId: w.id,
        worktopSku: w.sku ?? "—",
        cutoutId: c.id,
        code: c.code ?? "",
        label: cue.label,
        purpose: c.purpose,
        widthMm: Math.round(c.maxX - c.minX),
        depthMm: Math.round(c.maxY - c.minY),
        cx: Math.round(cue.cx),
        cy: Math.round(cue.cy),
      });
    }
  }
  return rows;
}

/** Flatten joint details across worktops. */
export function buildWorktopManufacturingJoints(
  objects: readonly SceneObject[],
): WorktopManufacturingJoint[] {
  const rows: WorktopManufacturingJoint[] = [];
  for (const w of objects) {
    if (w.kind !== "worktop") continue;
    for (const j of w.joints ?? []) {
      rows.push({
        worktopId: w.id,
        worktopSku: w.sku ?? "—",
        jointId: j.id,
        style: j.style === "dovetail" ? "dovetail" : "butt",
        lengthMm: jointLengthMm(j),
        overlapMm:
          j.style === "dovetail" && j.overlapMm != null
            ? Math.round(j.overlapMm)
            : null,
        otherWorktopId: j.otherWorktopId ?? null,
      });
    }
  }
  return rows;
}
