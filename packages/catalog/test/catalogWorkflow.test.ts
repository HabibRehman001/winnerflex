import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createProductAccess, filterArticlesByCategory, filterArticlesByModelAndFinish,
  filterArticlesBySupplier, loadCatalogArticlesFromLocalStorage, loadCatalogJsonIntoProductAccess,
  parseCatalogJson, saveCatalogArticlesToLocalStorage, searchArticlesByCode,
  searchProductAccess, searchProductAccessByCode,
} from "../src/index.js";

test("catalog filters compose and browser storage preserves custom article identity", async () => {
  const rows = parseCatalogJson({ articles: [
    { id: "a", code: "BASE-1", name: "Base cabinet", supplierId: "supplier-1", category: "Base", model: "Studio", finishCodes: ["oak"], unitPrice: 100 },
    { id: "b", code: "BASE-2", name: "Base oak cabinet", supplierId: "supplier-2", category: "Base", model: "Studio", finishCodes: ["oak"], unitPrice: 200 },
    { id: "c", code: "WALL-1", name: "Oak cabinet", supplierId: "supplier-1", category: "Wall", model: "Timber", finishCodes: ["oak"], unitPrice: 300 },
  ] });
  assert.ok(rows.ok);
  const original = createProductAccess();
  const config = { productsFolder: "StudioCAD/products", supplierKey: 7, acquireFolderLock: false };
  assert.ok((await original.initServices(config)).ok);
  assert.equal(loadCatalogJsonIntoProductAccess(original, rows.value, "replace").articleCount, 3);
  const bySearch = searchProductAccess(original, "OAK");
  const bySupplier = filterArticlesBySupplier(bySearch, "supplier-1");
  const byCategory = filterArticlesByCategory(bySupplier, "Base");
  assert.deepEqual(filterArticlesByModelAndFinish(byCategory, "Studio", "oak").map((row) => row.id), ["a"]);
  assert.deepEqual(searchArticlesByCode(original.listArticles(), "BASE").map((r) => r.code), ["BASE-1", "BASE-2"]);
  assert.equal(searchProductAccessByCode(original, "WALL-1")[0]?.code, "WALL-1");

  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: {
      setItem: (key: string, value: string) => storage.set(key, value),
      getItem: (key: string) => storage.get(key) ?? null,
    },
  });
  try {
    assert.equal(saveCatalogArticlesToLocalStorage(original), true);
    const restored = createProductAccess();
    assert.ok((await restored.initServices(config)).ok);
    const loaded = loadCatalogArticlesFromLocalStorage(restored);
    assert.ok(loaded.ok);
    assert.equal(loaded.source, "custom");
    assert.equal(restored.getArticleByCode("BASE-1")?.id, "a");
    assert.equal(restored.getArticleByCode("BASE-1")?.model, "Studio");
    assert.deepEqual(restored.getArticleByCode("BASE-1")?.finishCodes, ["oak"]);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
