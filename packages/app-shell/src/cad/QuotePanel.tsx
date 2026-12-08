import { useMemo } from "react";
import { CATALOG_SUPPLIER } from "./catalogBrowserData.js";
import {
  buildQuoteLinesFromScene,
  buildReminderSuggestedLines,
  buildSupplierOrderLinesFromQuote,
  commitCalculatorField,
  computeQuoteTotals,
  detectQuoteReminders,
  exportQuoteCsv,
  exportQuoteJson,
  exportSupplierOrderCsvPack,
  formatOfferMoney,
  OFFER_CURRENCY_CODES,
  QUOTE_BOM_EXPLODE_HONESTY,
  type QuoteReminderAction,
} from "./quoteModel.js";
import {
  addCorniceForWallCabinets,
  addLightPelmetsForWallCabinets,
  addPlinthsUnderBaseCabinets,
  autoGenerateCoveringRuns,
  autoGenerateWorktopRuns,
  setSelectedId,
  useCadScene,
} from "./sceneStore.js";
import {
  QUOTE_LOCALE_HONESTY,
  QUOTE_LOCALE_IDS,
  QUOTE_LOCALE_LABELS,
  isQuoteLocaleId,
  useQuoteLocaleStore,
} from "./printSheets.js";
import { useShellModulesStore } from "./shellModulesStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";

/**
 * Winner Flex–like quote / pricing dock: live picklist lines from scene
 * via @studiocad/pricing Offer helpers (discount, margin %, currency,
 * reminders, calculator offsets).
 */
