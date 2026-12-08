import { useEffect, useRef, type ReactNode } from "react";
import { OFFER_CURRENCY_CODES } from "./quoteModel.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  exportOrgPrefsPayload,
  LOCAL_ORG_PREFS_HONESTY,
  parseOrgPrefsImport,
  useShellModulesStore,
} from "./shellModulesStore.js";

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
        className="cad-dialog cad-entitlement-dialog"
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

/**
 * Settings · Shop / org prefs — single-shop localStorage labels.
 * Not Flex multi-tenant team admin.
 */
export function OrgPrefsSettingsDialog() {
  const open = useShellModulesStore((s) => s.orgPrefsOpen);
  const close = useShellModulesStore((s) => s.closeOrgPrefs);
  const prefs = useShellModulesStore((s) => s.orgPrefs);
  const setOrgPrefs = useShellModulesStore((s) => s.setOrgPrefs);
  const resetOrgPrefs = useShellModulesStore((s) => s.resetOrgPrefs);
  const replaceOrgPrefs = useShellModulesStore((s) => s.replaceOrgPrefs);
  const addOrgSalesperson = useShellModulesStore((s) => s.addOrgSalesperson);
  const updateOrgSalesperson = useShellModulesStore(
    (s) => s.updateOrgSalesperson,
  );
  const removeOrgSalesperson = useShellModulesStore(
    (s) => s.removeOrgSalesperson,
  );
  const applyOrgDefaultsToOffer = useShellModulesStore(
    (s) => s.applyOrgDefaultsToOffer,
  );
  const showToast = usePerspectiveStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const onExport = () => {
    const payload = exportOrgPrefsPayload(prefs);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `studiocad-org-prefs-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Org prefs JSON exported (hand-share — not Flex Cloud)");
  };

  const onImportFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const next = parseOrgPrefsImport(parsed);
      if (!next) {
        showToast("Import failed — not a StudioCAD org prefs JSON");
        return;
      }
      replaceOrgPrefs(next);
      showToast("Org prefs imported into localStorage");
    } catch {
      showToast("Import failed — invalid JSON");
    }
  };

  return (
    <DialogShell
      id="org-prefs-settings-dialog"
      title="Settings · Shop / org prefs"
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="org-prefs-reset"
            onClick={() => {
              if (
                window.confirm(
                  "Reset local shop prefs (name, shop code, salespeople, defaults)?",
                )
              ) {
                resetOrgPrefs();
                showToast("Org prefs reset");
              }
            }}
          >
            Reset
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="org-prefs-ok"
            onClick={close}
          >
            OK
          </button>
        </>
      }
    >
      <p className="cad-entitlement-honesty" id="org-prefs-honesty">
        {LOCAL_ORG_PREFS_HONESTY}
      </p>

      <fieldset className="cad-fieldset" id="org-prefs-identity">
        <legend>Shop identity</legend>
        <div className="shell-mod-grid-2">
          <label className="cad-field" htmlFor="org-prefs-name">
            <span>Organisation / shop name</span>
            <input
              id="org-prefs-name"
              type="text"
              value={prefs.orgName}
              placeholder="Acme Kitchens"
              onChange={(e) => setOrgPrefs({ orgName: e.target.value })}
            />
          </label>
          <label className="cad-field" htmlFor="org-prefs-shop-code">
            <span>Shop code</span>
            <input
              id="org-prefs-shop-code"
              type="text"
              value={prefs.shopCode}
              placeholder="SHOP-01"
              onChange={(e) => setOrgPrefs({ shopCode: e.target.value })}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="cad-fieldset" id="org-prefs-defaults">
        <legend>Offer defaults</legend>
        <div className="shell-mod-grid-2">
          <label className="cad-field" htmlFor="org-prefs-tax">
            <span>Default tax %</span>
            <input
              id="org-prefs-tax"
              type="number"
              min={0}
              step={0.1}
              value={prefs.defaultTaxPct}
              onChange={(e) =>
                setOrgPrefs({
                  defaultTaxPct: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
          </label>
          <label className="cad-field" htmlFor="org-prefs-currency">
            <span>Default currency</span>
            <select
              id="org-prefs-currency"
              value={prefs.defaultCurrencyCode}
              onChange={(e) =>
                setOrgPrefs({
                  defaultCurrencyCode: e.target.value.toUpperCase(),
                })
              }
            >
              {OFFER_CURRENCY_CODES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="shell-mod-actions">
          <button
            type="button"
            id="btn-org-apply-offer-defaults"
            className="cad-dialog-btn ghost"
            onClick={() => {
              applyOrgDefaultsToOffer();
              showToast("Applied org tax / currency / salesperson to offer");
            }}
          >
            Apply defaults to open offer
          </button>
        </div>
      </fieldset>

      <fieldset className="cad-fieldset" id="org-prefs-salespeople">
        <legend>Salespeople (labels)</legend>
        <label className="cad-field" htmlFor="org-prefs-default-sp">
          <span>Default salesperson</span>
          <select
            id="org-prefs-default-sp"
            value={prefs.defaultSalespersonId ?? ""}
            onChange={(e) =>
              setOrgPrefs({
                defaultSalespersonId: e.target.value || null,
              })
            }
          >
            <option value="">— none —</option>
            {prefs.salespeople.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name} ({sp.id})
              </option>
            ))}
          </select>
        </label>
        <ul className="shell-mod-list" id="org-prefs-sp-list">
          {prefs.salespeople.length === 0 ? (
            <li className="cad-muted">No salespeople yet.</li>
          ) : (
            prefs.salespeople.map((sp) => (
              <li key={sp.id} id={`org-prefs-sp-${sp.id}`}>
                <div className="shell-mod-row">
                  <label className="cad-field" htmlFor={`org-sp-name-${sp.id}`}>
                    <span>Name</span>
                    <input
                      id={`org-sp-name-${sp.id}`}
                      type="text"
                      value={sp.name}
                      onChange={(e) =>
                        updateOrgSalesperson(sp.id, e.target.value)
                      }
                    />
                  </label>
                  <span className="cad-muted" id={`org-sp-id-${sp.id}`}>
                    {sp.id}
                  </span>
                  <button
                    type="button"
                    id={`btn-org-sp-remove-${sp.id}`}
                    className="cad-dialog-btn ghost"
                    onClick={() => removeOrgSalesperson(sp.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
        <button
          type="button"
          id="btn-org-sp-add"
          className="cad-dialog-btn"
          onClick={() => {
            const id = addOrgSalesperson("New salesperson");
            showToast(`Added salesperson ${id}`);
          }}
        >
          Add salesperson
        </button>
      </fieldset>

      <fieldset className="cad-fieldset" id="org-prefs-share">
        <legend>Hand-share (JSON)</legend>
        <p className="cad-muted">
          Export / import for another machine. Local file only — no cloud sync.
        </p>
        <div className="shell-mod-actions">
          <button
            type="button"
            id="btn-org-prefs-export"
            className="cad-dialog-btn ghost"
            onClick={onExport}
          >
            Export JSON
          </button>
          <button
            type="button"
            id="btn-org-prefs-import"
            className="cad-dialog-btn ghost"
            onClick={() => fileRef.current?.click()}
          >
            Import JSON…
          </button>
          <input
            ref={fileRef}
            id="org-prefs-import-file"
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              void onImportFile(file);
              e.target.value = "";
            }}
          />
        </div>
      </fieldset>
    </DialogShell>
  );
}
