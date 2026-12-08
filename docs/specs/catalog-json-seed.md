# Spec: Catalog JSON seed / import

**Package:** `packages/catalog`  
**UI:** Catalog panel → **Load catalog JSON…**  
**Status:** Clean-room interchange (no vendor dump found)

---

## Survey note (2026-11-25)

Searched `iso_re_artifacts/` and `winnerdesign_app/` for extracted catalog/article JSON suitable as seed. Result: **none** — only Ghidra xref/decompile metadata and report form name lists mentioning “articles”. StudioCAD therefore defines a minimal JSON shape and ships `packages/catalog/samples/catalog-sample.json`.

## CadShell Browser expansion (2026-12-02)

Browser seed lives in `packages/app-shell/src/cad/catalogBrowserData.ts` (259 articles). Article **codes** mined from demo `CODEPICS/*.wig` + PE string cues; dims/prices mostly `UNKNOWN`. See [catalog-browser-re-mine.md](./catalog-browser-re-mine.md).

### Wave 3 — ProductAccess behind RightSidebar (2026-12-02)

CadShell Browser no longer filters the inlined `CATALOG_ARTICLES` array alone:

- `catalogAccessStore.ts` initializes `@studiocad/catalog` **ProductAccess**, restores `localStorage`, or seeds the **259 RE** rows as default bootstrap (`source: "stub"`).
- Code search uses `searchProductAccessByCode` (RE `FindArticleInFilter` analogy); favourites are shared across **Kitchen / Appliances** catalogue tabs.
- **My Macros** (`catalogMacros.ts`) — one-click place sets (builtin Sink set = SK600 + SNK-1B + TAP-CH); save selection / picklist as macro.
- Picklist qty is editable (`setPicklistQtyForCode`).
- Design / Tools menus: Load / Export catalog JSON + Reset to RE seed.

---

## Document shape

```json
{
  "version": 1,
  "articles": [
    {
      "code": "BASE-600",
      "name": "Base cabinet 600",
      "category": "Base",
      "unitPrice": 420,
      "listPrice": 420,
      "finishCodes": ["WHT", "OAK"],
      "supplierId": "optional-opaque-id"
    }
  ]
}
```

| Field | Required | Notes |
| ----- | -------- | ----- |
| `articles` | yes | Non-empty array |
| `articles[].code` | yes | Non-empty string; merge key |
| `articles[].name` | yes | Non-empty string |
| `category` | no | Filter label |
| `unitPrice` / `listPrice` | no | Finite numbers |
| `finishCodes` | no | String array |
| `supplierId` | no | Opaque string → EntityId |
| `version` | no | Informational |

---

## Load modes

- **merge** — upsert by `code` (update existing, add new).
- **replace** — clear in-memory article store, then upsert all rows from the file.

## Export / reset (UI)

- **Export catalog JSON…** — downloads current in-memory articles via `articlesToCatalogJsonFile` / `downloadCatalogJsonFile`.
- **Reset to stub catalog** — confirms, then clears `localStorage` key `studiocad.catalog.articles.v1` and `resetToStubCatalogArticles` (flush + re-seed `DEMO_CATALOG_ARTICLES`).

## Persistence

- After **Load** (merge/replace) or **Seed demo**, articles are written to `localStorage` (`saveCatalogArticlesToLocalStorage`) with `"source": "stub" | "custom"`.
- On workbench init, `loadCatalogArticlesFromLocalStorage` restores that document (replace) when present; otherwise the stub demo seed runs.
- Catalog header shows **Stub** vs **Custom** from that provenance.

APIs: `parseCatalogJson`, `loadCatalogJsonIntoProductAccess`, `articlesToCatalogJsonFile`, `downloadCatalogJsonFile` in `catalogJson.ts`; `resetToStubCatalogArticles` in `demoSeed.ts`; `saveCatalogArticlesToLocalStorage` / `loadCatalogArticlesFromLocalStorage` / `clearCatalogArticlesLocalStorage` in `catalogStorage.ts`.
