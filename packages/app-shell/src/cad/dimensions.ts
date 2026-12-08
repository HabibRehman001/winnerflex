import { isOpeningKind } from "./openings.js";
import type { CadScene, SceneObject, Wall } from "./sceneTypes.js";

/* Wave 13 · W13-C — install dim / leader style templates live in installDimStyles;
 * re-export here so dimensions.ts remains the lane-plan touchpoint for dim chrome. */
export {
  INSTALL_DIM_STYLE_HONESTY,
  INSTALL_DIM_STYLE_STORAGE_KEY,
  INSTALL_DIM_ARROW_STYLES,
  INSTALL_DIM_STYLE_LABELS,
  BUILTIN_INSTALL_DIM_STYLES,
  BUILTIN_INSTALL_DIM_STYLE_IDS,
  applyInstallDimStyleOffset,
  createDefaultInstallDimStyle,
  defaultInstallDimStyleId,
  deleteCustomInstallDimStyle,
  getBuiltinInstallDimStyle,
  installDimArrowPoints,
  installDimLineHtmlAttrs,
  installDimLineSvgAttrs,
  installDimTerminatorsHtml,
  installDimTickSegment,
  isBuiltinInstallDimStyleId,
  listInstallDimStyles,
  loadStoredInstallDimStyles,
  normalizeInstallDimStyle,
  normalizeInstallDimStylePreset,
  offsetInstallDimChord,
  persistLastInstallDimStyleId,
  resolveActiveInstallDimStyle,
  resolveInstallDimStylePreset,
  saveCustomInstallDimStyle,
  saveStoredInstallDimStyles,
} from "./installDimStyles.js";
export type {
  BuiltinInstallDimStyleId,
  InstallDimArrowStyle,
  InstallDimStyle,
  InstallDimStylePreset,
} from "./installDimStyles.js";
import {
  resolveActiveInstallDimStyle,
  type InstallDimStyle,
} from "./installDimStyles.js";

export interface DimensionSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Formatted length label (units applied by caller / formatter). */
  label: string;
  /** Raw length in millimetres (for re-formatting when display units change). */
  lengthMm: number;
  offset: number;
}

/**
 * Elevation dim in wall-face mm: `x` = along-wall from wall.start,
 * `y` = height above floor (negative = below floor line).
 */
export interface ElevationDimensionSegment {
  id: string;
  axis: "width" | "height";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  lengthMm: number;
  offset: number;
}

export type DimensionLabelFormatter = (mm: number) => string;

function defaultDimLabel(mm: number): string {
  return String(Math.round(mm));
}

/** Cabinets + wall openings participate in elevation auto-dim chains. */
export function isElevationDimObject(obj: SceneObject): boolean {
  if (isOpeningKind(obj.kind)) return true;
  return obj.kind === "cabinet";
}

/** Apparent elevation face width (mm) — matches ElevationViewport. */
function elevFaceWidth(obj: SceneObject): number {
  return obj.rotYDeg % 180 === 0
    ? obj.width
    : Math.max(obj.width, obj.depth);
}

function elevProjectCenter(wall: Wall, obj: SceneObject): number {
  const len = wallLength(wall);
  if (len < 1e-6) return 0;
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.depth / 2;
  return (cx - wall.start.x) * ux + (cy - wall.start.y) * uy;
}

function elevAlongInterval(
  wall: Wall,
  obj: SceneObject,
): [number, number] | null {
  const len = wallLength(wall);
  if (len < 1) return null;
  const t = elevProjectCenter(wall, obj);
  const half = elevFaceWidth(obj) / 2;
  const t0 = t - half;
  const t1 = t + half;
  if (t1 < -50 || t0 > len + 50) return null;
  return [Math.max(0, t0), Math.min(len, t1)];
}

function uniqueSortedCuts(values: number[], end: number): number[] {
  const unique = [...new Set(values.map((c) => Math.round(c)))].sort(
    (a, b) => a - b,
  );
  if (unique.length === 0) return [0, Math.round(end)];
  if (unique[0] !== 0) unique.unshift(0);
  if (unique[unique.length - 1] !== Math.round(end)) {
    unique.push(Math.round(end));
  }
  return unique;
}

