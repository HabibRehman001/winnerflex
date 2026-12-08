/**
 * Article handle / door-front / appliance option helpers (Wave 4 · W4-C).
 * Style library deepen (Wave 9 · W9-C). Clean-room — no Ghidra paste.
 */

import {
  CATALOG_DOOR_FRONTS,
  CATALOG_FINISHES,
  getCatalogDoorFront,
  getCatalogFinish,
  type CatalogDoorFront,
} from "./catalogBrowserData.js";
import { lightAccessoryCodesForCabinet } from "./lighting.js";
import {
  articleDoorFrontFromLibraryPreset,
  articleHandleFromLibraryPreset,
  getDoorFrontLibraryPreset,
  getHandleLibraryPreset,
} from "./styleLibrary.js";
import type {
  ApplianceConfig,
  ApplianceFuel,
  ApplianceHinge,
  ArticleDoorFront,
  ArticleHandle,
  DoorFrontTypeId,
  HandlePosition,
  HandleStyle,
  SceneObject,
} from "./sceneTypes.js";

export const DEFAULT_HANDLE_OFFSET_MM = 40;

export const HANDLE_STYLE_LABELS: Record<HandleStyle, string> = {
  none: "None",
  bar: "Bar",
  knob: "Knob",
  integrated: "Integrated",
  cup: "Cup",
  bow: "Bow",
};

export const HANDLE_POSITION_LABELS: Record<HandlePosition, string> = {
  left: "Left",
  right: "Right",
  top: "Top",
  bottom: "Bottom",
};

export const APPLIANCE_FUEL_LABELS: Record<ApplianceFuel, string> = {
  electric: "Electric",
  gas: "Gas",
  induction: "Induction",
  other: "Other",
};

export const APPLIANCE_HINGE_LABELS: Record<ApplianceHinge, string> = {
  left: "Left",
  right: "Right",
  top: "Top",
  none: "None",
};

export const HANDLE_STYLES: readonly HandleStyle[] = [
  "none",
  "bar",
  "knob",
  "cup",
  "bow",
  "integrated",
] as const;

export const HANDLE_POSITIONS: readonly HandlePosition[] = [
  "left",
  "right",
  "top",
  "bottom",
] as const;

export const APPLIANCE_FUELS: readonly ApplianceFuel[] = [
  "electric",
  "gas",
  "induction",
  "other",
] as const;

export const APPLIANCE_HINGES: readonly ApplianceHinge[] = [
  "left",
  "right",
  "top",
  "none",
] as const;

export const DOOR_FRONT_TYPE_LABELS: Record<DoorFrontTypeId, string> = {
  slab: "Slab",
  shaker: "Shaker",
  frame: "Frame",
  glass: "Glass",
  laminate: "Laminate",
  reeded: "Reeded",
  highgloss: "High-gloss",
  matte: "Matte",
};

function optionalPositiveMm(v: unknown): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(n);
}

function optionalNonNegMm(v: unknown): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n);
}

export function defaultArticleHandle(
  partial?: Partial<ArticleHandle>,
): ArticleHandle {
  const style = partial?.style ?? "bar";
  const base: ArticleHandle = {
    style,
    position: partial?.position ?? "right",
    offsetMm:
      typeof partial?.offsetMm === "number" && Number.isFinite(partial.offsetMm)
        ? Math.max(0, Math.round(partial.offsetMm))
        : DEFAULT_HANDLE_OFFSET_MM,
  };
  if (partial?.presetId?.trim()) base.presetId = partial.presetId.trim();
  const lengthMm = optionalNonNegMm(partial?.lengthMm);
  if (lengthMm != null) base.lengthMm = lengthMm;
  const diameterMm = optionalPositiveMm(partial?.diameterMm);
  if (diameterMm != null) base.diameterMm = diameterMm;
  if (partial?.finishColor?.trim()) base.finishColor = partial.finishColor.trim();
  return base;
}

