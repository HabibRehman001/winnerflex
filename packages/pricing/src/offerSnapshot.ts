import { createEntityId } from "@studiocad/shared";
import { addSideGroup, createEmptyOffer, type Offer, type OfferLine } from "./offer.js";
import type { MarginStep, ProfitSettings } from "./profit.js";

/** Trigger that produced a quote version-history entry (CadShell lite). */
export type QuoteVersionTrigger = "manual" | "send" | "accept";

/**
 * Lite quote version row persisted in workspace.offer.quoteExtras.
 * `draftClone` is opaque CadShell payload for restore-as-draft.
 */
export interface QuoteVersionExtra {
  id: string;
  at: string;
  trigger: QuoteVersionTrigger;
  lineCount: number;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  currencyCode: string;
  /** Opaque CadShell draft clone (lines + knobs) for restore. */
  draftClone?: unknown;
}

/** CadShell quote UI extras persisted beside the Offer engine snapshot. */
export interface OfferQuoteExtras {
  reminderNotes?: string;
  followUpDate?: string | null;
  dismissedReminderIds?: string[];
  globalOffsetPct?: number;
  globalOffsetFixed?: number;
  lineOffsetPct?: Record<string, number>;
  lineOffsetFixed?: Record<string, number>;
  /** Per-article line discount % overrides (0–100), mirrored from Offer lines. */
  lineDiscountPct?: Record<string, number>;
  /** Quote version history lite (totals + line counts + optional draft clone). */
  versionHistory?: QuoteVersionExtra[];
  /** Optional hardware / fittings → offer lines (Wave 13 · W13-H). */
  explodeBomFittings?: boolean;
  /** Optional covering linear-metre explode (Wave 13 · W13-H). */
  explodeBomCoverings?: boolean;
}

export interface OfferSnapshot {
  id: string;
  lines: OfferLine[];
  sideGroups: Array<{ id: string; lines: OfferLine[] }>;
  totalDiscount: number;
  customerDiscount: number;
  additionalCostSales: number;
  vatRate: number;
  currencyCode: string;
  validUntil: string | null;
  marginSteps: MarginStep[];
  profitSettings: ProfitSettings;
  /** Optional quote reminders + calculator offsets (CadShell). */
  quoteExtras?: OfferQuoteExtras;
}

export function captureOffer(offer: Offer): OfferSnapshot {
  return {
    id: offer.id,
    lines: offer.lines.map((line) => ({ ...line })),
    sideGroups: offer.sideGroups.map((group) => ({ id: group.id, lines: group.lines.map((line) => ({ ...line })) })),
    totalDiscount: offer.totalDiscount,
    customerDiscount: offer.customerDiscount,
    additionalCostSales: offer.additionalCostSales,
    vatRate: offer.vatRate,
    currencyCode: offer.currencyCode,
    validUntil: offer.validUntil,
    marginSteps: offer.marginSteps,
    profitSettings: offer.profitSettings,
  };
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid saved offer.");
  return value as Record<string, unknown>;
}

function amount(value: unknown, allowNegative = false): number {
  if (typeof value !== "number" || !Number.isFinite(value) || (!allowNegative && value < 0)) {
    throw new Error("Invalid saved offer amount.");
  }
  return value;
}

function readLines(raw: unknown): OfferLine[] {
  if (!Array.isArray(raw)) throw new Error("Invalid saved offer lines.");
  const ids = new Set<string>();
  return raw.map((rawLine) => {
    const line = record(rawLine);
    const discountPct = amount(line.discountPct);
    if (typeof line.id !== "string" || !line.id || ids.has(line.id) || typeof line.articleCode !== "string"
      || (line.articleId !== undefined && typeof line.articleId !== "string")
      || (line.description !== undefined && typeof line.description !== "string") || discountPct > 100) {
      throw new Error("Invalid saved offer line.");
    }
    ids.add(line.id);
    const notes =
      line.notes === undefined
        ? undefined
        : typeof line.notes === "string"
          ? line.notes
          : (() => {
              throw new Error("Invalid saved offer line.");
            })();
    return {
      id: createEntityId(line.id), articleCode: line.articleCode, description: line.description,
      qty: amount(line.qty), unitPrice: amount(line.unitPrice, true), discountPct,
      unitCost: line.unitCost === undefined ? undefined : amount(line.unitCost),
      articleId: line.articleId === undefined ? undefined : createEntityId(line.articleId),
      notes,
    };
  });
}

function readCurrencyCode(value: unknown): string {
  if (value === undefined) return "EUR";
  if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) {
    throw new Error("Invalid saved offer currency.");
  }
  return value;
}

function readValidUntil(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Invalid saved offer validity date.");
  }
  return value;
}

