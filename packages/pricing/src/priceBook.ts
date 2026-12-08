/**
 * Local catalog price-book — article code → unit price overrides.
 * Honesty: shop/local overrides only — not manufacturer CMC / BTR sync.
 */

/** Map of article code → unit price (ex-VAT / list-equivalent). */
export type PriceBookOverrides = Record<string, number>;

export interface PriceBookDocument {
  version: 1;
  currencyCode: string;
  overrides: PriceBookOverrides;
  updatedAt: string;
}

export type PriceBookPriceSource = "override" | "catalog" | "UNKNOWN";

/** List / net / gross view for a single catalog article. */
export interface PriceBookInfoView {
  code: string;
  currencyCode: string;
  /** Catalog list price before shop override (null → UNKNOWN). */
  list: number | null;
  /** Effective selling unit (override ?? list). */
  net: number | null;
  /** Net × (1 + taxPct/100). */
  gross: number | null;
  taxPct: number;
  source: PriceBookPriceSource;
  /** True when a local override is active for this code. */
  hasOverride: boolean;
  honesty: string;
}

export const PRICE_BOOK_HONESTY =
  "Local price-book only — not manufacturer CMC / BTR / automatic catalogue updates.";

export function createEmptyPriceBook(
  currencyCode = "EUR",
): PriceBookDocument {
  return {
    version: 1,
    currencyCode,
    overrides: {},
    updatedAt: new Date().toISOString(),
  };
}

/** Prefer project overrides, then shop/local overrides. */
export function mergePriceBookLayers(
  shop: PriceBookOverrides | null | undefined,
  project: PriceBookOverrides | null | undefined,
): PriceBookOverrides {
  return { ...(shop ?? {}), ...(project ?? {}) };
}

export function getPriceBookOverride(
  overrides: PriceBookOverrides | null | undefined,
  code: string,
): number | undefined {
  if (!overrides) return undefined;
  const raw = overrides[code];
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return undefined;
  }
  return raw;
}

/**
 * Resolve unit price: price-book override when set, else catalog list.
 * Returns undefined when neither is available (unpriced / UNKNOWN).
 */
export function resolveUnitPriceFromPriceBook(
  code: string,
  catalogListPrice: number | null | undefined,
  overrides?: PriceBookOverrides | null,
): number | undefined {
  const override = getPriceBookOverride(overrides, code);
  if (override != null) return override;
  if (
    typeof catalogListPrice === "number" &&
    Number.isFinite(catalogListPrice) &&
    catalogListPrice >= 0
  ) {
    return catalogListPrice;
  }
  return undefined;
}

export function buildPriceBookInfo(input: {
  code: string;
  catalogListPrice?: number | null;
  overrides?: PriceBookOverrides | null;
  taxPct?: number;
  currencyCode?: string;
}): PriceBookInfoView {
  const taxPct =
    typeof input.taxPct === "number" && Number.isFinite(input.taxPct)
      ? Math.max(0, input.taxPct)
      : 0;
  const currencyCode = input.currencyCode?.trim() || "EUR";
  const list =
    typeof input.catalogListPrice === "number" &&
    Number.isFinite(input.catalogListPrice)
      ? input.catalogListPrice
      : null;
  const override = getPriceBookOverride(input.overrides, input.code);
  const hasOverride = override != null;
  const net =
    override != null
      ? override
      : list != null
        ? list
        : null;
  const gross =
    net != null ? Math.round(net * (1 + taxPct / 100) * 100) / 100 : null;
  const source: PriceBookPriceSource = hasOverride
    ? "override"
    : list != null
      ? "catalog"
      : "UNKNOWN";

  return {
    code: input.code,
    currencyCode,
    list,
    net,
    gross,
    taxPct,
    source,
    hasOverride,
    honesty: PRICE_BOOK_HONESTY,
  };
}

export function setPriceBookOverride(
  book: PriceBookDocument,
  code: string,
  unitPrice: number,
): PriceBookDocument {
  const trimmed = code.trim();
  if (!trimmed || !Number.isFinite(unitPrice) || unitPrice < 0) return book;
  return {
    ...book,
    overrides: { ...book.overrides, [trimmed]: unitPrice },
    updatedAt: new Date().toISOString(),
  };
}

export function clearPriceBookOverride(
  book: PriceBookDocument,
  code: string,
): PriceBookDocument {
  const trimmed = code.trim();
  if (!trimmed || !(trimmed in book.overrides)) return book;
  const next = { ...book.overrides };
  delete next[trimmed];
  return {
    ...book,
    overrides: next,
    updatedAt: new Date().toISOString(),
  };
}

export function parsePriceBookDocument(
  raw: unknown,
): PriceBookDocument | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const overridesRaw = obj.overrides;
  if (!overridesRaw || typeof overridesRaw !== "object") return null;
  const overrides: PriceBookOverrides = {};
  for (const [k, v] of Object.entries(overridesRaw as Record<string, unknown>)) {
    if (typeof k !== "string" || !k.trim()) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) continue;
    overrides[k.trim()] = v;
  }
  const currencyCode =
    typeof obj.currencyCode === "string" && obj.currencyCode.trim()
      ? obj.currencyCode.trim()
      : "EUR";
  const updatedAt =
    typeof obj.updatedAt === "string" && obj.updatedAt
      ? obj.updatedAt
      : new Date().toISOString();
  return {
    version: 1,
    currencyCode,
    overrides,
    updatedAt,
  };
}

export function stringifyPriceBookDocument(
  book: PriceBookDocument,
  pretty = true,
): string {
  return JSON.stringify(
    {
      version: 1 as const,
      currencyCode: book.currencyCode,
      overrides: book.overrides,
      updatedAt: book.updatedAt,
      honesty: PRICE_BOOK_HONESTY,
    },
    null,
    pretty ? 2 : undefined,
  );
}
