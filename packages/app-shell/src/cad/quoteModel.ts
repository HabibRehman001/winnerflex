/**
 * CadShell quote / pricing helpers — live lines from scene + @studiocad/pricing Offer.
 * Includes quote reminders (missed worktops/plinths + follow-up notes) and
 * calculator-style global/per-line price offsets.
 */

import {
  addOfferLine,
  applyPriceOffsets,
  buildPriceBookInfo,
  calculateOfferMargin,
  captureOffer,
  computeGlobalOffsetAmount,
  createEmptyOffer,
  mergePriceBookLayers,
  parseCalculatorExpression,
  resolveUnitPriceFromPriceBook,
  updateTotalDiscount,
  withQuoteExtras,
  type Offer,
  type OfferQuoteExtras,
  type OfferSnapshot,
  type PriceBookInfoView,
  type PriceBookOverrides,
  type QuoteVersionExtra,
  type QuoteVersionTrigger,
} from "@studiocad/pricing";

export type { QuoteVersionExtra, QuoteVersionTrigger };
import { createEntityId } from "@studiocad/shared";
import {
  formatOptionCodesSuffix,
  optionCodesForObject,
} from "./articleOptions.js";
import {
  CATALOG_ARTICLES,
  formatCatalogListPrice,
  formatPriceBookAmount,
  loadCatalogPriceBook,
  resolveCatalogListPrice,
  resolveEffectiveCatalogUnitPrice,
  suggestFinishesForArticle,
  worktopEdgeSplashArticles,
  type CatalogArticle,
  type CatalogFinish,
  type CatalogPriceBookOverrides,
} from "./catalogBrowserData.js";
import {
  coveringBomCode,
  coveringKindLabel,
  hasCoveringFor,
  isCoveringKind,
  isCoveringRun,
  isWallCabinetLike,
} from "./covering.js";
import {
  formatMoneyLocalized,
  getQuoteLocale,
} from "./globalSettingsStore.js";
import {
  explodeHardwareFittingsForQuote,
  QUOTE_BOM_EXPLODE_HONESTY,
} from "./hardwareFittings.js";
import {
  getActiveQuoteLocale,
  quotePrintT,
  type QuoteLocaleId,
} from "./quoteLocalePacks.js";
import type { SceneObject, WallFeature } from "./sceneTypes.js";
import {
  isBaseCabinetLike,
  worktopCutoutBomCodes,
  worktopCutoutCatalogArticles,
  worktopEdgeSplashBomCodes,
  worktopEdgeSplashCatalogArticles,
} from "./worktop.js";

export { QUOTE_BOM_EXPLODE_HONESTY };
export {
  formatCatalogListPrice,
  formatPriceBookAmount,
  parseCalculatorExpression,
  resolveEffectiveCatalogUnitPrice,
};
export type { PriceBookInfoView, PriceBookOverrides };

/** Aggregated picklist / quote line (one row per article code). */
export interface SceneQuoteLine {
  code: string;
  description: string;
  qty: number;
  unitPrice: number | undefined;
  /** Line-level discount percent (0–100). */
  discountPct: number;
  /** Optional free-text note for the offer sheet. */
  notes: string;
  lineTotal: number;
  priced: boolean;
  /** Scene object ids contributing to this line. */
  objectIds: string[];
  /** Confirmed scene article vs reminder-suggested BOM line. */
  source: "scene" | "reminder";
  /** Handle / front / appliance option codes from instances. */
  optionCodes?: string[];
  /** Per-line calculator offset % applied to unit price. */
  offsetPct: number;
  /** Per-line fixed offset (currency) applied to unit price. */
  offsetFixed: number;
}

export interface SceneQuoteTotals {
  lines: SceneQuoteLine[];
  /** Reminder-suggested lines (flagged in CSV; excluded from priced totals). */
  suggestedLines: SceneQuoteLine[];
  pricedCount: number;
  subtotal: number;
  /** Sum of per-line discount amounts (after offsets, before offer discount). */
  lineDiscountAmount: number;
  /** Offer-level absolute discount (currency units). */
  totalDiscount: number;
  /** Global calculator offsets rolled into Offer.additionalCostSales. */
  globalOffsetAmount: number;
  taxPct: number;
  taxAmount: number;
  grandTotal: number;
  currencyCode: string;
  marginPercent: number | null;
  marginAmount: number | null;
}

export type QuoteReminderKind =
  | "missing_worktop"
  | "missing_plinth"
  | "missing_cornice"
  | "missing_pelmet"
  | "follow_up";

export type QuoteReminderAction =
  | "generate_worktop"
  | "generate_plinth"
  | "generate_cornice"
  | "generate_pelmet"
  | "generate_coverings";

export interface QuoteReminder {
  id: string;
  kind: QuoteReminderKind;
  message: string;
  objectIds: string[];
  action?: QuoteReminderAction;
}

export const DEFAULT_QUOTE_TAX_PCT = 21;

export const OFFER_CURRENCY_CODES = ["EUR", "USD", "GBP", "CHF"] as const;
export type OfferCurrencyCode = (typeof OFFER_CURRENCY_CODES)[number];

const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: "€",
  USD: "$",
  GBP: "£",
  CHF: "CHF ",
};

/** Pricing knobs mirrored into Offer / .scproj.offer. */
/** Staged payment row on an offer (local schedule — not a payment gateway). */
export type OfferPaymentStage = {
  id: string;
  label: string;
  /** Percent of grand total (0–100). */
  pct: number;
  /** Free-text due cue, e.g. "On order" / "On delivery". */
  dueLabel: string;
};

export interface OfferPricingState {
  taxPct: number;
  totalDiscount: number;
  customerDiscount: number;
  currencyCode: string;
  validUntil: string | null;
  /** Per-article line discount % overrides. */
  lineDiscountPct: Record<string, number>;
  /** Per-article line notes. */
  lineNotes: Record<string, string>;
  /** Free-text quote / project reminder notes. */
  reminderNotes: string;
  /** Follow-up date (ISO `YYYY-MM-DD`) or null. */
  followUpDate: string | null;
  /** Dismissed scene-reminder ids (reappear if scene changes id). */
  dismissedReminderIds: string[];
  /** Global price offset % of line subtotal. */
  globalOffsetPct: number;
  /** Global fixed price offset (currency units). */
  globalOffsetFixed: number;
  /** Per-article unit-price offset %. */
  lineOffsetPct: Record<string, number>;
  /** Per-article unit-price fixed offset. */
  lineOffsetFixed: Record<string, number>;
  /**
   * Project-level price-book overrides (article → unit). Takes precedence over
   * shop localStorage price-book. Local only — not manufacturer sync.
   */
  priceBookOverrides: CatalogPriceBookOverrides;
  /**
   * Deposit as % of grand total (0–100). When >0, amount is derived at print.
   * Fixed depositAmount (currency) takes precedence when set >0.
   */
  depositPct: number;
  /** Fixed deposit amount (currency units). 0 = use depositPct. */
  depositAmount: number;
  /** Remaining staged payments after deposit. */
  paymentSchedule: OfferPaymentStage[];
  /**
   * When true, merge hardware / fittings into quote / offer lines.
   * Skips codes already present (associated products / scene) — no double-count.
   */
  explodeBomFittings: boolean;
  /**
   * When true, upgrade covering run lines to linear metres (and ensure covering
   * BOM codes appear). Optional companion to fittings explode.
   */
  explodeBomCoverings: boolean;
}

export const DEFAULT_OFFER_PRICING: OfferPricingState = {
  taxPct: DEFAULT_QUOTE_TAX_PCT,
  totalDiscount: 0,
  customerDiscount: 0,
  currencyCode: "EUR",
  validUntil: null,
  lineDiscountPct: {},
  lineNotes: {},
  reminderNotes: "",
  followUpDate: null,
  dismissedReminderIds: [],
  globalOffsetPct: 0,
  globalOffsetFixed: 0,
  lineOffsetPct: {},
  lineOffsetFixed: {},
  priceBookOverrides: {},
  depositPct: 30,
  depositAmount: 0,
  paymentSchedule: [
    {
      id: "pay-balance",
      label: "Balance",
      pct: 70,
      dueLabel: "On delivery / completion",
    },
  ],
  explodeBomFittings: false,
  explodeBomCoverings: false,
};

export const OFFER_PAYMENT_HONESTY =
  "Local deposit / payment schedule only — not a payment gateway or accounting sync.";

/** Max quote version-history rows kept (lite local trail). */
export const QUOTE_VERSION_HISTORY_LIMIT = 25;

export const QUOTE_VERSION_HONESTY =
  "Local quote version history — snapshots on send / accept / manual; restore clones as draft. Not Flex Cloud revision control.";

/** Frozen clone payload used when restoring a version as a new draft. */
export interface QuoteVersionDraftClone {
  lines: SceneQuoteLine[];
  subtotal: number;
  taxPct: number;
  taxAmount: number;
  grandTotal: number;
  totalDiscount: number;
  marginPercent: number | null;
  marginAmount: number | null;
  currencyCode: string;
  pricingSnapshot: OfferSnapshot | null;
  customerDiscount: number;
  validUntil: string | null;
  lineDiscountPct: Record<string, number>;
  lineNotes: Record<string, string>;
  reminderNotes: string;
  followUpDate: string | null;
  dismissedReminderIds: string[];
  globalOffsetPct: number;
  globalOffsetFixed: number;
  lineOffsetPct: Record<string, number>;
  lineOffsetFixed: Record<string, number>;
  priceBookOverrides: CatalogPriceBookOverrides;
  depositPct: number;
  depositAmount: number;
  paymentSchedule: OfferPaymentStage[];
  explodeBomFittings: boolean;
  explodeBomCoverings: boolean;
}

/** CadShell quote version-history entry (list + restore). */
export interface QuoteVersionEntry {
  id: string;
  at: string;
  trigger: QuoteVersionTrigger;
  lineCount: number;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  currencyCode: string;
  draftClone: QuoteVersionDraftClone;
}

function cloneSceneQuoteLine(line: SceneQuoteLine): SceneQuoteLine {
  return {
    ...line,
    discountPct: line.discountPct ?? 0,
    notes: line.notes ?? "",
    objectIds: [...(line.objectIds ?? [])],
    source: line.source ?? "scene",
    offsetPct: line.offsetPct ?? 0,
    offsetFixed: line.offsetFixed ?? 0,
    optionCodes: line.optionCodes ? [...line.optionCodes] : undefined,
  };
}

