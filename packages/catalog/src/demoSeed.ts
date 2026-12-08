/**
 * Demo catalog seed + search — clean-room UI helpers.
 * Spec: docs/specs/catalog-prodacc.md (in-memory article store)
 */

import {
  createEntityId,
  type CatalogArticle,
  type EntityId,
} from "@studiocad/shared";
import type { Article, ProductAccess } from "./types.js";

/** Demo suppliers referenced by DEMO_CATALOG_ARTICLES.supplierId. */
export const DEMO_SUPPLIERS: ReadonlyArray<{
  id: EntityId;
  label: string;
}> = [
  { id: createEntityId("supplier-flexline"), label: "FlexLine" },
  { id: createEntityId("supplier-woodcraft"), label: "WoodCraft" },
  { id: createEntityId("supplier-aquanova"), label: "AquaNova" },
];

const SUPPLIER = {
  flexline: DEMO_SUPPLIERS[0]!.id,
  woodcraft: DEMO_SUPPLIERS[1]!.id,
  aquanova: DEMO_SUPPLIERS[2]!.id,
} as const;

/** Built-in demo kitchen articles for StudioCAD workbench. */
export const DEMO_CATALOG_ARTICLES: ReadonlyArray<
  Omit<CatalogArticle, "id"> & { id?: string }
> = [
  {
    code: "BASE-600",
    name: "Base cabinet 600",
    category: "Base",
    unitPrice: 420,
    finishCodes: ["WHT", "OAK"],
    supplierId: SUPPLIER.flexline,
    model: "Studio Line",
  },
  {
    code: "BASE-800",
    name: "Base cabinet 800",
    category: "Base",
    unitPrice: 510,
    finishCodes: ["WHT", "GRY"],
    supplierId: SUPPLIER.flexline,
    model: "Studio Line",
  },
  {
    code: "WALL-600",
    name: "Wall unit 600",
    category: "Wall",
    unitPrice: 290,
    finishCodes: ["WHT"],
    supplierId: SUPPLIER.flexline,
    model: "Studio Line",
  },
  {
    code: "WALL-800",
    name: "Wall unit 800",
    category: "Wall",
    unitPrice: 310,
    finishCodes: ["WHT", "OAK"],
    supplierId: SUPPLIER.flexline,
    model: "Studio Line",
  },
  {
    code: "TALL-600",
    name: "Tall larder 600",
    category: "Tall",
    unitPrice: 680,
    finishCodes: ["OAK"],
    supplierId: SUPPLIER.flexline,
    model: "Studio Line",
  },
  {
    code: "WT-STD-38",
    name: "Worktop standard 38mm",
    category: "Worktop",
    unitPrice: 185,
    finishCodes: ["LAM-OAK"],
    supplierId: SUPPLIER.woodcraft,
    model: "Timber Line",
  },
  {
    code: "SINK-1.5",
    name: "Sink 1.5 bowl",
    category: "Sink",
    unitPrice: 245,
    supplierId: SUPPLIER.aquanova,
    model: "Utility Line",
  },
  {
    code: "TAP-MIX",
    name: "Mixer tap chrome",
    category: "Tap",
    unitPrice: 95,
    supplierId: SUPPLIER.aquanova,
    model: "Utility Line",
  },
];

export interface SeedDemoResult {
  added: number;
  skipped: number;
  articles: Article[];
}

/**
 * Clear in-memory articles and re-seed DEMO_CATALOG_ARTICLES (full stub reset).
 */
export function resetToStubCatalogArticles(
  pa: ProductAccess,
  seed: ReadonlyArray<Omit<CatalogArticle, "id"> & { id?: string }> = DEMO_CATALOG_ARTICLES,
): SeedDemoResult {
  pa.articles.flushCache();
  return seedDemoCatalogArticles(pa, seed);
}

/**
 * Upsert demo articles into an initialized ProductAccess.
 * Existing codes are skipped for add count, but supplierId is patched when missing/stale.
 */
