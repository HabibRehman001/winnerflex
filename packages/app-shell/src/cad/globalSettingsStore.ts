/**
 * Local CadShell global prefs (units / snap / locale / layer defaults / autosave).
 *
 * Honesty: browser localStorage + optional project file prefs only —
 * not Flex Cloud org policy sync.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  BUILTIN_LAYER_PRESET_IDS,
  type BuiltinLayerPresetId,
} from "./layerPresets.js";

export const GLOBAL_SETTINGS_STORAGE_KEY = "studiocad.global-settings.v1";

export const GLOBAL_SETTINGS_HONESTY =
  "Local app prefs only (this browser / project file) — not Flex Cloud org policy sync.";

export type DisplayUnit = "mm" | "inch";

export type QuoteLocaleCode = "en" | "de" | "fr" | "nl";

export const QUOTE_LOCALE_OPTIONS: ReadonlyArray<{
  id: QuoteLocaleCode;
  label: string;
  bcp47: string;
}> = [
  { id: "en", label: "English (en)", bcp47: "en-GB" },
  { id: "de", label: "Deutsch (de)", bcp47: "de-DE" },
  { id: "fr", label: "Français (fr)", bcp47: "fr-FR" },
  { id: "nl", label: "Nederlands (nl)", bcp47: "nl-NL" },
];

const MM_PER_INCH = 25.4;

/** Snapshot persisted in localStorage and optional .studiocad.json / .scproj envelope. */
export type GlobalAppPrefs = {
  displayUnit: DisplayUnit;
  snapEnabled: boolean;
  snapMm: number;
  /** Plan grid spacing (mm) for the drawn overlay; draw/move snap still uses snapMm. */
  gridMm: number;
  /** Show drawn plan grid overlay (does not change snap math). */
  gridVisible: boolean;
  /**
   * Optional plan viewport scale bar + north arrow overlay (Wave 11).
   * Print sheets always include scale chrome; this only gates the live HUD.
   */
  showPlanScaleChrome: boolean;
  locale: QuoteLocaleCode;
  defaultLayerPresetId: BuiltinLayerPresetId;
  /** Debounced localStorage autosave delay (ms). */
  autosaveIntervalMs: number;
  /**
   * Shop-wide default plinth / toe-kick height (mm).
   * Seeds new project drawingDefaults; apply-to-scene is explicit (Wave 11 Lane 10).
   */
  defaultPlinthHeightMm: number;
  /**
   * When true, Flush-to-wall also rotates so backs face the wall first.
   * Default false keeps flush translate-only (Wave 12 Lane 27).
   */
  wallFaceAlignRotate: boolean;
  /**
   * Shop-wide default aisle clearance depth (mm) for plan bands / design-check.
   * Project `aisleClearanceMm` and per-object overrides win when set.
   */
  defaultAisleClearanceMm: number;
};

export const DEFAULT_GLOBAL_APP_PREFS: GlobalAppPrefs = {
  displayUnit: "mm",
  snapEnabled: true,
  snapMm: 50,
  gridMm: 50,
  gridVisible: false,
  showPlanScaleChrome: true,
  locale: "en",
  defaultLayerPresetId: "all",
  autosaveIntervalMs: 800,
  defaultPlinthHeightMm: 100,
  wallFaceAlignRotate: false,
  defaultAisleClearanceMm: 1000,
};

export type GlobalSettingsState = GlobalAppPrefs & {
  dialogOpen: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  setDisplayUnit: (unit: DisplayUnit) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setSnapMm: (mm: number) => void;
  setGridMm: (mm: number) => void;
  setGridVisible: (visible: boolean) => void;
  setShowPlanScaleChrome: (visible: boolean) => void;
  setLocale: (locale: QuoteLocaleCode) => void;
  setDefaultLayerPresetId: (id: BuiltinLayerPresetId) => void;
  setAutosaveIntervalMs: (ms: number) => void;
  setDefaultPlinthHeightMm: (mm: number) => void;
  setWallFaceAlignRotate: (on: boolean) => void;
  setDefaultAisleClearanceMm: (mm: number) => void;
  /** Restore shipped StudioCAD defaults without touching the scene graph. */
  resetToDefaults: () => void;
  /** Replace prefs from a project-file snapshot (does not open the dialog). */
  hydrateFromPrefs: (prefs: Partial<GlobalAppPrefs> | null | undefined) => void;
};

