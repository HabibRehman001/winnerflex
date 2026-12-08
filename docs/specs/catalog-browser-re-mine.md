# Catalog Browser RE mine → seed expansion (Wave 2 / lane B)

**Target:** `packages/app-shell/src/cad/catalogBrowserData.ts`  
**UI:** CadShell Browser tab (`RightSidebar.tsx`)  
**Date:** 2026-12-02

---

## How mined

1. **PE_QUEUE** — catalogue-related binaries:
   - `CatalogueBrowser.exe`, `NewCatalogueBrowser.dll`, `Catalogue_Module.dll`,
     `Catalogue_Interfaces.dll`, `GetCatalogue.rex`, `prodacc.dll`
2. **Ghidra string samples** (`iso_re_artifacts/full_extract/ghidra_out/*atalog*_strings.json`,
   `*prodacc*_strings.json`, `*drawing*_strings.json`):
   - UI / schema cues: `ArticleCode`, `PRODUCTS` / `FINISHES` SQLite insert shapes,
     `Base unit` / `Wall unit` / `Tall unit` placement strings,
     `cataloguefavourites*.strm`, `IDM_CATALOGUEFAVOURITES_POPUP`,
     Browser log lines (`Product Code` / `Search Text`).
   - **No full manufacturer article dump** in PE strings (Btrieve-backed at runtime).
3. **Demo catalogue packages** (`WINN*.EXE` = ZIP) → `CODEPICS/*.wig` basenames:
   - Unique non-`WINNER*` / non-numeric stems ≈ **134 article codes** (e.g. `BEQ60`,
     `WA-U120-5`, `MW12604`, `MIX-117`, `KSB60-M-5`, `DGW60125`).
   - Numeric stems (e.g. `201`, `333`) treated as finish/sample picture ids →
     `FIN-{n}` decor rows (`re-wig-numeric`).
4. **Dims / prices** are **not** present as structured fields in the mined strings /
   WIG filenames → marked `dimsProvenance: "UNKNOWN"` /
   `priceProvenance: "UNKNOWN"` (except prior CadShell `seed` rows).

## Provenance tags

| Tag | Meaning |
| --- | --- |
| `seed` | Pre-expansion CadShell demo articles |
| `re-wig` | Code = CODEPICS `*.wig` stem |
| `re-wig-numeric` | Code derived from numeric CODEPICS stem |
| `UNKNOWN` | Invented manufacturer-like SKU (width grids, niches, handles, etc.) |

## Browser wiring

- `CATALOG_CATEGORY_COUNTS` — live reduce over `CATALOG_ARTICLES`; category strip
  shows per-category counts (`title` / `data-count` / `.wf-cat-count`).
- Favorites persist via `localStorage` key `wf.catalog.favorites.v1`
  (`loadCatalogFavorites` / `saveCatalogFavorites`).

## Counts (this expansion)

See `CATALOG_ARTICLES.length` and `CATALOG_CATEGORY_COUNTS` in source (≥ 200 articles).
