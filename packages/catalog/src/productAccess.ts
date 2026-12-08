/**
 * ProductAccess façade — InitServices order, cache fan-out, FlushCache.
 * Spec: docs/specs/catalog-prodacc.md
 * RE: iso_re_artifacts/BINARY_RE_PRODACC.md (InitServices 0x106f1e60)
 */

import type { CatalogArticle, EntityId } from "@studiocad/shared";
import { createEntityId } from "@studiocad/shared";
import {
  createAdminCatalogueStore,
  createArticleRepository,
  createCatalogueHeaderRepository,
  createCodeCollectionStore,
  createDetailInfoCache,
  createOverridesRepository,
  createProductAccessCaching,
  createProofingService,
  createSearchSupplierCache,
  createStubExtraInfoRepository,
  createStubFinishRepository,
  createStubGroupRepository,
  createStubModelRepository,
  createStubSynonymRepository,
  createSupplierCollection,
  createUserUrlRepository,
  tryAcquireFolderLock,
} from "./repositories.js";
import type {
  Article,
  ArticleInfo,
  CatalogConfig,
  CatalogStatus,
  LibraryMode,
  ProductAccess,
} from "./types.js";

export type { Article, ArticleInfo, CatalogStatus, ProductAccess } from "./types.js";

function libraryModeEnablesCache(mode: LibraryMode | undefined): boolean {
  return mode === undefined || mode === 0 || mode === 1 || mode === 4;
}

