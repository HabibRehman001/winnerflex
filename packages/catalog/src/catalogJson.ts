/**
 * Clean-room catalog JSON import (StudioCAD).
 *
 * No usable article dump was found under iso_re_artifacts / winnerdesign_app
 * (only Ghidra xref/decompile metadata). Expected interchange shape:
 *
 *   {
 *     "articles": [
 *       {
 *         "code": "BASE-600",
 *         "name": "Base cabinet 600",
 *         "category": "Base",
 *         "unitPrice": 420,
 *         "listPrice": 420,
 *         "finishCodes": ["WHT"],
 *         "supplierId": "optional-opaque-id"
 *       }
 *     ]
 *   }
 *
 * See also: docs/specs/catalog-json-seed.md and samples/catalog-sample.json
 */

import {
  createEntityId,
  type CatalogArticle,
  type EntityId,
} from "@studiocad/shared";
import type { Article, ProductAccess } from "./types.js";

/** One article row in a catalog JSON file. */
export interface CatalogJsonArticle {
  code: string;
  name: string;
  category?: string;
  model?: string;
  unitPrice?: number;
  listPrice?: number;
  finishCodes?: string[];
  /** Opaque supplier id string (mapped to EntityId when present). */
  supplierId?: string;
  id?: string;
}

/** Provenance for UI / localStorage (stub demo vs loaded custom). */
export type CatalogSource = "stub" | "custom";

/** Root document for Load catalog JSON…. */
export interface CatalogJsonFile {
  articles: CatalogJsonArticle[];
  version?: number | string;
  /** Optional provenance; defaults to custom when restored from storage. */
  source?: CatalogSource;
}

export type CatalogJsonLoadMode = "merge" | "replace";

export type CatalogJsonParseResult =
  | { ok: true; value: CatalogJsonFile }
  | { ok: false; error: string };

export interface CatalogJsonLoadResult {
  mode: CatalogJsonLoadMode;
  added: number;
  updated: number;
  total: number;
  articleCount: number;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function optionalString(v: unknown): string | undefined {
  if (v == null) return undefined;
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t : undefined;
}

function optionalNumber(v: unknown): number | undefined {
  if (v == null) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  return v;
}

function optionalStringArray(v: unknown): string[] | undefined {
  if (v == null) return undefined;
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const item of v) {
    if (typeof item !== "string" || !item.trim()) continue;
    out.push(item.trim());
  }
  return out.length ? out : undefined;
}

function parseArticleRow(
  raw: unknown,
  index: number,
): { ok: true; value: CatalogJsonArticle } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `articles[${index}] must be an object` };
  }
  const code = optionalString(raw.code);
  const name = optionalString(raw.name);
  if (!code) {
    return { ok: false, error: `articles[${index}].code is required` };
  }
  if (!name) {
    return { ok: false, error: `articles[${index}].name is required` };
  }
  if (raw.unitPrice != null && optionalNumber(raw.unitPrice) == null) {
    return {
      ok: false,
      error: `articles[${index}].unitPrice must be a finite number`,
    };
  }
  if (raw.listPrice != null && optionalNumber(raw.listPrice) == null) {
    return {
      ok: false,
      error: `articles[${index}].listPrice must be a finite number`,
    };
  }
  if (raw.finishCodes != null && optionalStringArray(raw.finishCodes) == null) {
    return {
      ok: false,
      error: `articles[${index}].finishCodes must be a string array`,
    };
  }
  return {
    ok: true,
    value: {
      code,
      name,
      category: optionalString(raw.category),
      model: optionalString(raw.model),
      unitPrice: optionalNumber(raw.unitPrice),
      listPrice: optionalNumber(raw.listPrice),
      finishCodes: optionalStringArray(raw.finishCodes),
      supplierId: optionalString(raw.supplierId),
      id: optionalString(raw.id),
    },
  };
}