export function defaultDoorFront(
  partial?: Partial<ArticleDoorFront>,
): ArticleDoorFront {
  const typeId = partial?.typeId ?? "slab";
  const front: ArticleDoorFront = {
    typeId: isDoorFrontTypeId(typeId) ? typeId : "slab",
  };
  if (partial?.finishId?.trim()) front.finishId = partial.finishId.trim();
  if (partial?.presetId?.trim()) front.presetId = partial.presetId.trim();
  return front;
}

export function defaultApplianceConfig(
  obj?: Pick<SceneObject, "width" | "height" | "depth">,
  partial?: Partial<ApplianceConfig>,
): ApplianceConfig {
  const builtIn = partial?.builtIn ?? true;
  const freestanding = partial?.freestanding ?? !builtIn;
  const cfg: ApplianceConfig = {
    builtIn,
    freestanding: builtIn ? false : freestanding,
    fuel: partial?.fuel ?? "electric",
    hinge: partial?.hinge ?? "left",
    nicheFit: partial?.nicheFit ?? builtIn,
    nicheWidthMm: partial?.nicheWidthMm ?? obj?.width ?? 600,
    nicheHeightMm: partial?.nicheHeightMm ?? obj?.height ?? 600,
    nicheDepthMm: partial?.nicheDepthMm ?? obj?.depth ?? 560,
  };
  const swingDepth = optionalPositiveMm(partial?.swingDepthMm);
  if (swingDepth != null) cfg.swingDepthMm = swingDepth;
  return cfg;
}

export function isHandleStyle(v: unknown): v is HandleStyle {
  return (
    v === "none" ||
    v === "bar" ||
    v === "knob" ||
    v === "integrated" ||
    v === "cup" ||
    v === "bow"
  );
}

export function isHandlePosition(v: unknown): v is HandlePosition {
  return v === "left" || v === "right" || v === "top" || v === "bottom";
}

export function isDoorFrontTypeId(v: unknown): v is DoorFrontTypeId {
  return (
    v === "slab" ||
    v === "shaker" ||
    v === "frame" ||
    v === "glass" ||
    v === "laminate" ||
    v === "reeded" ||
    v === "highgloss" ||
    v === "matte"
  );
}

export function isApplianceFuel(v: unknown): v is ApplianceFuel {
  return (
    v === "electric" || v === "gas" || v === "induction" || v === "other"
  );
}

export function isApplianceHinge(v: unknown): v is ApplianceHinge {
  return v === "left" || v === "right" || v === "top" || v === "none";
}

export function normalizeArticleHandle(raw: unknown): ArticleHandle | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  if (!isHandleStyle(rec.style)) return undefined;
  const position = isHandlePosition(rec.position) ? rec.position : "right";
  const offsetRaw = Number(rec.offsetMm);
  const handle = defaultArticleHandle({
    style: rec.style,
    position,
    offsetMm: Number.isFinite(offsetRaw)
      ? Math.max(0, Math.round(offsetRaw))
      : DEFAULT_HANDLE_OFFSET_MM,
    ...(typeof rec.presetId === "string" ? { presetId: rec.presetId } : {}),
    ...(rec.lengthMm != null ? { lengthMm: Number(rec.lengthMm) } : {}),
    ...(rec.diameterMm != null ? { diameterMm: Number(rec.diameterMm) } : {}),
    ...(typeof rec.finishColor === "string"
      ? { finishColor: rec.finishColor }
      : {}),
  });
  return handle;
}

export function normalizeDoorFront(raw: unknown): ArticleDoorFront | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  if (!isDoorFrontTypeId(rec.typeId)) return undefined;
  return defaultDoorFront({
    typeId: rec.typeId,
    ...(typeof rec.finishId === "string" ? { finishId: rec.finishId } : {}),
    ...(typeof rec.presetId === "string" ? { presetId: rec.presetId } : {}),
  });
}

