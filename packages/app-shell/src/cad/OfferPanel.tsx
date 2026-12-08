import { useMemo, useState } from "react";
import {
  ProjectAttachmentsSection,
  type QuoteEmailExtras,
} from "./ProjectAttachments.js";
import {
  buildQuoteLinesFromScene,
  capturePricingOfferSnapshot,
  computeQuoteTotals,
  exportCombinedQuoteCsv,
  formatOfferMoney,
  OFFER_CURRENCY_CODES,
  QUOTE_BOM_EXPLODE_HONESTY,
  QUOTE_VERSION_HONESTY,
  printCombinedQuote,
  resolvePaymentPlan,
  type CombinedQuoteMode,
  type AlternativeQuoteSource,
  type QuoteVersionTrigger,
} from "./quoteModel.js";
import {
  listAlternativeQuoteSources,
  useProjectStatus,
} from "./projectStore.js";
import {
  QUOTE_LOCALE_HONESTY,
  QUOTE_LOCALE_IDS,
  QUOTE_LOCALE_LABELS,
  getQuotePrintStrings,
  isQuoteLocaleId,
  useQuoteLocaleStore,
} from "./printSheets.js";
import { useCadScene } from "./sceneStore.js";
import {
  formatOrgStampMeta,
  resolveSalespersonName,
  useShellModulesStore,
  type OfferStatus,
} from "./shellModulesStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";

const STATUS_OPTIONS: OfferStatus[] = ["draft", "sent", "accepted"];

/**
 * Offer module — customer fields, pricing Offer (discount / margin / currency /
 * validity / line notes), quote snapshot, PDF-ish print view, and combined
 * multi-alternative quotation export.
 */
