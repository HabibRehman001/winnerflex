/**
 * Wave 12 · Lane 25 / 30 — Array along wall dialog (count / gap / direction / clip).
 * Replaces the window.prompt chain for Edit / Design / sidebar UI.
 * Lane 30: Enter applies when a cabinet is selected; Apply disabled otherwise.
 * Programmatic callers still use arrayCopySelectedAlongWall(opts).
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { create } from "zustand";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  arrayCopySelectedAlongWall,
  formatArrayAlongWallResult,
  useCadScene,
} from "./sceneStore.js";
import {
  isCabinetLikeForRun,
  type ArrayAlongWallDirection,
} from "./cabinetRunTools.js";

type ArrayAlongWallUiState = {
  open: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useArrayAlongWallStore = create<ArrayAlongWallUiState>((set) => ({
  open: false,
  openDialog: () => set({ open: true }),
  closeDialog: () => set({ open: false }),
}));

/** Open the Array along wall dialog (UI entry points). */
export function openArrayAlongWallDialog(): boolean {
  useArrayAlongWallStore.getState().openDialog();
  return true;
}

function DialogShell({
  title,
  onClose,
  onApply,
  applyEnabled = false,
  children,
  footer,
  id,
}: {
  title: string;
  onClose: () => void;
  /** Enter applies when enabled (selection valid). Esc still closes. */
  onApply?: () => void;
  applyEnabled?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  id: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Enter" || !onApply || !applyEnabled) return;
      // Let focused buttons keep native Enter activation (Cancel / close / Array).
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "BUTTON" || tag === "TEXTAREA") return;
      e.preventDefault();
      onApply();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onApply, applyEnabled]);

  return (
    <div className="cad-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="cad-dialog cad-dialog-array-along-wall"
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

export function ArrayAlongWallDialog() {
  const open = useArrayAlongWallStore((s) => s.open);
  const close = useArrayAlongWallStore((s) => s.closeDialog);
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);

  const [countRaw, setCountRaw] = useState("3");
  const [gapRaw, setGapRaw] = useState("0");
  const [direction, setDirection] =
    useState<ArrayAlongWallDirection>("forward");
  const [clipToWall, setClipToWall] = useState(false);

  const primary = useMemo(() => {
    const ids = scene.selectedIds?.length
      ? scene.selectedIds
      : scene.selectedId
        ? [scene.selectedId]
        : [];
    const primaryId = scene.selectedId ?? ids[0] ?? null;
    if (!primaryId) return null;
    const obj = scene.objects.find((o) => o.id === primaryId) ?? null;
    if (!obj || !isCabinetLikeForRun(obj)) return null;
    return obj;
  }, [scene.objects, scene.selectedId, scene.selectedIds]);

  const canApply = !!primary;

  useEffect(() => {
    if (!open) return;
    setCountRaw("3");
    setGapRaw("0");
    setDirection("forward");
    setClipToWall(false);
  }, [open]);

  const onApply = useCallback(() => {
    if (!primary) return;
    const n = Math.round(Number(String(countRaw).trim()));
    if (!Number.isFinite(n) || n < 1) {
      showToast("Enter a copy count ≥ 1");
      return;
    }
    const gapTrimmed = String(gapRaw).trim();
    let gapMm = 0;
    if (gapTrimmed !== "") {
      const g = Math.round(Number(gapTrimmed));
      if (!Number.isFinite(g) || g < 0) {
        showToast("Enter a gap ≥ 0 mm");
        return;
      }
      gapMm = g;
    }
    const r = arrayCopySelectedAlongWall({
      count: n,
      gapMm,
      direction,
      clipToWall,
      interactive: false,
    });
    showToast(formatArrayAlongWallResult(r));
    if (r.added > 0) close();
  }, [
    primary,
    countRaw,
    gapRaw,
    direction,
    clipToWall,
    showToast,
    close,
  ]);

  if (!open) return null;

  const pitchHint = primary
    ? `blank or 0 = use width (${Math.round(primary.width)} mm pitch)`
    : "blank or 0 = use cabinet width as pitch";

  return (
    <DialogShell
      id="array-along-wall-dialog"
      title="Array along wall"
      onClose={close}
      onApply={onApply}
      applyEnabled={canApply}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="array-along-wall-cancel"
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="array-along-wall-apply"
            onClick={onApply}
            disabled={!canApply}
            aria-disabled={!canApply}
          >
            Array
          </button>
        </>
      }
    >
      <p className="cad-dialog-note" id="array-along-wall-honesty">
        Linear copies along the active wall from the selected cabinet. One undo
        entry. Does not alter Duplicate.
      </p>

      {!primary ? (
        <p className="cad-muted" id="array-along-wall-need-cabinet">
          Select a cabinet first.
        </p>
      ) : (
        <p className="cad-muted" id="array-along-wall-source">
          Source: {primary.sku ?? primary.id} · {Math.round(primary.width)} mm
          wide
        </p>
      )}

      <fieldset className="array-along-wall-fieldset" id="array-along-wall-params">
        <legend>Copies</legend>
        <label
          className="array-along-wall-field"
          htmlFor="array-along-wall-count"
        >
          Count
          <input
            id="array-along-wall-count"
            type="number"
            min={1}
            max={48}
            step={1}
            value={countRaw}
            onChange={(e) => setCountRaw(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="array-along-wall-field" htmlFor="array-along-wall-gap">
          Gap (mm)
          <input
            id="array-along-wall-gap"
            type="number"
            min={0}
            step={1}
            value={gapRaw}
            placeholder="0"
            onChange={(e) => setGapRaw(e.target.value)}
            autoComplete="off"
          />
        </label>
        <p className="cad-muted" id="array-along-wall-gap-hint">
          {pitchHint}
        </p>
      </fieldset>

      <fieldset
        className="array-along-wall-fieldset"
        id="array-along-wall-direction"
      >
        <legend>Direction</legend>
        <label className="array-along-wall-radio">
          <input
            type="radio"
            name="array-along-wall-dir"
            id="array-along-wall-dir-forward"
            checked={direction === "forward"}
            onChange={() => setDirection("forward")}
          />
          Forward (cabinet width axis)
        </label>
        <label className="array-along-wall-radio">
          <input
            type="radio"
            name="array-along-wall-dir"
            id="array-along-wall-dir-reverse"
            checked={direction === "reverse"}
            onChange={() => setDirection("reverse")}
          />
          Reverse
        </label>
      </fieldset>

      <label className="array-along-wall-check" htmlFor="array-along-wall-clip">
        <input
          type="checkbox"
          id="array-along-wall-clip"
          checked={clipToWall}
          onChange={(e) => setClipToWall(e.target.checked)}
        />
        Clip array to wall length
      </label>
    </DialogShell>
  );
}
