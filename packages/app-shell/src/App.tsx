import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  addCabinetPlaceholder,
  addRoomPlaceholder,
  addWorktopPlaceholder,
  buildImportPipelineSnapshot,
  formatImportPipelineLastRun,
  getImportPipelineStageDetail,
  isGapiStubExtension,
  isModelConverterStubExtension,
  makeImportPipelineLastRun,
  modelConverterStubAcceptAttr,
  gapiStubAcceptAttr,
  MODELCONVERTER_STUB_STATUS_MESSAGE,
  GAPI_STUB_STATUS_MESSAGE,
  coerceGltfJsonSummary,
  countNodes,
  createDecorWithDefaults,
  defaultDecorName,
  createEmptyDocument,
  createSceneGraph,
  downloadExportJson,
  exportDocumentStub,
  getSupportedFormatFilter,
  import3DIntoDocument,
  landGltf,
  placeCatalogArticleInDrawing,
  summarizeSceneGraph,
  type Decor3D,
  type DecorSlotName,
  type DocumentModel,
  type ExportFormat,
  type ImportPipelineLastRun,
  type ImportPipelineStageId,
  type SceneGraph,
  type SceneObject,
} from "@studiocad/drawing";
import {
  attachGltfSummaryToProject,
  createProjectManager,
  detachAllGltfSummariesFromProject,
  detachGltfSummaryFromProject,
  makeProjectFileName,
  markProjectDirty,
  type ProjectGltfSummaryLink,
  type StudioProject,
} from "@studiocad/project";
import {
  addOfferLine,
  createEmptyOffer,
  updateTotalDiscount,
  type Offer,
} from "@studiocad/pricing";
import {
  articlesToCatalogJsonFile,
  clearCatalogArticlesLocalStorage,
  createCatalogModule,
  demoSupplierLabel,
  downloadCatalogJsonFile,
  filterArticlesByCategory,
  filterArticlesByKind,
  filterArticlesByPriceRange,
  filterArticlesOnlyPriced,
  filterArticlesBySupplier,
  formatCatalogListPrice,
  getCatalogStatusSnapshot,
  listCategoryFilterOptions,
  listKindFilterOptions,
  listSupplierFilterOptions,
  loadCatalogArticlesFromLocalStorage,
  loadCatalogJsonIntoProductAccess,
  parseCatalogJson,
  resetToStubCatalogArticles,
  resolveArticleCategory,
  resolveArticleListPrice,
  saveCatalogArticlesToLocalStorage,
  seedDemoCatalogArticles,
  searchProductAccess,
  sortCatalogArticles,
  type Article,
  type CatalogArticleKind,
  type CatalogSort,
  type CatalogSortField,
  type CatalogSource,
  type CatalogStatus,
  type ProductAccess,
} from "@studiocad/catalog";
import {
  createFeatureFlags,
  createRenderBridge,
  createAppShellCloudHooks,
  createStubShowcase,
} from "@studiocad/render-bridge";
import { listRegisteredExtensions } from "@studiocad/model-io";

type StatusTone = "idle" | "ok" | "warn";

type DecorListFilter = "all" | "visible" | "hidden" | "locked";

/** Display-only room facet: all rooms, unassigned, or a specific project room id. */
type DecorListRoomFilter = "all" | "unassigned" | string;

const DECOR_LIST_FILTERS: Array<{ id: DecorListFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "visible", label: "Visible" },
  { id: "hidden", label: "Hidden" },
  { id: "locked", label: "Locked" },
];

const DECOR_LIST_ROOM_BASE_FILTERS: Array<{
  id: "all" | "unassigned";
  label: string;
}> = [
  { id: "all", label: "All rooms" },
  { id: "unassigned", label: "Unassigned" },
];


/** Last-N stack of place actions (room/worktop/cabinet/décor). */
type PlaceUndoEntry =
  | { type: "object"; id: string; kind: string; name: string }
  | {
      type: "object-delete";
      object: SceneObject;
      parentId: string;
      siblingIndex: number;
    }
  | {
      type: "room-edit";
      id: string;
      previous: { name: string; supplierHint: string };
      next: { name: string; supplierHint: string };
    }
  | {
      type: "room-reorder";
      id: string;
      fromIndex: number;
      toIndex: number;
    }
  | { type: "decor"; id: number }
  | { type: "decor-delete"; decor: Decor3D }
  | { type: "decor-name"; id: number; previous: string; next: string }
  | { type: "decor-notes"; id: number; previous: string; next: string }
  | {
      type: "decor-meta";
      id: number;
      field: "articleCode" | "finish" | "supplier" | "category";
      previous: string;
      next: string;
    }
  | {
      type: "decor-list-price";
      id: number;
      previous: number | null;
      next: number | null;
    }
  | {
      type: "decor-quantity";
      id: number;
      previous: number;
      next: number;
    }
  | {
      type: "decor-room";
      id: number;
      previous: string | null;
      next: string | null;
    }
  | {
      type: "decor-room-bulk";
      next: string | null;
      changes: Array<{ id: number; previous: string | null }>;
    }
  | {
      type: "decor-param";
      id: number;
      slot: DecorSlotName;
      previous: number;
      next: number;
    }
  | {
      type: "decor-position";
      id: number;
      axis: "x" | "y" | "z";
      previous: number;
      next: number;
    }
  | {
      type: "decor-rotation";
      id: number;
      axis: "x" | "y" | "z";
      previous: number;
      next: number;
    }
  | {
      type: "decor-scale";
      id: number;
      axis: "x" | "y" | "z";
      previous: number;
      next: number;
    }
  | {
      type: "decor-transform";
      id: number;
      previous: DecorTransformSnapshot;
    }
  | {
      type: "decor-reorder";
      id: number;
      fromIndex: number;
      toIndex: number;
    }
  | {
      type: "decor-visibility";
      id: number;
      previous: boolean;
      next: boolean;
    }
  | {
      type: "decor-lock";
      id: number;
      previous: boolean;
      next: boolean;
    };

type DecorVec3 = { x: number; y: number; z: number };

type DecorTransformSnapshot = {
  position: DecorVec3;
  rotation: DecorVec3;
  scale: DecorVec3;
  offsets: { offsetX: number; offsetY: number; offsetZ: number };
};

const DECOR_TRANSFORM_OFFSETS = ["offsetX", "offsetY", "offsetZ"] as const;

const DEFAULT_DECOR_TRANSFORM: DecorTransformSnapshot = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
  offsets: { offsetX: 0, offsetY: 0, offsetZ: 0 },
};


function captureDecorTransformSnapshot(decor: Decor3D): DecorTransformSnapshot {
  return {
    position: { ...decor.grip.getPosition() },
    rotation: { ...decor.grip.getRotation() },
    scale: { ...decor.grip.getScale() },
    offsets: {
      offsetX:
        decor.params.find((s) => s.name === "offsetX")?.parameter?.value ?? 0,
      offsetY:
        decor.params.find((s) => s.name === "offsetY")?.parameter?.value ?? 0,
      offsetZ:
        decor.params.find((s) => s.name === "offsetZ")?.parameter?.value ?? 0,
    },
  };
}

function applyDecorTransformSnapshot(
  decor: Decor3D,
  snap: DecorTransformSnapshot,
): void {
  decor.grip.setPosition(snap.position.x, snap.position.y, snap.position.z);
  decor.grip.setRotation(snap.rotation.x, snap.rotation.y, snap.rotation.z);
  decor.grip.setScale(snap.scale.x, snap.scale.y, snap.scale.z);
  for (const name of DECOR_TRANSFORM_OFFSETS) {
    const slot = decor.params.find((s) => s.name === name);
    if (slot?.parameter) {
      slot.parameter = { ...slot.parameter, value: snap.offsets[name] };
    }
  }
}

function decorTransformSnapshotsEqual(
  a: DecorTransformSnapshot,
  b: DecorTransformSnapshot,
): boolean {
  return (
    a.position.x === b.position.x &&
    a.position.y === b.position.y &&
    a.position.z === b.position.z &&
    a.rotation.x === b.rotation.x &&
    a.rotation.y === b.rotation.y &&
    a.rotation.z === b.rotation.z &&
    a.scale.x === b.scale.x &&
    a.scale.y === b.scale.y &&
    a.scale.z === b.scale.z &&
    a.offsets.offsetX === b.offsets.offsetX &&
    a.offsets.offsetY === b.offsets.offsetY &&
    a.offsets.offsetZ === b.offsets.offsetZ
  );
}

const PLACE_UNDO_MAX = 32;
/** Cap for “Add all filtered” décor batch from catalog. */
const ADD_ALL_FILTERED_CAP = 50;
/** HTML5 DataTransfer type for catalog-row → Viewport Add-to-project drops. */
const CATALOG_ARTICLE_MIME = "application/x-studiocad-catalog-article";
/** HTML5 DataTransfer type for Decor3D list reorder drops. */
const DECOR_ID_MIME = "application/x-studiocad-decor-id";
/** HTML5 DataTransfer type for Rooms list reorder drops. */
const ROOM_ID_MIME = "application/x-studiocad-room-id";
/** Rooms-panel drop-target key for clearing décor roomId. */
const ROOM_DROP_UNASSIGNED = "__unassigned__";

function removeSceneNodeReparent(
  node: SceneGraph["root"],
  id: string,
): SceneGraph["root"] {
  const nextChildren: SceneGraph["root"]["children"] = [];
  for (const child of node.children) {
    if (child.id === id) {
      for (const grand of child.children) {
        nextChildren.push({ ...grand, children: [...grand.children] });
      }
    } else {
      nextChildren.push(removeSceneNodeReparent(child, id));
    }
  }
  return { ...node, children: nextChildren };
}

const DEFAULT_ROOM_HEIGHT_MM = 2500;

function formatRoomFootprintHint(
  widthMm: number,
  depthMm: number,
  heightMm: number = DEFAULT_ROOM_HEIGHT_MM,
): string {
  return `${widthMm}×${depthMm}×${heightMm} mm`;
}

/** Floor area in m² from footprint mm (width × depth). */
function floorAreaM2FromMm(widthMm: number, depthMm: number): number {
  const w = Number.isFinite(widthMm) ? Math.max(0, widthMm) : 0;
  const d = Number.isFinite(depthMm) ? Math.max(0, depthMm) : 0;
  return (w * d) / 1_000_000;
}

function formatFloorAreaM2(areaM2: number): string {
  if (!Number.isFinite(areaM2)) return "0.00";
  return areaM2.toFixed(2);
}

function parseRoomFootprintHint(hint?: string): {
  widthMm: number;
  depthMm: number;
  heightMm: number;
} {
  const raw = (hint ?? "").trim();
  const m3 =
    /^(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*mm\s*$/.exec(
      raw,
    );
  if (m3) {
    const widthMm = Number(m3[1]);
    const depthMm = Number(m3[2]);
    const heightMm = Number(m3[3]);
    return {
      widthMm: Number.isFinite(widthMm) ? widthMm : 3600,
      depthMm: Number.isFinite(depthMm) ? depthMm : 2400,
      heightMm: Number.isFinite(heightMm) ? heightMm : DEFAULT_ROOM_HEIGHT_MM,
    };
  }
  const m2 = /^(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*mm\s*$/.exec(raw);
  if (m2) {
    const widthMm = Number(m2[1]);
    const depthMm = Number(m2[2]);
    return {
      widthMm: Number.isFinite(widthMm) ? widthMm : 3600,
      depthMm: Number.isFinite(depthMm) ? depthMm : 2400,
      heightMm: DEFAULT_ROOM_HEIGHT_MM,
    };
  }
  return {
    widthMm: 3600,
    depthMm: 2400,
    heightMm: DEFAULT_ROOM_HEIGHT_MM,
  };
}

function findSceneNodeContext(
  root: SceneGraph["root"],
  id: string,
): { parentId: string; index: number } | null {
  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i]!;
    if (child.id === id) {
      return { parentId: root.id, index: i };
    }
    const nested = findSceneNodeContext(child, id);
    if (nested) return nested;
  }
  return null;
}

function insertSceneNodeAt(
  node: SceneGraph["root"],
  parentId: string,
  index: number,
  child: SceneGraph["root"],
): SceneGraph["root"] {
  if (node.id === parentId) {
    const next = [...node.children];
    const at = Math.max(0, Math.min(index, next.length));
    next.splice(at, 0, child);
    return { ...node, children: next };
  }
  return {
    ...node,
    children: node.children.map((c) =>
      insertSceneNodeAt(c, parentId, index, child),
    ),
  };
}

function renameSceneNode(
  node: SceneGraph["root"],
  id: string,
  name: string,
): SceneGraph["root"] {
  if (node.id === id) return { ...node, name };
  return {
    ...node,
    children: node.children.map((c) => renameSceneNode(c, id, name)),
  };
}

/** Drop matching nodes and their subtrees (used when clearing glTF imports). */
function removeSceneNodesById(
  node: SceneGraph["root"],
  ids: Set<string>,
): SceneGraph["root"] {
  return {
    ...node,
    children: node.children
      .filter((child) => !ids.has(child.id))
      .map((child) => removeSceneNodesById(child, ids)),
  };
}

/**
 * StudioCAD workbench — open/save project stubs, import, pricing panel.
 * Neutral branding; original chrome only.
 */
