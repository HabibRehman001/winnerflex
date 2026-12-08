/**
 * Wave 11 · Lane 9 — bulk article / SKU replace dialog.
 * Design menu + Cursor panel. Does not touch place/assoc dialog flow.
 */

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { create } from "zustand";
import {
  ensureCatalogAccessStarted,
  listBrowserArticles,
  resolveBrowserArticle,
  searchBrowserArticles,
} from "./catalogAccessStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  bulkReplaceArticles,
  bulkReplaceToastMessage,
  listSceneArticleSkuCounts,
  resolveBulkReplaceTargets,
  useCadScene,
  type BulkArticleReplaceOptions,
  type BulkArticleReplaceScope,
} from "./sceneStore.js";

type BulkReplaceUiState = {
  open: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useBulkArticleReplaceStore = create<BulkReplaceUiState>((set) => ({
  open: false,
  openDialog: () => set({ open: true }),
  closeDialog: () => set({ open: false }),
}));

export function openBulkArticleReplaceDialog(): boolean {
  ensureCatalogAccessStarted();
  useBulkArticleReplaceStore.getState().openDialog();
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
        className="cad-dialog cad-dialog-bulk-replace"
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

export function BulkArticleReplaceDialog() {
  const open = useBulkArticleReplaceStore((s) => s.open);
  const close = useBulkArticleReplaceStore((s) => s.closeDialog);
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);

  const [scopeMode, setScopeMode] = useState<"selection" | "sku">("selection");
  const [fromSku, setFromSku] = useState("");
  const [toCode, setToCode] = useState("");
  const [query, setQuery] = useState("");
  const [keepDimensions, setKeepDimensions] = useState(true);
  const [keepHandles, setKeepHandles] = useState(true);
  const [keepAssociations, setKeepAssociations] = useState(true);
  const [keepFinish, setKeepFinish] = useState(true);

  const skuCounts = useMemo(
    () => listSceneArticleSkuCounts(),
    [scene.objects],
  );

  useEffect(() => {
    if (!open) return;
    ensureCatalogAccessStarted();
    const sel = resolveBulkReplaceTargets({ mode: "selection" });
    if (sel.length > 0) {
      setScopeMode("selection");
      const codes = [
        ...new Set(sel.map((o) => o.sku).filter((c): c is string => !!c)),
      ];
      if (codes.length === 1) setFromSku(codes[0]!);
    } else if (skuCounts.length) {
      setScopeMode("sku");
      setFromSku((prev) => prev || skuCounts[0]!.sku);
    }
  }, [open, skuCounts]);

  const scope: BulkArticleReplaceScope =
    scopeMode === "sku"
      ? { mode: "sku", fromSku }
      : { mode: "selection" };

  const targets = useMemo(() => {
    void scene.objects;
    void scene.selectedId;
    void scene.selectedIds;
    return resolveBulkReplaceTargets(scope);
  }, [scope, scene.objects, scene.selectedId, scene.selectedIds]);

  const catalogHits = useMemo(() => {
    const q = query.trim();
    const rows = q
      ? searchBrowserArticles({ textQuery: q })
      : listBrowserArticles().slice(0, 80);
    return rows.slice(0, 80);
  }, [query, open]);

  const targetArticle = toCode.trim()
    ? resolveBrowserArticle(toCode.trim())
    : null;

  if (!open) return null;

  const opts: BulkArticleReplaceOptions = {
    keepDimensions,
    keepHandles,
    keepAssociations,
    keepFinish,
  };

  const onApply = () => {
    if (!targetArticle) {
      showToast("Pick a replacement catalog SKU");
      return;
    }
    if (!targets.length) {
      showToast("No cabinets selected / matching code");
      return;
    }
    const result = bulkReplaceArticles(targetArticle, scope, opts);
    showToast(bulkReplaceToastMessage(result, targetArticle.code));
    if (result.count > 0) close();
  };

  return (
    <DialogShell
      id="bulk-article-replace-dialog"
      title="Bulk article replace"
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="bulk-replace-cancel"
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="bulk-replace-apply"
            disabled={!targetArticle || targets.length === 0}
            onClick={onApply}
          >
            Replace {targets.length || 0}
          </button>
        </>
      }
    >
      <p className="cad-dialog-note" id="bulk-replace-honesty">
        Local SKU swap — keeps pose; optional dims / handles / associations.
        Does not reopen the place/associated-products dialog.
      </p>

      <fieldset className="bulk-replace-fieldset" id="bulk-replace-scope">
        <legend>Targets</legend>
        <label className="bulk-replace-radio">
          <input
            type="radio"
            name="bulk-replace-scope-mode"
            id="bulk-replace-scope-selection"
            checked={scopeMode === "selection"}
            onChange={() => setScopeMode("selection")}
          />
          Multi-selection ({resolveBulkReplaceTargets({ mode: "selection" }).length})
        </label>
        <label className="bulk-replace-radio">
          <input
            type="radio"
            name="bulk-replace-scope-mode"
            id="bulk-replace-scope-sku"
            checked={scopeMode === "sku"}
            onChange={() => setScopeMode("sku")}
          />
          Filter by existing code
        </label>
        {scopeMode === "sku" ? (
          <label className="bulk-replace-field" htmlFor="bulk-replace-from-sku">
            From SKU
            <select
              id="bulk-replace-from-sku"
              value={fromSku}
              onChange={(e) => setFromSku(e.target.value)}
            >
              <option value="">— pick code —</option>
              {skuCounts.map((row) => (
                <option key={row.sku} value={row.sku}>
                  {row.sku} ({row.count})
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p className="cad-muted" id="bulk-replace-target-count">
          Will touch {targets.length} object{targets.length === 1 ? "" : "s"}
          {targets.length
            ? `: ${targets
                .slice(0, 6)
                .map((t) => t.sku ?? t.id)
                .join(", ")}${targets.length > 6 ? "…" : ""}`
            : ""}
        </p>
      </fieldset>

      <fieldset className="bulk-replace-fieldset" id="bulk-replace-options">
        <legend>Keep</legend>
        <label className="bulk-replace-check">
          <input
            type="checkbox"
            id="bulk-replace-keep-dims"
            checked={keepDimensions}
            onChange={(e) => setKeepDimensions(e.target.checked)}
          />
          Dimensions (W/D/H)
        </label>
        <label className="bulk-replace-check">
          <input
            type="checkbox"
            id="bulk-replace-keep-handles"
            checked={keepHandles}
            onChange={(e) => setKeepHandles(e.target.checked)}
          />
          Handles / door fronts
        </label>
        <label className="bulk-replace-check">
          <input
            type="checkbox"
            id="bulk-replace-keep-assoc"
            checked={keepAssociations}
            onChange={(e) => setKeepAssociations(e.target.checked)}
          />
          Associated products
        </label>
        <label className="bulk-replace-check">
          <input
            type="checkbox"
            id="bulk-replace-keep-finish"
            checked={keepFinish}
            onChange={(e) => setKeepFinish(e.target.checked)}
          />
          Finish / veneer / colour
        </label>
      </fieldset>

      <fieldset className="bulk-replace-fieldset" id="bulk-replace-to">
        <legend>Replace with</legend>
        <label className="bulk-replace-field" htmlFor="bulk-replace-search">
          Search catalog
          <input
            id="bulk-replace-search"
            type="search"
            value={query}
            placeholder="Code or description…"
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="bulk-replace-field" htmlFor="bulk-replace-to-code">
          To SKU
          <input
            id="bulk-replace-to-code"
            type="text"
            value={toCode}
            list="bulk-replace-sku-suggestions"
            placeholder="e.g. BU600"
            onChange={(e) => setToCode(e.target.value.toUpperCase())}
            autoComplete="off"
          />
          <datalist id="bulk-replace-sku-suggestions">
            {catalogHits.map((a) => (
              <option key={a.code} value={a.code}>
                {a.description}
              </option>
            ))}
          </datalist>
        </label>
        <div className="bulk-replace-hits" id="bulk-replace-hits">
          {catalogHits.slice(0, 12).map((a) => (
            <button
              key={a.code}
              type="button"
              className={
                toCode === a.code
                  ? "bulk-replace-hit active"
                  : "bulk-replace-hit"
              }
              id={`bulk-replace-hit-${a.code}`}
              title={`${a.width}×${a.height}×${a.depth} mm`}
              onClick={() => setToCode(a.code)}
            >
              <strong>{a.code}</strong>
              <span>{a.description}</span>
            </button>
          ))}
        </div>
        {toCode.trim() && !targetArticle ? (
          <p className="cad-muted" id="bulk-replace-unknown">
            Unknown catalog code “{toCode.trim()}”
          </p>
        ) : null}
        {targetArticle ? (
          <p className="cad-muted" id="bulk-replace-resolved">
            {targetArticle.code} · {targetArticle.width}×{targetArticle.height}×
            {targetArticle.depth} mm · {targetArticle.description}
          </p>
        ) : null}
      </fieldset>
    </DialogShell>
  );
}
