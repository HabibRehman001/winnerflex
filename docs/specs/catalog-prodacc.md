# Spec: Catalog / product access (InitServices, caches, FlushCache)

**Package:** `packages/catalog`  
**Product:** StudioCAD clean-room  
**Status:** Behavioral contract from RE (`prodacc.dll`)  
**Finish note:** Spec authored **2026-11-25 00:23 PKT**

---

## Purpose

Abstract the catalogue / article access layer as **repository interfaces** with an explicit cache lifecycle. Vendor Btrieve storage becomes pluggable backends (SQLite / JSON / remote). StudioCAD must support init → open article store → optional folder lock → supplier lists → flush/disable cache without copying proprietary storage layouts.

---

## Public interfaces (TypeScript)

```ts
export type LibraryMode = 0 | 1 | 4 | number;

export interface CatalogConfig {
  productsFolder: string;
  /** Supplier / milieu id passed into InitServices */
  supplierKey: number;
  /** When true, take multi-user folder lock on products folder */
  acquireFolderLock: boolean;
  libraryMode?: LibraryMode;
}

/** Top-level product access facade (was TPhProductAccess). */
export interface ProductAccess {
  initServices(cfg: CatalogConfig): Promise<InitServicesResult>;
  setUseCache(use: boolean, flushArg?: boolean): boolean;
  flushCache(keepVectorEntries: boolean): void;

  articles: ArticleRepository;
  overrides: OverridesRepository;
  headers: CatalogueHeaderRepository;
  groups: GroupRepository;
  models: ModelRepository;
  finishes: FinishRepository;
  extras: ExtraInfoRepository;
  synonyms: SynonymRepository;
  detailCache: DetailInfoCache;
  proofing: ProofingService;
  userUrls: UserUrlRepository;
  suppliers: SupplierCollection;
  codeCollections: CodeCollectionStore;
  adminCatalogues: AdminCatalogueStore;

  setSupplier(supplierKey: number): void;
  deleteSupplier(id: number): Promise<void>;
}

export interface InitServicesResult {
  ok: boolean;
  /** Opaque id list / handle array analogy to Tuint32Array* return */
  handles?: number[];
  error?: "folder_lock_failed" | "db_connect_failed" | "disabled_global_create";
}

/** --- Repository abstractions (replace Btrieve_*Storage) --- */

export interface ArticleRepository {
  open(pathHint?: string | null): Promise<void>;
  get(id: string): Promise<ArticleInfo | null>;
  setUseCache(use: boolean): boolean; // returns previous
  flushCache(): void;
}

export interface OverridesRepository {
  setUseCache(use: boolean): void;
  flushCache(): void;
  listOverrideIds(): Promise<number[]>;
}

export interface CatalogueHeaderRepository {
  getPointer(): unknown;
}

export interface GroupRepository { /* stub */ }
export interface ModelRepository { /* stub */ }
export interface FinishRepository { /* stub */ }
export interface ExtraInfoRepository { /* stub */ }
export interface SynonymRepository { /* stub */ }

export interface DetailInfoCache {
  flush(): void;
}

export interface ProofingService {
  flushCache(): void;
}

export interface UserUrlRepository {
  flushCache(): void;
}

export interface SupplierCollection {
  /** Observed campaign collection name: "CAMPAIGNPRODUCTS" */
  flushCache(arg: number): void;
}

export interface CodeCollectionStore {
  flush(mode: number): void;
}

export interface AdminCatalogueStore { /* stub */ }

export interface ProductAccessCaching {
  initSupplierLists(force: boolean): void;
}

export interface ArticleInfo {
  id: string;
  code?: string;
  supplierId?: number;
  payload?: unknown;
}

/** Bootstrap */
export interface CatalogModule {
  /** Singleton create — skip if DisableGlobalCreate */
  initProductAccess(cfg: CatalogConfig): Promise<ProductAccess | null>;
  globals(): { productAccess: ProductAccess | null };
}
```

---

## Data models

### ProductAccess composition (init order)

Observed `InitServices(supplierKey, acquireFolderLock, unusedBool)` construction order:

