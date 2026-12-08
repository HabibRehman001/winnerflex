/**
 * Catalog / product access (clean-room).
 * Spec: docs/specs/catalog-prodacc.md
 * Behavioural ref: iso_re_artifacts/BINARY_RE_PRODACC.md
 */

export type {
  AdminCatalogueStore,
  Article,
  ArticleInfo,
  ArticleRepository,
  CatalogConfig,
  CatalogModule,
  CatalogStatus,
  CatalogueHeaderRepository,
  CodeCollectionStore,
  DetailInfoCache,
  ExtraInfoRepository,
  FinishRepository,
  GroupRepository,
  InitServicesResult,
  LibraryMode,
  ModelRepository,
  OverridesRepository,
  ProductAccess,
  ProductAccessCaching,
  ProofingService,
  SearchSupplierCache,
  SupplierCollection,
  SynonymRepository,
  UserUrlRepository,
} from "./types.js";

export {
  articleInfoToShared,
  createProductAccess,
  getCatalogStatusSnapshot,
} from "./productAccess.js";

export { catalogModule, createCatalogModule } from "./catalogModule.js";

export {
  createAdminCatalogueStore,
  createArticleRepository,
  createCaching,
  createCatalogueHeaderRepository,
  createCodeCollectionStore,
  createDetailInfoCache,
  createHeaderRepository,
  createOverridesRepository,
  createProductAccessCaching,
  createProofingService,
  createSearchSupplierCache,
  createStubExtraInfoRepository,
  createStubFinishRepository,
  createStubFlushable,
  createStubGroupRepository,
  createStubModelRepository,
  createStubSynonymRepository,
  createSupplierCollection,
  createUserUrlRepository,
  tryAcquireFolderLock,
} from "./repositories.js";

/** Shared domain alias used across packages. */
export type { CatalogArticle } from "@studiocad/shared";

/** Demo seed + search helpers for workbench UI. */
export {
  DEMO_CATALOG_ARTICLES,
  DEMO_SUPPLIERS,
  seedDemoCatalogArticles,
  resetToStubCatalogArticles,
  searchCatalogArticles,
  searchProductAccess,
  searchArticlesByCode,
  searchProductAccessByCode,
  collectArticleSupplierIds,
  demoSupplierLabel,
  listSupplierFilterOptions,
  filterArticlesBySupplier,
  inferCatalogArticleKind,
  catalogArticleKindLabel,
  listKindFilterOptions,
  filterArticlesByKind,
  resolveArticleCategory,
  listCategoryFilterOptions,
  filterArticlesByCategory,
  filterArticlesByModelAndFinish,
  resolveArticleListPrice,
  formatCatalogListPrice,
  filterArticlesByPriceRange,
  filterArticlesOnlyPriced,
  sortCatalogArticles,
  sortArticlesByName,
} from "./demoSeed.js";
export type {
  SeedDemoResult,
  CatalogArticleKind,
  CatalogNameSort,
  CatalogSort,
  CatalogSortDir,
  CatalogSortField,
} from "./demoSeed.js";

/** Clean-room catalog JSON import (merge/replace). */
export {
  parseCatalogJson,
  loadCatalogJsonIntoProductAccess,
  catalogJsonArticleToShared,
  articlesToCatalogJsonFile,
  stringifyCatalogJsonFile,
  downloadCatalogJsonFile,
} from "./catalogJson.js";
export type {
  CatalogJsonArticle,
  CatalogJsonFile,
  CatalogJsonLoadMode,
  CatalogJsonLoadResult,
  CatalogJsonParseResult,
  CatalogSource,
} from "./catalogJson.js";

/** localStorage persistence for catalog articles. */
export {
  CATALOG_ARTICLES_STORAGE_KEY,
  saveCatalogArticlesToLocalStorage,
  clearCatalogArticlesLocalStorage,
  loadCatalogArticlesFromLocalStorage,
} from "./catalogStorage.js";
export type { CatalogStorageLoadResult } from "./catalogStorage.js";

/** User + shared shop favourites (localStorage; JSON hand-share). */
export {
  CATALOG_USER_FAVOURITES_STORAGE_KEY,
  CATALOG_SHARED_FAVOURITES_STORAGE_KEY,
  DEFAULT_SHARED_FAVOURITES_NAME,
  FAVOURITES_HONESTY,
  loadUserFavourites,
  saveUserFavourites,
  loadSharedFavourites,
  saveSharedFavourites,
  toggleCodeInList,
  buildFavouritesDocument,
  parseFavouritesDocument,
  stringifyFavouritesDocument,
  applyFavouritesDocument,
  downloadFavouritesJson,
  exportAndDownloadFavourites,
} from "./favourites.js";
export type {
  SharedFavouritesList,
  FavouritesDocument,
} from "./favourites.js";

/** Local price-book overrides (article → unit price). */
export {
  CATALOG_PRICE_BOOK_STORAGE_KEY,
  PRICE_BOOK_LOCAL_HONESTY,
  createEmptyLocalPriceBook,
  parseLocalPriceBookDocument,
  stringifyLocalPriceBookDocument,
  loadLocalPriceBook,
  saveLocalPriceBook,
  getLocalPriceBookOverrides,
  setLocalPriceBookOverride,
  clearLocalPriceBookOverride,
  downloadLocalPriceBookJson,
  importLocalPriceBookJson,
} from "./priceBookLocal.js";
export type {
  LocalPriceBookOverrides,
  LocalPriceBookDocument,
} from "./priceBookLocal.js";

/** `.wig` ZIP / proprietary-payload awareness — docs/specs/wig-catalog-notes.md */
export {
  WIG_PICTURE_PAYLOAD_MAGIC,
  WIG_ZIP_LOCAL_MAGIC,
  classifyWigMemberName,
  classifyWigPayload,
  inspectWigContainer,
  looksLikeWigContainer,
  looksLikeWigPicturePayload,
  summarizeWigAwareness,
} from "./wig.js";
export type {
  WigContainerInspect,
  WigMemberRole,
  WigPayloadKind,
} from "./wig.js";