export function seedDemoCatalogArticles(
  pa: ProductAccess,
  seed: ReadonlyArray<Omit<CatalogArticle, "id"> & { id?: string }> = DEMO_CATALOG_ARTICLES,
): SeedDemoResult {
  let added = 0;
  let skipped = 0;
  for (const row of seed) {
    const existing = pa.getArticleByCode(row.code);
    if (existing) {
      const patch: Partial<Article> = {};
      if (row.supplierId && existing.supplierId !== row.supplierId) {
        patch.supplierId = row.supplierId;
      }
      if (row.category && existing.category !== row.category) {
        patch.category = row.category;
      }
      if (row.model && existing.model !== row.model) patch.model = row.model;
      if (Object.keys(patch).length > 0) {
        pa.upsertArticle({ ...existing, ...patch });
      }
      skipped += 1;
      continue;
    }
    const article: Article = {
      id: (row.id as Article["id"]) || createEntityId(),
      code: row.code,
      name: row.name,
      unitPrice: row.unitPrice,
      finishCodes: row.finishCodes,
      supplierId: row.supplierId,
      category: row.category,
      model: row.model,
    };
    pa.upsertArticle(article);
    added += 1;
  }
  return { added, skipped, articles: pa.listArticles() };
}

/** Case-insensitive filter on code / name / finish codes. */
export function searchCatalogArticles(
  articles: readonly Article[],
  query: string,
): Article[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...articles];
  return articles.filter((a) => {
    if (a.code.toLowerCase().includes(q)) return true;
    if (a.name.toLowerCase().includes(q)) return true;
    if (a.category?.toLowerCase().includes(q) || a.model?.toLowerCase().includes(q)) return true;
    if (a.finishCodes?.some((f) => f.toLowerCase().includes(q))) return true;
    return false;
  });
}

export function searchProductAccess(
  pa: ProductAccess,
  query: string,
): Article[] {
  return searchCatalogArticles(pa.listArticles(), query);
}

/**
 * Code-first article search (RE: FindArticleInFilter / ProductAccess by code).
 * Exact match first, then prefix, then substring — case-insensitive.
 */
export function searchArticlesByCode(
  articles: readonly Article[],
  query: string,
): Article[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...articles];
  const exact: Article[] = [];
  const prefix: Article[] = [];
  const contains: Article[] = [];
  for (const a of articles) {
    const code = a.code.toLowerCase();
    if (code === q) exact.push(a);
    else if (code.startsWith(q)) prefix.push(a);
    else if (code.includes(q)) contains.push(a);
  }
  return [...exact, ...prefix, ...contains];
}

/** ProductAccess façade for code-only search (prodacc FindArticleInFilter analogy). */
export function searchProductAccessByCode(
  pa: ProductAccess,
  query: string,
): Article[] {
  const q = query.trim();
  if (!q) return pa.listArticles();
  const exact = pa.getArticleByCode(q);
  if (exact) {
    // Prefer exact case-insensitive via list when casing differs
    const same = searchArticlesByCode(pa.listArticles(), q).filter(
      (a) => a.code.toLowerCase() === q.toLowerCase(),
    );
    if (same.length) return same;
    return [exact];
  }
  return searchArticlesByCode(pa.listArticles(), q);
}

/** Unique supplier ids present on articles (stable order by first appearance). */
export function collectArticleSupplierIds(
  articles: readonly Article[],
): EntityId[] {
  const seen = new Set<string>();
  const out: EntityId[] = [];
  for (const a of articles) {
    if (!a.supplierId || seen.has(a.supplierId)) continue;
    seen.add(a.supplierId);
    out.push(a.supplierId);
  }
  return out;
}

export function demoSupplierLabel(supplierId: EntityId | string): string {
  const hit = DEMO_SUPPLIERS.find((s) => s.id === supplierId);
  return hit?.label ?? String(supplierId).slice(0, 12);
}

