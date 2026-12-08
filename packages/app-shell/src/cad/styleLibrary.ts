/**
 * Handle / door-front style library (Wave 9 · W9-C).
 * Honesty: local demo style packs — not manufacturer BTR / front catalogues.
 */

import type {
  ArticleDoorFront,
  ArticleHandle,
  DoorFrontTypeId,
  HandlePosition,
  HandleStyle,
} from "./sceneTypes.js";

export const STYLE_LIBRARY_HONESTY =
  "Local demo style packs — not manufacturer BTR / front catalogues.";

export const HANDLE_LIBRARY_STORAGE_KEY =
  "studiocad.handle-style-library.custom.v1";
export const DOOR_FRONT_LIBRARY_STORAGE_KEY =
  "studiocad.door-front-style-library.custom.v1";

export type HandleLibraryPreset = {
  id: string;
  name: string;
  /** BOM fragment (e.g. BAR160, KNOB32). */
  code: string;
  style: HandleStyle;
  description: string;
  /** Preview / metal swatch. */
  previewColor: string;
  defaultPosition: HandlePosition;
  defaultOffsetMm: number;
  /** Bar / cup / bow length along the grip (mm). */
  lengthMm?: number;
  /** Knob / cup diameter (mm). */
  diameterMm?: number;
  /** Projection off the door face (mm) — metadata for BOM / UI. */
  projectionMm?: number;
  /** True for built-in demo rows. */
  builtin: boolean;
};

export type DoorFrontLibraryPreset = {
  id: string;
  name: string;
  /** BOM fragment (e.g. SHAKER-OAK). */
  code: string;
  typeId: DoorFrontTypeId;
  description: string;
  previewColor: string;
  finishId?: string;
  /** Shaker / frame panel inset hint (mm) — preview metadata. */
  panelInsetMm?: number;
  builtin: boolean;
};

export const BUILTIN_HANDLE_LIBRARY: readonly HandleLibraryPreset[] = [
  {
    id: "hdl-none",
    name: "None / push-to-open",
    code: "NONE",
    style: "none",
    description: "No visible handle",
    previewColor: "#c8ccd2",
    defaultPosition: "right",
    defaultOffsetMm: 40,
    builtin: true,
  },
  {
    id: "hdl-bar-128-chrome",
    name: "Bar 128 chrome",
    code: "BAR128",
    style: "bar",
    description: "Linear bar · 128 mm centres",
    previewColor: "#b8c8d0",
    defaultPosition: "right",
    defaultOffsetMm: 40,
    lengthMm: 128,
    projectionMm: 32,
    builtin: true,
  },
  {
    id: "hdl-bar-160-chrome",
    name: "Bar 160 chrome",
    code: "BAR160",
    style: "bar",
    description: "Linear bar · 160 mm centres",
    previewColor: "#c0c6ce",
    defaultPosition: "right",
    defaultOffsetMm: 40,
    lengthMm: 160,
    projectionMm: 35,
    builtin: true,
  },
  {
    id: "hdl-bar-192-black",
    name: "Bar 192 matte black",
    code: "BAR192BK",
    style: "bar",
    description: "Long bar · matte black",
    previewColor: "#2a2e34",
    defaultPosition: "right",
    defaultOffsetMm: 36,
    lengthMm: 192,
    projectionMm: 38,
    builtin: true,
  },
  {
    id: "hdl-bar-320-brass",
    name: "Bar 320 brushed brass",
    code: "BAR320BR",
    style: "bar",
    description: "Wide drawer bar · brushed brass",
    previewColor: "#c4a35a",
    defaultPosition: "top",
    defaultOffsetMm: 48,
    lengthMm: 320,
    projectionMm: 40,
    builtin: true,
  },
  {
    id: "hdl-knob-28-chrome",
    name: "Knob 28 chrome",
    code: "KNOB28",
    style: "knob",
    description: "Round knob · Ø28 mm",
    previewColor: "#b8bec8",
    defaultPosition: "right",
    defaultOffsetMm: 48,
    diameterMm: 28,
    projectionMm: 26,
    builtin: true,
  },
  {
    id: "hdl-knob-32-brass",
    name: "Knob 32 brass",
    code: "KNOB32BR",
    style: "knob",
    description: "Round knob · Ø32 mm brass",
    previewColor: "#d4b06a",
    defaultPosition: "bottom",
    defaultOffsetMm: 50,
    diameterMm: 32,
    projectionMm: 28,
    builtin: true,
  },
  {
    id: "hdl-cup-64-nickel",
    name: "Cup 64 nickel",
    code: "CUP64",
    style: "cup",
    description: "Shell / cup pull · 64 mm",
    previewColor: "#9aa3ad",
    defaultPosition: "bottom",
    defaultOffsetMm: 40,
    lengthMm: 64,
    diameterMm: 22,
    projectionMm: 18,
    builtin: true,
  },
  {
    id: "hdl-cup-96-black",
    name: "Cup 96 black",
    code: "CUP96BK",
    style: "cup",
    description: "Shell / cup pull · 96 mm",
    previewColor: "#1e2228",
    defaultPosition: "bottom",
    defaultOffsetMm: 36,
    lengthMm: 96,
    diameterMm: 24,
    projectionMm: 20,
    builtin: true,
  },
  {
    id: "hdl-bow-128-chrome",
    name: "Bow 128 chrome",
    code: "BOW128",
    style: "bow",
    description: "Bow / D-handle · 128 mm",
    previewColor: "#aeb6c0",
    defaultPosition: "right",
    defaultOffsetMm: 40,
    lengthMm: 128,
    projectionMm: 34,
    builtin: true,
  },
  {
    id: "hdl-bow-160-steel",
    name: "Bow 160 stainless",
    code: "BOW160",
    style: "bow",
    description: "Bow / D-handle · 160 mm stainless",
    previewColor: "#8e96a0",
    defaultPosition: "left",
    defaultOffsetMm: 40,
    lengthMm: 160,
    projectionMm: 36,
    builtin: true,
  },
  {
    id: "hdl-int-jpull",
    name: "Integrated J-pull",
    code: "INT-JPULL",
    style: "integrated",
    description: "Continuous integrated grip / J-pull",
    previewColor: "#3a3f46",
    defaultPosition: "top",
    defaultOffsetMm: 0,
    lengthMm: 0,
    projectionMm: 12,
    builtin: true,
  },
  {
    id: "hdl-int-gola",
    name: "Integrated Gola profile",
    code: "INT-GOLA",
    style: "integrated",
    description: "Gola-style recessed profile",
    previewColor: "#4a5058",
    defaultPosition: "top",
    defaultOffsetMm: 0,
    lengthMm: 0,
    projectionMm: 14,
    builtin: true,
  },
] as const;

