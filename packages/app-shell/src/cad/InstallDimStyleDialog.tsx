/**
 * Wave 13 · W13-C — Install dim / leader style templates dialog.
 * Honesty: local dim chrome — not MSA drawing standards server.
 */

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { create } from "zustand";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  BUILTIN_INSTALL_DIM_STYLES,
  INSTALL_DIM_ARROW_STYLES,
  INSTALL_DIM_STYLE_HONESTY,
  installDimArrowPoints,
  installDimTickSegment,
  isBuiltinInstallDimStyleId,
  listInstallDimStyles,
  type InstallDimArrowStyle,
  type InstallDimStyle,
  type InstallDimStylePreset,
} from "./installDimStyles.js";
import {
  applyInstallDimStyle,
  deleteInstallDimStylePreset,
  saveInstallDimStylePreset,
  useCadScene,
} from "./sceneStore.js";

type InstallDimStyleUiState = {
  open: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useInstallDimStyleStore = create<InstallDimStyleUiState>((set) => ({
  open: false,
  openDialog: () => set({ open: true }),
  closeDialog: () => set({ open: false }),
}));

export function openInstallDimStyleDialog(): boolean {
  useInstallDimStyleStore.getState().openDialog();
  return true;
}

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
        className="cad-dialog cad-dialog-install-dim-style"
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cad-dialog-titlebar">
          <span id={`${id}-title`}>{title}</span>
          <button
            type="button"
            className="cad-dialog-x"
            id={`${id}-close`}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="cad-dialog-body">{children}</div>
        {footer ? <div className="cad-dialog-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

function PreviewSwatch({ style }: { style: InstallDimStyle }) {
  const x1 = 8;
  const y1 = 18;
  const x2 = 120;
  const y2 = 18;
  const arrowPts = installDimArrowPoints(x1, y1, x2, y2, 14);
  const tick = installDimTickSegment(x1, y1, x2, y2, x2, y2, 14);
  return (
    <svg
      className="cad-install-dim-style-preview"
      viewBox="0 0 160 36"
      width={160}
      height={36}
      aria-hidden
    >
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={style.stroke}
        strokeWidth={style.strokeWidth * 1.5}
        strokeDasharray={style.dashArray ?? undefined}
      />
      {style.arrowStyle === "filled" && arrowPts ? (
        <polygon points={arrowPts} fill={style.stroke} />
      ) : null}
      {style.arrowStyle === "open" && arrowPts ? (
        <polyline
          points={arrowPts}
          fill="none"
          stroke={style.stroke}
          strokeWidth={style.strokeWidth}
        />
      ) : null}
      {style.arrowStyle === "tick" && tick ? (
        <line
          x1={tick.x1}
          y1={tick.y1}
          x2={tick.x2}
          y2={tick.y2}
          stroke={style.stroke}
          strokeWidth={style.strokeWidth}
        />
      ) : null}
      {style.arrowStyle === "dot" ? (
        <circle cx={x2} cy={y2} r={3.5} fill={style.stroke} />
      ) : null}
      <text
        x={80}
        y={12}
        textAnchor="middle"
        fill={style.labelFill}
        fontSize={10 * style.textSize}
        fontFamily="Segoe UI,sans-serif"
      >
        850
      </text>
    </svg>
  );
}

const ARROW_LABELS: Record<InstallDimArrowStyle, string> = {
  none: "None",
  filled: "Filled arrow",
  open: "Open arrow",
  tick: "Tick marks",
  dot: "Dots",
};

/** Design → Install → Dim / leader styles… */
export function InstallDimStyleDialog() {
  const open = useInstallDimStyleStore((s) => s.open);
  const close = useInstallDimStyleStore((s) => s.closeDialog);
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const activeId = scene.activeInstallDimStyleId ?? "standard";
  const presets = useMemo(
    () => listInstallDimStyles(scene.installDimStyleLibrary),
    [scene.installDimStyleLibrary, open],
  );

  const active = presets.find((p) => p.id === activeId) ?? presets[0]!;
  const [draftName, setDraftName] = useState(active.name);
  const [draft, setDraft] = useState<InstallDimStyle>(() => ({
    ...active.style,
  }));

  useEffect(() => {
    if (!open) return;
    const p =
      listInstallDimStyles(scene.installDimStyleLibrary).find(
        (x) => x.id === (scene.activeInstallDimStyleId ?? "standard"),
      ) ?? BUILTIN_INSTALL_DIM_STYLES[0]!;
    setDraftName(p.name);
    setDraft({ ...p.style });
  }, [open, scene.activeInstallDimStyleId, scene.installDimStyleLibrary]);

  if (!open) return null;

  const applyPreset = (p: InstallDimStylePreset) => {
    applyInstallDimStyle(p.id);
    setDraftName(p.name);
    setDraft({ ...p.style });
    showToast(`Install dim style: ${p.name}`);
  };

  const patch = (partial: Partial<InstallDimStyle>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
  };

  return (
    <DialogShell
      id="install-dim-style-dialog"
      title="Install dim / leader styles"
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="wf-footer-secondary"
            id="install-dim-style-cancel"
            onClick={close}
          >
            Close
          </button>
          <button
            type="button"
            className="wf-footer-add"
            id="install-dim-style-apply-draft"
            onClick={() => {
              applyInstallDimStyle(activeId);
              showToast(`Active style: ${active.name}`);
              close();
            }}
          >
            Done
          </button>
        </>
      }
    >
      <p className="cad-muted" id="install-dim-style-honesty">
        {INSTALL_DIM_STYLE_HONESTY}
      </p>

      <div
        className="cad-install-dim-style-list"
        id="install-dim-style-list"
        role="listbox"
        aria-label="Install dim style presets"
      >
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            role="option"
            aria-selected={p.id === activeId}
            id={`install-dim-style-opt-${p.id}`}
            className={
              p.id === activeId
                ? "cad-install-dim-style-opt active"
                : "cad-install-dim-style-opt"
            }
            onClick={() => applyPreset(p)}
          >
            <span className="cad-install-dim-style-opt-name">{p.name}</span>
            <span className="cad-install-dim-style-opt-desc">
              {p.description}
            </span>
            <PreviewSwatch style={p.style} />
          </button>
        ))}
      </div>

      <fieldset
        className="cad-install-dim-style-editor"
        id="install-dim-style-editor"
      >
        <legend>Edit / save custom</legend>
        <label className="cad-field">
          <span>Name</span>
          <input
            id="install-dim-style-name"
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
          />
        </label>
        <label className="cad-field">
          <span>Arrow style</span>
          <select
            id="install-dim-style-arrow"
            value={draft.arrowStyle}
            onChange={(e) =>
              patch({ arrowStyle: e.target.value as InstallDimArrowStyle })
            }
          >
            {INSTALL_DIM_ARROW_STYLES.map((a) => (
              <option key={a} value={a}>
                {ARROW_LABELS[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="cad-field">
          <span>Text size</span>
          <input
            id="install-dim-style-text-size"
            type="number"
            min={0.5}
            max={2.5}
            step={0.05}
            value={draft.textSize}
            onChange={(e) =>
              patch({ textSize: Number(e.target.value) || 1 })
            }
          />
        </label>
        <label className="cad-field">
          <span>Offset mm</span>
          <input
            id="install-dim-style-offset"
            type="number"
            min={-500}
            max={500}
            step={10}
            value={draft.offsetMm}
            onChange={(e) =>
              patch({ offsetMm: Number(e.target.value) || 0 })
            }
          />
        </label>
        <label className="cad-field">
          <span>Arrow mm</span>
          <input
            id="install-dim-style-arrow-mm"
            type="number"
            min={20}
            max={400}
            step={5}
            value={draft.arrowMm}
            onChange={(e) =>
              patch({ arrowMm: Number(e.target.value) || 80 })
            }
          />
        </label>
        <label className="cad-field">
          <span>Stroke</span>
          <input
            id="install-dim-style-stroke"
            type="color"
            value={
              /^#[0-9a-fA-F]{6}$/.test(draft.stroke) ? draft.stroke : "#64748b"
            }
            onChange={(e) => patch({ stroke: e.target.value })}
          />
        </label>
        <label className="cad-field">
          <span>Label</span>
          <input
            id="install-dim-style-label-fill"
            type="color"
            value={
              /^#[0-9a-fA-F]{6}$/.test(draft.labelFill)
                ? draft.labelFill
                : "#334155"
            }
            onChange={(e) => patch({ labelFill: e.target.value })}
          />
        </label>
        <label className="cad-field">
          <span>Width</span>
          <input
            id="install-dim-style-stroke-width"
            type="number"
            min={0.5}
            max={5}
            step={0.25}
            value={draft.strokeWidth}
            onChange={(e) =>
              patch({ strokeWidth: Number(e.target.value) || 1.25 })
            }
          />
        </label>
        <label className="cad-field">
          <span>Dash</span>
          <input
            id="install-dim-style-dash"
            type="text"
            placeholder="e.g. 8 6 (empty = solid)"
            value={draft.dashArray ?? ""}
            onChange={(e) =>
              patch({ dashArray: e.target.value.trim() || null })
            }
          />
        </label>
        <label className="cad-field cad-field-check">
          <input
            id="install-dim-style-halo"
            type="checkbox"
            checked={draft.labelHalo}
            onChange={(e) => patch({ labelHalo: e.target.checked })}
          />
          <span>Label halo</span>
        </label>
        <div className="cad-install-dim-style-actions">
          <button
            type="button"
            id="install-dim-style-save"
            className="wf-footer-add"
            onClick={() => {
              const id = saveInstallDimStylePreset(
                draftName.trim() || "Custom dim style",
                draft,
                isBuiltinInstallDimStyleId(activeId) ? undefined : activeId,
              );
              showToast(`Saved dim style “${draftName.trim() || "Custom"}”`);
              applyInstallDimStyle(id);
            }}
          >
            Save custom to project + local
          </button>
          {!isBuiltinInstallDimStyleId(activeId) ? (
            <button
              type="button"
              id="install-dim-style-delete"
              className="wf-footer-secondary"
              onClick={() => {
                deleteInstallDimStylePreset(activeId);
                showToast("Custom dim style deleted");
              }}
            >
              Delete custom
            </button>
          ) : null}
        </div>
        <PreviewSwatch style={draft} />
      </fieldset>
    </DialogShell>
  );
}
