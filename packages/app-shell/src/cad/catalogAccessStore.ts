/**
 * CadShell ProductAccess bridge — seeds the 259 RE Browser articles into
 * @studiocad/catalog ProductAccess (JSON / localStorage), not a sole inlined filter.
 *
 * Spec: docs/specs/catalog-json-seed.md, docs/specs/catalog-prodacc.md
 */

import { useRef, useSyncExternalStore } from "react";
import {
  articlesToCatalogJsonFile,
  catalogModule,
  clearCatalogArticlesLocalStorage,
  downloadCatalogJsonFile,
  getCatalogStatusSnapshot,
  loadCatalogArticlesFromLocalStorage,
  loadCatalogJsonIntoProductAccess,
  parseCatalogJson,
  resetToStubCatalogArticles,
  saveCatalogArticlesToLocalStorage,
  searchProductAccess,
  searchProductAccessByCode,
  type CatalogJsonLoadMode,
  type CatalogSource,
  type CatalogStatus,
  type ProductAccess,
} from "@studiocad/catalog";
import { createEntityId } from "@studiocad/shared";
import {
  ensureAssociationRulesLoaded,
  listAssociationRules,
  resetAssociationRulesToDemo,
  type CatalogAssociationRule,
} from "./catalogAssociations.js";
import {
  CATALOG_ARTICLES,
  CATALOG_COMPARE_MAX,
  articleMatchesBrowserTextQuery,
  articleMatchesKindChips,
  articleMatchesPriceRange,
  articleMatchesWidthRange,
  isWorktopArticle,
  loadCatalogCompareCodes,
  loadCatalogPriceBook,
  resolveCatalogListPrice,
  saveCatalogCompareCodes,
  type CatalogArticle,
  type CatalogCategory,
  type CatalogPriceBookOverrides,
  type CatalogPriceFilterBasis,
} from "./catalogBrowserData.js";
import type { SceneObjectKind } from "./sceneTypes.js";
import {
  getArticlePriceBookInfo,
  type PriceBookInfoView,
} from "./quoteModel.js";

export type CatalogAccessState = {
  ready: boolean;
  source: CatalogSource;
  status: CatalogStatus;
  /** Bumps when article list changes so React subscribers refresh. */
  revision: number;
};

type Listener = () => void;

const listeners = new Set<Listener>();

let productAccess: ProductAccess | null = null;
let state: CatalogAccessState = {
  ready: false,
  source: "stub",
  status: getCatalogStatusSnapshot(null),
  revision: 0,
};
let initPromise: Promise<ProductAccess | null> | null = null;

/** Placement / Browser metadata keyed by article code (259 RE seed). */
const placementByCode = new Map<string, CatalogArticle>(
  CATALOG_ARTICLES.map((a) => [a.code, a]),
);

function emit() {
  for (const l of listeners) l();
}

function setState(patch: Partial<CatalogAccessState>) {
  state = { ...state, ...patch };
  emit();
}

function bump(source?: CatalogSource) {
  setState({
    ready: !!productAccess?.isServicesReady(),
    source: source ?? state.source,
    status: getCatalogStatusSnapshot(productAccess),
    revision: state.revision + 1,
  });
}

/** Map CadShell Browser row → ProductAccess article seed. */
export function browserArticleToSeedRow(a: CatalogArticle) {
  return {
    id: createEntityId(`wf-cat-${a.code}`),
    code: a.code,
    name: a.description.replace(/\.$/, "") || a.code,
    category: a.category,
    unitPrice: a.listPrice,
    listPrice: a.listPrice,
  };
}

const RE_SEED_ROWS = CATALOG_ARTICLES.map(browserArticleToSeedRow);

function synthesizePlacement(code: string, name: string, category?: string): CatalogArticle {
  const cat = (category as CatalogCategory | undefined) ?? "accessories";
  const valid: CatalogCategory[] = [
    "cabinets",
    "appliances",
    "plumbing",
    "accessories",
    "decor",
  ];
  const resolved = valid.includes(cat) ? cat : "accessories";
  return {
    code,
    description: name || code,
    width: 600,
    height: 720,
    depth: 560,
    kind: resolved === "appliances" ? "appliance" : "cabinet",
    category: resolved,
    unitType: "Other",
    purpose: null,
    drawers: 0,
    doors: 0,
    color: "#d8dde3",
    listPrice: undefined,
    provenance: "UNKNOWN",
    dimsProvenance: "UNKNOWN",
    priceProvenance: "UNKNOWN",
  };
}