export function QuotePanel() {
  const scene = useCadScene();
  const offer = useShellModulesStore((s) => s.offer);
  const setOfferTaxPct = useShellModulesStore((s) => s.setOfferTaxPct);
  const setOfferTotalDiscount = useShellModulesStore(
    (s) => s.setOfferTotalDiscount,
  );
  const setOfferCurrencyCode = useShellModulesStore(
    (s) => s.setOfferCurrencyCode,
  );
  const setOfferValidUntil = useShellModulesStore((s) => s.setOfferValidUntil);
  const setOfferLineDiscountPct = useShellModulesStore(
    (s) => s.setOfferLineDiscountPct,
  );
  const setOfferReminderNotes = useShellModulesStore(
    (s) => s.setOfferReminderNotes,
  );
  const setOfferFollowUpDate = useShellModulesStore(
    (s) => s.setOfferFollowUpDate,
  );
  const dismissQuoteReminder = useShellModulesStore(
    (s) => s.dismissQuoteReminder,
  );
  const setOfferGlobalOffsetPct = useShellModulesStore(
    (s) => s.setOfferGlobalOffsetPct,
  );
  const setOfferGlobalOffsetFixed = useShellModulesStore(
    (s) => s.setOfferGlobalOffsetFixed,
  );
  const setOfferLineOffsetPct = useShellModulesStore(
    (s) => s.setOfferLineOffsetPct,
  );
  const setOfferLineOffsetFixed = useShellModulesStore(
    (s) => s.setOfferLineOffsetFixed,
  );
  const setOfferExplodeBomFittings = useShellModulesStore(
    (s) => s.setOfferExplodeBomFittings,
  );
  const setOfferExplodeBomCoverings = useShellModulesStore(
    (s) => s.setOfferExplodeBomCoverings,
  );
  const showToast = usePerspectiveStore((s) => s.showToast);
  const quoteLocale = useQuoteLocaleStore((s) => s.locale);
  const setQuoteLocale = useQuoteLocaleStore((s) => s.setLocale);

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

  const reminders = useMemo(
    () => detectQuoteReminders(scene.objects, pricing),
    [scene.objects, pricing],
  );

  const totals = useMemo(() => {
    const lines = buildQuoteLinesFromScene(
      scene.objects,
      pricing,
      scene.wallFeatures ?? [],
    );
    const suggested = buildReminderSuggestedLines(scene.objects, pricing);
    return computeQuoteTotals(lines, pricing.taxPct, pricing, suggested);
  }, [scene.objects, scene.wallFeatures, pricing]);

  const money = (n: number) => formatOfferMoney(n, offer.currencyCode);

  const onExportCsv = () => {
    if (totals.lines.length === 0 && totals.suggestedLines.length === 0) return;
    exportQuoteCsv(totals, scene.projectName);
  };

  const onExportJson = () => {
    if (totals.lines.length === 0 && totals.suggestedLines.length === 0) return;
    exportQuoteJson(totals, scene.projectName, pricing);
  };

  const onExportOrderPack = () => {
    if (totals.lines.length === 0) return;
    const pack = buildSupplierOrderLinesFromQuote(totals.lines, {
      supplier: CATALOG_SUPPLIER,
    });
    const names = exportSupplierOrderCsvPack(pack, scene.projectName);
    showToast(`Order CSV pack: ${names.join(" · ")}`);
  };

  const runReminderAction = (action?: QuoteReminderAction) => {
    if (action === "generate_worktop") autoGenerateWorktopRuns();
    else if (action === "generate_plinth")
      addPlinthsUnderBaseCabinets({ asRuns: true });
    else if (action === "generate_cornice")
      addCorniceForWallCabinets({ asRuns: true });
    else if (action === "generate_pelmet")
      addLightPelmetsForWallCabinets({ asRuns: true });
    else if (action === "generate_coverings") autoGenerateCoveringRuns();
  };

  return (
    <div className="wf-quote" id="quote-tab-panel" aria-label="Quote panel">
      <header className="wf-quote-head">
        <h3>Quote</h3>
        <p>
          Live Offer · line disc % · offsets · reminders · {offer.currencyCode}
        </p>
      </header>

      {reminders.length > 0 ? (
        <ul className="wf-quote-reminders" id="quote-reminders">
          {reminders.map((rem) => (
            <li
              key={rem.id}
              id={`quote-reminder-${rem.id}`}
              className={`wf-quote-reminder kind-${rem.kind}`}
            >
              <span className="wf-quote-reminder-msg">{rem.message}</span>
              <span className="wf-quote-reminder-actions">
                {rem.action ? (
                  <button
                    type="button"
                    id={`btn-quote-reminder-fix-${rem.id}`}
                    onClick={() => runReminderAction(rem.action)}
                  >
                    Fix
                  </button>
                ) : null}
                {rem.objectIds[0] ? (
                  <button
                    type="button"
                    id={`btn-quote-reminder-select-${rem.id}`}
                    onClick={() => setSelectedId(rem.objectIds[0]!)}
                  >
                    Select
                  </button>
                ) : null}
                <button
                  type="button"
                  id={`btn-quote-reminder-dismiss-${rem.id}`}
                  onClick={() => dismissQuoteReminder(rem.id)}
                >
                  Dismiss
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="wf-quote-rates shell-mod-row" id="quote-reminder-fields">
        <label className="wf-quote-tax" htmlFor="input-quote-follow-up">
          <span>Follow-up</span>
          <input
            id="input-quote-follow-up"
            type="date"
            value={offer.followUpDate ?? ""}
            onChange={(e) =>
              setOfferFollowUpDate(e.target.value.trim() || null)
            }
          />
        </label>
        <label className="wf-quote-tax wf-quote-reminder-notes" htmlFor="input-quote-reminder-notes">
          <span>Reminder notes</span>
          <input
            id="input-quote-reminder-notes"
            type="text"
            value={offer.reminderNotes}
            placeholder="Call client / site measure…"
            onChange={(e) => setOfferReminderNotes(e.target.value)}
          />
        </label>
      </div>

      <div className="wf-quote-rates shell-mod-row">
        <label className="wf-quote-tax" htmlFor="input-quote-tax-pct">
          <span>Tax %</span>
          <input
            id="input-quote-tax-pct"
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
        <label className="wf-quote-tax" htmlFor="input-quote-discount">
          <span>Discount</span>
          <input
            id="input-quote-discount"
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
        <label className="wf-quote-tax" htmlFor="input-quote-currency">
          <span>Currency</span>
          <select
            id="input-quote-currency"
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
        <label className="wf-quote-tax" htmlFor="input-quote-locale">
          <span>Print language</span>
          <select
            id="input-quote-locale"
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
        <label className="wf-quote-tax" htmlFor="input-quote-valid-until">
          <span>Valid until</span>
          <input
            id="input-quote-valid-until"
            type="date"
            value={offer.validUntil ?? ""}
            onChange={(e) =>
              setOfferValidUntil(e.target.value.trim() || null)
            }
          />
        </label>
      </div>
      <p className="cad-dialog-note" id="quote-locale-honesty">
        {QUOTE_LOCALE_HONESTY}
      </p>

      <fieldset className="cad-fieldset" id="quote-bom-explode">
        <legend>BOM parts explode</legend>
        <div className="wf-quote-rates shell-mod-row">
          <label
            className="wf-quote-tax"
            htmlFor="chk-quote-explode-fittings"
          >
            <input
              id="chk-quote-explode-fittings"
              type="checkbox"
              checked={offer.explodeBomFittings === true}
              onChange={(e) => setOfferExplodeBomFittings(e.target.checked)}
            />
            <span>Explode fittings / hardware</span>
          </label>
          <label
            className="wf-quote-tax"
            htmlFor="chk-quote-explode-coverings"
          >
            <input
              id="chk-quote-explode-coverings"
              type="checkbox"
              checked={offer.explodeBomCoverings === true}
              onChange={(e) => setOfferExplodeBomCoverings(e.target.checked)}
            />
            <span>Covering linear metres</span>
          </label>
        </div>
        <p className="cad-muted" id="quote-bom-explode-honesty">
          {QUOTE_BOM_EXPLODE_HONESTY} Merges with associated products; skips
          duplicate codes. Live refresh keeps price-book / line disc overrides.
        </p>
      </fieldset>

      <div className="wf-quote-rates shell-mod-row" id="quote-global-offsets">
        <label className="wf-quote-tax" htmlFor="input-quote-global-offset-pct">
          <span>Offset %</span>
          <input
            id="input-quote-global-offset-pct"
            type="text"
            inputMode="decimal"
            defaultValue={String(offer.globalOffsetPct)}
            key={`gop-${offer.globalOffsetPct}`}
            title="Global % of subtotal — accepts =10+2"
            onBlur={(e) => {
              setOfferGlobalOffsetPct(
                commitCalculatorField(e.target.value, offer.globalOffsetPct),
              );
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
        </label>
        <label className="wf-quote-tax" htmlFor="input-quote-global-offset-fixed">
          <span>Offset fixed</span>
          <input
            id="input-quote-global-offset-fixed"
            type="text"
            inputMode="decimal"
            defaultValue={String(offer.globalOffsetFixed)}
            key={`gof-${offer.globalOffsetFixed}`}
            title="Global fixed amount — accepts =100+20"
            onBlur={(e) => {
              setOfferGlobalOffsetFixed(
                commitCalculatorField(e.target.value, offer.globalOffsetFixed),
              );
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
        </label>
      </div>

      <div className="wf-quote-scroll">
        {totals.lines.length === 0 ? (
          <p className="cad-muted" id="quote-empty">
            No articles in project — add from Browser.
          </p>
        ) : (
          <table className="cad-obj-table wf-quote-table" id="quote-lines-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Desc</th>
                <th>Qty</th>
                <th>Disc %</th>
                <th>Off %</th>
                <th>Off €</th>
                <th>Unit</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {totals.lines.map((line) => (
                <tr
                  key={line.code}
                  id={`quote-line-${line.code}`}
                  className={line.priced ? undefined : "quote-unpriced"}
                  onClick={() => {
                    const id = line.objectIds[0];
                    if (id) setSelectedId(id);
                  }}
                >
                  <td className="quote-code">{line.code}</td>
                  <td className="quote-desc" title={line.description}>
                    {line.description}
                    {line.notes ? (
                      <span className="quote-line-note" title={line.notes}>
                        {" "}
                        · {line.notes}
                      </span>
                    ) : null}
                  </td>
                  <td className="quote-qty">{line.qty}</td>
                  <td className="quote-disc">
                    <input
                      id={`quote-line-disc-${line.code}`}
                      type="text"
                      inputMode="decimal"
                      defaultValue={String(line.discountPct)}
                      key={`ld-${line.code}-${line.discountPct}`}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        setOfferLineDiscountPct(
                          line.code,
                          commitCalculatorField(
                            e.target.value,
                            line.discountPct,
                          ),
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      aria-label={`Discount % for ${line.code}`}
                      title="Per-line discount % — accepts =5+2.5 (after offsets)"
                    />
                  </td>
                  <td className="quote-offset">
                    <input
                      id={`quote-line-offset-pct-${line.code}`}
                      type="text"
                      inputMode="decimal"
                      defaultValue={String(line.offsetPct)}
                      key={`lop-${line.code}-${line.offsetPct}`}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        setOfferLineOffsetPct(
                          line.code,
                          commitCalculatorField(e.target.value, line.offsetPct),
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      aria-label={`Offset % for ${line.code}`}
                      title="Per-line % — accepts =5+1"
                    />
                  </td>
                  <td className="quote-offset">
                    <input
                      id={`quote-line-offset-fixed-${line.code}`}
                      type="text"
                      inputMode="decimal"
                      defaultValue={String(line.offsetFixed)}
                      key={`lof-${line.code}-${line.offsetFixed}`}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        setOfferLineOffsetFixed(
                          line.code,
                          commitCalculatorField(
                            e.target.value,
                            line.offsetFixed,
                          ),
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      aria-label={`Offset fixed for ${line.code}`}
                      title="Per-line fixed — accepts =20+5"
                    />
                  </td>
                  <td className="quote-unit">
                    {line.priced && line.unitPrice != null
                      ? money(line.unitPrice)
                      : "—"}
                  </td>
                  <td className="quote-line-total">
                    {line.priced ? money(line.lineTotal) : "—"}
                  </td>
                </tr>
              ))}
              {totals.suggestedLines.map((line) => (
                <tr
                  key={`sug-${line.code}`}
                  id={`quote-suggested-${line.code}`}
                  className="quote-suggested"
                  title="Reminder-suggested line (not in totals)"
                >
                  <td className="quote-code">{line.code}</td>
                  <td className="quote-desc" colSpan={5}>
                    {line.description}
                  </td>
                  <td className="quote-unit">
                    {line.unitPrice != null ? money(line.unitPrice) : "—"}
                  </td>
                  <td className="quote-line-total">suggested</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <dl className="wf-quote-totals" id="quote-totals">
        <div>
          <dt>Lines</dt>
          <dd id="quote-priced-count">
            {totals.pricedCount}/{totals.lines.length} priced
            {totals.suggestedLines.length > 0
              ? ` · ${totals.suggestedLines.length} suggested`
              : ""}
          </dd>
        </div>
        <div>
          <dt>Subtotal</dt>
          <dd id="quote-subtotal">{money(totals.subtotal)}</dd>
        </div>
        {totals.lineDiscountAmount > 0 ? (
          <div>
            <dt title="Already reflected in subtotal">Line disc. (in subtotal)</dt>
            <dd id="quote-line-discount-total">
              −{money(totals.lineDiscountAmount)}
            </dd>
          </div>
        ) : null}
        {totals.globalOffsetAmount !== 0 ? (
          <div>
            <dt>Global offset</dt>
            <dd id="quote-global-offset">
              {totals.globalOffsetAmount >= 0 ? "+" : ""}
              {money(totals.globalOffsetAmount)}
            </dd>
          </div>
        ) : null}
        {totals.totalDiscount > 0 ? (
          <div>
            <dt>Offer discount</dt>
            <dd id="quote-discount">−{money(totals.totalDiscount)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Tax ({totals.taxPct.toFixed(1)}%)</dt>
          <dd id="quote-tax">{money(totals.taxAmount)}</dd>
        </div>
        {totals.marginPercent != null ? (
          <div>
            <dt>Margin</dt>
            <dd id="quote-margin">
              {money(totals.marginAmount ?? 0)} (
              {totals.marginPercent.toFixed(1)}%)
            </dd>
          </div>
        ) : null}
        <div className="quote-grand">
          <dt>Grand total</dt>
          <dd id="quote-grand-total">{money(totals.grandTotal)}</dd>
        </div>
      </dl>

      <p className="cad-muted" id="quote-line-disc-honesty">
        Per-line Disc % applies after Off % / Off €; global offset and offer
        discount still stack. Local only — not Flex Cloud pricing.
      </p>
      <p className="cad-muted" id="quote-pricebook-honesty">
        Unit prices use local price-book overrides when set — not manufacturer
        CMC / BTR sync.
      </p>

      <div className="wf-quote-actions" id="quote-export-actions">
        <button
          type="button"
          id="btn-export-quote-csv"
          disabled={
            totals.lines.length === 0 && totals.suggestedLines.length === 0
          }
          onClick={onExportCsv}
        >
          Export CSV
        </button>
        <button
          type="button"
          id="btn-export-quote-json"
          disabled={
            totals.lines.length === 0 && totals.suggestedLines.length === 0
          }
          onClick={onExportJson}
        >
          Export JSON
        </button>
        <button
          type="button"
          id="btn-export-order-csv-pack"
          disabled={totals.lines.length === 0}
          onClick={onExportOrderPack}
          title="Supplier order CSV pack from quote BOM (codes, qty, options)"
        >
          Order CSV pack
        </button>
      </div>
    </div>
  );
}
