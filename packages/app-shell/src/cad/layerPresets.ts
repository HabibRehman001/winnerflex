/**
 * Named plan-layer presets + tech-sheet template ids (Wave 5 / §8 + Wave 13 · W13-G).
 * Built-ins: Furniture, Install, Worktop, Covering, All.
 * Custom presets: localStorage + optional CadScene.customLayerPresets (.scproj).
 * Honesty: local layer chrome — not Flex Cloud layer policy.
 */

import type { PlanLayerId, PlanLayerVisibility } from "./sceneTypes.js";
import { DEFAULT_PLAN_LAYERS } from "./sceneTypes.js";

export const LAYER_PRESET_HONESTY =
  "Local layer chrome — not Flex Cloud layer policy.";

export const LAYER_PRESET_STORAGE_KEY = "studiocad.layerPresets.v1";

/** Built-in + tech-sheet template identifiers. */
export type BuiltinLayerPresetId =
  | "furniture"
  | "install"
  | "worktop"
  | "covering"
  | "all";

/** Active preset id on CadScene — builtin, custom, or "custom" when hand-toggled. */
export type LayerPresetId = BuiltinLayerPresetId | "custom" | (string & {});

export type NamedLayerPreset = {
  id: string;
  name: string;
  layers: PlanLayerVisibility;
  /** True for user-saved presets (localStorage and/or .scproj library). */
  custom?: boolean;
};

/** Tech / print sheet template kinds (HTML browser print). */
export type TechSheetTemplateId =
  | "furniture"
  | "install"
  | "worktop"
  | "covering";

export const TECH_SHEET_TEMPLATE_IDS: readonly TechSheetTemplateId[] = [
  "furniture",
  "install",
  "worktop",
  "covering",
] as const;

export const TECH_SHEET_TEMPLATE_LABELS: Record<TechSheetTemplateId, string> = {
  furniture: "Furniture plan",
  install: "Install plan",
  worktop: "Worktop plan",
  covering: "Covering plan",
};

const ALL_LAYER_IDS = Object.keys(DEFAULT_PLAN_LAYERS) as PlanLayerId[];

function layersFromOn(on: readonly PlanLayerId[]): PlanLayerVisibility {
  const set = new Set(on);
  const out = { ...DEFAULT_PLAN_LAYERS };
  for (const id of ALL_LAYER_IDS) {
    out[id] = set.has(id);
  }
  return out;
}

/** Furniture plan: carcass / appliances / openings + dims / pos#. */
const FURNITURE_ON: PlanLayerId[] = [
  "walls",
  "cabinets",
  "appliances",
  "doors",
  "swings",
  "clearances",
  "islands",
  "hoods",
  "dimensions",
  "annotations",
  "positionNumbers",
];

/** Install / electrical / sanitary focus. */
const INSTALL_ON: PlanLayerId[] = [
  "walls",
  "cabinets",
  "islands",
  "install",
  "dimensions",
  "annotations",
];

/** Worktop manufacturing focus. */
const WORKTOP_ON: PlanLayerId[] = [
  "walls",
  "cabinets",
  "islands",
  "appliances",
  "worktops",
  "dimensions",
  "annotations",
];

/** Covering / panel focus. */
const COVERING_ON: PlanLayerId[] = [
  "walls",
  "cabinets",
  "islands",
  "coverings",
  "dimensions",
  "annotations",
  "positionNumbers",
];

export const BUILTIN_LAYER_PRESETS: readonly NamedLayerPreset[] = [
  {
    id: "furniture",
    name: "Furniture",
    layers: layersFromOn(FURNITURE_ON),
  },
  {
    id: "install",
    name: "Install",
    layers: layersFromOn(INSTALL_ON),
  },
  {
    id: "worktop",
    name: "Worktop",
    layers: layersFromOn(WORKTOP_ON),
  },
  {
    id: "covering",
    name: "Covering",
    layers: layersFromOn(COVERING_ON),
  },
  {
    id: "all",
    name: "All",
    layers: { ...DEFAULT_PLAN_LAYERS },
  },
] as const;

export const BUILTIN_LAYER_PRESET_IDS: readonly BuiltinLayerPresetId[] = [
  "furniture",
  "install",
  "worktop",
  "covering",
  "all",
];

export const LAYER_PRESET_LABELS: Record<BuiltinLayerPresetId, string> = {
  furniture: "Furniture",
  install: "Install",
  worktop: "Worktop",
  covering: "Covering",
  all: "All",
};

/** Layer filter used when generating a tech sheet (same as named presets). */
export function layersForTechSheet(
  template: TechSheetTemplateId,
): PlanLayerVisibility {
  const preset = BUILTIN_LAYER_PRESETS.find((p) => p.id === template);
  return preset ? { ...preset.layers } : { ...DEFAULT_PLAN_LAYERS };
}

export function getBuiltinLayerPreset(
  id: string,
): NamedLayerPreset | undefined {
  return BUILTIN_LAYER_PRESETS.find((p) => p.id === id);
}

export function isBuiltinLayerPresetId(id: string): id is BuiltinLayerPresetId {
  return (BUILTIN_LAYER_PRESET_IDS as readonly string[]).includes(id);
}

export function isTechSheetTemplateId(id: string): id is TechSheetTemplateId {
  return (TECH_SHEET_TEMPLATE_IDS as readonly string[]).includes(id);
}

type StoredLayerPresets = {
  lastPresetId: string | null;
  customPresets: NamedLayerPreset[];
};

function emptyStored(): StoredLayerPresets {
  return { lastPresetId: null, customPresets: [] };
}