function normalizeDraftClone(raw: unknown): QuoteVersionDraftClone | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.lines)) return null;
  const lines: SceneQuoteLine[] = [];
  for (const row of o.lines) {
    if (!row || typeof row !== "object") continue;
    const line = row as Record<string, unknown>;
    if (typeof line.code !== "string" || !line.code) continue;
    lines.push(
      cloneSceneQuoteLine({
        code: line.code,
        description:
          typeof line.description === "string" ? line.description : line.code,
        qty:
          typeof line.qty === "number" && Number.isFinite(line.qty)
            ? line.qty
            : 0,
        unitPrice:
          typeof line.unitPrice === "number" && Number.isFinite(line.unitPrice)
            ? line.unitPrice
            : undefined,
        discountPct:
          typeof line.discountPct === "number" && Number.isFinite(line.discountPct)
            ? line.discountPct
            : 0,
        notes: typeof line.notes === "string" ? line.notes : "",
        lineTotal:
          typeof line.lineTotal === "number" && Number.isFinite(line.lineTotal)
            ? line.lineTotal
            : 0,
        priced: line.priced !== false,
        objectIds: Array.isArray(line.objectIds)
          ? line.objectIds.filter((id): id is string => typeof id === "string")
          : [],
        source: line.source === "reminder" ? "reminder" : "scene",
        optionCodes: Array.isArray(line.optionCodes)
          ? line.optionCodes.filter((c): c is string => typeof c === "string")
          : undefined,
        offsetPct:
          typeof line.offsetPct === "number" && Number.isFinite(line.offsetPct)
            ? line.offsetPct
            : 0,
        offsetFixed:
          typeof line.offsetFixed === "number" &&
          Number.isFinite(line.offsetFixed)
            ? line.offsetFixed
            : 0,
      }),
    );
  }
  const num = (v: unknown, fallback = 0) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  const strOrNull = (v: unknown): string | null =>
    typeof v === "string" ? v : v === null ? null : null;
  const recordNums = (v: unknown): Record<string, number> => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Record<string, number> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === "number" && Number.isFinite(val)) out[k] = val;
    }
    return out;
  };
  const recordStrs = (v: unknown): Record<string, string> => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === "string") out[k] = val;
    }
    return out;
  };
  return {
    lines,
    subtotal: num(o.subtotal),
    taxPct: num(o.taxPct, DEFAULT_QUOTE_TAX_PCT),
    taxAmount: num(o.taxAmount),
    grandTotal: num(o.grandTotal),
    totalDiscount: num(o.totalDiscount),
    marginPercent:
      typeof o.marginPercent === "number" && Number.isFinite(o.marginPercent)
        ? o.marginPercent
        : null,
    marginAmount:
      typeof o.marginAmount === "number" && Number.isFinite(o.marginAmount)
        ? o.marginAmount
        : null,
    currencyCode:
      typeof o.currencyCode === "string" && /^[A-Z]{3}$/.test(o.currencyCode)
        ? o.currencyCode
        : "EUR",
    pricingSnapshot:
      o.pricingSnapshot && typeof o.pricingSnapshot === "object"
        ? (structuredClone(o.pricingSnapshot) as OfferSnapshot)
        : null,
    customerDiscount: num(o.customerDiscount),
    validUntil: strOrNull(o.validUntil),
    lineDiscountPct: recordNums(o.lineDiscountPct),
    lineNotes: recordStrs(o.lineNotes),
    reminderNotes: typeof o.reminderNotes === "string" ? o.reminderNotes : "",
    followUpDate: strOrNull(o.followUpDate),
    dismissedReminderIds: Array.isArray(o.dismissedReminderIds)
      ? o.dismissedReminderIds.filter((id): id is string => typeof id === "string")
      : [],
    globalOffsetPct: num(o.globalOffsetPct),
    globalOffsetFixed: num(o.globalOffsetFixed),
    lineOffsetPct: recordNums(o.lineOffsetPct),
    lineOffsetFixed: recordNums(o.lineOffsetFixed),
    priceBookOverrides: recordNums(o.priceBookOverrides),
    depositPct: num(o.depositPct, DEFAULT_OFFER_PRICING.depositPct),
    depositAmount: num(o.depositAmount, DEFAULT_OFFER_PRICING.depositAmount),
    paymentSchedule: normalizePaymentSchedule(o.paymentSchedule),
    explodeBomFittings: o.explodeBomFittings === true,
    explodeBomCoverings: o.explodeBomCoverings === true,
  };
}

/** Normalize persisted / quoteExtras version-history rows. */
export function normalizeQuoteVersionHistory(
  raw: unknown,
): QuoteVersionEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: QuoteVersionEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const trigger =
      row.trigger === "manual" ||
      row.trigger === "send" ||
      row.trigger === "accept"
        ? row.trigger
        : null;
    if (
      typeof row.id !== "string" ||
      !row.id ||
      typeof row.at !== "string" ||
      !row.at ||
      !trigger
    ) {
      continue;
    }
    const draftClone = normalizeDraftClone(row.draftClone);
    if (!draftClone) continue;
    const currencyCode =
      typeof row.currencyCode === "string" && /^[A-Z]{3}$/.test(row.currencyCode)
        ? row.currencyCode
        : draftClone.currencyCode;
    const num = (v: unknown, fallback = 0) =>
      typeof v === "number" && Number.isFinite(v) ? v : fallback;
    out.push({
      id: row.id,
      at: row.at,
      trigger,
      lineCount: Math.max(0, Math.floor(num(row.lineCount, draftClone.lines.length))),
      subtotal: num(row.subtotal, draftClone.subtotal),
      taxAmount: num(row.taxAmount, draftClone.taxAmount),
      grandTotal: num(row.grandTotal, draftClone.grandTotal),
      currencyCode,
      draftClone,
    });
  }
  return out.slice(0, QUOTE_VERSION_HISTORY_LIMIT);
}

export function quoteVersionToExtra(
  entry: QuoteVersionEntry,
): QuoteVersionExtra {
  return {
    id: entry.id,
    at: entry.at,
    trigger: entry.trigger,
    lineCount: entry.lineCount,
    subtotal: entry.subtotal,
    taxAmount: entry.taxAmount,
    grandTotal: entry.grandTotal,
    currencyCode: entry.currencyCode,
    draftClone: structuredClone(entry.draftClone),
  };
}

export function quoteVersionsToExtras(
  history: readonly QuoteVersionEntry[],
): QuoteVersionExtra[] {
  return history
    .slice(0, QUOTE_VERSION_HISTORY_LIMIT)
    .map(quoteVersionToExtra);
}

export function normalizePaymentSchedule(
  raw: unknown,
): OfferPaymentStage[] {
  if (!Array.isArray(raw)) return DEFAULT_OFFER_PRICING.paymentSchedule;
  const out: OfferPaymentStage[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const id =
      typeof o.id === "string" && o.id.trim()
        ? o.id.trim()
        : `pay-${out.length + 1}`;
    const label =
      typeof o.label === "string" && o.label.trim() ? o.label.trim() : "Stage";
    const pct =
      typeof o.pct === "number" && Number.isFinite(o.pct)
        ? Math.min(100, Math.max(0, o.pct))
        : 0;
    const dueLabel =
      typeof o.dueLabel === "string" ? o.dueLabel : "";
    out.push({ id, label, pct, dueLabel });
  }
  return out;
}

/** Resolve deposit + schedule amounts from a grand total. */
export function resolvePaymentPlan(
  grandTotal: number,
  pricing: Partial<OfferPricingState>,
): {
  deposit: number;
  depositLabel: string;
  stages: { label: string; amount: number; dueLabel: string; pct: number }[];
} {
  const total = Math.max(0, grandTotal);
  const depositAmount =
    typeof pricing.depositAmount === "number" && pricing.depositAmount > 0
      ? pricing.depositAmount
      : (total * (pricing.depositPct ?? 0)) / 100;
  const deposit = Math.min(total, Math.max(0, depositAmount));
  const schedule = normalizePaymentSchedule(pricing.paymentSchedule);
  const stages = schedule.map((s) => ({
    label: s.label,
    pct: s.pct,
    dueLabel: s.dueLabel,
    amount: (total * s.pct) / 100,
  }));
  return {
    deposit,
    depositLabel:
      pricing.depositAmount && pricing.depositAmount > 0
        ? "Deposit (fixed)"
        : `Deposit (${pricing.depositPct ?? 0}%)`,
    stages,
  };
}

/** Merge shop localStorage + project offer price-book layers. */
export function resolveQuotePriceBookOverrides(
  projectOverrides?: CatalogPriceBookOverrides | null,
  shopOverrides?: CatalogPriceBookOverrides | null,
): PriceBookOverrides {
  const shop = shopOverrides ?? loadCatalogPriceBook().overrides;
  return mergePriceBookLayers(shop, projectOverrides ?? {});
}

/** Price-book info view for a catalog article (list / net / gross or UNKNOWN). */
export function getArticlePriceBookInfo(
  code: string,
  opts?: {
    catalogListPrice?: number | null;
    projectOverrides?: CatalogPriceBookOverrides | null;
    shopOverrides?: CatalogPriceBookOverrides | null;
    taxPct?: number;
    currencyCode?: string;
  },
): PriceBookInfoView {
  const catalogList =
    opts?.catalogListPrice !== undefined
      ? opts.catalogListPrice
      : (resolveCatalogListPrice(code) ?? null);
  const overrides = resolveQuotePriceBookOverrides(
    opts?.projectOverrides,
    opts?.shopOverrides,
  );
  return buildPriceBookInfo({
    code,
    catalogListPrice: catalogList,
    overrides,
    taxPct: opts?.taxPct ?? DEFAULT_QUOTE_TAX_PCT,
    currencyCode: opts?.currencyCode ?? "EUR",
  });
}

/** Side-by-side Browser compare row (dims / price / options / finishes). */
export interface CatalogCompareRow {
  code: string;
  description: string;
  article: CatalogArticle | null;
  width: number | null;
  height: number | null;
  depth: number | null;
  dimsLabel: string;
  unitType: string;
  purpose: string;
  doors: number | null;
  drawers: number | null;
  optionsLabel: string;
  bodyColor: string | null;
  finishes: CatalogFinish[];
  finishesLabel: string;
  price: PriceBookInfoView;
  userFavourite: boolean;
  sharedFavourite: boolean;
}

/**
 * Build compare-table rows for pinned Browser codes.
 * Honesty: local/demo catalog + price-book — not live supplier CMC.
 */