export function normalizeApplianceConfig(
  raw: unknown,
): ApplianceConfig | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  const builtIn = Boolean(rec.builtIn);
  const freestanding = rec.freestanding != null ? Boolean(rec.freestanding) : !builtIn;
  const cfg: ApplianceConfig = {
    builtIn,
    freestanding: builtIn ? false : freestanding,
  };
  if (isApplianceFuel(rec.fuel)) cfg.fuel = rec.fuel;
  if (isApplianceHinge(rec.hinge)) cfg.hinge = rec.hinge;
  if (rec.nicheFit != null) cfg.nicheFit = Boolean(rec.nicheFit);
  for (const key of [
    "nicheWidthMm",
    "nicheHeightMm",
    "nicheDepthMm",
    "swingDepthMm",
  ] as const) {
    const n = Number(rec[key]);
    if (Number.isFinite(n) && n > 0) cfg[key] = Math.round(n);
  }
  return cfg;
}

export function sameArticleHandle(
  a: ArticleHandle | undefined,
  b: ArticleHandle | undefined,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return (
    a.style === b.style &&
    a.position === b.position &&
    a.offsetMm === b.offsetMm &&
    a.presetId === b.presetId &&
    a.lengthMm === b.lengthMm &&
    a.diameterMm === b.diameterMm &&
    a.finishColor === b.finishColor
  );
}

export function sameDoorFront(
  a: ArticleDoorFront | undefined,
  b: ArticleDoorFront | undefined,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return (
    a.typeId === b.typeId &&
    a.finishId === b.finishId &&
    a.presetId === b.presetId
  );
}

export function sameApplianceConfig(
  a: ApplianceConfig | undefined,
  b: ApplianceConfig | undefined,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return (
    a.builtIn === b.builtIn &&
    a.freestanding === b.freestanding &&
    a.fuel === b.fuel &&
    a.hinge === b.hinge &&
    a.swingDepthMm === b.swingDepthMm &&
    a.nicheFit === b.nicheFit &&
    a.nicheWidthMm === b.nicheWidthMm &&
    a.nicheHeightMm === b.nicheHeightMm &&
    a.nicheDepthMm === b.nicheDepthMm
  );
}

export function isCabinetLikeForOptions(obj: SceneObject): boolean {
  return obj.kind === "cabinet" || obj.kind === "island";
}

export function isApplianceLikeForOptions(obj: SceneObject): boolean {
  return obj.kind === "appliance" || obj.kind === "hood";
}

/** Effective handle (defaults when unset but style requested). */
export function resolveHandle(obj: SceneObject): ArticleHandle | null {
  if (!isCabinetLikeForOptions(obj)) return null;
  if (!obj.handle) return null;
  return defaultArticleHandle(obj.handle);
}

export function resolveDoorFront(obj: SceneObject): ArticleDoorFront | null {
  if (!isCabinetLikeForOptions(obj)) return null;
  if (!obj.doorFront) return null;
  return defaultDoorFront(obj.doorFront);
}

export function resolveDoorFrontPreset(
  obj: SceneObject,
): CatalogDoorFront | undefined {
  const front = resolveDoorFront(obj);
  if (!front) return undefined;
  return getCatalogDoorFront(front.typeId);
}

/** Live front tint: doorFront.finishId → object.finishId → object.color → preset. */
export function resolveDoorFrontColor(obj: SceneObject): string {
  const front = resolveDoorFront(obj);
  const finishId = front?.finishId ?? obj.finishId;
  if (finishId) {
    const finish = getCatalogFinish(finishId);
    if (finish) return finish.color;
  }
  if (obj.color) return obj.color;
  if (front?.presetId) {
    const lib = getDoorFrontLibraryPreset(front.presetId);
    if (lib) return lib.previewColor;
  }
  const preset = front ? getCatalogDoorFront(front.typeId) : undefined;
  return preset?.defaultColor ?? "#d8dde3";
}