function clampSnap(mm: number): number {
  if (!Number.isFinite(mm)) return DEFAULT_GLOBAL_APP_PREFS.snapMm;
  return Math.max(1, Math.min(500, Math.round(mm)));
}

function clampAutosave(ms: number): number {
  if (!Number.isFinite(ms)) return DEFAULT_GLOBAL_APP_PREFS.autosaveIntervalMs;
  return Math.max(200, Math.min(30_000, Math.round(ms)));
}

function clampPlinthShopDefault(mm: number): number {
  if (!Number.isFinite(mm)) return DEFAULT_GLOBAL_APP_PREFS.defaultPlinthHeightMm;
  return Math.max(0, Math.min(500, Math.round(mm)));
}

function clampAisleShopDefault(mm: number): number {
  if (!Number.isFinite(mm)) {
    return DEFAULT_GLOBAL_APP_PREFS.defaultAisleClearanceMm;
  }
  return Math.max(100, Math.min(3000, Math.round(mm)));
}

function normalizeLocale(raw: unknown): QuoteLocaleCode {
  if (raw === "de" || raw === "fr" || raw === "nl" || raw === "en") return raw;
  return DEFAULT_GLOBAL_APP_PREFS.locale;
}

function normalizeLayerPreset(raw: unknown): BuiltinLayerPresetId {
  if (
    typeof raw === "string" &&
    (BUILTIN_LAYER_PRESET_IDS as readonly string[]).includes(raw)
  ) {
    return raw as BuiltinLayerPresetId;
  }
  return DEFAULT_GLOBAL_APP_PREFS.defaultLayerPresetId;
}

export function normalizeGlobalAppPrefs(
  raw: Partial<GlobalAppPrefs> | null | undefined,
): GlobalAppPrefs {
  const base = { ...DEFAULT_GLOBAL_APP_PREFS };
  if (!raw || typeof raw !== "object") return base;
  if (raw.displayUnit === "mm" || raw.displayUnit === "inch") {
    base.displayUnit = raw.displayUnit;
  }
  if (typeof raw.snapEnabled === "boolean") base.snapEnabled = raw.snapEnabled;
  if (typeof raw.snapMm === "number") base.snapMm = clampSnap(raw.snapMm);
  if (typeof raw.gridMm === "number") base.gridMm = clampSnap(raw.gridMm);
  if (typeof raw.gridVisible === "boolean") base.gridVisible = raw.gridVisible;
  if (typeof raw.showPlanScaleChrome === "boolean") {
    base.showPlanScaleChrome = raw.showPlanScaleChrome;
  }
  base.locale = normalizeLocale(raw.locale);
  base.defaultLayerPresetId = normalizeLayerPreset(raw.defaultLayerPresetId);
  if (typeof raw.autosaveIntervalMs === "number") {
    base.autosaveIntervalMs = clampAutosave(raw.autosaveIntervalMs);
  }
  if (typeof raw.defaultPlinthHeightMm === "number") {
    base.defaultPlinthHeightMm = clampPlinthShopDefault(raw.defaultPlinthHeightMm);
  }
  if (typeof raw.wallFaceAlignRotate === "boolean") {
    base.wallFaceAlignRotate = raw.wallFaceAlignRotate;
  }
  if (typeof raw.defaultAisleClearanceMm === "number") {
    base.defaultAisleClearanceMm = clampAisleShopDefault(
      raw.defaultAisleClearanceMm,
    );
  }
  return base;
}

export function localeToBcp47(locale: QuoteLocaleCode): string {
  return (
    QUOTE_LOCALE_OPTIONS.find((o) => o.id === locale)?.bcp47 ??
    QUOTE_LOCALE_OPTIONS[0]!.bcp47
  );
}

