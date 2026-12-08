import { useMemo, useRef, useState, type FormEvent } from "react";
import { parseCalculatorExpression } from "@studiocad/pricing";
import {
  articleDoorFrontFromPresetId,
  articleHandleFromPresetId,
  doorFrontCatalogList,
  doorFrontFinishChoices,
  HANDLE_POSITIONS,
  HANDLE_POSITION_LABELS,
  HANDLE_STYLES,
  HANDLE_STYLE_LABELS,
} from "./articleOptions.js";
import { worktopCatalogArticles } from "./catalogBrowserData.js";
import {
  STYLE_LIBRARY_HONESTY,
  listDoorFrontLibraryPresets,
  listHandleLibraryPresets,
} from "./styleLibrary.js";
import { isCoveringKind } from "./covering.js";
import { DEFAULT_DRAWING_DEFAULTS, type DrawingDefaults } from "./drawingDefaults.js";
import { useEditStore } from "./editStore.js";
import {
  exportDeliveryChecklistPack,
  printDeliveryChecklistPack,
  printSheets,
} from "./exportCad.js";
import { denyUnlessFeature } from "./featureFlagsStore.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import { projectPointToWall } from "./install.js";
import { projectOpeningOnWall } from "./openings.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { useProjectStatus } from "./projectStore.js";
import { QuotePanel } from "./QuotePanel.js";
import { getRoomBoundary } from "./roomBoundary.js";
import {
  autoGenerateCoveringRuns, autoGenerateWorktopRuns, closeRoomPerimeter,
  getCadScene, setDrawingDefaults, setProjectName, setSelectedId,
  setSelectedIds, setLayerVisible, useCadScene,
} from "./sceneStore.js";
import {
  DELIVERY_CHECKLIST_HONESTY,
  useShellModulesStore,
} from "./shellModulesStore.js";
import { isBaseCabinetLike } from "./worktop.js";
import { findWorktopLayoutClashes, planFootprint } from "./worktopLayout.js";
import { WORKFLOW_STAGES, useWorkflow, workflowIndex } from "./workflow.js";
import { goToWorkflowStage } from "./workflowNavigation.js";

const CONTINUE_LABELS = {
  setup: "Confirm drawing settings",
  room: "Continue to furnishing",
  furnishing: "Continue to worktops",
  worktops: "Continue to covering panels",
  panels: "Return to furnishing to quote",
  quote: "Continue to delivery",
  delivery: "",
};

