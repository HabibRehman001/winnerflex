/**
 * Wave 13 · Lane B — Place false wall offset from a host wall (dialog UI).
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { create } from "zustand";
import {
  DEFAULT_FALSE_WALL_DEPTH_PREVIEW_MM,
  DEFAULT_FALSE_WALL_THICKNESS_MM,
  FALSE_WALL_CONSTRUCTION_LABELS,
  FALSE_WALLS_HONESTY,
  type FalseWallConstruction,
} from "./falseWalls.js";
import { wallLength } from "./openings.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  placeFalseWallOffsetFromSelected,
  useCadScene,
} from "./sceneStore.js";

type FalseWallUiState = {
  open: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useFalseWallDialogStore = create<FalseWallUiState>((set) => ({
  open: false,
  openDialog: () => set({ open: true }),
  closeDialog: () => set({ open: false }),
}));

export function openFalseWallDialog(): boolean {
  useFalseWallDialogStore.getState().openDialog();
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
        className="cad-dialog cad-dialog-false-wall"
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

export function FalseWallDialog() {
  const open = useFalseWallDialogStore((s) => s.open);
  const close = useFalseWallDialogStore((s) => s.closeDialog);
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);

  const host = useMemo(() => {
    const id = scene.selectedId ?? scene.activeWallId;
    if (!id) return null;
    return scene.walls.find((w) => w.id === id) ?? null;
  }, [scene.walls, scene.selectedId, scene.activeWallId]);

  const hostLen = host ? Math.round(wallLength(host)) : 0;

  const [offsetRaw, setOffsetRaw] = useState("600");
  const [alongRaw, setAlongRaw] = useState("0");
  const [lengthRaw, setLengthRaw] = useState("");
  const [construction, setConstruction] =
    useState<FalseWallConstruction>("stud");
  const [thicknessRaw, setThicknessRaw] = useState(
    String(DEFAULT_FALSE_WALL_THICKNESS_MM.stud),
  );
  const [depthRaw, setDepthRaw] = useState(
    String(DEFAULT_FALSE_WALL_DEPTH_PREVIEW_MM),
  );

  const canApply = !!host && host.boundary !== "virtual" && hostLen >= 100;

  useEffect(() => {
    if (!open) return;
    setOffsetRaw("600");
    setAlongRaw("0");
    setLengthRaw(hostLen > 0 ? String(Math.min(hostLen, 1200)) : "1200");
    setConstruction("stud");
    setThicknessRaw(String(DEFAULT_FALSE_WALL_THICKNESS_MM.stud));
    setDepthRaw(String(DEFAULT_FALSE_WALL_DEPTH_PREVIEW_MM));
  }, [open, hostLen]);

  useEffect(() => {
    setThicknessRaw(String(DEFAULT_FALSE_WALL_THICKNESS_MM[construction]));
  }, [construction]);

  const onApply = useCallback(() => {
    if (!host) {
      showToast("Select a host wall first");
      return;
    }
    const offsetMm = Math.round(Number(String(offsetRaw).trim()));
    const alongMm = Math.round(Number(String(alongRaw).trim()));
    const lengthMm = Math.round(Number(String(lengthRaw).trim()));
    const thickness = Math.round(Number(String(thicknessRaw).trim()));
    const depthPreviewMm = Math.round(Number(String(depthRaw).trim()));
    if (!Number.isFinite(offsetMm) || offsetMm < 20) {
      showToast("Offset must be ≥ 20 mm");
      return;
    }
    if (!Number.isFinite(alongMm) || alongMm < 0) {
      showToast("Along must be ≥ 0 mm");
      return;
    }
    if (!Number.isFinite(lengthMm) || lengthMm < 50) {
      showToast("Length must be ≥ 50 mm");
      return;
    }
    if (!Number.isFinite(thickness) || thickness < 20) {
      showToast("Thickness must be ≥ 20 mm");
      return;
    }
    const id = placeFalseWallOffsetFromSelected({
      offsetMm,
      alongMm,
      lengthMm,
      construction,
      thickness,
      depthPreviewMm: Number.isFinite(depthPreviewMm)
        ? Math.max(0, depthPreviewMm)
        : DEFAULT_FALSE_WALL_DEPTH_PREVIEW_MM,
    });
    if (id) {
      showToast("False wall placed (partition)");
      close();
    } else {
      showToast("Could not place false wall — check host wall / length");
    }
  }, [
    host,
    offsetRaw,
    alongRaw,
    lengthRaw,
    thicknessRaw,
    depthRaw,
    construction,
    showToast,
    close,
  ]);

  if (!open) return null;

  return (
    <DialogShell
      id="false-wall-dialog"
      title="Place false wall"
      onClose={close}
      onApply={onApply}
      applyEnabled={canApply}
      footer={
        <>
          <button
            type="button"
            className="cad-btn"
            id="false-wall-dialog-cancel"
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="button"
            className="cad-btn cad-btn-primary"
            id="false-wall-dialog-apply"
            disabled={!canApply}
            onClick={onApply}
          >
            Place
          </button>
        </>
      }
    >
      <p className="cad-muted" id="false-wall-dialog-honesty">
        {FALSE_WALLS_HONESTY}
      </p>
      <p className="cad-muted" id="false-wall-dialog-host">
        {host
          ? `Host: ${host.name} (${hostLen} mm)`
          : "Select a perimeter or partition wall, then Place."}
      </p>
      <label className="cad-field">
        <span>Offset into room (mm)</span>
        <input
          id="false-wall-offset"
          type="number"
          min={20}
          step={10}
          value={offsetRaw}
          onChange={(e) => setOffsetRaw(e.target.value)}
        />
      </label>
      <label className="cad-field">
        <span>Along host from start (mm)</span>
        <input
          id="false-wall-along"
          type="number"
          min={0}
          step={10}
          value={alongRaw}
          onChange={(e) => setAlongRaw(e.target.value)}
        />
      </label>
      <label className="cad-field">
        <span>Length (mm)</span>
        <input
          id="false-wall-length"
          type="number"
          min={50}
          step={10}
          value={lengthRaw}
          onChange={(e) => setLengthRaw(e.target.value)}
        />
      </label>
      <label className="cad-field">
        <span>Construction</span>
        <select
          id="false-wall-construction"
          value={construction}
          onChange={(e) =>
            setConstruction(e.target.value as FalseWallConstruction)
          }
        >
          {(Object.keys(FALSE_WALL_CONSTRUCTION_LABELS) as FalseWallConstruction[]).map(
            (k) => (
              <option key={k} value={k}>
                {FALSE_WALL_CONSTRUCTION_LABELS[k]}
              </option>
            ),
          )}
        </select>
      </label>
      <label className="cad-field">
        <span>Thickness (mm)</span>
        <input
          id="false-wall-thickness"
          type="number"
          min={20}
          step={5}
          value={thicknessRaw}
          onChange={(e) => setThicknessRaw(e.target.value)}
        />
      </label>
      <label className="cad-field">
        <span>Depth preview (mm)</span>
        <input
          id="false-wall-depth-preview"
          type="number"
          min={0}
          step={5}
          value={depthRaw}
          onChange={(e) => setDepthRaw(e.target.value)}
        />
      </label>
    </DialogShell>
  );
}
