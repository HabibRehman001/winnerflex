/**
 * Design → Export → CNC nest preview dialog.
 * Honesty: visual board pack only — not full CAM.
 */

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { create } from "zustand";
import {
  CNC_NEST_HONESTY,
  DEFAULT_NEST_KERF_MM,
  DEFAULT_NEST_SHEET_HEIGHT_MM,
  DEFAULT_NEST_SHEET_WIDTH_MM,
  exportCncNestCsv,
  exportCncNestSvg,
  nestSceneCutList,
  nestSheetToSvg,
  nestUtilizationPct,
  type NestOptions,
  type NestResult,
} from "./cncNesting.js";
import { exportCncCsv } from "./exportCad.js";
import { denyUnlessFeature, isFeatureEnabled } from "./featureFlagsStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { useCadScene } from "./sceneStore.js";

type CncNestUiState = {
  open: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useCncNestStore = create<CncNestUiState>((set) => ({
  open: false,
  openDialog: () => set({ open: true }),
  closeDialog: () => set({ open: false }),
}));

/** Open nest dialog if the CNC feature flag allows it. */
export function openCncNestDialog(): boolean {
  const denied = denyUnlessFeature("cnc");
  if (denied) {
    usePerspectiveStore.getState().showToast(denied);
    return false;
  }
  useCncNestStore.getState().openDialog();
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
        className="cad-dialog cad-dialog-cnc-nest"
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

function parseMm(raw: string, fallback: number, opts?: { allowZero?: boolean }): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (opts?.allowZero) return n >= 0 ? n : fallback;
  return n > 0 ? n : fallback;
}

export function CncNestDialog() {
  const open = useCncNestStore((s) => s.open);
  const close = useCncNestStore((s) => s.closeDialog);
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);

  const [sheetW, setSheetW] = useState(String(DEFAULT_NEST_SHEET_WIDTH_MM));
  const [sheetH, setSheetH] = useState(String(DEFAULT_NEST_SHEET_HEIGHT_MM));
  const [kerf, setKerf] = useState(String(DEFAULT_NEST_KERF_MM));
  const [allowRotate, setAllowRotate] = useState(true);
  const [activeSheet, setActiveSheet] = useState(0);

  const options: NestOptions = useMemo(
    () => ({
      sheetWidthMm: parseMm(sheetW, DEFAULT_NEST_SHEET_WIDTH_MM),
      sheetHeightMm: parseMm(sheetH, DEFAULT_NEST_SHEET_HEIGHT_MM),
      kerfMm: parseMm(kerf, DEFAULT_NEST_KERF_MM, { allowZero: true }),
      allowRotate,
    }),
    [sheetW, sheetH, kerf, allowRotate],
  );

  const result: NestResult = useMemo(
    () => nestSceneCutList(scene, options),
    [scene, options],
  );

  useEffect(() => {
    setActiveSheet((i) =>
      result.sheets.length === 0
        ? 0
        : Math.min(i, Math.max(0, result.sheets.length - 1)),
    );
  }, [result.sheets.length]);

  if (!open) return null;

  const cncOn = isFeatureEnabled("cnc");
  const sheet = result.sheets[activeSheet];
  const previewSvg = sheet
    ? nestSheetToSvg(sheet, {
        title: `Sheet ${sheet.index + 1} / ${result.sheets.length}`,
      }).replace(/^<\?xml[^>]*>\s*/u, "")
    : null;
  const util = nestUtilizationPct(result);

  const gatedRun = (run: () => void) => {
    const denied = denyUnlessFeature("cnc");
    if (denied) {
      showToast(denied);
      return;
    }
    run();
  };

  return (
    <DialogShell
      id="cnc-nest-dialog"
      title="CNC nest preview"
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="cnc-nest-export-cutlist"
            disabled={!cncOn}
            onClick={() =>
              gatedRun(() => {
                exportCncCsv(scene);
                showToast("CNC cut list CSV downloaded");
              })
            }
          >
            Cut-list CSV
          </button>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="cnc-nest-export-csv"
            disabled={!cncOn}
            onClick={() =>
              gatedRun(() => {
                const name = exportCncNestCsv(scene, options);
                showToast(`Nest CSV downloaded (${name})`);
              })
            }
          >
            Nest CSV
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="cnc-nest-export-svg"
            disabled={!cncOn}
            onClick={() =>
              gatedRun(() => {
                const name = exportCncNestSvg(scene, options);
                showToast(`Nest SVG downloaded (${name})`);
              })
            }
          >
            Nest SVG
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="cnc-nest-close"
            onClick={close}
          >
            Close
          </button>
        </>
      }
    >
      <p className="cad-dialog-note" id="cnc-nest-honesty">
        {CNC_NEST_HONESTY}
      </p>

      <fieldset className="cad-fieldset" id="cnc-nest-stock">
        <legend>Stock board (mm)</legend>
        <div className="cnc-nest-fields">
          <label className="cad-field" htmlFor="cnc-nest-sheet-w">
            Width
            <input
              id="cnc-nest-sheet-w"
              type="number"
              min={1}
              step={1}
              value={sheetW}
              onChange={(e) => setSheetW(e.target.value)}
            />
          </label>
          <label className="cad-field" htmlFor="cnc-nest-sheet-h">
            Height
            <input
              id="cnc-nest-sheet-h"
              type="number"
              min={1}
              step={1}
              value={sheetH}
              onChange={(e) => setSheetH(e.target.value)}
            />
          </label>
          <label className="cad-field" htmlFor="cnc-nest-kerf">
            Kerf / gap
            <input
              id="cnc-nest-kerf"
              type="number"
              min={0}
              step={1}
              value={kerf}
              onChange={(e) => setKerf(e.target.value)}
            />
          </label>
          <label className="cad-radio" htmlFor="cnc-nest-rotate">
            <input
              id="cnc-nest-rotate"
              type="checkbox"
              checked={allowRotate}
              onChange={(e) => setAllowRotate(e.target.checked)}
            />
            Allow 90° rotate
          </label>
        </div>
      </fieldset>

      <div className="cnc-nest-summary" id="cnc-nest-summary">
        <span>
          Pieces <strong>{result.pieceCount}</strong>
        </span>
        <span>
          Sheets <strong>{result.sheets.length}</strong>
        </span>
        <span>
          Util ~<strong>{util}%</strong>
        </span>
        <span>
          Unplaced <strong>{result.unplaced.length}</strong>
        </span>
      </div>

      {result.sheets.length > 1 ? (
        <div className="cnc-nest-sheet-nav" id="cnc-nest-sheet-nav">
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="cnc-nest-sheet-prev"
            disabled={activeSheet <= 0}
            onClick={() => setActiveSheet((i) => Math.max(0, i - 1))}
          >
            ← Prev
          </button>
          <span id="cnc-nest-sheet-label">
            Board {activeSheet + 1} / {result.sheets.length}
          </span>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="cnc-nest-sheet-next"
            disabled={activeSheet >= result.sheets.length - 1}
            onClick={() =>
              setActiveSheet((i) =>
                Math.min(result.sheets.length - 1, i + 1),
              )
            }
          >
            Next →
          </button>
        </div>
      ) : null}

      <div className="cnc-nest-preview-wrap" id="cnc-nest-preview">
        {previewSvg ? (
          <div
            className="cnc-nest-preview"
            dangerouslySetInnerHTML={{ __html: previewSvg }}
          />
        ) : (
          <p className="cad-dialog-note" id="cnc-nest-empty">
            No cabinet/island panels to nest. Place cabinets, then reopen.
          </p>
        )}
      </div>

      {result.unplaced.length > 0 ? (
        <p className="cad-dialog-note" id="cnc-nest-unplaced">
          {result.unplaced.length} piece(s) larger than the stock board were
          left unplaced — increase sheet size or split panels.
        </p>
      ) : null}

      {!cncOn ? (
        <p className="cad-dialog-note" id="cnc-nest-flag-off">
          CNC feature flag is off — enable under Window → Settings → Feature
          flags.
        </p>
      ) : null}
    </DialogShell>
  );
}
