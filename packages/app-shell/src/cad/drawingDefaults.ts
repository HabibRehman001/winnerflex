import { isDoorFrontTypeId, isHandlePosition, isHandleStyle } from "./articleOptions.js";
import type { DoorFrontTypeId, HandlePosition, HandleStyle } from "./sceneTypes.js";

export type DrawingDefaults = {
  doorFront: DoorFrontTypeId;
  frontFinish: string;
  handleStyle: HandleStyle;
  handlePosition: HandlePosition;
  /** Demo handle style-library preset id (optional). */
  handlePresetId?: string;
  /** Demo door-front style-library preset id (optional). */
  doorFrontPresetId?: string;
  worktopCode: string;
  worktopThicknessMm: number;
  worktopOverhangMm: number;
  wallUnitHeightMm: number;
  plinthHeightMm: number;
};

export const DEFAULT_DRAWING_DEFAULTS: DrawingDefaults = {
  doorFront: "slab",
  frontFinish: "",
  handleStyle: "bar",
  handlePosition: "right",
  handlePresetId: "hdl-bar-160-chrome",
  doorFrontPresetId: "frt-slab-white",
  worktopCode: "WT-LAM-OAK-38",
  worktopThicknessMm: 38,
  worktopOverhangMm: 20,
  wallUnitHeightMm: 1400,
  plinthHeightMm: 100,
};

export function normalizeDrawingDefaults(value: unknown): DrawingDefaults | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<DrawingDefaults>;
  const base = DEFAULT_DRAWING_DEFAULTS;
  if (typeof raw.worktopCode !== "string" || !raw.worktopCode.trim()) return undefined;
  const number = (value: unknown, fallback: number, min: number, max: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : fallback;
  return {
    doorFront: isDoorFrontTypeId(raw.doorFront) ? raw.doorFront : base.doorFront,
    frontFinish: typeof raw.frontFinish === "string" ? raw.frontFinish : base.frontFinish,
    handleStyle: isHandleStyle(raw.handleStyle) ? raw.handleStyle : base.handleStyle,
    handlePosition: isHandlePosition(raw.handlePosition) ? raw.handlePosition : base.handlePosition,
    ...(typeof raw.handlePresetId === "string" && raw.handlePresetId.trim()
      ? { handlePresetId: raw.handlePresetId.trim() }
      : {}),
    ...(typeof raw.doorFrontPresetId === "string" && raw.doorFrontPresetId.trim()
      ? { doorFrontPresetId: raw.doorFrontPresetId.trim() }
      : {}),
    worktopCode: raw.worktopCode.trim(),
    worktopThicknessMm: number(raw.worktopThicknessMm, base.worktopThicknessMm, 10, 150),
    worktopOverhangMm: number(raw.worktopOverhangMm, base.worktopOverhangMm, 0, 500),
    wallUnitHeightMm: number(raw.wallUnitHeightMm, base.wallUnitHeightMm, 0, 4000),
    plinthHeightMm: number(raw.plinthHeightMm, base.plinthHeightMm, 0, 500),
  };
}