export function App() {
  const projectMgr = useMemo(() => createProjectManager(), []);
  const catalogModule = useMemo(() => createCatalogModule(), []);
  const renderBridge = useMemo(() => createRenderBridge(), []);
  const flags = useMemo(() => createFeatureFlags(), []);
  const cloudHooks = useMemo(() => createAppShellCloudHooks(), []);
  const import3dRef = useRef<HTMLInputElement>(null);
  const modelConverterStubRef = useRef<HTMLInputElement>(null);
  const gapiStubRef = useRef<HTMLInputElement>(null);
  const openProjectRef = useRef<HTMLInputElement>(null);
  const importProjectJsonRef = useRef<HTMLInputElement>(null);
  const loadCatalogJsonRef = useRef<HTMLInputElement>(null);
  const gltfCopyHintTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const [menuOpen, setMenuOpen] = useState(false);
  const [gltfCopyHint, setGltfCopyHint] = useState<string | null>(null);
  const [gltfImportError, setGltfImportError] = useState<{
    file: string;
    message: string;
  } | null>(null);
  const [importPipelineSelected, setImportPipelineSelected] =
    useState<ImportPipelineStageId | null>(null);
  const [importPipelineLastRun, setImportPipelineLastRun] =
    useState<ImportPipelineLastRun | null>(null);
  /** Viewport HTML5 drop highlight: OS file (.gltf/.glb) or catalog article. */
  const [canvasDropKind, setCanvasDropKind] = useState<
    "file" | "catalog" | null
  >(null);
  /** Decor3D list HTML5 reorder: dragged id + drop-before/after hint. */
  const [decorDragId, setDecorDragId] = useState<number | null>(null);
  const [decorDropHint, setDecorDropHint] = useState<{
    id: number;
    place: "before" | "after";
  } | null>(null);
  /** Rooms list drop target while dragging a décor row (assign roomId). */
  const [roomDropTargetId, setRoomDropTargetId] = useState<string | null>(
    null,
  );
  /** Rooms list HTML5 reorder: dragged room id + before/after hint. */
  const [roomDragId, setRoomDragId] = useState<string | null>(null);
  const [roomReorderHint, setRoomReorderHint] = useState<{
    id: string;
    place: "before" | "after";
  } | null>(null);
  /** Catalog panel OS-drop highlight for catalog `.json`. */
  const [catalogJsonDragActive, setCatalogJsonDragActive] = useState(false);
  const [helpMenuOpen, setHelpMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [doc, setDoc] = useState<DocumentModel>(() =>
    createEmptyDocument("Kitchen study"),
  );
  const [graph, setGraph] = useState<SceneGraph>(() =>
    createSceneGraph("Kitchen study"),
  );
  const [decors, setDecors] = useState<Decor3D[]>([]);
  const [decorListFilter, setDecorListFilter] =
    useState<DecorListFilter>("all");
  const [decorListRoomFilter, setDecorListRoomFilter] =
    useState<DecorListRoomFilter>("all");
  const [decorListSearch, setDecorListSearch] = useState("");
  const nextDecorId = useRef(1);
  const [project, setProject] = useState<StudioProject | null>(null);
  const [offer, setOffer] = useState<Offer>(() => createEmptyOffer());
  /** Décor quote discount % applied before VAT (default 0). */
  const [decorDiscountPct, setDecorDiscountPct] = useState(0);
  /** Décor quote VAT rate as percent (default 21). */
  const [decorVatPct, setDecorVatPct] = useState(21);
  /** Rooms panel draft (clean-room footprint stub, mm). */
  const [roomDraftName, setRoomDraftName] = useState("");
  const [roomDraftWidthMm, setRoomDraftWidthMm] = useState(3600);
  const [roomDraftDepthMm, setRoomDraftDepthMm] = useState(2400);
  const [roomDraftHeightMm, setRoomDraftHeightMm] = useState(
    DEFAULT_ROOM_HEIGHT_MM,
  );
  /** Selected room object id (Rooms panel list). */
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [articleCount, setArticleCount] = useState(0);
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>(() =>
    getCatalogStatusSnapshot(null),
  );
  const [productAccess, setProductAccess] = useState<ProductAccess | null>(
    null,
  );
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogSupplierFilter, setCatalogSupplierFilter] = useState("");
  const [catalogKindFilter, setCatalogKindFilter] = useState<
    CatalogArticleKind | ""
  >("");
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState("");
  const [catalogMinPrice, setCatalogMinPrice] = useState("");
  const [catalogMaxPrice, setCatalogMaxPrice] = useState("");
  const [catalogOnlyPriced, setCatalogOnlyPriced] = useState(false);
  const [catalogSort, setCatalogSort] = useState<CatalogSort>({
    field: "name",
    dir: "asc",
  });
  const [catalogArticles, setCatalogArticles] = useState<Article[]>([]);
  const [catalogSource, setCatalogSource] = useState<CatalogSource>("stub");
  const [lastSaveHint, setLastSaveHint] = useState<string | null>(null);
  const [placeUndo, setPlaceUndo] = useState<PlaceUndoEntry[]>([]);
  const [status, setStatus] = useState<{ tone: StatusTone; text: string }>({
    tone: "idle",
    text: "Ready — open/save a project, import 3D, or edit the quote.",
  });

  const formats = useMemo(() => listRegisteredExtensions(), []);
  const objectCount = doc.objects.length;
  const sceneNodeCount = countNodes(graph.root);

  useEffect(() => {
    flags.setFromCommandLine("STUB-RENDER=1");
    cloudHooks.initGatewayBasics(0, "StudioCAD");
    cloudHooks.initShowcase360(0, createStubShowcase());
    const gw = cloudHooks.drainGatewayLog?.() ?? [];
    if (gw.length) {
      setStatus({
        tone: "idle",
        text: `Gateway: ${gw.filter((l) => l.includes("ConnectModule")).join(" · ") || gw.join(" · ")}`,
      });
    }

    void (async () => {
      const pa = await catalogModule.initProductAccess({
        productsFolder: "StudioCAD/products",
        supplierKey: 1,
        acquireFolderLock: false,
        libraryMode: 0,
      });
      if (!pa) {
        setCatalogStatus(getCatalogStatusSnapshot(null));
        return;
      }
      setProductAccess(pa);
      const restored = loadCatalogArticlesFromLocalStorage(pa);
      if (restored.ok) {
        setCatalogArticles(pa.listArticles());
        setArticleCount(restored.articleCount);
        setCatalogSource(restored.source);
        setCatalogStatus(pa.getStatus());
        setStatus({
          tone: "ok",
          text: `Catalog restored from localStorage (${restored.source}) · ${restored.articleCount} articles`,
        });
      } else {
        const seeded = seedDemoCatalogArticles(pa);
        setCatalogArticles(pa.listArticles());
        setArticleCount(seeded.articles.length);
        setCatalogSource("stub");
        setCatalogStatus(pa.getStatus());
      }

      const sample =
        pa.getArticleByCode("BASE-600") ?? pa.listArticles()[0] ?? null;
      const o = createEmptyOffer();
      if (sample) {
        addOfferLine(o, {
          articleCode: sample.code,
          description: sample.name,
          qty: 2,
          unitPrice: sample.unitPrice ?? 0,
          discountPct: 5,
        });
      }
      setOffer({ ...o });
    })();
  }, [catalogModule, cloudHooks, flags]);

  const catalogSupplierOptions = useMemo(
    () => listSupplierFilterOptions(catalogArticles),
    [catalogArticles],
  );

  const catalogKindOptions = useMemo(
    () => listKindFilterOptions(catalogArticles),
    [catalogArticles],
  );

  const catalogCategoryOptions = useMemo(
    () => listCategoryFilterOptions(catalogArticles),
    [catalogArticles],
  );

  const catalogMinPriceNum = useMemo(() => {
    const t = catalogMinPrice.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [catalogMinPrice]);

  const catalogMaxPriceNum = useMemo(() => {
    const t = catalogMaxPrice.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [catalogMaxPrice]);

  const filteredCatalog = useMemo(() => {
    const searched = productAccess
      ? searchProductAccess(productAccess, catalogQuery)
      : catalogArticles;
    const bySupplier = filterArticlesBySupplier(
      searched,
      catalogSupplierFilter || null,
    );
    const byKind = filterArticlesByKind(
      bySupplier,
      catalogKindFilter || null,
    );
    const byCategory = filterArticlesByCategory(
      byKind,
      catalogCategoryFilter || null,
    );
    const byPrice = filterArticlesByPriceRange(
      byCategory,
      catalogMinPriceNum,
      catalogMaxPriceNum,
    );
    const byPriced = filterArticlesOnlyPriced(byPrice, catalogOnlyPriced);
    return sortCatalogArticles(byPriced, catalogSort);
  }, [
    productAccess,
    catalogArticles,
    catalogQuery,
    catalogSupplierFilter,
    catalogKindFilter,
    catalogCategoryFilter,
    catalogMinPriceNum,
    catalogMaxPriceNum,
    catalogOnlyPriced,
    catalogSort,
  ]);

  const filteredCatalogPriceSum = useMemo(() => {
    let sum = 0;
    let priced = 0;
    for (const a of filteredCatalog) {
      const p = resolveArticleListPrice(a);
      if (p == null) continue;
      sum += p;
      priced += 1;
    }
    return priced > 0 ? sum : null;
  }, [filteredCatalog]);

  function refreshCatalogUi(pa: ProductAccess = productAccess!) {
    if (!pa) return;
    setCatalogArticles(pa.listArticles());
    setArticleCount(pa.listArticles().length);
    setCatalogStatus(pa.getStatus());
  }

  function persistCatalogArticles(
    pa: ProductAccess = productAccess!,
    source: CatalogSource = catalogSource,
  ) {
    if (!pa) return;
    saveCatalogArticlesToLocalStorage(pa, source);
  }

  function seedDemoCatalog() {
    if (!productAccess) {
      setStatus({ tone: "warn", text: "Catalog not ready." });
      return;
    }
    const result = seedDemoCatalogArticles(productAccess);
    refreshCatalogUi(productAccess);
    // Seed alone keeps stub provenance unless catalog was already custom.
    const nextSource: CatalogSource =
      catalogSource === "custom" ? "custom" : "stub";
    setCatalogSource(nextSource);
    persistCatalogArticles(productAccess, nextSource);
    setStatus({
      tone: "ok",
      text: `Demo seed: +${result.added} added, ${result.skipped} already present.`,
    });
  }

  async function loadCatalogJsonFromFile(file: File) {
    if (!productAccess) {
      setStatus({ tone: "warn", text: "Catalog not ready." });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setStatus({
        tone: "warn",
        text: `Catalog JSON: could not read ${file.name}`,
      });
      return;
    }
    const parsed = parseCatalogJson(text);
    if (!parsed.ok) {
      setStatus({
        tone: "warn",
        text: `Catalog JSON invalid: ${parsed.error}`,
      });
      return;
    }
    const n = parsed.value.articles.length;
    const wantReplace = window.confirm(
      `Load ${n} article(s) from “${file.name}”.\n\nOK = REPLACE all in-memory articles\nCancel = choose MERGE instead`,
    );
    let mode: "merge" | "replace";
    if (wantReplace) {
      mode = "replace";
    } else {
      const wantMerge = window.confirm(
        `Merge ${n} article(s) from “${file.name}” by code (upsert)?\n\nCancel aborts the load.`,
      );
      if (!wantMerge) {
        setStatus({ tone: "idle", text: "Catalog JSON load cancelled." });
        return;
      }
      mode = "merge";
    }
    const result = loadCatalogJsonIntoProductAccess(
      productAccess,
      parsed.value,
      mode,
    );
    setCatalogSource("custom");
    refreshCatalogUi(productAccess);
    persistCatalogArticles(productAccess, "custom");
    setStatus({
      tone: "ok",
      text: `Catalog JSON ${result.mode}: +${result.added} added, ${result.updated} updated · ${result.articleCount} articles · ${file.name} · saved (Custom)`,
    });
  }

  function onLoadCatalogJsonPicked(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    void loadCatalogJsonFromFile(file);
  }

  function dataTransferHasOsFiles(dt: DataTransfer | null): boolean {
    if (!dt) return false;
    return Array.from(dt.types as Iterable<string>).includes("Files");
  }

  function onCatalogPanelDragEnter(e: DragEvent<HTMLElement>) {
    // Internal HTML5 D&D (article → Viewport, décor reorder) — ignore.
    if (!dataTransferHasOsFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    setCatalogJsonDragActive(true);
  }

  function onCatalogPanelDragOver(e: DragEvent<HTMLElement>) {
    if (!dataTransferHasOsFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    if (!catalogJsonDragActive) setCatalogJsonDragActive(true);
  }

  function onCatalogPanelDragLeave(e: DragEvent<HTMLElement>) {
    if (!dataTransferHasOsFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setCatalogJsonDragActive(false);
  }

  function onCatalogPanelDrop(e: DragEvent<HTMLElement>) {
    const dt = e.dataTransfer;
    const types = dt ? Array.from(dt.types as Iterable<string>) : [];
    // Let non-file payloads alone (catalog article / décor MIME).
    if (
      types.includes(CATALOG_ARTICLE_MIME) ||
      types.includes(DECOR_ID_MIME) ||
      !types.includes("Files")
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    setCatalogJsonDragActive(false);
    const file = fileFromDataTransfer(dt);
    if (!file) {
      setStatus({
        tone: "warn",
        text: "Catalog JSON drop failed: empty file payload.",
      });
      return;
    }
    const ext = extensionOfFileName(file.name);
    if (ext !== "json") {
      setStatus({
        tone: "warn",
        text: `Catalog panel drop: expected .json catalog file (got “${file.name}”).`,
      });
      return;
    }
    void loadCatalogJsonFromFile(file);
  }

  function exportCatalogJson() {
    if (!productAccess) {
      setStatus({ tone: "warn", text: "Catalog not ready." });
      return;
    }
    const articles = productAccess.listArticles();
    if (articles.length === 0) {
      setStatus({
        tone: "warn",
        text: "Catalog export: no articles to download.",
      });
      return;
    }
    const file = articlesToCatalogJsonFile(articles, {
      source: catalogSource,
    });
    downloadCatalogJsonFile(file, "studiocad-catalog.json");
    setStatus({
      tone: "ok",
      text: `Exported ${articles.length} article(s) as catalog JSON (${catalogSource}).`,
    });
  }

  function resetToStubCatalog() {
    if (!productAccess) {
      setStatus({ tone: "warn", text: "Catalog not ready." });
      return;
    }
    const proceed = window.confirm(
      "Reset catalog to the built-in stub articles?\n\nThis replaces all in-memory articles and clears saved localStorage.",
    );
    if (!proceed) {
      setStatus({ tone: "idle", text: "Catalog stub reset cancelled." });
      return;
    }
    clearCatalogArticlesLocalStorage();
    const result = resetToStubCatalogArticles(productAccess);
    setCatalogSource("stub");
    refreshCatalogUi(productAccess);
    setStatus({
      tone: "ok",
      text: `Catalog reset to stub · ${result.added} articles · localStorage cleared.`,
    });
  }

  const catalogFiltersActive =
    catalogQuery.trim() !== "" ||
    catalogSupplierFilter !== "" ||
    catalogKindFilter !== "" ||
    catalogCategoryFilter !== "" ||
    catalogMinPrice.trim() !== "" ||
    catalogMaxPrice.trim() !== "" ||
    catalogOnlyPriced;

  function clearCatalogFilters() {
    setCatalogQuery("");
    setCatalogSupplierFilter("");
    setCatalogKindFilter("");
    setCatalogCategoryFilter("");
    setCatalogMinPrice("");
    setCatalogMaxPrice("");
    setCatalogOnlyPriced(false);
    setStatus({
      tone: "idle",
      text: "Catalog filters cleared (search, supplier, kind, category, price).",
    });
  }

  function addArticleToQuote(article: Article) {
    addOfferLine(offer, {
      articleCode: article.code,
      description: article.name,
      qty: 1,
      unitPrice: article.unitPrice ?? 0,
      discountPct: 0,
    });
    setOffer({ ...offer });
    setStatus({
      tone: "ok",
      text: `Added ${article.code} to quote.`,
    });
  }

  function pushPlaceUndo(entry: PlaceUndoEntry) {
    setPlaceUndo((stack) => [...stack, entry].slice(-PLACE_UNDO_MAX));
  }

  function placeArticleInDrawing(article: Article) {
    const result = placeCatalogArticleInDrawing(doc, graph, article);
    setDoc(result.document);
    setGraph(result.graph);
    pushPlaceUndo({
      type: "object",
      id: result.object.id,
      kind: result.object.kind,
      name: result.object.name,
    });
    touchProjectDirty();
    addOfferLine(offer, {
      articleCode: article.code,
      description: article.name,
      qty: 1,
      unitPrice: article.unitPrice ?? 0,
      discountPct: 0,
    });
    setOffer({ ...offer });
    const kindLabel =
      result.object.kind === "cabinet"
        ? "cabinet"
        : result.object.kind === "sink"
          ? "decor (sink)"
          : "decor";
    setStatus({
      tone: "ok",
      text: `Placed ${article.code} as ${kindLabel} · quote +1 · ${result.document.objects.length} objects · ${countNodes(result.graph.root)} nodes`,
    });
  }

  /** Catalog → project Decor3D stub (selected/front), mark dirty. */
  function addArticleToProject(article: Article) {
    const id = nextDecorId.current++;
    const decor = createDecorWithDefaults(id);
    decor.name = `${article.code} · ${article.name}`;
    decor.articleCode = article.code;
    decor.finish = article.finishCodes?.[0] ?? "";
    decor.supplier = article.supplierId
      ? demoSupplierLabel(article.supplierId)
      : "";
    decor.category = resolveArticleCategory(article);
    decor.listPrice = resolveArticleListPrice(article) ?? null;
    setDecors((prev) => [...prev, decor]);
    setDoc((d) => ({ ...d, frontDecorId: id }));
    pushPlaceUndo({ type: "decor", id });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Added ${article.code} to project as décor #${id} (selected) · “${decor.name}” · ${decors.length + 1} décor`,
    });
  }

  /** Confirm, then Add to project for each filtered catalog row (capped). */
  function addAllFilteredToProject() {
    const total = filteredCatalog.length;
    if (total === 0) {
      setStatus({
        tone: "warn",
        text: "No filtered articles to add to project.",
      });
      return;
    }

    let toAdd = filteredCatalog;
    let capped = false;
    if (total > ADD_ALL_FILTERED_CAP) {
      const proceedCap = window.confirm(
        `${total} filtered articles — only the first ${ADD_ALL_FILTERED_CAP} will be added as décor. Continue?`,
      );
      if (!proceedCap) {
        setStatus({
          tone: "idle",
          text: "Add all filtered cancelled (over cap).",
        });
        return;
      }
      toAdd = filteredCatalog.slice(0, ADD_ALL_FILTERED_CAP);
      capped = true;
    } else {
      const proceed = window.confirm(
        `Add ${total} filtered article${total === 1 ? "" : "s"} to the project as décor?`,
      );
      if (!proceed) {
        setStatus({
          tone: "idle",
          text: "Add all filtered cancelled.",
        });
        return;
      }
    }

    const created: ReturnType<typeof createDecorWithDefaults>[] = [];
    for (const article of toAdd) {
      const id = nextDecorId.current++;
      const decor = createDecorWithDefaults(id);
      decor.name = `${article.code} · ${article.name}`;
      decor.articleCode = article.code;
      decor.finish = article.finishCodes?.[0] ?? "";
      decor.supplier = article.supplierId
        ? demoSupplierLabel(article.supplierId)
        : "";
      decor.category = resolveArticleCategory(article);
      decor.listPrice = resolveArticleListPrice(article) ?? null;
      created.push(decor);
    }
    const lastId = created[created.length - 1]!.id;
    setDecors((prev) => [...prev, ...created]);
    setDoc((d) => ({ ...d, frontDecorId: lastId }));
    for (const d of created) {
      pushPlaceUndo({ type: "decor", id: d.id });
    }
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Added ${created.length} décor from filtered catalog · selected #${lastId}${
        capped ? ` · capped at ${ADD_ALL_FILTERED_CAP} of ${total}` : ""
      } · ${decors.length + created.length} décor total`,
    });
  }

  function onCatalogRowKeyDown(
    e: React.KeyboardEvent<HTMLLIElement>,
    article: Article,
  ) {
    if (e.key === "Enter") {
      e.preventDefault();
      addArticleToProject(article);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const rows = Array.from(
      e.currentTarget
        .closest(".catalog-article-list")
        ?.querySelectorAll<HTMLElement>(".catalog-article-row") ?? [],
    );
    const i = rows.indexOf(e.currentTarget);
    if (i < 0) return;
    const next =
      e.key === "ArrowDown"
        ? rows[Math.min(i + 1, rows.length - 1)]
        : rows[Math.max(i - 1, 0)];
    next?.focus();
  }

  const projectDisplayName = project
    ? project.description.trim() || makeProjectFileName(project.number)
    : null;
  const projectLabel = project
    ? `${projectDisplayName}${project.dirty ? " *" : ""}`
    : "No project";

  /** Browser tab title — display name + asterisk when dirty; clears after save/new. */
  useEffect(() => {
    const brand = "StudioCAD";
    if (!project) {
      document.title = brand;
      return;
    }
    const name =
      project.description.trim() || makeProjectFileName(project.number);
    document.title = project.dirty
      ? `${brand} — ${name} *`
      : `${brand} — ${name}`;
  }, [project]);

  /** Warn on tab close/refresh when the project has unsaved changes. */
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!project?.dirty) return;
      e.preventDefault();
      // Chromium requires returnValue to be set for the confirm dialog.
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [project?.dirty]);

  function bindOpenedProject(opened: StudioProject, sourceLabel: string) {
    setProject({ ...opened });
    setDecorVatPct(
      Number.isFinite(opened.pricingVatPct) ? opened.pricingVatPct : 21,
    );
    setDecorDiscountPct(
      Number.isFinite(opened.pricingDiscountPct)
        ? opened.pricingDiscountPct
        : 0,
    );
    const title =
      opened.description?.trim() ||
      `Project ${makeProjectFileName(opened.number)}`;
    setDoc(createEmptyDocument(title));
    setGraph(createSceneGraph(title));
    setDecors([]);
    setPlaceUndo([]);
    setLastSaveHint(null);
    setStatus({
      tone: "ok",
      text: `Opened ${sourceLabel} · ${makeProjectFileName(opened.number)} · drawing reset (0 objects)`,
    });
  }

  /** Persist décor VAT/discount % onto the open project and mark dirty. */
  function persistPricingRates(patch: {
    vatPct?: number;
    discountPct?: number;
  }) {
    if (patch.vatPct != null) {
      const v = Number.isFinite(patch.vatPct)
        ? Math.max(0, patch.vatPct)
        : 0;
      setDecorVatPct(v);
      if (project) {
        project.pricingVatPct = v;
      }
    }
    if (patch.discountPct != null) {
      const d = Number.isFinite(patch.discountPct)
        ? Math.min(100, Math.max(0, patch.discountPct))
        : 0;
      setDecorDiscountPct(d);
      if (project) {
        project.pricingDiscountPct = d;
      }
    }
    if (project) {
      markProjectDirty(project);
      setProject({ ...project });
    }
  }

  async function openEmptyProject() {
    const session = await projectMgr.openProject({
      number: projectMgr.nextProjectNumber(),
    });
    if (!session.ok) {
      setStatus({ tone: "warn", text: `Open project failed: ${session.error}` });
      return;
    }
    session.value.setCurrent();
    bindOpenedProject(session.value.project, "empty project");
  }

  /** File → New / Ctrl+N — confirm when current project is dirty. */
  async function newEmptyProjectWithConfirm() {
    if (project?.dirty) {
      const proceed = window.confirm(
        "Project has unsaved changes. Discard and open a new empty project?",
      );
      if (!proceed) {
        setStatus({
          tone: "idle",
          text: "New project cancelled — unsaved changes kept.",
        });
        return;
      }
    }
    await openEmptyProject();
  }

  async function openProjectFromFile(file: File) {
    const text = await file.text();
    const result = projectMgr.deserialize(text);
    if (!result.ok) {
      setStatus({ tone: "warn", text: `Open failed: ${result.error}` });
      return;
    }
    bindOpenedProject(result.value, file.name);
  }

  async function saveProjectStub() {
    if (!project) {
      setStatus({
        tone: "warn",
        text: "No project open — use File → New or Open first.",
      });
      return;
    }
    const result = await projectMgr.saveCurrentProject();
    if (!result.ok) {
      setStatus({ tone: "warn", text: "Save failed." });
      return;
    }
    const current = projectMgr.getCurrent() ?? project;
    setProject({ ...current });
    const serialized = projectMgr.serialize(current);
    const fileName = makeProjectFileName(current.number);
    setLastSaveHint(`${fileName} · ${serialized.length} chars`);

    // Browser stub: download .scproj so File → Open can round-trip.
    const blob = new Blob([serialized], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);

    setStatus({
      tone: "ok",
      text: result.skipped
        ? `Save skipped (nothing dirty) · downloaded ${fileName}`
        : `Saved project stub · downloaded ${fileName}`,
    });
  }

  /** File → Rename / click header chip — set project display name (description). */
  function renameProjectDisplayName() {
    if (!project) {
      setStatus({
        tone: "warn",
        text: "No project open — use File → New or Open first.",
      });
      return;
    }
    const current =
      project.description.trim() || makeProjectFileName(project.number);
    const next = window.prompt("Rename project (display name):", current);
    if (next === null) {
      setStatus({ tone: "idle", text: "Rename cancelled." });
      return;
    }
    const trimmed = next.trim();
    if (!trimmed) {
      setStatus({
        tone: "warn",
        text: "Rename failed — name cannot be empty.",
      });
      return;
    }
    if (trimmed === project.description.trim()) {
      setStatus({
        tone: "idle",
        text: `Project name unchanged (“${trimmed}”).`,
      });
      return;
    }
    project.description = trimmed;
    if (project.chunks && typeof project.chunks === "object") {
      (project.chunks as Record<string, unknown>).Description = trimmed;
    }
    markProjectDirty(project);
    setProject({ ...project });
    setDoc((d) => ({ ...d, title: trimmed }));
    setGraph((g) => ({
      root: { ...g.root, name: trimmed },
    }));
    setStatus({
      tone: "ok",
      text: `Renamed project to “${trimmed}” · dirty`,
    });
  }

  /** File → Export project JSON — download studiocad-project-v1 without dirty gate. */
  function exportProjectJson() {
    if (!project) {
      setStatus({
        tone: "warn",
        text: "No project to export — use File → New or Open first.",
      });
      return;
    }
    const current = projectMgr.getCurrent() ?? project;
    const serialized = projectMgr.serialize(current);
    const base = makeProjectFileName(current.number).replace(/\.scproj$/i, "");
    const fileName = `${base}.json`;
    const blob = new Blob([serialized], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    setStatus({
      tone: "ok",
      text: `Exported project JSON · ${fileName} · ${serialized.length} chars · studiocad-project-v1`,
    });
  }

  /** File → Import project JSON — load studiocad-project-v1; confirm if dirty. */
  async function importProjectJsonFromFile(file: File) {
    if (project?.dirty) {
      const proceed = window.confirm(
        "Project has unsaved changes. Discard and import this JSON project?",
      );
      if (!proceed) {
        setStatus({
          tone: "idle",
          text: "Import cancelled — unsaved changes kept.",
        });
        return;
      }
    }

    let text: string;
    try {
      text = await file.text();
    } catch (e) {
      setStatus({
        tone: "warn",
        text: `Import failed: could not read ${file.name}`,
      });
      return;
    }

    let parsed: { format?: string };
    try {
      parsed = JSON.parse(text) as { format?: string };
    } catch {
      setStatus({
        tone: "warn",
        text: `Import failed: invalid JSON in ${file.name}`,
      });
      return;
    }

    if (parsed.format !== "studiocad-project-v1") {
      setStatus({
        tone: "warn",
        text: `Import failed: expected format “studiocad-project-v1”${
          parsed.format ? `, got “${parsed.format}”` : " (missing format)"
        }.`,
      });
      return;
    }

    const result = projectMgr.deserialize(text);
    if (!result.ok) {
      setStatus({ tone: "warn", text: `Import failed: ${result.error}` });
      return;
    }

    bindOpenedProject(result.value, file.name);
    setStatus({
      tone: "ok",
      text: `Imported project JSON · ${file.name} · ${makeProjectFileName(result.value.number)} · studiocad-project-v1`,
    });
  }

  function recordImportGltfLastRun(
    fileName: string,
    outcome: ImportPipelineLastRun["outcome"],
  ) {
    setImportPipelineLastRun(
      makeImportPipelineLastRun(fileName, outcome, Date.now(), "import_gltf"),
    );
  }

  /**
   * Shared ModelConverter stub path (picker + Viewport OS-drop).
   * Never converts — only status + Last run as stub/error.
   */
  function runModelConverterStubAttempt(file: File) {
    const name = file.name;
    const ext = extensionOfFileName(name);
    if (!isModelConverterStubExtension(ext)) {
      setImportPipelineLastRun(
        makeImportPipelineLastRun(name, "error", Date.now(), "model_converter"),
      );
      setImportPipelineSelected("model_converter");
      setStatus({
        tone: "warn",
        text: `ModelConverter stub: “${name}” — extension .${ext || "(none)"} not in the stub accept list. ${MODELCONVERTER_STUB_STATUS_MESSAGE}`,
      });
      return;
    }
    setImportPipelineLastRun(
      makeImportPipelineLastRun(name, "stub", Date.now(), "model_converter"),
    );
    setImportPipelineSelected("model_converter");
    setStatus({
      tone: "idle",
      text: `ModelConverter stub: “${name}” (.${ext}) — ${MODELCONVERTER_STUB_STATUS_MESSAGE}`,
    });
  }

  /** Stub ModelConverter file picker — never converts. */
  function onModelConverterStubPicked(files: FileList | null) {
    const file = files?.[0];
    if (modelConverterStubRef.current) {
      modelConverterStubRef.current.value = "";
    }
    if (!file) return;
    runModelConverterStubAttempt(file);
  }

  /**
   * Shared GAPI stub path (picker). Never opens codecs — status + Last run only.
   */
  function runGapiStubAttempt(file: File) {
    const name = file.name;
    const ext = extensionOfFileName(name);
    if (!isGapiStubExtension(ext)) {
      setImportPipelineLastRun(
        makeImportPipelineLastRun(name, "error", Date.now(), "gapi"),
      );
      setImportPipelineSelected("gapi");
      setStatus({
        tone: "warn",
        text: `GAPI stub: “${name}” — extension .${ext || "(none)"} not in the stub accept list. ${GAPI_STUB_STATUS_MESSAGE}`,
      });
      return;
    }
    setImportPipelineLastRun(
      makeImportPipelineLastRun(name, "stub", Date.now(), "gapi"),
    );
    setImportPipelineSelected("gapi");
    setStatus({
      tone: "idle",
      text: `GAPI stub: “${name}” (.${ext}) — ${GAPI_STUB_STATUS_MESSAGE}`,
    });
  }

  /** Stub GAPI file picker — never converts / never loads GAPI.dll. */
  function onGapiStubPicked(files: FileList | null) {
    const file = files?.[0];
    if (gapiStubRef.current) {
      gapiStubRef.current.value = "";
    }
    if (!file) return;
    runGapiStubAttempt(file);
  }

  async function handleImportPath(path: string, sourceText?: string) {
    const base = path.split(/[/\\]/).pop() ?? path;
    const isGltfish = /\.(gltf|glb)$/i.test(path);
    const result = await import3DIntoDocument(doc, graph, path, {
      markAsImported: true,
      softEdges: true,
      sourceText,
    });
    if (!result.ok) {
      const message = String(result.error ?? "import_failed");
      if (isGltfish || message.includes("gltf_parse")) {
        setGltfImportError({ file: base, message });
        recordImportGltfLastRun(base, "error");
      }
      setStatus({ tone: "warn", text: `Import failed: ${message}` });
      return;
    }
    setGltfImportError(null);
    if (isGltfish || result.value.gltfSummary) {
      recordImportGltfLastRun(base, "ok");
    }
    const nextDoc = result.value.document;
    const nextGraph =
      result.value.graph ?? {
        root: { ...graph.root, children: [...graph.root.children] },
      };
    setDoc(nextDoc);
    setGraph(nextGraph);
    if (project) {
      markProjectDirty(project);
      setProject({ ...project });
    }
    const objects = nextDoc.objects.length;
    const nodes = countNodes(nextGraph.root);
    const gltfBit = result.value.gltfSummary
      ? ` · ${result.value.gltfSummary.label}`
      : "";
    setStatus({
      tone: "ok",
      text: `Imported ${base} → ${objects} object${objects === 1 ? "" : "s"} · ${nodes} scene nodes${gltfBit}`,
    });
  }

  function extensionOfFileName(name: string): string {
    const i = name.lastIndexOf(".");
    return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
  }

  /** Shared path for file picker + canvas drag-and-drop (.gltf / .glb). */
  async function importGltfOrGlbFile(file: File) {
    const name = file.name;
    const ext = extensionOfFileName(name);
    if (ext !== "gltf" && ext !== "glb") {
      setGltfImportError({
        file: name,
        message: `unsupported drop: expected .gltf or .glb, got .${ext || "(none)"}`,
      });
      recordImportGltfLastRun(name, "error");
      setStatus({
        tone: "warn",
        text: `Import failed: drop a .gltf or .glb file (got ${name})`,
      });
      return;
    }
    let sourceText: string | undefined;
    if (ext === "gltf") {
      try {
        sourceText = await file.text();
      } catch {
        setGltfImportError({
          file: name,
          message: "gltf_parse_failed: could not read file as text",
        });
        recordImportGltfLastRun(name, "error");
        setStatus({
          tone: "warn",
          text: `Import failed: could not read ${name}`,
        });
        return;
      }
    }
    await handleImportPath(name, sourceText);
  }

  function onImport3dPicked(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    void importGltfOrGlbFile(file);
  }

  function fileFromDataTransfer(dt: DataTransfer | null): File | null {
    if (!dt) return null;
    if (dt.files && dt.files.length > 0) return dt.files[0] ?? null;
    return null;
  }

  function canvasDropKindFromTypes(
    types: readonly string[] | DOMStringList | undefined,
  ): "file" | "catalog" | null {
    if (!types) return null;
    const list = Array.from(types as Iterable<string>);
    if (list.includes(CATALOG_ARTICLE_MIME)) return "catalog";
    if (list.includes("Files")) return "file";
    return null;
  }

  function onCatalogRowDragStart(
    e: DragEvent<HTMLLIElement>,
    article: Article,
  ) {
    // Action buttons use click — don't start a row drag from them.
    const target = e.target as HTMLElement | null;
    if (target?.closest(".catalog-row-actions, button")) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData(CATALOG_ARTICLE_MIME, article.code);
    e.dataTransfer.setData("text/plain", article.code);
    e.dataTransfer.effectAllowed = "copy";
  }

  function resolveDroppedCatalogArticle(code: string): Article | null {
    const trimmed = code.trim();
    if (!trimmed) return null;
    return (
      productAccess?.getArticleByCode(trimmed) ??
      catalogArticles.find((a) => a.code === trimmed) ??
      filteredCatalog.find((a) => a.code === trimmed) ??
      null
    );
  }

  function onCanvasDragEnter(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    const kind = canvasDropKindFromTypes(e.dataTransfer?.types);
    if (kind) setCanvasDropKind(kind);
  }

  function onCanvasDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
    const kind = canvasDropKindFromTypes(e.dataTransfer?.types);
    if (kind) setCanvasDropKind(kind);
  }

  function onCanvasDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    // Only clear when leaving the canvas frame itself (not child bubbles).
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setCanvasDropKind(null);
  }

  function onCanvasDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setCanvasDropKind(null);
    const dt = e.dataTransfer;
    const types = dt ? Array.from(dt.types as Iterable<string>) : [];
    // Décor reorder is handled on décor rows only — ignore here.
    if (types.includes(DECOR_ID_MIME) || (dt?.getData(DECOR_ID_MIME) ?? "")) {
      return;
    }
    const catalogPayload =
      (dt?.getData(CATALOG_ARTICLE_MIME) ||
        (types.includes(CATALOG_ARTICLE_MIME)
          ? dt?.getData("text/plain")
          : "")) ??
      "";
    if (catalogPayload || types.includes(CATALOG_ARTICLE_MIME)) {
      const article = resolveDroppedCatalogArticle(catalogPayload);
      if (!article) {
        setStatus({
          tone: "warn",
          text: catalogPayload
            ? `Drop failed: unknown catalog article “${catalogPayload}”.`
            : "Drop failed: catalog article payload missing.",
        });
        return;
      }
      addArticleToProject(article);
      return;
    }
    const file = fileFromDataTransfer(dt);
    if (!file) {
      setGltfImportError({
        file: "(drop)",
        message: "no file in drop payload",
      });
      setStatus({ tone: "warn", text: "Import failed: empty drop." });
      return;
    }
    const ext = extensionOfFileName(file.name);
    // Live ImportGLTF first — .gltf/.glb are also on the MC accept list.
    if (ext === "gltf" || ext === "glb") {
      void importGltfOrGlbFile(file);
      return;
    }
    // Project open — same path as File → Import project JSON (dirty confirm + v1).
    if (ext === "json" || ext === "scproj") {
      void importProjectJsonFromFile(file);
      return;
    }
    // ModelConverter-accepted CAD extensions → same stub as Try ModelConverter…
    if (isModelConverterStubExtension(ext)) {
      runModelConverterStubAttempt(file);
      return;
    }
    setGltfImportError({
      file: file.name,
      message: `unsupported drop: expected .gltf/.glb, .json/.scproj (project), or ModelConverter stub extensions, got .${ext || "(none)"}`,
    });
    setStatus({
      tone: "warn",
      text: `Import failed: unsupported drop “${file.name}” — use .gltf/.glb (live), .json/.scproj (project v1), or .skp/.dwg/… (ModelConverter stub).`,
    });
  }

  function dataTransferHasDecorId(dt: DataTransfer | null): boolean {
    if (!dt) return false;
    const types = Array.from(dt.types as Iterable<string>);
    return types.includes(DECOR_ID_MIME);
  }

  function placeFromClientY(
    e: DragEvent<HTMLElement>,
  ): "before" | "after" {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
  }

  function clearDecorDragUi() {
    setDecorDragId(null);
    setDecorDropHint(null);
    setRoomDropTargetId(null);
  }

  function clearRoomDragUi() {
    setRoomDragId(null);
    setRoomReorderHint(null);
  }

  function dataTransferHasRoomId(dt: DataTransfer | null): boolean {
    if (!dt) return false;
    return Array.from(dt.types as Iterable<string>).includes(ROOM_ID_MIME);
  }

  function readRoomIdFromDataTransfer(dt: DataTransfer | null): string | null {
    if (!dt) return null;
    const raw =
      dt.getData(ROOM_ID_MIME) ||
      (Array.from(dt.types as Iterable<string>).includes(ROOM_ID_MIME)
        ? dt.getData("text/plain")
        : "");
    const trimmed = raw.trim();
    return trimmed || null;
  }

  /**
   * Reorder only room-kind entries among themselves; non-room objects keep slots.
   */
  function reorderRoomsInObjects(
    objects: SceneObject[],
    fromRoomIndex: number,
    toRoomIndex: number,
  ): SceneObject[] {
    const roomSlots: number[] = [];
    for (let i = 0; i < objects.length; i += 1) {
      if (objects[i]!.kind === "room") roomSlots.push(i);
    }
    if (
      fromRoomIndex < 0 ||
      toRoomIndex < 0 ||
      fromRoomIndex >= roomSlots.length ||
      toRoomIndex >= roomSlots.length ||
      fromRoomIndex === toRoomIndex
    ) {
      return objects;
    }
    const rooms = roomSlots.map((slot) => objects[slot]!);
    const [moved] = rooms.splice(fromRoomIndex, 1);
    if (!moved) return objects;
    rooms.splice(toRoomIndex, 0, moved);
    const next = objects.slice();
    for (let j = 0; j < roomSlots.length; j += 1) {
      next[roomSlots[j]!] = rooms[j]!;
    }
    return next;
  }

  function onDecorItemDragStart(e: DragEvent<HTMLLIElement>, d: Decor3D) {
    if (d.locked === true) {
      e.preventDefault();
      setStatus({
        tone: "warn",
        text: `Decor #${d.id} is locked — unlock to move.`,
      });
      return;
    }
    e.dataTransfer.setData(DECOR_ID_MIME, String(d.id));
    e.dataTransfer.setData("text/plain", String(d.id));
    // copyMove: reorder in décor list (move) or assign to a room (copy/link).
    e.dataTransfer.effectAllowed = "copyMove";
    setDecorDragId(d.id);
    setDecorDropHint(null);
    setRoomDropTargetId(null);
  }

  function onDecorItemDragEnd() {
    clearDecorDragUi();
  }

  function onDecorItemDragOver(e: DragEvent<HTMLLIElement>, d: Decor3D) {
    // File / catalog drops must bubble to the Viewport canvas handler.
    if (!dataTransferHasDecorId(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    setRoomDropTargetId(null);
    const place = placeFromClientY(e);
    setDecorDropHint((prev) =>
      prev && prev.id === d.id && prev.place === place
        ? prev
        : { id: d.id, place },
    );
  }

  function onDecorItemDragLeave(e: DragEvent<HTMLLIElement>, d: Decor3D) {
    if (!dataTransferHasDecorId(e.dataTransfer)) return;
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setDecorDropHint((prev) => (prev?.id === d.id ? null : prev));
  }

  function onDecorItemDrop(e: DragEvent<HTMLLIElement>, d: Decor3D) {
    if (!dataTransferHasDecorId(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    const raw =
      e.dataTransfer.getData(DECOR_ID_MIME) ||
      e.dataTransfer.getData("text/plain");
    const draggedId = Number.parseInt(raw, 10);
    const place = placeFromClientY(e);
    clearDecorDragUi();
    if (!Number.isFinite(draggedId)) {
      setStatus({
        tone: "warn",
        text: "Drop failed: décor id payload missing.",
      });
      return;
    }
    // Décor-list drops only reorder — never assign roomId here.
    reorderDecorRelativeTo(draggedId, d.id, place);
  }

  function readDecorIdFromDataTransfer(dt: DataTransfer | null): number | null {
    if (!dt) return null;
    const raw =
      dt.getData(DECOR_ID_MIME) ||
      (Array.from(dt.types as Iterable<string>).includes(DECOR_ID_MIME)
        ? dt.getData("text/plain")
        : "");
    const id = Number.parseInt(raw, 10);
    return Number.isFinite(id) ? id : null;
  }

  function onRoomDropTargetDragOver(
    e: DragEvent<HTMLElement>,
    targetKey: string,
  ) {
    if (!dataTransferHasDecorId(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    setDecorDropHint(null);
    setRoomReorderHint(null);
    setRoomDropTargetId((prev) => (prev === targetKey ? prev : targetKey));
  }

  function onRoomDropTargetDragLeave(
    e: DragEvent<HTMLElement>,
    targetKey: string,
  ) {
    if (!dataTransferHasDecorId(e.dataTransfer)) return;
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setRoomDropTargetId((prev) => (prev === targetKey ? null : prev));
  }

  /** Drop onto a room (assign) or Unassigned zone (clear roomId). */
  function onRoomDropTargetDrop(
    e: DragEvent<HTMLElement>,
    roomId: string | null,
  ) {
    if (!dataTransferHasDecorId(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    const draggedId = readDecorIdFromDataTransfer(e.dataTransfer);
    clearDecorDragUi();
    clearRoomDragUi();
    if (draggedId == null) {
      setStatus({
        tone: "warn",
        text: "Room drop failed: décor id payload missing.",
      });
      return;
    }
    assignDecorToRoom(draggedId, roomId);
  }

  function onRoomRowDragStart(e: DragEvent<HTMLLIElement>, roomId: string) {
    // Don't start room reorder from nested controls unexpectedly.
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, select, textarea, a")) {
      e.preventDefault();
      return;
    }
    if (roomObjects.length < 2) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData(ROOM_ID_MIME, roomId);
    e.dataTransfer.setData("text/plain", roomId);
    e.dataTransfer.effectAllowed = "move";
    setRoomDragId(roomId);
    setRoomReorderHint(null);
    setRoomDropTargetId(null);
    setDecorDropHint(null);
  }

  function onRoomRowDragEnd() {
    clearRoomDragUi();
  }

  function onRoomRowDragOver(e: DragEvent<HTMLLIElement>, roomId: string) {
    // Décor → assign room (existing path).
    if (dataTransferHasDecorId(e.dataTransfer)) {
      onRoomDropTargetDragOver(e, roomId);
      return;
    }
    // Room → room reorder (Unassigned is not a reorder target).
    if (!dataTransferHasRoomId(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    setRoomDropTargetId(null);
    const place = placeFromClientY(e);
    setRoomReorderHint((prev) =>
      prev && prev.id === roomId && prev.place === place
        ? prev
        : { id: roomId, place },
    );
  }

  function onRoomRowDragLeave(e: DragEvent<HTMLLIElement>, roomId: string) {
    if (dataTransferHasDecorId(e.dataTransfer)) {
      onRoomDropTargetDragLeave(e, roomId);
      return;
    }
    if (!dataTransferHasRoomId(e.dataTransfer)) return;
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setRoomReorderHint((prev) => (prev?.id === roomId ? null : prev));
  }

  function onRoomRowDrop(e: DragEvent<HTMLLIElement>, roomId: string) {
    if (dataTransferHasDecorId(e.dataTransfer)) {
      onRoomDropTargetDrop(e, roomId);
      return;
    }
    if (!dataTransferHasRoomId(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    const draggedId = readRoomIdFromDataTransfer(e.dataTransfer);
    const place = placeFromClientY(e);
    clearRoomDragUi();
    clearDecorDragUi();
    if (!draggedId) {
      setStatus({
        tone: "warn",
        text: "Room reorder failed: room id payload missing.",
      });
      return;
    }
    reorderRoomsRelativeTo(draggedId, roomId, place);
  }

  function reorderRoomsAt(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) {
      setStatus({
        tone: "idle",
        text: "Room already at that position.",
      });
      return;
    }
    const rooms = doc.objects.filter((o) => o.kind === "room");
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= rooms.length ||
      toIndex >= rooms.length
    ) {
      setStatus({
        tone: "warn",
        text: "Room reorder failed: index out of range.",
      });
      return;
    }
    const id = rooms[fromIndex]!.id;
    setDoc((d) => ({
      ...d,
      objects: reorderRoomsInObjects(d.objects, fromIndex, toIndex),
    }));
    setSelectedRoomId(id);
    pushPlaceUndo({ type: "room-reorder", id, fromIndex, toIndex });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Room “${rooms[fromIndex]!.name}” reorder · ${fromIndex} → ${toIndex} · Ctrl+Z undoes`,
    });
  }

  function reorderRoomsRelativeTo(
    draggedId: string,
    targetId: string,
    place: "before" | "after",
  ) {
    const rooms = doc.objects.filter((o) => o.kind === "room");
    const fromIndex = rooms.findIndex((r) => r.id === draggedId);
    const targetIndex = rooms.findIndex((r) => r.id === targetId);
    if (fromIndex < 0) {
      setStatus({
        tone: "warn",
        text: `Room reorder failed: “${draggedId}” not in list.`,
      });
      return;
    }
    if (targetIndex < 0) {
      setStatus({
        tone: "warn",
        text: `Room reorder failed: target “${targetId}” not in list.`,
      });
      return;
    }
    if (draggedId === targetId) {
      setStatus({
        tone: "idle",
        text: `Room already at that position.`,
      });
      return;
    }
    let insertIndex = place === "before" ? targetIndex : targetIndex + 1;
    if (fromIndex < insertIndex) insertIndex -= 1;
    insertIndex = Math.max(0, Math.min(insertIndex, rooms.length - 1));
    reorderRoomsAt(fromIndex, insertIndex);
  }

  function onOpenProjectPicked(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    void openProjectFromFile(file);
  }

  function onImportProjectJsonPicked(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    void importProjectJsonFromFile(file);
  }

  function addWallUnitLine() {
    addOfferLine(offer, {
      articleCode: "WALL-800",
      description: "Wall unit 800",
      qty: 1,
      unitPrice: 310,
      discountPct: 0,
    });
    setOffer({ ...offer });
    if (project) {
      markProjectDirty(project);
      setProject({ ...project });
    }
    setStatus({ tone: "ok", text: "Added WALL-800 quote line." });
  }

  function applyOfferDiscount() {
    updateTotalDiscount(offer, 25, "replace");
    setOffer({ ...offer });
    setStatus({
      tone: "ok",
      text: `Applied offer total discount ${offer.totalDiscount.toFixed(2)}.`,
    });
  }

  async function queueRenderStub() {
    const job = await renderBridge.startJob({
      engine: "cycles",
      scenePath: "scene.stub",
      outputPath: "out.png",
    });
    if (!job.ok) {
      setStatus({ tone: "warn", text: job.error });
      return;
    }
    setStatus({
      tone: "ok",
      text: `Cycles queue ${job.value.status}: ${job.value.message}`,
    });
  }


  function handleExport(format: ExportFormat) {
    if (doc.objects.length === 0 && format !== "wrl") {
      setStatus({
        tone: "warn",
        text: "Nothing to export — import a mesh or add scene objects first.",
      });
      return;
    }
    const bundle = exportDocumentStub(doc, format, undefined, graph);
    downloadExportJson(bundle);
    const n =
      bundle.summary.kind === "ifc_stub"
        ? bundle.summary.products.length
        : bundle.summary.kind === "wrl_stub"
          ? bundle.summary.shapes.length
          : bundle.summary.nodes.length;
    setStatus({
      tone: "ok",
      text: `Exported ${format.toUpperCase()} stub (${n} items) → ${bundle.suggestedFileName}`,
    });
  }

  const sceneSummary = useMemo(
    () => summarizeSceneGraph(graph, doc),
    [graph, doc],
  );
  const roomCount = sceneSummary.byKind.room ?? 0;
  const worktopCount = sceneSummary.byKind.worktop ?? 0;
  const cabinetCount = sceneSummary.byKind.cabinet ?? 0;
  const roomObjects = useMemo(
    () => doc.objects.filter((o) => o.kind === "room"),
    [doc.objects],
  );
  const selectedRoom =
    selectedRoomId != null
      ? (roomObjects.find((r) => r.id === selectedRoomId) ?? null)
      : null;
  const selectedRoomFootprint = selectedRoom
    ? parseRoomFootprintHint(selectedRoom.supplierHint)
    : null;
  const selectedRoomFloorAreaM2 = selectedRoomFootprint
    ? floorAreaM2FromMm(
        selectedRoomFootprint.widthMm,
        selectedRoomFootprint.depthMm,
      )
    : null;
  const roomsTotalFloorAreaM2 = useMemo(() => {
    return roomObjects.reduce((sum, r) => {
      const fp = parseRoomFootprintHint(r.supplierHint);
      return sum + floorAreaM2FromMm(fp.widthMm, fp.depthMm);
    }, 0);
  }, [roomObjects]);

  /** Live Decor3D counts keyed by roomId (null → unassigned). */
  const decorCountByRoomId = useMemo(() => {
    const byRoom = new Map<string, number>();
    let unassigned = 0;
    for (const d of decors) {
      const rid = d.roomId;
      if (!rid) {
        unassigned += 1;
        continue;
      }
      byRoom.set(rid, (byRoom.get(rid) ?? 0) + 1);
    }
    return { byRoom, unassigned };
  }, [decors]);

  useEffect(() => {
    if (selectedRoomId == null) return;
    if (!roomObjects.some((r) => r.id === selectedRoomId)) {
      setSelectedRoomId(null);
    }
  }, [roomObjects, selectedRoomId]);

  useEffect(() => {
    if (
      decorListRoomFilter === "all" ||
      decorListRoomFilter === "unassigned"
    ) {
      return;
    }
    if (!roomObjects.some((r) => r.id === decorListRoomFilter)) {
      setDecorListRoomFilter("all");
    }
  }, [roomObjects, decorListRoomFilter]);

  /** Live quote lines from project décors — catalog price when code is known. */
  const decorQuoteLines = useMemo(() => {
    return decors.map((d) => {
      const codeMatch = /^([A-Za-z0-9][\w./-]*)\s*·/.exec(d.name);
      const articleCode =
        (d.articleCode ?? "").trim() || codeMatch?.[1] || undefined;
      const article = articleCode
        ? (productAccess?.getArticleByCode(articleCode) ??
          catalogArticles.find((a) => a.code === articleCode))
        : undefined;
      const stored =
        d.listPrice != null && Number.isFinite(d.listPrice)
          ? d.listPrice
          : undefined;
      const unitPrice =
        stored ??
        (article ? resolveArticleListPrice(article) : undefined);
      const quantity =
        typeof d.quantity === "number" &&
        Number.isFinite(d.quantity) &&
        d.quantity > 0
          ? d.quantity
          : 1;
      return {
        id: d.id,
        name: d.name,
        articleCode,
        unitPrice,
        quantity,
        lineTotal: (unitPrice ?? 0) * quantity,
        priced: unitPrice != null,
      };
    });
  }, [decors, productAccess, catalogArticles]);

  const decorQuoteSubtotal = useMemo(
    () => decorQuoteLines.reduce((sum, line) => sum + line.lineTotal, 0),
    [decorQuoteLines],
  );
  const decorQuotePricedCount = useMemo(
    () => decorQuoteLines.filter((l) => l.priced).length,
    [decorQuoteLines],
  );
  const decorDiscountRate = Number.isFinite(decorDiscountPct)
    ? Math.min(100, Math.max(0, decorDiscountPct)) / 100
    : 0;
  const decorDiscountAmount = decorQuoteSubtotal * decorDiscountRate;
  const decorDiscountedSubtotal = Math.max(
    0,
    decorQuoteSubtotal - decorDiscountAmount,
  );
  const decorVatRate = Number.isFinite(decorVatPct)
    ? Math.max(0, decorVatPct) / 100
    : 0;
  const decorVatAmount = decorDiscountedSubtotal * decorVatRate;
  const decorTotalInclVat = decorDiscountedSubtotal + decorVatAmount;

  /** Download décor quote lines + subtotal as CSV. */
  function exportPricingCsv() {
    if (decorQuoteLines.length === 0) {
      setStatus({
        tone: "warn",
        text: "Nothing to export — add décor with prices first.",
      });
      return;
    }

    function csvCell(value: string | number): string {
      const s = String(value);
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    }

    const rows: string[] = ["id,article_code,name,quantity,unit_price,line_total"];
    for (const line of decorQuoteLines) {
      rows.push(
        [
          csvCell(line.id),
          csvCell(line.articleCode ?? ""),
          csvCell(line.name),
          csvCell(line.quantity),
          csvCell(
            line.priced && line.unitPrice != null
              ? line.unitPrice.toFixed(2)
              : "",
          ),
          csvCell(line.priced ? line.lineTotal.toFixed(2) : ""),
        ].join(","),
      );
    }
    rows.push(["", "", "SUBTOTAL", "", "", decorQuoteSubtotal.toFixed(2)].join(","));
    rows.push([
      "",
      "",
      `DISCOUNT_${decorDiscountPct.toFixed(2)}pct`,
      "",
      "",
      (-decorDiscountAmount).toFixed(2),
    ].join(","));
    rows.push([
      "",
      "",
      "DISCOUNTED_SUBTOTAL",
      "",
      "",
      decorDiscountedSubtotal.toFixed(2),
    ].join(","));
    rows.push([
      "",
      "",
      `VAT_${decorVatPct.toFixed(2)}pct`,
      "",
      "",
      decorVatAmount.toFixed(2),
    ].join(","));
    rows.push([
      "",
      "",
      "TOTAL_INCL_VAT",
      "",
      "",
      decorTotalInclVat.toFixed(2),
    ].join(","));

    const csv = `${rows.join("\r\n")}\r\n`;
    const base = project
      ? makeProjectFileName(project.number).replace(/\.scproj$/i, "")
      : "studiocad-quote";
    const fileName = `${base}-pricing.csv`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    setStatus({
      tone: "ok",
      text: `Exported pricing CSV · ${fileName} · ${decorQuoteLines.length} lines · subtotal ${formatCatalogListPrice(decorQuoteSubtotal)} · after discount ${formatCatalogListPrice(decorDiscountedSubtotal)} · total incl. VAT ${formatCatalogListPrice(decorTotalInclVat)}`,
    });
  }

  /** Root imports that carried a parsed .gltf JSON summary (not child rows). */
  const gltfImports = useMemo(
    () =>
      doc.objects
        .filter((o) => o.gltfSummary != null && !o.gltfSummaryChild)
        .map((o) => ({
          id: o.id,
          name: o.name,
          meshSource: o.meshSource,
          summary: o.gltfSummary!,
        })),
    [doc],
  );

  /** Clean-room import path chips (drawing → MC → GAPI → SketchUpAPI → ImportGLTF). */
  const importPipelineCtx = useMemo(
    () => ({
      hasGltfSummary: gltfImports.length > 0,
      hasGltfError: gltfImportError != null,
    }),
    [gltfImports.length, gltfImportError],
  );
  const importPipeline = useMemo(
    () => buildImportPipelineSnapshot(importPipelineCtx),
    [importPipelineCtx],
  );
  const importPipelineDetail = useMemo(
    () =>
      importPipelineSelected
        ? getImportPipelineStageDetail(
            importPipelineSelected,
            importPipelineCtx,
          )
        : null,
    [importPipelineSelected, importPipelineCtx],
  );
  const gltfMeshTotal = gltfImports.reduce(
    (n, g) => n + g.summary.counts.meshes,
    0,
  );
  const gltfNodeTotal = gltfImports.reduce(
    (n, g) => n + g.summary.counts.nodes,
    0,
  );
  const gltfMaterialTotal = gltfImports.reduce(
    (n, g) => n + g.summary.counts.materials,
    0,
  );
  const gltfSceneTotal = gltfImports.reduce(
    (n, g) => n + g.summary.counts.scenes,
    0,
  );
  const gltfAnimationTotal = gltfImports.reduce(
    (n, g) => n + (g.summary.counts.animations ?? 0),
    0,
  );
  const gltfCameraTotal = gltfImports.reduce(
    (n, g) => n + (g.summary.counts.cameras ?? 0),
    0,
  );
  const gltfTextureTotal = gltfImports.reduce(
    (n, g) => n + (g.summary.counts.textures ?? 0),
    0,
  );
  const gltfImageTotal = gltfImports.reduce(
    (n, g) => n + (g.summary.counts.images ?? 0),
    0,
  );
  const gltfSkinTotal = gltfImports.reduce(
    (n, g) => n + (g.summary.counts.skins ?? 0),
    0,
  );
  const gltfExtUsedTotal = gltfImports.reduce(
    (n, g) => n + (g.summary.extensionsUsed?.length ?? 0),
    0,
  );
  const gltfExtReqTotal = gltfImports.reduce(
    (n, g) => n + (g.summary.extensionsRequired?.length ?? 0),
    0,
  );

  /** Remove imported glTF summary objects + readout; reset file picker. */
  function clearGltfImportReadout() {
    const gltfIds = new Set<string>(
      doc.objects
        .filter((o) => o.gltfSummary != null || o.gltfSummaryChild)
        .map((o) => o.id),
    );
    const removed = gltfIds.size;
    if (import3dRef.current) {
      import3dRef.current.value = "";
    }
    if (gltfCopyHintTimer.current) {
      clearTimeout(gltfCopyHintTimer.current);
      gltfCopyHintTimer.current = null;
    }
    setGltfCopyHint(null);
    const hadError = gltfImportError != null;
    setGltfImportError(null);

    if (removed === 0) {
      setStatus({
        tone: "idle",
        text: hadError
          ? "Dismissed glTF import error · file picker reset."
          : "No glTF import to clear — file picker reset.",
      });
      return;
    }

    setDoc({
      ...doc,
      objects: doc.objects.filter((o) => !gltfIds.has(o.id)),
    });
    setGraph({
      ...graph,
      root: removeSceneNodesById(graph.root, gltfIds),
    });
    setPlaceUndo((stack) =>
      stack.filter((e) => e.type !== "object" || !gltfIds.has(e.id)),
    );
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Cleared glTF import readout (${removed} object${removed === 1 ? "" : "s"})${hadError ? " · error dismissed" : ""} · file picker reset`,
    });
  }

  function buildGltfSummaryPayload() {
    return gltfImports.map((g) => ({
      id: g.id,
      name: g.name,
      meshSource: g.meshSource ?? null,
      summary: g.summary,
    }));
  }

  function showGltfActionHint(hint: string) {
    if (gltfCopyHintTimer.current) clearTimeout(gltfCopyHintTimer.current);
    setGltfCopyHint(hint);
    gltfCopyHintTimer.current = setTimeout(() => {
      setGltfCopyHint(null);
      gltfCopyHintTimer.current = null;
    }, 2000);
  }

  async function copyGltfSummariesToClipboard() {
    if (gltfImports.length === 0) {
      setStatus({ tone: "warn", text: "No glTF summary to copy." });
      return;
    }
    const payload = buildGltfSummaryPayload();
    const text = JSON.stringify(payload, null, 2);

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("execCommand copy failed");
      }
      const n = payload.length;
      showGltfActionHint("Copied");
      setStatus({
        tone: "ok",
        text: `Copied glTF summary JSON (${n} import${n === 1 ? "" : "s"}).`,
      });
    } catch {
      showGltfActionHint("Copy failed");
      setStatus({
        tone: "warn",
        text: "Clipboard copy failed — select text manually if needed.",
      });
    }
  }

  function attachedGltfKeyCounts(link: ProjectGltfSummaryLink): string {
    const summary = link.summary as {
      counts?: {
        meshes?: number;
        nodes?: number;
        materials?: number;
        scenes?: number;
        animations?: number;
        cameras?: number;
      };
      label?: string;
    } | null;
    const c = summary?.counts;
    if (!c) {
      return link.label?.trim() ? link.label : "no counts";
    }
    const bits = [
      `meshes ${c.meshes ?? 0}`,
      `nodes ${c.nodes ?? 0}`,
      `mats ${c.materials ?? 0}`,
      `scenes ${c.scenes ?? 0}`,
    ];
    if ((c.animations ?? 0) > 0) bits.push(`anims ${c.animations}`);
    if ((c.cameras ?? 0) > 0) bits.push(`cams ${c.cameras}`);
    return bits.join(" · ");
  }

  function attachedGltfDisplayName(link: ProjectGltfSummaryLink): string {
    const src = link.meshSource || link.sourceName;
    const file = src.split(/[/\\]/).pop() ?? src;
    return file || link.sourceName || link.id;
  }

  /** Store current parse summaries on the open project (metadata only). */
  function attachGltfSummariesToOpenProject() {
    if (!project) {
      setStatus({
        tone: "warn",
        text: "No project open — use File → New or Open before Attach to project.",
      });
      return;
    }
    if (gltfImports.length === 0) {
      setStatus({ tone: "warn", text: "No glTF summary to attach." });
      return;
    }
    if (!Array.isArray(project.gltfSummaries)) {
      project.gltfSummaries = [];
    }
    let attached = 0;
    for (const g of gltfImports) {
      attachGltfSummaryToProject(project, {
        sourceName: g.name,
        meshSource: g.meshSource ?? null,
        label: g.summary.label,
        summary: g.summary,
      });
      attached += 1;
    }
    setProject({ ...project });
    showGltfActionHint("Attached");
    setStatus({
      tone: "ok",
      text: `Attached ${attached} glTF summar${attached === 1 ? "y" : "ies"} to ${makeProjectFileName(project.number)} · project dirty · total links ${project.gltfSummaries.length}`,
    });
  }

  function detachGltfSummaryLink(linkId: string) {
    if (!project) {
      setStatus({ tone: "warn", text: "No project open." });
      return;
    }
    const before = project.gltfSummaries?.length ?? 0;
    const removed = detachGltfSummaryFromProject(project, linkId);
    if (!removed) {
      setStatus({ tone: "warn", text: "Attach not found — nothing detached." });
      return;
    }
    setProject({ ...project });
    showGltfActionHint("Detached");
    setStatus({
      tone: "ok",
      text: `Detached glTF summary · ${before - 1} link${before - 1 === 1 ? "" : "s"} left · project dirty`,
    });
  }

  function detachAllGltfSummaryLinks() {
    if (!project) {
      setStatus({ tone: "warn", text: "No project open." });
      return;
    }
    const n = project.gltfSummaries?.length ?? 0;
    if (n === 0) {
      setStatus({
        tone: "idle",
        text: "No attached glTF summaries to detach.",
      });
      return;
    }
    const ok = window.confirm(
      `Detach all ${n} glTF summar${n === 1 ? "y" : "ies"} from ${makeProjectFileName(project.number)}?\n\nThis only removes stored parse metadata (not drawing objects).`,
    );
    if (!ok) {
      setStatus({ tone: "idle", text: "Detach all cancelled." });
      return;
    }
    const removed = detachAllGltfSummariesFromProject(project);
    setProject({ ...project });
    showGltfActionHint("Detached all");
    setStatus({
      tone: "ok",
      text: `Detached all ${removed} glTF summar${removed === 1 ? "y" : "ies"} · project dirty`,
    });
  }

  /** Reload a stored project summary into the canvas readout (no file re-parse). */
  async function viewAttachedGltfSummary(link: ProjectGltfSummaryLink) {
    const display = attachedGltfDisplayName(link);
    const summary = coerceGltfJsonSummary(link.summary);
    if (!summary) {
      setGltfImportError({
        file: display,
        message: "stored summary is incomplete or invalid — cannot view",
      });
      setStatus({
        tone: "warn",
        text: `View failed: stored summary for ${display} is unusable`,
      });
      return;
    }

    const gltfIds = new Set<string>(
      doc.objects
        .filter((o) => o.gltfSummary != null || o.gltfSummaryChild)
        .map((o) => o.id),
    );
    let nextDoc = doc;
    let nextGraph = graph;
    if (gltfIds.size > 0) {
      nextDoc = {
        ...doc,
        objects: doc.objects.filter((o) => !gltfIds.has(o.id)),
      };
      nextGraph = {
        ...graph,
        root: removeSceneNodesById(graph.root, gltfIds),
      };
      setPlaceUndo((stack) =>
        stack.filter((e) => e.type !== "object" || !gltfIds.has(e.id)),
      );
    }

    const path = link.meshSource || link.sourceName || display;
    const landed = await landGltf(
      nextDoc,
      nextGraph,
      path,
      display,
      { markAsImported: true, displayName: display },
      undefined,
      summary,
    );
    setDoc(landed.doc);
    setGraph(landed.graph);
    setGltfImportError(null);
    showGltfActionHint("Viewed");
    setStatus({
      tone: "ok",
      text: `Viewed attached summary “${display}” in readout (no re-parse) · ${summary.label}`,
    });
  }

  /** Blob-download current glTF parse summary as `.json` (no-op when empty). */
  function downloadGltfSummariesJson() {
    if (gltfImports.length === 0) {
      setStatus({ tone: "warn", text: "No glTF summary to download." });
      return;
    }
    const payload = buildGltfSummaryPayload();
    const text = JSON.stringify(payload, null, 2);
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const stamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, "-");
    let base = "gltf-summaries";
    if (gltfImports.length === 1) {
      const src = gltfImports[0]!.meshSource ?? gltfImports[0]!.name;
      const file = src.split(/[/\\]/).pop() ?? "gltf-summary";
      base = file.replace(/\.gltf$/i, "") || "gltf-summary";
    }
    a.download = `${base.replace(/[^\w.-]+/g, "_").slice(0, 64)}-summary-${stamp}.json`;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    const n = payload.length;
    showGltfActionHint("Downloaded");
    setStatus({
      tone: "ok",
      text: `Downloaded ${a.download} (${n} import${n === 1 ? "" : "s"}).`,
    });
  }

  function touchProjectDirty() {
    if (!project) return;
    markProjectDirty(project);
    setProject({ ...project });
  }

  function createRoomStub(opts?: {
    name?: string;
    widthMm?: number;
    depthMm?: number;
    heightMm?: number;
  }) {
    const result = addRoomPlaceholder(doc, graph, opts);
    setDoc(result.document);
    setGraph(result.graph);
    setSelectedRoomId(result.object.id);
    pushPlaceUndo({
      type: "object",
      id: result.object.id,
      kind: result.object.kind,
      name: result.object.name,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Added ${result.entity.name} · ${result.entity.footprintMm.width}×${result.entity.footprintMm.depth}×${result.entity.heightMm} mm · ${result.document.objects.length} objects`,
    });
  }

  /** Rooms panel — named empty room with footprint + height (mm). */
  function addRoomFromPanel() {
    const name = roomDraftName.trim();
    const widthMm = Number.isFinite(roomDraftWidthMm)
      ? Math.max(100, roomDraftWidthMm)
      : 3600;
    const depthMm = Number.isFinite(roomDraftDepthMm)
      ? Math.max(100, roomDraftDepthMm)
      : 2400;
    const heightMm = Number.isFinite(roomDraftHeightMm)
      ? Math.max(100, roomDraftHeightMm)
      : DEFAULT_ROOM_HEIGHT_MM;
    createRoomStub({
      name: name || undefined,
      widthMm,
      depthMm,
      heightMm,
    });
    setRoomDraftName("");
  }

  function selectRoom(id: string) {
    setSelectedRoomId(id);
    const room = doc.objects.find((o) => o.id === id && o.kind === "room");
    setStatus({
      tone: "idle",
      text: room
        ? `Selected room “${room.name}” · ${room.supplierHint ?? "—"}`
        : "Selected room.",
    });
  }

  /** Patch selected room name / footprint / height; dirty + room-edit undo. */
  function patchSelectedRoom(patch: {
    name?: string;
    widthMm?: number;
    depthMm?: number;
    heightMm?: number;
  }) {
    if (!selectedRoomId) {
      setStatus({ tone: "warn", text: "No room selected." });
      return;
    }
    const target = doc.objects.find(
      (o) => o.id === selectedRoomId && o.kind === "room",
    );
    if (!target) {
      setSelectedRoomId(null);
      setStatus({ tone: "warn", text: "Selected room no longer exists." });
      return;
    }
    const fp = parseRoomFootprintHint(target.supplierHint);
    const widthMm = Math.max(100, patch.widthMm ?? fp.widthMm);
    const depthMm = Math.max(100, patch.depthMm ?? fp.depthMm);
    const heightMm = Math.max(100, patch.heightMm ?? fp.heightMm);
    const name =
      patch.name !== undefined
        ? patch.name.trim() || target.name
        : target.name;
    const supplierHint = formatRoomFootprintHint(widthMm, depthMm, heightMm);
    if (
      name === target.name &&
      supplierHint === (target.supplierHint ?? "")
    ) {
      return;
    }
    const previous = {
      name: target.name,
      supplierHint: target.supplierHint ?? formatRoomFootprintHint(
        fp.widthMm,
        fp.depthMm,
        fp.heightMm,
      ),
    };
    const next = { name, supplierHint };
    pushPlaceUndo({
      type: "room-edit",
      id: selectedRoomId,
      previous,
      next,
    });
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) =>
        o.id === selectedRoomId ? { ...o, name, supplierHint } : o,
      ),
    }));
    if (name !== target.name) {
      setGraph((g) => ({
        root: renameSceneNode(g.root, selectedRoomId, name),
      }));
    }
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Room “${name}” · ${supplierHint} (dirty)`,
    });
  }

  /** Clone selected room (name/W/D/H) with a new id; dirty + object undo. */
  function duplicateSelectedRoom() {
    if (!selectedRoomId) {
      setStatus({ tone: "warn", text: "No room selected to duplicate." });
      return;
    }
    const target = doc.objects.find(
      (o) => o.id === selectedRoomId && o.kind === "room",
    );
    if (!target) {
      setSelectedRoomId(null);
      setStatus({ tone: "warn", text: "Selected room no longer exists." });
      return;
    }
    const fp = parseRoomFootprintHint(target.supplierHint);
    const sourceName = target.name;
    const cloneName = `${sourceName} copy`;
    createRoomStub({
      name: cloneName,
      widthMm: fp.widthMm,
      depthMm: fp.depthMm,
      heightMm: fp.heightMm,
    });
    setStatus({
      tone: "ok",
      text: `Duplicated room “${sourceName}” → “${cloneName}” · ${formatRoomFootprintHint(fp.widthMm, fp.depthMm, fp.heightMm)} · Ctrl+Z undoes`,
    });
  }

  /** Delete selected room; Ctrl+Z restores via object-delete undo. */
  function deleteSelectedRoom() {
    if (!selectedRoomId) {
      setStatus({ tone: "warn", text: "No room selected to delete." });
      return;
    }
    const target = doc.objects.find(
      (o) => o.id === selectedRoomId && o.kind === "room",
    );
    if (!target) {
      setSelectedRoomId(null);
      setStatus({ tone: "warn", text: "Selected room no longer exists." });
      return;
    }
    const ctx = findSceneNodeContext(graph.root, target.id);
    const parentId = ctx?.parentId ?? graph.root.id;
    const siblingIndex = ctx?.index ?? graph.root.children.length;
    const snapshot: SceneObject = { ...target, transform: { ...target.transform } };
    pushPlaceUndo({
      type: "object-delete",
      object: snapshot,
      parentId,
      siblingIndex,
    });
    setDoc((d) => ({
      ...d,
      objects: d.objects.filter((o) => o.id !== target.id),
    }));
    setGraph((g) => ({
      root: removeSceneNodeReparent(g.root, target.id),
    }));
    setSelectedRoomId(null);
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Deleted room “${target.name}” · Ctrl+Z undoes`,
    });
  }

  function createWorktopStub() {
    const hadRoom = doc.objects.some((o) => o.kind === "room");
    const result = addWorktopPlaceholder(doc, graph);
    setDoc(result.document);
    setGraph(result.graph);
    pushPlaceUndo({
      type: "object",
      id: result.object.id,
      kind: result.object.kind,
      name: result.object.name,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Added ${result.entity.name} · ${result.entity.thicknessMm} mm${hadRoom ? " (under last room)" : " (scene root)"} · ${result.document.objects.length} objects`,
    });
  }

  function createCabinetStub() {
    const hadRoom = doc.objects.some((o) => o.kind === "room");
    const result = addCabinetPlaceholder(doc, graph);
    setDoc(result.document);
    setGraph(result.graph);
    pushPlaceUndo({
      type: "object",
      id: result.object.id,
      kind: result.object.kind,
      name: result.object.name,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Added ${result.entity.name} · ${result.entity.widthMm}×${result.entity.heightMm}×${result.entity.depthMm} mm${hadRoom ? " (under last room)" : " (scene root)"} · ${result.document.objects.length} objects`,
    });
  }

  /** Reset drawing doc + scene graph; marks project dirty when a project is open. */
  function clearSceneDrawing() {
    const hadContent =
      doc.objects.length > 0 ||
      graph.root.children.length > 0 ||
      decors.length > 0;
    const title = doc.title || "Kitchen study";
    setDoc(createEmptyDocument(title));
    setGraph(createSceneGraph(title));
    setDecors([]);
    setPlaceUndo([]);
    if (hadContent) {
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Cleared scene — new empty drawing “${title}”${project ? " · project dirty" : ""}`,
      });
    } else {
      setStatus({
        tone: "idle",
        text: "Scene already empty — nothing to clear.",
      });
    }
  }

  function createDecorStub() {
    const id = nextDecorId.current++;
    const decor = createDecorWithDefaults(id);
    setDecors((prev) => [...prev, decor]);
    setDoc((d) => ({ ...d, frontDecorId: id }));
    pushPlaceUndo({ type: "decor", id });
    touchProjectDirty();
    const filled = decor.params.filter((s) => s.parameter != null).length;
    setStatus({
      tone: "ok",
      text: `Decor3D created · selected/last #${id} “${decor.name}” · ${filled} param slots · geom unset`,
    });
  }

  function undoLastAdd() {
    if (placeUndo.length === 0) {
      setStatus({ tone: "warn", text: "Nothing to undo." });
      return;
    }
    const entry = placeUndo[placeUndo.length - 1]!;
    setPlaceUndo((stack) => stack.slice(0, -1));

    if (entry.type === "object-delete") {
      const restored = entry.object;
      setDoc((d) => {
        if (d.objects.some((o) => o.id === restored.id)) return d;
        return { ...d, objects: [...d.objects, restored] };
      });
      setGraph((g) => ({
        root: insertSceneNodeAt(g.root, entry.parentId, entry.siblingIndex, {
          id: restored.id,
          name: restored.name,
          kind: restored.kind,
          transform: { ...restored.transform },
          children: [],
          meshSource: restored.meshSource,
        }),
      }));
      if (restored.kind === "room") {
        setSelectedRoomId(restored.id);
      }
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo delete · restored ${restored.kind} “${restored.name}” · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "room-edit") {
      setDoc((d) => ({
        ...d,
        objects: d.objects.map((o) =>
          o.id === entry.id
            ? {
                ...o,
                name: entry.previous.name,
                supplierHint: entry.previous.supplierHint,
              }
            : o,
        ),
      }));
      setGraph((g) => ({
        root: renameSceneNode(g.root, entry.id, entry.previous.name),
      }));
      setSelectedRoomId(entry.id);
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo room edit → “${entry.previous.name}” · ${entry.previous.supplierHint} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "room-reorder") {
      setDoc((d) => {
        const rooms = d.objects.filter((o) => o.kind === "room");
        const cur = rooms.findIndex((r) => r.id === entry.id);
        if (cur < 0) return d;
        return {
          ...d,
          objects: reorderRoomsInObjects(d.objects, cur, entry.fromIndex),
        };
      });
      setSelectedRoomId(entry.id);
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo room reorder → index ${entry.fromIndex} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor") {
      const next = decors.filter((d) => d.id !== entry.id);
      const lastId = next.length ? next[next.length - 1]!.id : undefined;
      setDecors(next);
      setDoc((d) => ({ ...d, frontDecorId: lastId }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor add #${entry.id} · ${next.length} décor left · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-delete") {
      const restored = entry.decor;
      setDecors((prev) => {
        if (prev.some((d) => d.id === restored.id)) return prev;
        return [...prev, restored];
      });
      setDoc((d) => ({ ...d, frontDecorId: restored.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo delete · restored décor #${restored.id} (selected/last) · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-name") {
      setDecors((prev) =>
        prev.map((d) =>
          d.id === entry.id ? Object.assign(d, { name: entry.previous }) : d,
        ),
      );
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} name → “${entry.previous}” · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-notes") {
      setDecors((prev) =>
        prev.map((d) =>
          d.id === entry.id ? Object.assign(d, { notes: entry.previous }) : d,
        ),
      );
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} notes · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-meta") {
      setDecors((prev) =>
        prev.map((d) =>
          d.id === entry.id
            ? Object.assign(d, { [entry.field]: entry.previous })
            : d,
        ),
      );
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} ${entry.field} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-list-price") {
      setDecors((prev) =>
        prev.map((d) =>
          d.id === entry.id
            ? Object.assign(d, { listPrice: entry.previous })
            : d,
        ),
      );
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} listPrice · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-quantity") {
      setDecors((prev) =>
        prev.map((d) =>
          d.id === entry.id
            ? Object.assign(d, { quantity: entry.previous })
            : d,
        ),
      );
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} quantity · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-room") {
      setDecors((prev) =>
        prev.map((d) =>
          d.id === entry.id
            ? Object.assign(d, { roomId: entry.previous })
            : d,
        ),
      );
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} room · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-room-bulk") {
      const prevById = new Map(
        entry.changes.map((c) => [c.id, c.previous] as const),
      );
      setDecors((prev) =>
        prev.map((d) =>
          prevById.has(d.id)
            ? Object.assign(d, { roomId: prevById.get(d.id) ?? null })
            : d,
        ),
      );
      const focusId = entry.changes[0]?.id;
      if (focusId != null) {
        setDoc((d) => ({ ...d, frontDecorId: focusId }));
      }
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo room assign · ${entry.changes.length} décor · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-param") {
      setDecors((prev) => {
        const idx = prev.findIndex((d) => d.id === entry.id);
        if (idx < 0) return prev;
        const next = [...prev];
        const target = next[idx]!;
        const slot = target.params.find((s) => s.name === entry.slot);
        if (slot?.parameter) {
          slot.parameter = { ...slot.parameter, value: entry.previous };
        }
        next[idx] = target;
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} ${entry.slot}=${entry.previous} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-position") {
      setDecors((prev) => {
        const idx = prev.findIndex((d) => d.id === entry.id);
        if (idx < 0) return prev;
        const next = [...prev];
        const target = next[idx]!;
        const pos = target.grip.getPosition();
        const nx = entry.axis === "x" ? entry.previous : pos.x;
        const ny = entry.axis === "y" ? entry.previous : pos.y;
        const nz = entry.axis === "z" ? entry.previous : pos.z;
        target.grip.setPosition(nx, ny, nz);
        next[idx] = target;
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} ${entry.axis.toUpperCase()}=${entry.previous} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-rotation") {
      setDecors((prev) => {
        const idx = prev.findIndex((d) => d.id === entry.id);
        if (idx < 0) return prev;
        const next = [...prev];
        const target = next[idx]!;
        const rot = target.grip.getRotation();
        const nx = entry.axis === "x" ? entry.previous : rot.x;
        const ny = entry.axis === "y" ? entry.previous : rot.y;
        const nz = entry.axis === "z" ? entry.previous : rot.z;
        target.grip.setRotation(nx, ny, nz);
        next[idx] = target;
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} rot${entry.axis.toUpperCase()}=${entry.previous} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-scale") {
      setDecors((prev) => {
        const idx = prev.findIndex((d) => d.id === entry.id);
        if (idx < 0) return prev;
        const next = [...prev];
        const target = next[idx]!;
        const scale = target.grip.getScale();
        const nx = entry.axis === "x" ? entry.previous : scale.x;
        const ny = entry.axis === "y" ? entry.previous : scale.y;
        const nz = entry.axis === "z" ? entry.previous : scale.z;
        target.grip.setScale(nx, ny, nz);
        next[idx] = target;
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} scale${entry.axis.toUpperCase()}=${entry.previous} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-transform") {
      setDecors((prev) => {
        const idx = prev.findIndex((d) => d.id === entry.id);
        if (idx < 0) return prev;
        const next = [...prev];
        applyDecorTransformSnapshot(next[idx]!, entry.previous);
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} transform reset · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-reorder") {
      setDecors((prev) => {
        const cur = prev.findIndex((d) => d.id === entry.id);
        if (cur < 0) return prev;
        const next = [...prev];
        const [item] = next.splice(cur, 1);
        if (!item) return prev;
        const insertAt = Math.max(0, Math.min(entry.fromIndex, next.length));
        next.splice(insertAt, 0, item);
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} reorder → index ${entry.fromIndex} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-visibility") {
      setDecors((prev) => {
        const idx = prev.findIndex((d) => d.id === entry.id);
        if (idx < 0) return prev;
        const next = [...prev];
        next[idx] = Object.assign(next[idx]!, { visible: entry.previous });
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} → ${entry.previous ? "shown" : "hidden"} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    if (entry.type === "decor-lock") {
      setDecors((prev) => {
        const idx = prev.findIndex((d) => d.id === entry.id);
        if (idx < 0) return prev;
        const next = [...prev];
        next[idx] = Object.assign(next[idx]!, { locked: entry.previous });
        return next;
      });
      setDoc((d) => ({ ...d, frontDecorId: entry.id }));
      touchProjectDirty();
      setStatus({
        tone: "ok",
        text: `Undo décor #${entry.id} → ${entry.previous ? "locked" : "unlocked"} · ${placeUndo.length - 1} undo`,
      });
      return;
    }

    setDoc((d) => ({
      ...d,
      objects: d.objects.filter((o) => o.id !== entry.id),
    }));
    setGraph((g) => ({
      root: removeSceneNodeReparent(g.root, entry.id),
    }));
    setSelectedRoomId((cur) => (cur === entry.id ? null : cur));
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Undo ${entry.kind} “${entry.name}” · ${Math.max(0, doc.objects.length - 1)} objects · ${placeUndo.length - 1} undo`,
    });
  }

  const undoLastAddRef = useRef(undoLastAdd);
  undoLastAddRef.current = undoLastAdd;
  const saveProjectStubRef = useRef(saveProjectStub);
  saveProjectStubRef.current = saveProjectStub;
  const newEmptyProjectRef = useRef(newEmptyProjectWithConfirm);
  newEmptyProjectRef.current = newEmptyProjectWithConfirm;
  const duplicateLastDecorRef = useRef<() => void>(() => {});
  const toggleDecorVisibilityRef = useRef<() => void>(() => {});
  const toggleDecorLockRef = useRef<() => void>(() => {});
  const shortcutsOpenRef = useRef(shortcutsOpen);
  shortcutsOpenRef.current = shortcutsOpen;

  useEffect(() => {
    function isTypingField(el: EventTarget | null): boolean {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el.isContentEditable
      );
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && shortcutsOpenRef.current) {
        e.preventDefault();
        setShortcutsOpen(false);
        return;
      }

      // Plain "/" focuses catalog search when panel is visible and not typing.
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey
      ) {
        if (isTypingField(e.target)) return;
        const panel = document.querySelector(".catalog-panel");
        if (!(panel instanceof HTMLElement)) return;
        const style = window.getComputedStyle(panel);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          panel.getClientRects().length === 0
        ) {
          return;
        }
        const input = document.getElementById("catalog-search-input");
        if (!(input instanceof HTMLInputElement) || input.disabled) return;
        e.preventDefault();
        input.focus();
        input.select();
        return;
      }

      // Plain H / L — décor hide/show & lock (not while typing).
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !isTypingField(e.target)
      ) {
        if (e.key === "h" || e.key === "H") {
          e.preventDefault();
          toggleDecorVisibilityRef.current();
          return;
        }
        if (e.key === "l" || e.key === "L") {
          e.preventDefault();
          toggleDecorLockRef.current();
          return;
        }
      }

      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (isTypingField(e.target)) return;

      if (!e.shiftKey && e.key === "/") {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
        return;
      }

      if (!e.shiftKey && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        undoLastAddRef.current();
        return;
      }

      if (!e.shiftKey && (e.key === "d" || e.key === "D")) {
        e.preventDefault();
        duplicateLastDecorRef.current();
        return;
      }

      if (!e.shiftKey && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        void saveProjectStubRef.current();
        return;
      }

      if (!e.shiftKey && (e.key === "o" || e.key === "O")) {
        e.preventDefault();
        openProjectRef.current?.click();
        return;
      }

      if (!e.shiftKey && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        void newEmptyProjectRef.current();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /** Delete selected/last décor; Ctrl+Z restores via decor-delete undo entry. */
  function deleteSelectedDecor() {
    if (warnIfSelectedDecorLocked("delete")) return;
    if (decors.length === 0) {
      setStatus({
        tone: "warn",
        text: "No décor to delete — list empty.",
      });
      return;
    }
    const frontId = doc.frontDecorId;
    let removeIndex =
      frontId != null ? decors.findIndex((d) => d.id === frontId) : -1;
    if (removeIndex < 0) removeIndex = decors.length - 1;
    const removed = decors[removeIndex]!;
    const next = decors.filter((_, i) => i !== removeIndex);
    const nextFront =
      next.length === 0
        ? null
        : next[Math.min(removeIndex, next.length - 1)]!.id;
    pushPlaceUndo({ type: "decor-delete", decor: removed });
    setDecors(next);
    setDoc((d) => ({
      ...d,
      frontDecorId: nextFront ?? undefined,
    }));
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text:
        nextFront != null
          ? `Deleted décor #${removed.id} · selected now #${nextFront} · ${next.length} left · Ctrl+Z undoes`
          : `Deleted décor #${removed.id} · décor list empty · Ctrl+Z undoes`,
    });
  }

  function removeLastDecorStub() {
    deleteSelectedDecor();
  }

  function clearDecorList() {
    if (decors.length === 0) {
      setStatus({
        tone: "warn",
        text: "Décor list already empty.",
      });
      return;
    }
    const n = decors.length;
    const lastWas = decors[decors.length - 1]!.id;
    setDecors([]);
    setDoc((d) => ({ ...d, frontDecorId: undefined }));
    setPlaceUndo((stack) => stack.filter((e) => e.type !== "decor" && e.type !== "decor-delete" && e.type !== "decor-name" && e.type !== "decor-notes" && e.type !== "decor-meta" && e.type !== "decor-list-price" && e.type !== "decor-quantity" && e.type !== "decor-room" && e.type !== "decor-room-bulk" && e.type !== "decor-param" && e.type !== "decor-position" && e.type !== "decor-rotation" && e.type !== "decor-scale" && e.type !== "decor-transform" && e.type !== "decor-reorder" && e.type !== "decor-visibility" && e.type !== "decor-lock"));
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Cleared ${n} décor instance${n === 1 ? "" : "s"} (last was #${lastWas}) · list empty`,
    });
  }


  const DECOR_EDITOR_SLOTS: DecorSlotName[] = [
    "offsetX",
    "offsetY",
    "offsetZ",
    "thickness",
    "overhangFront",
    "overhangBack",
  ];

  const DECOR_POSITION_AXES = ["x", "y", "z"] as const;
  type DecorPositionAxis = (typeof DECOR_POSITION_AXES)[number];

  const selectedDecorIndex = (() => {
    if (decors.length === 0) return -1;
    const frontId = doc.frontDecorId;
    if (frontId != null) {
      const i = decors.findIndex((d) => d.id === frontId);
      if (i >= 0) return i;
    }
    return decors.length - 1;
  })();
  const selectedDecor =
    selectedDecorIndex >= 0 ? decors[selectedDecorIndex]! : null;
  /** @deprecated alias — selected/front décor (falls back to list last). */
  const lastDecor = selectedDecor;
  const selectedDecorLocked = selectedDecor?.locked === true;

  const decorListSearchNeedle = decorListSearch.trim().toLowerCase();

  const filteredDecorsForList = (() => {
    let list: Decor3D[];
    switch (decorListFilter) {
      case "visible":
        list = decors.filter((d) => d.visible !== false);
        break;
      case "hidden":
        list = decors.filter((d) => d.visible === false);
        break;
      case "locked":
        list = decors.filter((d) => d.locked === true);
        break;
      default:
        list = decors;
    }
    if (decorListRoomFilter === "unassigned") {
      list = list.filter((d) => !d.roomId);
    } else if (decorListRoomFilter !== "all") {
      list = list.filter((d) => d.roomId === decorListRoomFilter);
    }
    if (!decorListSearchNeedle) return list;
    return list.filter((d) => {
      const name = (d.name ?? "").toLowerCase();
      const code = (d.articleCode ?? "").toLowerCase();
      const finish = (d.finish ?? "").toLowerCase();
      const supplier = (d.supplier ?? "").toLowerCase();
      const category = (d.category ?? "").toLowerCase();
      const idStr = String(d.id);
      const roomName = (
        d.roomId
          ? (roomObjects.find((r) => r.id === d.roomId)?.name ?? "")
          : ""
      ).toLowerCase();
      return (
        name.includes(decorListSearchNeedle) ||
        code.includes(decorListSearchNeedle) ||
        finish.includes(decorListSearchNeedle) ||
        supplier.includes(decorListSearchNeedle) ||
        category.includes(decorListSearchNeedle) ||
        roomName.includes(decorListSearchNeedle) ||
        idStr.includes(decorListSearchNeedle)
      );
    });
  })();

  function warnIfSelectedDecorLocked(action: string): boolean {
    if (!selectedDecorLocked || !selectedDecor) return false;
    setStatus({
      tone: "warn",
      text: `Decor #${selectedDecor.id} is locked — unlock to ${action}.`,
    });
    return true;
  }

  function selectDecorAsFront(id: number) {
    if (!decors.some((d) => d.id === id)) {
      setStatus({ tone: "warn", text: `Décor #${id} not in list.` });
      return;
    }
    if (doc.frontDecorId === id) return;
    setDoc((d) => ({ ...d, frontDecorId: id }));
    const hit = decors.find((d) => d.id === id)!;
    setStatus({
      tone: "ok",
      text: `Selected décor #${id} “${hit.name}” as front`,
    });
  }

  function focusDecorListItem(id: number) {
    requestAnimationFrame(() => {
      const el = document.getElementById(`decor-list-item-${id}`);
      if (el instanceof HTMLElement) el.focus();
    });
  }

  /** ↑/↓ among currently filtered décor rows (same as click-select). */
  function moveDecorSelectionInFilteredList(direction: -1 | 1) {
    const list = filteredDecorsForList;
    if (list.length === 0) return;
    const curId = selectedDecor?.id;
    let idx =
      curId != null ? list.findIndex((d) => d.id === curId) : -1;
    if (idx < 0) {
      idx = direction > 0 ? 0 : list.length - 1;
    } else {
      const nextIdx = idx + direction;
      if (nextIdx < 0 || nextIdx >= list.length) {
        focusDecorListItem(list[idx]!.id);
        return;
      }
      idx = nextIdx;
    }
    const next = list[idx]!;
    selectDecorAsFront(next.id);
    focusDecorListItem(next.id);
  }

  /** Delete/Backspace via same undoable path as Delete décor (respects lock). */
  function deleteSelectedDecorViaListKey() {
    if (!selectedDecor || decors.length === 0) {
      setStatus({
        tone: "warn",
        text: "No décor to delete — list empty.",
      });
      return;
    }
    if (warnIfSelectedDecorLocked("delete")) return;
    const list = filteredDecorsForList;
    const removedId = selectedDecor.id;
    const idx = list.findIndex((d) => d.id === removedId);
    deleteSelectedDecor();
    const remaining = list.filter((d) => d.id !== removedId);
    if (remaining.length === 0) {
      requestAnimationFrame(() => {
        const el = document.getElementById("canvas-decor-readout");
        if (el instanceof HTMLElement) el.focus();
      });
      return;
    }
    const focusIdx = idx < 0 ? 0 : Math.min(idx, remaining.length - 1);
    focusDecorListItem(remaining[focusIdx]!.id);
  }

  function onDecorListKeyDown(e: {
    key: string;
    preventDefault(): void;
    stopPropagation?: () => void;
    target?: EventTarget | null;
  }) {
    const t = e.target;
    if (
      t instanceof HTMLElement &&
      (t.tagName === "INPUT" ||
        t.tagName === "TEXTAREA" ||
        t.tagName === "SELECT" ||
        t.isContentEditable)
    ) {
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveDecorSelectionInFilteredList(1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveDecorSelectionInFilteredList(-1);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      e.stopPropagation?.();
      deleteSelectedDecorViaListKey();
    }
  }

  function readDecorSlot(decor: Decor3D, name: DecorSlotName): number {
    const slot = decor.params.find((s) => s.name === name);
    return slot?.parameter?.value ?? 0;
  }

  const decorParamEditBaseline = useRef<{
    slot: DecorSlotName;
    value: number;
  } | null>(null);
  const decorPosEditBaseline = useRef<{
    axis: DecorPositionAxis;
    value: number;
  } | null>(null);

  function beginDecorParamEdit(name: DecorSlotName) {
    if (!selectedDecor || selectedDecorLocked) return;
    decorParamEditBaseline.current = {
      slot: name,
      value: readDecorSlot(selectedDecor, name),
    };
  }

  function updateLastDecorParam(name: DecorSlotName, raw: string) {
    if (warnIfSelectedDecorLocked("edit params")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const value = Number(raw);
    const id = selectedDecor.id;
    if (!Number.isFinite(value)) {
      setStatus({
        tone: "warn",
        text: `Decor #${id}: invalid number for ${name}`,
      });
      return;
    }
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      const target = next[idx]!;
      const slot = target.params.find((s) => s.name === name);
      if (slot?.parameter) {
        slot.parameter = { ...slot.parameter, value };
      }
      next[idx] = target;
      return next;
    });
    touchProjectDirty();
  }

  function commitDecorParamEdit(name: DecorSlotName) {
    if (!selectedDecor || selectedDecorLocked) {
      decorParamEditBaseline.current = null;
      return;
    }
    const baseline = decorParamEditBaseline.current;
    decorParamEditBaseline.current = null;
    const nextVal = readDecorSlot(selectedDecor, name);
    const previous =
      baseline && baseline.slot === name ? baseline.value : nextVal;
    if (nextVal === previous) return;
    pushPlaceUndo({
      type: "decor-param",
      id: selectedDecor.id,
      slot: name,
      previous,
      next: nextVal,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${selectedDecor.id} (selected) · ${name}=${nextVal}`,
    });
  }

  function beginDecorPositionEdit(axis: DecorPositionAxis) {
    if (!selectedDecor || selectedDecorLocked) return;
    const pos = selectedDecor.grip.getPosition();
    decorPosEditBaseline.current = { axis, value: pos[axis] };
  }

  function updateDecorPosition(axis: DecorPositionAxis, raw: string) {
    if (warnIfSelectedDecorLocked("edit position")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const value = Number(raw);
    const id = selectedDecor.id;
    if (!Number.isFinite(value)) {
      setStatus({
        tone: "warn",
        text: `Decor #${id}: invalid number for ${axis.toUpperCase()}`,
      });
      return;
    }
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      const target = next[idx]!;
      const pos = target.grip.getPosition();
      target.grip.setPosition(
        axis === "x" ? value : pos.x,
        axis === "y" ? value : pos.y,
        axis === "z" ? value : pos.z,
      );
      next[idx] = target;
      return next;
    });
    touchProjectDirty();
  }

  function commitDecorPositionEdit(axis: DecorPositionAxis) {
    if (!selectedDecor || selectedDecorLocked) {
      decorPosEditBaseline.current = null;
      return;
    }
    const baseline = decorPosEditBaseline.current;
    decorPosEditBaseline.current = null;
    const nextVal = selectedDecor.grip.getPosition()[axis];
    const previous =
      baseline && baseline.axis === axis ? baseline.value : nextVal;
    if (nextVal === previous) return;
    pushPlaceUndo({
      type: "decor-position",
      id: selectedDecor.id,
      axis,
      previous,
      next: nextVal,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${selectedDecor.id} (selected) · ${axis.toUpperCase()}=${nextVal}`,
    });
  }

  const decorRotEditBaseline = useRef<{
    axis: DecorPositionAxis;
    value: number;
  } | null>(null);

  function beginDecorRotationEdit(axis: DecorPositionAxis) {
    if (!selectedDecor || selectedDecorLocked) return;
    const rot = selectedDecor.grip.getRotation();
    decorRotEditBaseline.current = { axis, value: rot[axis] };
  }

  function updateDecorRotation(axis: DecorPositionAxis, raw: string) {
    if (warnIfSelectedDecorLocked("edit rotation")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const value = Number(raw);
    const id = selectedDecor.id;
    if (!Number.isFinite(value)) {
      setStatus({
        tone: "warn",
        text: `Decor #${id}: invalid number for rot${axis.toUpperCase()}`,
      });
      return;
    }
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      const target = next[idx]!;
      const rot = target.grip.getRotation();
      target.grip.setRotation(
        axis === "x" ? value : rot.x,
        axis === "y" ? value : rot.y,
        axis === "z" ? value : rot.z,
      );
      next[idx] = target;
      return next;
    });
    touchProjectDirty();
  }

  function commitDecorRotationEdit(axis: DecorPositionAxis) {
    if (!selectedDecor || selectedDecorLocked) {
      decorRotEditBaseline.current = null;
      return;
    }
    const baseline = decorRotEditBaseline.current;
    decorRotEditBaseline.current = null;
    const nextVal = selectedDecor.grip.getRotation()[axis];
    const previous =
      baseline && baseline.axis === axis ? baseline.value : nextVal;
    if (nextVal === previous) return;
    pushPlaceUndo({
      type: "decor-rotation",
      id: selectedDecor.id,
      axis,
      previous,
      next: nextVal,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${selectedDecor.id} (selected) · rot${axis.toUpperCase()}=${nextVal}`,
    });
  }

  const decorScaleEditBaseline = useRef<{
    axis: DecorPositionAxis;
    value: number;
  } | null>(null);

  function beginDecorScaleEdit(axis: DecorPositionAxis) {
    if (!selectedDecor || selectedDecorLocked) return;
    const scale = selectedDecor.grip.getScale();
    decorScaleEditBaseline.current = { axis, value: scale[axis] };
  }

  function updateDecorScale(axis: DecorPositionAxis, raw: string) {
    if (warnIfSelectedDecorLocked("edit scale")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const value = Number(raw);
    const id = selectedDecor.id;
    if (!Number.isFinite(value)) {
      setStatus({
        tone: "warn",
        text: `Decor #${id}: invalid number for scale${axis.toUpperCase()}`,
      });
      return;
    }
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      const target = next[idx]!;
      const scale = target.grip.getScale();
      target.grip.setScale(
        axis === "x" ? value : scale.x,
        axis === "y" ? value : scale.y,
        axis === "z" ? value : scale.z,
      );
      next[idx] = target;
      return next;
    });
    touchProjectDirty();
  }

  function commitDecorScaleEdit(axis: DecorPositionAxis) {
    if (!selectedDecor || selectedDecorLocked) {
      decorScaleEditBaseline.current = null;
      return;
    }
    const baseline = decorScaleEditBaseline.current;
    decorScaleEditBaseline.current = null;
    const nextVal = selectedDecor.grip.getScale()[axis];
    const previous =
      baseline && baseline.axis === axis ? baseline.value : nextVal;
    if (nextVal === previous) return;
    pushPlaceUndo({
      type: "decor-scale",
      id: selectedDecor.id,
      axis,
      previous,
      next: nextVal,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${selectedDecor.id} (selected) · scale${axis.toUpperCase()}=${nextVal}`,
    });
  }

  const decorNameEditBaseline = useRef<string | null>(null);

  function beginLastDecorNameEdit() {
    if (!selectedDecor || selectedDecorLocked) return;
    decorNameEditBaseline.current = selectedDecor.name;
  }

  function updateLastDecorName(raw: string) {
    if (warnIfSelectedDecorLocked("rename")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const target = selectedDecor;
    if (raw === target.name) return;
    target.name = raw;
    setDecors((prev) => [...prev]);
    touchProjectDirty();
  }

  function commitLastDecorName() {
    if (!selectedDecor || selectedDecorLocked) {
      decorNameEditBaseline.current = null;
      return;
    }
    const target = selectedDecor;
    const previous = decorNameEditBaseline.current ?? target.name;
    const nextName = target.name.trim() || defaultDecorName(target.id);
    decorNameEditBaseline.current = null;
    if (nextName !== target.name) {
      target.name = nextName;
      setDecors((prev) => [...prev]);
    }
    if (nextName === previous) return;
    pushPlaceUndo({
      type: "decor-name",
      id: target.id,
      previous,
      next: nextName,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${target.id} renamed “${previous}” → “${nextName}” (selected)`,
    });
  }

  const decorNotesEditBaseline = useRef<string | null>(null);

  function beginLastDecorNotesEdit() {
    if (!selectedDecor || selectedDecorLocked) return;
    decorNotesEditBaseline.current = selectedDecor.notes ?? "";
  }

  function updateLastDecorNotes(raw: string) {
    if (warnIfSelectedDecorLocked("edit notes")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const target = selectedDecor;
    if (raw === (target.notes ?? "")) return;
    target.notes = raw;
    setDecors((prev) => [...prev]);
    touchProjectDirty();
  }

  function commitLastDecorNotes() {
    if (!selectedDecor || selectedDecorLocked) {
      decorNotesEditBaseline.current = null;
      return;
    }
    const target = selectedDecor;
    const previous = decorNotesEditBaseline.current ?? target.notes ?? "";
    const nextNotes = target.notes ?? "";
    decorNotesEditBaseline.current = null;
    if (nextNotes === previous) return;
    pushPlaceUndo({
      type: "decor-notes",
      id: target.id,
      previous,
      next: nextNotes,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${target.id} notes updated (selected)`,
    });
  }

  type DecorMetaField = "articleCode" | "finish" | "supplier" | "category";

  const decorMetaEditBaseline = useRef<{
    field: DecorMetaField;
    value: string;
  } | null>(null);

  function readDecorMeta(decor: Decor3D, field: DecorMetaField): string {
    if (field === "articleCode") return decor.articleCode ?? "";
    if (field === "finish") return decor.finish ?? "";
    if (field === "supplier") return decor.supplier ?? "";
    return decor.category ?? "";
  }

  function beginDecorMetaEdit(field: DecorMetaField) {
    if (!selectedDecor || selectedDecorLocked) return;
    decorMetaEditBaseline.current = {
      field,
      value: readDecorMeta(selectedDecor, field),
    };
  }

  function updateDecorMeta(field: DecorMetaField, raw: string) {
    if (warnIfSelectedDecorLocked(`edit ${field}`)) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const target = selectedDecor;
    if (raw === readDecorMeta(target, field)) return;
    if (field === "articleCode") target.articleCode = raw;
    else if (field === "finish") target.finish = raw;
    else if (field === "supplier") target.supplier = raw;
    else target.category = raw;
    setDecors((prev) => [...prev]);
    touchProjectDirty();
  }

  function commitDecorMetaEdit(field: DecorMetaField) {
    if (!selectedDecor || selectedDecorLocked) {
      decorMetaEditBaseline.current = null;
      return;
    }
    const target = selectedDecor;
    const baseline = decorMetaEditBaseline.current;
    decorMetaEditBaseline.current = null;
    const nextVal = readDecorMeta(target, field);
    const previous =
      baseline && baseline.field === field ? baseline.value : nextVal;
    if (nextVal === previous) return;
    pushPlaceUndo({
      type: "decor-meta",
      id: target.id,
      field,
      previous,
      next: nextVal,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${target.id} ${field} updated (selected)`,
    });
  }

  const decorListPriceEditBaseline = useRef<number | null>(null);

  function beginDecorListPriceEdit() {
    if (!selectedDecor || selectedDecorLocked) return;
    decorListPriceEditBaseline.current =
      selectedDecor.listPrice != null && Number.isFinite(selectedDecor.listPrice)
        ? selectedDecor.listPrice
        : null;
  }

  function updateDecorListPrice(raw: string) {
    if (warnIfSelectedDecorLocked("edit listPrice")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const trimmed = raw.trim();
    let next: number | null;
    if (trimmed === "") {
      next = null;
    } else {
      const value = Number(trimmed);
      if (!Number.isFinite(value)) {
        setStatus({
          tone: "warn",
          text: `Decor #${selectedDecor.id}: invalid listPrice`,
        });
        return;
      }
      next = value;
    }
    const prev =
      selectedDecor.listPrice != null && Number.isFinite(selectedDecor.listPrice)
        ? selectedDecor.listPrice
        : null;
    if (next === prev) return;
    selectedDecor.listPrice = next;
    setDecors((prevList) => [...prevList]);
    touchProjectDirty();
  }

  function commitDecorListPriceEdit() {
    if (!selectedDecor || selectedDecorLocked) {
      decorListPriceEditBaseline.current = null;
      return;
    }
    const previous = decorListPriceEditBaseline.current;
    decorListPriceEditBaseline.current = null;
    const nextVal =
      selectedDecor.listPrice != null && Number.isFinite(selectedDecor.listPrice)
        ? selectedDecor.listPrice
        : null;
    if (nextVal === previous) return;
    pushPlaceUndo({
      type: "decor-list-price",
      id: selectedDecor.id,
      previous,
      next: nextVal,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text:
        nextVal != null
          ? `Decor #${selectedDecor.id} listPrice=${nextVal} (selected)`
          : `Decor #${selectedDecor.id} listPrice cleared (selected)`,
    });
  }

  const decorQuantityEditBaseline = useRef<number>(1);

  function readDecorQuantity(decor: Decor3D): number {
    return typeof decor.quantity === "number" &&
      Number.isFinite(decor.quantity) &&
      decor.quantity > 0
      ? decor.quantity
      : 1;
  }

  function beginDecorQuantityEdit() {
    if (!selectedDecor || selectedDecorLocked) return;
    decorQuantityEditBaseline.current = readDecorQuantity(selectedDecor);
  }

  function updateDecorQuantity(raw: string) {
    if (warnIfSelectedDecorLocked("edit quantity")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const trimmed = raw.trim();
    if (trimmed === "") return;
    const value = Number(trimmed);
    if (!Number.isFinite(value) || value <= 0) {
      setStatus({
        tone: "warn",
        text: `Decor #${selectedDecor.id}: quantity must be > 0`,
      });
      return;
    }
    if (value === readDecorQuantity(selectedDecor)) return;
    selectedDecor.quantity = value;
    setDecors((prevList) => [...prevList]);
    touchProjectDirty();
  }

  function commitDecorQuantityEdit() {
    if (!selectedDecor || selectedDecorLocked) {
      decorQuantityEditBaseline.current = 1;
      return;
    }
    const previous = decorQuantityEditBaseline.current;
    const nextVal = readDecorQuantity(selectedDecor);
    decorQuantityEditBaseline.current = nextVal;
    if (nextVal === previous) return;
    pushPlaceUndo({
      type: "decor-quantity",
      id: selectedDecor.id,
      previous,
      next: nextVal,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${selectedDecor.id} quantity=${nextVal} (selected)`,
    });
  }

  function resolveDecorRoomName(roomId: string | null | undefined): string | null {
    if (!roomId) return null;
    const room = roomObjects.find((r) => r.id === roomId);
    return room?.name ?? "(missing room)";
  }

  /** Shared room assign (dropdown + décor→Rooms drag). Dirty + decor-room undo. */
  function assignDecorToRoom(decorId: number, roomId: string | null) {
    const target = decors.find((d) => d.id === decorId);
    if (!target) {
      setStatus({
        tone: "warn",
        text: `Room assign failed: décor #${decorId} not in list.`,
      });
      return;
    }
    if (target.locked === true) {
      setStatus({
        tone: "warn",
        text: `Decor #${decorId} is locked — unlock to assign room.`,
      });
      return;
    }
    if (roomId != null && !roomObjects.some((r) => r.id === roomId)) {
      setStatus({
        tone: "warn",
        text: `Room assign failed: room “${roomId}” not found.`,
      });
      return;
    }
    const previous = target.roomId ?? null;
    const next = roomId;
    if (next === previous) {
      const label = resolveDecorRoomName(next);
      setStatus({
        tone: "idle",
        text:
          next != null
            ? `Decor #${decorId} already in room ${label ?? next}`
            : `Decor #${decorId} already has no room`,
      });
      return;
    }
    target.roomId = next;
    setDecors((prevList) => [...prevList]);
    setDoc((d) => ({ ...d, frontDecorId: decorId }));
    pushPlaceUndo({
      type: "decor-room",
      id: decorId,
      previous,
      next,
    });
    touchProjectDirty();
    const label = resolveDecorRoomName(next);
    setStatus({
      tone: "ok",
      text:
        next != null
          ? `Decor #${decorId} room → ${label ?? next} (selected)`
          : `Decor #${decorId} room cleared (selected)`,
    });
  }

  function updateDecorRoomId(raw: string) {
    if (warnIfSelectedDecorLocked("assign room")) return;
    if (!selectedDecor) {
      setStatus({ tone: "warn", text: "No décor selected — add one first." });
      return;
    }
    const next = raw.trim() ? raw.trim() : null;
    assignDecorToRoom(selectedDecor.id, next);
  }

  /** Assign roomId on all currently filtered décor (skip locked); one bulk undo. */
  function assignFilteredDecorsToRoom(roomId: string | null) {
    if (roomId != null && !roomObjects.some((r) => r.id === roomId)) {
      setStatus({
        tone: "warn",
        text: `Assign filtered failed: room “${roomId}” not found.`,
      });
      return;
    }
    const filtered = filteredDecorsForList;
    if (filtered.length === 0) {
      setStatus({
        tone: "warn",
        text: "No filtered décor to assign.",
      });
      return;
    }
    const lockedCount = filtered.filter((d) => d.locked === true).length;
    const unlocked = filtered.filter((d) => d.locked !== true);
    const changes = unlocked
      .filter((d) => (d.roomId ?? null) !== roomId)
      .map((d) => ({ id: d.id, previous: d.roomId ?? null }));
    if (changes.length === 0) {
      setStatus({
        tone: "idle",
        text:
          roomId == null
            ? lockedCount > 0
              ? `No unlocked filtered décor have a room to clear (${lockedCount} locked skipped).`
              : "Filtered décor already have no room assignment."
            : lockedCount > 0
              ? `No unlocked filtered décor need a room change (${lockedCount} locked skipped).`
              : "Filtered décor already have that room assignment.",
      });
      return;
    }
    const clearing = roomId == null;
    const roomLabel = clearing
      ? null
      : (resolveDecorRoomName(roomId) ?? roomId);
    const proceed = window.confirm(
      (clearing
        ? `Clear room on ${changes.length} filtered décor?`
        : `Assign ${changes.length} filtered décor to ${roomLabel}?`) +
        (lockedCount > 0
          ? `\n(${lockedCount} locked will be skipped.)`
          : ""),
    );
    if (!proceed) {
      setStatus({
        tone: "idle",
        text: clearing
          ? "Clear room on filtered cancelled."
          : "Assign filtered cancelled.",
      });
      return;
    }
    const changeIds = new Set(changes.map((c) => c.id));
    setDecors((prev) =>
      prev.map((d) =>
        changeIds.has(d.id) ? Object.assign(d, { roomId }) : d,
      ),
    );
    pushPlaceUndo({
      type: "decor-room-bulk",
      next: roomId,
      changes,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text:
        (clearing
          ? `Cleared room on ${changes.length} filtered décor`
          : `Assigned ${changes.length} filtered décor → ${roomLabel}`) +
        (lockedCount > 0 ? ` · skipped ${lockedCount} locked` : ""),
    });
  }

  function onAssignFilteredRoomSelect(raw: string) {
    if (!raw) return;
    const next = raw === "__none__" ? null : raw;
    assignFilteredDecorsToRoom(next);
  }

  function clearRoomOnFilteredDecors() {
    assignFilteredDecorsToRoom(null);
  }

  function resetLastDecorDefaults() {
    if (warnIfSelectedDecorLocked("reset defaults")) return;
    if (!selectedDecor) {
      setStatus({
        tone: "warn",
        text: "No décor to reset — list empty.",
      });
      return;
    }
    const id = selectedDecor.id;
    const fresh = createDecorWithDefaults(id);
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      next[idx] = fresh;
      return next;
    });
    setDoc((d) => ({ ...d, frontDecorId: id }));
    touchProjectDirty();
    const baseline = DECOR_EDITOR_SLOTS.map(
      (name) => `${name}=${readDecorSlot(fresh, name)}`,
    ).join(" · ");
    setStatus({
      tone: "ok",
      text: `Decor #${id} reset to defaults · ${baseline}`,
    });
  }

  function resetSelectedDecorTransform() {
    if (warnIfSelectedDecorLocked("reset transform")) return;
    if (!selectedDecor) {
      setStatus({
        tone: "warn",
        text: "No décor to reset transform — list empty.",
      });
      return;
    }
    const id = selectedDecor.id;
    const previous = captureDecorTransformSnapshot(selectedDecor);
    if (decorTransformSnapshotsEqual(previous, DEFAULT_DECOR_TRANSFORM)) {
      setStatus({
        tone: "idle",
        text: `Decor #${id} transform already at defaults`,
      });
      return;
    }
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      applyDecorTransformSnapshot(next[idx]!, DEFAULT_DECOR_TRANSFORM);
      return next;
    });
    setDoc((d) => ({ ...d, frontDecorId: id }));
    pushPlaceUndo({ type: "decor-transform", id, previous });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${id} transform reset · XYZ/rot/scale/offsets → defaults · Ctrl+Z undoes`,
    });
  }

  /** Shared décor list reorder (Move up/down + HTML5 drag). */
  function reorderDecorAt(
    fromIndex: number,
    toIndex: number,
    opts?: { via?: "buttons" | "drag" },
  ) {
    if (fromIndex === toIndex) {
      setStatus({
        tone: "idle",
        text: "Décor already at that position.",
      });
      return;
    }
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= decors.length ||
      toIndex >= decors.length
    ) {
      setStatus({
        tone: "warn",
        text: "Reorder failed: index out of range.",
      });
      return;
    }
    const id = decors[fromIndex]!.id;
    const item = decors[fromIndex]!;
    if (item.locked === true) {
      setStatus({
        tone: "warn",
        text: `Decor #${id} is locked — unlock to move.`,
      });
      return;
    }
    setDecors((prev) => {
      if (fromIndex < 0 || fromIndex >= prev.length) return prev;
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved || moved.id !== id) return prev;
      next.splice(toIndex, 0, moved);
      return next;
    });
    setDoc((d) => ({ ...d, frontDecorId: id }));
    pushPlaceUndo({ type: "decor-reorder", id, fromIndex, toIndex });
    touchProjectDirty();
    const via = opts?.via === "drag" ? "drag" : "move";
    setStatus({
      tone: "ok",
      text: `Decor #${id} ${via} · ${fromIndex} → ${toIndex} · Ctrl+Z undoes`,
    });
  }

  /** Drop onto/between rows: insert before or after target id in full list. */
  function reorderDecorRelativeTo(
    draggedId: number,
    targetId: number,
    place: "before" | "after",
  ) {
    const fromIndex = decors.findIndex((x) => x.id === draggedId);
    const targetIndex = decors.findIndex((x) => x.id === targetId);
    if (fromIndex < 0) {
      setStatus({
        tone: "warn",
        text: `Drop failed: décor #${draggedId} not in list.`,
      });
      return;
    }
    if (targetIndex < 0) {
      setStatus({
        tone: "warn",
        text: `Drop failed: décor #${targetId} not in list.`,
      });
      return;
    }
    if (draggedId === targetId) {
      setStatus({
        tone: "idle",
        text: `Decor #${draggedId} already at that position.`,
      });
      return;
    }
    let insertIndex = place === "before" ? targetIndex : targetIndex + 1;
    if (fromIndex < insertIndex) insertIndex -= 1;
    insertIndex = Math.max(0, Math.min(insertIndex, decors.length - 1));
    reorderDecorAt(fromIndex, insertIndex, { via: "drag" });
  }

  function moveSelectedDecor(direction: -1 | 1) {
    if (warnIfSelectedDecorLocked("move")) return;
    if (!selectedDecor || selectedDecorIndex < 0) {
      setStatus({
        tone: "warn",
        text: "No décor to move — list empty.",
      });
      return;
    }
    const fromIndex = selectedDecorIndex;
    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= decors.length) {
      setStatus({
        tone: "idle",
        text:
          direction < 0
            ? `Decor #${selectedDecor.id} already at top of list`
            : `Decor #${selectedDecor.id} already at bottom of list`,
      });
      return;
    }
    reorderDecorAt(fromIndex, toIndex, { via: "buttons" });
  }

  function toggleSelectedDecorVisibility() {
    if (!selectedDecor) {
      setStatus({
        tone: "warn",
        text: "No décor to hide/show — list empty.",
      });
      return;
    }
    const id = selectedDecor.id;
    const previous = selectedDecor.visible !== false;
    const nextVisible = !previous;
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      next[idx] = Object.assign(next[idx]!, { visible: nextVisible });
      return next;
    });
    setDoc((d) => ({ ...d, frontDecorId: id }));
    pushPlaceUndo({
      type: "decor-visibility",
      id,
      previous,
      next: nextVisible,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${id} ${nextVisible ? "shown" : "hidden"} · Ctrl+Z undoes`,
    });
  }

  function toggleSelectedDecorLock() {
    if (!selectedDecor) {
      setStatus({
        tone: "warn",
        text: "No décor to lock/unlock — list empty.",
      });
      return;
    }
    const id = selectedDecor.id;
    const previous = selectedDecor.locked === true;
    const nextLocked = !previous;
    setDecors((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      next[idx] = Object.assign(next[idx]!, { locked: nextLocked });
      return next;
    });
    setDoc((d) => ({ ...d, frontDecorId: id }));
    pushPlaceUndo({
      type: "decor-lock",
      id,
      previous,
      next: nextLocked,
    });
    touchProjectDirty();
    setStatus({
      tone: "ok",
      text: `Decor #${id} ${nextLocked ? "locked" : "unlocked"} · Ctrl+Z undoes`,
    });
  }

  function duplicateLastDecor() {
    if (!selectedDecor) {
      setStatus({
        tone: "warn",
        text: "No décor to duplicate — list empty.",
      });
      return;
    }
    const source = selectedDecor;
    const sourceId = source.id;
    const id = nextDecorId.current++;
    const clone = createDecorWithDefaults(id);
    clone.name = `${source.name} copy`;
    clone.visible = source.visible !== false;
    clone.locked = source.locked === true;
    clone.notes = source.notes ?? "";
    clone.articleCode = source.articleCode ?? "";
    clone.finish = source.finish ?? "";
    clone.supplier = source.supplier ?? "";
    clone.category = source.category ?? "";
    clone.listPrice =
      source.listPrice != null && Number.isFinite(source.listPrice)
        ? source.listPrice
        : null;
    clone.quantity =
      typeof source.quantity === "number" &&
      Number.isFinite(source.quantity) &&
      source.quantity > 0
        ? source.quantity
        : 1;
    clone.roomId = source.roomId ? source.roomId : null;
    {
      const pos = source.grip.getPosition();
      clone.grip.setPosition(pos.x, pos.y, pos.z);
      const rot = source.grip.getRotation();
      clone.grip.setRotation(rot.x, rot.y, rot.z);
      const scale = source.grip.getScale();
      clone.grip.setScale(scale.x, scale.y, scale.z);
    }
    for (const name of DECOR_EDITOR_SLOTS) {
      const value = readDecorSlot(source, name);
      const slot = clone.params.find((s) => s.name === name);
      if (slot?.parameter) {
        slot.parameter = { ...slot.parameter, value };
      }
    }
    setDecors((prev) => [...prev, clone]);
    setDoc((d) => ({ ...d, frontDecorId: id }));
    pushPlaceUndo({ type: "decor", id });
    touchProjectDirty();
    const copied = DECOR_EDITOR_SLOTS.map(
      (name) => `${name}=${readDecorSlot(clone, name)}`,
    ).join(" · ");
    setStatus({
      tone: "ok",
      text: `Duplicated décor #${sourceId} → #${id} (selected) · ${copied}`,
    });
  }

  duplicateLastDecorRef.current = duplicateLastDecor;
  toggleDecorVisibilityRef.current = toggleSelectedDecorVisibility;
  toggleDecorLockRef.current = toggleSelectedDecorLock;

  return (
    <div className="workbench">
      <header className="topbar">
        <div className="brand-lockup">
          <span className="brand">StudioCAD</span>
          {project ? (
            <button
              type="button"
              className={
                project.dirty
                  ? "project-chip project-chip-dirty project-chip-btn"
                  : "project-chip project-chip-btn"
              }
              id="project-dirty-chip"
              title="Click to rename project"
              aria-label={
                project.dirty
                  ? `${projectLabel} (unsaved) — rename`
                  : `${projectLabel} — rename`
              }
              onClick={renameProjectDisplayName}
            >
              {projectLabel}
            </button>
          ) : (
            <span
              className="project-chip"
              id="project-dirty-chip"
              title="No project open"
              aria-label="No project"
            >
              No project
            </span>
          )}
        </div>

        <nav className="menubar" aria-label="Main">
          <div className="menu">
            <button
              type="button"
              id="menu-file"
              className="menu-trigger"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              onBlur={() => {
                window.setTimeout(() => setMenuOpen(false), 150);
              }}
            >
              File
            </button>
            {menuOpen ? (
              <ul className="menu-panel" role="menu">
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-new-project"
                    role="menuitem"
                    title="Ctrl/Cmd+N"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      void newEmptyProjectWithConfirm();
                    }}
                  >
                    New empty project
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-open-project"
                    role="menuitem"
                    title="Ctrl/Cmd+O"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      openProjectRef.current?.click();
                    }}
                  >
                    Open project…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-save-project"
                    role="menuitem"
                    title="Ctrl/Cmd+S"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      void saveProjectStub();
                    }}
                  >
                    Save project
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-rename-project"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      renameProjectDisplayName();
                    }}
                  >
                    Rename project…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-export-project-json"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      exportProjectJson();
                    }}
                  >
                    Export project JSON…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-export-pricing-csv"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      exportPricingCsv();
                    }}
                  >
                    Export pricing CSV…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-import-project-json"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      importProjectJsonRef.current?.click();
                    }}
                  >
                    Import project JSON…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-import-3d"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      import3dRef.current?.click();
                    }}
                  >
                    Import 3D…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-add-room"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      createRoomStub();
                    }}
                  >
                    Add room
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-add-worktop"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      createWorktopStub();
                    }}
                  >
                    Add worktop
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-add-cabinet"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      createCabinetStub();
                    }}
                  >
                    Add cabinet
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-undo-add"
                    role="menuitem"
                    title="Ctrl/Cmd+Z"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      undoLastAdd();
                    }}
                    disabled={placeUndo.length === 0}
                  >
                    Undo last add
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-clear-scene"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      clearSceneDrawing();
                    }}
                  >
                    Clear scene…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-export-gltf"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      handleExport("gltf");
                    }}
                  >
                    Export glTF stub…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-export-glb"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      handleExport("glb");
                    }}
                  >
                    Export GLB stub…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-export-ifc"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      handleExport("ifc");
                    }}
                  >
                    Export IFC stub…
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    id="menu-file-render-stub"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      void queueRenderStub();
                    }}
                  >
                    Queue render stub
                  </button>
                </li>
              </ul>
            ) : null}
          </div>

          <div className="menu">
            <button
              type="button"
              id="menu-help"
              className="menu-trigger"
              aria-haspopup="menu"
              aria-expanded={helpMenuOpen}
              onClick={() => setHelpMenuOpen((v) => !v)}
              onBlur={() => {
                window.setTimeout(() => setHelpMenuOpen(false), 150);
              }}
            >
              Help
            </button>
            {helpMenuOpen ? (
              <ul className="menu-panel" role="menu">
                <li role="none">
                  <button
                    type="button"
                    id="menu-help-shortcuts"
                    role="menuitem"
                    title="Ctrl/Cmd+/"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setHelpMenuOpen(false);
                      setShortcutsOpen(true);
                    }}
                  >
                    Keyboard shortcuts
                  </button>
                </li>
              </ul>
            ) : null}
          </div>
        </nav>

        <p className="filter-hint" title={getSupportedFormatFilter()}>
          Formats: glTF · GLB · SketchUp
        </p>
      </header>

      <input
        ref={import3dRef}
        id="input-import-3d"
        type="file"
        accept=".gltf,.glb,.skp"
        hidden
        onChange={(e) => {
          onImport3dPicked(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={modelConverterStubRef}
        id="input-modelconverter-stub"
        type="file"
        accept={modelConverterStubAcceptAttr()}
        hidden
        onChange={(e) => {
          onModelConverterStubPicked(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={gapiStubRef}
        id="input-gapi-stub"
        type="file"
        accept={gapiStubAcceptAttr()}
        hidden
        onChange={(e) => {
          onGapiStubPicked(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={openProjectRef}
        id="input-open-project"
        type="file"
        accept=".scproj,.json,application/json"
        hidden
        onChange={(e) => {
          onOpenProjectPicked(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={importProjectJsonRef}
        id="input-import-project-json"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          onImportProjectJsonPicked(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={loadCatalogJsonRef}
        id="input-load-catalog-json"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          onLoadCatalogJsonPicked(e.target.files);
          e.target.value = "";
        }}
      />

      <div
        className="catalog-strip"
        aria-label="Catalog status"
        id="catalog-status-strip"
      >
        <span className="catalog-strip-label">Catalog</span>
        <span>
          Articles:{" "}
          <strong id="catalog-article-count">
            {catalogStatus.articleCount || articleCount}
          </strong>
        </span>
        <span>
          Cache:{" "}
          <strong
            id="catalog-cache-state"
            className={
              catalogStatus.cacheEnabled ? "catalog-ok" : "catalog-warn"
            }
          >
            {catalogStatus.cacheEnabled ? "ready" : "off"}
          </strong>
        </span>
        <span>
          Services:{" "}
          <strong
            id="catalog-services-state"
            className={catalogStatus.ready ? "catalog-ok" : "catalog-warn"}
          >
            {catalogStatus.ready ? "init" : "idle"}
          </strong>
        </span>
        <span className="metrics-muted">
          Supplier {catalogStatus.supplierKey ?? "—"} ·{" "}
          {catalogStatus.supplierCount} id
          {catalogStatus.supplierCount === 1 ? "" : "s"}
        </span>
        {productAccess ? (
          <>
            <button
              type="button"
              id="btn-catalog-seed"
              className="catalog-strip-btn"
              onClick={seedDemoCatalog}
            >
              Seed demo
            </button>
            <button
              type="button"
              id="btn-catalog-flush"
              className="catalog-strip-btn"
              onClick={() => {
                productAccess.flushCache(true);
                refreshCatalogUi(productAccess);
                setStatus({
                  tone: "ok",
                  text: "Catalog caches flushed (entries kept).",
                });
              }}
            >
              Flush cache
            </button>
          </>
        ) : null}
      </div>

      <div className="metrics" aria-label="Workbench metrics">
        <span>
          Objects: <strong id="metric-object-count">{objectCount}</strong>
        </span>
        <span>
          Rooms: <strong id="metric-room-count">{roomCount}</strong>
        </span>
        <span>
          Floor area:{" "}
          <strong id="metric-rooms-floor-area">
            {formatFloorAreaM2(roomsTotalFloorAreaM2)} m²
          </strong>
        </span>
        <span>
          Worktops: <strong id="metric-worktop-count">{worktopCount}</strong>
        </span>
        <span>
          Cabinets: <strong id="metric-cabinet-count">{cabinetCount}</strong>
        </span>
        <span>
          Scene nodes: <strong id="metric-scene-nodes">{sceneNodeCount}</strong>
        </span>
        <span>
          Décor:{" "}
          <strong id="metric-decor-count">{decors.length}</strong>
          {selectedDecor ? (
            <>
              {" "}
              · selected{" "}
              <strong id="metric-decor-name">
                #{selectedDecor.id} {selectedDecor.name}
              </strong>
            </>
          ) : null}
        </span>
        <span>
          Décor quote:{" "}
          <strong id="metric-decor-subtotal">
            {formatCatalogListPrice(decorQuoteSubtotal)}
          </strong>
        </span>
        <span>
          Quote lines: <strong>{offer.lines.length}</strong>
        </span>
        <span>
          Grand total: <strong>{offer.grandTotal.toFixed(2)}</strong>
        </span>
        <span>
          Undo stack: <strong id="metric-undo-stack">{placeUndo.length}</strong>
        </span>
        <span className="metrics-muted">
          {project
            ? project.dirty
              ? "Project dirty"
              : "Project clean"
            : "No project"}
        </span>
        <span className="metrics-muted">
          Codecs: {formats.readers.slice(0, 5).join(", ")}…
        </span>
        {lastSaveHint ? (
          <span className="metrics-muted">Last save: {lastSaveHint}</span>
        ) : null}
      </div>

      <main className="stage stage-split">
        <div
          className={
            canvasDropKind
              ? "canvas-frame canvas-frame-drop"
              : "canvas-frame"
          }
          aria-label="3D viewport placeholder — drop .gltf/.glb, .json/.scproj project, .skp/.dwg/… stub, or a catalog article"
          onDragEnter={onCanvasDragEnter}
          onDragOver={onCanvasDragOver}
          onDragLeave={onCanvasDragLeave}
          onDrop={onCanvasDrop}
        >
          <div className="canvas-grid" />
          <div className="canvas-copy">
            <p className="canvas-kicker">Viewport</p>
            <p className="canvas-title">{doc.title}</p>
            {canvasDropKind === "catalog" ? (
              <p className="canvas-drop-hint" id="canvas-catalog-drop-hint">
                Drop catalog article to add as décor
              </p>
            ) : canvasDropKind === "file" ? (
              <p className="canvas-drop-hint" id="canvas-gltf-drop-hint">
                Drop .gltf/.glb · .json/.scproj (project) · .skp/.dwg/… stub
              </p>
            ) : null}
            <p className="canvas-meta" id="canvas-viewport-meta">
              {sceneSummary.objectCount} object
              {sceneSummary.objectCount === 1 ? "" : "s"} · {roomCount} room
              {roomCount === 1 ? "" : "s"} · {worktopCount} worktop
              {worktopCount === 1 ? "" : "s"} · {cabinetCount} cabinet
              {cabinetCount === 1 ? "" : "s"} · {decors.length} décor
              {decors.length === 1 ? "" : "s"} · {sceneSummary.nodeCount}{" "}
              scene node{sceneSummary.nodeCount === 1 ? "" : "s"}
              {gltfImports.length > 0
                ? ` · glTF scenes ${gltfSceneTotal} / meshes ${gltfMeshTotal} / nodes ${gltfNodeTotal} / mats ${gltfMaterialTotal}` +
                  (gltfAnimationTotal > 0
                    ? ` / anims ${gltfAnimationTotal}`
                    : "") +
                  (gltfCameraTotal > 0 ? ` / cams ${gltfCameraTotal}` : "") +
                  (gltfTextureTotal > 0 || gltfImageTotal > 0
                    ? ` / tex ${gltfTextureTotal} / img ${gltfImageTotal}`
                    : "") +
                  (gltfSkinTotal > 0 ? ` / skins ${gltfSkinTotal}` : "") +
                  (gltfExtUsedTotal > 0 || gltfExtReqTotal > 0
                    ? ` / extU ${gltfExtUsedTotal} / extR ${gltfExtReqTotal}`
                    : "")
                : ""}
              {project?.dirty ? " · dirty" : ""}
            </p>
            <div className="drawing-actions" aria-label="Drawing stubs">
              <button
                type="button"
                id="btn-add-room"
                onClick={() => createRoomStub()}
              >
                Add room
              </button>
              <button
                type="button"
                id="btn-add-worktop"
                onClick={() => createWorktopStub()}
              >
                Add worktop
              </button>
              <button
                type="button"
                id="btn-add-cabinet"
                onClick={createCabinetStub}
              >
                Add cabinet
              </button>
              <button
                type="button"
                id="btn-add-decor"
                onClick={createDecorStub}
              >
                Add décor
              </button>
              <button
                type="button"
                id="btn-move-decor-up"
                onClick={() => moveSelectedDecor(-1)}
                disabled={
                  decors.length < 2 ||
                  selectedDecorIndex <= 0 ||
                  selectedDecorLocked
                }
                title="Move selected décor up in list (Ctrl+Z undoes)"
              >
                Move up
              </button>
              <button
                type="button"
                id="btn-move-decor-down"
                onClick={() => moveSelectedDecor(1)}
                disabled={
                  decors.length < 2 ||
                  selectedDecorIndex < 0 ||
                  selectedDecorIndex >= decors.length - 1 ||
                  selectedDecorLocked
                }
                title="Move selected décor down in list (Ctrl+Z undoes)"
              >
                Move down
              </button>
              <button
                type="button"
                id="btn-toggle-decor-visibility"
                onClick={toggleSelectedDecorVisibility}
                disabled={decors.length === 0}
                title="Hide or show selected décor (H · Ctrl+Z undoes)"
              >
                {selectedDecor && selectedDecor.visible === false
                  ? "Show décor"
                  : "Hide décor"}
              </button>
              <button
                type="button"
                id="btn-toggle-decor-lock"
                onClick={toggleSelectedDecorLock}
                disabled={decors.length === 0}
                title="Lock or unlock selected décor (L · Ctrl+Z undoes)"
              >
                {selectedDecor && selectedDecor.locked
                  ? "Unlock décor"
                  : "Lock décor"}
              </button>
              <button
                type="button"
                id="btn-duplicate-decor"
                onClick={duplicateLastDecor}
                disabled={decors.length === 0}
                title="Duplicate selected décor (Ctrl/Cmd+D)"
              >
                Duplicate décor
              </button>
              <button
                type="button"
                id="btn-delete-decor"
                onClick={deleteSelectedDecor}
                disabled={decors.length === 0 || selectedDecorLocked}
                title="Delete selected/last décor (Ctrl+Z undoes)"
              >
                Delete décor
              </button>
              <button
                type="button"
                id="btn-clear-decor"
                onClick={clearDecorList}
                disabled={decors.length === 0}
              >
                Clear décor
              </button>
              <button
                type="button"
                id="btn-undo-last-add"
                title="Ctrl/Cmd+Z"
                onClick={undoLastAdd}
                disabled={placeUndo.length === 0}
              >
                Undo
                {placeUndo.length > 0 ? ` (${placeUndo.length})` : ""}
              </button>
              <button
                type="button"
                id="btn-clear-scene"
                onClick={clearSceneDrawing}
              >
                Clear scene
              </button>
            </div>

            <section
              className="import-pipeline"
              aria-label="Import pipeline stages"
              id="canvas-import-pipeline"
            >
              <div className="import-pipeline-header">
                <h3 className="scene-readout-title">Import pipeline</h3>
                <div className="import-pipeline-actions">
                  <button
                    type="button"
                    id="btn-import-pipeline-gltf"
                    className="gltf-copy-btn"
                    title="Live stage: import a .gltf JSON file (same path as File → Import 3D)"
                    onClick={() => import3dRef.current?.click()}
                  >
                    Import .gltf…
                  </button>
                  <button
                    type="button"
                    id="btn-import-pipeline-modelconverter"
                    className="gltf-copy-btn"
                    title="Stub: pick .skp/.dwg/… — reports ModelConverter stubbed, no conversion"
                    onClick={() => modelConverterStubRef.current?.click()}
                  >
                    Try ModelConverter…
                  </button>
                  <button
                    type="button"
                    id="btn-import-pipeline-gapi"
                    className="gltf-copy-btn"
                    title="Stub: pick .skp/.dwg/… — reports GAPI hub stubbed, no ModelRead/Write"
                    onClick={() => gapiStubRef.current?.click()}
                  >
                    Try GAPI…
                  </button>
                </div>
              </div>
              <p
                className={
                  "import-pipeline-last-run" +
                  (importPipelineLastRun
                    ? ` import-pipeline-last-run--${importPipelineLastRun.outcome}`
                    : " import-pipeline-last-run--idle")
                }
                id="import-pipeline-last-run"
              >
                <span className="import-pipeline-last-run-k">Last run.</span>{" "}
                {importPipelineLastRun
                  ? formatImportPipelineLastRun(importPipelineLastRun)
                  : "none yet — Import .gltf… or drop a file"}
              </p>
              <div
                className="import-pipeline-formats"
                id="import-pipeline-formats"
                aria-label="Accepted formats for ImportGLTF"
              >
                <p className="import-pipeline-formats-title">
                  Accepted formats · {importPipeline.formats.liveLabel}
                </p>
                <ul className="import-pipeline-formats-list">
                  {importPipeline.formats.formats.map((row) => (
                    <li
                      key={row.extension}
                      className={`import-pipeline-format import-pipeline-format--${row.kind}`}
                      data-ext={row.extension}
                      data-kind={row.kind}
                    >
                      <code className="import-pipeline-format-ext">
                        {row.extension}
                      </code>
                      <span className="import-pipeline-format-kind">
                        {row.kind === "live"
                          ? "live"
                          : row.kind === "error"
                            ? "error"
                            : "none"}
                      </span>
                      <span className="import-pipeline-format-note">
                        {row.note}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="import-pipeline-formats-stub">
                  {importPipeline.formats.stubNote}
                </p>
              </div>
              <ol className="import-pipeline-chips" aria-label="Pipeline stages">
                {importPipeline.stages.map((stage) => {
                  const selected = importPipelineSelected === stage.id;
                  return (
                    <li key={stage.id}>
                      <button
                        type="button"
                        id={`btn-import-pipeline-stage-${stage.id}`}
                        className={
                          `import-pipeline-chip import-pipeline-chip--${stage.status}` +
                          (selected
                            ? " import-pipeline-chip--selected"
                            : "")
                        }
                        title={`${stage.vendorHint} — ${stage.note}`}
                        data-stage={stage.id}
                        data-status={stage.status}
                        aria-pressed={selected}
                        onClick={() =>
                          setImportPipelineSelected((cur) =>
                            cur === stage.id ? null : stage.id,
                          )
                        }
                      >
                        <span className="import-pipeline-chip-label">
                          {stage.label}
                        </span>
                        <span className="import-pipeline-chip-status">
                          {stage.status}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              {importPipelineDetail ? (
                <div
                  className="import-pipeline-detail"
                  id="import-pipeline-stage-detail"
                  role="region"
                  aria-label={`${importPipelineDetail.label} stage detail`}
                >
                  <p className="import-pipeline-detail-title">
                    {importPipelineDetail.label}
                    <span className="import-pipeline-detail-hint">
                      {" "}
                      · {importPipelineDetail.vendorHint} ·{" "}
                      {importPipeline.stages.find(
                        (s) => s.id === importPipelineDetail.id,
                      )?.status ?? "stub"}
                    </span>
                  </p>
                  <p className="import-pipeline-detail-body">
                    <span className="import-pipeline-detail-k">Purpose.</span>{" "}
                    {importPipelineDetail.purpose}
                  </p>
                  <p className="import-pipeline-detail-body">
                    <span className="import-pipeline-detail-k">
                      Why stub / live.
                    </span>{" "}
                    {importPipelineDetail.whyStatus}
                  </p>
                  <p className="import-pipeline-detail-refs">
                    Refs: {importPipelineDetail.refs}
                  </p>
                </div>
              ) : (
                <p className="import-pipeline-detail-hint-line">
                  Click a stage chip for purpose and why it is stub or live.
                </p>
              )}
              <p className="import-pipeline-note" id="import-pipeline-arch-note">
                {importPipeline.architectureNote}
              </p>
            </section>

            {objectCount === 0 ? (
              <p className="canvas-empty">
                Empty scene — add a <strong>room</strong> /{" "}
                <strong>cabinet</strong> / <strong>worktop</strong>,{" "}
                <strong>Import 3D</strong>, drop <strong>.gltf</strong> /{" "}
                <strong>.glb</strong>, <strong>.json</strong> /{" "}
                <strong>.scproj</strong>, or a <strong>catalog</strong>{" "}
                article here.
              </p>
            ) : (
              <ul className="object-list" id="canvas-object-readout">
                {doc.objects.map((o) => (
                  <li key={o.id}>
                    <span className="kind">{o.kind}</span> {o.name}
                    {o.supplierHint ? (
                      <span className="supplier"> · {o.supplierHint}</span>
                    ) : null}
                    {o.gltfSummary && !o.gltfSummaryChild ? (
                      <span className="gltf-inline">
                        {" "}
                        · {o.gltfSummary.counts.meshes}m/
                        {o.gltfSummary.counts.nodes}n/
                        {o.gltfSummary.counts.materials}mat
                        {(o.gltfSummary.counts.animations ?? 0) > 0
                          ? `/${o.gltfSummary.counts.animations}anim`
                          : ""}
                        {(o.gltfSummary.counts.cameras ?? 0) > 0
                          ? `/${o.gltfSummary.counts.cameras}cam`
                          : ""}
                        {o.gltfSummary.defaultSceneIndex != null
                          ? ` · roots ${o.gltfSummary.defaultSceneTopLevelNodeCount ?? 0}`
                          : ""}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {gltfImports.length > 0 ||
            gltfImportError ||
            (project?.gltfSummaries?.length ?? 0) > 0 ? (
              <section
                className="gltf-readout"
                aria-label="glTF scene, mesh, node, material, animation, camera, texture, image, skin, and extension names"
                id="canvas-gltf-readout"
              >
                <div className="gltf-readout-header">
                  <h3 className="scene-readout-title">
                    glTF scenes / meshes / nodes / materials / animations /
                    cameras / textures / images / skins / extensions
                  </h3>
                  <div className="gltf-copy-row">
                    <button
                      type="button"
                      id="btn-copy-gltf-summary"
                      className="gltf-copy-btn"
                      disabled={gltfImports.length === 0}
                      onClick={() => {
                        void copyGltfSummariesToClipboard();
                      }}
                    >
                      Copy summary
                    </button>
                    <button
                      type="button"
                      id="btn-download-gltf-summary"
                      className="gltf-copy-btn"
                      disabled={gltfImports.length === 0}
                      title="Save parse summary as .json"
                      onClick={downloadGltfSummariesJson}
                    >
                      Download summary
                    </button>
                    <button
                      type="button"
                      id="btn-attach-gltf-summary"
                      className="gltf-copy-btn"
                      disabled={gltfImports.length === 0 || !project}
                      title={
                        project
                          ? "Store parse summary on open project (not raw binary)"
                          : "Open a project first"
                      }
                      onClick={attachGltfSummariesToOpenProject}
                    >
                      Attach to project
                    </button>
                    <button
                      type="button"
                      id="btn-clear-gltf-summary"
                      className="gltf-copy-btn"
                      onClick={clearGltfImportReadout}
                      title="Remove imported glTF objects, dismiss errors, reset file picker"
                    >
                      Clear
                    </button>
                    {gltfCopyHint ? (
                      <span
                        className="gltf-copy-hint"
                        id="gltf-copy-hint"
                        role="status"
                      >
                        {gltfCopyHint}
                      </span>
                    ) : null}
                  </div>
                </div>
                {project ? (
                  <div
                    className="gltf-attached-block"
                    id="gltf-project-attached"
                  >
                    <div className="gltf-attached-head">
                      <p
                        className="scene-readout-meta"
                        id="gltf-project-attach-count"
                      >
                        Project links:{" "}
                        <strong>{project.gltfSummaries?.length ?? 0}</strong>{" "}
                        glTF summar
                        {(project.gltfSummaries?.length ?? 0) === 1
                          ? "y"
                          : "ies"}{" "}
                        attached
                        {project.dirty ? " · dirty" : ""}
                      </p>
                      <button
                        type="button"
                        id="btn-detach-all-gltf"
                        className="gltf-copy-btn"
                        disabled={(project.gltfSummaries?.length ?? 0) === 0}
                        title="Clear all attached glTF summaries from the project"
                        onClick={detachAllGltfSummaryLinks}
                      >
                        Detach all
                      </button>
                    </div>
                    {(project.gltfSummaries?.length ?? 0) === 0 ? (
                      <p className="scene-readout-empty">
                        No attached summaries yet — use Attach to project.
                      </p>
                    ) : (
                      <ul
                        className="gltf-attached-list"
                        id="gltf-attached-list"
                        aria-label="Attached glTF summaries"
                      >
                        {project.gltfSummaries.map((link) => (
                          <li
                            key={link.id}
                            className="gltf-attached-item"
                            id={`gltf-attached-${link.id}`}
                          >
                            <button
                              type="button"
                              className="gltf-attached-meta gltf-attached-open"
                              id={`btn-view-gltf-meta-${link.id}`}
                              title="Load this summary into the readout (no re-parse)"
                              onClick={() => {
                                void viewAttachedGltfSummary(link);
                              }}
                            >
                              <span className="gltf-attached-name">
                                {attachedGltfDisplayName(link)}
                              </span>
                              {link.label ? (
                                <span className="gltf-attached-label">
                                  {" "}
                                  — {link.label}
                                </span>
                              ) : null}
                              <span className="gltf-attached-counts">
                                {" "}
                                · {attachedGltfKeyCounts(link)}
                              </span>
                            </button>
                            <div className="gltf-attached-actions">
                              <button
                                type="button"
                                className="gltf-copy-btn"
                                id={`btn-view-gltf-${link.id}`}
                                title="Load this summary into the readout (no re-parse)"
                                onClick={() => {
                                  void viewAttachedGltfSummary(link);
                                }}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                className="gltf-copy-btn"
                                id={`btn-detach-gltf-${link.id}`}
                                title="Remove this summary from the project"
                                onClick={() => detachGltfSummaryLink(link.id)}
                              >
                                Detach
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="scene-readout-meta">
                    No project open — Attach to project needs File → New /
                    Open.
                  </p>
                )}
                {gltfImportError ? (
                  <div
                    className="gltf-import-error"
                    id="gltf-import-error"
                    role="alert"
                  >
                    <p className="gltf-name-heading">Import error</p>
                    <p className="gltf-import-error-file">
                      {gltfImportError.file}
                    </p>
                    <p className="gltf-import-error-msg">
                      {gltfImportError.message}
                    </p>
                  </div>
                ) : null}
                {gltfImports.map((g) => {
                  const materialNames = g.summary.materialNames ?? [];
                  const animationNames = g.summary.animationNames ?? [];
                  const cameraNames = g.summary.cameraNames ?? [];
                  const textureNames = g.summary.textureNames ?? [];
                  const imageNames = g.summary.imageNames ?? [];
                  const skinNames = g.summary.skinNames ?? [];
                  const extensionsUsed = g.summary.extensionsUsed ?? [];
                  const extensionsRequired =
                    g.summary.extensionsRequired ?? [];
                  const animationCount = g.summary.counts.animations ?? 0;
                  const cameraCount = g.summary.counts.cameras ?? 0;
                  const textureCount = g.summary.counts.textures ?? 0;
                  const imageCount = g.summary.counts.images ?? 0;
                  const skinCount = g.summary.counts.skins ?? 0;
                  const sceneNames = g.summary.sceneNames ?? [];
                  const defaultSceneIndex =
                    g.summary.defaultSceneIndex ?? null;
                  const defaultSceneName =
                    defaultSceneIndex != null &&
                    defaultSceneIndex >= 0 &&
                    defaultSceneIndex < sceneNames.length
                      ? sceneNames[defaultSceneIndex]
                      : null;
                  const topLevelNodeNames =
                    g.summary.defaultSceneTopLevelNodeNames ?? [];
                  const topLevelNodeCount =
                    g.summary.defaultSceneTopLevelNodeCount ??
                    topLevelNodeNames.length;
                  const directMeshNames =
                    g.summary.defaultSceneDirectMeshNames ?? [];
                  const directMeshCount =
                    g.summary.defaultSceneDirectMeshCount ??
                    directMeshNames.length;
                  return (
                    <div key={g.id} className="gltf-readout-block">
                      <p
                        className="scene-readout-meta"
                        id={`gltf-label-${g.id}`}
                      >
                        {g.meshSource
                          ? g.meshSource.split(/[/\\]/).pop()
                          : g.name}
                        {" — "}
                        {g.summary.label}
                      </p>
                      <div
                        className="gltf-name-group"
                        id={`gltf-asset-meta-${g.id}`}
                      >
                        <p className="gltf-name-heading">Asset metadata</p>
                        <ul className="gltf-name-list">
                          <li id={`gltf-asset-version-${g.id}`}>
                            version: {g.summary.asset.version}
                          </li>
                          {g.summary.asset.generator ? (
                            <li id={`gltf-asset-generator-${g.id}`}>
                              generator: {g.summary.asset.generator}
                            </li>
                          ) : null}
                          {g.summary.asset.copyright ? (
                            <li id={`gltf-asset-copyright-${g.id}`}>
                              copyright: {g.summary.asset.copyright}
                            </li>
                          ) : null}
                        </ul>
                        {!g.summary.asset.generator &&
                        !g.summary.asset.copyright ? (
                          <p className="scene-readout-empty">
                            Only asset.version present (no generator /
                            copyright).
                          </p>
                        ) : null}
                      </div>
                      <p
                        className="scene-readout-meta"
                        id={`gltf-counts-${g.id}`}
                      >
                        Document totals:{" "}
                        <strong>{g.summary.counts.nodes}</strong> nodes ·{" "}
                        <strong>{g.summary.counts.meshes}</strong> meshes ·{" "}
                        <strong>{g.summary.counts.scenes}</strong> scenes ·{" "}
                        <strong>{g.summary.counts.materials}</strong> materials
                        {" · "}
                        <strong>{animationCount}</strong> animations ·{" "}
                        <strong>{cameraCount}</strong> cameras ·{" "}
                        <strong>{textureCount}</strong> textures ·{" "}
                        <strong>{imageCount}</strong> images ·{" "}
                        <strong>{skinCount}</strong> skins ·{" "}
                        <strong>{extensionsUsed.length}</strong> extensionsUsed
                        {" · "}
                        <strong>{extensionsRequired.length}</strong>{" "}
                        extensionsRequired
                      </p>
                      {sceneNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p
                            className="gltf-name-heading"
                            id={`gltf-scene-heading-${g.id}`}
                          >
                            Scenes ({g.summary.counts.scenes})
                            {defaultSceneIndex != null
                              ? ` · default index ${defaultSceneIndex}`
                              : ""}
                            {defaultSceneName
                              ? ` · “${defaultSceneName}”`
                              : ""}
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-scene-names-${g.id}`}
                          >
                            {sceneNames.map((sceneName, sceneIdx) => (
                              <li
                                key={`scene-${g.id}-${sceneIdx}-${sceneName}`}
                                className={
                                  defaultSceneIndex === sceneIdx
                                    ? "gltf-name-default"
                                    : undefined
                                }
                              >
                                [{sceneIdx}] {sceneName}
                                {defaultSceneIndex === sceneIdx
                                  ? " · default"
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : g.summary.counts.scenes > 0 ? (
                        <p className="scene-readout-empty">
                          Scenes present ({g.summary.counts.scenes})
                          {defaultSceneIndex != null
                            ? ` · default index ${defaultSceneIndex}`
                            : ""}{" "}
                          but unnamed.
                        </p>
                      ) : (
                        <p className="scene-readout-empty">
                          No scenes
                          {defaultSceneIndex != null
                            ? ` · default index ${defaultSceneIndex}`
                            : ""}
                          .
                        </p>
                      )}
                      {defaultSceneIndex != null ? (
                        <div className="gltf-name-group">
                          <p
                            className="gltf-name-heading"
                            id={`gltf-default-roots-heading-${g.id}`}
                          >
                            Default scene roots (index {defaultSceneIndex})
                            {defaultSceneName
                              ? ` · “${defaultSceneName}”`
                              : ""}{" "}
                            · {topLevelNodeCount} top-level node
                            {topLevelNodeCount === 1 ? "" : "s"} ·{" "}
                            {directMeshCount} direct mesh
                            {directMeshCount === 1 ? "" : "es"}
                          </p>
                          {topLevelNodeNames.length > 0 ? (
                            <ul
                              className="gltf-name-list"
                              id={`gltf-default-root-nodes-${g.id}`}
                            >
                              {topLevelNodeNames.map((nodeName, idx) => (
                                <li
                                  key={`droot-${g.id}-${idx}-${nodeName}`}
                                  className="gltf-name-default"
                                >
                                  {nodeName}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="scene-readout-empty">
                              Default scene has no top-level nodes.
                            </p>
                          )}
                          {directMeshNames.length > 0 ? (
                            <ul
                              className="gltf-name-list"
                              id={`gltf-default-root-meshes-${g.id}`}
                            >
                              {directMeshNames.map((meshName, idx) => (
                                <li
                                  key={`dmesh-${g.id}-${idx}-${meshName}`}
                                >
                                  mesh: {meshName}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ) : (
                        <p className="scene-readout-empty">
                          No default scene index — document node count{" "}
                          {g.summary.counts.nodes}, mesh count{" "}
                          {g.summary.counts.meshes}.
                        </p>
                      )}
                      {g.summary.meshNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Meshes ({g.summary.counts.meshes})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-mesh-names-${g.id}`}
                          >
                            {g.summary.meshNames.map((meshName) => (
                              <li key={`mesh-${g.id}-${meshName}`}>
                                {meshName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="scene-readout-empty">No mesh names.</p>
                      )}
                      {g.summary.nodeNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Nodes ({g.summary.counts.nodes})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-node-names-${g.id}`}
                          >
                            {g.summary.nodeNames.map((nodeName) => (
                              <li key={`node-${g.id}-${nodeName}`}>
                                {nodeName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="scene-readout-empty">No node names.</p>
                      )}
                      {materialNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Materials ({g.summary.counts.materials})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-material-names-${g.id}`}
                          >
                            {materialNames.map((matName) => (
                              <li key={`mat-${g.id}-${matName}`}>{matName}</li>
                            ))}
                          </ul>
                        </div>
                      ) : g.summary.counts.materials > 0 ? (
                        <p className="scene-readout-empty">
                          Materials present ({g.summary.counts.materials}) but
                          unnamed.
                        </p>
                      ) : (
                        <p className="scene-readout-empty">No materials.</p>
                      )}
                      {animationNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Animations ({animationCount})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-animation-names-${g.id}`}
                          >
                            {animationNames.map((animName) => (
                              <li key={`anim-${g.id}-${animName}`}>
                                {animName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : animationCount > 0 ? (
                        <p className="scene-readout-empty">
                          Animations present ({animationCount}) but unnamed.
                        </p>
                      ) : (
                        <p className="scene-readout-empty">No animations.</p>
                      )}
                      {cameraNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Cameras ({cameraCount})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-camera-names-${g.id}`}
                          >
                            {cameraNames.map((camName) => (
                              <li key={`cam-${g.id}-${camName}`}>{camName}</li>
                            ))}
                          </ul>
                        </div>
                      ) : cameraCount > 0 ? (
                        <p className="scene-readout-empty">
                          Cameras present ({cameraCount}) but unnamed.
                        </p>
                      ) : (
                        <p className="scene-readout-empty">No cameras.</p>
                      )}
                      {textureNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Textures ({textureCount})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-texture-names-${g.id}`}
                          >
                            {textureNames.map((texName, texIdx) => (
                              <li key={`tex-${g.id}-${texIdx}-${texName}`}>
                                {texName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : textureCount > 0 ? (
                        <p className="scene-readout-empty">
                          Textures present ({textureCount}) but unnamed.
                        </p>
                      ) : (
                        <p className="scene-readout-empty">No textures.</p>
                      )}
                      {imageNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Images ({imageCount})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-image-names-${g.id}`}
                          >
                            {imageNames.map((imgName, imgIdx) => (
                              <li key={`img-${g.id}-${imgIdx}-${imgName}`}>
                                {imgName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : imageCount > 0 ? (
                        <p className="scene-readout-empty">
                          Images present ({imageCount}) but unnamed.
                        </p>
                      ) : (
                        <p className="scene-readout-empty">No images.</p>
                      )}
                      {skinNames.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            Skins ({skinCount})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-skin-names-${g.id}`}
                          >
                            {skinNames.map((skinName) => (
                              <li key={`skin-${g.id}-${skinName}`}>
                                {skinName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : skinCount > 0 ? (
                        <p className="scene-readout-empty">
                          Skins present ({skinCount}) but unnamed.
                        </p>
                      ) : (
                        <p className="scene-readout-empty">No skins.</p>
                      )}
                      {extensionsUsed.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            extensionsUsed ({extensionsUsed.length})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-extensions-used-${g.id}`}
                          >
                            {extensionsUsed.map((extName) => (
                              <li key={`extu-${g.id}-${extName}`}>
                                {extName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="scene-readout-empty">
                          No extensionsUsed.
                        </p>
                      )}
                      {extensionsRequired.length > 0 ? (
                        <div className="gltf-name-group">
                          <p className="gltf-name-heading">
                            extensionsRequired ({extensionsRequired.length})
                          </p>
                          <ul
                            className="gltf-name-list"
                            id={`gltf-extensions-required-${g.id}`}
                          >
                            {extensionsRequired.map((extName) => (
                              <li
                                key={`extr-${g.id}-${extName}`}
                                className="gltf-name-default"
                              >
                                {extName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="scene-readout-empty">
                          No extensionsRequired.
                        </p>
                      )}
                    </div>
                  );
                })}
              </section>
            ) : null}

            <section
              className="scene-readout"
              aria-label="Scene graph readout"
              id="scene-graph-readout"
            >
              <h3 className="scene-readout-title">Scene graph</h3>
              <p className="scene-readout-meta">
                Root <strong>{sceneSummary.rootName}</strong> ·{" "}
                {sceneSummary.nodeCount} nodes · rooms{" "}
                {sceneSummary.rooms.length}
              </p>
              {sceneSummary.rooms.length > 0 ? (
                <ul className="scene-room-list">
                  {sceneSummary.rooms.map((r) => (
                    <li key={r.id}>
                      <span className="kind">room</span> {r.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="scene-readout-empty">No rooms in graph yet.</p>
              )}
              <ul className="scene-kind-counts">
                {(
                  Object.entries(sceneSummary.byKind) as Array<
                    [string, number]
                  >
                ).map(([kind, n]) => (
                  <li key={kind}>
                    <span className="kind">{kind}</span> ×{n}
                  </li>
                ))}
              </ul>
              <ol className="scene-tree">
                {sceneSummary.tree.map((line) => (
                  <li
                    key={`${line.id}-${line.depth}`}
                    style={{ paddingLeft: `${line.depth * 0.85}rem` }}
                  >
                    <span className="kind">{line.kind}</span> {line.name}
                    {line.meshSource ? (
                      <span className="mesh-src">
                        {" "}
                        ← {line.meshSource.split(/[/\\]/).pop()}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
              <div className="decor-readout" id="decor-readout">
                <h4 className="scene-readout-title">Decor3D</h4>
                <p className="scene-readout-meta">
                  {decors.length} instance{decors.length === 1 ? "" : "s"}
                  {doc.frontDecorId != null
                    ? ` · front #${doc.frontDecorId}`
                    : ""}
                  {decorListFilter !== "all" ||
                  decorListRoomFilter !== "all" ||
                  decorListSearchNeedle
                    ? ` · showing ${filteredDecorsForList.length}`
                    : ""}
                </p>
                {decors.length > 0 ? (
                  <div className="decor-list-controls">
                    <label
                      className="decor-list-search"
                      htmlFor="decor-list-search"
                    >
                      <span className="decor-list-search-label">Search</span>
                      <input
                        id="decor-list-search"
                        type="search"
                        value={decorListSearch}
                        placeholder="Filter by name, code, finish, supplier, category, room, #id…"
                        autoComplete="off"
                        onChange={(e) => setDecorListSearch(e.target.value)}
                      />
                    </label>
                    <div
                      className="decor-list-filter"
                      id="decor-list-filter"
                      role="group"
                      aria-label="Décor list filter"
                    >
                      {DECOR_LIST_FILTERS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          id={`btn-decor-filter-${opt.id}`}
                          className={
                            decorListFilter === opt.id
                              ? "decor-filter-btn decor-filter-btn-active"
                              : "decor-filter-btn"
                          }
                          aria-pressed={decorListFilter === opt.id}
                          onClick={() => setDecorListFilter(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div
                      className="decor-list-filter decor-list-filter-room"
                      id="decor-list-filter-room"
                      role="group"
                      aria-label="Décor list by room"
                    >
                      <span className="decor-list-filter-label">By room</span>
                      {DECOR_LIST_ROOM_BASE_FILTERS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          id={`btn-decor-room-filter-${opt.id}`}
                          className={
                            decorListRoomFilter === opt.id
                              ? "decor-filter-btn decor-filter-btn-active"
                              : "decor-filter-btn"
                          }
                          aria-pressed={decorListRoomFilter === opt.id}
                          onClick={() => setDecorListRoomFilter(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                      {roomObjects.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          id={`btn-decor-room-filter-${r.id}`}
                          className={
                            decorListRoomFilter === r.id
                              ? "decor-filter-btn decor-filter-btn-active"
                              : "decor-filter-btn"
                          }
                          aria-pressed={decorListRoomFilter === r.id}
                          title={r.name}
                          onClick={() => setDecorListRoomFilter(r.id)}
                        >
                          {r.name}
                        </button>
                      ))}
                    </div>
                    <div className="decor-list-assign-row">
                      <label
                        className="decor-list-assign-room"
                        htmlFor="decor-assign-filtered-room"
                      >
                        <span className="decor-list-filter-label">
                          Assign filtered
                        </span>
                        <select
                          id="decor-assign-filtered-room"
                          value=""
                          disabled={filteredDecorsForList.length === 0}
                          onChange={(e) => {
                            const v = e.target.value;
                            e.target.value = "";
                            onAssignFilteredRoomSelect(v);
                          }}
                        >
                          <option value="">Assign filtered to room…</option>
                          <option value="__none__">— clear room —</option>
                          {roomObjects.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        id="btn-decor-clear-room-filtered"
                        className="decor-filter-btn"
                        disabled={filteredDecorsForList.length === 0}
                        onClick={clearRoomOnFilteredDecors}
                      >
                        Clear room on filtered
                      </button>
                    </div>
                  </div>
                ) : null}
                {decors.length === 0 ? (
                  <p className="scene-readout-empty">
                    No décor — use <strong>Add décor</strong>.
                  </p>
                ) : filteredDecorsForList.length === 0 ? (
                  <p className="scene-readout-empty" id="decor-list-filter-empty">
                    No décor matches
                    {decorListFilter !== "all"
                      ? ` filter “${decorListFilter}”`
                      : ""}
                    {decorListRoomFilter === "unassigned"
                      ? " room “Unassigned”"
                      : decorListRoomFilter !== "all"
                        ? ` room “${
                            roomObjects.find(
                              (r) => r.id === decorListRoomFilter,
                            )?.name ?? decorListRoomFilter
                          }”`
                        : ""}
                    {decorListSearchNeedle
                      ? ` search “${decorListSearch.trim()}”`
                      : ""}
                    .
                  </p>
                ) : (
                  <ul
                    className="decor-list"
                    id="canvas-decor-readout"
                    role="listbox"
                    aria-label="Décor instances"
                    tabIndex={0}
                    onKeyDown={onDecorListKeyDown}
                  >
                    {filteredDecorsForList.map((d) => {
                      const index = decors.findIndex((x) => x.id === d.id);
                      const filled = d.params.filter(
                        (s) => s.parameter != null,
                      ).length;
                      const geomUnset = d.geometry.every((g) => g === -1);
                      const isLast = index === decors.length - 1;
                      const isSelected = selectedDecor?.id === d.id;
                      const inFilterSelected =
                        selectedDecor != null &&
                        filteredDecorsForList.some(
                          (x) => x.id === selectedDecor.id,
                        );
                      const isTabStop =
                        isSelected ||
                        (!inFilterSelected &&
                          d.id === filteredDecorsForList[0]?.id);
                      const dropPlace =
                        decorDropHint?.id === d.id
                          ? decorDropHint.place
                          : null;
                      const isDragging = decorDragId === d.id;
                      return (
                        <li
                          key={d.id}
                          id={`decor-list-item-${d.id}`}
                          role="option"
                          aria-selected={isSelected}
                          tabIndex={isTabStop ? 0 : -1}
                          draggable={d.locked !== true && decors.length > 1}
                          title={
                            d.locked === true
                              ? "Locked — unlock to drag-reorder"
                              : decors.length > 1
                                ? "Drag to reorder, onto a room to assign, or Unassigned to clear"
                                : undefined
                          }
                          className={[
                            "decor-item",
                            isSelected ? "decor-item-selected" : "",
                            d.visible === false ? "decor-item-hidden" : "",
                            d.locked === true ? "decor-item-locked" : "",
                            isDragging ? "decor-item-dragging" : "",
                            dropPlace === "before"
                              ? "decor-item-drop-before"
                              : "",
                            dropPlace === "after"
                              ? "decor-item-drop-after"
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          data-visible={d.visible === false ? "false" : "true"}
                          data-locked={d.locked === true ? "true" : "false"}
                          onDragStart={(e) => onDecorItemDragStart(e, d)}
                          onDragEnd={onDecorItemDragEnd}
                          onDragOver={(e) => onDecorItemDragOver(e, d)}
                          onDragLeave={(e) => onDecorItemDragLeave(e, d)}
                          onDrop={(e) => onDecorItemDrop(e, d)}
                          onClick={() => {
                            selectDecorAsFront(d.id);
                            focusDecorListItem(d.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              selectDecorAsFront(d.id);
                              focusDecorListItem(d.id);
                              return;
                            }
                            onDecorListKeyDown(e);
                          }}
                        >
                          <span className="kind">decor</span> #{d.id}{" "}
                          <span className="decor-name">{d.name}</span>
                          {d.articleCode ||
                          d.finish ||
                          d.supplier ||
                          d.category ? (
                            <span className="mesh-src">
                              {" "}
                              ·{" "}
                              {[
                                d.articleCode,
                                d.category,
                                d.finish,
                                d.supplier,
                                d.listPrice != null &&
                                Number.isFinite(d.listPrice)
                                  ? `@${d.listPrice}`
                                  : "",
                                typeof d.quantity === "number" &&
                                Number.isFinite(d.quantity) &&
                                d.quantity !== 1
                                  ? `×${d.quantity}`
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" / ")}
                            </span>
                          ) : null}
                          {(() => {
                            const roomLabel = resolveDecorRoomName(
                              d.roomId ?? null,
                            );
                            return roomLabel ? (
                              <span className="decor-badge">
                                {" "}
                                room {roomLabel}
                              </span>
                            ) : null;
                          })()}
                          {isSelected ? (
                            <span className="decor-badge"> selected</span>
                          ) : null}
                          {d.visible === false ? (
                            <span className="decor-badge"> hidden</span>
                          ) : null}
                          {d.locked === true ? (
                            <span className="decor-badge"> locked</span>
                          ) : null}
                          {isLast && !isSelected ? (
                            <span className="decor-badge"> last</span>
                          ) : null}
                          <span className="mesh-src">
                            {" "}
                            · {filled}/{d.params.length} params
                            {geomUnset ? " · geom unset" : ""}
                            {d.flags ? ` · flags 0x${d.flags.toString(16)}` : ""}
                            {isSelected
                              ? (() => {
                                  const pos = d.grip.getPosition();
                                  const rot = d.grip.getRotation();
                                  const scale = d.grip.getScale();
                                  return ` · XYZ=${pos.x},${pos.y},${pos.z} · rot=${rot.x},${rot.y},${rot.z} · scale=${scale.x},${scale.y},${scale.z} · ox=${readDecorSlot(d, "offsetX")} oy=${readDecorSlot(d, "offsetY")} oz=${readDecorSlot(d, "offsetZ")} · t=${readDecorSlot(d, "thickness")} oh=${readDecorSlot(d, "overhangFront")} ob=${readDecorSlot(d, "overhangBack")}`;
                                })()
                              : ""}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {lastDecor ? (
                  <form
                    className="decor-editor"
                    id="decor-stub-editor"
                    aria-label={`Edit décor #${lastDecor.id}`}
                    onSubmit={(e) => e.preventDefault()}
                  >
                    <p className="scene-readout-meta">
                      Stub editor · selected{" "}
                      <strong>
                        #{lastDecor.id} {lastDecor.name}
                      </strong>
                      {lastDecor.locked ? " · locked" : ""}
                    </p>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-name"
                    >
                      <span>name</span>
                      <input
                        id="decor-field-name"
                        type="text"
                        value={lastDecor.name}
                        disabled={selectedDecorLocked}
                        onFocus={beginLastDecorNameEdit}
                        onChange={(e) => updateLastDecorName(e.target.value)}
                        onBlur={commitLastDecorName}
                      />
                    </label>
                    <label
                      className="decor-editor-field decor-editor-field-notes"
                      htmlFor="decor-field-notes"
                    >
                      <span>notes</span>
                      <textarea
                        id="decor-field-notes"
                        rows={3}
                        value={lastDecor.notes ?? ""}
                        disabled={selectedDecorLocked}
                        readOnly={selectedDecorLocked}
                        placeholder="Optional notes…"
                        onFocus={beginLastDecorNotesEdit}
                        onChange={(e) => updateLastDecorNotes(e.target.value)}
                        onBlur={commitLastDecorNotes}
                      />
                    </label>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-articleCode"
                    >
                      <span>articleCode</span>
                      <input
                        id="decor-field-articleCode"
                        type="text"
                        value={lastDecor.articleCode ?? ""}
                        disabled={selectedDecorLocked}
                        placeholder="Catalog article code…"
                        onFocus={() => beginDecorMetaEdit("articleCode")}
                        onChange={(e) =>
                          updateDecorMeta("articleCode", e.target.value)
                        }
                        onBlur={() => commitDecorMetaEdit("articleCode")}
                      />
                    </label>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-finish"
                    >
                      <span>finish</span>
                      <input
                        id="decor-field-finish"
                        type="text"
                        value={lastDecor.finish ?? ""}
                        disabled={selectedDecorLocked}
                        placeholder="Finish / material code…"
                        onFocus={() => beginDecorMetaEdit("finish")}
                        onChange={(e) =>
                          updateDecorMeta("finish", e.target.value)
                        }
                        onBlur={() => commitDecorMetaEdit("finish")}
                      />
                    </label>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-supplier"
                    >
                      <span>supplier</span>
                      <input
                        id="decor-field-supplier"
                        type="text"
                        value={lastDecor.supplier ?? ""}
                        disabled={selectedDecorLocked}
                        placeholder="Supplier…"
                        onFocus={() => beginDecorMetaEdit("supplier")}
                        onChange={(e) =>
                          updateDecorMeta("supplier", e.target.value)
                        }
                        onBlur={() => commitDecorMetaEdit("supplier")}
                      />
                    </label>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-category"
                    >
                      <span>category</span>
                      <input
                        id="decor-field-category"
                        type="text"
                        value={lastDecor.category ?? ""}
                        disabled={selectedDecorLocked}
                        placeholder="Category (e.g. Base, Wall)…"
                        onFocus={() => beginDecorMetaEdit("category")}
                        onChange={(e) =>
                          updateDecorMeta("category", e.target.value)
                        }
                        onBlur={() => commitDecorMetaEdit("category")}
                      />
                    </label>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-listPrice"
                    >
                      <span>listPrice</span>
                      <input
                        id="decor-field-listPrice"
                        type="number"
                        step="any"
                        value={
                          lastDecor.listPrice != null &&
                          Number.isFinite(lastDecor.listPrice)
                            ? lastDecor.listPrice
                            : ""
                        }
                        disabled={selectedDecorLocked}
                        placeholder="Catalog list price…"
                        onFocus={beginDecorListPriceEdit}
                        onChange={(e) =>
                          updateDecorListPrice(e.target.value)
                        }
                        onBlur={commitDecorListPriceEdit}
                      />
                    </label>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-quantity"
                    >
                      <span>quantity</span>
                      <input
                        id="decor-field-quantity"
                        type="number"
                        min={0.0001}
                        step="any"
                        value={
                          typeof lastDecor.quantity === "number" &&
                          Number.isFinite(lastDecor.quantity) &&
                          lastDecor.quantity > 0
                            ? lastDecor.quantity
                            : 1
                        }
                        disabled={selectedDecorLocked}
                        onFocus={beginDecorQuantityEdit}
                        onChange={(e) =>
                          updateDecorQuantity(e.target.value)
                        }
                        onBlur={commitDecorQuantityEdit}
                      />
                    </label>
                    <label
                      className="decor-editor-field"
                      htmlFor="decor-field-roomId"
                    >
                      <span>room</span>
                      <select
                        id="decor-field-roomId"
                        value={lastDecor.roomId ?? ""}
                        disabled={selectedDecorLocked}
                        onChange={(e) => updateDecorRoomId(e.target.value)}
                      >
                        <option value="">— none —</option>
                        {lastDecor.roomId &&
                        !roomObjects.some((r) => r.id === lastDecor.roomId) ? (
                          <option value={lastDecor.roomId}>
                            (missing room)
                          </option>
                        ) : null}
                        {roomObjects.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {DECOR_POSITION_AXES.map((axis) => {
                      const pos = lastDecor.grip.getPosition();
                      return (
                        <label
                          key={`pos-${axis}`}
                          className="decor-editor-field"
                          htmlFor={`decor-field-pos-${axis}`}
                        >
                          <span>{axis.toUpperCase()}</span>
                          <input
                            id={`decor-field-pos-${axis}`}
                            type="number"
                            step="any"
                            disabled={selectedDecorLocked}
                            value={pos[axis]}
                            onFocus={() => beginDecorPositionEdit(axis)}
                            onChange={(e) =>
                              updateDecorPosition(axis, e.target.value)
                            }
                            onBlur={() => commitDecorPositionEdit(axis)}
                          />
                        </label>
                      );
                    })}
                    {DECOR_POSITION_AXES.map((axis) => {
                      const rot = lastDecor.grip.getRotation();
                      return (
                        <label
                          key={`rot-${axis}`}
                          className="decor-editor-field"
                          htmlFor={`decor-field-rot-${axis}`}
                        >
                          <span>rot{axis.toUpperCase()}</span>
                          <input
                            id={`decor-field-rot-${axis}`}
                            type="number"
                            step="any"
                            disabled={selectedDecorLocked}
                            value={rot[axis]}
                            onFocus={() => beginDecorRotationEdit(axis)}
                            onChange={(e) =>
                              updateDecorRotation(axis, e.target.value)
                            }
                            onBlur={() => commitDecorRotationEdit(axis)}
                          />
                        </label>
                      );
                    })}
                    {DECOR_POSITION_AXES.map((axis) => {
                      const scale = lastDecor.grip.getScale();
                      return (
                        <label
                          key={`scale-${axis}`}
                          className="decor-editor-field"
                          htmlFor={`decor-field-scale-${axis}`}
                        >
                          <span>scale{axis.toUpperCase()}</span>
                          <input
                            id={`decor-field-scale-${axis}`}
                            type="number"
                            step="any"
                            disabled={selectedDecorLocked}
                            value={scale[axis]}
                            onFocus={() => beginDecorScaleEdit(axis)}
                            onChange={(e) =>
                              updateDecorScale(axis, e.target.value)
                            }
                            onBlur={() => commitDecorScaleEdit(axis)}
                          />
                        </label>
                      );
                    })}
                    {DECOR_EDITOR_SLOTS.map((name) => (
                      <label
                        key={name}
                        className="decor-editor-field"
                        htmlFor={`decor-field-${name}`}
                      >
                        <span>{name}</span>
                        <input
                          id={`decor-field-${name}`}
                          type="number"
                          step="any"
                          disabled={selectedDecorLocked}
                          value={readDecorSlot(lastDecor, name)}
                          onFocus={() => beginDecorParamEdit(name)}
                          onChange={(e) =>
                            updateLastDecorParam(name, e.target.value)
                          }
                          onBlur={() => commitDecorParamEdit(name)}
                        />
                      </label>
                    ))}
                    <div className="decor-editor-actions">
                      <button
                        type="button"
                        id="btn-reset-decor-defaults"
                        className="decor-reset-btn"
                        onClick={resetLastDecorDefaults}
                        disabled={selectedDecorLocked}
                      >
                        Reset defaults
                      </button>
                      <button
                        type="button"
                        id="btn-reset-decor-transform"
                        className="decor-reset-btn"
                        onClick={resetSelectedDecorTransform}
                        disabled={selectedDecorLocked}
                        title="Reset position, rotation, scale, and offsets (Ctrl+Z undoes)"
                      >
                        Reset transform
                      </button>
                      <button
                        type="button"
                        id="btn-move-decor-up-editor"
                        className="decor-reset-btn"
                        onClick={() => moveSelectedDecor(-1)}
                        disabled={
                          decors.length < 2 ||
                          selectedDecorIndex <= 0 ||
                          selectedDecorLocked
                        }
                        title="Move selected décor up in list (Ctrl+Z undoes)"
                      >
                        Move up
                      </button>
                      <button
                        type="button"
                        id="btn-move-decor-down-editor"
                        className="decor-reset-btn"
                        onClick={() => moveSelectedDecor(1)}
                        disabled={
                          decors.length < 2 ||
                          selectedDecorIndex < 0 ||
                          selectedDecorIndex >= decors.length - 1 ||
                          selectedDecorLocked
                        }
                        title="Move selected décor down in list (Ctrl+Z undoes)"
                      >
                        Move down
                      </button>
                      <button
                        type="button"
                        id="btn-toggle-decor-visibility-editor"
                        className="decor-reset-btn"
                        onClick={toggleSelectedDecorVisibility}
                        title="Hide or show selected décor (H · Ctrl+Z undoes)"
                      >
                        {lastDecor.visible === false ? "Show décor" : "Hide décor"}
                      </button>
                      <button
                        type="button"
                        id="btn-toggle-decor-lock-editor"
                        className="decor-reset-btn"
                        onClick={toggleSelectedDecorLock}
                        title="Lock or unlock selected décor (L · Ctrl+Z undoes)"
                      >
                        {lastDecor.locked ? "Unlock décor" : "Lock décor"}
                      </button>
                      <button
                        type="button"
                        id="btn-duplicate-decor-editor"
                        className="decor-reset-btn"
                        onClick={duplicateLastDecor}
                        title="Duplicate selected décor (Ctrl/Cmd+D); allowed when locked"
                      >
                        Duplicate décor
                      </button>
                      <button
                        type="button"
                        id="btn-delete-decor-editor"
                        className="decor-reset-btn"
                        onClick={deleteSelectedDecor}
                        disabled={selectedDecorLocked}
                        title="Delete selected/last décor (Ctrl+Z undoes)"
                      >
                        Delete décor
                      </button>
                    </div>
                  </form>
                ) : null}

              </div>
            </section>
          </div>
        </div>

        <div className="side-stack">
          <aside className="rooms-panel" aria-label="Rooms panel" id="rooms-panel">
            <header className="pricing-head">
              <h2>Rooms</h2>
              <p>
                Drop décor to assign · drag rooms to reorder · Unassigned clears
              </p>
              <p className="rooms-area-total" id="rooms-total-floor-area">
                Project floor area:{" "}
                <strong>{formatFloorAreaM2(roomsTotalFloorAreaM2)} m²</strong>
              </p>
            </header>
            <ul className="rooms-list" id="rooms-list" role="listbox" aria-label="Rooms">
              {(() => {
                const unassignedActive =
                  roomDropTargetId === ROOM_DROP_UNASSIGNED;
                const unassignedDecorCount = decorCountByRoomId.unassigned;
                return (
                  <li
                    key={ROOM_DROP_UNASSIGNED}
                    id="rooms-list-item-unassigned"
                    className={
                      unassignedActive
                        ? "rooms-list-item rooms-list-item-drop rooms-list-item-unassigned"
                        : "rooms-list-item rooms-list-item-unassigned"
                    }
                    onDragOver={(e) =>
                      onRoomDropTargetDragOver(e, ROOM_DROP_UNASSIGNED)
                    }
                    onDragLeave={(e) =>
                      onRoomDropTargetDragLeave(e, ROOM_DROP_UNASSIGNED)
                    }
                    onDrop={(e) => onRoomDropTargetDrop(e, null)}
                  >
                    <div
                      className={
                        unassignedActive
                          ? "rooms-item rooms-item-unassigned rooms-item-drop-active"
                          : "rooms-item rooms-item-unassigned"
                      }
                      role="option"
                      aria-selected={false}
                      title="Drop a décor row here to clear room assignment"
                    >
                      <span className="quote-code">
                        Unassigned
                        <span
                          className="decor-badge rooms-decor-count"
                          id="rooms-decor-count-unassigned"
                          title={`${unassignedDecorCount} décor with no roomId`}
                        >
                          {unassignedDecorCount} décor
                        </span>
                        {unassignedActive ? (
                          <span className="decor-badge"> clear room</span>
                        ) : null}
                      </span>
                      <span className="quote-math">
                        Drop décor to clear roomId
                      </span>
                    </div>
                  </li>
                );
              })()}
              {roomObjects.length === 0 ? (
                <li className="quote-empty">No rooms yet.</li>
              ) : (
                roomObjects.map((r) => {
                  const isSelected = selectedRoom?.id === r.id;
                  const isDecorDropTarget = roomDropTargetId === r.id;
                  const reorderPlace =
                    roomReorderHint?.id === r.id
                      ? roomReorderHint.place
                      : null;
                  const isRoomDragging = roomDragId === r.id;
                  const fp = parseRoomFootprintHint(r.supplierHint);
                  const areaM2 = floorAreaM2FromMm(fp.widthMm, fp.depthMm);
                  const decorCount = decorCountByRoomId.byRoom.get(r.id) ?? 0;
                  return (
                    <li
                      key={r.id}
                      id={`rooms-list-item-${r.id}`}
                      draggable={roomObjects.length > 1}
                      className={[
                        "rooms-list-item",
                        isDecorDropTarget ? "rooms-list-item-drop" : "",
                        isRoomDragging ? "rooms-list-item-dragging" : "",
                        reorderPlace === "before"
                          ? "rooms-list-item-drop-before"
                          : "",
                        reorderPlace === "after"
                          ? "rooms-list-item-drop-after"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      title={
                        roomObjects.length > 1
                          ? "Drag to reorder · drop décor to assign room"
                          : "Drop décor to assign room"
                      }
                      onDragStart={(e) => onRoomRowDragStart(e, r.id)}
                      onDragEnd={onRoomRowDragEnd}
                      onDragOver={(e) => onRoomRowDragOver(e, r.id)}
                      onDragLeave={(e) => onRoomRowDragLeave(e, r.id)}
                      onDrop={(e) => onRoomRowDrop(e, r.id)}
                    >
                      <button
                        type="button"
                        id={`btn-select-room-${r.id}`}
                        className={
                          isSelected
                            ? "rooms-item rooms-item-selected"
                            : "rooms-item"
                        }
                        role="option"
                        aria-selected={isSelected}
                        title="Drop a décor row here to assign room"
                        onClick={() => selectRoom(r.id)}
                      >
                        <span className="quote-code">
                          {r.name}
                          <span
                            className="decor-badge rooms-decor-count"
                            id={`rooms-decor-count-${r.id}`}
                            title={`${decorCount} décor with roomId → this room`}
                          >
                            {decorCount} décor
                          </span>
                          {isSelected ? (
                            <span className="decor-badge"> selected</span>
                          ) : null}
                          {isDecorDropTarget ? (
                            <span className="decor-badge"> drop décor</span>
                          ) : null}
                        </span>
                        <span className="quote-math">
                          {r.supplierHint ?? "—"} · {formatFloorAreaM2(areaM2)}{" "}
                          m²
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
            {selectedRoom && selectedRoomFootprint ? (
              <div
                className="rooms-edit"
                aria-label="Edit selected room"
                id="rooms-edit"
              >
                <p className="rooms-edit-label">
                  Edit selected ·{" "}
                  <span className="quote-code">{selectedRoom.name}</span>
                </p>
                <p
                  className="rooms-area-selected"
                  id="rooms-selected-floor-area"
                >
                  Floor area:{" "}
                  <strong>
                    {formatFloorAreaM2(selectedRoomFloorAreaM2 ?? 0)} m²
                  </strong>
                  <span className="rooms-area-hint">
                    {" "}
                    (width × depth)
                  </span>
                </p>
                <label className="rooms-field" htmlFor="input-room-edit-name">
                  <span className="chrome-status-key">Name</span>
                  <input
                    id="input-room-edit-name"
                    type="text"
                    value={selectedRoom.name}
                    onChange={(e) =>
                      patchSelectedRoom({ name: e.target.value })
                    }
                  />
                </label>
                <div className="rooms-footprint-row rooms-dims-row">
                  <label
                    className="rooms-field"
                    htmlFor="input-room-edit-width"
                  >
                    <span className="chrome-status-key">Width mm</span>
                    <input
                      id="input-room-edit-width"
                      type="number"
                      min={100}
                      step={10}
                      value={selectedRoomFootprint.widthMm}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (!Number.isFinite(n)) return;
                        patchSelectedRoom({ widthMm: n });
                      }}
                    />
                  </label>
                  <label
                    className="rooms-field"
                    htmlFor="input-room-edit-depth"
                  >
                    <span className="chrome-status-key">Depth mm</span>
                    <input
                      id="input-room-edit-depth"
                      type="number"
                      min={100}
                      step={10}
                      value={selectedRoomFootprint.depthMm}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (!Number.isFinite(n)) return;
                        patchSelectedRoom({ depthMm: n });
                      }}
                    />
                  </label>
                  <label
                    className="rooms-field"
                    htmlFor="input-room-edit-height"
                  >
                    <span className="chrome-status-key">Height mm</span>
                    <input
                      id="input-room-edit-height"
                      type="number"
                      min={100}
                      step={10}
                      value={selectedRoomFootprint.heightMm}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (!Number.isFinite(n)) return;
                        patchSelectedRoom({ heightMm: n });
                      }}
                      title="Ceiling height (Ctrl+Z undoes)"
                    />
                  </label>
                </div>
                <div className="rooms-edit-actions">
                  <button
                    type="button"
                    id="btn-duplicate-room-panel"
                    className="rooms-add-btn"
                    onClick={duplicateSelectedRoom}
                    title="Duplicate selected room (new id · Ctrl+Z undoes)"
                  >
                    Duplicate room
                  </button>
                  <button
                    type="button"
                    id="btn-delete-room-panel"
                    className="rooms-delete-btn"
                    onClick={deleteSelectedRoom}
                    title="Delete selected room (Ctrl+Z undoes)"
                  >
                    Delete selected room
                  </button>
                </div>
              </div>
            ) : null}
            <div className="rooms-draft" aria-label="Add empty room">
              <label className="rooms-field" htmlFor="input-room-name">
                <span className="chrome-status-key">Name</span>
                <input
                  id="input-room-name"
                  type="text"
                  placeholder={`Room ${roomObjects.length + 1}`}
                  value={roomDraftName}
                  onChange={(e) => setRoomDraftName(e.target.value)}
                />
              </label>
              <div className="rooms-footprint-row rooms-dims-row">
                <label className="rooms-field" htmlFor="input-room-width">
                  <span className="chrome-status-key">Width mm</span>
                  <input
                    id="input-room-width"
                    type="number"
                    min={100}
                    step={10}
                    value={roomDraftWidthMm}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setRoomDraftWidthMm(Number.isFinite(n) ? n : 3600);
                    }}
                  />
                </label>
                <label className="rooms-field" htmlFor="input-room-depth">
                  <span className="chrome-status-key">Depth mm</span>
                  <input
                    id="input-room-depth"
                    type="number"
                    min={100}
                    step={10}
                    value={roomDraftDepthMm}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setRoomDraftDepthMm(Number.isFinite(n) ? n : 2400);
                    }}
                  />
                </label>
                <label className="rooms-field" htmlFor="input-room-height">
                  <span className="chrome-status-key">Height mm</span>
                  <input
                    id="input-room-height"
                    type="number"
                    min={100}
                    step={10}
                    value={roomDraftHeightMm}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setRoomDraftHeightMm(
                        Number.isFinite(n) ? n : DEFAULT_ROOM_HEIGHT_MM,
                      );
                    }}
                  />
                </label>
              </div>
              <button
                type="button"
                id="btn-add-room-panel"
                className="rooms-add-btn"
                onClick={addRoomFromPanel}
              >
                Add empty room
              </button>
            </div>
          </aside>

          <aside
            className={
              catalogJsonDragActive
                ? "catalog-panel catalog-panel-drop"
                : "catalog-panel"
            }
            aria-label="Catalog panel — drop .json to load (merge or replace)"
            onDragEnter={onCatalogPanelDragEnter}
            onDragOver={onCatalogPanelDragOver}
            onDragLeave={onCatalogPanelDragLeave}
            onDrop={onCatalogPanelDrop}
          >
            <header className="pricing-head">
              <h2>Catalog</h2>
              <p>
                {catalogJsonDragActive
                  ? "Drop catalog .json to load (merge or replace)…"
                  : "In-memory articles · search & seed · drop .json"}
                {productAccess ? (
                  <>
                    {" · "}
                    <span
                      className={
                        catalogSource === "custom"
                          ? "catalog-source catalog-source--custom"
                          : "catalog-source catalog-source--stub"
                      }
                      id="catalog-source-indicator"
                      title={
                        catalogSource === "custom"
                          ? "Loaded or restored custom catalog"
                          : "Built-in demo stub catalog"
                      }
                    >
                      {catalogSource === "custom" ? "Custom" : "Stub"}
                    </span>
                    {" · "}
                    <span
                      className="catalog-result-count"
                      id="catalog-result-count"
                    >
                      {filteredCatalog.length} of {catalogArticles.length}
                    </span>
                    {filteredCatalogPriceSum != null ? (
                      <>
                        {" · "}
                        <span
                          className="catalog-filtered-price-sum"
                          id="catalog-filtered-price-sum"
                          title="Sum of list/unit prices on visible rows"
                        >
                          Σ {formatCatalogListPrice(filteredCatalogPriceSum)}
                        </span>
                      </>
                    ) : null}
                  </>
                ) : null}
              </p>
            </header>
            <label className="catalog-search" htmlFor="catalog-search-input">
              <span className="visually-hidden">Search catalog</span>
              <input
                id="catalog-search-input"
                type="search"
                placeholder="Search code, name, finish…"
                value={catalogQuery}
                disabled={!productAccess}
                onChange={(e) => setCatalogQuery(e.target.value)}
              />
            </label>
            <div className="catalog-filter-row">
              <label
                className="catalog-supplier-filter"
                htmlFor="catalog-supplier-select"
              >
                <span className="visually-hidden">Filter by supplier</span>
                <select
                  id="catalog-supplier-select"
                  value={catalogSupplierFilter}
                  disabled={!productAccess}
                  onChange={(e) => setCatalogSupplierFilter(e.target.value)}
                >
                  <option value="">All suppliers</option>
                  {catalogSupplierOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label
                className="catalog-kind-filter"
                htmlFor="catalog-kind-select"
              >
                <span className="visually-hidden">Filter by kind</span>
                <select
                  id="catalog-kind-select"
                  value={catalogKindFilter}
                  disabled={!productAccess}
                  onChange={(e) =>
                    setCatalogKindFilter(
                      (e.target.value || "") as CatalogArticleKind | "",
                    )
                  }
                >
                  <option value="">All kinds</option>
                  {catalogKindOptions.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
              <label
                className="catalog-category-filter"
                htmlFor="catalog-category-select"
              >
                <span className="visually-hidden">Filter by category</span>
                <select
                  id="catalog-category-select"
                  value={catalogCategoryFilter}
                  disabled={!productAccess}
                  onChange={(e) => setCatalogCategoryFilter(e.target.value)}
                >
                  <option value="">All categories</option>
                  {catalogCategoryOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="catalog-price-range" aria-label="Price range">
                <label htmlFor="catalog-min-price">
                  <span className="visually-hidden">Minimum price</span>
                  <input
                    id="catalog-min-price"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="1"
                    placeholder="Min €"
                    value={catalogMinPrice}
                    disabled={!productAccess}
                    onChange={(e) => setCatalogMinPrice(e.target.value)}
                  />
                </label>
                <span className="catalog-price-range-sep" aria-hidden="true">
                  –
                </span>
                <label htmlFor="catalog-max-price">
                  <span className="visually-hidden">Maximum price</span>
                  <input
                    id="catalog-max-price"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="1"
                    placeholder="Max €"
                    value={catalogMaxPrice}
                    disabled={!productAccess}
                    onChange={(e) => setCatalogMaxPrice(e.target.value)}
                  />
                </label>
              </div>
              <label
                className="catalog-only-priced"
                htmlFor="catalog-only-priced"
              >
                <input
                  id="catalog-only-priced"
                  type="checkbox"
                  checked={catalogOnlyPriced}
                  disabled={!productAccess}
                  onChange={(e) => setCatalogOnlyPriced(e.target.checked)}
                />
                <span>Only priced</span>
              </label>
              <label
                className="catalog-sort-field"
                htmlFor="catalog-sort-field"
              >
                <span className="visually-hidden">Sort field</span>
                <select
                  id="catalog-sort-field"
                  value={catalogSort.field}
                  disabled={!productAccess}
                  onChange={(e) =>
                    setCatalogSort((s) => ({
                      ...s,
                      field: e.target.value as CatalogSortField,
                    }))
                  }
                >
                  <option value="name">Sort by name</option>
                  <option value="price">Sort by price</option>
                </select>
              </label>
              <button
                type="button"
                className="catalog-sort-name"
                id="btn-catalog-sort-dir"
                disabled={!productAccess}
                aria-pressed={catalogSort.dir === "desc"}
                title={
                  catalogSort.field === "name"
                    ? catalogSort.dir === "asc"
                      ? "Sorted A→Z — click for Z→A"
                      : "Sorted Z→A — click for A→Z"
                    : catalogSort.dir === "asc"
                      ? "Sorted low→high — click for high→low"
                      : "Sorted high→low — click for low→high"
                }
                onClick={() =>
                  setCatalogSort((s) => ({
                    ...s,
                    dir: s.dir === "asc" ? "desc" : "asc",
                  }))
                }
              >
                {catalogSort.field === "name"
                  ? catalogSort.dir === "asc"
                    ? "A→Z"
                    : "Z→A"
                  : catalogSort.dir === "asc"
                    ? "Low→High"
                    : "High→Low"}
              </button>
              <button
                type="button"
                className={
                  catalogFiltersActive && filteredCatalog.length === 0
                    ? "catalog-clear-filters catalog-clear-filters--emphasis"
                    : "catalog-clear-filters"
                }
                id="btn-catalog-clear-filters"
                disabled={!productAccess || !catalogFiltersActive}
                onClick={clearCatalogFilters}
              >
                Clear filters
              </button>
            </div>
            <ul
              className="catalog-article-list"
              id="catalog-article-list"
              role="listbox"
              aria-label="Catalog articles"
            >
              {!productAccess ? (
                <li className="quote-empty">Catalog not ready.</li>
              ) : filteredCatalog.length === 0 ? (
                <li
                  className="quote-empty catalog-empty-state"
                  id="catalog-empty-state"
                >
                  {catalogArticles.length === 0 ? (
                    <>
                      <p className="catalog-empty-title">No articles yet</p>
                      <p className="catalog-empty-body">
                        Seed demo articles to populate the catalog.
                      </p>
                    </>
                  ) : catalogFiltersActive ? (
                    <>
                      <p className="catalog-empty-title">
                        No results for these filters
                      </p>
                      <p className="catalog-empty-body">
                        0 of {catalogArticles.length} articles match
                        {catalogQuery.trim()
                          ? ` “${catalogQuery.trim()}”`
                          : ""}
                        {catalogSupplierFilter ? " · supplier" : ""}
                        {catalogKindFilter ? ` · ${catalogKindFilter}` : ""}
                        {catalogCategoryFilter
                          ? ` · ${catalogCategoryFilter}`
                          : ""}
                        {catalogMinPriceNum != null || catalogMaxPriceNum != null
                          ? ` · €${catalogMinPriceNum ?? "…"}–${catalogMaxPriceNum ?? "…"}`
                          : ""}
                        {catalogOnlyPriced ? " · only priced" : ""}
                        .
                        Clear filters to show the full list.
                      </p>
                      <button
                        type="button"
                        className="catalog-clear-filters catalog-clear-filters--emphasis"
                        id="btn-catalog-clear-filters-empty"
                        onClick={clearCatalogFilters}
                      >
                        Clear filters
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="catalog-empty-title">No articles</p>
                      <p className="catalog-empty-body">
                        The catalog list is empty.
                      </p>
                    </>
                  )}
                </li>
              ) : (
                filteredCatalog.map((a) => (
                  <li
                    key={a.id}
                    className="catalog-article-row"
                    id={`catalog-row-${a.code}`}
                    tabIndex={0}
                    role="option"
                    draggable
                    aria-label={`${a.code} ${a.name}. Enter, double-click, or drag to Viewport to add to project`}
                    title="Enter, double-click, or drag onto Viewport to add to project"
                    onDragStart={(e) => onCatalogRowDragStart(e, a)}
                    onDoubleClick={() => addArticleToProject(a)}
                    onKeyDown={(e) => onCatalogRowKeyDown(e, a)}
                  >
                    <div className="quote-code">{a.code}</div>
                    <div className="quote-desc">{a.name}</div>
                    {(() => {
                      const listPrice = resolveArticleListPrice(a);
                      return listPrice != null ? (
                        <div
                          className="catalog-row-price"
                          id={`catalog-price-${a.code}`}
                        >
                          {formatCatalogListPrice(listPrice)}
                        </div>
                      ) : null;
                    })()}
                    <div className="quote-math">
                      {a.finishCodes?.length
                        ? a.finishCodes.join(", ")
                        : a.category ?? ""}
                    </div>
                    <div
                      className="catalog-row-actions"
                      onDoubleClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="catalog-add-quote"
                        id={`btn-catalog-place-${a.code}`}
                        onClick={() => placeArticleInDrawing(a)}
                      >
                        Place in drawing
                      </button>
                      <button
                        type="button"
                        className="catalog-add-quote"
                        id={`btn-catalog-project-${a.code}`}
                        onClick={() => addArticleToProject(a)}
                      >
                        Add to project
                      </button>
                      <button
                        type="button"
                        className="catalog-add-quote"
                        id={`btn-catalog-add-${a.code}`}
                        onClick={() => addArticleToQuote(a)}
                      >
                        Add to quote
                      </button>
                    </div>
                  </li>
                ))
              )}
            </ul>
            <div className="pricing-actions">
              <button
                type="button"
                id="btn-catalog-add-all-filtered"
                disabled={!productAccess || filteredCatalog.length === 0}
                onClick={addAllFilteredToProject}
                title={
                  filteredCatalog.length > ADD_ALL_FILTERED_CAP
                    ? `Adds first ${ADD_ALL_FILTERED_CAP} of ${filteredCatalog.length} (cap)`
                    : `Add ${filteredCatalog.length} filtered article(s) as décor`
                }
              >
                Add all filtered
                {filteredCatalog.length > 0
                  ? ` (${Math.min(filteredCatalog.length, ADD_ALL_FILTERED_CAP)})`
                  : ""}
              </button>
              <button
                type="button"
                id="btn-catalog-load-json"
                disabled={!productAccess}
                onClick={() => loadCatalogJsonRef.current?.click()}
                title="Load { articles: [{ code, name, … }] } — merge or replace"
              >
                Load catalog JSON…
              </button>
              <button
                type="button"
                id="btn-catalog-export-json"
                disabled={!productAccess || catalogArticles.length === 0}
                onClick={exportCatalogJson}
                title="Download current articles as catalog JSON"
              >
                Export catalog JSON…
              </button>
              <button
                type="button"
                id="btn-catalog-reset-stub"
                disabled={!productAccess}
                onClick={resetToStubCatalog}
                title="Replace all articles with built-in demo stub"
              >
                Reset to stub catalog
              </button>
              <button
                type="button"
                id="btn-catalog-seed-panel"
                disabled={!productAccess}
                onClick={seedDemoCatalog}
              >
                Seed demo articles
              </button>
            </div>
          </aside>

          <aside className="pricing-panel" aria-label="Pricing panel">
            <header className="pricing-head">
              <h2>Quote</h2>
              <p>Live from project décor · catalog prices</p>
            </header>

            <ul
              className="quote-lines"
              id="decor-quote-lines"
              aria-label="Décor quote lines"
            >
              {decorQuoteLines.length === 0 ? (
                <li className="quote-empty">
                  No décor yet — add from catalog or Add décor.
                </li>
              ) : (
                decorQuoteLines.map((line) => (
                  <li
                    key={line.id}
                    className={line.priced ? undefined : "quote-unpriced"}
                  >
                    <div className="quote-code">
                      {line.articleCode ?? `#${line.id}`}
                    </div>
                    <div className="quote-desc">{line.name}</div>
                    <div className="quote-math">
                      {line.priced && line.unitPrice != null
                        ? line.quantity !== 1
                          ? `${formatCatalogListPrice(line.unitPrice)} × ${line.quantity} = ${formatCatalogListPrice(line.lineTotal)}`
                          : formatCatalogListPrice(line.lineTotal)
                        : "—"}
                    </div>
                  </li>
                ))
              )}
            </ul>

            <div className="decor-rate-fields">
              <label className="decor-vat-field" htmlFor="input-decor-discount-pct">
                <span className="chrome-status-key">Discount %</span>
                <input
                  id="input-decor-discount-pct"
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={decorDiscountPct}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    persistPricingRates({
                      discountPct: Number.isFinite(n) ? n : 0,
                    });
                  }}
                />
              </label>
              <label className="decor-vat-field" htmlFor="input-decor-vat-pct">
                <span className="chrome-status-key">VAT %</span>
                <input
                  id="input-decor-vat-pct"
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={decorVatPct}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    persistPricingRates({
                      vatPct: Number.isFinite(n) ? n : 0,
                    });
                  }}
                />
              </label>
            </div>

            <dl className="quote-totals" id="decor-quote-totals">
              <div>
                <dt>Décor lines</dt>
                <dd>
                  {decorQuotePricedCount}/{decorQuoteLines.length} priced
                </dd>
              </div>
              <div>
                <dt>Subtotal</dt>
                <dd id="decor-quote-subtotal">
                  {formatCatalogListPrice(decorQuoteSubtotal)}
                </dd>
              </div>
              <div>
                <dt>Discount ({decorDiscountPct.toFixed(1)}%)</dt>
                <dd id="decor-quote-discount">
                  −{formatCatalogListPrice(decorDiscountAmount)}
                </dd>
              </div>
              <div>
                <dt>After discount</dt>
                <dd id="decor-quote-discounted-subtotal">
                  {formatCatalogListPrice(decorDiscountedSubtotal)}
                </dd>
              </div>
              <div>
                <dt>VAT ({decorVatPct.toFixed(1)}%)</dt>
                <dd id="decor-quote-vat">
                  {formatCatalogListPrice(decorVatAmount)}
                </dd>
              </div>
              <div className="quote-grand">
                <dt>Total incl. VAT</dt>
                <dd id="decor-quote-total-incl-vat">
                  {formatCatalogListPrice(decorTotalInclVat)}
                </dd>
              </div>
            </dl>

            <header className="pricing-head pricing-head-secondary">
              <h3>Manual offer</h3>
              <p>Extra lines · discount / VAT stub</p>
            </header>

            <ul className="quote-lines quote-lines-manual">
              {offer.lines.length === 0 ? (
                <li className="quote-empty">No manual lines.</li>
              ) : (
                offer.lines.map((line) => (
                  <li key={line.id}>
                    <div className="quote-code">{line.articleCode}</div>
                    <div className="quote-desc">
                      {line.description ?? line.articleCode}
                    </div>
                    <div className="quote-math">
                      {line.qty} × {line.unitPrice.toFixed(2)}
                      {line.discountPct ? ` (−${line.discountPct}%)` : ""}
                    </div>
                  </li>
                ))
              )}
            </ul>

            <dl className="quote-totals">
              <div>
                <dt>Offer subtotal</dt>
                <dd>{offer.subtotal.toFixed(2)}</dd>
              </div>
              <div>
                <dt>Discount</dt>
                <dd>{offer.totalDiscount.toFixed(2)}</dd>
              </div>
              <div>
                <dt>VAT</dt>
                <dd>{offer.vat.toFixed(2)}</dd>
              </div>
              <div className="quote-grand">
                <dt>Offer total</dt>
                <dd>{offer.grandTotal.toFixed(2)}</dd>
              </div>
            </dl>

            <div className="pricing-actions">
              <button
                type="button"
                id="btn-export-pricing-csv"
                onClick={exportPricingCsv}
                disabled={decorQuoteLines.length === 0}
              >
                Export pricing CSV
              </button>
              <button
                type="button"
                id="btn-add-quote-line"
                onClick={addWallUnitLine}
              >
                Add wall unit
              </button>
              <button
                type="button"
                id="btn-apply-discount"
                onClick={applyOfferDiscount}
              >
                Discount 25
              </button>
              <button
                type="button"
                id="btn-open-project"
                title="Ctrl/Cmd+O"
                onClick={() => openProjectRef.current?.click()}
              >
                Open project
              </button>
              <button
                type="button"
                id="btn-save-project"
                title="Ctrl/Cmd+S"
                onClick={() => void saveProjectStub()}
              >
                Save project
              </button>
            </div>
          </aside>
        </div>
      </main>

      <footer className="app-footer">
        <div
          className="chrome-statusbar"
          id="app-status-bar"
          aria-label="Project status"
        >
          <span className="chrome-status-item" id="status-project-label">
            {project ? (
              <>
                <span className="chrome-status-key">Project</span>{" "}
                <strong id="status-project-name">
                  {projectDisplayName}
                </strong>
                <span className="chrome-status-muted" id="status-project-file">
                  {" "}
                  · {makeProjectFileName(project.number)}
                </span>
                <span className="chrome-status-muted" id="status-project-id">
                  {" "}
                  · {project.id.slice(0, 8)}…
                </span>
              </>
            ) : (
              <>
                <span className="chrome-status-key">Project</span>{" "}
                <strong id="status-project-name">None</strong>
              </>
            )}
          </span>
          <span
            className={
              project?.dirty
                ? "chrome-status-item chrome-status-dirty"
                : "chrome-status-item chrome-status-clean"
            }
            id="status-project-dirty"
          >
            {project ? (project.dirty ? "Dirty" : "Clean") : "—"}
          </span>
          <span className="chrome-status-item" id="status-decor-count">
            <span className="chrome-status-key">Décor</span>{" "}
            <strong>{decors.length}</strong>
          </span>
        </div>
        <div className={`statusbar status-${status.tone}`}>{status.text}</div>
      </footer>

      {shortcutsOpen ? (
        <div
          className="shortcuts-backdrop"
          id="shortcuts-overlay"
          role="presentation"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="shortcuts-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="shortcuts-head">
              <h2 id="shortcuts-title">Keyboard shortcuts</h2>
              <button
                type="button"
                id="btn-shortcuts-close"
                className="shortcuts-close"
                aria-label="Close shortcuts"
                onClick={() => setShortcutsOpen(false)}
              >
                Esc
              </button>
            </header>
            <section className="shortcuts-section" aria-label="Global">
              <h3 className="shortcuts-section-title">Global</h3>
              <dl className="shortcuts-list">
                <div>
                  <dt>
                    <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>N</kbd>
                  </dt>
                  <dd>New empty project (confirm if dirty)</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>O</kbd>
                  </dt>
                  <dd>Open project…</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>S</kbd>
                  </dt>
                  <dd>Save project</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Z</kbd>
                  </dt>
                  <dd>Undo last add</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>D</kbd>
                  </dt>
                  <dd>Duplicate selected décor</dd>
                </div>
                <div>
                  <dt>
                    <kbd>H</kbd>
                  </dt>
                  <dd>Toggle hide/show selected décor</dd>
                </div>
                <div>
                  <dt>
                    <kbd>L</kbd>
                  </dt>
                  <dd>Toggle lock/unlock selected décor</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>/</kbd>
                  </dt>
                  <dd>Toggle this shortcuts help</dd>
                </div>
                <div>
                  <dt>
                    <kbd>/</kbd>
                  </dt>
                  <dd>Focus catalog search (when panel visible)</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Esc</kbd>
                  </dt>
                  <dd>Close shortcuts overlay</dd>
                </div>
              </dl>
            </section>

            <section
              className="shortcuts-section"
              aria-label="Décor list"
            >
              <h3 className="shortcuts-section-title">Décor list focus</h3>
              <dl className="shortcuts-list">
                <div>
                  <dt>
                    <kbd>↑</kbd> / <kbd>↓</kbd>
                  </dt>
                  <dd>Move selection in filtered décor list</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Drag</kbd>
                  </dt>
                  <dd>Reorder rows (same undo path as Move up/down)</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Drag → Rooms</kbd>
                  </dt>
                  <dd>
                    Drop on a room to assign, or Unassigned to clear roomId
                    (Ctrl+Z undoes)
                  </dd>
                </div>
                <div>
                  <dt>
                    <kbd>Delete</kbd> / <kbd>Backspace</kbd>
                  </dt>
                  <dd>Delete selected décor (Ctrl+Z restores)</dd>
                </div>
              </dl>
            </section>

            <section
              className="shortcuts-section"
              aria-label="Rooms list"
            >
              <h3 className="shortcuts-section-title">Rooms list</h3>
              <dl className="shortcuts-list">
                <div>
                  <dt>
                    <kbd>Drag</kbd>
                  </dt>
                  <dd>
                    Reorder room rows (before/after · Ctrl+Z undoes). Unassigned
                    is not reorderable.
                  </dd>
                </div>
              </dl>
            </section>

            <section
              className="shortcuts-section"
              aria-label="Catalog list"
            >
              <h3 className="shortcuts-section-title">Catalog list focus</h3>
              <dl className="shortcuts-list">
                <div>
                  <dt>
                    <kbd>Enter</kbd>
                  </dt>
                  <dd>Add focused article as project décor</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Drag</kbd>
                  </dt>
                  <dd>Drop onto Viewport → same Add to project path</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Drop .json</kbd>
                  </dt>
                  <dd>Onto Catalog panel → Load catalog JSON (merge/replace)</dd>
                </div>
                <div>
                  <dt>
                    <kbd>↑</kbd> / <kbd>↓</kbd>
                  </dt>
                  <dd>Move focus between catalog rows</dd>
                </div>
              </dl>
            </section>

            <section className="shortcuts-section" aria-label="File menu">
              <h3 className="shortcuts-section-title">File menu (no keys)</h3>
              <ul className="shortcuts-menu-notes">
                <li>Import project JSON…</li>
                <li>Export project JSON…</li>
                <li>Export pricing CSV…</li>
                <li>Rename project… (or click header chip)</li>
                <li>Import 3D… / Export glTF·GLB·IFC stubs</li>
              </ul>
            </section>

            <p className="shortcuts-foot">
              Global shortcuts are ignored while typing in inputs, textareas, or
              selects. List shortcuts apply when that list has focus.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
