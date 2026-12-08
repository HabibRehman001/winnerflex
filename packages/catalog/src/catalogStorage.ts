/**
 * Persist StudioCAD in-memory catalog articles to localStorage.
 * Uses the same JSON shape as Load/Export catalog JSON.
 */

import {
  articlesToCatalogJsonFile,
  loadCatalogJsonIntoProductAccess,
  parseCatalogJson,
  stringifyCatalogJsonFile,
  type CatalogSource,
} from "./catalogJson.js";
import type { ProductAccess } from "./types.js";

/** localStorage key for catalog article persistence (v1). */
export const CATALOG_ARTICLES_STORAGE_KEY = "studiocad.catalog.articles.v1";

export type CatalogStorageLoadResult =
  | {
      ok: true;
      articleCount: number;
      added: number;
      updated: number;
      source: CatalogSource;
    }
  | { ok: false; reason: "unavailable" | "empty" | "invalid"; detail?: string };

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

/** Write current ProductAccess articles to localStorage (with provenance). */
export function saveCatalogArticlesToLocalStorage(
  pa: ProductAccess,
  source: CatalogSource = "custom",
  key = CATALOG_ARTICLES_STORAGE_KEY,
): boolean {
  if (!storageAvailable()) return false;
  try {
    const file = articlesToCatalogJsonFile(pa.listArticles(), { source });
    localStorage.setItem(key, stringifyCatalogJsonFile(file, false));
    return true;
  } catch {
    return false;
  }
}

/** Clear the persisted catalog key (Reset to stub). */
export function clearCatalogArticlesLocalStorage(
  key = CATALOG_ARTICLES_STORAGE_KEY,
): void {
  if (!storageAvailable()) return;
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore quota / privacy mode */
  }
}

/**
 * Replace in-memory articles from localStorage when a valid document exists.
 * Returns ok:false when missing/invalid (caller should seed stub).
 */
export function loadCatalogArticlesFromLocalStorage(
  pa: ProductAccess,
  key = CATALOG_ARTICLES_STORAGE_KEY,
): CatalogStorageLoadResult {
  if (!storageAvailable()) {
    return { ok: false, reason: "unavailable" };
  }
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (!raw || !raw.trim()) {
    return { ok: false, reason: "empty" };
  }
  const parsed = parseCatalogJson(raw);
  if (!parsed.ok) {
    return { ok: false, reason: "invalid", detail: parsed.error };
  }
  const result = loadCatalogJsonIntoProductAccess(pa, parsed.value, "replace");
  return {
    ok: true,
    articleCount: result.articleCount,
    added: result.added,
    updated: result.updated,
    source: parsed.value.source === "stub" ? "stub" : "custom",
  };
}