/** Resolve CadShell placement row for a ProductAccess article code. */
export function resolveBrowserArticle(code: string): CatalogArticle | null {
  const placed = placementByCode.get(code);
  if (placed) return placed;
  const pa = productAccess?.getArticleByCode(code);
  if (!pa) return null;
  return synthesizePlacement(pa.code, pa.name, pa.category);
}

/** All Browser-ready articles currently in ProductAccess (placement-enriched). */
export function listBrowserArticles(): CatalogArticle[] {
  if (!productAccess) return [...CATALOG_ARTICLES];
  return productAccess.listArticles().map((a) => {
    const placed = placementByCode.get(a.code);
    if (placed) {
      return {
        ...placed,
        description: a.name || placed.description,
        listPrice: a.listPrice ?? a.unitPrice ?? placed.listPrice,
      };
    }
    return synthesizePlacement(a.code, a.name, a.category);
  });
}

/** Countertop / worktop articles from ProductAccess (falls back to seed filter). */
export function listWorktopBrowserArticles(): CatalogArticle[] {
  const fromAccess = listBrowserArticles().filter(isWorktopArticle);
  if (fromAccess.length > 0) return fromAccess;
  return CATALOG_ARTICLES.filter(isWorktopArticle);
}

export function countBrowserArticlesByCategory(): Record<CatalogCategory, number> {
  const acc: Record<CatalogCategory, number> = {
    cabinets: 0,
    appliances: 0,
    plumbing: 0,
    accessories: 0,
    decor: 0,
  };
  for (const a of listBrowserArticles()) {
    acc[a.category] += 1;
  }
  return acc;
}

/**
 * ProductAccess-style Browser search / filters (Wave 11 · Lane 17 / Wave 12 · Lane 8).
 * Code + deep text search, optional inclusive width + list/net price range,
 * kind chips. Price uses price-book resolution (project → shop → catalog list).
 * Favourites stay UI-side (local user/shared sets).
 */
export function searchBrowserArticles(opts: {
  codeQuery?: string;
  textQuery?: string;
  widthMin?: number | null;
  widthMax?: number | null;
  priceMin?: number | null;
  priceMax?: number | null;
  /** Which price-book amount to compare (default net). */
  priceBasis?: CatalogPriceFilterBasis | null;
  projectOverrides?: CatalogPriceBookOverrides | null;
  shopOverrides?: CatalogPriceBookOverrides | null;
  taxPct?: number;
  currencyCode?: string;
  kinds?: readonly SceneObjectKind[] | null;
}): CatalogArticle[] {
  const all = listBrowserArticles();
  const widthMin = opts.widthMin;
  const widthMax = opts.widthMax;
  const priceMin = opts.priceMin;
  const priceMax = opts.priceMax;
  const kinds = opts.kinds;
  const hasPriceFilter =
    (typeof priceMin === "number" && Number.isFinite(priceMin)) ||
    (typeof priceMax === "number" && Number.isFinite(priceMax));
  const priceBasis: CatalogPriceFilterBasis =
    opts.priceBasis === "list" ? "list" : "net";
  const shopOverrides = hasPriceFilter
    ? (opts.shopOverrides ?? getShopPriceBookOverrides())
    : null;

  const matchesPrice = (a: CatalogArticle): boolean => {
    if (!hasPriceFilter) return true;
    const info = getArticlePriceBookInfo(a.code, {
      catalogListPrice: resolveCatalogListPrice(a) ?? null,
      projectOverrides: opts.projectOverrides,
      shopOverrides,
      taxPct: opts.taxPct,
      currencyCode: opts.currencyCode,
    });
    const amount = priceBasis === "list" ? info.list : info.net;
    return articleMatchesPriceRange(amount, priceMin, priceMax);
  };

  if (!productAccess) {
    const cq = opts.codeQuery?.trim().toLowerCase() ?? "";
    const tq = opts.textQuery?.trim() ?? "";
    return all.filter((a) => {
      if (cq && !a.code.toLowerCase().includes(cq)) return false;
      if (tq && !articleMatchesBrowserTextQuery(a, tq)) return false;
      if (!articleMatchesWidthRange(a, widthMin, widthMax)) return false;
      if (!articleMatchesKindChips(a, kinds)) return false;
      if (!matchesPrice(a)) return false;
      return true;
    });
  }

  let codes: Set<string> | null = null;
  const cq = opts.codeQuery?.trim() ?? "";
  if (cq) {
    codes = new Set(
      searchProductAccessByCode(productAccess, cq).map((a) => a.code),
    );
  }

  let textCodes: Set<string> | null = null;
  const tq = opts.textQuery?.trim() ?? "";
  if (tq) {
    // Union ProductAccess name/code hits with deep Browser field match.
    textCodes = new Set(searchProductAccess(productAccess, tq).map((a) => a.code));
    for (const a of all) {
      if (articleMatchesBrowserTextQuery(a, tq)) textCodes.add(a.code);
    }
  }

  return all.filter((a) => {
    if (codes && !codes.has(a.code)) return false;
    if (textCodes && !textCodes.has(a.code)) return false;
    if (!articleMatchesWidthRange(a, widthMin, widthMax)) return false;
    if (!articleMatchesKindChips(a, kinds)) return false;
    if (!matchesPrice(a)) return false;
    return true;
  });
}