export function WorkflowBar() {
  const stage = useWorkflow((state) => state.stage);
  const reached = useWorkflow((state) => state.reached);
  const issue = useWorkflow((state) => state.issue);
  const index = workflowIndex(stage);
  const next = stage === "panels" ? "furnishing"
    : stage === "furnishing" && reached >= workflowIndex("panels") ? "quote"
    : WORKFLOW_STAGES[index + 1]?.id;
  return (
    <section className="workflow-bar" aria-label="Design workflow">
      <nav className="workflow-steps" aria-label="Design stages">
        {WORKFLOW_STAGES.map(({ id, label, shortcut }, i) => (
          <button
            key={id}
            type="button"
            id={`workflow-${id}`}
            className="workflow-step"
            aria-current={stage === id ? "step" : undefined}
            data-locked={i > reached + 1 || undefined}
            title={shortcut || label}
            onClick={() => goToWorkflowStage(id)}
          >
            <span className="workflow-step-number">{i + 1}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {next && stage !== "setup" ? (
        <button
          type="button"
          className="workflow-primary"
          id="workflow-continue"
          onClick={() => goToWorkflowStage(next)}
        >
          {next === "quote" ? "Open quotation" : CONTINUE_LABELS[stage]} <span aria-hidden="true">→</span>
        </button>
      ) : null}
      {issue ? <p id="workflow-blocker" className="workflow-blocker" role="alert">{issue}</p> : null}
    </section>
  );
}

const DIMENSION_FIELDS = [
  { key: "worktopThicknessMm", label: "Worktop thickness", min: 10, max: 150 },
  { key: "worktopOverhangMm", label: "Worktop overhang", min: 0, max: 500 },
  { key: "wallUnitHeightMm", label: "Wall unit height from floor", min: 0, max: 4000 },
  { key: "plinthHeightMm", label: "Plinth height", min: 0, max: 500 },
] as const;

export function WorkflowSetup() {
  const scene = useCadScene();
  const project = useProjectStatus();
  const [customer, setCustomer] = useState(() => useShellModulesStore.getState().offer.customer);
  const [name, setName] = useState(scene.projectName);
  const [defaults, setDefaults] = useState(() => {
    if (scene.drawingDefaults) return scene.drawingDefaults;
    const shopPlinth = useGlobalSettingsStore.getState().defaultPlinthHeightMm;
    return {
      ...DEFAULT_DRAWING_DEFAULTS,
      plinthHeightMm:
        typeof shopPlinth === "number" && Number.isFinite(shopPlinth)
          ? Math.min(500, Math.max(0, Math.round(shopPlinth)))
          : DEFAULT_DRAWING_DEFAULTS.plinthHeightMm,
    };
  });
  const worktops = useMemo(worktopCatalogArticles, []);
  const fronts = doorFrontCatalogList();
  const handleLibrary = useMemo(() => listHandleLibraryPresets(), []);
  const frontLibrary = useMemo(() => listDoorFrontLibraryPresets(), []);

  const patch = (next: Partial<DrawingDefaults>) => setDefaults((current) => ({ ...current, ...next }));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!setDrawingDefaults(defaults)) return;
    setProjectName(name);
    useShellModulesStore.getState().setOfferCustomer(customer);
    goToWorkflowStage("room");
  };

  return (
    <main className="workflow-home">
      <form className="workflow-setup" id="workflow-setup-form" onSubmit={submit}>
        <header className="workflow-heading">
          <div>
            <h1>Project setup</h1>
            <p>Set the customer details and the defaults for new cabinets and worktops.</p>
          </div>
          <button type="button" className="workflow-secondary" onClick={() => useGlobalSettingsStore.getState().openDialog()}>
            App preferences
          </button>
        </header>
        <div className="workflow-setup-grid">
          <section className="workflow-card">
            <h2>Project & customer</h2>
            <label>
              Project name
              <input id="workflow-project-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="workflow-design-name">
              <span>Active design</span>
              <strong>{project.alternatives.find((alt) => alt.active)?.name ?? "Design 1"}</strong>
            </div>
            <label>
              Customer name
              <input id="workflow-customer-name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />
            </label>
            <div className="workflow-field-grid">
              <label>
                Email
                <input type="email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} />
              </label>
              <label>
                Phone
                <input type="tel" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} />
              </label>
            </div>
            <label>
              Site address
              <input value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} />
            </label>
          </section>
          <section className="workflow-card">
            <h2>Drawing settings</h2>
            <p className="cad-muted" id="workflow-style-library-honesty">{STYLE_LIBRARY_HONESTY}</p>
            <div className="workflow-field-grid">
              <label>
                Front style pack
                <select
                  id="workflow-front-library"
                  value={defaults.doorFrontPresetId ?? ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (!id) {
                      patch({ doorFrontPresetId: undefined });
                      return;
                    }
                    const fromLib = articleDoorFrontFromPresetId(id);
                    if (!fromLib) return;
                    patch({
                      doorFrontPresetId: id,
                      doorFront: fromLib.typeId,
                      frontFinish: fromLib.finishId ?? "",
                    });
                  }}
                >
                  <option value="">Manual type…</option>
                  {frontLibrary.map((row) => (
                    <option key={row.id} value={row.id}>{row.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Furniture model
                <select id="workflow-furniture-model" value={defaults.doorFront} onChange={(e) => {
                  const model = fronts.find((row) => row.id === e.target.value);
                  if (model) patch({ doorFront: model.id, frontFinish: "", doorFrontPresetId: undefined });
                }}>
                  {fronts.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                </select>
              </label>
              <label>
                Front finish
                <select value={defaults.frontFinish} onChange={(e) => patch({ frontFinish: e.target.value })}>
                  <option value="">Model default</option>
                  {doorFrontFinishChoices().map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                </select>
              </label>
              <label>
                Handle style pack
                <select
                  id="workflow-handle-library"
                  value={defaults.handlePresetId ?? ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (!id) {
                      patch({ handlePresetId: undefined });
                      return;
                    }
                    const fromLib = articleHandleFromPresetId(id);
                    if (!fromLib) return;
                    patch({
                      handlePresetId: id,
                      handleStyle: fromLib.style,
                      handlePosition: fromLib.position,
                    });
                  }}
                >
                  <option value="">Manual style…</option>
                  {handleLibrary.map((row) => (
                    <option key={row.id} value={row.id}>{row.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Handle
                <select value={defaults.handleStyle} onChange={(e) => {
                  const style = HANDLE_STYLES.find((value) => value === e.target.value);
                  if (style) patch({ handleStyle: style, handlePresetId: undefined });
                }}>
                  {HANDLE_STYLES.map((style) => <option key={style} value={style}>{HANDLE_STYLE_LABELS[style]}</option>)}
                </select>
              </label>
              <label>
                Handle position
                <select value={defaults.handlePosition} onChange={(e) => {
                  const position = HANDLE_POSITIONS.find((value) => value === e.target.value);
                  if (position) patch({ handlePosition: position });
                }}>
                  {HANDLE_POSITIONS.map((position) => <option key={position} value={position}>{HANDLE_POSITION_LABELS[position]}</option>)}
                </select>
              </label>
            </div>
            <label>
              Worktop model
              <select id="workflow-worktop-model" required value={defaults.worktopCode} onChange={(e) => {
                const model = worktops.find((row) => row.code === e.target.value);
                if (model) patch({ worktopCode: model.code, worktopThicknessMm: model.height });
              }}>
                {!worktops.some((row) => row.code === defaults.worktopCode) ? (
                  <option value={defaults.worktopCode}>{defaults.worktopCode}</option>
                ) : null}
                {worktops.map((row) => <option key={row.code} value={row.code}>{row.description}</option>)}
              </select>
            </label>
            <div className="workflow-field-grid">
              {DIMENSION_FIELDS.map(({ key, label, min, max }) => (
                <label key={key}>
                  {label} (mm)
                  <input
                    id={`workflow-${key}`}
                    type="number" min={min} max={max} required
                    value={Number.isNaN(defaults[key]) ? "" : defaults[key]}
                    onChange={(e) => patch({ [key]: e.target.valueAsNumber })}
                  />
                </label>
              ))}
            </div>
          </section>
        </div>
        <footer className="workflow-setup-footer">
          <button type="submit" className="workflow-primary" id="workflow-confirm-settings">
            {CONTINUE_LABELS.setup} <span aria-hidden="true">→</span>
          </button>
        </footer>
      </form>
    </main>
  );
}

const UNDERLAY_OFFSET_MM_PER_INCH = 25.4;

function underlayOffsetMmToDisplay(mm: number, unit: "mm" | "inch"): number {
  if (unit === "inch") {
    return Math.round((mm / UNDERLAY_OFFSET_MM_PER_INCH) * 100) / 100;
  }
  return Math.round(mm);
}

function underlayOffsetDisplayToMm(value: number, unit: "mm" | "inch"): number {
  if (unit === "inch") return value * UNDERLAY_OFFSET_MM_PER_INCH;
  return value;
}

/** Offset field value: plain number or Winner-style `=600+20` via pricing parser. */
function parseUnderlayOffsetExpression(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const fromCalc = parseCalculatorExpression(trimmed);
  const n = fromCalc ?? Number.parseFloat(trimmed.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return n;
}

function RoomGuidance() {
  const scene = useCadScene();
  const walls = scene.walls;
  const underlay = scene.planUnderlay;
  const displayUnit = useGlobalSettingsStore((s) => s.displayUnit);
  const boundary = useMemo(() => getRoomBoundary(walls), [walls]);
  const underlayInputRef = useRef<HTMLInputElement>(null);
  const underlayLocked = underlay?.locked === true;
  const mmPerPxValue =
    underlay?.mmPerPx != null && Number.isFinite(underlay.mmPerPx)
      ? underlay.mmPerPx
      : underlay?.naturalWidthPx && underlay.naturalWidthPx > 0
        ? underlay.widthMm / underlay.naturalWidthPx
        : null;
  const offsetXMm = underlay?.offsetX ?? 0;
  const offsetYMm = underlay?.offsetY ?? 0;
  const offsetUnitLabel = displayUnit === "inch" ? "in" : "mm";
  const offsetDisplayX = underlayOffsetMmToDisplay(offsetXMm, displayUnit);
  const offsetDisplayY = underlayOffsetMmToDisplay(offsetYMm, displayUnit);
  const commitUnderlayOffset = (
    axis: "offsetX" | "offsetY",
    raw: string,
    input: HTMLInputElement,
  ) => {
    const displayFallback =
      axis === "offsetX" ? offsetDisplayX : offsetDisplayY;
    if (underlayLocked) {
      input.value = String(displayFallback);
      return;
    }
    const parsed = parseUnderlayOffsetExpression(raw);
    if (parsed == null) {
      input.value = String(displayFallback);
      return;
    }
    const nextMm = underlayOffsetDisplayToMm(parsed, displayUnit);
    const curMm = axis === "offsetX" ? offsetXMm : offsetYMm;
    if (Math.abs(nextMm - curMm) < 1e-6) {
      input.value = String(displayFallback);
      return;
    }
    void import("./sceneStore.js").then((m) => {
      m.patchPlanImageUnderlay({ [axis]: nextMm });
    });
  };
  return (
    <section className="workflow-guidance" aria-label="Room readiness">
      <h2>Room perimeter</h2>
      <p className={boundary.issue ? "workflow-warning" : "workflow-ready"}>
        {boundary.issue ?? "Closed perimeter. Ready for furnishing."}
      </p>
      {walls.length === 0 ? (
        <div className="workflow-actions">
          <button type="button" onClick={() => useEditStore.getState().setMode("draw-room")}>Draw rectangle</button>
          <button type="button" onClick={() => useEditStore.getState().setMode("draw-wall")}>Draw wall chain</button>
        </div>
      ) : null}
      {boundary.ends ? (
        <div className="workflow-actions">
          <button type="button" onClick={() => closeRoomPerimeter()}>Close with a wall</button>
          <button type="button" onClick={() => closeRoomPerimeter(true)}>Close as open-plan</button>
        </div>
      ) : null}
      {boundary.wallId && !boundary.ends ? (
        <button type="button" className="workflow-secondary" onClick={() => setSelectedId(boundary.wallId!)}>
          Select problem wall
        </button>
      ) : null}
      <div className="workflow-actions">
        <input
          ref={underlayInputRef}
          id="workflow-plan-underlay-file"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/*,.png,.jpg,.jpeg,.webp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            void import("./sceneStore.js").then(async (m) => {
              const result = await m.importPlanImageUnderlayFile(file);
              usePerspectiveStore
                .getState()
                .showToast(
                  result.ok
                    ? `Plan underlay imported (${file.name})`
                    : `Underlay failed: ${result.error}`,
                );
            });
          }}
        />
        <button
          type="button"
          id="workflow-import-plan-underlay"
          onClick={() => underlayInputRef.current?.click()}
        >
          Import floorplan underlay
        </button>
        {underlay ? (
          <>
            <button
              type="button"
              className="workflow-secondary"
              id="workflow-toggle-plan-underlay"
              onClick={() =>
                void import("./sceneStore.js").then((m) => {
                  m.patchPlanImageUnderlay({
                    visible: underlay.visible === false,
                  });
                })
              }
            >
              {underlay.visible === false ? "Show underlay" : "Hide underlay"}
            </button>
            <button
              type="button"
              className="workflow-secondary"
              id="workflow-calibrate-plan-underlay"
              disabled={underlayLocked}
              onClick={() => {
                if (underlayLocked) return;
                useEditStore.getState().setViewFocus("plan");
                useEditStore.getState().setMode("calibrate-underlay");
                usePerspectiveStore
                  .getState()
                  .showToast(
                    "Calibrate underlay — two clicks on known length, then enter mm",
                  );
              }}
            >
              Calibrate scale
            </button>
            <button
              type="button"
              className="workflow-secondary"
              id="workflow-pan-plan-underlay"
              data-testid="workflow-pan-plan-underlay"
              disabled={underlayLocked}
              onClick={() => {
                if (underlayLocked) return;
                useEditStore.getState().setViewFocus("plan");
                useEditStore.getState().setMode("pan-underlay");
                usePerspectiveStore
                  .getState()
                  .showToast("Pan underlay — drag on the image to offset");
              }}
            >
              Pan underlay
            </button>
            <button
              type="button"
              className="workflow-secondary"
              id="workflow-lock-plan-underlay"
              onClick={() =>
                void import("./sceneStore.js").then((m) => {
                  m.patchPlanImageUnderlay({ locked: !underlayLocked });
                })
              }
            >
              {underlayLocked ? "Unlock underlay" : "Lock underlay"}
            </button>
            <button
              type="button"
              className="workflow-secondary"
              id="workflow-clear-plan-underlay"
              onClick={() =>
                void import("./sceneStore.js").then((m) => {
                  m.clearPlanImageUnderlay();
                })
              }
            >
              Clear underlay
            </button>
          </>
        ) : null}
      </div>
      {underlay ? (
        <div
          className="workflow-underlay-controls"
          id="workflow-plan-underlay-controls"
          data-testid="workflow-plan-underlay-controls"
        >
          <label className="workflow-underlay-opacity" htmlFor="workflow-plan-underlay-opacity">
            Opacity
            <input
              id="workflow-plan-underlay-opacity"
              data-testid="workflow-plan-underlay-opacity"
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              disabled={underlayLocked}
              value={underlay.opacity}
              onChange={(e) => {
                const opacity = e.target.valueAsNumber;
                void import("./sceneStore.js").then((m) => {
                  m.patchPlanImageUnderlay({ opacity });
                });
              }}
            />
            <span id="workflow-plan-underlay-opacity-value">
              {Math.round(underlay.opacity * 100)}%
            </span>
          </label>
          <label className="workflow-checkbox" htmlFor="workflow-plan-underlay-lock-toggle">
            <input
              id="workflow-plan-underlay-lock-toggle"
              data-testid="workflow-plan-underlay-lock-toggle"
              type="checkbox"
              checked={underlayLocked}
              onChange={(e) =>
                void import("./sceneStore.js").then((m) => {
                  m.patchPlanImageUnderlay({ locked: e.target.checked });
                })
              }
            />
            Lock underlay (opacity / scale / pan)
          </label>
          <div
            className="workflow-underlay-nudge"
            id="workflow-plan-underlay-nudge"
            data-testid="workflow-plan-underlay-nudge"
            role="group"
            aria-label="Nudge plan underlay"
          >
            <span className="workflow-underlay-nudge-spacer" aria-hidden="true" />
            <button
              type="button"
              id="workflow-plan-underlay-nudge-up"
              data-testid="workflow-plan-underlay-nudge-up"
              title="Nudge underlay up"
              disabled={underlayLocked}
              onClick={() => {
                const step = Math.max(1, scene.snapMm || 50);
                void import("./sceneStore.js").then((m) => {
                  m.nudgePlanImageUnderlay(0, -step);
                });
              }}
            >
              ↑
            </button>
            <span className="workflow-underlay-nudge-spacer" aria-hidden="true" />
            <button
              type="button"
              id="workflow-plan-underlay-nudge-left"
              data-testid="workflow-plan-underlay-nudge-left"
              title="Nudge underlay left"
              disabled={underlayLocked}
              onClick={() => {
                const step = Math.max(1, scene.snapMm || 50);
                void import("./sceneStore.js").then((m) => {
                  m.nudgePlanImageUnderlay(-step, 0);
                });
              }}
            >
              ←
            </button>
            <button
              type="button"
              id="workflow-plan-underlay-nudge-reset"
              data-testid="workflow-plan-underlay-nudge-reset"
              title="Reset underlay offset"
              disabled={
                underlayLocked ||
                ((underlay.offsetX ?? 0) === 0 && (underlay.offsetY ?? 0) === 0)
              }
              onClick={() =>
                void import("./sceneStore.js").then((m) => {
                  m.patchPlanImageUnderlay({ offsetX: 0, offsetY: 0 });
                })
              }
            >
              ·
            </button>
            <button
              type="button"
              id="workflow-plan-underlay-nudge-right"
              data-testid="workflow-plan-underlay-nudge-right"
              title="Nudge underlay right"
              disabled={underlayLocked}
              onClick={() => {
                const step = Math.max(1, scene.snapMm || 50);
                void import("./sceneStore.js").then((m) => {
                  m.nudgePlanImageUnderlay(step, 0);
                });
              }}
            >
              →
            </button>
            <span className="workflow-underlay-nudge-spacer" aria-hidden="true" />
            <button
              type="button"
              id="workflow-plan-underlay-nudge-down"
              data-testid="workflow-plan-underlay-nudge-down"
              title="Nudge underlay down"
              disabled={underlayLocked}
              onClick={() => {
                const step = Math.max(1, scene.snapMm || 50);
                void import("./sceneStore.js").then((m) => {
                  m.nudgePlanImageUnderlay(0, step);
                });
              }}
            >
              ↓
            </button>
            <span className="workflow-underlay-nudge-spacer" aria-hidden="true" />
          </div>
          <div
            className="workflow-underlay-offset"
            id="workflow-plan-underlay-offset"
            data-testid="workflow-plan-underlay-offset"
            role="group"
            aria-label={`Plan underlay offset (${offsetUnitLabel})`}
          >
            <label
              className="workflow-underlay-offset-field"
              htmlFor="workflow-plan-underlay-offset-x"
            >
              Offset X
              <input
                id="workflow-plan-underlay-offset-x"
                data-testid="workflow-plan-underlay-offset-x"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                disabled={underlayLocked}
                key={`ox-${underlay.dataUrl.slice(-24)}-${offsetXMm}-${displayUnit}-${underlayLocked}`}
                defaultValue={offsetDisplayX}
                title={`Offset X (${offsetUnitLabel}; =600+20 ok)`}
                aria-label={`Underlay offset X (${offsetUnitLabel}; calculator =expr ok)`}
                onBlur={(e) => {
                  commitUnderlayOffset("offsetX", e.target.value, e.target);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                }}
              />
            </label>
            <label
              className="workflow-underlay-offset-field"
              htmlFor="workflow-plan-underlay-offset-y"
            >
              Offset Y
              <input
                id="workflow-plan-underlay-offset-y"
                data-testid="workflow-plan-underlay-offset-y"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                disabled={underlayLocked}
                key={`oy-${underlay.dataUrl.slice(-24)}-${offsetYMm}-${displayUnit}-${underlayLocked}`}
                defaultValue={offsetDisplayY}
                title={`Offset Y (${offsetUnitLabel}; =600+20 ok)`}
                aria-label={`Underlay offset Y (${offsetUnitLabel}; calculator =expr ok)`}
                onBlur={(e) => {
                  commitUnderlayOffset("offsetY", e.target.value, e.target);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                }}
              />
            </label>
            <span
              className="workflow-underlay-offset-unit"
              id="workflow-plan-underlay-offset-unit"
              data-testid="workflow-plan-underlay-offset-unit"
            >
              {offsetUnitLabel}
            </span>
          </div>
          <label className="workflow-underlay-mm-per-px" htmlFor="workflow-plan-underlay-mm-per-px">
            mm / px
            <input
              id="workflow-plan-underlay-mm-per-px"
              data-testid="workflow-plan-underlay-mm-per-px"
              type="number"
              min={0.01}
              max={1000}
              step={0.01}
              disabled={underlayLocked}
              key={`mm-${underlay.dataUrl.slice(-24)}-${mmPerPxValue?.toFixed(4) ?? "na"}-${underlayLocked}`}
              defaultValue={
                mmPerPxValue != null && Number.isFinite(mmPerPxValue)
                  ? Number(mmPerPxValue.toFixed(4))
                  : ""
              }
              onBlur={(e) => {
                const v = e.target.valueAsNumber;
                if (!Number.isFinite(v) || v <= 0) return;
                if (
                  mmPerPxValue != null &&
                  Math.abs(v - mmPerPxValue) < 1e-6
                ) {
                  return;
                }
                void import("./sceneStore.js").then((m) => {
                  m.setPlanImageUnderlayMmPerPx(v);
                });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
            />
          </label>
        </div>
      ) : null}
      <p>
        Select a wall to edit its role, openings and finish. Optional: import a
        PNG/JPEG floorplan underlay to trace (local image — not LiDAR/Scan).
        Calibrate with two clicks on a known length to set mm/px. Pan, nudge
        arrows, or offset X/Y fields (plain number or =600+20) move the image
        (persisted offsetX/Y) when unlocked.
      </p>
    </section>
  );
}

function FurnishingGuidance() {
  const objects = useCadScene().objects;
  const pair = useMemo(() => findWorktopLayoutClashes(objects)[0], [objects]);
  const wallPlacement = useEditStore((state) => state.wallPlacement);
  const setWallPlacement = useEditStore((state) => state.setWallPlacement);
  return (
    <section className="workflow-guidance" aria-label="Furnishing readiness">
      <h2>Placement</h2>
      <label className="workflow-checkbox">
        <input type="checkbox" checked={wallPlacement} onChange={(e) => setWallPlacement(e.target.checked)} />
        Align catalog units to the active wall
      </label>
      {pair ? (
        <>
          <p className="workflow-warning">{pair[0].name} overlaps {pair[1].name}.</p>
          <button type="button" className="workflow-secondary" onClick={() => {
            useEditStore.getState().setViewFocus("plan");
            setSelectedIds(pair.map((object) => object.id));
          }}>Select overlapping units</button>
        </>
      ) : (
        <p>Place tall and corner units first, then base units, appliances and wall units. Use Place island run for freestanding banks (align / fillers / worktop tools).</p>
      )}
    </section>
  );
}

function SchemeGuidance({ worktops }: { worktops: boolean }) {
  const { objects, walls } = useCadScene();
  const rows = objects.filter((object) => worktops ? object.kind === "worktop" : isCoveringKind(object.kind));
  const lowSill = useMemo(() => worktops ? objects.find((window) => {
    if (window.kind !== "window") return false;
    const wall = walls.find((candidate) => candidate.id === window.wallId);
    if (!wall) return false;
    const center = projectOpeningOnWall(wall, window);
    return objects.some((object) => {
      if (object.kind !== "worktop" || object.z + object.height <= window.z) return false;
      const projected = planFootprint(object).map((point) => projectPointToWall(wall, point));
      const along = projected.map((point) => point.t);
      const depth = projected.map((point) => point.perp);
      const near = wall.thickness / 2 + 45;
      return Math.min(...depth) < near && Math.max(...depth) > -near &&
        Math.min(...along) < center + window.width / 2 &&
        Math.max(...along) > center - window.width / 2;
    });
  }) : undefined, [objects, walls, worktops]);
  const showToast = usePerspectiveStore((state) => state.showToast);
  const create = () => {
    if (worktops) {
      const result = autoGenerateWorktopRuns({ wholeRoom: true });
      showToast(result.blocked
        ? "Resolve cabinet overlaps in Furnishing before generating worktops."
        : result.added ? `Generated ${result.added} worktop pieces` : "No uncovered base runs");
    } else {
      const result = autoGenerateCoveringRuns();
      showToast(result.ids.length ? `Generated ${result.ids.length} covering pieces` : "No uncovered cabinet runs");
    }
  };

  return (
    <section className="workflow-guidance" aria-label={worktops ? "Worktop scheme" : "Covering panel scheme"}>
      <h2>{worktops ? "Countertop pieces" : "Panels & trims"}</h2>
      <p>{worktops
        ? "Flush units at the same height share a worktop. Align gaps, angles and heights in Furnishing."
        : "Generate plinths, cornices and light pelmets, then select a piece to adjust dimensions and codes."}</p>
      <button type="button" className="workflow-primary" onClick={create}
        disabled={!objects.some((object) => worktops ? isBaseCabinetLike(object) : object.kind === "cabinet" || object.kind === "island")}
      >{worktops ? "Generate worktops" : "Generate coverings"}</button>
      {lowSill ? (
        <>
          <p className="workflow-warning">{lowSill.name} has a sill at {lowSill.z} mm, below an adjacent worktop.</p>
          <button type="button" className="workflow-secondary" onClick={() => {
            if (goToWorkflowStage("room")) setSelectedId(lowSill.id);
          }}>Review sill height</button>
        </>
      ) : null}
      {rows.length > 0 ? (
        <ul className="workflow-pieces">
          {rows.map((object) => <li key={object.id}>
            <button type="button" onClick={() => setSelectedId(object.id)}>
              {object.name} <small>{worktops && !object.sku
                ? "Needs a catalog code"
                : `${Math.round(object.width)} × ${Math.round(object.depth)} mm`}</small>
            </button>
          </li>)}
        </ul>
      ) : null}
    </section>
  );
}

export function printWorkflowSheets() {
  printSheets(getCadScene(), useShellModulesStore.getState().getOfferPricingState());
}

function DeliveryGuidance() {
  const openModule = useShellModulesStore((state) => state.open);
  const deliveryChecklist = useShellModulesStore((s) => s.deliveryChecklist);
  const toggleDeliveryCheck = useShellModulesStore((s) => s.toggleDeliveryCheck);
  const perspective = usePerspectiveStore.getState;
  const scene = useCadScene();
  const done = deliveryChecklist.items.filter((i) => i.done).length;
  const total = deliveryChecklist.items.length;
  return (
    <section className="workflow-guidance" aria-label="Delivery tools">
      <h2>Client & installer outputs</h2>
      <div className="workflow-actions">
        <button type="button" onClick={() => perspective().openDialog("define-profile")}>Lighting</button>
        <button type="button" onClick={() => {
          const denied = denyUnlessFeature("photoreal");
          if (denied) perspective().showToast(denied);
          else perspective().startRenderJob();
        }}>Render view</button>
        <button type="button" id="workflow-print-batch" onClick={printWorkflowSheets}>
          Print batch (plan + elevation + quote)
        </button>
        <button type="button" onClick={() => setLayerVisible("install", true)}>Show installations</button>
        <button type="button" id="workflow-open-ordering" onClick={() => openModule("ordering")}>Supplier orders</button>
        <button
          type="button"
          id="workflow-delivery-print"
          onClick={() => {
            printDeliveryChecklistPack(scene);
            perspective().showToast(`Checklist print · ${DELIVERY_CHECKLIST_HONESTY}`);
          }}
        >
          Print delivery checklist…
        </button>
        <button
          type="button"
          id="workflow-delivery-html"
          onClick={() => {
            const name = exportDeliveryChecklistPack(scene);
            perspective().showToast(`Downloaded ${name}`);
          }}
        >
          Download checklist HTML
        </button>
      </div>
      <p id="workflow-delivery-progress">
        Delivery checklist {done}/{total} · local only — not Flex field-service
      </p>
      <ul className="shell-mod-check-list" id="workflow-delivery-checklist">
        {deliveryChecklist.items.slice(0, 8).map((item) => (
          <li key={item.id} id={`workflow-delivery-item-${item.id}`}>
            <label className="shell-mod-check">
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => toggleDeliveryCheck(item.id)}
                id={`workflow-delivery-check-${item.id}`}
              />
              <span>{item.label}</span>
            </label>
          </li>
        ))}
      </ul>
      <p>
        Full list (measure / plinths / appliances / snag) in Ordering · Enable
        installation layers before printing service drawings.
      </p>
    </section>
  );
}

export function WorkflowSidebarGuide() {
  const stage = useWorkflow((state) => state.stage);
  if (stage === "room") return <RoomGuidance />;
  if (stage === "furnishing") return <FurnishingGuidance />;
  if (stage === "worktops" || stage === "panels") return <SchemeGuidance key={stage} worktops={stage === "worktops"} />;
  if (stage === "delivery") return <DeliveryGuidance />;
  return null;
}

export function WorkflowQuotation() {
  const openModule = useShellModulesStore((state) => state.open);
  return (
    <main className="workflow-home workflow-quotation">
      <div className="workflow-heading">
        <div><h1>Quotation</h1><p>Review the live bill of materials, pricing and customer documents.</p></div>
        <button type="button" className="workflow-secondary" onClick={() => openModule("offer")}>Offer & customer</button>
      </div>
      <QuotePanel />
    </main>
  );
}