export const BUILTIN_DOOR_FRONT_LIBRARY: readonly DoorFrontLibraryPreset[] = [
  {
    id: "frt-slab-white",
    name: "Slab white",
    code: "SLAB-WHT",
    typeId: "slab",
    description: "Flat slab · white",
    previewColor: "#f2f4f6",
    finishId: "WHT",
    builtin: true,
  },
  {
    id: "frt-slab-grey",
    name: "Slab grey",
    code: "SLAB-GRY",
    typeId: "slab",
    description: "Flat slab · grey",
    previewColor: "#9aa3ad",
    finishId: "GRY",
    builtin: true,
  },
  {
    id: "frt-shaker-cream",
    name: "Shaker cream",
    code: "SHAKER-CRM",
    typeId: "shaker",
    description: "Recessed shaker · cream",
    previewColor: "#e8dfd0",
    finishId: "CRM",
    panelInsetMm: 60,
    builtin: true,
  },
  {
    id: "frt-shaker-oak",
    name: "Shaker oak",
    code: "SHAKER-OAK",
    typeId: "shaker",
    description: "Recessed shaker · oak",
    previewColor: "#c4a574",
    finishId: "OAK",
    panelInsetMm: 60,
    builtin: true,
  },
  {
    id: "frt-frame-oak",
    name: "Frame oak",
    code: "FRAME-OAK",
    typeId: "frame",
    description: "Framed panel · oak",
    previewColor: "#b8956a",
    finishId: "OAK",
    panelInsetMm: 48,
    builtin: true,
  },
  {
    id: "frt-glass-clear",
    name: "Glass clear",
    code: "GLASS-CLR",
    typeId: "glass",
    description: "Glazed display front",
    previewColor: "#b8c4d0",
    panelInsetMm: 40,
    builtin: true,
  },
  {
    id: "frt-lam-oak",
    name: "Laminate oak",
    code: "LAM-OAK",
    typeId: "laminate",
    description: "Laminate wrap · oak grain",
    previewColor: "#b8956a",
    finishId: "LAM-OAK",
    builtin: true,
  },
  {
    id: "frt-reeded-grey",
    name: "Reeded grey",
    code: "REED-GRY",
    typeId: "reeded",
    description: "Vertical reeded texture · grey",
    previewColor: "#8e969e",
    finishId: "GRY",
    builtin: true,
  },
  {
    id: "frt-highgloss-white",
    name: "High-gloss white",
    code: "HG-WHT",
    typeId: "highgloss",
    description: "High-gloss lacquer · white",
    previewColor: "#f7f9fb",
    finishId: "WHT",
    builtin: true,
  },
  {
    id: "frt-matte-anthracite",
    name: "Matte anthracite",
    code: "MATTE-ANT",
    typeId: "matte",
    description: "Super-matte · anthracite",
    previewColor: "#3a3f46",
    finishId: "GRY",
    builtin: true,
  },
] as const;