/**
 * Auto height + width dimension chains for an elevation of `wall`.
 * Uses cabinets + openings from `items` (typically the elev viewport set).
 * Coordinates are wall-face mm (along / height-from-floor).
 */
export function buildElevationDimensionChains(
  wall: Wall,
  items: SceneObject[],
  roomHeightMm: number,
  formatLabel: DimensionLabelFormatter = defaultDimLabel,
): ElevationDimensionSegment[] {
  const segs: ElevationDimensionSegment[] = [];
  const len = wallLength(wall);
  const H = Math.max(0, roomHeightMm);
  if (len < 1 || H < 1) return segs;

  const dimItems = items.filter(isElevationDimObject);
  const wallKey = wall.id || "elev";

  /* ── Width chain (below floor): gaps + outer wall length ───────────── */
  const intervals: Array<[number, number]> = [];
  for (const obj of dimItems) {
    const iv = elevAlongInterval(wall, obj);
    if (iv) intervals.push(iv);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (!last || iv[0] > last[1] + 1) merged.push([...iv]);
    else last[1] = Math.max(last[1], iv[1]);
  }
  const widthCuts = uniqueSortedCuts(
    [0, ...merged.flat(), len],
    len,
  );
  const widthOffset = -170;
  for (let i = 0; i < widthCuts.length - 1; i++) {
    const a = widthCuts[i]!;
    const b = widthCuts[i + 1]!;
    const gap = b - a;
    if (gap < 30) continue;
    segs.push({
      id: `elev-w-${wallKey}-${i}`,
      axis: "width",
      x1: a,
      y1: widthOffset,
      x2: b,
      y2: widthOffset,
      lengthMm: gap,
      label: formatLabel(gap),
      offset: widthOffset,
    });
  }
  const widthOuter = widthOffset - 120;
  segs.push({
    id: `elev-w-${wallKey}-total`,
    axis: "width",
    x1: 0,
    y1: widthOuter,
    x2: len,
    y2: widthOuter,
    lengthMm: len,
    label: formatLabel(len),
    offset: widthOuter,
  });

  /* ── Height chain (past wall end): sill / carcass / room bands ─────── */
  const heightPts: number[] = [0, H];
  for (const obj of dimItems) {
    heightPts.push(obj.z, obj.z + obj.height);
  }
  const heightCuts = uniqueSortedCuts(heightPts, H);
  const heightOffset = len + 170;
  for (let i = 0; i < heightCuts.length - 1; i++) {
    const a = heightCuts[i]!;
    const b = heightCuts[i + 1]!;
    const gap = b - a;
    if (gap < 30) continue;
    segs.push({
      id: `elev-h-${wallKey}-${i}`,
      axis: "height",
      x1: heightOffset,
      y1: a,
      x2: heightOffset,
      y2: b,
      lengthMm: gap,
      label: formatLabel(gap),
      offset: heightOffset,
    });
  }
  const heightOuter = heightOffset + 120;
  segs.push({
    id: `elev-h-${wallKey}-total`,
    axis: "height",
    x1: heightOuter,
    y1: 0,
    x2: heightOuter,
    y2: H,
    lengthMm: H,
    label: formatLabel(H),
    offset: heightOuter,
  });

  return segs;
}

function wallLength(w: Wall): number {
  const dx = w.end.x - w.start.x;
  const dy = w.end.y - w.start.y;
  return Math.hypot(dx, dy);
}

function wallAngle(w: Wall): number {
  return Math.atan2(w.end.y - w.start.y, w.end.x - w.start.x);
}

