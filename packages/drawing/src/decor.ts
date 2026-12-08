/**
 * Decor / materials helpers (drawsupp-like boundary).
 * Refs: BINARY_RE_DRAWING.md — PushMaterials / PushPalette / ResetUsedColorList
 *       docs/specs/decor3d.md — Decor3D placeholders
 *       Master §5 — wall/floor finishes, tile selection, texture/material config
 */

import {
  createEntityId,
  type DecorPlaceholder,
  type EntityId,
} from "@studiocad/shared";
import { createDecor3D } from "./decor3d.js";

export interface PaletteState {
  colors: string[];
  materials: string[];
}

export function pushPalette(
  state: PaletteState,
  color: string,
): PaletteState {
  if (state.colors.includes(color)) return state;
  return { ...state, colors: [...state.colors, color] };
}

export function resetUsedColors(state: PaletteState): PaletteState {
  return { ...state, colors: [] };
}

/** Create a decor placeholder with RE-inspired six geometry seed slots (-1). */
export function createDecorPlaceholder(
  name: string,
  opts?: { materialHint?: string; colorId?: string; id?: EntityId },
): DecorPlaceholder {
  return {
    id: opts?.id ?? createEntityId(),
    name,
    materialHint: opts?.materialHint,
    colorId: opts?.colorId,
    geometry: [-1, -1, -1, -1, -1, -1],
  };
}

/**
 * Bridge: build a full Decor3D stub from a numeric id, apply defaults.
 */
export function createDecorWithDefaults(id: number) {
  const decor = createDecor3D(id);
  decor.setDefaultValues();
  return decor;
}

/* ── Material library (CadShell finishes / tiles) ─────────────────────── */

/** Stable preset ids used in CadScene finish assignments + .scproj round-trip. */
export type MaterialPresetId =
  | "paint-white"
  | "paint-warm"
  | "paint-sage"
  | "tile-ceramic-white"
  | "tile-subway-grey"
  | "tile-mosaic-blue"
  | "wood-oak"
  | "wood-walnut"
  | "stone-marble"
  | "stone-granite"
  | "laminate-anthracite"
  | "concrete-light";

export type MaterialCategory =
  | "paint"
  | "tile"
  | "wood"
  | "stone"
  | "laminate"
  | "concrete";

/** Plan / elevation hatch cue for a finish. */
export type MaterialHatch =
  | "solid"
  | "diagonal"
  | "cross"
  | "dots"
  | "brick"
  | "wood-grain";

export type MaterialApplyTarget =
  | "wall"
  | "floor"
  | "ceiling"
  | "object"
  | "tile";

/** Distinct PBR recipe for perspective (independent of lighting mood). */
export interface MaterialPbrRecipe {
  color: string;
  roughness: number;
  metalness: number;
  /** Optional subtle emissive (usually off). */
  emissive?: string;
  emissiveIntensity?: number;
}

export interface MaterialPreset {
  id: MaterialPresetId;
  name: string;
  category: MaterialCategory;
  /** Default albedo when no color override is set. */
  color: string;
  roughness: number;
  metalness: number;
  hatch: MaterialHatch;
  appliesTo: MaterialApplyTarget[];
}

/**
 * Built-in material library — paint / tile / wood / stone / laminate / concrete.
 * IDs are stable for project file round-trip.
 */
export const MATERIAL_LIBRARY: readonly MaterialPreset[] = [
  {
    id: "paint-white",
    name: "Paint — Soft white",
    category: "paint",
    color: "#f4f1ea",
    roughness: 0.92,
    metalness: 0,
    hatch: "solid",
    appliesTo: ["wall", "ceiling", "object"],
  },
  {
    id: "paint-warm",
    name: "Paint — Warm cream",
    category: "paint",
    color: "#efe2d0",
    roughness: 0.9,
    metalness: 0,
    hatch: "solid",
    appliesTo: ["wall", "ceiling", "object"],
  },
  {
    id: "paint-sage",
    name: "Paint — Sage",
    category: "paint",
    color: "#c5cfc4",
    roughness: 0.88,
    metalness: 0,
    hatch: "solid",
    appliesTo: ["wall", "ceiling", "object"],
  },
  {
    id: "tile-ceramic-white",
    name: "Tile — Ceramic white",
    category: "tile",
    color: "#e8ecef",
    roughness: 0.35,
    metalness: 0.04,
    hatch: "brick",
    appliesTo: ["wall", "floor", "tile", "object"],
  },
  {
    id: "tile-subway-grey",
    name: "Tile — Subway grey",
    category: "tile",
    color: "#9aa3ad",
    roughness: 0.4,
    metalness: 0.05,
    hatch: "brick",
    appliesTo: ["wall", "tile", "object"],
  },
  {
    id: "tile-mosaic-blue",
    name: "Tile — Mosaic blue",
    category: "tile",
    color: "#6a8aaa",
    roughness: 0.38,
    metalness: 0.06,
    hatch: "cross",
    appliesTo: ["wall", "tile", "object"],
  },
  {
    id: "wood-oak",
    name: "Wood — Oak",
    category: "wood",
    color: "#c4a574",
    roughness: 0.55,
    metalness: 0.02,
    hatch: "wood-grain",
    appliesTo: ["floor", "object", "wall"],
  },
  {
    id: "wood-walnut",
    name: "Wood — Walnut",
    category: "wood",
    color: "#6b4423",
    roughness: 0.58,
    metalness: 0.02,
    hatch: "wood-grain",
    appliesTo: ["floor", "object"],
  },
  {
    id: "stone-marble",
    name: "Stone — Marble",
    category: "stone",
    color: "#d8d4ce",
    roughness: 0.28,
    metalness: 0.08,
    hatch: "diagonal",
    appliesTo: ["floor", "object", "wall"],
  },
  {
    id: "stone-granite",
    name: "Stone — Granite",
    category: "stone",
    color: "#5a5e66",
    roughness: 0.45,
    metalness: 0.1,
    hatch: "dots",
    appliesTo: ["floor", "object"],
  },
  {
    id: "laminate-anthracite",
    name: "Laminate — Anthracite",
    category: "laminate",
    color: "#3a3f46",
    roughness: 0.48,
    metalness: 0.12,
    hatch: "solid",
    appliesTo: ["object", "floor"],
  },
  {
    id: "concrete-light",
    name: "Concrete — Light",
    category: "concrete",
    color: "#b8bdc4",
    roughness: 0.85,
    metalness: 0.02,
    hatch: "dots",
    appliesTo: ["floor", "wall", "ceiling"],
  },
] as const;