function normalizeHandlePreset(raw: unknown): HandleLibraryPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id.trim()) return null;
  if (typeof o.name !== "string" || !o.name.trim()) return null;
  if (typeof o.code !== "string" || !o.code.trim()) return null;
  const style = o.style;
  if (
    style !== "none" &&
    style !== "bar" &&
    style !== "knob" &&
    style !== "integrated" &&
    style !== "cup" &&
    style !== "bow"
  ) {
    return null;
  }
  const position = o.defaultPosition;
  const defaultPosition: HandlePosition =
    position === "left" ||
    position === "right" ||
    position === "top" ||
    position === "bottom"
      ? position
      : "right";
  const offsetRaw = Number(o.defaultOffsetMm);
  const lengthRaw = Number(o.lengthMm);
  const diameterRaw = Number(o.diameterMm);
  const projectionRaw = Number(o.projectionMm);
  return {
    id: o.id.trim(),
    name: o.name.trim(),
    code: o.code.trim().toUpperCase(),
    style,
    description:
      typeof o.description === "string" && o.description.trim()
        ? o.description.trim()
        : o.name.trim(),
    previewColor:
      typeof o.previewColor === "string" && o.previewColor.trim()
        ? o.previewColor.trim()
        : "#8a9098",
    defaultPosition,
    defaultOffsetMm: Number.isFinite(offsetRaw)
      ? Math.max(0, Math.round(offsetRaw))
      : 40,
    ...(Number.isFinite(lengthRaw) && lengthRaw >= 0
      ? { lengthMm: Math.round(lengthRaw) }
      : {}),
    ...(Number.isFinite(diameterRaw) && diameterRaw > 0
      ? { diameterMm: Math.round(diameterRaw) }
      : {}),
    ...(Number.isFinite(projectionRaw) && projectionRaw >= 0
      ? { projectionMm: Math.round(projectionRaw) }
      : {}),
    builtin: false,
  };
}

function normalizeDoorFrontPreset(
  raw: unknown,
): DoorFrontLibraryPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id.trim()) return null;
  if (typeof o.name !== "string" || !o.name.trim()) return null;
  if (typeof o.code !== "string" || !o.code.trim()) return null;
  const typeId = o.typeId;
  if (
    typeId !== "slab" &&
    typeId !== "shaker" &&
    typeId !== "frame" &&
    typeId !== "glass" &&
    typeId !== "laminate" &&
    typeId !== "reeded" &&
    typeId !== "highgloss" &&
    typeId !== "matte"
  ) {
    return null;
  }
  const insetRaw = Number(o.panelInsetMm);
  return {
    id: o.id.trim(),
    name: o.name.trim(),
    code: o.code.trim().toUpperCase(),
    typeId,
    description:
      typeof o.description === "string" && o.description.trim()
        ? o.description.trim()
        : o.name.trim(),
    previewColor:
      typeof o.previewColor === "string" && o.previewColor.trim()
        ? o.previewColor.trim()
        : "#d8dde3",
    ...(typeof o.finishId === "string" && o.finishId.trim()
      ? { finishId: o.finishId.trim() }
      : {}),
    ...(Number.isFinite(insetRaw) && insetRaw >= 0
      ? { panelInsetMm: Math.round(insetRaw) }
      : {}),
    builtin: false,
  };
}

function loadCustomHandlePresets(): HandleLibraryPreset[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(HANDLE_LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeHandlePreset)
      .filter((x): x is HandleLibraryPreset => x != null);
  } catch {
    return [];
  }
}

function loadCustomDoorFrontPresets(): DoorFrontLibraryPreset[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(DOOR_FRONT_LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeDoorFrontPreset)
      .filter((x): x is DoorFrontLibraryPreset => x != null);
  } catch {
    return [];
  }
}

function persistHandleCustoms(rows: HandleLibraryPreset[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      HANDLE_LIBRARY_STORAGE_KEY,
      JSON.stringify(rows.map(({ builtin: _b, ...rest }) => rest)),
    );
  } catch {
    /* quota */
  }
}

function persistDoorFrontCustoms(rows: DoorFrontLibraryPreset[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      DOOR_FRONT_LIBRARY_STORAGE_KEY,
      JSON.stringify(rows.map(({ builtin: _b, ...rest }) => rest)),
    );
  } catch {
    /* quota */
  }
}

export function listHandleLibraryPresets(): HandleLibraryPreset[] {
  const custom = loadCustomHandlePresets();
  const customIds = new Set(custom.map((p) => p.id));
  return [
    ...BUILTIN_HANDLE_LIBRARY.filter((p) => !customIds.has(p.id)),
    ...custom,
  ];
}