/** Coerce unknown JSON into a custom NamedLayerPreset (never a builtin). */
export function normalizeNamedLayerPreset(
  raw: unknown,
): NamedLayerPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.id !== "string" || !p.id.trim()) return null;
  if (isBuiltinLayerPresetId(p.id.trim())) return null;
  if (typeof p.name !== "string" || !p.name.trim()) return null;
  if (!p.layers || typeof p.layers !== "object") return null;
  return {
    id: p.id.trim(),
    name: p.name.trim(),
    layers: {
      ...DEFAULT_PLAN_LAYERS,
      ...(p.layers as PlanLayerVisibility),
    },
    custom: true,
  };
}

/** Project-embedded custom layer presets (portability with .scproj). */
export function normalizeCustomLayerPresets(
  raw: unknown,
): NamedLayerPreset[] {
  if (!Array.isArray(raw)) return [];
  const out: NamedLayerPreset[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const p = normalizeNamedLayerPreset(item);
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

function normalizeStored(raw: unknown): StoredLayerPresets {
  if (!raw || typeof raw !== "object") return emptyStored();
  const rec = raw as Record<string, unknown>;
  const lastPresetId =
    typeof rec.lastPresetId === "string" || rec.lastPresetId === null
      ? (rec.lastPresetId as string | null)
      : null;
  const customPresets: NamedLayerPreset[] = [];
  if (Array.isArray(rec.customPresets)) {
    for (const item of rec.customPresets) {
      const p = normalizeNamedLayerPreset(item);
      if (p) customPresets.push(p);
    }
  }
  return { lastPresetId, customPresets };
}

export function loadStoredLayerPresets(): StoredLayerPresets {
  if (typeof localStorage === "undefined") return emptyStored();
  try {
    const raw = localStorage.getItem(LAYER_PRESET_STORAGE_KEY);
    if (!raw) return emptyStored();
    return normalizeStored(JSON.parse(raw));
  } catch {
    return emptyStored();
  }
}

export function saveStoredLayerPresets(data: StoredLayerPresets): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(LAYER_PRESET_STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* ignore quota */
  }
}

export function persistLastLayerPresetId(id: string | null): void {
  const cur = loadStoredLayerPresets();
  saveStoredLayerPresets({ ...cur, lastPresetId: id });
}

/**
 * Built-ins first, then localStorage customs, then optional scene-embedded
 * (.scproj) customs. Scene entries win over localStorage on id collision.
 */
export function listLayerPresets(
  sceneEmbedded?: readonly NamedLayerPreset[] | null,
): NamedLayerPreset[] {
  const stored = loadStoredLayerPresets();
  const byId = new Map<string, NamedLayerPreset>();
  for (const p of BUILTIN_LAYER_PRESETS) {
    byId.set(p.id, { ...p, layers: { ...p.layers } });
  }
  for (const p of stored.customPresets) {
    byId.set(p.id, {
      ...p,
      layers: { ...DEFAULT_PLAN_LAYERS, ...p.layers },
      custom: true,
    });
  }
  if (sceneEmbedded) {
    for (const raw of sceneEmbedded) {
      const p = normalizeNamedLayerPreset(raw);
      if (!p) continue;
      byId.set(p.id, p);
    }
  }
  return [...byId.values()];
}

export function resolveLayerPreset(
  id: string,
  sceneEmbedded?: readonly NamedLayerPreset[] | null,
): NamedLayerPreset | undefined {
  const builtin = getBuiltinLayerPreset(id);
  if (builtin) return { ...builtin, layers: { ...builtin.layers } };
  return listLayerPresets(sceneEmbedded).find(
    (p) => p.id === id && p.custom,
  );
}

/** Save current visibility as a named custom preset (localStorage). */
export function saveCustomLayerPreset(
  name: string,
  layers: PlanLayerVisibility,
  id?: string,
): NamedLayerPreset {
  const stored = loadStoredLayerPresets();
  const preset: NamedLayerPreset = {
    id: id ?? `preset-${Date.now().toString(36)}`,
    name: name.trim() || "Custom",
    layers: { ...DEFAULT_PLAN_LAYERS, ...layers },
    custom: true,
  };
  const next = stored.customPresets.filter((p) => p.id !== preset.id);
  next.push(preset);
  saveStoredLayerPresets({
    lastPresetId: preset.id,
    customPresets: next,
  });
  return preset;
}

export function deleteCustomLayerPreset(id: string): boolean {
  if (isBuiltinLayerPresetId(id)) return false;
  const stored = loadStoredLayerPresets();
  const next = stored.customPresets.filter((p) => p.id !== id);
  if (next.length === stored.customPresets.length) return false;
  saveStoredLayerPresets({
    lastPresetId:
      stored.lastPresetId === id ? null : stored.lastPresetId,
    customPresets: next,
  });
  return true;
}

/** Compare layer maps (missing keys treated as true, matching DEFAULT). */
export function layerVisibilityEquals(
  a: PlanLayerVisibility,
  b: PlanLayerVisibility,
): boolean {
  for (const id of ALL_LAYER_IDS) {
    const av = a[id] !== false;
    const bv = b[id] !== false;
    if (av !== bv) return false;
  }
  return true;
}

/** Infer which builtin (if any) matches current layers. */
export function matchBuiltinLayerPreset(
  layers: PlanLayerVisibility,
): BuiltinLayerPresetId | null {
  for (const p of BUILTIN_LAYER_PRESETS) {
    if (layerVisibilityEquals(layers, p.layers)) {
      return p.id as BuiltinLayerPresetId;
    }
  }
  return null;
}