| Step | Component | Notes |
| --- | ---: | --- |
| 1 | Owned-object vector | Slot for teardown when `flushCache(false)` |
| 2 | Optional folder lock | On products folder; fail → throw/log “Cannot connect to products-database” |
| 3 | Code collections | Nested array store |
| 4 | Admin catalogue array | |
| 5 | Catalogue header storage | ctor(supplierKey, self) |
| 6 | Group storage | |
| 7 | Model storage | |
| 8 | Finish storage | |
| 9 | **Overrides** storage | cache flag @ child |
| 10 | Extra info storage | |
| 11 | Detail info cache | |
| 12 | Synonyms storage | |
| 13 | Proofing service | |
| 14 | User URL access | |
| 15 | **Article info** storage | then `OpenFile(null)` |
| 16 | Supplier collection | name `"CAMPAIGNPRODUCTS"`, wired to extras |
| 17 | Cross-link shared ptr | into finish/model/group/header/article |
| 18 | Caching | `InitSupplierLists(false)`; prune stale suppliers; `SetSupplier(supplierKey)` |
| 19 | Optional Optimum DLL | registry `…\Setup\Directories` + `Executable files` → `\OPTIMUM.DLL` (stub / omit in StudioCAD v1) |

### Cache flags

| Scope | Behaviour |
| --- | --- |
| ProductAccess.useCache | Global bool; turning **off** while previously on → `flushCache(flushArg)` then fan-out SetUseCache to Article + Overrides |
| ArticleRepository | Own cache object; SetUseCache returns previous; Flush clears cache slots |
| OverridesRepository | Flag; Flush clears two cache objs + id vector |
| flushCache(keep) | Flushes code collections, search-supplier cache, article, detail, overrides, proofing, user URLs, supplier collection; if `!keep` tear down owned vector |

### Library mode default

When `libraryMode ∈ {0, 1, 4}` after singleton create → `setUseCache(true, false)` (cache **on** by default).

---

## Sequence notes

```
initProductAccess(cfg):
  if DisableGlobalCreate → null
  if no singleton:
    pa = new ProductAccess()
    if libraryMode in {0,1,4}: pa.setUseCache(true, false)
    pa.initServices(cfg)
  return singleton

initServices(cfg):
  alloc owned vector
  if cfg.acquireFolderLock:
    lock = InitFolderLock(productsFolder)
    if !lock → fail db_connect_failed
  construct repositories in order (headers…article)
  articles.open(null)
  wire shared context into child stores
  caching.initSupplierLists(false)
  delete stale suppliers if needed
  setSupplier(cfg.supplierKey)
  return handles

setUseCache(false):
  if was true → flushCache(flushArg)
  articles.setUseCache(false)
  overrides.setUseCache(false)

flushCache(keep):
  flush all child caches
  if !keep → destroy owned vector entries
```

---

## RE evidence links

| Artifact | Role |
| --- | --- |
| `iso_re_artifacts/BINARY_RE_PRODACC.md` | Cache map, exports, InitProductAccessPtr |
| `…/ghidra_out/prodacc_InitServices_0x106f1e60.c` | Full init order |
| `…/ghidra_out/prodacc_FlushCache_ArticleInfo_0x105bf6e0.c` | Article flush |
| `…/ghidra_out/prodacc_ctor_Overrides_0x106c7830.c` | Overrides ctor |
| `…/ghidra_out/prodacc.dll_TPhProductAccess_SetUseCache_*.c` | Fan-out |
| `…/ghidra_out/prodacc_FlushCache_TPhProductAccess_*.c` / related | Parent flush |
| Citations | InitServices `0x106f1e60`; Article FlushCache `0x105bf6e0`; Overrides ctor `0x106c7830` |

---

## Related: JSON seed import

No extracted article JSON was found under `iso_re_artifacts/`. Clean-room interchange and **Load catalog JSON…** are documented in [catalog-json-seed.md](./catalog-json-seed.md) (`parseCatalogJson` / `loadCatalogJsonIntoProductAccess`).

---

## Open unknowns

1. On-disk article/overrides file formats (Btrieve) — replace with StudioCAD schema; do not reverse schema byte-for-byte unless needed for migration tools.
2. Exact `Tuint32Array*` return semantics from InitServices (handle list contents).
3. `param_3` third bool on InitServices — observed always `false` from InitProductAccessPtr; purpose unclear.
4. CatalogueDetailsCacheEntry pruning rules beyond “delete supplier then re-init lists”.
5. Optimum / campaign product behaviour — stub only for v1.