/** Format a length stored in mm using display unit + locale. */
export function formatLengthMm(
  mm: number,
  unit: DisplayUnit = "mm",
  locale: QuoteLocaleCode = "en",
): string {
  const bcp47 = localeToBcp47(locale);
  if (unit === "inch") {
    const inches = mm / MM_PER_INCH;
    const n = new Intl.NumberFormat(bcp47, {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(inches);
    return `${n} in`;
  }
  const n = new Intl.NumberFormat(bcp47, {
    maximumFractionDigits: 0,
  }).format(Math.round(mm));
  return `${n} mm`;
}

/** Locale-aware currency formatting for quote / print surfaces. */
export function formatMoneyLocalized(
  amount: number,
  currencyCode = "EUR",
  locale: QuoteLocaleCode = "en",
): string {
  const code =
    typeof currencyCode === "string" && currencyCode.trim()
      ? currencyCode.trim().toUpperCase()
      : "EUR";
  try {
    return new Intl.NumberFormat(localeToBcp47(locale), {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

export function getAppPrefsSnapshot(): GlobalAppPrefs {
  const s = useGlobalSettingsStore.getState();
  return {
    displayUnit: s.displayUnit,
    snapEnabled: s.snapEnabled,
    snapMm: s.snapMm,
    gridMm: s.gridMm,
    gridVisible: s.gridVisible,
    showPlanScaleChrome: s.showPlanScaleChrome,
    locale: s.locale,
    defaultLayerPresetId: s.defaultLayerPresetId,
    autosaveIntervalMs: s.autosaveIntervalMs,
    defaultPlinthHeightMm: s.defaultPlinthHeightMm,
    wallFaceAlignRotate: s.wallFaceAlignRotate,
    defaultAisleClearanceMm: s.defaultAisleClearanceMm,
  };
}

/** Sync read for non-React call sites (dimension labels, measure text, money). */
export function formatLengthFromSettings(mm: number): string {
  const s = useGlobalSettingsStore.getState();
  return formatLengthMm(mm, s.displayUnit, s.locale);
}

export function getAutosaveIntervalMs(): number {
  return clampAutosave(useGlobalSettingsStore.getState().autosaveIntervalMs);
}

export function getQuoteLocale(): QuoteLocaleCode {
  return useGlobalSettingsStore.getState().locale;
}

export const useGlobalSettingsStore = create<GlobalSettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_GLOBAL_APP_PREFS,
      dialogOpen: false,

      openDialog: () => set({ dialogOpen: true }),
      closeDialog: () => set({ dialogOpen: false }),

      setDisplayUnit: (displayUnit) => set({ displayUnit }),
      setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
      setSnapMm: (mm) => set({ snapMm: clampSnap(mm) }),
      setGridMm: (mm) => set({ gridMm: clampSnap(mm) }),
      setGridVisible: (gridVisible) => set({ gridVisible }),
      setShowPlanScaleChrome: (showPlanScaleChrome) =>
        set({ showPlanScaleChrome }),
      setLocale: (locale) => set({ locale: normalizeLocale(locale) }),
      setDefaultLayerPresetId: (id) =>
        set({ defaultLayerPresetId: normalizeLayerPreset(id) }),
      setAutosaveIntervalMs: (ms) =>
        set({ autosaveIntervalMs: clampAutosave(ms) }),
      setDefaultPlinthHeightMm: (mm) =>
        set({ defaultPlinthHeightMm: clampPlinthShopDefault(mm) }),
      setWallFaceAlignRotate: (on) =>
        set({ wallFaceAlignRotate: Boolean(on) }),
      setDefaultAisleClearanceMm: (mm) =>
        set({ defaultAisleClearanceMm: clampAisleShopDefault(mm) }),

      resetToDefaults: () =>
        set({
          ...DEFAULT_GLOBAL_APP_PREFS,
          dialogOpen: true,
        }),

      hydrateFromPrefs: (prefs) => {
        const next = normalizeGlobalAppPrefs(prefs);
        set({ ...next });
      },
    }),
    {
      name: GLOBAL_SETTINGS_STORAGE_KEY,
      partialize: (s) => ({
        displayUnit: s.displayUnit,
        snapEnabled: s.snapEnabled,
        snapMm: s.snapMm,
        gridMm: s.gridMm,
        gridVisible: s.gridVisible,
        showPlanScaleChrome: s.showPlanScaleChrome,
        locale: s.locale,
        defaultLayerPresetId: s.defaultLayerPresetId,
        autosaveIntervalMs: s.autosaveIntervalMs,
        defaultPlinthHeightMm: s.defaultPlinthHeightMm,
        wallFaceAlignRotate: s.wallFaceAlignRotate,
        defaultAisleClearanceMm: s.defaultAisleClearanceMm,
      }),
      merge: (persisted, current) => {
        const prefs = normalizeGlobalAppPrefs(
          (persisted ?? {}) as Partial<GlobalAppPrefs>,
        );
        return {
          ...current,
          ...prefs,
          dialogOpen: false,
        };
      },
    },
  ),
);