export function buildCatalogCompareRows(
  codes: readonly string[],
  opts?: {
    resolveArticle?: (code: string) => CatalogArticle | null;
    projectOverrides?: CatalogPriceBookOverrides | null;
    shopOverrides?: CatalogPriceBookOverrides | null;
    taxPct?: number;
    currencyCode?: string;
    userFavourites?: ReadonlySet<string> | Iterable<string>;
    sharedFavourites?: ReadonlySet<string> | Iterable<string>;
  },
): CatalogCompareRow[] {
  const userFav =
    opts?.userFavourites instanceof Set
      ? opts.userFavourites
      : new Set(opts?.userFavourites ?? []);
  const sharedFav =
    opts?.sharedFavourites instanceof Set
      ? opts.sharedFavourites
      : new Set(opts?.sharedFavourites ?? []);
  const resolve =
    opts?.resolveArticle ??
    ((code: string) => CATALOG_ARTICLES.find((a) => a.code === code) ?? null);

  return codes.map((code) => {
    const article = resolve(code);
    const price = getArticlePriceBookInfo(code, {
      catalogListPrice: article
        ? (resolveCatalogListPrice(article) ?? null)
        : (resolveCatalogListPrice(code) ?? null),
      projectOverrides: opts?.projectOverrides,
      shopOverrides: opts?.shopOverrides,
      taxPct: opts?.taxPct,
      currencyCode: opts?.currencyCode,
    });
    const finishes = article ? suggestFinishesForArticle(article) : [];
    const width = article?.width ?? null;
    const height = article?.height ?? null;
    const depth = article?.depth ?? null;
    const dimsLabel =
      width != null && height != null && depth != null
        ? `${width} × ${height} × ${depth} mm`
        : "UNKNOWN";
    const unitType = article?.unitType ?? "—";
    const purpose = article?.purpose ?? "—";
    const doors = article?.doors ?? null;
    const drawers = article?.drawers ?? null;
    const optionsLabel = [
      unitType !== "—" ? unitType : null,
      purpose !== "—" ? purpose : null,
      doors != null ? `${doors} door${doors === 1 ? "" : "s"}` : null,
      drawers != null ? `${drawers} drawer${drawers === 1 ? "" : "s"}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      code,
      description: article?.description?.replace(/\.$/, "") || code,
      article,
      width,
      height,
      depth,
      dimsLabel,
      unitType,
      purpose,
      doors,
      drawers,
      optionsLabel: optionsLabel || "—",
      bodyColor: article?.color ?? null,
      finishes,
      finishesLabel: finishes.length
        ? finishes.map((f) => f.id).join(", ")
        : "—",
      price,
      userFavourite: userFav.has(code),
      sharedFavourite: sharedFav.has(code),
    };
  });
}

export function currencySymbol(code: string): string {
  return CURRENCY_SYMBOLS[code] ?? `${code} `;
}

export function formatOfferMoney(amount: number, currencyCode = "EUR"): string {
  try {
    return formatMoneyLocalized(amount, currencyCode, getQuoteLocale());
  } catch {
    return formatCatalogListPrice(amount, currencySymbol(currencyCode));
  }
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

function finiteOr(n: number, fallback = 0): number {
  return Number.isFinite(n) ? n : fallback;
}

function lineNet(unitPrice: number, qty: number, discountPct: number): number {
  return unitPrice * qty * (1 - clampPct(discountPct) / 100);
}

/** Gross − net for one line (unit already offset-adjusted). */
function computeLineDiscountAmount(
  unitPrice: number,
  qty: number,
  discountPct: number,
): number {
  const gross = unitPrice * qty;
  return Math.max(0, gross - lineNet(unitPrice, qty, discountPct));
}

/** Sum of per-line discount amounts after offsets. */
export function sumLineDiscountAmounts(
  lines: readonly SceneQuoteLine[],
): number {
  let sum = 0;
  for (const line of lines) {
    if (line.source === "reminder") continue;
    const base = line.unitPrice ?? 0;
    const adjusted = applyPriceOffsets(
      base,
      line.offsetPct,
      line.offsetFixed,
    );
    sum += computeLineDiscountAmount(adjusted, line.qty, line.discountPct);
  }
  return sum;
}

function cabinetNeedsWorktop(
  cab: SceneObject,
  objects: readonly SceneObject[],
): boolean {
  if (!isBaseCabinetLike(cab)) return false;
  if (cab.kind !== "cabinet" && cab.kind !== "island") return false;
  const cabAabb = {
    minX: Math.min(cab.x, cab.x + cab.width),
    maxX: Math.max(cab.x, cab.x + cab.width),
    minY: Math.min(cab.y, cab.y + cab.depth),
    maxY: Math.max(cab.y, cab.y + cab.depth),
  };
  // Prefer footprint overlap with any worktop AABB (rotation-agnostic soft check).
  return !objects.some((o) => {
    if (o.kind !== "worktop") return false;
    const wt = {
      minX: Math.min(o.x, o.x + o.width) - 40,
      maxX: Math.max(o.x, o.x + o.width) + 40,
      minY: Math.min(o.y, o.y + o.depth) - 40,
      maxY: Math.max(o.y, o.y + o.depth) + 40,
    };
    return !(
      cabAabb.maxX < wt.minX ||
      cabAabb.minX > wt.maxX ||
      cabAabb.maxY < wt.minY ||
      cabAabb.minY > wt.maxY
    );
  });
}

/**
 * Scene quote lines with missing / zero unit price (design-check suite).
 * Reused by Design → Check design…; not dismissible reminders.
 */
export function detectZeroPriceQuoteLines(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
  wallFeatures: readonly WallFeature[] = [],
): SceneQuoteLine[] {
  return buildQuoteLinesFromScene(objects, pricing, wallFeatures).filter(
    (line) =>
      line.source === "scene" &&
      (!line.priced || line.unitPrice == null || line.unitPrice === 0),
  );
}

/**
 * Detect dismissible quote reminders for missing worktops / plinths and
 * overdue / upcoming follow-up dates.
 */
export function detectQuoteReminders(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
  todayIso: string = new Date().toISOString().slice(0, 10),
): QuoteReminder[] {
  const dismissed = new Set(pricing.dismissedReminderIds ?? []);
  const reminders: QuoteReminder[] = [];

  const baseCabs = objects.filter(
    (o) =>
      (o.kind === "cabinet" || o.kind === "island") && isBaseCabinetLike(o),
  );
  const missingWorktop = baseCabs.filter((c) => cabinetNeedsWorktop(c, objects));
  if (missingWorktop.length > 0) {
    const id = "missing_worktop";
    if (!dismissed.has(id)) {
      reminders.push({
        id,
        kind: "missing_worktop",
        message: `${missingWorktop.length} base unit${
          missingWorktop.length === 1 ? "" : "s"
        } missing worktop coverage`,
        objectIds: missingWorktop.map((c) => c.id),
        action: "generate_worktop",
      });
    }
  }

  const missingPlinth = baseCabs.filter(
    (c) => !hasCoveringFor(objects as SceneObject[], "plinth", c.id),
  );
  if (missingPlinth.length > 0) {
    const id = "missing_plinth";
    if (!dismissed.has(id)) {
      reminders.push({
        id,
        kind: "missing_plinth",
        message: `${missingPlinth.length} base unit${
          missingPlinth.length === 1 ? "" : "s"
        } missing plinth / covering`,
        objectIds: missingPlinth.map((c) => c.id),
        action: "generate_plinth",
      });
    }
  }

  const wallCabs = objects.filter(
    (o) =>
      (o.kind === "cabinet" || o.kind === "island") && isWallCabinetLike(o),
  );
  const missingCornice = wallCabs.filter(
    (c) => !hasCoveringFor(objects as SceneObject[], "cornice", c.id),
  );
  if (missingCornice.length > 0) {
    const id = "missing_cornice";
    if (!dismissed.has(id)) {
      reminders.push({
        id,
        kind: "missing_cornice",
        message: `${missingCornice.length} wall unit${
          missingCornice.length === 1 ? "" : "s"
        } missing cornice run`,
        objectIds: missingCornice.map((c) => c.id),
        action: "generate_cornice",
      });
    }
  }
  const missingPelmet = wallCabs.filter(
    (c) => !hasCoveringFor(objects as SceneObject[], "lightPelmet", c.id),
  );
  if (missingPelmet.length > 0) {
    const id = "missing_pelmet";
    if (!dismissed.has(id)) {
      reminders.push({
        id,
        kind: "missing_pelmet",
        message: `${missingPelmet.length} wall unit${
          missingPelmet.length === 1 ? "" : "s"
        } missing light pelmet run`,
        objectIds: missingPelmet.map((c) => c.id),
        action: "generate_pelmet",
      });
    }
  }

  const followUp = pricing.followUpDate ?? null;
  if (followUp && !dismissed.has("follow_up")) {
    const due = followUp <= todayIso;
    reminders.push({
      id: "follow_up",
      kind: "follow_up",
      message: due
        ? `Follow-up due ${followUp}${
            pricing.reminderNotes?.trim()
              ? ` — ${pricing.reminderNotes.trim()}`
              : ""
          }`
        : `Follow-up scheduled ${followUp}`,
      objectIds: [],
    });
  } else if (
    (pricing.reminderNotes ?? "").trim() &&
    !dismissed.has("follow_up_notes")
  ) {
    reminders.push({
      id: "follow_up_notes",
      kind: "follow_up",
      message: `Reminder: ${pricing.reminderNotes!.trim()}`,
      objectIds: [],
    });
  }

  return reminders;
}

/** Build reminder-suggested BOM lines (not included in priced Offer totals). */
export function buildReminderSuggestedLines(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
): SceneQuoteLine[] {
  const reminders = detectQuoteReminders(objects, {
    ...pricing,
    // Suggested lines ignore dismissals so CSV can still flag them.
    dismissedReminderIds: [],
  }).filter(
    (r) =>
      r.kind === "missing_worktop" ||
      r.kind === "missing_plinth" ||
      r.kind === "missing_cornice" ||
      r.kind === "missing_pelmet",
  );
  const lines: SceneQuoteLine[] = [];
  for (const rem of reminders) {
    if (rem.kind === "missing_worktop") {
      const code = "WT-SUG";
      const unitPrice = resolveCatalogListPrice("WT38") ?? undefined;
      lines.push({
        code,
        description: `Suggested worktop for ${rem.objectIds.length} base unit(s)`,
        qty: rem.objectIds.length,
        unitPrice,
        discountPct: 0,
        notes: "reminder-suggested",
        lineTotal: 0,
        priced: false,
        objectIds: [...rem.objectIds],
        source: "reminder",
        offsetPct: 0,
        offsetFixed: 0,
      });
    } else if (rem.kind === "missing_plinth") {
      const code = "PL-SUG";
      const unitPrice = resolveCatalogListPrice("PL100") ?? undefined;
      lines.push({
        code,
        description: `Suggested plinth for ${rem.objectIds.length} base unit(s)`,
        qty: rem.objectIds.length,
        unitPrice,
        discountPct: 0,
        notes: "reminder-suggested",
        lineTotal: 0,
        priced: false,
        objectIds: [...rem.objectIds],
        source: "reminder",
        offsetPct: 0,
        offsetFixed: 0,
      });
    } else if (rem.kind === "missing_cornice") {
      const code = "CN-SUG";
      const unitPrice = resolveCatalogListPrice("CN60") ?? undefined;
      lines.push({
        code,
        description: `Suggested cornice run for ${rem.objectIds.length} wall unit(s)`,
        qty: rem.objectIds.length,
        unitPrice,
        discountPct: 0,
        notes: "reminder-suggested",
        lineTotal: 0,
        priced: false,
        objectIds: [...rem.objectIds],
        source: "reminder",
        offsetPct: 0,
        offsetFixed: 0,
      });
    } else if (rem.kind === "missing_pelmet") {
      const code = "LP-SUG";
      const unitPrice = resolveCatalogListPrice("LP80") ?? undefined;
      lines.push({
        code,
        description: `Suggested light pelmet run for ${rem.objectIds.length} wall unit(s)`,
        qty: rem.objectIds.length,
        unitPrice,
        discountPct: 0,
        notes: "reminder-suggested",
        lineTotal: 0,
        priced: false,
        objectIds: [...rem.objectIds],
        source: "reminder",
        offsetPct: 0,
        offsetFixed: 0,
      });
    }
  }
  return lines;
}

/**
 * Build live quote lines from scene objects, aggregating by SKU/code and
 * resolving unit prices from price-book (shop/project) then catalog list.
 * Applies per-line offsets. Honesty: local overrides — not manufacturer sync.
 */
export function buildQuoteLinesFromScene(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
  wallFeatures: readonly WallFeature[] = [],
): SceneQuoteLine[] {
  const lineDiscountPct = pricing.lineDiscountPct ?? {};
  const lineNotes = pricing.lineNotes ?? {};
  const lineOffsetPct = pricing.lineOffsetPct ?? {};
  const lineOffsetFixed = pricing.lineOffsetFixed ?? {};
  const priceBook = resolveQuotePriceBookOverrides(pricing.priceBookOverrides);
  const map = new Map<string, SceneQuoteLine>();

  const resolveUnit = (code: string): number | undefined =>
    resolveUnitPriceFromPriceBook(code, resolveCatalogListPrice(code), priceBook);

  const bumpLine = (
    code: string,
    qtyAdd: number,
    objectId: string,
    description: string,
    noteExtra: string,
    opts: string[],
  ) => {
    const prev = map.get(code);
    if (prev) {
      prev.qty += qtyAdd;
      prev.objectIds.push(objectId);
      const base = prev.unitPrice ?? 0;
      const adjusted = applyPriceOffsets(
        base,
        prev.offsetPct,
        prev.offsetFixed,
      );
      prev.lineTotal = lineNet(adjusted, prev.qty, prev.discountPct);
      if (noteExtra && !prev.notes.includes(noteExtra)) {
        prev.notes = [prev.notes, noteExtra].filter(Boolean).join("; ");
      }
      if (opts.length) {
        const merged = new Set([...(prev.optionCodes ?? []), ...opts]);
        prev.optionCodes = [...merged].sort();
      }
      return;
    }
    const catalog = CATALOG_ARTICLES.find((a) => a.code === code);
    const unitPrice = resolveUnit(code);
    const discountPct = clampPct(lineDiscountPct[code] ?? 0);
    const userNotes = lineNotes[code] ?? "";
    const optNote = opts.join(" · ");
    const notes = [userNotes, optNote, noteExtra].filter(Boolean).join("; ");
    const offsetPct = finiteOr(lineOffsetPct[code] ?? 0);
    const offsetFixed = finiteOr(lineOffsetFixed[code] ?? 0);
    const adjusted =
      unitPrice != null
        ? applyPriceOffsets(unitPrice, offsetPct, offsetFixed)
        : 0;
    map.set(code, {
      code,
      description:
        description ||
        catalog?.description ||
        code,
      qty: qtyAdd,
      unitPrice,
      discountPct,
      notes,
      lineTotal: lineNet(adjusted, qtyAdd, discountPct),
      priced: unitPrice != null,
      objectIds: [objectId],
      source: "scene",
      offsetPct,
      offsetFixed,
      ...(opts.length ? { optionCodes: opts } : {}),
    });
  };

  const edgeSplashLookup = [
    ...worktopEdgeSplashArticles(),
    ...worktopEdgeSplashCatalogArticles().map((r) => ({
      code: r.code,
      description: r.description,
      listPrice: r.listPrice,
    })),
    ...worktopCutoutCatalogArticles().map((r) => ({
      code: r.code,
      description: r.description,
      listPrice: r.listPrice,
    })),
  ];

  for (const o of objects) {
    const code = (o.sku ?? o.id).trim() || o.id;
    const opts = optionCodesForObject(o, objects);
    const catalog = CATALOG_ARTICLES.find((a) => a.code === code);
    const baseDesc =
      o.description?.trim() ||
      catalog?.description ||
      o.name ||
      code;
    const description = `${baseDesc}${formatOptionCodesSuffix(o, objects)}`;
    bumpLine(code, 1, o.id, description, "", opts);

    for (const assoc of o.associatedProducts ?? []) {
      const assocCode = assoc.code.trim();
      if (!assocCode) continue;
      const qty = Math.max(1, Math.floor(assoc.qty) || 1);
      const assocDesc =
        assoc.description?.trim() ||
        CATALOG_ARTICLES.find((a) => a.code === assocCode)?.description ||
        assocCode;
      bumpLine(
        assocCode,
        qty,
        o.id,
        assocDesc,
        `assoc ${assoc.role} ← ${code}`,
        [],
      );
    }

    // Edge profile / splash catalogue codes as separate BOM lines (W9-B).
    if (o.kind === "worktop") {
      for (const edgeCode of worktopEdgeSplashBomCodes(o)) {
        const row = edgeSplashLookup.find((a) => a.code === edgeCode);
        const label =
          o.edgeProfile?.code === edgeCode
            ? o.edgeProfile.label
            : o.splash?.code === edgeCode
              ? o.splash.label
              : undefined;
        bumpLine(
          edgeCode,
          1,
          o.id,
          row?.description || label || edgeCode,
          `worktop option ← ${code}`,
          [],
        );
      }
      // Sink/hob cut-out library codes (Wave 11).
      for (const cutCode of worktopCutoutBomCodes(o)) {
        const cut = (o.cutouts ?? []).find((c) => c.code === cutCode);
        const row = edgeSplashLookup.find((a) => a.code === cutCode);
        bumpLine(
          cutCode,
          1,
          o.id,
          row?.description || cut?.label || cutCode,
          `worktop cut-out ← ${code}`,
          [],
        );
      }
    }
  }

  for (const f of wallFeatures) {
    const code = (f.sku ?? "").trim();
    if (!code) continue;
    // Wall skirting: linear metres; other wall features stay unit-count.
    const qty =
      f.kind === "wallSkirting"
        ? Math.max(0.01, Math.round((f.widthMm / 1000) * 100) / 100)
        : 1;
    const prev = map.get(code);
    if (prev) {
      prev.qty += qty;
      prev.objectIds.push(f.id);
      const base = prev.unitPrice ?? 0;
      const adjusted = applyPriceOffsets(
        base,
        prev.offsetPct,
        prev.offsetFixed,
      );
      prev.lineTotal = lineNet(adjusted, prev.qty, prev.discountPct);
      continue;
    }
    const catalog = CATALOG_ARTICLES.find((a) => a.code === code);
    const description =
      f.description?.trim() ||
      catalog?.description ||
      f.name ||
      code;
    const unitPrice = resolveUnit(code);
    const discountPct = clampPct(lineDiscountPct[code] ?? 0);
    const notes = lineNotes[code] ?? "";
    const offsetPct = finiteOr(lineOffsetPct[code] ?? 0);
    const offsetFixed = finiteOr(lineOffsetFixed[code] ?? 0);
    const adjusted =
      unitPrice != null
        ? applyPriceOffsets(unitPrice, offsetPct, offsetFixed)
        : 0;
    map.set(code, {
      code,
      description:
        f.kind === "wallSkirting"
          ? `${description} (${Math.round(f.widthMm)} mm run)`
          : description,
      qty,
      unitPrice,
      discountPct,
      notes,
      lineTotal: lineNet(adjusted, qty, discountPct),
      priced: unitPrice != null,
      objectIds: [f.id],
      source: "scene",
      offsetPct,
      offsetFixed,
    });
  }

  const recalcLine = (line: SceneQuoteLine) => {
    const base = line.unitPrice ?? 0;
    const adjusted = applyPriceOffsets(base, line.offsetPct, line.offsetFixed);
    line.lineTotal = lineNet(adjusted, line.qty, line.discountPct);
  };

  // Wave 13 · W13-H — optional covering linear-metre upgrade (no double-count).
  if (pricing.explodeBomCoverings) {
    for (const o of objects) {
      if (!isCoveringKind(o.kind)) continue;
      const code =
        (o.sku ?? coveringBomCode(o.kind)).trim() || coveringBomCode(o.kind);
      const linearQty = isCoveringRun(o)
        ? Math.max(0.01, Math.round((o.width / 1000) * 100) / 100)
        : 1;
      const label = coveringKindLabel(o.kind);
      const desc =
        o.description?.trim() ||
        CATALOG_ARTICLES.find((a) => a.code === code)?.description ||
        `${label} covering`;
      const prev = map.get(code);
      if (prev) {
        // Upgrade qty to linear metres when larger; never sum a second time.
        if (linearQty > prev.qty) {
          prev.qty = linearQty;
          recalcLine(prev);
        }
        if (!prev.objectIds.includes(o.id)) prev.objectIds.push(o.id);
        const note = "covering explode";
        if (!prev.notes.includes(note)) {
          prev.notes = [prev.notes, note].filter(Boolean).join("; ");
        }
        continue;
      }
      bumpLine(code, linearQty, o.id, desc, "covering explode", []);
    }
  }

  // Wave 13 · W13-H — optional hardware / fittings → offer lines.
  // Merge with associated products / scene codes; skip duplicates.
  if (pricing.explodeBomFittings) {
    for (const part of explodeHardwareFittingsForQuote(objects)) {
      const prev = map.get(part.code);
      if (prev) {
        const skipNote = "fittings explode skipped (already on BOM)";
        if (!prev.notes.includes(skipNote)) {
          prev.notes = [prev.notes, skipNote].filter(Boolean).join("; ");
        }
        for (const oid of part.objectIds) {
          if (!prev.objectIds.includes(oid)) prev.objectIds.push(oid);
        }
        continue;
      }
      const firstId = part.objectIds[0] ?? part.code;
      bumpLine(
        part.code,
        part.qty,
        firstId,
        part.description,
        part.note,
        [],
      );
      const created = map.get(part.code);
      if (created) {
        for (const oid of part.objectIds.slice(1)) {
          if (!created.objectIds.includes(oid)) created.objectIds.push(oid);
        }
      }
    }
  }

  return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
}

function pricingToQuoteExtras(
  pricing: Partial<OfferPricingState>,
  versionHistory?: readonly QuoteVersionEntry[],
): OfferQuoteExtras {
  const extras: OfferQuoteExtras = {
    reminderNotes: pricing.reminderNotes ?? "",
    followUpDate: pricing.followUpDate ?? null,
    dismissedReminderIds: [...(pricing.dismissedReminderIds ?? [])],
    globalOffsetPct: finiteOr(pricing.globalOffsetPct ?? 0),
    globalOffsetFixed: finiteOr(pricing.globalOffsetFixed ?? 0),
    lineOffsetPct: { ...(pricing.lineOffsetPct ?? {}) },
    lineOffsetFixed: { ...(pricing.lineOffsetFixed ?? {}) },
    lineDiscountPct: { ...(pricing.lineDiscountPct ?? {}) },
    explodeBomFittings: pricing.explodeBomFittings === true,
    explodeBomCoverings: pricing.explodeBomCoverings === true,
  };
  if (versionHistory && versionHistory.length > 0) {
    extras.versionHistory = quoteVersionsToExtras(versionHistory);
  }
  return extras;
}

export function quoteExtrasToPricingPatch(
  extras: OfferQuoteExtras | undefined | null,
): Partial<OfferPricingState> {
  if (!extras) return {};
  return {
    reminderNotes: extras.reminderNotes ?? "",
    followUpDate: extras.followUpDate ?? null,
    dismissedReminderIds: [...(extras.dismissedReminderIds ?? [])],
    globalOffsetPct: finiteOr(extras.globalOffsetPct ?? 0),
    globalOffsetFixed: finiteOr(extras.globalOffsetFixed ?? 0),
    lineOffsetPct: { ...(extras.lineOffsetPct ?? {}) },
    lineOffsetFixed: { ...(extras.lineOffsetFixed ?? {}) },
    lineDiscountPct: { ...(extras.lineDiscountPct ?? {}) },
    explodeBomFittings: extras.explodeBomFittings === true,
    explodeBomCoverings: extras.explodeBomCoverings === true,
  };
}

/**
 * Build a live @studiocad/pricing Offer from scene + pricing knobs
 * (discounts, currency, validity, line notes, calculator offsets).
 */
export function buildPricingOffer(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
): Offer {
  const taxPct = Number.isFinite(pricing.taxPct)
    ? Math.max(0, pricing.taxPct!)
    : DEFAULT_QUOTE_TAX_PCT;
  const offer = createEmptyOffer(taxPct / 100);
  offer.currencyCode =
    typeof pricing.currencyCode === "string" && pricing.currencyCode.trim()
      ? pricing.currencyCode.trim().toUpperCase()
      : "EUR";
  offer.validUntil = pricing.validUntil ?? null;
  offer.customerDiscount = Math.max(0, pricing.customerDiscount ?? 0);

  const lines = buildQuoteLinesFromScene(objects, pricing);
  for (const line of lines) {
    const base = line.unitPrice ?? 0;
    const unitPrice = applyPriceOffsets(
      base,
      line.offsetPct,
      line.offsetFixed,
    );
    addOfferLine(offer, {
      id: createEntityId(`offer-${line.code}`),
      articleCode: line.code,
      description: line.description,
      qty: line.qty,
      unitPrice,
      unitCost: line.unitPrice != null ? line.unitPrice * 0.6 : undefined,
      discountPct: line.discountPct,
      notes: line.notes || undefined,
    });
  }

  // Line nets → then global calculator offsets via additionalCostSales.
  offer.recalcTotals();
  offer.additionalCostSales = computeGlobalOffsetAmount(
    offer.subtotal,
    pricing.globalOffsetPct ?? 0,
    pricing.globalOffsetFixed ?? 0,
  );

  const totalDiscount = Math.max(0, pricing.totalDiscount ?? 0);
  if (totalDiscount > 0) updateTotalDiscount(offer, totalDiscount, "replace");
  else offer.recalcTotals();
  return offer;
}

/** Snapshot suitable for workspace.offer / .scproj.offer (includes quoteExtras). */
export function capturePricingOfferSnapshot(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
  options?: { versionHistory?: readonly QuoteVersionEntry[] },
): OfferSnapshot {
  return withQuoteExtras(
    captureOffer(buildPricingOffer(objects, pricing)),
    pricingToQuoteExtras(pricing, options?.versionHistory),
  );
}

/** Subtotal + tax + grand total via pricing Offer helpers. */
export function computeQuoteTotals(
  lines: readonly SceneQuoteLine[],
  taxPct: number = DEFAULT_QUOTE_TAX_PCT,
  pricing: Partial<OfferPricingState> = {},
  suggestedLines: readonly SceneQuoteLine[] = [],
): SceneQuoteTotals {
  const currencyCode = pricing.currencyCode ?? "EUR";
  const rate = Number.isFinite(taxPct) ? Math.max(0, taxPct) / 100 : 0;
  const offer = createEmptyOffer(rate);
  offer.currencyCode = currencyCode;
  offer.validUntil = pricing.validUntil ?? null;
  offer.customerDiscount = Math.max(0, pricing.customerDiscount ?? 0);
  for (const line of lines) {
    const base = line.unitPrice ?? 0;
    const unitPrice = applyPriceOffsets(
      base,
      line.offsetPct,
      line.offsetFixed,
    );
    addOfferLine(offer, {
      id: createEntityId(`quote-${line.code}`),
      articleCode: line.code,
      description: line.description,
      qty: line.qty,
      unitPrice,
      unitCost: line.unitPrice != null ? line.unitPrice * 0.6 : undefined,
      discountPct: line.discountPct,
      notes: line.notes || undefined,
    });
  }
  offer.recalcTotals();
  const globalOffsetAmount = computeGlobalOffsetAmount(
    offer.subtotal,
    pricing.globalOffsetPct ?? 0,
    pricing.globalOffsetFixed ?? 0,
  );
  offer.additionalCostSales = globalOffsetAmount;
  const totalDiscount = Math.max(0, pricing.totalDiscount ?? 0);
  if (totalDiscount > 0) updateTotalDiscount(offer, totalDiscount, "replace");
  else offer.recalcTotals();
  const margin = calculateOfferMargin(offer);
  return {
    lines: [...lines],
    suggestedLines: [...suggestedLines],
    pricedCount: lines.filter((l) => l.priced).length,
    subtotal: offer.subtotal,
    lineDiscountAmount: sumLineDiscountAmounts(lines),
    totalDiscount: offer.totalDiscount,
    globalOffsetAmount,
    taxPct: Number.isFinite(taxPct) ? Math.max(0, taxPct) : 0,
    taxAmount: offer.vat,
    grandTotal: offer.grandTotal,
    currencyCode,
    marginPercent: margin?.percent ?? null,
    marginAmount: margin?.amount ?? null,
  };
}

/** Convenience: lines + totals from scene in one call. */
export function computeSceneQuote(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
): SceneQuoteTotals {
  const taxPct = pricing.taxPct ?? DEFAULT_QUOTE_TAX_PCT;
  const lines = buildQuoteLinesFromScene(objects, pricing);
  const suggested = buildReminderSuggestedLines(objects, pricing);
  return computeQuoteTotals(lines, taxPct, pricing, suggested);
}

function csvCell(value: string | number): string {
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Build CSV text for quote lines + totals (flags reminder-suggested rows). */
export function quoteTotalsToCsv(
  totals: SceneQuoteTotals,
  projectName = "studiocad-quote",
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): { fileName: string; csv: string } {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const rows: string[] = [
    [
      t("csvSource"),
      t("csvCode"),
      t("csvDescription"),
      t("csvQuantity"),
      t("csvUnitPrice"),
      t("csvDiscountPct"),
      t("csvOffsetPct"),
      t("csvOffsetFixed"),
      t("csvNotes"),
      t("csvLineTotal"),
    ].join(","),
  ];
  const allLines = [...totals.lines, ...totals.suggestedLines];
  for (const line of allLines) {
    const base = line.unitPrice ?? 0;
    const adjusted = applyPriceOffsets(
      base,
      line.offsetPct,
      line.offsetFixed,
    );
    rows.push(
      [
        csvCell(line.source),
        csvCell(line.code),
        csvCell(line.description),
        csvCell(line.qty),
        csvCell(
          line.priced && line.unitPrice != null
            ? line.unitPrice.toFixed(2)
            : line.unitPrice != null
              ? line.unitPrice.toFixed(2)
              : "",
        ),
        csvCell(line.discountPct.toFixed(2)),
        csvCell(line.offsetPct.toFixed(2)),
        csvCell(line.offsetFixed.toFixed(2)),
        csvCell(line.notes),
        csvCell(
          line.source === "reminder"
            ? ""
            : line.priced
              ? lineNet(adjusted, line.qty, line.discountPct).toFixed(2)
              : "",
        ),
      ].join(","),
    );
  }
  rows.push(
    [
      "",
      "",
      t("csvSubtotal"),
      "",
      "",
      "",
      "",
      "",
      "",
      totals.subtotal.toFixed(2),
    ].join(","),
  );
  if (totals.lineDiscountAmount > 0) {
    rows.push(
      [
        "",
        "",
        t("csvLineDiscount"),
        "",
        "",
        "",
        "",
        "",
        "",
        totals.lineDiscountAmount.toFixed(2),
      ].join(","),
    );
  }
  if (totals.globalOffsetAmount !== 0) {
    rows.push(
      [
        "",
        "",
        t("csvGlobalOffset"),
        "",
        "",
        "",
        "",
        "",
        "",
        totals.globalOffsetAmount.toFixed(2),
      ].join(","),
    );
  }
  if (totals.totalDiscount > 0) {
    rows.push(
      [
        "",
        "",
        t("csvDiscount"),
        "",
        "",
        "",
        "",
        "",
        "",
        totals.totalDiscount.toFixed(2),
      ].join(","),
    );
  }
  rows.push(
    [
      "",
      "",
      `${t("csvTax")}_${totals.taxPct.toFixed(2)}pct`,
      "",
      "",
      "",
      "",
      "",
      "",
      totals.taxAmount.toFixed(2),
    ].join(","),
  );
  rows.push(
    [
      "",
      "",
      t("csvGrandTotal"),
      "",
      "",
      "",
      "",
      "",
      "",
      totals.grandTotal.toFixed(2),
    ].join(","),
  );
  if (totals.marginPercent != null) {
    rows.push(
      [
        "",
        "",
        `${t("csvMargin")}_${totals.marginPercent.toFixed(2)}pct`,
        "",
        "",
        "",
        "",
        "",
        "",
        (totals.marginAmount ?? 0).toFixed(2),
      ].join(","),
    );
  }

  const base = projectName
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "studiocad-quote";
  return {
    fileName: `${base}-quote.csv`,
    csv: `${rows.join("\r\n")}\r\n`,
  };
}

/** Build JSON payload for quote export (includes reminders + offsets). */
export function quoteTotalsToJson(
  totals: SceneQuoteTotals,
  projectName = "studiocad-quote",
  pricing: Partial<OfferPricingState> = {},
): { fileName: string; json: string } {
  const payload = {
    projectName,
    currency: totals.currencyCode,
    taxPct: totals.taxPct,
    lineDiscountAmount: totals.lineDiscountAmount,
    lineDiscountPct: pricing.lineDiscountPct ?? {},
    totalDiscount: totals.totalDiscount,
    globalOffsetPct: pricing.globalOffsetPct ?? 0,
    globalOffsetFixed: pricing.globalOffsetFixed ?? 0,
    globalOffsetAmount: totals.globalOffsetAmount,
    reminderNotes: pricing.reminderNotes ?? "",
    followUpDate: pricing.followUpDate ?? null,
    lines: totals.lines.map((l) => ({
      source: l.source,
      code: l.code,
      description: l.description,
      qty: l.qty,
      unitPrice: l.unitPrice ?? null,
      discountPct: l.discountPct,
      offsetPct: l.offsetPct,
      offsetFixed: l.offsetFixed,
      notes: l.notes || null,
      lineTotal: l.priced ? l.lineTotal : null,
      priced: l.priced,
      objectIds: l.objectIds,
    })),
    suggestedLines: totals.suggestedLines.map((l) => ({
      source: l.source,
      code: l.code,
      description: l.description,
      qty: l.qty,
      unitPrice: l.unitPrice ?? null,
      notes: l.notes || null,
      objectIds: l.objectIds,
    })),
    subtotal: totals.subtotal,
    taxAmount: totals.taxAmount,
    grandTotal: totals.grandTotal,
    marginPercent: totals.marginPercent,
    marginAmount: totals.marginAmount,
    pricedCount: totals.pricedCount,
    exportedAt: new Date().toISOString(),
  };
  const base = projectName
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "studiocad-quote";
  return {
    fileName: `${base}-quote.json`,
    json: `${JSON.stringify(payload, null, 2)}\n`,
  };
}

function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** Trigger browser download of quote CSV. */
export function exportQuoteCsv(
  totals: SceneQuoteTotals,
  projectName?: string,
): string {
  const { fileName, csv } = quoteTotalsToCsv(totals, projectName);
  downloadBlob(fileName, new Blob([csv], { type: "text/csv;charset=utf-8" }));
  return fileName;
}

/** Trigger browser download of quote JSON. */
export function exportQuoteJson(
  totals: SceneQuoteTotals,
  projectName?: string,
  pricing?: Partial<OfferPricingState>,
): string {
  const { fileName, json } = quoteTotalsToJson(
    totals,
    projectName,
    pricing,
  );
  downloadBlob(
    fileName,
    new Blob([json], { type: "application/json;charset=utf-8" }),
  );
  return fileName;
}

/** Commit a calculator-field string into a finite number (fallback on invalid). */
export function commitCalculatorField(
  raw: string,
  fallback = 0,
): number {
  const parsed = parseCalculatorExpression(raw);
  return parsed != null ? parsed : fallback;
}

/* —— Wave 5 · supplier order CSV pack + combined multi-alt quotations —— */

function sanitizeFileBase(projectName: string, fallback: string): string {
  return (
    projectName
      .replace(/[^\w.-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || fallback
  );
}

/** One supplier-order row (codes / qty / options) for CSV pack export. */
export interface SupplierOrderCsvLine {
  code: string;
  description: string;
  qty: number;
  unitPrice: number;
  options: string;
  status?: string;
  supplier?: string;
}

/** Build order lines suitable for supplier CSV from quote BOM (+ optional order status). */
export function buildSupplierOrderLinesFromQuote(
  quoteLines: readonly SceneQuoteLine[],
  options?: {
    statusesByCode?: Record<string, string>;
    supplier?: string;
    /** When set, only include these article codes. */
    selectedCodes?: ReadonlySet<string>;
  },
): SupplierOrderCsvLine[] {
  const supplier = options?.supplier ?? "WINNER Demo";
  const selected = options?.selectedCodes;
  const statuses = options?.statusesByCode ?? {};
  const out: SupplierOrderCsvLine[] = [];
  for (const line of quoteLines) {
    if (line.source === "reminder") continue;
    if (selected && selected.size > 0 && !selected.has(line.code)) continue;
    const opts =
      (line.optionCodes && line.optionCodes.length > 0
        ? line.optionCodes.join(";")
        : "") ||
      (line.notes && !line.notes.startsWith("reminder")
        ? line.notes
        : "");
    out.push({
      code: line.code,
      description: line.description,
      qty: line.qty,
      unitPrice: line.unitPrice ?? 0,
      options: opts,
      status: statuses[line.code],
      supplier,
    });
  }
  return out;
}

/** Build supplier order rows from Ordering module lines (+ options map from quote). */
export function buildSupplierOrderLinesFromOrder(
  orderLines: readonly {
    id: string;
    code: string;
    description: string;
    qty: number;
    unitPrice: number;
    status: string;
  }[],
  options?: {
    optionsByCode?: Record<string, string>;
    supplier?: string;
    selectedIds?: ReadonlySet<string>;
  },
): SupplierOrderCsvLine[] {
  const supplier = options?.supplier ?? "WINNER Demo";
  const optsMap = options?.optionsByCode ?? {};
  const selected = options?.selectedIds;
  return orderLines
    .filter((l) => !selected || selected.size === 0 || selected.has(l.id))
    .map((l) => ({
      code: l.code,
      description: l.description,
      qty: l.qty,
      unitPrice: l.unitPrice,
      options: optsMap[l.code] ?? "",
      status: l.status,
      supplier,
    }));
}

/** Supplier order lines CSV (codes, qty, options). */
export function supplierOrderLinesToCsv(
  lines: readonly SupplierOrderCsvLine[],
  projectName = "studiocad-order",
): { fileName: string; csv: string } {
  const rows: string[] = [
    "supplier,code,description,quantity,options,unit_price,line_total,status",
  ];
  for (const line of lines) {
    rows.push(
      [
        csvCell(line.supplier ?? ""),
        csvCell(line.code),
        csvCell(line.description),
        csvCell(line.qty),
        csvCell(line.options),
        csvCell(line.unitPrice.toFixed(2)),
        csvCell((line.qty * line.unitPrice).toFixed(2)),
        csvCell(line.status ?? ""),
      ].join(","),
    );
  }
  const base = sanitizeFileBase(projectName, "studiocad-order");
  return {
    fileName: `${base}-supplier-order.csv`,
    csv: `${rows.join("\r\n")}\r\n`,
  };
}

/** Exploded options CSV (one row per code × option token). */
export function supplierOrderOptionsToCsv(
  lines: readonly SupplierOrderCsvLine[],
  projectName = "studiocad-order",
): { fileName: string; csv: string } {
  const rows: string[] = ["code,option,quantity"];
  for (const line of lines) {
    const tokens = line.options
      .split(/[;|,]/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) {
      rows.push([csvCell(line.code), "", csvCell(line.qty)].join(","));
      continue;
    }
    for (const opt of tokens) {
      rows.push(
        [csvCell(line.code), csvCell(opt), csvCell(line.qty)].join(","),
      );
    }
  }
  const base = sanitizeFileBase(projectName, "studiocad-order");
  return {
    fileName: `${base}-order-options.csv`,
    csv: `${rows.join("\r\n")}\r\n`,
  };
}

/**
 * Download a local supplier order CSV pack (order + options).
 * Honesty: no EANCOM / EDI — browser CSV downloads only.
 */
export function exportSupplierOrderCsvPack(
  lines: readonly SupplierOrderCsvLine[],
  projectName = "studiocad-order",
): string[] {
  const order = supplierOrderLinesToCsv(lines, projectName);
  const opts = supplierOrderOptionsToCsv(lines, projectName);
  downloadBlob(
    order.fileName,
    new Blob([order.csv], { type: "text/csv;charset=utf-8" }),
  );
  downloadBlob(
    opts.fileName,
    new Blob([opts.csv], { type: "text/csv;charset=utf-8" }),
  );
  return [order.fileName, opts.fileName];
}

/** One design alternative contributing to a combined quotation. */
export interface AlternativeQuoteSource {
  id: string;
  name: string;
  lines: SceneQuoteLine[];
  totals: SceneQuoteTotals;
}

export type CombinedQuoteMode = "sum" | "side_by_side";

/** Merge selected alternative quote lines by article code (qty summed). */
export function mergeAlternativeQuotesSum(
  sources: readonly AlternativeQuoteSource[],
  pricing: Partial<OfferPricingState> = {},
): SceneQuoteTotals {
  const map = new Map<string, SceneQuoteLine>();
  for (const src of sources) {
    for (const line of src.lines) {
      if (line.source === "reminder") continue;
      const prev = map.get(line.code);
      if (!prev) {
        map.set(line.code, {
          ...line,
          objectIds: [...line.objectIds],
          optionCodes: line.optionCodes ? [...line.optionCodes] : undefined,
          notes: [line.notes, src.name].filter(Boolean).join(" · "),
        });
        continue;
      }
      prev.qty += line.qty;
      prev.objectIds.push(...line.objectIds);
      if (line.optionCodes?.length) {
        const merged = new Set([
          ...(prev.optionCodes ?? []),
          ...line.optionCodes,
        ]);
        prev.optionCodes = [...merged].sort();
      }
      const base = prev.unitPrice ?? 0;
      const adjusted = applyPriceOffsets(
        base,
        prev.offsetPct,
        prev.offsetFixed,
      );
      prev.lineTotal = lineNet(adjusted, prev.qty, prev.discountPct);
      prev.notes = [prev.notes, src.name].filter(Boolean).join(" · ");
    }
  }
  const merged = [...map.values()].sort((a, b) =>
    a.code.localeCompare(b.code),
  );
  const taxPct = pricing.taxPct ?? DEFAULT_QUOTE_TAX_PCT;
  return computeQuoteTotals(merged, taxPct, pricing);
}

/** Combined quotation CSV — sum (single BOM) or side-by-side qty/total columns. */
export function combinedQuoteToCsv(
  sources: readonly AlternativeQuoteSource[],
  mode: CombinedQuoteMode,
  projectName = "studiocad-combined",
  pricing: Partial<OfferPricingState> = {},
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): { fileName: string; csv: string } {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const base = sanitizeFileBase(projectName, "studiocad-combined");
  if (mode === "sum") {
    const totals = mergeAlternativeQuotesSum(sources, pricing);
    const { csv } = quoteTotalsToCsv(totals, `${base}-sum`, locale);
    return { fileName: `${base}-combined-sum.csv`, csv };
  }

  const codes = new Set<string>();
  for (const src of sources) {
    for (const line of src.lines) {
      if (line.source !== "reminder") codes.add(line.code);
    }
  }
  const sortedCodes = [...codes].sort((a, b) => a.localeCompare(b));
  const header = [
    t("csvCode"),
    t("csvDescription"),
    ...sources.flatMap((s) => [
      `${s.name}_${t("csvQuantity")}`,
      `${s.name}_${t("csvUnitPrice")}`,
      `${s.name}_${t("csvLineTotal")}`,
    ]),
  ];
  const rows: string[] = [header.map(csvCell).join(",")];
  for (const code of sortedCodes) {
    let description = code;
    const cells: (string | number)[] = [code, ""];
    for (const src of sources) {
      const line = src.lines.find(
        (l) => l.code === code && l.source !== "reminder",
      );
      if (line) {
        description = line.description;
        cells.push(
          line.qty,
          line.unitPrice != null ? line.unitPrice.toFixed(2) : "",
          line.lineTotal.toFixed(2),
        );
      } else {
        cells.push("", "", "");
      }
    }
    cells[1] = description;
    rows.push(cells.map(csvCell).join(","));
  }
  // Totals row
  const totalCells: (string | number)[] = ["", t("csvGrandTotalLabel")];
  for (const src of sources) {
    totalCells.push("", "", src.totals.grandTotal.toFixed(2));
  }
  rows.push(totalCells.map(csvCell).join(","));
  return {
    fileName: `${base}-combined-sidebyside.csv`,
    csv: `${rows.join("\r\n")}\r\n`,
  };
}

/** Trigger browser download of combined multi-alternative quote CSV. */
export function exportCombinedQuoteCsv(
  sources: readonly AlternativeQuoteSource[],
  mode: CombinedQuoteMode,
  projectName?: string,
  pricing?: Partial<OfferPricingState>,
): string {
  const { fileName, csv } = combinedQuoteToCsv(
    sources,
    mode,
    projectName,
    pricing,
  );
  downloadBlob(fileName, new Blob([csv], { type: "text/csv;charset=utf-8" }));
  return fileName;
}

/** Optional shop / salesperson stamp for quote print sheets (local org prefs). */
export interface QuotePrintOrgMeta {
  orgName?: string;
  shopCode?: string;
  salespersonName?: string;
  salespersonId?: string | null;
}

/** Format org / shop / salesperson line for print meta. */
export function formatQuotePrintOrgLine(
  meta?: QuotePrintOrgMeta | null,
): string {
  if (!meta) return "";
  const parts: string[] = [];
  const org = meta.orgName?.trim();
  const code = meta.shopCode?.trim();
  const sales = meta.salespersonName?.trim();
  if (org) parts.push(org);
  if (code) parts.push(`Shop ${code}`);
  if (sales) parts.push(`Sales: ${sales}`);
  else if (meta.salespersonId) parts.push(`Sales: ${meta.salespersonId}`);
  return parts.join(" · ");
}

/**
 * Quote totals table rows — line disc / global offset / offer discount / tax /
 * margin (when set) / grand total. Shared by print-batch, tech-pack quote,
 * combined multi-alt print, and email quote HTML so all stay aligned with
 * SceneQuoteTotals from quoteModel (Wave 12 · Lane 24).
 */
export function buildQuoteTotalsTableHtml(
  totals: Pick<
    SceneQuoteTotals,
    | "subtotal"
    | "lineDiscountAmount"
    | "globalOffsetAmount"
    | "totalDiscount"
    | "taxPct"
    | "taxAmount"
    | "marginPercent"
    | "marginAmount"
    | "grandTotal"
  >,
  t: (key: Parameters<typeof quotePrintT>[0]) => string,
  money: (n: number) => string,
  /** Optional id prefix when multiple totals tables share a page (combined side-by-side). */
  idPrefix = "quote-totals",
): string {
  const id = (suffix: string) => `${idPrefix}${suffix ? `-${suffix}` : ""}`;
  return `<table class="totals" id="${escapeHtml(id("table"))}" data-testid="quote-totals-table">
      <tr id="${escapeHtml(id("subtotal"))}"><td>${escapeHtml(t("subtotal"))}</td><td>${money(totals.subtotal)}</td></tr>
      ${
        totals.lineDiscountAmount > 0
          ? `<tr id="${escapeHtml(id("line-discounts"))}"><td>${escapeHtml(t("lineDiscounts"))}</td><td>−${money(totals.lineDiscountAmount)}</td></tr>`
          : ""
      }
      ${
        totals.globalOffsetAmount
          ? `<tr id="${escapeHtml(id("global-offset"))}"><td>${escapeHtml(t("globalOffset"))}</td><td>${
              totals.globalOffsetAmount >= 0 ? "+" : ""
            }${money(totals.globalOffsetAmount)}</td></tr>`
          : ""
      }
      ${
        totals.totalDiscount > 0
          ? `<tr id="${escapeHtml(id("discount"))}"><td>${escapeHtml(t("discount"))}</td><td>−${money(totals.totalDiscount)}</td></tr>`
          : ""
      }
      <tr id="${escapeHtml(id("tax"))}"><td>${escapeHtml(t("tax"))} (${totals.taxPct.toFixed(1)}%)</td><td>${money(totals.taxAmount)}</td></tr>
      ${
        totals.marginPercent != null
          ? `<tr id="${escapeHtml(id("margin"))}"><td>${escapeHtml(t("margin"))}</td><td>${money(totals.marginAmount ?? 0)} (${totals.marginPercent.toFixed(1)}%)</td></tr>`
          : ""
      }
      <tr id="${escapeHtml(id("grand"))}"><td>${escapeHtml(t("grandTotal"))}</td><td>${money(totals.grandTotal)}</td></tr>
    </table>`;
}

/**
 * Deposit / payment schedule block for quote sheets (W9-D Offer schedule).
 * Shared by print-batch, tech-pack quote, combined multi-alt print, and email
 * quote HTML (Wave 12 · Lane 32). Empty when no deposit/stages.
 * Labels via quoteLocalePacks / quotePrintT (Wave 12 · Lane 19).
 */
export function buildQuotePaymentScheduleHtml(
  grandTotal: number,
  pricing: Partial<OfferPricingState> | undefined,
  money: (n: number) => string,
  locale: QuoteLocaleId = getActiveQuoteLocale(),
  /** Optional id prefix when multiple schedules share a page (combined side-by-side). */
  idPrefix = "quote-payment-schedule",
): string {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const plan = resolvePaymentPlan(grandTotal, {
    ...pricing,
    depositPct: pricing?.depositPct,
    depositAmount: pricing?.depositAmount,
    paymentSchedule: pricing?.paymentSchedule,
  });
  if (plan.deposit <= 0 && plan.stages.length === 0) return "";
  const depositLabel =
    pricing?.depositAmount && pricing.depositAmount > 0
      ? t("depositFixed")
      : `${t("deposit")} (${pricing?.depositPct ?? 0}%)`;
  const stageRows = plan.stages
    .map(
      (s) => `<tr data-payment-stage="${escapeHtml(s.label)}">
            <td>${escapeHtml(s.label)}</td>
            <td>${s.pct.toFixed(1)}${escapeHtml(t("payPct"))}</td>
            <td>${money(s.amount)}</td>
            <td>${escapeHtml(s.dueLabel || "—")}</td>
          </tr>`,
    )
    .join("");
  const isDefault = idPrefix === "quote-payment-schedule";
  const sectionId = idPrefix;
  const honestyId = isDefault ? "quote-payment-honesty" : `${idPrefix}-honesty`;
  const tableId = isDefault
    ? "quote-payment-schedule-table"
    : `${idPrefix}-table`;
  const depositId = isDefault
    ? "quote-payment-deposit"
    : `${idPrefix}-deposit`;
  return `<section id="${escapeHtml(sectionId)}" class="quote-payment-schedule" data-testid="quote-payment-schedule">
      <h2>${escapeHtml(t("paymentSchedule"))}</h2>
      <p class="meta" id="${escapeHtml(honestyId)}">${escapeHtml(t("honestyPayment"))}</p>
      <table id="${escapeHtml(tableId)}">
        <thead><tr><th>${escapeHtml(t("payStage"))}</th><th>${escapeHtml(t("payPct"))}</th><th>${escapeHtml(t("payAmount"))}</th><th>${escapeHtml(t("payDue"))}</th></tr></thead>
        <tbody>
          <tr id="${escapeHtml(depositId)}" data-payment-stage="deposit">
            <td>${escapeHtml(depositLabel)}</td>
            <td>—</td>
            <td>${money(plan.deposit)}</td>
            <td>${escapeHtml(t("depositDue"))}</td>
          </tr>
          ${stageRows}
        </tbody>
      </table>
    </section>`;
}

/** Browser print/HTML sheet for combined quotation (sum or side-by-side). */
export function printCombinedQuote(
  sources: readonly AlternativeQuoteSource[],
  mode: CombinedQuoteMode,
  projectName = "StudioCAD",
  pricing: Partial<OfferPricingState> = {},
  locale: QuoteLocaleId = getActiveQuoteLocale(),
  orgMeta?: QuotePrintOrgMeta | null,
): void {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const currency = pricing.currencyCode ?? "EUR";
  const money = (n: number) => formatOfferMoney(n, currency);
  const orgLine = formatQuotePrintOrgLine(orgMeta);
  const title =
    mode === "sum"
      ? `${t("combinedSumTitle")} — ${projectName}`
      : `${t("combinedSideTitle")} — ${projectName}`;

  let body: string;
  if (mode === "sum") {
    const totals = mergeAlternativeQuotesSum(sources, pricing);
    const linesHtml = totals.lines
      .map(
        (l) =>
          `<tr><td>${escapeHtml(l.code)}</td><td>${escapeHtml(l.description)}</td><td>${l.qty}</td><td>${l.discountPct.toFixed(1)}</td><td>${l.unitPrice != null ? money(l.unitPrice) : "—"}</td><td>${money(l.lineTotal)}</td></tr>`,
      )
      .join("");
    body = `
      <p>${escapeHtml(t("alternatives"))}: ${escapeHtml(sources.map((s) => s.name).join(", "))}</p>
      <table><thead><tr><th>${escapeHtml(t("code"))}</th><th>${escapeHtml(t("description"))}</th><th>${escapeHtml(t("qty"))}</th><th>${escapeHtml(t("discPct"))}</th><th>${escapeHtml(t("unit"))}</th><th>${escapeHtml(t("total"))}</th></tr></thead>
      <tbody>${linesHtml || `<tr><td colspan=6>${escapeHtml(t("noLines"))}</td></tr>`}</tbody></table>
      ${buildQuoteTotalsTableHtml(totals, t, money)}
      ${buildQuotePaymentScheduleHtml(totals.grandTotal, pricing, money, locale)}`;
  } else {
    const codes = [
      ...new Set(
        sources.flatMap((s) =>
          s.lines.filter((l) => l.source !== "reminder").map((l) => l.code),
        ),
      ),
    ].sort((a, b) => a.localeCompare(b));
    const head = `<tr><th>${escapeHtml(t("code"))}</th><th>${escapeHtml(t("description"))}</th>${sources
      .map((s) => `<th colspan="2">${escapeHtml(s.name)}</th>`)
      .join("")}</tr>
      <tr><th></th><th></th>${sources
        .map(
          () =>
            `<th>${escapeHtml(t("qty"))}</th><th>${escapeHtml(t("total"))}</th>`,
        )
        .join("")}</tr>`;
    const rows = codes
      .map((code) => {
        let desc = code;
        const cells = sources
          .map((src) => {
            const line = src.lines.find((l) => l.code === code);
            if (line) {
              desc = line.description;
              return `<td>${line.qty}</td><td>${money(line.lineTotal)}</td>`;
            }
            return "<td></td><td></td>";
          })
          .join("");
        return `<tr><td>${escapeHtml(code)}</td><td>${escapeHtml(desc)}</td>${cells}</tr>`;
      })
      .join("");
    const foot = `<tr><td></td><td><strong>${escapeHtml(t("grandTotal"))}</strong></td>${sources
      .map(
        (s) =>
          `<td></td><td><strong>${money(s.totals.grandTotal)}</strong></td>`,
      )
      .join("")}</tr>`;
    const perAltTotals = sources
      .map(
        (s, i) =>
          `<section class="alt-totals" id="combined-alt-totals-${i}" data-alt-id="${escapeHtml(s.id)}">
            <h2>${escapeHtml(s.name)}</h2>
            ${buildQuoteTotalsTableHtml(s.totals, t, money, `quote-totals-alt-${i}`)}
            ${buildQuotePaymentScheduleHtml(s.totals.grandTotal, pricing, money, locale, `quote-payment-schedule-alt-${i}`)}
          </section>`,
      )
      .join("");
    body = `<table><thead>${head}</thead><tbody>${rows}${foot}</tbody></table>${perAltTotals}`;
  }

  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) return;
  w.document.open();
  w.document.write(`<!doctype html><html lang="${locale}"><head><title>${escapeHtml(title)}</title>
    <style>
      body{font:12px/1.4 system-ui,sans-serif;padding:1.25rem;color:#1a1a1a}
      h1{font-size:1.1rem;margin:0 0 .75rem}
      h2{font-size:1rem;margin:1rem 0 .35rem}
      table{border-collapse:collapse;width:100%;margin:.75rem 0}
      th,td{border:1px solid #bbb;padding:.25rem .4rem;text-align:left}
      th{background:#f0f2f5}
      .totals{margin-top:.75rem;width:16rem}
      .totals td{border:0;padding:.2rem .35rem}
      .totals td:last-child{text-align:right;font-weight:600}
      .quote-payment-schedule{margin-top:1rem}
      .quote-payment-schedule h2{margin:0 0 .35rem;font-size:1rem}
      .quote-payment-schedule .meta{font-size:8pt;color:#666;text-align:left;margin:0 0 .5rem}
      @media print{body{padding:0}}
    </style></head><body>
    <h1>${escapeHtml(title)}</h1>
    ${orgLine ? `<p>${escapeHtml(orgLine)}</p>` : ""}
    ${body}
    <p style="color:#666;font-size:11px">${escapeHtml(t("honestyCombined"))} · single-shop org stamp</p>
  </body></html>`);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 100);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* —— Wave 8 · sales-order HTML/print + CSV pack (local; no EANCOM) —— */

/** Customer block for sales-order print / CSV. */
export interface SalesOrderCustomerBlock {
  name: string;
  email: string;
  phone: string;
  address: string;
  company: string;
}

/** Input for sales-order HTML / CSV pack (distinct from Wave 5 supplier CSV). */
export interface SalesOrderPrintInput {
  id: string;
  status: string;
  lines: readonly {
    id: string;
    code: string;
    description: string;
    qty: number;
    unitPrice: number;
    status: string;
  }[];
  createdAt: string;
  updatedAt: string;
  acceptedAt?: string | null;
  sentAt?: string | null;
  acceptanceNote?: string;
  sourceOfferSnapshotAt?: string | null;
  customer: SalesOrderCustomerBlock;
  optionsByCode?: Record<string, string>;
  projectName?: string;
  currencyCode?: string;
  statusHistory?: readonly { status: string; at: string; note?: string }[];
  /** Local org / shop / salesperson stamp (not Flex multi-tenant). */
  orgMeta?: QuotePrintOrgMeta | null;
}

/** Build sales-order summary HTML (print / PDF view). */
export function buildSalesOrderHtml(input: SalesOrderPrintInput): string {
  const currency = input.currencyCode ?? "EUR";
  const money = (n: number) => formatOfferMoney(n, currency);
  const project = input.projectName?.trim() || "StudioCAD";
  const title = `Sales order — ${project}`;
  const optsMap = input.optionsByCode ?? {};
  let subtotal = 0;
  const rows = input.lines
    .map((l) => {
      const lineTotal = l.qty * l.unitPrice;
      subtotal += lineTotal;
      const opts = optsMap[l.code] || "";
      return `<tr>
        <td>${escapeHtml(l.code)}</td>
        <td>${escapeHtml(l.description)}</td>
        <td>${l.qty}</td>
        <td>${escapeHtml(opts || "—")}</td>
        <td>${money(l.unitPrice)}</td>
        <td>${money(lineTotal)}</td>
        <td>${escapeHtml(l.status)}</td>
      </tr>`;
    })
    .join("");
  const c = input.customer;
  const customerBlock = `
    <section class="customer">
      <h2>Customer</h2>
      <p><strong>${escapeHtml(c.name || "—")}</strong>${
        c.company ? ` · ${escapeHtml(c.company)}` : ""
      }</p>
      <p>${escapeHtml(c.address || "—")}</p>
      <p>${escapeHtml(c.email || "—")} · ${escapeHtml(c.phone || "—")}</p>
    </section>`;
  const history =
    input.statusHistory && input.statusHistory.length > 0
      ? `<section class="audit"><h2>Status audit</h2><ul>${input.statusHistory
          .map(
            (h) =>
              `<li><code>${escapeHtml(h.status)}</code> · ${escapeHtml(
                new Date(h.at).toLocaleString(),
              )}${h.note ? ` — ${escapeHtml(h.note)}` : ""}</li>`,
          )
          .join("")}</ul></section>`
      : "";
  const orgLine = formatQuotePrintOrgLine(input.orgMeta);
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
    <style>
      body{font:12px/1.45 system-ui,sans-serif;padding:1.25rem;color:#1a1a1a;max-width:920px;margin:0 auto}
      h1{font-size:1.15rem;margin:0 0 .35rem}
      h2{font-size:.95rem;margin:1rem 0 .35rem;color:#333}
      .meta{color:#555;margin:0 0 .75rem}
      table{border-collapse:collapse;width:100%;margin:.5rem 0}
      th,td{border:1px solid #bbb;padding:.28rem .4rem;text-align:left;vertical-align:top}
      th{background:#f0f2f5}
      .customer p{margin:.15rem 0}
      .totals{margin-top:.75rem}
      .honesty{color:#666;font-size:11px;margin-top:1.25rem}
      @media print{body{padding:0} .honesty{color:#888}}
    </style></head><body>
    <h1>${escapeHtml(title)}</h1>
    ${orgLine ? `<p class="meta">${escapeHtml(orgLine)}</p>` : ""}
    <p class="meta">Order <strong>${escapeHtml(input.id)}</strong> · Status
      <strong>${escapeHtml(input.status)}</strong><br/>
      Created ${escapeHtml(new Date(input.createdAt).toLocaleString())}
      ${
        input.acceptedAt
          ? ` · Accepted ${escapeHtml(new Date(input.acceptedAt).toLocaleString())}`
          : ""
      }
      ${
        input.sentAt
          ? ` · Sent ${escapeHtml(new Date(input.sentAt).toLocaleString())}`
          : ""
      }
      ${
        input.sourceOfferSnapshotAt
          ? `<br/>Source quote snapshot ${escapeHtml(
              new Date(input.sourceOfferSnapshotAt).toLocaleString(),
            )}`
          : ""
      }
      ${
        input.acceptanceNote
          ? `<br/>Note: ${escapeHtml(input.acceptanceNote)}`
          : ""
      }
    </p>
    ${customerBlock}
    <h2>Lines</h2>
    <table>
      <thead><tr><th>Code</th><th>Description</th><th>Qty</th><th>Options</th><th>Unit</th><th>Line</th><th>Status</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="7">No lines</td></tr>`}</tbody>
    </table>
    <p class="totals"><strong>Lines</strong> ${input.lines.length} ·
      <strong>Subtotal</strong> ${money(subtotal)}</p>
    ${history}
    <p class="honesty">Local sales-order pack only — browser HTML/print/CSV. No EANCOM / EDI transmission.</p>
    </body></html>`;
}

/** Open print dialog for sales-order HTML pack. */
export function printSalesOrder(input: SalesOrderPrintInput): void {
  const html = buildSalesOrderHtml(input);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    const base = sanitizeFileBase(input.projectName ?? "studiocad-order", "studiocad-order");
    downloadBlob(
      `${base}-sales-order.html`,
      new Blob([html], { type: "text/html;charset=utf-8" }),
    );
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 150);
}

/** Sales-order lines CSV (customer + codes/qty/options) — not supplier pack. */
export function salesOrderToCsv(
  input: SalesOrderPrintInput,
): { fileName: string; csv: string } {
  const optsMap = input.optionsByCode ?? {};
  const c = input.customer;
  const rows: string[] = [
    "order_id,status,accepted_at,customer_name,customer_company,customer_email,customer_phone,customer_address,code,description,quantity,options,unit_price,line_total,line_status",
  ];
  for (const line of input.lines) {
    rows.push(
      [
        csvCell(input.id),
        csvCell(input.status),
        csvCell(input.acceptedAt ?? ""),
        csvCell(c.name),
        csvCell(c.company),
        csvCell(c.email),
        csvCell(c.phone),
        csvCell(c.address),
        csvCell(line.code),
        csvCell(line.description),
        csvCell(line.qty),
        csvCell(optsMap[line.code] ?? ""),
        csvCell(line.unitPrice.toFixed(2)),
        csvCell((line.qty * line.unitPrice).toFixed(2)),
        csvCell(line.status),
      ].join(","),
    );
  }
  const base = sanitizeFileBase(input.projectName ?? "studiocad-order", "studiocad-order");
  return {
    fileName: `${base}-sales-order.csv`,
    csv: `${rows.join("\r\n")}\r\n`,
  };
}

/**
 * Download sales-order HTML + CSV pack (local).
 * Does not replace Wave 5 supplier CSV pack.
 */
export function exportSalesOrderPack(input: SalesOrderPrintInput): string[] {
  const html = buildSalesOrderHtml(input);
  const csv = salesOrderToCsv(input);
  const base = sanitizeFileBase(input.projectName ?? "studiocad-order", "studiocad-order");
  const htmlName = `${base}-sales-order.html`;
  downloadBlob(htmlName, new Blob([html], { type: "text/html;charset=utf-8" }));
  downloadBlob(
    csv.fileName,
    new Blob([csv.csv], { type: "text/csv;charset=utf-8" }),
  );
  return [htmlName, csv.fileName];
}

/**
 * One-click: print sales-order HTML and download CSV pack.
 * Supplier CSV remains a separate export.
 */
export function printAndExportSalesOrderPack(
  input: SalesOrderPrintInput,
): string[] {
  printSalesOrder(input);
  const csv = salesOrderToCsv(input);
  downloadBlob(
    csv.fileName,
    new Blob([csv.csv], { type: "text/csv;charset=utf-8" }),
  );
  return [csv.fileName];
}