export function restoreOffer(raw: unknown): Offer {
  const saved = record(raw);
  const profit = record(saved.profitSettings);
  if (typeof saved.id !== "string" || !saved.id || !Array.isArray(saved.sideGroups)
    || !Array.isArray(saved.marginSteps) || typeof profit.useBandUplift !== "boolean"
    || !Array.isArray(profit.bands) || (profit.bandPercents !== undefined && !Array.isArray(profit.bandPercents))) {
    throw new Error("Invalid saved offer settings.");
  }
  const offer = createEmptyOffer(amount(saved.vatRate));
  offer.id = createEntityId(saved.id);
  for (const line of readLines(saved.lines)) offer.lines.push(line);
  for (const source of saved.sideGroups) {
    const group = record(source);
    if (typeof group.id !== "string") throw new Error("Invalid saved offer group.");
    const target = addSideGroup(offer, group.id);
    for (const line of readLines(group.lines)) target.lines.push(line);
  }
  offer.customerDiscount = amount(saved.customerDiscount);
  offer.additionalCostSales = amount(saved.additionalCostSales, true);
  offer.currencyCode = readCurrencyCode(saved.currencyCode);
  offer.validUntil = readValidUntil(saved.validUntil);
  offer.marginSteps = saved.marginSteps.map((source) => {
    const step = record(source);
    return { threshold: amount(step.threshold), marginPct: amount(step.marginPct, true) };
  });
  offer.profitSettings = {
    useBandUplift: profit.useBandUplift,
    bands: profit.bands.map((value) => amount(value, true)),
    bandPercents: profit.bandPercents?.map((value) => amount(value, true)),
  };
  offer.updateTotalDiscount(amount(saved.totalDiscount), false, false);
  if (![offer.subtotal, offer.vat, offer.grandTotal].every(Number.isFinite)) throw new Error("Saved offer totals exceed the supported range.");
  const extras = readQuoteExtras(saved.quoteExtras);
  if (extras) (offer as Offer & { quoteExtras?: OfferQuoteExtras }).quoteExtras = extras;
  return offer;
}

function readQuoteExtras(raw: unknown): OfferQuoteExtras | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid saved offer quote extras.");
  }
  const src = raw as Record<string, unknown>;
  const extras: OfferQuoteExtras = {};
  if (src.reminderNotes !== undefined) {
    if (typeof src.reminderNotes !== "string") {
      throw new Error("Invalid saved offer quote extras.");
    }
    extras.reminderNotes = src.reminderNotes;
  }
  if (src.followUpDate !== undefined) {
    if (src.followUpDate === null) extras.followUpDate = null;
    else if (
      typeof src.followUpDate === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(src.followUpDate)
    ) {
      extras.followUpDate = src.followUpDate;
    } else {
      throw new Error("Invalid saved offer follow-up date.");
    }
  }
  if (src.dismissedReminderIds !== undefined) {
    if (
      !Array.isArray(src.dismissedReminderIds) ||
      !src.dismissedReminderIds.every((id) => typeof id === "string")
    ) {
      throw new Error("Invalid saved offer dismissed reminders.");
    }
    extras.dismissedReminderIds = [...src.dismissedReminderIds];
  }
  if (src.globalOffsetPct !== undefined) {
    extras.globalOffsetPct = amount(src.globalOffsetPct, true);
  }
  if (src.globalOffsetFixed !== undefined) {
    extras.globalOffsetFixed = amount(src.globalOffsetFixed, true);
  }
  if (src.lineOffsetPct !== undefined) {
    extras.lineOffsetPct = readOffsetMap(src.lineOffsetPct);
  }
  if (src.lineOffsetFixed !== undefined) {
    extras.lineOffsetFixed = readOffsetMap(src.lineOffsetFixed);
  }
  if (src.lineDiscountPct !== undefined) {
    extras.lineDiscountPct = readDiscountPctMap(src.lineDiscountPct);
  }
  if (src.versionHistory !== undefined) {
    extras.versionHistory = readVersionHistory(src.versionHistory);
  }
  if (src.explodeBomFittings !== undefined) {
    if (typeof src.explodeBomFittings !== "boolean") {
      throw new Error("Invalid saved offer quote extras.");
    }
    extras.explodeBomFittings = src.explodeBomFittings;
  }
  if (src.explodeBomCoverings !== undefined) {
    if (typeof src.explodeBomCoverings !== "boolean") {
      throw new Error("Invalid saved offer quote extras.");
    }
    extras.explodeBomCoverings = src.explodeBomCoverings;
  }
  return extras;
}

function readVersionTrigger(value: unknown): QuoteVersionTrigger {
  if (value === "manual" || value === "send" || value === "accept") return value;
  throw new Error("Invalid saved offer version trigger.");
}

function readVersionHistory(raw: unknown): QuoteVersionExtra[] {
  if (!Array.isArray(raw)) {
    throw new Error("Invalid saved offer version history.");
  }
  const out: QuoteVersionExtra[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Invalid saved offer version entry.");
    }
    const row = item as Record<string, unknown>;
    if (
      typeof row.id !== "string" ||
      !row.id ||
      typeof row.at !== "string" ||
      !row.at ||
      typeof row.currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(row.currencyCode)
    ) {
      throw new Error("Invalid saved offer version entry.");
    }
    out.push({
      id: row.id,
      at: row.at,
      trigger: readVersionTrigger(row.trigger),
      lineCount: amount(row.lineCount),
      subtotal: amount(row.subtotal, true),
      taxAmount: amount(row.taxAmount, true),
      grandTotal: amount(row.grandTotal, true),
      currencyCode: row.currencyCode,
      draftClone: row.draftClone,
    });
  }
  return out;
}

function readOffsetMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid saved offer offset map.");
  }
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    out[key] = amount(value, true);
  }
  return out;
}

/** Line discount % map — clamped 0–100 (no negatives). */
function readDiscountPctMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid saved offer line discount map.");
  }
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const n = amount(value);
    out[key] = Math.min(100, Math.max(0, n));
  }
  return out;
}

/** Attach CadShell quote extras onto a captured Offer snapshot. */
export function withQuoteExtras(
  snapshot: OfferSnapshot,
  extras: OfferQuoteExtras | undefined,
): OfferSnapshot {
  if (!extras) return snapshot;
  return { ...snapshot, quoteExtras: { ...extras } };
}

/** Read quote extras from a live Offer (if previously restored). */
export function readOfferQuoteExtras(
  offer: Offer,
): OfferQuoteExtras | undefined {
  return (offer as Offer & { quoteExtras?: OfferQuoteExtras }).quoteExtras;
}