export function createProductAccess(
  opts?:
    | { disableGlobalCreate?: boolean; libraryMode?: LibraryMode }
    | LibraryMode,
): ProductAccess {
  const normalized =
    typeof opts === "number" || opts === undefined
      ? { libraryMode: opts as LibraryMode | undefined }
      : opts;

  let useCache = libraryModeEnablesCache(normalized.libraryMode);
  let currentSupplier: number | null = null;
  let servicesReady = false;
  let productsFolder: string | null = null;
  let folderLocked = false;
  let lastError: CatalogStatus["lastError"];
  const owned: Array<{ dispose(): void }> = [];

  // Construct child stores up-front; InitServices rewires headers / opens articles
  const articles = createArticleRepository();
  const overrides = createOverridesRepository();
  let headers = createCatalogueHeaderRepository(0);
  const groups = createStubGroupRepository();
  const models = createStubModelRepository();
  const finishes = createStubFinishRepository();
  const extras = createStubExtraInfoRepository();
  const synonyms = createStubSynonymRepository();
  const detailCache = createDetailInfoCache();
  const proofing = createProofingService();
  const userUrls = createUserUrlRepository();
  const suppliers = createSupplierCollection();
  const codeCollections = createCodeCollectionStore();
  const adminCatalogues = createAdminCatalogueStore();
  const caching = createProductAccessCaching(suppliers);
  const searchSupplierCache = createSearchSupplierCache();

  articles.setUseCache(useCache);
  overrides.setUseCache(useCache);

  const flushAllChildCaches = () => {
    // Order mirrors observed TPhProductAccess::FlushCache fan-out
    codeCollections.flush(2);
    searchSupplierCache.flush();
    articles.flushCache();
    detailCache.flush();
    overrides.flushCache();
    proofing.flushCache();
    userUrls.flushCache();
    suppliers.flushCache(0);
    groups.flush?.();
    models.flush?.();
    finishes.flush?.();
    extras.flush?.();
    synonyms.flush?.();
    adminCatalogues.flush?.();
  };

  const api: ProductAccess = {
    articles,
    overrides,
    get headers() {
      return headers;
    },
    groups,
    models,
    finishes,
    extras,
    synonyms,
    detailCache,
    proofing,
    userUrls,
    suppliers,
    codeCollections,
    adminCatalogues,
    caching,
    searchSupplierCache,

    async initServices(cfg: CatalogConfig) {
      if (normalized.disableGlobalCreate) {
        lastError = "disabled_global_create";
        servicesReady = false;
        return { ok: false, error: "disabled_global_create" };
      }

      owned.length = 0;
      productsFolder = cfg.productsFolder;
      folderLocked = false;
      lastError = undefined;

      // 1) Optional folder lock on products folder
      if (cfg.acquireFolderLock) {
        if (!tryAcquireFolderLock(cfg.productsFolder)) {
          lastError = "db_connect_failed";
          servicesReady = false;
          return { ok: false, error: "db_connect_failed" };
        }
        folderLocked = true;
      }

      // 2–16) Init order: code collections → admin → headers → group/model/finish
      //      → overrides → extras → detail → synonyms → proofing → urls → articles
      //      → suppliers (CAMPAIGNPRODUCTS) → open article store → supplier lists
      codeCollections.flush(0);
      owned.push({ dispose() {} });

      headers = createCatalogueHeaderRepository(cfg.supplierKey);
      owned.push({
        dispose() {
          headers = createCatalogueHeaderRepository(0);
        },
      });

      await articles.open(cfg.productsFolder || null);

      // Cross-link context is implicit in these stubs; supplier lists next
      caching.initSupplierLists(false);
      api.setSupplier(cfg.supplierKey);

      // Library modes {0,1,4}: ensure cache on after init (InitProductAccessPtr)
      if (libraryModeEnablesCache(cfg.libraryMode ?? normalized.libraryMode)) {
        useCache = true;
        articles.setUseCache(true);
        overrides.setUseCache(true);
      }

      servicesReady = true;
      return { ok: true, handles: [cfg.supplierKey, owned.length] };
    },

    setUseCache(use, flushArg = false) {
      const previous = useCache;
      if (previous && !use) {
        api.flushCache(!!flushArg);
      }
      useCache = use;
      articles.setUseCache(use);
      overrides.setUseCache(use);
      return previous;
    },

    flushCache(keepVectorEntries) {
      flushAllChildCaches();
      if (!keepVectorEntries) {
        for (const o of owned) o.dispose();
        owned.length = 0;
      }
    },

    isCacheEnabled() {
      return useCache;
    },

    isServicesReady() {
      return servicesReady;
    },

    getStatus() {
      return {
        ready: servicesReady,
        cacheEnabled: useCache,
        articleCount: articles.list().length,
        supplierKey: currentSupplier,
        supplierCount: suppliers.listSupplierIds().length,
        productsFolder,
        folderLocked,
        lastError,
      };
    },

    setSupplier(supplierKey) {
      currentSupplier = supplierKey;
      suppliers.addSupplier(supplierKey);
    },

    async deleteSupplier(id) {
      suppliers.removeSupplier(id);
      if (currentSupplier === id) currentSupplier = null;
      caching.initSupplierLists(false);
    },

    getCurrentSupplier() {
      return currentSupplier;
    },

    upsertArticle(article: Article) {
      const id = (article.id || createEntityId()) as EntityId;
      articles.upsert({ ...article, id });
    },

    getArticleByCode(code) {
      return articles.getByCode(code);
    },

    listArticles() {
      return articles.list();
    },
  };

  return api;
}

export function articleInfoToShared(a: ArticleInfo): CatalogArticle {
  return {
    id: (a.id as EntityId) || createEntityId(),
    code: a.code ?? "",
    name: a.name ?? a.code ?? "",
    unitPrice: a.unitPrice,
    listPrice: a.listPrice,
    supplierId: a.supplierId,
    category: a.category,
    model: a.model,
    finishCodes: a.finishCodes,
  };
}

/** UI helper — status from ProductAccess or empty idle snapshot. */
export function getCatalogStatusSnapshot(
  pa: ProductAccess | null | undefined,
): CatalogStatus {
  if (!pa) {
    return {
      ready: false,
      cacheEnabled: false,
      articleCount: 0,
      supplierKey: null,
      supplierCount: 0,
      productsFolder: null,
      folderLocked: false,
    };
  }
  return pa.getStatus();
}
