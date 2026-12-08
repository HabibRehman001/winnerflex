/** Design-time light fixtures: ceiling, spot, under-cabinet, plinth, handle, vitrine, under-shelf (mm). */

import type {
  DesignLightingFixtureSnap,
  DesignLightingProfile,
  SceneObject,
  SceneObjectKind,
} from "./sceneTypes.js";
import { isWallCabinetLike } from "./covering.js";
import { isBaseCabinetLike } from "./worktop.js";

export const LIGHT_FIXTURE_KINDS: readonly SceneObjectKind[] = [
  "ceilingLight",
  "spotLight",
  "underCabinetLight",
  "plinthLight",
  "handleLed",
  "vitrineLight",
  "underShelfLight",
] as const;

export type LightFixtureKind =
  | "ceilingLight"
  | "spotLight"
  | "underCabinetLight"
  | "plinthLight"
  | "handleLed"
  | "vitrineLight"
  | "underShelfLight";

export const DEFAULT_LIGHT_INTENSITY = 1;
export const DEFAULT_LIGHT_COLOR = "#fff2df";
export const DEFAULT_LIGHT_COLOR_TEMP_K = 3000;

export const DEFAULT_CEILING_LIGHT_SIZE_MM = 140;
export const DEFAULT_CEILING_LIGHT_HEIGHT_MM = 40;
export const DEFAULT_SPOT_SIZE_MM = 90;
export const DEFAULT_SPOT_HEIGHT_MM = 80;
export const DEFAULT_UNDER_CAB_STRIP_DEPTH_MM = 40;
export const DEFAULT_UNDER_CAB_STRIP_HEIGHT_MM = 18;
export const DEFAULT_PLINTH_LED_DEPTH_MM = 30;
export const DEFAULT_PLINTH_LED_HEIGHT_MM = 12;
export const DEFAULT_HANDLE_LED_DEPTH_MM = 28;
export const DEFAULT_HANDLE_LED_HEIGHT_MM = 14;
export const DEFAULT_VITRINE_SIZE_MM = 60;
export const DEFAULT_UNDER_SHELF_DEPTH_MM = 36;
export const DEFAULT_UNDER_SHELF_HEIGHT_MM = 16;

/** Floor-standing tall / vitrine units (mm). */
export const TALL_CABINET_MIN_HEIGHT_MM = 1800;

/** Optional BOM accessory codes per fixture kind. */
export const LIGHT_ACCESSORY_CODES: Record<LightFixtureKind, string> = {
  ceilingLight: "LED-CL",
  spotLight: "LED-SP",
  underCabinetLight: "LED-UC",
  plinthLight: "LED-PL",
  handleLed: "LED-HDL",
  vitrineLight: "LED-VIT",
  underShelfLight: "LED-USH",
};

export function isLightFixtureKind(kind: SceneObjectKind): boolean {
  return (
    kind === "ceilingLight" ||
    kind === "spotLight" ||
    kind === "underCabinetLight" ||
    kind === "plinthLight" ||
    kind === "handleLed" ||
    kind === "vitrineLight" ||
    kind === "underShelfLight"
  );
}

export function lightFixtureLabel(kind: LightFixtureKind): string {
  switch (kind) {
    case "ceilingLight":
      return "Ceiling light";
    case "spotLight":
      return "Spot light";
    case "underCabinetLight":
      return "Under-cabinet LED";
    case "plinthLight":
      return "Plinth LED";
    case "handleLed":
      return "Handle LED";
    case "vitrineLight":
      return "Vitrine / internal light";
    case "underShelfLight":
      return "Under-shelf LED";
  }
}

export function lightAccessoryCode(kind: LightFixtureKind): string {
  return LIGHT_ACCESSORY_CODES[kind];
}

