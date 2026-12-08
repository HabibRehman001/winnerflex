import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addOfferLine, addSideGroup, calculateOfferMargin, createEmptyOffer, updateTotalDiscount,
} from "../src/offer.js";
import {
  applyPriceOffsets,
  computeGlobalOffsetAmount,
  parseCalculatorExpression,
} from "../src/calculator.js";
import { captureOffer, restoreOffer, withQuoteExtras } from "../src/offerSnapshot.js";

test("calculates line discounts, offer discount, grouped totals, VAT and gross margin", () => {
  const offer = createEmptyOffer(0.2);
  addOfferLine(offer, {
    articleCode: "BASE",
    qty: 2,
    unitPrice: 100,
    unitCost: 60,
    discountPct: 10,
    notes: "Base run",
  });
  addOfferLine(offer, { articleCode: "FILL", qty: 1, unitPrice: 40, unitCost: 20, discountPct: 0 });
  const groupedLine = offer.lines.pop();
  assert.ok(groupedLine);
  addSideGroup(offer, "installation").lines.push(groupedLine);
  const uiOffer = { ...offer };
  updateTotalDiscount(uiOffer, 20);
  assert.equal(uiOffer.subtotal, 220);
  assert.equal(uiOffer.vat, 40);
  assert.equal(uiOffer.grandTotal, 240);
  assert.equal(uiOffer.lines[0]?.discountPct, 10);
  assert.equal(uiOffer.lines[0]?.notes, "Base run");
  assert.equal(uiOffer.currencyCode, "EUR");
  assert.equal(uiOffer.validUntil, null);
  assert.deepEqual(calculateOfferMargin(uiOffer), { amount: 60, percent: 30 });
});

test("supports currency code and validity date on offer", () => {
  const offer = createEmptyOffer(0.21);
  offer.currencyCode = "USD";
  offer.validUntil = "2026-12-31";
  assert.equal(offer.currencyCode, "USD");
  assert.equal(offer.validUntil, "2026-12-31");
});

test("offer snapshot round-trips currency, validity and line notes", () => {
  const offer = createEmptyOffer(0.21);
  addOfferLine(offer, {
    articleCode: "TOP",
    qty: 1,
    unitPrice: 200,
    discountPct: 5,
    notes: "Quartz preference",
  });
  offer.currencyCode = "GBP";
  offer.validUntil = "2027-01-15";
  updateTotalDiscount(offer, 10);
  const restored = restoreOffer(captureOffer(offer));
  assert.equal(restored.currencyCode, "GBP");
  assert.equal(restored.validUntil, "2027-01-15");
  assert.equal(restored.totalDiscount, 10);
  assert.equal(restored.lines[0]?.notes, "Quartz preference");
  assert.equal(restored.lines[0]?.discountPct, 5);
});

test("parseCalculatorExpression accepts Winner-style =600+20", () => {
  assert.equal(parseCalculatorExpression("=600+20"), 620);
  assert.equal(parseCalculatorExpression("10-2.5"), 7.5);
  assert.equal(parseCalculatorExpression("100"), 100);
  assert.equal(parseCalculatorExpression("nope"), null);
});

test("applyPriceOffsets and global offset amount", () => {
  assert.equal(applyPriceOffsets(100, 10, 5), 115);
  assert.equal(computeGlobalOffsetAmount(200, 10, 25), 45);
});

test("offer snapshot round-trips quoteExtras reminders and offsets", () => {
  const offer = createEmptyOffer(0.21);
  addOfferLine(offer, { articleCode: "BASE", qty: 1, unitPrice: 100, discountPct: 0 });
  const snap = withQuoteExtras(captureOffer(offer), {
    reminderNotes: "Call Monday",
    followUpDate: "2026-12-10",
    dismissedReminderIds: ["missing_worktop"],
    globalOffsetPct: 5,
    globalOffsetFixed: 40,
    lineOffsetPct: { BASE: 2 },
    lineOffsetFixed: { BASE: 10 },
    lineDiscountPct: { BASE: 12.5 },
  });
  const restored = restoreOffer(snap);
  const extras = (restored as typeof restored & {
    quoteExtras?: {
      reminderNotes?: string;
      followUpDate?: string | null;
      globalOffsetPct?: number;
      lineDiscountPct?: Record<string, number>;
    };
  }).quoteExtras;
  assert.equal(extras?.reminderNotes, "Call Monday");
  assert.equal(extras?.followUpDate, "2026-12-10");
  assert.equal(extras?.globalOffsetPct, 5);
  assert.equal(extras?.lineDiscountPct?.BASE, 12.5);
});

test("offer snapshot round-trips quote version history lite", () => {
  const offer = createEmptyOffer(0.21);
  addOfferLine(offer, { articleCode: "BASE", qty: 1, unitPrice: 100, discountPct: 0 });
  const snap = withQuoteExtras(captureOffer(offer), {
    versionHistory: [
      {
        id: "qv-1",
        at: "2026-12-07T12:00:00.000Z",
        trigger: "send",
        lineCount: 1,
        subtotal: 100,
        taxAmount: 21,
        grandTotal: 121,
        currencyCode: "EUR",
        draftClone: { lines: [{ code: "BASE", qty: 1 }] },
      },
    ],
  });
  const restored = restoreOffer(snap);
  const extras = (restored as typeof restored & {
    quoteExtras?: {
      versionHistory?: Array<{
        id: string;
        trigger: string;
        lineCount: number;
        grandTotal: number;
      }>;
    };
  }).quoteExtras;
  assert.equal(extras?.versionHistory?.length, 1);
  assert.equal(extras?.versionHistory?.[0]?.id, "qv-1");
  assert.equal(extras?.versionHistory?.[0]?.trigger, "send");
  assert.equal(extras?.versionHistory?.[0]?.lineCount, 1);
  assert.equal(extras?.versionHistory?.[0]?.grandTotal, 121);
});
