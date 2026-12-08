/**
 * Catalog contracts — clean-room from docs/specs/catalog-prodacc.md.
 * Behavioural ref: iso_re_artifacts/BINARY_RE_PRODACC.md
 */

import type { CatalogArticle, EntityId } from "@studiocad/shared";

export type LibraryMode = 0 | 1 | 4 | number;

export interface CatalogConfig {
  productsFolder: string;
  /** Supplier / milieu id passed into InitServices */
  supplierKey: number;
  /** When true, take multi-user folder lock on products folder */
  acquireFolderLock: boolean;
  libraryMode?: LibraryMode;
}

export interface InitServicesResult {
  ok: boolean;
  /** Opaque handle list (Tuint32Array* analogy) */
  handles?: number[];
  error?: "folder_lock_failed" | "db_connect_failed" | "disabled_global_create";
}

/** Article row used by repositories — compatible with shared CatalogArticle. */
export type ArticleInfo = CatalogArticle & {
  supplierKey?: number;
  payload?: unknown;
};

/** Local alias kept for early scaffold call sites. */
export type Article = ArticleInfo;

export interface ArticleRepository {
  open(pathHint?: string | null): Promise<void>;
  get(id: string): Promise<ArticleInfo | null>;
  getByCode(code: string): ArticleInfo | undefined;
  upsert(article: ArticleInfo): void;
  list(): ArticleInfo[];
  setUseCache(use: boolean): boolean;
  flushCache(): void;
}

export interface OverridesRepository {
  setUseCache(use: boolean): void;
  flushCache(): void;
  listOverrideIds(): Promise<number[]>;
  putOverride(id: number, data: Record<string, unknown>): void;
}

export interface CatalogueHeaderRepository {
  getPointer(): unknown;
}

export interface GroupRepository {
  flush?(): void;
}

export interface ModelRepository {
  flush?(): void;
}

export interface FinishRepository {
  flush?(): void;
}

export interface ExtraInfoRepository {
  flush?(): void;
}

export interface SynonymRepository {
  flush?(): void;
}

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
  readonly campaignName: string;
  flushCache(arg: number): void;
  listSupplierIds(): number[];
  addSupplier(id: number): void;
  removeSupplier(id: number): void;
}

export interface CodeCollectionStore {
  flush(mode: number): void;
}

export interface AdminCatalogueStore {
  flush?(): void;
}

export interface ProductAccessCaching {
  initSupplierLists(force: boolean): void;
}

/** Search-DB supplier cache (flushed with parent FlushCache). */
export interface SearchSupplierCache {
  flush(): void;
  size(): number;
}

/** Snapshot for app-shell catalog status strip. */
export interface CatalogStatus {
  ready: boolean;
  cacheEnabled: boolean;
  articleCount: number;
  supplierKey: number | null;
  supplierCount: number;
  productsFolder: string | null;
  folderLocked: boolean;
  lastError?: InitServicesResult["error"];
}

export interface ProductAccess {
  initServices(cfg: CatalogConfig): Promise<InitServicesResult>;
  /**
   * Returns previous global use-cache flag.
   * Turning off while previously on → flushCache(flushArg) then fan-out.
   */
  setUseCache(use: boolean, flushArg?: boolean): boolean;
  flushCache(keepVectorEntries: boolean): void;
  isCacheEnabled(): boolean;
  isServicesReady(): boolean;
  getStatus(): CatalogStatus;

  readonly articles: ArticleRepository;
  readonly overrides: OverridesRepository;
  readonly headers: CatalogueHeaderRepository;
  readonly groups: GroupRepository;
  readonly models: ModelRepository;
  readonly finishes: FinishRepository;
  readonly extras: ExtraInfoRepository;
  readonly synonyms: SynonymRepository;
  readonly detailCache: DetailInfoCache;
  readonly proofing: ProofingService;
  readonly userUrls: UserUrlRepository;
  readonly suppliers: SupplierCollection;
  readonly codeCollections: CodeCollectionStore;
  readonly adminCatalogues: AdminCatalogueStore;
  readonly caching: ProductAccessCaching;
  readonly searchSupplierCache: SearchSupplierCache;

  setSupplier(supplierKey: number): void;
  deleteSupplier(id: number): Promise<void>;
  getCurrentSupplier(): number | null;

  /** Convenience helpers (scaffold / UI). */
  upsertArticle(article: Article): void;
  getArticleByCode(code: string): Article | undefined;
  listArticles(): Article[];
}

export interface CatalogModule {
  /** When true, initProductAccess returns null (DisableGlobalCreate analogy). */
  disableGlobalCreate: boolean;
  initProductAccess(cfg: CatalogConfig): Promise<ProductAccess | null>;
  globals(): { productAccess: ProductAccess | null };
  resetForTests(): void;
}

export type { EntityId };
