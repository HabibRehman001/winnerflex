/**
 * Catalog module singleton — InitProductAccessPtr analogy.
 * Spec: docs/specs/catalog-prodacc.md
 */

import { createProductAccess } from "./productAccess.js";
import type { CatalogConfig, CatalogModule, ProductAccess } from "./types.js";

const CACHE_ON_MODES = new Set([0, 1, 4]);

export function createCatalogModule(opts?: {
  disableGlobalCreate?: boolean;
}): CatalogModule {
  let productAccess: ProductAccess | null = null;

  return {
    disableGlobalCreate: opts?.disableGlobalCreate ?? false,

    async initProductAccess(cfg: CatalogConfig) {
      if (this.disableGlobalCreate) return null;
      if (!productAccess) {
        productAccess = createProductAccess({
          disableGlobalCreate: this.disableGlobalCreate,
          libraryMode: cfg.libraryMode,
        });
        const mode = cfg.libraryMode ?? 0;
        if (CACHE_ON_MODES.has(mode as number)) {
          productAccess.setUseCache(true, false);
        }
        const result = await productAccess.initServices(cfg);
        if (!result.ok) {
          productAccess = null;
          return null;
        }
      }
      return productAccess;
    },

    globals() {
      return { productAccess };
    },

    resetForTests() {
      productAccess = null;
      this.disableGlobalCreate = false;
    },
  };
}

/** Process-wide catalog module. */
export const catalogModule: CatalogModule = createCatalogModule();