const PRESET_BY_ID: ReadonlyMap<string, MaterialPreset> = new Map(
  MATERIAL_LIBRARY.map((p) => [p.id, p]),
);

export function isMaterialPresetId(id: string): id is MaterialPresetId {
  return PRESET_BY_ID.has(id);
}

export function getMaterialPreset(
  id: string | undefined | null,
): MaterialPreset | undefined {
  if (!id) return undefined;
  return PRESET_BY_ID.get(id);
}

export function listMaterialPresets(
  target?: MaterialApplyTarget,
): MaterialPreset[] {
  if (!target) return [...MATERIAL_LIBRARY];
  return MATERIAL_LIBRARY.filter((p) => p.appliesTo.includes(target));
}

/** Push a material id into the palette (deduped). */
export function pushMaterials(
  state: PaletteState,
  materialId: string,
): PaletteState {
  if (state.materials.includes(materialId)) return state;
  return { ...state, materials: [...state.materials, materialId] };
}

/** Finish assignment shared by room surfaces, walls, tiles, and objects. */
export interface FinishRef {
  materialId: MaterialPresetId;
  /** Optional albedo override (hex). When unset, preset color is used. */
  color?: string;
}

export function resolveFinishColor(finish: FinishRef | undefined | null): string {
  if (!finish) return "#f4f1ea";
  if (finish.color && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(finish.color)) {
    return finish.color;
  }
  return getMaterialPreset(finish.materialId)?.color ?? "#f4f1ea";
}

export function pbrFromFinish(
  finish: FinishRef | undefined | null,
  fallback?: Partial<MaterialPbrRecipe>,
): MaterialPbrRecipe {
  const preset = getMaterialPreset(finish?.materialId);
  return {
    color: resolveFinishColor(finish) || fallback?.color || "#f4f1ea",
    roughness: preset?.roughness ?? fallback?.roughness ?? 0.9,
    metalness: preset?.metalness ?? fallback?.metalness ?? 0,
    emissive: fallback?.emissive ?? "#000000",
    emissiveIntensity: fallback?.emissiveIntensity ?? 0,
  };
}

export function hatchForFinish(
  finish: FinishRef | undefined | null,
): MaterialHatch {
  return getMaterialPreset(finish?.materialId)?.hatch ?? "solid";
}

/** SVG pattern id used in plan/elevation defs. */
export function hatchPatternId(hatch: MaterialHatch): string {
  return `mat-hatch-${hatch}`;
}

export const DEFAULT_WALL_FINISH: FinishRef = {
  materialId: "paint-white",
};
export const DEFAULT_FLOOR_FINISH: FinishRef = {
  materialId: "wood-oak",
};
export const DEFAULT_CEILING_FINISH: FinishRef = {
  materialId: "paint-white",
};
export const DEFAULT_TILE_FINISH: FinishRef = {
  materialId: "tile-ceramic-white",
};

/** Apply a library preset onto a Decor3D (finish code + first color slot hint). */
export function applyMaterialPresetToDecor(
  decor: ReturnType<typeof createDecor3D>,
  presetId: MaterialPresetId,
): void {
  const preset = getMaterialPreset(presetId);
  if (!preset) return;
  decor.finish = preset.id;
  const slot = decor.params[0];
  if (slot?.colors) {
    slot.colors.items = [{ id: preset.color }];
  }
}