/** Dropdown options derived from article supplier ids (+ demo labels when known). */
export function listSupplierFilterOptions(
  articles: readonly Article[],
): Array<{ id: EntityId; label: string }> {
  return collectArticleSupplierIds(articles).map((id) => ({
    id,
    label: demoSupplierLabel(id),
  }));
}

/** Narrow an article list to one supplier (empty / falsy id → no filter). */
export function filterArticlesBySupplier(
  articles: readonly Article[],
  supplierId: string | EntityId | null | undefined,
): Article[] {
  if (!supplierId) return [...articles];
  return articles.filter((a) => a.supplierId === supplierId);
}

/** Placement/category kind inferred from demo article codes (cabinet/decor/sink/…). */
export type CatalogArticleKind =
  | "cabinet"
  | "worktop"
  | "sink"
  | "decor"
  | "other";

const KIND_LABELS: Record<CatalogArticleKind, string> = {
  cabinet: "Cabinet",
  worktop: "Worktop",
  sink: "Sink",
  decor: "Decor",
  other: "Other",
};

const KIND_ORDER: CatalogArticleKind[] = [
  "cabinet",
  "worktop",
  "sink",
  "decor",
  "other",
];

/** Infer catalog kind from article code (mirrors drawing place heuristics). */
export function inferCatalogArticleKind(
  article: Pick<CatalogArticle, "code">,
): CatalogArticleKind {
  const code = article.code.toUpperCase();
  if (code.startsWith("SINK") || code.includes("SINK")) return "sink";
  if (
    code.startsWith("TAP") ||
    code.includes("DECOR") ||
    code.includes("HANDLE")
  ) {
    return "decor";
  }
  if (code.startsWith("WT") || code.includes("WORKTOP")) return "worktop";
  if (
    code.startsWith("BASE") ||
    code.startsWith("WALL") ||
    code.startsWith("TALL") ||
    code.includes("CAB")
  ) {
    return "cabinet";
  }
  return "other";
}

export function catalogArticleKindLabel(kind: CatalogArticleKind): string {
  return KIND_LABELS[kind];
}

/** Unique kinds present on articles, stable display order. */
export function listKindFilterOptions(
  articles: readonly Article[],
): Array<{ id: CatalogArticleKind; label: string }> {
  const present = new Set(articles.map(inferCatalogArticleKind));
  return KIND_ORDER.filter((k) => present.has(k)).map((id) => ({
    id,
    label: catalogArticleKindLabel(id),
  }));
}

/** Narrow an article list to one inferred kind (empty → no filter). */
export function filterArticlesByKind(
  articles: readonly Article[],
  kind: CatalogArticleKind | "" | null | undefined,
): Article[] {
  if (!kind) return [...articles];
  return articles.filter((a) => inferCatalogArticleKind(a) === kind);
}

/** Resolve article category (stored, else code-prefix fallback). */
export function resolveArticleCategory(
  article: Pick<CatalogArticle, "code" | "category">,
): string {
  if (article.category?.trim()) return article.category.trim();
  const code = article.code.toUpperCase();
  if (code.startsWith("BASE")) return "Base";
  if (code.startsWith("WALL")) return "Wall";
  if (code.startsWith("TALL")) return "Tall";
  if (code.startsWith("WT") || code.includes("WORKTOP")) return "Worktop";
  if (code.startsWith("SINK") || code.includes("SINK")) return "Sink";
  if (code.startsWith("TAP")) return "Tap";
  return "Other";
}

/** Distinct categories present on articles (sorted A→Z). */
export function listCategoryFilterOptions(
  articles: readonly Article[],
): Array<{ id: string; label: string }> {
  const seen = new Set<string>();
  for (const a of articles) {
    seen.add(resolveArticleCategory(a));
  }
  return [...seen]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map((id) => ({ id, label: id }));
}