function handleStyleBomToken(style: HandleStyle): string {
  if (style === "bar") return "BAR";
  if (style === "knob") return "KNOB";
  if (style === "cup") return "CUP";
  if (style === "bow") return "BOW";
  if (style === "integrated") return "INT";
  return "NONE";
}

function handlePosBomToken(position: HandlePosition): string {
  if (position === "left") return "L";
  if (position === "right") return "R";
  if (position === "top") return "T";
  return "B";
}

/**
 * BOM / quote option codes for an article instance.
 * e.g. HDL-BAR160-R, FRT-SHAKER-OAK, APL-BI-GAS-L, LED-HDL
 *
 * Pass `allObjects` so cabinet-linked design lights (handle / vitrine /
 * under-shelf) can contribute accessory codes.
 */
export function optionCodesForObject(
  obj: SceneObject,
  allObjects?: SceneObject[],
): string[] {
  const codes: string[] = [];
  const handle = resolveHandle(obj);
  if (handle && handle.style !== "none") {
    const pos = handlePosBomToken(handle.position);
    const lib =
      handle.presetId != null
        ? getHandleLibraryPreset(handle.presetId)
        : undefined;
    const styleToken = lib?.code ?? handleStyleBomToken(handle.style);
    codes.push(`HDL-${styleToken}-${pos}`);
  }
  const front = resolveDoorFront(obj);
  if (front) {
    const lib =
      front.presetId != null
        ? getDoorFrontLibraryPreset(front.presetId)
        : undefined;
    if (lib) {
      codes.push(`FRT-${lib.code}`);
    } else {
      const fin = (front.finishId ?? obj.finishId ?? "DEF").toUpperCase();
      codes.push(`FRT-${front.typeId.toUpperCase()}-${fin}`);
    }
  }
  if (isApplianceLikeForOptions(obj) && obj.applianceConfig) {
    const cfg = obj.applianceConfig;
    const mount = cfg.builtIn ? "BI" : cfg.freestanding ? "FS" : "NA";
    const fuel = (cfg.fuel ?? "OT").slice(0, 3).toUpperCase();
    const hinge =
      cfg.hinge === "left"
        ? "L"
        : cfg.hinge === "right"
          ? "R"
          : cfg.hinge === "top"
            ? "T"
            : "N";
    codes.push(`APL-${mount}-${fuel}-${hinge}`);
    if (cfg.nicheFit && cfg.nicheWidthMm && cfg.nicheHeightMm) {
      codes.push(
        `NICHE-${Math.round(cfg.nicheWidthMm)}x${Math.round(cfg.nicheHeightMm)}`,
      );
    }
  }
  if (allObjects && (obj.kind === "cabinet" || obj.kind === "island")) {
    codes.push(...lightAccessoryCodesForCabinet(allObjects, obj.id));
  }
  if (obj.kind === "worktop") {
    if (obj.edgeProfile?.code) codes.push(obj.edgeProfile.code);
    if (obj.splash?.code) codes.push(obj.splash.code);
  }
  return codes;
}

export function formatOptionCodesSuffix(
  obj: SceneObject,
  allObjects?: SceneObject[],
): string {
  const codes = optionCodesForObject(obj, allObjects);
  return codes.length ? ` · ${codes.join(" · ")}` : "";
}

/** Elevation-local handle mark (mm within cabinet face rect). */
export interface ElevHandleMark {
  cx: number;
  cy: number;
  /** bar: horizontal span; knob: radius; integrated: groove length */
  kind: HandleStyle;
  w: number;
  h: number;
  color?: string;
}

/**
 * Handle mark in elevation face coordinates (origin = top-left of cabinet face).
 * faceW / faceH are elevWidth × height in mm.
 */
