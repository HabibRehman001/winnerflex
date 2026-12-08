/**
 * Pricing / offer engine — docs/specs/project-pricing.md
 * RE: iso_re_artifacts/BINARY_RE_WINPRJ_WINPRICE.md §3
 */

import {
  createEntityId,
  type EntityId,
  type QuoteLine,
} from "@studiocad/shared";
import {
  createProfitAmounts,
  getMarginValue,
  type CostSalesPrice,
  type MarginStep,
  type ProfitSettings,
} from "./profit.js";

export type { CostSalesPrice, MarginStep, ProfitSettings } from "./profit.js";
export {
  createMarginStepArray,
  createProfitAmounts,
  getMarginValue,
  getMinSalesPrice,
} from "./profit.js";

export type OfferLine = QuoteLine;

export type OfferGetCode =
  | "cust_discount"
  | "additional_cost_sales"
  | "vat_group_sum"
  | "vat_group_sum_vat"
  | "subtotal"
  | number;

export interface QuotationSetup {
  totalDiscount: number;
  /** Dirty/flag dword; clear bit 1 (mask ~0x2) on discount update */
  flags: number;
}

export interface OfferData {
  getSetup(create: boolean): QuotationSetup;
}

export interface SupplierPrintFilter {
  supplier?: string;
  printItemGroup?: unknown;
  sortOrder?: number;
}

export interface OfferItemGroup {
  id: string;
  lines: OfferLine[];
  subtotal: number;
  recalcTotals(): void;
}

export interface Offer {
  id: EntityId;
  lines: OfferLine[];
  /** Primary + optional side groups (RecalcTotals walks both). */
  primaryGroup: OfferItemGroup;
  sideGroups: OfferItemGroup[];
  totalDiscount: number;
  subtotal: number;
  vat: number;
  grandTotal: number;
  marginSteps: MarginStep[];
  customerDiscount: number;
  additionalCostSales: number;
  vatRate: number;
  /** ISO 4217 currency code (e.g. EUR, USD). */
  currencyCode: string;
  /** Offer validity end date (ISO date `YYYY-MM-DD`), or null when unset. */
  validUntil: string | null;
  data: OfferData;
  profitSettings: ProfitSettings;

  recalcTotals(): void;
  getViewValue(
    code: OfferGetCode,
    arg: number,
    _flag: boolean,
    _ctx?: unknown,
  ): number;
  getOrderPrintSubTotal(filter?: SupplierPrintFilter): number;
  updateTotalDiscount(
    value: number,
    additive: boolean,
    toleranceGate: boolean,
  ): number;
  distributeDiscount(recalc: boolean, _flag: boolean): void;
}

function createSetup(initial = 0): QuotationSetup {
  return { totalDiscount: initial, flags: 0 };
}

function createItemGroup(id: string, lines: OfferLine[]): OfferItemGroup {
  const group: OfferItemGroup = {
    id,
    lines,
    subtotal: 0,
    recalcTotals() {
      group.subtotal = group.lines.reduce((sum, line) => {
        const gross = line.qty * line.unitPrice;
        return sum + gross * (1 - line.discountPct / 100);
      }, 0);
    },
  };
  return group;
}