/** Narrow an article list to one category (empty → no filter). */
export function filterArticlesByCategory(
  articles: readonly Article[],
  category: string | null | undefined,
): Article[] {
  if (!category) return [...articles];
  return articles.filter((a) => resolveArticleCategory(a) === category);
}

/** Prefer listPrice, else unitPrice, when finite. */
export function resolveArticleListPrice(
  article: Pick<CatalogArticle, "unitPrice" | "listPrice">,
): number | undefined {
  if (typeof article.listPrice === "number" && Number.isFinite(article.listPrice)) {
    return article.listPrice;
  }
  if (typeof article.unitPrice === "number" && Number.isFinite(article.unitPrice)) {
    return article.unitPrice;
  }
  return undefined;
}

/** Simple currency formatting for catalog list price (e.g. €420.00). */
export function formatCatalogListPrice(
  price: number,
  currencySymbol = "€",
): string {
  return `${currencySymbol}${price.toFixed(2)}`;
}

/**
 * Filter by optional min/max list/unit price.
 * Empty/null bounds are ignored. Unpriced articles are excluded when any bound is set.
 */
export function filterArticlesByPriceRange(
  articles: readonly Article[],
  minPrice?: number | null,
  maxPrice?: number | null,
): Article[] {
  const hasMin = typeof minPrice === "number" && Number.isFinite(minPrice);
  const hasMax = typeof maxPrice === "number" && Number.isFinite(maxPrice);
  if (!hasMin && !hasMax) return [...articles];
  return articles.filter((a) => {
    const p = resolveArticleListPrice(a);
    if (p == null) return false;
    if (hasMin && p < minPrice!) return false;
    if (hasMax && p > maxPrice!) return false;
    return true;
  });
}

/** Keep only articles that have a finite listPrice/unitPrice. */
export function filterArticlesOnlyPriced(
  articles: readonly Article[],
  onlyPriced = true,
): Article[] {
  if (!onlyPriced) return [...articles];
  return articles.filter((a) => resolveArticleListPrice(a) != null);
}

export type CatalogSortField = "name" | "price";
export type CatalogSortDir = "asc" | "desc";
/** @deprecated Prefer CatalogSortDir — kept for existing call sites. */
export type CatalogNameSort = CatalogSortDir;

export interface CatalogSort {
  field: CatalogSortField;
  dir: CatalogSortDir;
}

/** Sort filtered articles by name or list/unit price (missing prices last). */
export function sortCatalogArticles(
  articles: readonly Article[],
  sort: CatalogSort = { field: "name", dir: "asc" },
): Article[] {
  const mul = sort.dir === "asc" ? 1 : -1;
  return [...articles].sort((a, b) => {
    if (sort.field === "price") {
      const pa = resolveArticleListPrice(a);
      const pb = resolveArticleListPrice(b);
      if (pa == null && pb == null) {
        return a.name.localeCompare(b.name, undefined, {
          sensitivity: "base",
          numeric: true,
        });
      }
      if (pa == null) return 1;
      if (pb == null) return -1;
      if (pa !== pb) return mul * (pa - pb);
      return a.name.localeCompare(b.name, undefined, {
        sensitivity: "base",
        numeric: true,
      });
    }
    return (
      mul *
      a.name.localeCompare(b.name, undefined, {
        sensitivity: "base",
        numeric: true,
      })
    );
  });
}

/** Sort articles by display name (A→Z / Z→A). */
export function sortArticlesByName(
  articles: readonly Article[],
  dir: CatalogSortDir = "asc",
): Article[] {
  return sortCatalogArticles(articles, { field: "name", dir });
}

export function filterArticlesByModelAndFinish(
  articles: readonly Article[],
  model: string,
  finish: string,
): Article[] {
  return articles.filter((article) =>
    (!model || article.model === model) && (!finish || article.finishCodes?.includes(finish)));
}