/** Project object footprint onto wall axis → [t0, t1] along wall length. */
function projectOntoWall(wall: Wall, obj: SceneObject): [number, number] | null {
  if (obj.wallId && obj.wallId !== wall.id) return null;
  const len = wallLength(wall);
  if (len < 1) return null;
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  const corners = objectCorners(obj);
  let minT = Infinity;
  let maxT = -Infinity;
  for (const c of corners) {
    const t = (c.x - wall.start.x) * ux + (c.y - wall.start.y) * uy;
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  if (!Number.isFinite(minT)) return null;
  // Keep intervals that overlap the wall span (with small slack).
  if (maxT < -50 || minT > len + 50) return null;
  return [Math.max(0, minT), Math.min(len, maxT)];
}

function objectCorners(obj: SceneObject): Array<{ x: number; y: number }> {
  const rad = (obj.rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pts = [
    { x: 0, y: 0 },
    { x: obj.width, y: 0 },
    { x: obj.width, y: obj.depth },
    { x: 0, y: obj.depth },
  ];
  return pts.map((p) => ({
    x: obj.x + p.x * cos - p.y * sin,
    y: obj.y + p.x * sin + p.y * cos,
  }));
}

function outwardNormal(wall: Wall): { nx: number; ny: number } {
  const len = wallLength(wall);
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  // Perpendicular pointing roughly outside of CCW room loop → rotate 90° CW.
  return { nx: uy, ny: -ux };
}

/**
 * Build outer total + inner gap dimension chains for each wall (red CAD lines).
 * Pass `formatLabel` to show mm/inch (+ locale) from Global settings.
 */
export function buildDimensionChains(
  scene: CadScene,
  formatLabel: DimensionLabelFormatter = defaultDimLabel,
): DimensionSegment[] {
  const segs: DimensionSegment[] = [];
  let n = 0;

  for (const wall of scene.walls) {
    const len = wallLength(wall);
    const ang = wallAngle(wall);
    const { nx, ny } = outwardNormal(wall);
    const intervals: Array<[number, number]> = [];

    for (const obj of scene.objects) {
      if (obj.kind === "hood" || obj.kind === "annotation") continue;
      const proj = projectOntoWall(wall, obj);
      if (proj) intervals.push(proj);
    }

    intervals.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const iv of intervals) {
      const last = merged[merged.length - 1];
      if (!last || iv[0] > last[1] + 1) merged.push([...iv]);
      else last[1] = Math.max(last[1], iv[1]);
    }

    const cuts = [0, ...merged.flat(), len].filter((v, i, a) => i === 0 || v > a[i - 1] + 0.5);
    // Unique sorted
    const unique = [...new Set(cuts.map((c) => Math.round(c)))].sort((a, b) => a - b);
    if (unique[unique.length - 1] !== Math.round(len)) unique.push(Math.round(len));

    const chainOffset = 180 + (n % 2) * 40;
    // Inner gaps
    for (let i = 0; i < unique.length - 1; i++) {
      const a = unique[i]!;
      const b = unique[i + 1]!;
      const gap = b - a;
      if (gap < 30) continue;
      const x1 = wall.start.x + Math.cos(ang) * a + nx * chainOffset;
      const y1 = wall.start.y + Math.sin(ang) * a + ny * chainOffset;
      const x2 = wall.start.x + Math.cos(ang) * b + nx * chainOffset;
      const y2 = wall.start.y + Math.sin(ang) * b + ny * chainOffset;
      segs.push({
        id: `dim-${wall.id}-${i}`,
        x1,
        y1,
        x2,
        y2,
        lengthMm: gap,
        label: formatLabel(gap),
        offset: chainOffset,
      });
    }

    // Outer total
    const outer = chainOffset + 120;
    segs.push({
      id: `dim-${wall.id}-total`,
      x1: wall.start.x + nx * outer,
      y1: wall.start.y + ny * outer,
      x2: wall.end.x + nx * outer,
      y2: wall.end.y + ny * outer,
      lengthMm: len,
      label: formatLabel(len),
      offset: outer,
    });
    n += 1;
  }

  return segs;
}

/**
 * Active install dim / leader style for plan overlays + print sheets (W13-C).
 * Furniture auto-dims stay on the classic red chrome; install layer uses this.
 */
export function getSceneInstallDimStyle(scene: CadScene): InstallDimStyle {
  return resolveActiveInstallDimStyle(
    scene.activeInstallDimStyleId,
    scene.installDimStyleLibrary,
  );
}