function persist(source: CatalogSource) {
  if (!productAccess) return;
  saveCatalogArticlesToLocalStorage(productAccess, source);
  bump(source);
}

/** Initialize ProductAccess once; restore localStorage or seed 259 RE articles. */
export function initCatalogAccess(): Promise<ProductAccess | null> {
  if (productAccess?.isServicesReady()) return Promise.resolve(productAccess);
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const pa = await catalogModule.initProductAccess({
      productsFolder: "StudioCAD/products",
      supplierKey: 1,
      acquireFolderLock: false,
      libraryMode: 0,
    });
    if (!pa) {
      bump();
      return null;
    }
    productAccess = pa;
    const restored = loadCatalogArticlesFromLocalStorage(pa);
    if (restored.ok) {
      bump(restored.source);
    } else {
      resetToStubCatalogArticles(pa, RE_SEED_ROWS);
      saveCatalogArticlesToLocalStorage(pa, "stub");
      bump("stub");
    }
    return pa;
  })();

  return initPromise;
}

export function getProductAccess(): ProductAccess | null {
  return productAccess;
}

export function getCatalogAccessState(): CatalogAccessState {
  return state;
}

export function subscribeCatalogAccess(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const catalogAccessIdentity = (s: CatalogAccessState) => s;

/**
 * Stable selector hook for ProductAccess snapshot.
 * Prefer `useCatalogAccess((s) => s.revision)` over full-state subscribe.
 */
export function useCatalogAccess(): CatalogAccessState;
export function useCatalogAccess<T>(
  selector: (state: CatalogAccessState) => T,
  isEqual?: (a: T, b: T) => boolean,
): T;
export function useCatalogAccess<T = CatalogAccessState>(
  selector: (state: CatalogAccessState) => T = catalogAccessIdentity as (
    state: CatalogAccessState,
  ) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const eqRef = useRef(isEqual);
  eqRef.current = isEqual;
  const cachedRef = useRef<T | null>(null);

  return useSyncExternalStore(
    subscribeCatalogAccess,
    () => {
      const next = selectorRef.current(getCatalogAccessState());
      if (cachedRef.current !== null && eqRef.current(cachedRef.current, next)) {
        return cachedRef.current;
      }
      cachedRef.current = next;
      return next;
    },
    () => selectorRef.current(getCatalogAccessState()),
  );
}

/* ── Catalog compare tray (Wave 8 · W8-B) ─────────────────────────────── */

export type CatalogCompareState = {
  /** Pinned article codes (2–3 for a useful compare; max CATALOG_COMPARE_MAX). */
  codes: readonly string[];
  /** Dialog / tray visibility. */
  open: boolean;
  /** Selected “winner” code for Place winner (defaults to first pin). */
  winnerCode: string | null;
  /** When true, pins also write to localStorage. */
  persistLocal: boolean;
};

type CompareListener = () => void;

const compareListeners = new Set<CompareListener>();

const initialCompareCodes = loadCatalogCompareCodes();
let compareState: CatalogCompareState = {
  codes: Object.freeze([...initialCompareCodes]),
  open: false,
  winnerCode: initialCompareCodes[0] ?? null,
  persistLocal: true,
};

function emitCompare() {
  for (const l of compareListeners) l();
}

function setCompareState(patch: Partial<CatalogCompareState>) {
  const nextCodes = patch.codes ?? compareState.codes;
  const codesChanged =
    patch.codes != null &&
    (patch.codes.length !== compareState.codes.length ||
      patch.codes.some((c, i) => c !== compareState.codes[i]));

  let winnerCode =
    patch.winnerCode !== undefined ? patch.winnerCode : compareState.winnerCode;
  if (winnerCode && !nextCodes.includes(winnerCode)) {
    winnerCode = nextCodes[0] ?? null;
  } else if (!winnerCode && nextCodes.length) {
    winnerCode = nextCodes[0] ?? null;
  }

  const persistLocal =
    patch.persistLocal !== undefined
      ? patch.persistLocal
      : compareState.persistLocal;

  compareState = {
    codes: codesChanged ? Object.freeze([...nextCodes]) : compareState.codes,
    open: patch.open !== undefined ? patch.open : compareState.open,
    winnerCode,
    persistLocal,
  };

  if (codesChanged && persistLocal) {
    saveCatalogCompareCodes(compareState.codes);
  }
  emitCompare();
}

export function getCatalogCompareState(): CatalogCompareState {
  return compareState;
}

export function subscribeCatalogCompare(listener: CompareListener): () => void {
  compareListeners.add(listener);
  return () => compareListeners.delete(listener);
}

const compareIdentity = (s: CatalogCompareState) => s;

/** Stable selector hook for compare tray state. */
export function useCatalogCompare(): CatalogCompareState;
export function useCatalogCompare<T>(
  selector: (state: CatalogCompareState) => T,
  isEqual?: (a: T, b: T) => boolean,
): T;
export function useCatalogCompare<T = CatalogCompareState>(
  selector: (state: CatalogCompareState) => T = compareIdentity as (
    state: CatalogCompareState,
  ) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const eqRef = useRef(isEqual);
  eqRef.current = isEqual;
  const cachedRef = useRef<T | null>(null);

  return useSyncExternalStore(
    subscribeCatalogCompare,
    () => {
      const next = selectorRef.current(getCatalogCompareState());
      if (cachedRef.current !== null && eqRef.current(cachedRef.current, next)) {
        return cachedRef.current;
      }
      cachedRef.current = next;
      return next;
    },
    () => selectorRef.current(getCatalogCompareState()),
  );
}

/** Pin / unpin an article for compare (max CATALOG_COMPARE_MAX). */
export function toggleCatalogCompareCode(code: string): {
  ok: boolean;
  codes: readonly string[];
  reason?: string;
} {
  const trimmed = code.trim();
  if (!trimmed) return { ok: false, codes: compareState.codes, reason: "empty" };
  const idx = compareState.codes.indexOf(trimmed);
  if (idx >= 0) {
    const next = compareState.codes.filter((c) => c !== trimmed);
    setCompareState({
      codes: next,
      open: next.length >= 2 ? compareState.open : false,
    });
    return { ok: true, codes: getCatalogCompareState().codes };
  }
  if (compareState.codes.length >= CATALOG_COMPARE_MAX) {
    return {
      ok: false,
      codes: compareState.codes,
      reason: `max ${CATALOG_COMPARE_MAX}`,
    };
  }
  const next = [...compareState.codes, trimmed];
  setCompareState({
    codes: next,
    open: next.length >= 2 ? true : compareState.open,
    winnerCode: compareState.winnerCode ?? trimmed,
  });
  return { ok: true, codes: getCatalogCompareState().codes };
}

export function removeCatalogCompareCode(code: string): void {
  const next = compareState.codes.filter((c) => c !== code);
  setCompareState({
    codes: next,
    open: next.length >= 2 ? compareState.open : false,
  });
}

export function clearCatalogCompare(): void {
  setCompareState({ codes: [], open: false, winnerCode: null });
  if (compareState.persistLocal) {
    saveCatalogCompareCodes([]);
  }
}

export function setCatalogCompareOpen(open: boolean): void {
  setCompareState({ open });
}

export function setCatalogCompareWinner(code: string | null): void {
  if (code && !compareState.codes.includes(code)) return;
  setCompareState({ winnerCode: code });
}

export function setCatalogComparePersistLocal(persistLocal: boolean): void {
  setCompareState({ persistLocal });
  if (persistLocal) {
    saveCatalogCompareCodes(compareState.codes);
  }
}

export function isCatalogComparePinned(code: string): boolean {
  return compareState.codes.includes(code.trim());
}

export function exportCatalogJsonFromAccess(
  fileName = "studiocad-catalog.json",
): boolean {
  if (!productAccess) return false;
  const file = articlesToCatalogJsonFile(productAccess.listArticles(), {
    source: state.source,
    version: 1,
  });
  downloadCatalogJsonFile(file, fileName);
  return true;
}

export function importCatalogJsonText(
  text: string,
  mode: CatalogJsonLoadMode = "merge",
): { ok: true; articleCount: number } | { ok: false; error: string } {
  if (!productAccess) return { ok: false, error: "Catalog not ready" };
  const parsed = parseCatalogJson(text);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const result = loadCatalogJsonIntoProductAccess(productAccess, parsed.value, mode);
  persist("custom");
  return { ok: true, articleCount: result.articleCount };
}

export async function importCatalogJsonFile(
  file: File,
  mode: CatalogJsonLoadMode = "merge",
): Promise<{ ok: true; articleCount: number } | { ok: false; error: string }> {
  try {
    const text = await file.text();
    return importCatalogJsonText(text, mode);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to read file",
    };
  }
}