export function OfferPanel() {
  const scene = useCadScene();
  const project = useProjectStatus();
  const offer = useShellModulesStore((s) => s.offer);
  const setOfferCustomer = useShellModulesStore((s) => s.setOfferCustomer);
  const setOfferStatus = useShellModulesStore((s) => s.setOfferStatus);
  const setOfferNotes = useShellModulesStore((s) => s.setOfferNotes);
  const setOfferTaxPct = useShellModulesStore((s) => s.setOfferTaxPct);
  const setOfferTotalDiscount = useShellModulesStore(
    (s) => s.setOfferTotalDiscount,
  );
  const setOfferCustomerDiscount = useShellModulesStore(
    (s) => s.setOfferCustomerDiscount,
  );
  const setOfferCurrencyCode = useShellModulesStore(
    (s) => s.setOfferCurrencyCode,
  );
  const setOfferValidUntil = useShellModulesStore((s) => s.setOfferValidUntil);
  const setOfferDepositPct = useShellModulesStore((s) => s.setOfferDepositPct);
  const setOfferDepositAmount = useShellModulesStore(
    (s) => s.setOfferDepositAmount,
  );
  const setOfferPaymentSchedule = useShellModulesStore(
    (s) => s.setOfferPaymentSchedule,
  );
  const setOfferLineDiscountPct = useShellModulesStore(
    (s) => s.setOfferLineDiscountPct,
  );
  const setOfferLineNotes = useShellModulesStore((s) => s.setOfferLineNotes);
  const setOfferExplodeBomFittings = useShellModulesStore(
    (s) => s.setOfferExplodeBomFittings,
  );
  const setOfferExplodeBomCoverings = useShellModulesStore(
    (s) => s.setOfferExplodeBomCoverings,
  );
  const syncOfferSnapshot = useShellModulesStore((s) => s.syncOfferSnapshot);
  const restoreOfferVersionAsDraft = useShellModulesStore(
    (s) => s.restoreOfferVersionAsDraft,
  );
  const getOfferPricingState = useShellModulesStore(
    (s) => s.getOfferPricingState,
  );
  const createOrderFromOffer = useShellModulesStore(
    (s) => s.createOrderFromOffer,
  );
  const openShellModule = useShellModulesStore((s) => s.open);
  const orgPrefs = useShellModulesStore((s) => s.orgPrefs);
  const setOfferSalespersonId = useShellModulesStore(
    (s) => s.setOfferSalespersonId,
  );
  const applyOrgDefaultsToOffer = useShellModulesStore(
    (s) => s.applyOrgDefaultsToOffer,
  );
  const openOrgPrefs = useShellModulesStore((s) => s.openOrgPrefs);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const orgStamp = formatOrgStampMeta(orgPrefs, offer.salespersonId);
  const salespersonLabel = resolveSalespersonName(
    orgPrefs,
    offer.salespersonId,
  );
  const quoteLocale = useQuoteLocaleStore((s) => s.locale);
  const setQuoteLocale = useQuoteLocaleStore((s) => s.setLocale);
  const L = useMemo(() => getQuotePrintStrings(quoteLocale), [quoteLocale]);
  const [printMode, setPrintMode] = useState(false);
  const [combinedMode, setCombinedMode] =
    useState<CombinedQuoteMode>("sum");
  const [combinedAltIds, setCombinedAltIds] = useState<Set<string>>(() => new Set());

  const pricing = useMemo(
    () => ({
      taxPct: offer.taxPct,
      totalDiscount: offer.totalDiscount,
      customerDiscount: offer.customerDiscount,
      currencyCode: offer.currencyCode,
      validUntil: offer.validUntil,
      lineDiscountPct: offer.lineDiscountPct,
      lineNotes: offer.lineNotes,
      reminderNotes: offer.reminderNotes,
      followUpDate: offer.followUpDate,
      dismissedReminderIds: offer.dismissedReminderIds,
      globalOffsetPct: offer.globalOffsetPct,
      globalOffsetFixed: offer.globalOffsetFixed,
      lineOffsetPct: offer.lineOffsetPct,
      lineOffsetFixed: offer.lineOffsetFixed,
      priceBookOverrides: offer.priceBookOverrides ?? {},
      explodeBomFittings: offer.explodeBomFittings === true,
      explodeBomCoverings: offer.explodeBomCoverings === true,
    }),
    [
      offer.taxPct,
      offer.totalDiscount,
      offer.customerDiscount,
      offer.currencyCode,
      offer.validUntil,
      offer.lineDiscountPct,
      offer.lineNotes,
      offer.reminderNotes,
      offer.followUpDate,
      offer.dismissedReminderIds,
      offer.globalOffsetPct,
      offer.globalOffsetFixed,
      offer.lineOffsetPct,
      offer.lineOffsetFixed,
      offer.priceBookOverrides,
      offer.explodeBomFittings,
      offer.explodeBomCoverings,
    ],
  );

  const liveTotals = useMemo(() => {
    const lines = buildQuoteLinesFromScene(
      scene.objects,
      pricing,
      scene.wallFeatures ?? [],
    );
    return computeQuoteTotals(lines, pricing.taxPct, pricing);
  }, [scene.objects, scene.wallFeatures, pricing]);

  const displayLines =
    offer.snapshotLines.length > 0 ? offer.snapshotLines : liveTotals.lines;
  const displaySubtotal =
    offer.snapshotAt != null ? offer.snapshotSubtotal : liveTotals.subtotal;
  const displayTax =
    offer.snapshotAt != null ? offer.snapshotTaxAmount : liveTotals.taxAmount;
  const displayGrand =
    offer.snapshotAt != null ? offer.snapshotGrandTotal : liveTotals.grandTotal;
  const displayTaxPct =
    offer.snapshotAt != null ? offer.snapshotTaxPct : liveTotals.taxPct;
  const displayDiscount =
    offer.snapshotAt != null
      ? (offer.pricingSnapshot?.totalDiscount ?? offer.totalDiscount)
      : liveTotals.totalDiscount;
  const displayMarginPct =
    offer.snapshotAt != null
      ? offer.snapshotMarginPercent
      : liveTotals.marginPercent;
  const displayMarginAmt =
    offer.snapshotAt != null
      ? offer.snapshotMarginAmount
      : liveTotals.marginAmount;
  const money = (n: number) => formatOfferMoney(n, offer.currencyCode);

  const captureSnapshot = (historyTrigger: QuoteVersionTrigger) => {
    const state = getOfferPricingState();
    const history = offer.versionHistory ?? [];
    const lines = buildQuoteLinesFromScene(
      scene.objects,
      state,
      scene.wallFeatures ?? [],
    );
    const totals = computeQuoteTotals(lines, state.taxPct, state);
    const pricingSnapshot = capturePricingOfferSnapshot(scene.objects, state, {
      versionHistory: history,
    });
    syncOfferSnapshot(
      {
        lines: totals.lines,
        subtotal: totals.subtotal,
        taxPct: totals.taxPct,
        taxAmount: totals.taxAmount,
        grandTotal: totals.grandTotal,
        totalDiscount: totals.totalDiscount,
        marginPercent: totals.marginPercent,
        marginAmount: totals.marginAmount,
        currencyCode: totals.currencyCode,
        pricingSnapshot,
      },
      { historyTrigger },
    );
  };

  const onCaptureSnapshot = () => {
    captureSnapshot("manual");
    showToast("Quote snapshot captured · version saved");
  };

  const onOfferStatusChange = (next: OfferStatus) => {
    if (next === "sent" || next === "accepted") {
      captureSnapshot(next === "sent" ? "send" : "accept");
    }
    setOfferStatus(next);
  };

  const onPrint = () => {
    setPrintMode(true);
    window.setTimeout(() => {
      window.print();
      setPrintMode(false);
    }, 50);
  };

  const altSlots = project.alternatives.length
    ? project.alternatives
    : [{ id: "active", name: "Design 1", dirty: false, active: true }];

  const toggleCombinedAlt = (id: string) => {
    setCombinedAltIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resolveCombinedSources = (): AlternativeQuoteSource[] => {
    const pricing = getOfferPricingState();
    const slots = listAlternativeQuoteSources();
    const wanted =
      combinedAltIds.size > 0
        ? slots.filter((s) => combinedAltIds.has(s.id))
        : slots.filter((s) => s.active);
    // Always include active if selection empty and somehow no active flag.
    const picked = wanted.length > 0 ? wanted : slots.slice(0, 1);
    return picked.map((slot) => {
      const lines = buildQuoteLinesFromScene(slot.objects, pricing);
      const totals = computeQuoteTotals(lines, pricing.taxPct, pricing);
      return {
        id: slot.id,
        name: slot.name,
        lines: totals.lines,
        totals,
      };
    });
  };

  const onExportCombined = () => {
    const sources = resolveCombinedSources();
    if (sources.length === 0) {
      showToast("No design alternatives to combine");
      return;
    }
    const name = exportCombinedQuoteCsv(
      sources,
      combinedMode,
      scene.projectName,
      getOfferPricingState(),
    );
    showToast(`Combined quote CSV: ${name}`);
  };

  const onPrintCombined = () => {
    const sources = resolveCombinedSources();
    if (sources.length === 0) {
      showToast("No design alternatives to combine");
      return;
    }
    printCombinedQuote(
      sources,
      combinedMode,
      scene.projectName,
      getOfferPricingState(),
      quoteLocale,
      {
        orgName: orgPrefs.orgName,
        shopCode: orgPrefs.shopCode,
        salespersonName: salespersonLabel,
        salespersonId: offer.salespersonId,
      },
    );
  };

  return (
    <div
      className={`shell-mod-panel shell-mod-offer${printMode ? " is-print" : ""}`}
      id="shell-module-offer"
      aria-label="Offer module"
    >
      <div
        className="shell-mod-print-only offer-print-sheet"
        id="offer-print-sheet"
        lang={quoteLocale}
      >
        <h1>{L.offerTitle}</h1>
        {orgStamp ? (
          <p className="offer-print-org" id="offer-print-org">
            {orgStamp}
          </p>
        ) : null}
        <p className="offer-print-meta">
          {L.project}: {scene.projectName}
          {offer.snapshotAt
            ? ` · ${L.snapshot} ${new Date(offer.snapshotAt).toLocaleString()}`
            : ""}
          {` · ${offer.currencyCode}`}
          {offer.validUntil ? ` · ${L.validUntil} ${offer.validUntil}` : ""}
          {offer.followUpDate ? ` · ${L.followUp} ${offer.followUpDate}` : ""}
          {salespersonLabel ? ` · Sales: ${salespersonLabel}` : ""}
          {orgPrefs.shopCode.trim()
            ? ` · Shop ${orgPrefs.shopCode.trim()}`
            : ""}
        </p>
        <section>
          <h2>{L.customer}</h2>
          <p>
            <strong>{offer.customer.name || "—"}</strong>
            {offer.customer.company ? ` · ${offer.customer.company}` : ""}
          </p>
          <p>{offer.customer.address || "—"}</p>
          <p>
            {offer.customer.email || "—"} · {offer.customer.phone || "—"}
          </p>
          <p>
            {L.status}: <strong>{offer.status}</strong>
          </p>
        </section>
        <table className="shell-mod-table">
          <thead>
            <tr>
              <th>{L.code}</th>
              <th>{L.description}</th>
              <th>{L.qty}</th>
              <th>{L.discPct}</th>
              <th>{L.unit}</th>
              <th>{L.total}</th>
              <th>{L.notes}</th>
            </tr>
          </thead>
          <tbody>
            {displayLines.length === 0 ? (
              <tr>
                <td colSpan={7}>{L.noQuoteLines}</td>
              </tr>
            ) : (
              displayLines.map((line) => (
                <tr key={line.code}>
                  <td>{line.code}</td>
                  <td>{line.description}</td>
                  <td>{line.qty}</td>
                  <td>{(line.discountPct ?? 0).toFixed(1)}</td>
                  <td>
                    {line.unitPrice != null ? money(line.unitPrice) : "—"}
                  </td>
                  <td>{money(line.lineTotal)}</td>
                  <td>{line.notes || ""}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <dl className="shell-mod-totals">
          <div>
            <dt>{L.subtotal}</dt>
            <dd>{money(displaySubtotal)}</dd>
          </div>
          {displayDiscount > 0 ? (
            <div>
              <dt>{L.discount}</dt>
              <dd>−{money(displayDiscount)}</dd>
            </div>
          ) : null}
          <div>
            <dt>
              {L.tax} ({displayTaxPct.toFixed(1)}%)
            </dt>
            <dd>{money(displayTax)}</dd>
          </div>
          {displayMarginPct != null ? (
            <div>
              <dt>{L.margin}</dt>
              <dd>
                {money(displayMarginAmt ?? 0)} ({displayMarginPct.toFixed(1)}%)
              </dd>
            </div>
          ) : null}
          <div>
            <dt>{L.grandTotal}</dt>
            <dd>{money(displayGrand)}</dd>
          </div>
        </dl>
        {offer.notes ? (
          <p className="offer-print-notes">
            {L.notes}: {offer.notes}
          </p>
        ) : null}
        {offer.reminderNotes || offer.followUpDate ? (
          <p className="offer-print-notes" id="offer-print-reminder">
            {offer.followUpDate ? `${L.followUp}: ${offer.followUpDate}` : ""}
            {offer.followUpDate && offer.reminderNotes ? " — " : ""}
            {offer.reminderNotes || ""}
          </p>
        ) : null}
      </div>

      <div className="shell-mod-screen">
        <header className="shell-mod-head">
          <h3>Offer</h3>
          <p>Customer · discounts · validity · print</p>
        </header>

        <fieldset className="cad-fieldset" id="offer-customer-fields">
          <legend>Customer</legend>
          <div className="shell-mod-grid-2">
            <label className="cad-field" htmlFor="offer-cust-name">
              <span>Name</span>
              <input
                id="offer-cust-name"
                type="text"
                value={offer.customer.name}
                onChange={(e) => setOfferCustomer({ name: e.target.value })}
              />
            </label>
            <label className="cad-field" htmlFor="offer-cust-company">
              <span>Company</span>
              <input
                id="offer-cust-company"
                type="text"
                value={offer.customer.company}
                onChange={(e) => setOfferCustomer({ company: e.target.value })}
              />
            </label>
            <label className="cad-field" htmlFor="offer-cust-email">
              <span>Email</span>
              <input
                id="offer-cust-email"
                type="email"
                value={offer.customer.email}
                onChange={(e) => setOfferCustomer({ email: e.target.value })}
              />
            </label>
            <label className="cad-field" htmlFor="offer-cust-phone">
              <span>Phone</span>
              <input
                id="offer-cust-phone"
                type="tel"
                value={offer.customer.phone}
                onChange={(e) => setOfferCustomer({ phone: e.target.value })}
              />
            </label>
          </div>
          <label className="cad-field" htmlFor="offer-cust-address">
            <span>Address</span>
            <input
              id="offer-cust-address"
              type="text"
              value={offer.customer.address}
              onChange={(e) => setOfferCustomer({ address: e.target.value })}
            />
          </label>
        </fieldset>

        <div className="shell-mod-row">
          <label className="cad-field" htmlFor="offer-status">
            <span>Status</span>
            <select
              id="offer-status"
              value={offer.status}
              onChange={(e) =>
                onOfferStatusChange(e.target.value as OfferStatus)
              }
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="cad-field" htmlFor="offer-salesperson">
            <span>Salesperson</span>
            <select
              id="offer-salesperson"
              value={offer.salespersonId ?? ""}
              onChange={(e) =>
                setOfferSalespersonId(e.target.value || null)
              }
            >
              <option value="">—</option>
              {orgPrefs.salespeople.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </select>
          </label>
          <label className="cad-field" htmlFor="offer-currency">
            <span>Currency</span>
            <select
              id="offer-currency"
              value={offer.currencyCode}
              onChange={(e) => setOfferCurrencyCode(e.target.value)}
            >
              {OFFER_CURRENCY_CODES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="cad-field" htmlFor="offer-quote-locale">
            <span>Quote / print language</span>
            <select
              id="offer-quote-locale"
              value={quoteLocale}
              aria-label="Quote / print language"
              onChange={(e) => {
                const v = e.target.value;
                if (isQuoteLocaleId(v)) setQuoteLocale(v);
              }}
            >
              {QUOTE_LOCALE_IDS.map((id) => (
                <option key={id} value={id}>
                  {QUOTE_LOCALE_LABELS[id]}
                </option>
              ))}
            </select>
          </label>
          <label className="cad-field" htmlFor="offer-valid-until">
            <span>Valid until</span>
            <input
              id="offer-valid-until"
              type="date"
              value={offer.validUntil ?? ""}
              onChange={(e) =>
                setOfferValidUntil(e.target.value.trim() || null)
              }
            />
          </label>
        </div>
        <p className="cad-dialog-note" id="offer-locale-honesty">
          {QUOTE_LOCALE_HONESTY}
        </p>
        <div className="shell-mod-actions" id="offer-org-actions">
          <button
            type="button"
            id="btn-offer-apply-org-defaults"
            className="cad-dialog-btn ghost"
            onClick={() => {
              applyOrgDefaultsToOffer();
              showToast("Applied org defaults to offer");
            }}
          >
            Apply org defaults
          </button>
          <button
            type="button"
            id="btn-offer-open-org-prefs"
            className="cad-dialog-btn ghost"
            onClick={() => openOrgPrefs()}
          >
            Shop prefs…
          </button>
          {orgStamp ? (
            <span className="cad-muted" id="offer-org-stamp-preview">
              {orgStamp}
            </span>
          ) : null}
        </div>

        <div className="shell-mod-row">
          <label className="cad-field" htmlFor="offer-tax-pct">
            <span>Tax %</span>
            <input
              id="offer-tax-pct"
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={offer.taxPct}
              onChange={(e) => {
                const n = Number(e.target.value);
                setOfferTaxPct(Number.isFinite(n) ? n : 0);
              }}
            />
          </label>
          <label className="cad-field" htmlFor="offer-total-discount">
            <span>Offer discount</span>
            <input
              id="offer-total-discount"
              type="number"
              min={0}
              step={0.01}
              value={offer.totalDiscount}
              onChange={(e) => {
                const n = Number(e.target.value);
                setOfferTotalDiscount(Number.isFinite(n) ? n : 0);
              }}
            />
          </label>
          <label className="cad-field" htmlFor="offer-cust-discount">
            <span>Customer discount</span>
            <input
              id="offer-cust-discount"
              type="number"
              min={0}
              step={0.01}
              value={offer.customerDiscount}
              onChange={(e) => {
                const n = Number(e.target.value);
                setOfferCustomerDiscount(Number.isFinite(n) ? n : 0);
              }}
            />
          </label>
        </div>

        {/* Wave 12 · Lane 26/31 — payment + stage chrome via quotePrintT; stage free-text stays as stored. */}
        <section className="cad-panel" id="offer-payment-schedule">
          <h3>{L.paymentSchedule}</h3>
          <p className="cad-muted" id="offer-payment-honesty">
            {L.honestyPayment}
          </p>
          <div className="shell-mod-row">
            <label className="cad-field" htmlFor="offer-deposit-pct">
              <span>{L.depositPctLabel}</span>
              <input
                id="offer-deposit-pct"
                type="number"
                min={0}
                max={100}
                step={1}
                value={offer.depositPct ?? 0}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setOfferDepositPct(Number.isFinite(n) ? n : 0);
                }}
              />
            </label>
            <label className="cad-field" htmlFor="offer-deposit-amount">
              <span>{L.depositFixedHint}</span>
              <input
                id="offer-deposit-amount"
                type="number"
                min={0}
                step={0.01}
                value={offer.depositAmount ?? 0}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setOfferDepositAmount(Number.isFinite(n) ? n : 0);
                }}
              />
            </label>
          </div>
          {(offer.paymentSchedule ?? []).map((stage, idx) => (
            <div className="shell-mod-row" key={stage.id} id={`offer-pay-stage-${stage.id}`}>
              <label className="cad-field">
                <span>{L.stageLabel}</span>
                <input
                  type="text"
                  value={stage.label}
                  onChange={(e) => {
                    const next = [...(offer.paymentSchedule ?? [])];
                    next[idx] = { ...stage, label: e.target.value };
                    setOfferPaymentSchedule(next);
                  }}
                />
              </label>
              <label className="cad-field">
                <span>{L.payPct}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={stage.pct}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    const next = [...(offer.paymentSchedule ?? [])];
                    next[idx] = {
                      ...stage,
                      pct: Number.isFinite(n) ? n : 0,
                    };
                    setOfferPaymentSchedule(next);
                  }}
                />
              </label>
              <label className="cad-field">
                <span>{L.payDue}</span>
                <input
                  type="text"
                  value={stage.dueLabel}
                  onChange={(e) => {
                    const next = [...(offer.paymentSchedule ?? [])];
                    next[idx] = { ...stage, dueLabel: e.target.value };
                    setOfferPaymentSchedule(next);
                  }}
                />
              </label>
            </div>
          ))}
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="btn-offer-add-pay-stage"
            onClick={() => {
              const next = [
                ...(offer.paymentSchedule ?? []),
                {
                  id: `pay-${Date.now().toString(36)}`,
                  // Seed only — stored free-text is never auto-translated after create.
                  label: L.payStage,
                  pct: 0,
                  dueLabel: "",
                },
              ];
              setOfferPaymentSchedule(next);
            }}
          >
            {L.addPaymentStage}
          </button>
          {(() => {
            const plan = resolvePaymentPlan(
              displayGrand ?? liveTotals.grandTotal,
              getOfferPricingState(),
            );
            // Localized deposit chrome only — amounts come from resolvePaymentPlan math.
            const depositLabel =
              offer.depositAmount && offer.depositAmount > 0
                ? L.depositFixed
                : `${L.deposit} (${offer.depositPct ?? 0}${L.payPct})`;
            return (
              <p className="cad-muted" id="offer-payment-preview">
                {L.paymentPreview}: {depositLabel}{" "}
                {formatOfferMoney(plan.deposit, offer.currencyCode)}
                {plan.stages.map((s) => (
                  <span key={s.label}>
                    {" · "}
                    {s.label} {formatOfferMoney(s.amount, offer.currencyCode)}
                  </span>
                ))}
              </p>
            );
          })()}
        </section>

        <label className="cad-field" htmlFor="offer-notes">
          <span>Notes</span>
          <textarea
            id="offer-notes"
            rows={2}
            value={offer.notes}
            onChange={(e) => setOfferNotes(e.target.value)}
          />
        </label>

        <fieldset className="cad-fieldset" id="offer-bom-explode">
          <legend>BOM parts explode</legend>
          <div className="shell-mod-row">
            <label className="cad-field" htmlFor="chk-offer-explode-fittings">
              <input
                id="chk-offer-explode-fittings"
                type="checkbox"
                checked={offer.explodeBomFittings === true}
                onChange={(e) => setOfferExplodeBomFittings(e.target.checked)}
              />
              <span>Explode fittings / hardware into offer lines</span>
            </label>
            <label className="cad-field" htmlFor="chk-offer-explode-coverings">
              <input
                id="chk-offer-explode-coverings"
                type="checkbox"
                checked={offer.explodeBomCoverings === true}
                onChange={(e) => setOfferExplodeBomCoverings(e.target.checked)}
              />
              <span>Covering linear metres</span>
            </label>
          </div>
          <p className="cad-muted" id="offer-bom-explode-honesty">
            {QUOTE_BOM_EXPLODE_HONESTY} Associated products win on matching
            codes (no double-count). Refresh / capture keeps price-book and
            line discount overrides.
          </p>
          <button
            type="button"
            id="btn-offer-refresh-bom-explode"
            className="cad-dialog-btn ghost"
            onClick={() => {
              captureSnapshot("manual");
              showToast(
                "Refreshed offer lines from scene · manual prices kept",
              );
            }}
            title="Rebuild snapshot from scene with current explode toggles; keeps price-book / disc %"
          >
            Refresh lines from scene
          </button>
        </fieldset>

        <div className="shell-mod-actions">
          <button
            type="button"
            id="btn-offer-sync-snapshot"
            className="cad-dialog-btn"
            onClick={onCaptureSnapshot}
            title="Freeze live quote and append a manual version"
          >
            Capture quote snapshot
          </button>
          <button
            type="button"
            id="btn-offer-print"
            className="cad-dialog-btn"
            onClick={onPrint}
          >
            Print / PDF view
          </button>
          <button
            type="button"
            id="btn-offer-create-order"
            className="cad-dialog-btn"
            disabled={
              offer.snapshotLines.length === 0 || offer.status !== "accepted"
            }
            title={
              offer.status !== "accepted"
                ? "Set Offer status to accepted first"
                : "Create draft sales-order from accepted quote"
            }
            onClick={() => {
              const ok = createOrderFromOffer({
                projectId: project.projectId,
                requireAcceptedOffer: true,
              });
              showToast(
                ok
                  ? "Sales order created (draft) — open Ordering to accept / print"
                  : "Accept the offer and capture a snapshot first",
              );
            }}
          >
            Create sales order
          </button>
          <button
            type="button"
            id="btn-offer-accept-create-order"
            className="cad-dialog-btn"
            disabled={offer.snapshotLines.length === 0}
            title="Mark quote accepted and create draft sales order"
            onClick={() => {
              captureSnapshot("accept");
              if (offer.status !== "accepted") {
                setOfferStatus("accepted");
              }
              const ok = createOrderFromOffer({
                projectId: project.projectId,
                requireAcceptedOffer: false,
              });
              showToast(
                ok
                  ? "Quote accepted · version saved · sales order draft ready in Ordering"
                  : "Capture a quote snapshot first",
              );
            }}
          >
            Accept quote → order
          </button>
          <button
            type="button"
            id="btn-offer-open-survey"
            className="cad-dialog-btn ghost"
            onClick={() => openShellModule("survey")}
          >
            Survey photos…
          </button>
          <button
            type="button"
            id="btn-offer-open-attachments"
            className="cad-dialog-btn ghost"
            onClick={() => openShellModule("crm")}
          >
            Attachments…
          </button>
          <button
            type="button"
            id="btn-offer-scroll-email"
            className="cad-dialog-btn ghost"
            onClick={() => {
              document
                .getElementById("offer-email-share-section")
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
              showToast(
                "Local mailto / downloads only — attach files manually (no SMTP)",
              );
            }}
          >
            Email draft / share…
          </button>
        </div>

        <div id="offer-email-share-section">
          <ProjectAttachmentsSection
            idPrefix="offer-att"
            heading="Offer attachments & email draft"
            showEmailShare
            includeSurveyInShare
            defaultToEmail={offer.customer.email}
            quoteExtras={
              {
                projectName: scene.projectName,
                customerName: offer.customer.name || undefined,
                currencyCode: offer.currencyCode,
                lines: displayLines,
                subtotal: displaySubtotal,
                taxAmount: displayTax,
                grandTotal: displayGrand,
                taxPct: displayTaxPct,
                lineDiscountAmount: liveTotals.lineDiscountAmount,
                globalOffsetAmount: liveTotals.globalOffsetAmount,
                totalDiscount: displayDiscount,
                marginPercent: displayMarginPct,
                marginAmount: displayMarginAmt,
                notes: offer.notes || undefined,
                depositPct: offer.depositPct,
                depositAmount: offer.depositAmount,
                paymentSchedule: offer.paymentSchedule,
              } satisfies QuoteEmailExtras
            }
          />
        </div>

        <p className="cad-dialog-note" id="offer-snapshot-meta">
          {offer.snapshotAt
            ? `Snapshot from ${new Date(offer.snapshotAt).toLocaleString()} · ${offer.snapshotLines.length} lines · ${offer.currencyCode}`
            : `Live scene quote · ${liveTotals.lines.length} lines (capture to freeze)`}
          {offer.validUntil ? ` · valid until ${offer.validUntil}` : ""}
        </p>

        <fieldset className="cad-fieldset" id="offer-version-history">
          <legend>Quote version history</legend>
          <p className="cad-muted" id="offer-version-honesty">
            {QUOTE_VERSION_HONESTY}
          </p>
          {(offer.versionHistory ?? []).length === 0 ? (
            <p className="cad-dialog-note" id="offer-version-empty">
              No versions yet — capture, send, or accept to snapshot totals.
            </p>
          ) : (
            <table className="shell-mod-table" id="offer-version-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Trigger</th>
                  <th>Lines</th>
                  <th>Subtotal</th>
                  <th>Tax</th>
                  <th>Grand</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(offer.versionHistory ?? []).map((ver) => (
                  <tr key={ver.id} id={`offer-version-row-${ver.id}`}>
                    <td>{new Date(ver.at).toLocaleString()}</td>
                    <td>{ver.trigger}</td>
                    <td>{ver.lineCount}</td>
                    <td>{formatOfferMoney(ver.subtotal, ver.currencyCode)}</td>
                    <td>{formatOfferMoney(ver.taxAmount, ver.currencyCode)}</td>
                    <td>
                      {formatOfferMoney(ver.grandTotal, ver.currencyCode)}
                    </td>
                    <td>
                      <button
                        type="button"
                        id={`btn-offer-restore-version-${ver.id}`}
                        className="cad-dialog-btn ghost"
                        title="Clone this version into the offer as draft"
                        onClick={() => {
                          const ok = restoreOfferVersionAsDraft(ver.id);
                          showToast(
                            ok
                              ? `Restored version (${ver.trigger}) as draft`
                              : "Could not restore that version",
                          );
                        }}
                      >
                        Restore as draft
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </fieldset>

        <fieldset className="cad-fieldset" id="offer-combined-quote">
          <legend>Combined quotation</legend>
          <p className="cad-muted" id="offer-combined-hint">
            Merge active + sibling design alternatives (sum or side-by-side).
            Leave none checked to use the active design only.
          </p>
          <div className="shell-mod-row" id="offer-combined-alts">
            {altSlots.map((alt) => (
              <label
                key={alt.id}
                className="offer-combined-alt"
                htmlFor={`offer-combined-alt-${alt.id}`}
              >
                <input
                  type="checkbox"
                  id={`offer-combined-alt-${alt.id}`}
                  checked={combinedAltIds.has(alt.id)}
                  onChange={() => toggleCombinedAlt(alt.id)}
                />
                <span>
                  {alt.name}
                  {alt.active ? " (active)" : ""}
                </span>
              </label>
            ))}
          </div>
          <div className="shell-mod-row">
            <label className="cad-field" htmlFor="offer-combined-mode">
              <span>Mode</span>
              <select
                id="offer-combined-mode"
                value={combinedMode}
                onChange={(e) =>
                  setCombinedMode(e.target.value as CombinedQuoteMode)
                }
              >
                <option value="sum">Sum quantities</option>
                <option value="side_by_side">Side-by-side</option>
              </select>
            </label>
            <div className="shell-mod-actions">
              <button
                type="button"
                id="btn-offer-combined-csv"
                className="cad-dialog-btn"
                onClick={onExportCombined}
              >
                Export combined CSV
              </button>
              <button
                type="button"
                id="btn-offer-combined-print"
                className="cad-dialog-btn ghost"
                onClick={onPrintCombined}
              >
                Print combined
              </button>
            </div>
          </div>
        </fieldset>

        <div className="shell-mod-scroll">
          <table className="shell-mod-table" id="offer-snapshot-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Desc</th>
                <th>Qty</th>
                <th>Disc %</th>
                <th>Unit</th>
                <th>Total</th>
                <th>Line note</th>
              </tr>
            </thead>
            <tbody>
              {displayLines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="cad-muted">
                    No articles — add from Browser or capture after placing.
                  </td>
                </tr>
              ) : (
                displayLines.map((line) => (
                  <tr key={line.code} id={`offer-line-${line.code}`}>
                    <td>{line.code}</td>
                    <td title={line.description}>{line.description}</td>
                    <td>{line.qty}</td>
                    <td>
                      <input
                        id={`offer-line-disc-${line.code}`}
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        className="offer-line-disc-input"
                        value={
                          offer.lineDiscountPct[line.code] ??
                          line.discountPct ??
                          0
                        }
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          setOfferLineDiscountPct(
                            line.code,
                            Number.isFinite(n) ? n : 0,
                          );
                        }}
                        aria-label={`Discount % for ${line.code}`}
                      />
                    </td>
                    <td>
                      {line.unitPrice != null ? money(line.unitPrice) : "—"}
                    </td>
                    <td>{money(line.lineTotal)}</td>
                    <td>
                      <input
                        id={`offer-line-note-${line.code}`}
                        type="text"
                        className="offer-line-note-input"
                        value={
                          offer.lineNotes[line.code] ?? line.notes ?? ""
                        }
                        onChange={(e) =>
                          setOfferLineNotes(line.code, e.target.value)
                        }
                        aria-label={`Note for ${line.code}`}
                        placeholder="Note…"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <dl className="shell-mod-totals" id="offer-totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{money(displaySubtotal)}</dd>
          </div>
          {displayDiscount > 0 ? (
            <div>
              <dt>Discount</dt>
              <dd>−{money(displayDiscount)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Tax</dt>
            <dd>{money(displayTax)}</dd>
          </div>
          {displayMarginPct != null ? (
            <div>
              <dt>Margin %</dt>
              <dd id="offer-margin-pct">{displayMarginPct.toFixed(1)}%</dd>
            </div>
          ) : null}
          <div className="is-grand">
            <dt>Grand</dt>
            <dd>{money(displayGrand)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
