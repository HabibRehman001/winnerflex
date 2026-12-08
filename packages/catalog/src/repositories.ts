/**
 * In-memory repository adapters — stand-ins for Btrieve-like backends.
 * Spec: docs/specs/catalog-prodacc.md
 */

import { createEntityId } from "@studiocad/shared";
import type {
  AdminCatalogueStore,
  ArticleInfo,
  ArticleRepository,
  CatalogueHeaderRepository,
  CodeCollectionStore,
  DetailInfoCache,
  ExtraInfoRepository,
  FinishRepository,
  GroupRepository,
  ModelRepository,
  OverridesRepository,
  ProductAccessCaching,
  ProofingService,
  SearchSupplierCache,
  SupplierCollection,
  SynonymRepository,
  UserUrlRepository,
} from "./types.js";

const CAMPAIGN_PRODUCTS = "CAMPAIGNPRODUCTS";

export function createArticleRepository(): ArticleRepository {
  let useCache = true;
  const byId = new Map<string, ArticleInfo>();
  const byCode = new Map<string, ArticleInfo>();
  let opened = false;

  return {
    async open(_pathHint) {
      opened = true;
    },
    async get(id) {
      if (!opened) return null;
      return byId.get(id) ?? null;
    },
    getByCode(code) {
      return byCode.get(code);
    },
    upsert(article) {
      const id = article.id || createEntityId();
      const row: ArticleInfo = { ...article, id };
      if (useCache) {
        byId.set(id, row);
        byCode.set(row.code, row);
      }
    },
    list() {
      return [...byId.values()];
    },
    setUseCache(use) {
      const prev = useCache;
      if (prev && !use) {
        byId.clear();
        byCode.clear();
      }
      useCache = use;
      return prev;
    },
    flushCache() {
      byId.clear();
      byCode.clear();
    },
  };
}

export function createOverridesRepository(): OverridesRepository {
  let useCache = true;
  const primary = new Map<number, Record<string, unknown>>();
  const secondary = new Map<number, Record<string, unknown>>();
  const ids: number[] = [];

  return {
    setUseCache(use) {
      if (useCache && !use) {
        primary.clear();
        secondary.clear();
        ids.length = 0;
      }
      useCache = use;
    },
    flushCache() {
      primary.clear();
      secondary.clear();
      ids.length = 0;
    },
    async listOverrideIds() {
      return [...ids];
    },
    putOverride(id, data) {
      if (!useCache) return;
      primary.set(id, data);
      secondary.set(id, { ...data });
      if (!ids.includes(id)) ids.push(id);
    },
  };
}

export function createCatalogueHeaderRepository(
  supplierKey = 0,
): CatalogueHeaderRepository {
  const handle = { kind: "catalogue-header" as const, supplierKey };
  return {
    getPointer() {
      return handle;
    },
  };
}

export const createHeaderRepository = createCatalogueHeaderRepository;

export function createStubGroupRepository(): GroupRepository {
  return { flush() {} };
}
export function createStubModelRepository(): ModelRepository {
  return { flush() {} };
}
export function createStubFinishRepository(): FinishRepository {
  return { flush() {} };
}
export function createStubExtraInfoRepository(): ExtraInfoRepository {
  return { flush() {} };
}
/** Required by productAccess.ts — synonym storage stub. */
export function createStubSynonymRepository(): SynonymRepository {
  return { flush() {} };
}

export function createDetailInfoCache(): DetailInfoCache {
  const entries: unknown[] = [];
  return {
    flush() {
      entries.length = 0;
    },
  };
}

export function createProofingService(): ProofingService {
  return { flushCache() {} };
}

/** Required by productAccess.ts — user URL entry cache stub. */
export function createUserUrlRepository(): UserUrlRepository {
  const urls = new Map<string, string>();
  return {
    flushCache() {
      urls.clear();
    },
  };
}

export function createStubFlushable(): DetailInfoCache &
  ProofingService &
  UserUrlRepository &
  GroupRepository &
  ModelRepository &
  FinishRepository &
  ExtraInfoRepository &
  SynonymRepository &
  AdminCatalogueStore {
  return {
    flush() {},
    flushCache() {},
  };
}

export function createSupplierCollection(): SupplierCollection {
  const ids = new Set<number>();
  return {
    campaignName: CAMPAIGN_PRODUCTS,
    flushCache(_arg) {
      ids.clear();
    },
    listSupplierIds() {
      return [...ids];
    },
    addSupplier(id) {
      ids.add(id);
    },
    removeSupplier(id) {
      ids.delete(id);
    },
  };
}

export function createCodeCollectionStore(): CodeCollectionStore {
  return {
    flush(_mode) {},
  };
}

export function createAdminCatalogueStore(): AdminCatalogueStore {
  return { flush() {} };
}

export function createProductAccessCaching(
  suppliers?: SupplierCollection,
): ProductAccessCaching {
  return {
    initSupplierLists(_force) {
      void suppliers?.campaignName;
    },
  };
}

export const createCaching = createProductAccessCaching;

/** Search-DB supplier cache entries (FlushCache fan-out target). */
export function createSearchSupplierCache(): SearchSupplierCache {
  const entries: unknown[] = [];
  return {
    flush() {
      entries.length = 0;
    },
    size() {
      return entries.length;
    },
  };
}

/** Required by productAccess.ts — products-folder lock gate (empty path fails). */
export function tryAcquireFolderLock(productsFolder: string): boolean {
  return productsFolder.trim().length > 0;
}