export function createEmptyOffer(vatRate = 0.2): Offer {
  let setup = createSetup(0);
  const lines: OfferLine[] = [];
  const primaryGroup = createItemGroup("primary", lines);

  const offer: Offer = {
    id: createEntityId(),
    lines,
    primaryGroup,
    sideGroups: [],
    totalDiscount: 0,
    subtotal: 0,
    vat: 0,
    grandTotal: 0,
    marginSteps: [],
    customerDiscount: 0,
    additionalCostSales: 0,
    vatRate,
    currencyCode: "EUR",
    validUntil: null,
    profitSettings: { useBandUplift: false, bands: [0, 0, 0, 0, 0] },
    data: {
      getSetup(create) {
        if (!setup && create) setup = createSetup(0);
        return setup;
      },
    },

    recalcTotals() {
      this.primaryGroup.recalcTotals();
      for (const g of this.sideGroups) g.recalcTotals();
      const groupSum =
        this.primaryGroup.subtotal +
        this.sideGroups.reduce((s, g) => s + g.subtotal, 0);
      const afterOfferDiscount = Math.max(
        0,
        groupSum + this.additionalCostSales - this.totalDiscount,
      );
      this.subtotal = groupSum;
      this.vat = afterOfferDiscount * this.vatRate;
      this.grandTotal = afterOfferDiscount + this.vat;
    },

    getViewValue(code, arg) {
      switch (code) {
        case "cust_discount":
          return this.customerDiscount;
        case "additional_cost_sales":
          return this.additionalCostSales;
        case "vat_group_sum":
          return this.subtotal;
        case "vat_group_sum_vat":
          return this.vat;
        case "subtotal":
          if (this.lines[arg]) {
            const line = this.lines[arg]!;
            return line.qty * line.unitPrice * (1 - line.discountPct / 100);
          }
          return this.subtotal;
        default:
          return 0;
      }
    },

    getOrderPrintSubTotal(filter) {
      if (filter) {
        if (filter.sortOrder !== undefined && filter.sortOrder < 0) return -1;
        if (filter.supplier === "") return -1;
      }
      this.recalcTotals();
      return this.subtotal;
    },

    updateTotalDiscount(value, additive, toleranceGate) {
      const s = this.data.getSetup(true);
      const delta = Math.abs(s.totalDiscount - value);
      if (
        toleranceGate &&
        delta < 0.1 &&
        !(additive && Math.abs(value) >= 0.1)
      ) {
        return -1;
      }
      const next = additive ? s.totalDiscount + value : value;
      if (!Number.isFinite(next)) return -1;
      s.totalDiscount = Math.max(0, next);
      s.flags = s.flags & ~0x2;
      this.totalDiscount = s.totalDiscount;
      this.distributeDiscount(true, false);
      return 0;
    },

    distributeDiscount(recalc) {
      this.totalDiscount = this.data.getSetup(true).totalDiscount;
      if (recalc) this.recalcTotals();
    },
  };

  return offer;
}

/** Alias kept for call sites that prefer createOffer naming. */
export const createOffer = createEmptyOffer;

/** Functional helpers kept for call sites that prefer immutable updates. */
export function recalcTotals(offer: Offer, vatRate = offer.vatRate): Offer {
  offer.vatRate = vatRate;
  offer.recalcTotals();
  return offer;
}

export function updateTotalDiscount(
  offer: Offer,
  amount: number,
  mode: "replace" | "add" = "replace",
): Offer {
  offer.updateTotalDiscount(amount, mode === "add", false);
  return offer;
}

export function addOfferLine(
  offer: Offer,
  line: Omit<OfferLine, "id"> & { id?: EntityId },
): Offer {
  offer.lines.push({
    id: line.id ?? createEntityId(),
    articleCode: line.articleCode,
    description: line.description,
    qty: line.qty,
    unitPrice: line.unitPrice,
    unitCost: line.unitCost,
    articleId: line.articleId,
    discountPct: line.discountPct,
    notes: line.notes,
  });
  offer.recalcTotals();
  return offer;
}

export function addSideGroup(offer: Offer, id: string): OfferItemGroup {
  const group = createItemGroup(id, []);
  offer.sideGroups.push(group);
  return group;
}

/** Convenience: compute margin for offer's step table. */
export function offerMarginValue(offer: Offer, amount: number): number {
  return getMarginValue(offer.marginSteps, amount);
}

/** Convenience: min sales using offer profit settings. */
export function offerMinSalesPrice(
  offer: Offer,
  percentOfBase: number,
  costSales: CostSalesPrice | null,
  extra = 0,
): number {
  return createProfitAmounts(offer.profitSettings).getMinSalesPrice(
    percentOfBase,
    costSales,
    extra,
  );
}

export function calculateOfferMargin(offer: Offer): { amount: number; percent: number } | null {
  const lines = [offer.primaryGroup, ...offer.sideGroups].flatMap((group) => group.lines);
  const netSales = Math.max(0, offer.subtotal + offer.additionalCostSales - offer.totalDiscount);
  if (lines.length === 0 || netSales === 0 || lines.some((line) => line.unitCost === undefined)) return null;
  const cost = lines.reduce((sum, line) => sum + line.qty * (line.unitCost ?? 0), 0);
  const amount = netSales - cost;
  return Number.isFinite(amount) ? { amount, percent: 100 * (amount / netSales) } : null;
}