export function elevHandleMark(
  faceW: number,
  faceH: number,
  handle: ArticleHandle,
): ElevHandleMark | null {
  if (handle.style === "none") return null;
  const offset = Math.max(0, Math.min(handle.offsetMm, Math.min(faceW, faceH) / 2));
  let cx = faceW / 2;
  let cy = faceH / 2;
  if (handle.position === "left") cx = offset;
  else if (handle.position === "right") cx = faceW - offset;
  else if (handle.position === "top") cy = offset;
  else cy = faceH - offset;

  const color = handle.finishColor;
  const vertical =
    handle.position === "left" || handle.position === "right";

  if (handle.style === "knob") {
    const d = handle.diameterMm ?? 18;
    return { cx, cy, kind: "knob", w: d, h: d, color };
  }
  if (handle.style === "integrated") {
    const alongTop = handle.position === "top" || handle.position === "bottom";
    return {
      cx: alongTop ? faceW / 2 : cx,
      cy: alongTop ? cy : faceH / 2,
      kind: "integrated",
      w: alongTop ? Math.max(40, faceW * 0.7) : 10,
      h: alongTop ? 8 : Math.max(40, faceH * 0.55),
      color,
    };
  }
  if (handle.style === "cup") {
    const len = handle.lengthMm ?? 64;
    const thick = handle.diameterMm ?? 18;
    return {
      cx: vertical ? cx : faceW / 2,
      cy: vertical ? faceH / 2 : cy,
      kind: "cup",
      w: vertical ? thick : Math.min(len, faceW * 0.5),
      h: vertical ? Math.min(len, faceH * 0.45) : thick,
      color,
    };
  }
  // bar + bow
  const len =
    handle.lengthMm ??
    (handle.style === "bow"
      ? Math.max(64, Math.min(180, faceW * 0.32))
      : Math.max(48, Math.min(160, (vertical ? faceH : faceW) * 0.35)));
  const thick = handle.style === "bow" ? 12 : 10;
  return {
    cx: vertical ? cx : faceW / 2,
    cy: vertical ? faceH / 2 : cy,
    kind: handle.style === "bow" ? "bow" : "bar",
    w: vertical ? thick : Math.min(len, faceW * 0.85),
    h: vertical ? Math.min(len, faceH * 0.85) : thick,
    color,
  };
}

/**
 * Local-space handle centre on the cabinet front face (mm).
 * Origin = object plan corner; Y up; front at local Z = depth.
 */
export function handleLocalCentreMm(
  obj: SceneObject,
  handle: ArticleHandle,
): { x: number; y: number; z: number } {
  const offset = Math.max(0, handle.offsetMm);
  let x = obj.width / 2;
  let y = obj.height / 2;
  const z = obj.depth + 8;
  if (handle.position === "left") x = offset;
  else if (handle.position === "right") x = obj.width - offset;
  else if (handle.position === "top") y = obj.height - offset;
  else if (handle.position === "bottom") y = offset;
  return { x, y, z };
}

export function doorFrontCatalogList(): readonly CatalogDoorFront[] {
  return CATALOG_DOOR_FRONTS;
}

export function doorFrontFinishChoices(): readonly {
  id: string;
  name: string;
  color: string;
}[] {
  return CATALOG_FINISHES;
}

/** Build ArticleHandle from a style-library preset id. */
export function articleHandleFromPresetId(
  presetId: string,
  override?: Partial<ArticleHandle>,
): ArticleHandle | null {
  const preset = getHandleLibraryPreset(presetId);
  if (!preset) return null;
  return articleHandleFromLibraryPreset(preset, override);
}

/** Build ArticleDoorFront from a style-library preset id. */
export function articleDoorFrontFromPresetId(
  presetId: string,
  override?: Partial<ArticleDoorFront>,
): ArticleDoorFront | null {
  const preset = getDoorFrontLibraryPreset(presetId);
  if (!preset) return null;
  return articleDoorFrontFromLibraryPreset(preset, override);
}