export function listDoorFrontLibraryPresets(): DoorFrontLibraryPreset[] {
  const custom = loadCustomDoorFrontPresets();
  const customIds = new Set(custom.map((p) => p.id));
  return [
    ...BUILTIN_DOOR_FRONT_LIBRARY.filter((p) => !customIds.has(p.id)),
    ...custom,
  ];
}

export function getHandleLibraryPreset(
  id: string,
): HandleLibraryPreset | undefined {
  return listHandleLibraryPresets().find((p) => p.id === id);
}

export function getDoorFrontLibraryPreset(
  id: string,
): DoorFrontLibraryPreset | undefined {
  return listDoorFrontLibraryPresets().find((p) => p.id === id);
}

export function saveCustomHandleLibraryPreset(
  preset: Omit<HandleLibraryPreset, "builtin" | "id"> & { id?: string },
): HandleLibraryPreset {
  const id =
    preset.id?.trim() ||
    `hdl-custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const next: HandleLibraryPreset = {
    id,
    name: preset.name.trim() || "Custom handle",
    code: (preset.code.trim() || "CUSTOM").toUpperCase(),
    style: preset.style,
    description: preset.description.trim() || preset.name.trim() || "Custom",
    previewColor: preset.previewColor.trim() || "#8a9098",
    defaultPosition: preset.defaultPosition,
    defaultOffsetMm: Math.max(0, Math.round(preset.defaultOffsetMm)),
    ...(preset.lengthMm != null
      ? { lengthMm: Math.max(0, Math.round(preset.lengthMm)) }
      : {}),
    ...(preset.diameterMm != null
      ? { diameterMm: Math.max(1, Math.round(preset.diameterMm)) }
      : {}),
    ...(preset.projectionMm != null
      ? { projectionMm: Math.max(0, Math.round(preset.projectionMm)) }
      : {}),
    builtin: false,
  };
  const others = loadCustomHandlePresets().filter((p) => p.id !== next.id);
  persistHandleCustoms([...others, next]);
  return next;
}

export function saveCustomDoorFrontLibraryPreset(
  preset: Omit<DoorFrontLibraryPreset, "builtin" | "id"> & { id?: string },
): DoorFrontLibraryPreset {
  const id =
    preset.id?.trim() ||
    `frt-custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const next: DoorFrontLibraryPreset = {
    id,
    name: preset.name.trim() || "Custom front",
    code: (preset.code.trim() || "CUSTOM").toUpperCase(),
    typeId: preset.typeId,
    description: preset.description.trim() || preset.name.trim() || "Custom",
    previewColor: preset.previewColor.trim() || "#d8dde3",
    ...(preset.finishId ? { finishId: preset.finishId } : {}),
    ...(preset.panelInsetMm != null
      ? { panelInsetMm: Math.max(0, Math.round(preset.panelInsetMm)) }
      : {}),
    builtin: false,
  };
  const others = loadCustomDoorFrontPresets().filter((p) => p.id !== next.id);
  persistDoorFrontCustoms([...others, next]);
  return next;
}

export function deleteCustomHandleLibraryPreset(id: string): boolean {
  const prev = loadCustomHandlePresets();
  const next = prev.filter((p) => p.id !== id);
  if (next.length === prev.length) return false;
  persistHandleCustoms(next);
  return true;
}

export function deleteCustomDoorFrontLibraryPreset(id: string): boolean {
  const prev = loadCustomDoorFrontPresets();
  const next = prev.filter((p) => p.id !== id);
  if (next.length === prev.length) return false;
  persistDoorFrontCustoms(next);
  return true;
}

/** Map a library handle preset → ArticleHandle fields. */
export function articleHandleFromLibraryPreset(
  preset: HandleLibraryPreset,
  override?: Partial<ArticleHandle>,
): ArticleHandle {
  return {
    style: override?.style ?? preset.style,
    position: override?.position ?? preset.defaultPosition,
    offsetMm:
      override?.offsetMm ??
      Math.max(0, Math.round(preset.defaultOffsetMm)),
    presetId: override?.presetId ?? preset.id,
    ...(preset.lengthMm != null || override?.lengthMm != null
      ? {
          lengthMm: override?.lengthMm ?? preset.lengthMm,
        }
      : {}),
    ...(preset.diameterMm != null || override?.diameterMm != null
      ? {
          diameterMm: override?.diameterMm ?? preset.diameterMm,
        }
      : {}),
    finishColor: override?.finishColor ?? preset.previewColor,
  };
}

/** Map a library door-front preset → ArticleDoorFront fields. */
export function articleDoorFrontFromLibraryPreset(
  preset: DoorFrontLibraryPreset,
  override?: Partial<ArticleDoorFront>,
): ArticleDoorFront {
  const finishId = override?.finishId ?? preset.finishId;
  return {
    typeId: override?.typeId ?? preset.typeId,
    presetId: override?.presetId ?? preset.id,
    ...(finishId ? { finishId } : {}),
  };
}