export function resetCatalogToReSeed(): {
  ok: true;
  articleCount: number;
} | { ok: false; error: string } {
  if (!productAccess) return { ok: false, error: "Catalog not ready" };
  clearCatalogArticlesLocalStorage();
  const seeded = resetToStubCatalogArticles(productAccess, RE_SEED_ROWS);
  saveCatalogArticlesToLocalStorage(productAccess, "stub");
  bump("stub");
  return { ok: true, articleCount: seeded.articles.length };
}

/** Ensure init has started (call from Browser mount). */
export function ensureCatalogAccessStarted(): void {
  void initCatalogAccess();
  ensureAssociationRulesLoaded();
}

/**
 * Local association rules (mandatory / optional linked SKUs) persisted in
 * localStorage alongside ProductAccess — not manufacturer BTR.
 */
export function listCatalogAssociationRules(): CatalogAssociationRule[] {
  ensureAssociationRulesLoaded();
  return listAssociationRules();
}

export function resetCatalogAssociationRules(): CatalogAssociationRule[] {
  return resetAssociationRulesToDemo();
}

/** Shop price-book overrides currently in localStorage. */
export function getShopPriceBookOverrides(): CatalogPriceBookOverrides {
  return loadCatalogPriceBook().overrides;
}

/**
 * Price-book info (list / net / gross or UNKNOWN) for a Browser article.
 * Uses shop localStorage price-book + optional project overrides.
 */
export function getBrowserArticlePriceBookInfo(
  code: string,
  opts?: {
    projectOverrides?: CatalogPriceBookOverrides | null;
    taxPct?: number;
    currencyCode?: string;
  },
): PriceBookInfoView {
  const article = resolveBrowserArticle(code);
  const catalogList =
    article != null
      ? (resolveCatalogListPrice(article) ?? null)
      : (resolveCatalogListPrice(code) ?? null);
  return getArticlePriceBookInfo(code, {
    catalogListPrice: catalogList,
    projectOverrides: opts?.projectOverrides,
    shopOverrides: getShopPriceBookOverrides(),
    taxPct: opts?.taxPct,
    currencyCode: opts?.currencyCode,
  });
}