/** Approximate black-body hex for Kelvin (clean-room; mirrors perspectiveStore). */
export function kelvinToLightHex(kelvin: number): string {
  const t = Math.max(1000, Math.min(12000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (t <= 66) {
    r = 255;
    g = Math.min(255, Math.max(0, 99.4705 * Math.log(t) - 161.1196));
    b =
      t <= 19
        ? 0
        : Math.min(255, Math.max(0, 138.5177 * Math.log(t - 10) - 305.0448));
  } else {
    r = Math.min(255, Math.max(0, 329.6987 * (t - 60) ** -0.1332));
    g = Math.min(255, Math.max(0, 288.1222 * (t - 60) ** -0.0755));
    b = 255;
  }
  const h = (n: number) => Math.round(n).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Effective emitter color: explicit lightColor, else Kelvin, else warm white. */
export function resolveLightColor(obj: SceneObject): string {
  if (obj.lightColor && /^#[0-9a-fA-F]{6}$/.test(obj.lightColor)) {
    return obj.lightColor;
  }
  if (obj.color && /^#[0-9a-fA-F]{6}$/.test(obj.color)) {
    return obj.color;
  }
  if (
    typeof obj.lightColorTemp === "number" &&
    Number.isFinite(obj.lightColorTemp)
  ) {
    return kelvinToLightHex(obj.lightColorTemp);
  }
  return DEFAULT_LIGHT_COLOR;
}

function stampId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function lightDefaults(partial?: {
  intensity?: number;
  color?: string;
  colorTemp?: number;
  enabled?: boolean;
}): Pick<
  SceneObject,
  "lightEnabled" | "lightIntensity" | "lightColor" | "lightColorTemp" | "color"
> {
  const colorTemp = partial?.colorTemp ?? DEFAULT_LIGHT_COLOR_TEMP_K;
  const color =
    partial?.color ?? kelvinToLightHex(colorTemp) ?? DEFAULT_LIGHT_COLOR;
  return {
    lightEnabled: partial?.enabled ?? true,
    lightIntensity: partial?.intensity ?? DEFAULT_LIGHT_INTENSITY,
    lightColor: color,
    lightColorTemp: colorTemp,
    color,
  };
}

/** Floor-standing tall / display cabinets suitable for vitrine lights. */
export function isTallCabinetLike(obj: SceneObject): boolean {
  if (obj.kind !== "cabinet" && obj.kind !== "island") return false;
  if (obj.z >= 400) return false;
  return obj.height >= TALL_CABINET_MIN_HEIGHT_MM;
}

/** Cabinets that can take an integrated-handle LED strip. */
export function isHandleLedCandidate(obj: SceneObject): boolean {
  if (obj.kind !== "cabinet" && obj.kind !== "island") return false;
  return obj.handle?.style === "integrated";
}

/** Wall or tall units that can take under-shelf LEDs. */
export function isUnderShelfCandidate(obj: SceneObject): boolean {
  if (obj.kind !== "cabinet" && obj.kind !== "island") return false;
  return isWallCabinetLike(obj) || isTallCabinetLike(obj);
}

/** Freestanding ceiling disc at room height (or given z). */
export function buildCeilingLight(opts: {
  x: number;
  y: number;
  roomHeightMm: number;
  id?: string;
  intensity?: number;
  color?: string;
  colorTemp?: number;
}): SceneObject {
  const size = DEFAULT_CEILING_LIGHT_SIZE_MM;
  const height = DEFAULT_CEILING_LIGHT_HEIGHT_MM;
  const z = Math.max(0, opts.roomHeightMm - height - 20);
  return {
    id: opts.id ?? stampId("ceil-light"),
    kind: "ceilingLight",
    name: "Ceiling light",
    sku: LIGHT_ACCESSORY_CODES.ceilingLight,
    description: "Ceiling light fixture",
    wallId: null,
    x: opts.x - size / 2,
    y: opts.y - size / 2,
    z,
    width: size,
    depth: size,
    height,
    rotYDeg: 0,
    ...lightDefaults(opts),
  };
}

/** Downward spot (pendant / track-style) at mid-high z. */
export function buildSpotLight(opts: {
  x: number;
  y: number;
  z?: number;
  id?: string;
  intensity?: number;
  color?: string;
  colorTemp?: number;
}): SceneObject {
  const size = DEFAULT_SPOT_SIZE_MM;
  const height = DEFAULT_SPOT_HEIGHT_MM;
  return {
    id: opts.id ?? stampId("spot-light"),
    kind: "spotLight",
    name: "Spot light",
    sku: LIGHT_ACCESSORY_CODES.spotLight,
    description: "Spot light fixture",
    wallId: null,
    x: opts.x - size / 2,
    y: opts.y - size / 2,
    z: opts.z ?? 2100,
    width: size,
    depth: size,
    height,
    rotYDeg: 0,
    ...lightDefaults(opts),
  };
}

/** Linear LED under the front of a wall cabinet. */
export function buildUnderCabinetLightForCabinet(
  cab: SceneObject,
  opts?: { id?: string; intensity?: number; color?: string; colorTemp?: number },
): SceneObject {
  const depth = DEFAULT_UNDER_CAB_STRIP_DEPTH_MM;
  const height = DEFAULT_UNDER_CAB_STRIP_HEIGHT_MM;
  return {
    id: opts?.id ?? stampId("ucab-light"),
    kind: "underCabinetLight",
    name: `Under-cabinet LED (${cab.name})`,
    sku: LIGHT_ACCESSORY_CODES.underCabinetLight,
    description: `Under-cabinet LED for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: cab.x,
    y: cab.y,
    z: Math.max(0, cab.z - height - 4),
    width: cab.width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    ...lightDefaults(opts),
  };
}

/** Toe-kick / plinth LED strip along a base cabinet footprint. */
export function buildPlinthLightForCabinet(
  cab: SceneObject,
  opts?: {
    id?: string;
    intensity?: number;
    color?: string;
    colorTemp?: number;
    heightMm?: number;
  },
): SceneObject {
  const depth = DEFAULT_PLINTH_LED_DEPTH_MM;
  const height = opts?.heightMm ?? DEFAULT_PLINTH_LED_HEIGHT_MM;
  return {
    id: opts?.id ?? stampId("plinth-light"),
    kind: "plinthLight",
    name: `Plinth LED (${cab.name})`,
    sku: LIGHT_ACCESSORY_CODES.plinthLight,
    description: `Plinth LED for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: cab.x,
    y: cab.y,
    z: Math.max(0, 40 - height),
    width: cab.width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    ...lightDefaults(opts),
  };
}

/**
 * Integrated-handle LED strip along the cabinet front edge
 * (handle groove / rail).
 */
export function buildHandleLedForCabinet(
  cab: SceneObject,
  opts?: { id?: string; intensity?: number; color?: string; colorTemp?: number },
): SceneObject {
  const depth = DEFAULT_HANDLE_LED_DEPTH_MM;
  const height = DEFAULT_HANDLE_LED_HEIGHT_MM;
  const handle = cab.handle;
  const alongTop =
    handle?.position === "top" || handle?.position === "bottom";
  const width = alongTop ? cab.width : Math.min(cab.width, 80);
  const z =
    handle?.position === "top"
      ? cab.z + cab.height - height - 8
      : handle?.position === "bottom"
        ? cab.z + 8
        : cab.z + cab.height * 0.45;
  const xOff =
    handle?.position === "left"
      ? 0
      : handle?.position === "right"
        ? Math.max(0, cab.width - width)
        : 0;
  return {
    id: opts?.id ?? stampId("handle-led"),
    kind: "handleLed",
    name: `Handle LED (${cab.name})`,
    sku: LIGHT_ACCESSORY_CODES.handleLed,
    description: `Handle LED for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: cab.x + xOff,
    y: cab.y,
    z,
    width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    ...lightDefaults(opts),
  };
}

/** Internal cabinet / glass-door vitrine spot near mid-height. */
export function buildVitrineLightForCabinet(
  cab: SceneObject,
  opts?: { id?: string; intensity?: number; color?: string; colorTemp?: number },
): SceneObject {
  const size = DEFAULT_VITRINE_SIZE_MM;
  const height = size;
  return {
    id: opts?.id ?? stampId("vitrine-light"),
    kind: "vitrineLight",
    name: `Vitrine light (${cab.name})`,
    sku: LIGHT_ACCESSORY_CODES.vitrineLight,
    description: `Vitrine light for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: cab.x + (cab.width - size) / 2,
    y: cab.y + Math.max(20, cab.depth * 0.35 - size / 2),
    z: cab.z + cab.height * 0.55,
    width: size,
    depth: size,
    height,
    rotYDeg: cab.rotYDeg,
    ...lightDefaults(opts),
  };
}

/** Under-shelf LED strip inside wall / tall cabinets. */
export function buildUnderShelfLightForCabinet(
  cab: SceneObject,
  opts?: { id?: string; intensity?: number; color?: string; colorTemp?: number },
): SceneObject {
  const depth = DEFAULT_UNDER_SHELF_DEPTH_MM;
  const height = DEFAULT_UNDER_SHELF_HEIGHT_MM;
  const shelfZ = cab.z + cab.height * (isTallCabinetLike(cab) ? 0.4 : 0.35);
  return {
    id: opts?.id ?? stampId("ush-light"),
    kind: "underShelfLight",
    name: `Under-shelf LED (${cab.name})`,
    sku: LIGHT_ACCESSORY_CODES.underShelfLight,
    description: `Under-shelf LED for ${cab.id}`,
    wallId: cab.wallId ?? null,
    x: cab.x,
    y: cab.y,
    z: Math.max(cab.z + 40, shelfZ),
    width: cab.width,
    depth,
    height,
    rotYDeg: cab.rotYDeg,
    ...lightDefaults(opts),
  };
}

/** Parent cabinet id encoded in description ("… for <id>"). */
export function lightParentId(obj: SceneObject): string | null {
  const m = /^(.+) for (.+)$/i.exec(obj.description ?? "");
  return m?.[2] ?? null;
}

export function hasLightFor(
  objects: SceneObject[],
  kind: LightFixtureKind,
  parentId: string,
): boolean {
  return objects.some(
    (o) => o.kind === kind && lightParentId(o) === parentId,
  );
}

export function findLightFor(
  objects: SceneObject[],
  kind: LightFixtureKind,
  parentId: string,
): SceneObject | undefined {
  return objects.find(
    (o) => o.kind === kind && lightParentId(o) === parentId,
  );
}

export function selectWallCabinetsForUnderLights(
  objects: SceneObject[],
  selectedIds: string[],
  activeWallId: string | null,
): SceneObject[] {
  let cabs = selectedIds
    .map((id) => objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isWallCabinetLike(o!));
  if (cabs.length === 0 && activeWallId) {
    cabs = objects.filter(
      (o) => isWallCabinetLike(o) && o.wallId === activeWallId,
    );
  }
  if (cabs.length === 0) {
    cabs = objects.filter(isWallCabinetLike);
  }
  return cabs;
}

export function selectBaseCabinetsForPlinthLights(
  objects: SceneObject[],
  selectedIds: string[],
  activeWallId: string | null,
): SceneObject[] {
  let cabs = selectedIds
    .map((id) => objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isBaseCabinetLike(o!));
  if (cabs.length === 0 && activeWallId) {
    cabs = objects.filter(
      (o) => isBaseCabinetLike(o) && o.wallId === activeWallId,
    );
  }
  if (cabs.length === 0) {
    cabs = objects.filter(isBaseCabinetLike);
  }
  return cabs;
}

export function selectCabinetsForHandleLeds(
  objects: SceneObject[],
  selectedIds: string[],
  activeWallId: string | null,
): SceneObject[] {
  let cabs = selectedIds
    .map((id) => objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isHandleLedCandidate(o!));
  if (cabs.length === 0 && activeWallId) {
    cabs = objects.filter(
      (o) => isHandleLedCandidate(o) && o.wallId === activeWallId,
    );
  }
  if (cabs.length === 0) {
    cabs = objects.filter(isHandleLedCandidate);
  }
  return cabs;
}

export function selectTallCabinetsForVitrine(
  objects: SceneObject[],
  selectedIds: string[],
  activeWallId: string | null,
): SceneObject[] {
  let cabs = selectedIds
    .map((id) => objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isTallCabinetLike(o!));
  if (cabs.length === 0 && activeWallId) {
    cabs = objects.filter(
      (o) => isTallCabinetLike(o) && o.wallId === activeWallId,
    );
  }
  if (cabs.length === 0) {
    cabs = objects.filter(isTallCabinetLike);
  }
  return cabs;
}

export function selectCabinetsForUnderShelf(
  objects: SceneObject[],
  selectedIds: string[],
  activeWallId: string | null,
): SceneObject[] {
  let cabs = selectedIds
    .map((id) => objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => Boolean(o) && isUnderShelfCandidate(o!));
  if (cabs.length === 0 && activeWallId) {
    cabs = objects.filter(
      (o) => isUnderShelfCandidate(o) && o.wallId === activeWallId,
    );
  }
  if (cabs.length === 0) {
    cabs = objects.filter(isUnderShelfCandidate);
  }
  return cabs;
}

/**
 * Mood-linked intensity scale for a fixture.
 * Ceiling/spot follow interiorIntensity; cabinet strips follow cabinetIntensity
 * so Noon (interior off) kills design LEDs with the mood preset.
 */
export function fixtureMoodScale(
  kind: SceneObjectKind,
  interiorIntensity: number,
  cabinetIntensity: number,
): number {
  if (
    kind === "underCabinetLight" ||
    kind === "plinthLight" ||
    kind === "handleLed" ||
    kind === "vitrineLight" ||
    kind === "underShelfLight"
  ) {
    return cabinetIntensity;
  }
  if (kind === "ceilingLight" || kind === "spotLight") {
    return interiorIntensity;
  }
  return interiorIntensity;
}

export function effectiveFixtureIntensity(
  obj: SceneObject,
  interiorIntensity: number,
  cabinetIntensity: number,
): number {
  if (!isLightFixtureKind(obj.kind)) return 0;
  if (obj.lightEnabled === false) return 0;
  const local = Math.max(0, obj.lightIntensity ?? DEFAULT_LIGHT_INTENSITY);
  const mood = fixtureMoodScale(
    obj.kind,
    interiorIntensity,
    cabinetIntensity,
  );
  return local * mood;
}

/** Snapshot all design fixtures for a named profile. */
export function snapshotDesignLightingFixtures(
  objects: SceneObject[],
): DesignLightingFixtureSnap[] {
  return objects
    .filter((o) => isLightFixtureKind(o.kind))
    .map((o) => ({
      objectId: o.id,
      kind: o.kind,
      lightEnabled: o.lightEnabled !== false,
      lightIntensity: o.lightIntensity ?? DEFAULT_LIGHT_INTENSITY,
      lightColor: resolveLightColor(o),
      lightColorTemp: o.lightColorTemp,
      parentId: lightParentId(o) ?? undefined,
    }));
}

export function buildDesignLightingProfile(
  name: string,
  objects: SceneObject[],
  id?: string,
): DesignLightingProfile {
  return {
    id: id ?? stampId("lit-prof"),
    name: name.trim() || "Lighting profile",
    fixtures: snapshotDesignLightingFixtures(objects),
    savedAt: new Date().toISOString(),
  };
}

/**
 * Apply a saved profile onto objects: match by objectId first, then kind+parent.
 * Returns a new objects array (does not mutate).
 */
export function applyDesignLightingProfileToObjects(
  objects: SceneObject[],
  profile: DesignLightingProfile,
): SceneObject[] {
  const byId = new Map(profile.fixtures.map((f) => [f.objectId, f]));
  const byParentKind = new Map<string, DesignLightingFixtureSnap>();
  for (const f of profile.fixtures) {
    if (f.parentId) {
      byParentKind.set(`${f.kind}::${f.parentId}`, f);
    }
  }
  return objects.map((o) => {
    if (!isLightFixtureKind(o.kind)) return o;
    let snap = byId.get(o.id);
    if (!snap) {
      const parent = lightParentId(o);
      if (parent) snap = byParentKind.get(`${o.kind}::${parent}`);
    }
    if (!snap) return o;
    return {
      ...o,
      lightEnabled: snap.lightEnabled,
      lightIntensity: snap.lightIntensity,
      lightColor: snap.lightColor,
      lightColorTemp: snap.lightColorTemp,
      color: snap.lightColor,
    };
  });
}

/** BOM accessory option codes for lights attached to a cabinet. */
export function lightAccessoryCodesForCabinet(
  objects: SceneObject[],
  cabinetId: string,
): string[] {
  const codes: string[] = [];
  for (const o of objects) {
    if (!isLightFixtureKind(o.kind)) continue;
    if (lightParentId(o) !== cabinetId) continue;
    if (o.lightEnabled === false) continue;
    codes.push(lightAccessoryCode(o.kind as LightFixtureKind));
  }
  return [...new Set(codes)].sort();
}
