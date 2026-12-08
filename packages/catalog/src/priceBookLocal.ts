/**
 * Local catalog price-book persistence (localStorage).
 * Shape mirrors @studiocad/pricing PriceBookDocument (no package dep).
 * Honesty: shop overrides only — not manufacturer sync.
 */

/** Map of article code → unit price (ex-VAT / list-equivalent). */
export type LocalPriceBookOverrides = Record<string, number>;

export interface LocalPriceBookDocument {
  version: 1;
  currencyCode: string;
  overrides: LocalPriceBookOverrides;
  updatedAt: string;
}

export const CATALOG_PRICE_BOOK_STORAGE_KEY = "wf.catalog.pricebook.v1";

export const PRICE_BOOK_LOCAL_HONESTY =
  "Local price-book (localStorage) — not manufacturer CMC / BTR sync.";

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

export function createEmptyLocalPriceBook(
  currencyCode = "EUR",
): LocalPriceBookDocument {
  return {
    version: 1,
    currencyCode,
    overrides: {},
    updatedAt: new Date().toISOString(),
  };
}

export function parseLocalPriceBookDocument(
  raw: unknown,
): LocalPriceBookDocument | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const overridesRaw = obj.overrides;
  if (!overridesRaw || typeof overridesRaw !== "object") return null;
  const overrides: LocalPriceBookOverrides = {};
  for (const [k, v] of Object.entries(
    overridesRaw as Record<string, unknown>,
  )) {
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

export function stringifyLocalPriceBookDocument(
  book: LocalPriceBookDocument,
  pretty = true,
): string {
  return JSON.stringify(
    {
      version: 1 as const,
      currencyCode: book.currencyCode,
      overrides: book.overrides,
      updatedAt: book.updatedAt,
      honesty: PRICE_BOOK_LOCAL_HONESTY,
    },
    null,
    pretty ? 2 : undefined,
  );
}

export function loadLocalPriceBook(
  key = CATALOG_PRICE_BOOK_STORAGE_KEY,
): LocalPriceBookDocument {
  if (!storageAvailable()) return createEmptyLocalPriceBook();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return createEmptyLocalPriceBook();
    const parsed = parseLocalPriceBookDocument(JSON.parse(raw) as unknown);
    return parsed ?? createEmptyLocalPriceBook();
  } catch {
    return createEmptyLocalPriceBook();
  }
}

export function saveLocalPriceBook(
  book: LocalPriceBookDocument,
  key = CATALOG_PRICE_BOOK_STORAGE_KEY,
): boolean {
  if (!storageAvailable()) return false;
  try {
    localStorage.setItem(key, stringifyLocalPriceBookDocument(book, false));
    return true;
  } catch {
    return false;
  }
}

export function getLocalPriceBookOverrides(
  key = CATALOG_PRICE_BOOK_STORAGE_KEY,
): LocalPriceBookOverrides {
  return loadLocalPriceBook(key).overrides;
}

export function setLocalPriceBookOverride(
  code: string,
  unitPrice: number,
  key = CATALOG_PRICE_BOOK_STORAGE_KEY,
): LocalPriceBookDocument {
  const book = loadLocalPriceBook(key);
  const trimmed = code.trim();
  if (!trimmed || !Number.isFinite(unitPrice) || unitPrice < 0) return book;
  const next: LocalPriceBookDocument = {
    ...book,
    overrides: { ...book.overrides, [trimmed]: unitPrice },
    updatedAt: new Date().toISOString(),
  };
  saveLocalPriceBook(next, key);
  return next;
}

export function clearLocalPriceBookOverride(
  code: string,
  key = CATALOG_PRICE_BOOK_STORAGE_KEY,
): LocalPriceBookDocument {
  const book = loadLocalPriceBook(key);
  const trimmed = code.trim();
  if (!trimmed || !(trimmed in book.overrides)) return book;
  const overrides = { ...book.overrides };
  delete overrides[trimmed];
  const next: LocalPriceBookDocument = {
    ...book,
    overrides,
    updatedAt: new Date().toISOString(),
  };
  saveLocalPriceBook(next, key);
  return next;
}

export function downloadLocalPriceBookJson(
  book: LocalPriceBookDocument,
  fileName = "studiocad-price-book.json",
): boolean {
  if (typeof document === "undefined") return false;
  try {
    const blob = new Blob([stringifyLocalPriceBookDocument(book, true)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export function importLocalPriceBookJson(
  text: string,
  key = CATALOG_PRICE_BOOK_STORAGE_KEY,
):
  | { ok: true; book: LocalPriceBookDocument }
  | { ok: false; error: string } {
  try {
    const parsed = parseLocalPriceBookDocument(JSON.parse(text) as unknown);
    if (!parsed) return { ok: false, error: "Invalid price-book JSON" };
    saveLocalPriceBook(parsed, key);
    return { ok: true, book: parsed };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to parse price-book",
    };
  }
}
