/**
 * Window → Global settings — units / snap / locale / layer defaults / autosave.
 * Local prefs only (not Flex Cloud org policy).
 */

import { useEffect, type ReactNode } from "react";
import {
  BUILTIN_LAYER_PRESETS,
  LAYER_PRESET_LABELS,
  type BuiltinLayerPresetId,
} from "./layerPresets.js";
import {
  GLOBAL_SETTINGS_HONESTY,
  QUOTE_LOCALE_OPTIONS,
  formatLengthMm,
  useGlobalSettingsStore,
  type DisplayUnit,
  type QuoteLocaleCode,
} from "./globalSettingsStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  applyLayerPreset,
  setSnapEnabled as setSceneSnapEnabled,
  setSnapMm as setSceneSnapMm,
} from "./sceneStore.js";

function DialogShell({
  title,
  onClose,
  children,
  footer,
  id,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  id: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="cad-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="cad-dialog"
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cad-dialog-titlebar">
          <span>{title}</span>
          <button type="button" className="cad-dialog-x" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="cad-dialog-body">{children}</div>
        {footer ? <div className="cad-dialog-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

const SNAP_PRESETS = [10, 25, 50, 100, 200] as const;
const AUTOSAVE_PRESETS = [
  { ms: 500, label: "0.5 s" },
  { ms: 800, label: "0.8 s" },
  { ms: 2000, label: "2 s" },
  { ms: 5000, label: "5 s" },
] as const;

/** Push snap prefs into the live CadScene (plan draw tools). */
export function syncSnapPrefsToScene(
  snapEnabled: boolean,
  snapMm: number,
): void {
  setSceneSnapEnabled(snapEnabled);
  setSceneSnapMm(snapMm);
}

/**
 * Apply default layer preset + snap from global prefs onto the live scene.
 * Used after New project / hydrate — does not wipe geometry.
 */
export function applyGlobalDefaultsToScene(opts?: {
  applyLayers?: boolean;
}): void {
  const s = useGlobalSettingsStore.getState();
  syncSnapPrefsToScene(s.snapEnabled, s.snapMm);
  if (opts?.applyLayers !== false) {
    applyLayerPreset(s.defaultLayerPresetId);
  }
}

export function GlobalSettingsDialog() {
  const open = useGlobalSettingsStore((s) => s.dialogOpen);
  const close = useGlobalSettingsStore((s) => s.closeDialog);
  const displayUnit = useGlobalSettingsStore((s) => s.displayUnit);
  const snapEnabled = useGlobalSettingsStore((s) => s.snapEnabled);
  const snapMm = useGlobalSettingsStore((s) => s.snapMm);
  const gridMm = useGlobalSettingsStore((s) => s.gridMm);
  const gridVisible = useGlobalSettingsStore((s) => s.gridVisible);
  const showPlanScaleChrome = useGlobalSettingsStore(
    (s) => s.showPlanScaleChrome,
  );
  const locale = useGlobalSettingsStore((s) => s.locale);
  const defaultLayerPresetId = useGlobalSettingsStore(
    (s) => s.defaultLayerPresetId,
  );
  const autosaveIntervalMs = useGlobalSettingsStore(
    (s) => s.autosaveIntervalMs,
  );
  const wallFaceAlignRotate = useGlobalSettingsStore(
    (s) => s.wallFaceAlignRotate,
  );
  const setDisplayUnit = useGlobalSettingsStore((s) => s.setDisplayUnit);
  const setSnapEnabled = useGlobalSettingsStore((s) => s.setSnapEnabled);
  const setSnapMm = useGlobalSettingsStore((s) => s.setSnapMm);
  const setGridMm = useGlobalSettingsStore((s) => s.setGridMm);
  const setGridVisible = useGlobalSettingsStore((s) => s.setGridVisible);
  const setShowPlanScaleChrome = useGlobalSettingsStore(
    (s) => s.setShowPlanScaleChrome,
  );
  const setLocale = useGlobalSettingsStore((s) => s.setLocale);
  const setDefaultLayerPresetId = useGlobalSettingsStore(
    (s) => s.setDefaultLayerPresetId,
  );
  const setAutosaveIntervalMs = useGlobalSettingsStore(
    (s) => s.setAutosaveIntervalMs,
  );
  const setWallFaceAlignRotate = useGlobalSettingsStore(
    (s) => s.setWallFaceAlignRotate,
  );
  const resetToDefaults = useGlobalSettingsStore((s) => s.resetToDefaults);
  const showToast = usePerspectiveStore((s) => s.showToast);

  if (!open) return null;

  const preview = formatLengthMm(1200, displayUnit, locale);

  const onUnit = (unit: DisplayUnit) => {
    setDisplayUnit(unit);
    showToast(`Display units → ${unit === "mm" ? "millimetres" : "inches"}`);
  };

  const onLocale = (next: QuoteLocaleCode) => {
    setLocale(next);
    showToast(`Quote/print locale → ${next}`);
  };

  const onLayer = (id: BuiltinLayerPresetId) => {
    setDefaultLayerPresetId(id);
    applyLayerPreset(id);
    showToast(`Default layers → ${LAYER_PRESET_LABELS[id]} (applied now)`);
  };

  return (
    <DialogShell
      id="global-settings-dialog"
      title="Global settings"
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="global-settings-reset"
            onClick={() => {
              resetToDefaults();
              const d = useGlobalSettingsStore.getState();
              syncSnapPrefsToScene(d.snapEnabled, d.snapMm);
              showToast(
                "Restored StudioCAD defaults (scene geometry unchanged)",
              );
            }}
          >
            Reset defaults
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="global-settings-ok"
            onClick={close}
          >
            OK
          </button>
        </>
      }
    >
      <p className="cad-dialog-note" id="global-settings-honesty">
        {GLOBAL_SETTINGS_HONESTY}
      </p>

      <fieldset className="cad-fieldset" id="global-settings-units">
        <legend>Display units</legend>
        {(
          [
            ["mm", "Millimetres (mm)"],
            ["inch", "Inches (in)"],
          ] as const
        ).map(([id, label]) => (
          <label key={id} className="cad-radio" htmlFor={`global-unit-${id}`}>
            <input
              id={`global-unit-${id}`}
              type="radio"
              name="global-display-unit"
              checked={displayUnit === id}
              onChange={() => onUnit(id)}
            />
            {label}
          </label>
        ))}
        <p className="cad-dialog-note">
          Dimension / measure preview: <strong>{preview}</strong> (internal
          model stays millimetres)
        </p>
      </fieldset>

      <fieldset className="cad-fieldset" id="global-settings-snap">
        <legend>Snap &amp; grid</legend>
        <label className="cad-field-check" htmlFor="global-snap-enabled">
          <input
            id="global-snap-enabled"
            type="checkbox"
            checked={snapEnabled}
            onChange={(e) => {
              setSnapEnabled(e.target.checked);
              showToast(
                e.target.checked ? "Snap enabled" : "Snap disabled",
              );
            }}
          />
          Enable plan snap
        </label>

        <label className="cad-field" htmlFor="global-snap-mm">
          <span>Snap spacing (mm)</span>
          <select
            id="global-snap-mm"
            value={
              SNAP_PRESETS.includes(snapMm as (typeof SNAP_PRESETS)[number])
                ? String(snapMm)
                : "custom"
            }
            onChange={(e) => {
              const v = e.target.value;
              if (v === "custom") {
                const raw = window.prompt(
                  "Snap spacing (mm, 1–500)",
                  String(snapMm),
                );
                if (raw == null) return;
                const n = Number(raw);
                if (!Number.isFinite(n)) return;
                setSnapMm(n);
                return;
              }
              setSnapMm(Number(v));
            }}
          >
            {SNAP_PRESETS.map((step) => (
              <option key={step} value={step}>
                {step} mm
              </option>
            ))}
            <option value="custom">Custom…</option>
          </select>
        </label>

        <label className="cad-field-check" htmlFor="global-grid-visible">
          <input
            id="global-grid-visible"
            type="checkbox"
            checked={gridVisible}
            onChange={(e) => {
              setGridVisible(e.target.checked);
              showToast(
                e.target.checked ? "Plan grid shown" : "Plan grid hidden",
              );
            }}
          />
          Show plan grid overlay
        </label>

        <label
          className="cad-field-check"
          htmlFor="global-plan-scale-chrome"
        >
          <input
            id="global-plan-scale-chrome"
            type="checkbox"
            checked={showPlanScaleChrome}
            onChange={(e) => {
              setShowPlanScaleChrome(e.target.checked);
              showToast(
                e.target.checked
                  ? "Plan scale bar / north shown"
                  : "Plan scale bar / north hidden",
              );
            }}
          />
          Show plan scale bar + north arrow
        </label>

        <label className="cad-field" htmlFor="global-grid-mm">
          <span>Grid spacing (mm)</span>
          <select
            id="global-grid-mm"
            value={
              SNAP_PRESETS.includes(gridMm as (typeof SNAP_PRESETS)[number])
                ? String(gridMm)
                : "custom"
            }
            onChange={(e) => {
              const v = e.target.value;
              if (v === "custom") {
                const raw = window.prompt(
                  "Grid spacing (mm, 1–500)",
                  String(gridMm),
                );
                if (raw == null) return;
                const n = Number(raw);
                if (!Number.isFinite(n)) return;
                setGridMm(n);
                return;
              }
              const n = Number(v);
              setGridMm(n);
              /* Convenience: matching grid → snap keeps draw tools in sync. */
              setSnapMm(n);
            }}
          >
            {SNAP_PRESETS.map((step) => (
              <option key={step} value={step}>
                {step} mm
              </option>
            ))}
            <option value="custom">Custom…</option>
          </select>
        </label>
        <p className="cad-dialog-note">
          Snap applies immediately to plan draw / move tools. Grid overlay uses
          grid spacing (toggleable); model coordinates remain mm. Scale bar /
          north arrow is an optional plan HUD — print sheets always include
          scale chrome under the title block (local only, not survey compass).
        </p>
      </fieldset>

      <fieldset className="cad-fieldset" id="global-settings-locale">
        <legend>Locale (quote / print)</legend>
        <label className="cad-field" htmlFor="global-locale">
          <span>Locale pack + number formatting</span>
          <select
            id="global-locale"
            value={locale}
            onChange={(e) => onLocale(e.target.value as QuoteLocaleCode)}
          >
            {QUOTE_LOCALE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <p className="cad-dialog-note" id="global-locale-honesty">
          Feeds quote/print string packs (en/de/fr/nl) and Intl money/length
          formatting. Missing pack keys fall back to English. UI chrome may
          stay English — static tables, not Flex Cloud translation.{" "}
          {locale === "nl"
            ? "nl pack intentionally omits a CSV key to demonstrate EN fallback."
            : ""}
        </p>
      </fieldset>

      <fieldset className="cad-fieldset" id="global-settings-wall-align">
        <legend>Flush to wall</legend>
        <label
          className="cad-field-check"
          htmlFor="global-wall-face-align-rotate"
        >
          <input
            id="global-wall-face-align-rotate"
            type="checkbox"
            checked={wallFaceAlignRotate}
            onChange={(e) => {
              setWallFaceAlignRotate(e.target.checked);
              showToast(
                e.target.checked
                  ? "Face wall when flushing: on"
                  : "Face wall when flushing: off (translate only)",
              );
            }}
          />
          Face wall when flushing
        </label>
        <p className="cad-dialog-note">
          When on, Flush-to-wall also rotates so backs face the wall first.
          Default off keeps flush translate-only. Same preference as Design /
          toolbar toggles (local only).
        </p>
      </fieldset>

      <fieldset className="cad-fieldset" id="global-settings-layers">
        <legend>Default layer visibility</legend>
        <label className="cad-field" htmlFor="global-layer-preset">
          <span>Default preset</span>
          <select
            id="global-layer-preset"
            value={defaultLayerPresetId}
            onChange={(e) => onLayer(e.target.value as BuiltinLayerPresetId)}
          >
            {BUILTIN_LAYER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="cad-dialog-note">
          Applied on New project and when you change the preset here. Does not
          wipe walls or cabinets.
        </p>
      </fieldset>

      <fieldset className="cad-fieldset" id="global-settings-autosave">
        <legend>Autosave interval</legend>
        <label className="cad-field" htmlFor="global-autosave-ms">
          <span>Local autosave debounce</span>
          <select
            id="global-autosave-ms"
            value={
              AUTOSAVE_PRESETS.some((p) => p.ms === autosaveIntervalMs)
                ? String(autosaveIntervalMs)
                : "custom"
            }
            onChange={(e) => {
              const v = e.target.value;
              if (v === "custom") {
                const raw = window.prompt(
                  "Autosave debounce (ms, 200–30000)",
                  String(autosaveIntervalMs),
                );
                if (raw == null) return;
                const n = Number(raw);
                if (!Number.isFinite(n)) return;
                setAutosaveIntervalMs(n);
                return;
              }
              setAutosaveIntervalMs(Number(v));
            }}
          >
            {AUTOSAVE_PRESETS.map((p) => (
              <option key={p.ms} value={p.ms}>
                {p.label}
              </option>
            ))}
            <option value="custom">Custom…</option>
          </select>
        </label>
        <p className="cad-dialog-note">
          Writes the local browser autosave snapshot only — not cloud sync.
        </p>
      </fieldset>
    </DialogShell>
  );
}