/** Validate and normalize a catalog JSON document (object or JSON text). */
export function parseCatalogJson(input: unknown): CatalogJsonParseResult {
  let root: unknown = input;
  if (typeof input === "string") {
    try {
      root = JSON.parse(input) as unknown;
    } catch {
      return { ok: false, error: "Invalid JSON text" };
    }
  }
  if (!isPlainObject(root)) {
    return { ok: false, error: "Root must be an object with an articles array" };
  }
  if (!Array.isArray(root.articles)) {
    return { ok: false, error: "Root.articles must be an array" };
  }
  if (root.articles.length === 0) {
    return { ok: false, error: "Root.articles must not be empty" };
  }
  const articles: CatalogJsonArticle[] = [];
  for (let i = 0; i < root.articles.length; i += 1) {
    const row = parseArticleRow(root.articles[i], i);
    if (!row.ok) return row;
    articles.push(row.value);
  }
  const sourceRaw = optionalString(root.source);
  const source: CatalogSource | undefined =
    sourceRaw === "stub" || sourceRaw === "custom" ? sourceRaw : undefined;
  return {
    ok: true,
    value: {
      articles,
      version:
        typeof root.version === "string" || typeof root.version === "number"
          ? root.version
          : undefined,
      source,
    },
  };
}

function toArticle(row: CatalogJsonArticle): Article {
  const id = (row.id as EntityId | undefined) || createEntityId();
  const article: Article = {
    id,
    code: row.code,
    name: row.name,
    category: row.category,
    model: row.model,
    unitPrice: row.unitPrice,
    listPrice: row.listPrice,
    finishCodes: row.finishCodes,
  };
  if (row.supplierId) {
    article.supplierId = createEntityId(row.supplierId);
  }
  return article;
}

/**
 * Merge or replace ProductAccess articles from a validated CatalogJsonFile.
 * Replace clears the in-memory article store first (articles.flushCache).
 */
export function loadCatalogJsonIntoProductAccess(
  pa: ProductAccess,
  file: CatalogJsonFile,
  mode: CatalogJsonLoadMode = "merge",
): CatalogJsonLoadResult {
  if (mode === "replace") {
    pa.articles.flushCache();
  }

  let added = 0;
  let updated = 0;
  for (const row of file.articles) {
    const existing = pa.getArticleByCode(row.code);
    const next = toArticle(row);
    if (existing) {
      pa.upsertArticle({
        ...existing,
        ...next,
        id: existing.id,
      });
      updated += 1;
    } else {
      pa.upsertArticle(next);
      added += 1;
    }
  }

  return {
    mode,
    added,
    updated,
    total: file.articles.length,
    articleCount: pa.listArticles().length,
  };
}

/** Shared-domain projection (optional helpers / tests). */
export function catalogJsonArticleToShared(
  row: CatalogJsonArticle,
): Omit<CatalogArticle, "id"> & { id?: EntityId } {
  return {
    id: row.id ? createEntityId(row.id) : undefined,
    code: row.code,
    name: row.name,
    category: row.category,
    model: row.model,
    unitPrice: row.unitPrice,
    listPrice: row.listPrice,
    finishCodes: row.finishCodes,
    supplierId: row.supplierId
      ? createEntityId(row.supplierId)
      : undefined,
  };
}

/** Serialize in-memory articles to the documented catalog JSON shape. */
export function articlesToCatalogJsonFile(
  articles: readonly Article[],
  opts?: { version?: number | string; source?: CatalogSource },
): CatalogJsonFile {
  const version = opts?.version ?? 1;
  const file: CatalogJsonFile = {
    version,
    articles: articles.map((a) => {
      const row: CatalogJsonArticle = {
        code: a.code,
        name: a.name,
        id: String(a.id),
      };
      if (a.category) row.category = a.category;
      if (a.model) row.model = a.model;
      if (a.unitPrice != null) row.unitPrice = a.unitPrice;
      if (a.listPrice != null) row.listPrice = a.listPrice;
      if (a.finishCodes?.length) row.finishCodes = [...a.finishCodes];
      if (a.supplierId) row.supplierId = String(a.supplierId);
      return row;
    }),
  };
  if (opts?.source) file.source = opts.source;
  return file;
}

export function stringifyCatalogJsonFile(
  file: CatalogJsonFile,
  pretty = true,
): string {
  return pretty ? `${JSON.stringify(file, null, 2)}\n` : JSON.stringify(file);
}

/** Trigger a browser download of the current catalog as JSON. */
export function downloadCatalogJsonFile(
  file: CatalogJsonFile,
  fileName = "studiocad-catalog.json",
): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([stringifyCatalogJsonFile(file)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.endsWith(".json") ? fileName : `${fileName}.json`;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
