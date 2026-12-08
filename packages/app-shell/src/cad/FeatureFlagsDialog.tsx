import { useEffect, type ReactNode } from "react";
import {
  COVERAGE_HONESTY_SUMMARY,
  ENTITLEMENT_TIER_LABELS,
  FEATURE_FLAG_DEFS,
  LOCAL_ENTITLEMENT_HONESTY,
  useFeatureFlagsStore,
  type EntitlementTier,
  type FeatureFlagId,
} from "./featureFlagsStore.js";
import { BackupVaultDialog } from "./BackupVaultDialog.js";
import { BrandingSettingsDialog } from "./BrandingSettingsDialog.js";
import { SoftEdgesHonestyDialog } from "./SoftEdgesHonestyDialog.js";
import { OrgPrefsSettingsDialog } from "./OrgPrefsDialog.js";
import {
  QUOTE_LOCALE_HONESTY,
  QUOTE_LOCALE_IDS,
  QUOTE_LOCALE_LABELS,
  isQuoteLocaleId,
  missingQuoteLocaleKeys,
  useQuoteLocaleStore,
} from "./printSheets.js";
import { usePerspectiveStore } from "./perspectiveStore.js";

function DialogShell({
  title,
  onClose,
  children,
  footer,
  id,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  id: string;
  wide?: boolean;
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
        className={`cad-dialog${wide ? " cad-entitlement-dialog" : ""}`}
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

function TierMatrixTable({ flags }: { flags: Record<FeatureFlagId, boolean> }) {
  return (
    <div className="cad-entitlement-matrix-wrap" id="entitlement-tier-matrix">
      <table className="cad-entitlement-matrix">
        <thead>
          <tr>
            <th scope="col">Module</th>
            <th scope="col">Starter</th>
            <th scope="col">Premium</th>
            <th scope="col">Ultimate</th>
            <th scope="col">Local</th>
          </tr>
        </thead>
        <tbody>
          {FEATURE_FLAG_DEFS.map((def) => {
            const starter = def.minTier === "starter";
            const premium =
              def.minTier === "starter" || def.minTier === "premium";
            const ultimate = true;
            return (
              <tr key={def.id}>
                <th scope="row">{def.label}</th>
                <td aria-label={starter ? "included" : "not included"}>
                  {starter ? "●" : "·"}
                </td>
                <td aria-label={premium ? "included" : "not included"}>
                  {premium ? "●" : "·"}
                </td>
                <td aria-label={ultimate ? "included" : "not included"}>
                  {ultimate ? "●" : "·"}
                </td>
                <td>
                  <span
                    className={
                      flags[def.id]
                        ? "cad-entitlement-on"
                        : "cad-entitlement-off"
                    }
                  >
                    {flags[def.id] ? "ON" : "OFF"}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="cad-dialog-note">
        Comparison labels mirror Winner Design vs Winner Flex marketing tiers —
        toggles only affect this browser. {LOCAL_ENTITLEMENT_HONESTY}
      </p>
    </div>
  );
}

/**
 * Window / Global settings → Feature flags & entitlement matrix.
 */
export function FeatureFlagsSettingsDialog() {
  const open = useFeatureFlagsStore((s) => s.settingsOpen);
  const close = useFeatureFlagsStore((s) => s.closeSettings);
  const tier = useFeatureFlagsStore((s) => s.tier);
  const flags = useFeatureFlagsStore((s) => s.flags);
  const setTier = useFeatureFlagsStore((s) => s.setTier);
  const setFlag = useFeatureFlagsStore((s) => s.setFlag);
  const setAllFlags = useFeatureFlagsStore((s) => s.setAllFlags);
  const resetToUltimate = useFeatureFlagsStore((s) => s.resetToUltimate);
  const quoteLocale = useQuoteLocaleStore((s) => s.locale);
  const setQuoteLocale = useQuoteLocaleStore((s) => s.setLocale);
  const missingKeys = missingQuoteLocaleKeys(quoteLocale);
  const showToast = usePerspectiveStore((s) => s.showToast);

  if (!open) return null;

  const onTier = (next: Exclude<EntitlementTier, "custom">) => {
    setTier(next);
    showToast(
      `Local tier → ${ENTITLEMENT_TIER_LABELS[next]} (not a Flex license)`,
    );
  };

  return (
    <DialogShell
      id="feature-flags-settings-dialog"
      title="Settings · Feature flags"
      wide
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="feature-flags-reset"
            onClick={() => {
              resetToUltimate();
              showToast("Reset to Ultimate (all local flags on)");
            }}
          >
            Reset Ultimate
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="feature-flags-ok"
            onClick={close}
          >
            OK
          </button>
        </>
      }
    >
      <p className="cad-entitlement-honesty" id="feature-flags-honesty">
        {LOCAL_ENTITLEMENT_HONESTY}
      </p>

      <fieldset className="cad-fieldset" id="feature-flags-quote-locale">
        <legend>Quote / print language</legend>
        <label className="cad-field" htmlFor="settings-quote-locale">
          <span>Locale pack (quote HTML, print sheets, CSV headers)</span>
          <select
            id="settings-quote-locale"
            value={quoteLocale}
            aria-label="Quote / print language"
            onChange={(e) => {
              const v = e.target.value;
              if (isQuoteLocaleId(v)) {
                setQuoteLocale(v);
                showToast(
                  `Quote/print locale → ${QUOTE_LOCALE_LABELS[v]} (static packs)`,
                );
              }
            }}
          >
            {QUOTE_LOCALE_IDS.map((id) => (
              <option key={id} value={id}>
                {QUOTE_LOCALE_LABELS[id]}
              </option>
            ))}
          </select>
        </label>
        <p className="cad-dialog-note" id="settings-quote-locale-honesty">
          {QUOTE_LOCALE_HONESTY}
          {missingKeys.length > 0
            ? ` Active pack (${quoteLocale}) omits ${missingKeys.length} key(s) — English fallback in use.`
            : ""}
        </p>
      </fieldset>

      <fieldset className="cad-fieldset" id="feature-flags-tier">
        <legend>Package tier (local)</legend>
        {(
          [
            ["starter", "Starter"],
            ["premium", "Premium"],
            ["ultimate", "Ultimate"],
          ] as const
        ).map(([id, label]) => (
          <label key={id} className="cad-radio" htmlFor={`tier-${id}`}>
            <input
              id={`tier-${id}`}
              type="radio"
              name="entitlement-tier"
              checked={tier === id}
              onChange={() => onTier(id)}
            />
            {label}
          </label>
        ))}
        <p className="cad-dialog-note">
          Active: <strong>{ENTITLEMENT_TIER_LABELS[tier]}</strong>
          {tier === "custom" ? " — individual toggles diverge from a preset." : ""}
        </p>
      </fieldset>

      <fieldset className="cad-fieldset" id="feature-flags-toggles">
        <legend>Module flags</legend>
        <div className="cad-entitlement-actions">
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="feature-flags-all-on"
            onClick={() => {
              setAllFlags(true);
              showToast("All local feature flags enabled");
            }}
          >
            Enable all
          </button>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="feature-flags-all-off"
            onClick={() => {
              setAllFlags(false);
              showToast("All local feature flags disabled");
            }}
          >
            Disable all
          </button>
        </div>
        <ul className="cad-entitlement-flag-list" id="feature-flags-list">
          {FEATURE_FLAG_DEFS.map((def) => (
            <li key={def.id}>
              <label
                className="cad-entitlement-flag"
                htmlFor={`flag-${def.id}`}
                title={def.description}
              >
                <input
                  id={`flag-${def.id}`}
                  type="checkbox"
                  checked={flags[def.id] !== false}
                  onChange={(e) => {
                    setFlag(def.id, e.target.checked);
                    showToast(
                      e.target.checked
                        ? `${def.label} enabled (local flag)`
                        : `${def.label} disabled — menus gated; not a license revoke`,
                    );
                  }}
                />
                <span className="cad-entitlement-flag-text">
                  <span className="cad-entitlement-flag-label">
                    {def.label}
                  </span>
                  <span className="cad-muted cad-entitlement-flag-desc">
                    {def.description} · min {ENTITLEMENT_TIER_LABELS[def.minTier]}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <TierMatrixTable flags={flags} />
    </DialogShell>
  );
}

/**
 * Help → Feature coverage honesty (audit summary, not fake support chat).
 */
export function HelpCoverageDialog() {
  const open = useFeatureFlagsStore((s) => s.helpCoverageOpen);
  const close = useFeatureFlagsStore((s) => s.closeHelpCoverage);
  const openSettings = useFeatureFlagsStore((s) => s.openSettings);

  if (!open) return null;

  const s = COVERAGE_HONESTY_SUMMARY;

  return (
    <DialogShell
      id="help-coverage-dialog"
      title="Help · Feature coverage"
      wide
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="help-open-flags"
            onClick={() => {
              close();
              openSettings();
            }}
          >
            Feature flags…
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="help-coverage-ok"
            onClick={close}
          >
            OK
          </button>
        </>
      }
    >
      <p className="cad-entitlement-honesty" id="help-coverage-honesty">
        {LOCAL_ENTITLEMENT_HONESTY} No live support chat — coverage is documented
        locally from the audit.
      </p>

      <section className="cad-coverage-summary" id="help-coverage-summary">
        <h3>{s.title}</h3>
        <p className="cad-muted">
          Source: <code>{s.auditPath}</code> · {s.wave}
        </p>
        <dl className="cad-coverage-metrics">
          <div>
            <dt>Master rows</dt>
            <dd>{s.masterRows}</dd>
          </div>
          <div>
            <dt>Meaningful</dt>
            <dd>~{s.meaningfulPct}%</dd>
          </div>
          <div>
            <dt>Weighted</dt>
            <dd>~{s.weightedPct}%</dd>
          </div>
          <div>
            <dt>Still stub/missing</dt>
            <dd>~{s.remainingPct}%</dd>
          </div>
        </dl>
        <ul className="cad-coverage-bullets">
          {s.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </section>
    </DialogShell>
  );
}

/** Mount entitlement + org prefs + branding dialogs from CadShell. */
export function EntitlementDialogs() {
  return (
    <>
      <FeatureFlagsSettingsDialog />
      <HelpCoverageDialog />
      <OrgPrefsSettingsDialog />
      <BrandingSettingsDialog />
      <BackupVaultDialog />
      <SoftEdgesHonestyDialog />
    </>
  );
}
