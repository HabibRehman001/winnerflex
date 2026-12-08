/**
 * Wave 12 · Lane 4 — brief undo/redo toast HUD.
 * Shows the history action description after Undo / Redo (menu, toolbar, or
 * Ctrl+Z / Ctrl+Y). Separate from PerspectiveToast so selectors stay stable.
 */

import { useEffect } from "react";
import {
  clearHistoryToast,
  useHistoryToast,
} from "./sceneStore.js";

const TOAST_MS = 1800;

export function HistoryToast() {
  const toast = useHistoryToast();

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => clearHistoryToast(), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);

  if (!toast) return null;

  return (
    <div
      className={`cad-history-toast cad-history-toast-${toast.kind}`}
      id="cad-history-toast"
      data-testid="cad-history-toast"
      data-history-kind={toast.kind}
      role="status"
      aria-live="polite"
    >
      <span className="cad-history-toast-kind" id="cad-history-toast-kind">
        {toast.kind === "undo" ? "Undo" : "Redo"}
      </span>
      <span className="cad-history-toast-sep" aria-hidden="true">
        ·
      </span>
      <span className="cad-history-toast-action" id="cad-history-toast-action">
        {toast.action}
      </span>
    </div>
  );
}

export default HistoryToast;
