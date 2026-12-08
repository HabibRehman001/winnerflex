import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import {
  APPLIANCE_FUELS,
  APPLIANCE_FUEL_LABELS,
  APPLIANCE_HINGES,
  APPLIANCE_HINGE_LABELS,
  DOOR_FRONT_TYPE_LABELS,
  HANDLE_POSITIONS,
  HANDLE_POSITION_LABELS,
  HANDLE_STYLES,
  HANDLE_STYLE_LABELS,
  defaultApplianceConfig,
  defaultArticleHandle,
  defaultDoorFront,
  doorFrontCatalogList,
  formatOptionCodesSuffix,
  isApplianceLikeForOptions,
  isCabinetLikeForOptions,
  optionCodesForObject,
} from "./articleOptions.js";
import {
  STYLE_LIBRARY_HONESTY,
  deleteCustomDoorFrontLibraryPreset,
  deleteCustomHandleLibraryPreset,
  listDoorFrontLibraryPresets,
  listHandleLibraryPresets,
  saveCustomDoorFrontLibraryPreset,
  saveCustomHandleLibraryPreset,
  type DoorFrontLibraryPreset,
  type HandleLibraryPreset,
} from "./styleLibrary.js";
import {
  CATALOG_COMPARE_HONESTY_NOTE,
  CATALOG_COMPARE_MAX,
  CATALOG_DOOR_FRONTS,
  CATALOG_FINISHES,
  CATALOG_HANDLE_STYLES,
  CATALOG_PURPOSES,
  CATALOG_SUPPLIER,
  CATALOG_UNIT_TYPES,
  CATALOG_WIDTHS,
  DEFAULT_SHARED_FAVORITES_NAME,
  FAVOURITES_HONESTY_NOTE,
  PRICE_BOOK_HONESTY_NOTE,
  applyCatalogFavouritesExport,
  buildCatalogFavouritesExport,
  catalogBrowserKindLabel,
  clearCatalogPriceBookOverride,
  coveringCatalogArticles,
  decorCatalogueArticles,
  downloadCatalogFavouritesJson,
  formatPriceBookAmount,
  listCatalogKindChipOptions,
  loadCatalogFavorites,
  loadCatalogPriceBook,
  loadSharedCatalogFavorites,
  parseCatalogFavouritesExport,
  saveCatalogFavorites,
  saveSharedCatalogFavorites,
  setCatalogPriceBookOverride,
  wallFeatureCatalogArticles,
  worktopCatalogArticles,
  type CatalogArticle,
  type CatalogCategory,
  type CatalogPriceBookDocument,
  type CatalogPriceFilterBasis,
  type CatalogPurpose,
  type CatalogUnitType,
} from "./catalogBrowserData.js";
import {
  associationChildDescription,
  associationSelectionValid,
  buildAssociatedProductLines,
  defaultAssociationSelection,
  getAssociationRule,
  hasAssociationRule,
  type AssociationSelection,
  type CatalogAssociationRule,
} from "./catalogAssociations.js";
import {
  clearCatalogCompare,
  countBrowserArticlesByCategory,
  ensureCatalogAccessStarted,
  getBrowserArticlePriceBookInfo,
  listBrowserArticles,
  listWorktopBrowserArticles,
  removeCatalogCompareCode,
  resolveBrowserArticle,
  searchBrowserArticles,
  setCatalogCompareOpen,
  setCatalogComparePersistLocal,
  setCatalogCompareWinner,
  toggleCatalogCompareCode,
  useCatalogAccess,
  useCatalogCompare,
} from "./catalogAccessStore.js";
import {
  buildCatalogCompareRows,
  currencySymbol,
  type CatalogCompareRow,
} from "./quoteModel.js";
import { useShellModulesStore } from "./shellModulesStore.js";
import {
  CATALOG_MACRO_HONESTY_NOTE,
  deleteMacro,
  getCatalogMacrosSnapshot,
  importMacrosJson,
  inferMacroScope,
  macroFromArticles,
  macroFromSceneObjects,
  macroItemCodesPreview,
  macrosToJson,
  renameMacro,
  resolveMacroArticles,
  subscribeCatalogMacros,
  upsertProjectMacro,
  upsertUserMacro,
  type CatalogMacro,
} from "./catalogMacros.js";
import { openArrayAlongWallDialog } from "./ArrayAlongWallDialog.js";
import { openBulkArticleReplaceDialog } from "./BulkArticleReplaceDialog.js";
import { openFalseWallDialog } from "./FalseWallDialog.js";
import { CloudServicesPanel } from "./CloudServicesPanel.js";
import { useCloudStore } from "./cloudStore.js";
import {
  denyUnlessFeature,
  useFeatureFlagsStore,
} from "./featureFlagsStore.js";
import {
  coveringTrimLabel,
  defaultTrimOffsetMm,
  isCoveringKind,
} from "./covering.js";
import {
  OPENING_FRAME_HONESTY,
  clearHeightFromLintelMm,
  isDoorOrWindow,
  openingLintelHeightMm,
  openingRevealMm,
  openingSillDepthMm,
} from "./openings.js";
import {
  isCabinetLikeForRun,
  isCornerCabinetLike,
} from "./cabinetRunTools.js";
import {
  DEFAULT_LIGHT_COLOR,
  DEFAULT_LIGHT_COLOR_TEMP_K,
  DEFAULT_LIGHT_INTENSITY,
  findLightFor,
  isHandleLedCandidate,
  isLightFixtureKind,
  isTallCabinetLike,
  isUnderShelfCandidate,
  kelvinToLightHex,
  lightAccessoryCodesForCabinet,
  lightFixtureLabel,
  resolveLightColor,
  type LightFixtureKind,
} from "./lighting.js";
import { exportBomCsv, rollupBom } from "./exportCad.js";
import {
  HARDWARE_FITTINGS_HONESTY,
  HARDWARE_FITTING_KIND_LABELS,
  HARDWARE_FITTING_KINDS,
  buildHardwareFittingLines,
  effectiveHardwareQtys,
  exportHardwareFittingsCsv,
  exportHardwareFittingsSheet,
  hasHardwareFittingsOverride,
  hardwareLinesForObject,
  heuristicHardwareQtys,
  mergeHardwareFittingsOverride,
  printHardwareFittingsSheet,
  rollupHardwareFittings,
  type HardwareFittingKind,
} from "./hardwareFittings.js";
import type {
  AssociatedProductLine,
  SceneObject,
  SceneObjectKind,
  Wall,
  WorktopSideboardEdge,
  WorktopWaterfallEdge,
} from "./sceneTypes.js";
import { WALL_FEATURE_KIND_LABELS } from "./sceneTypes.js";
import {
  MATERIAL_LIBRARY,
  listMaterialPresets,
  type MaterialApplyTarget,
  type MaterialPresetId,
} from "@studiocad/drawing";
import { useEditStore } from "./editStore.js";
import {
  createDefaultRoomFinishes,
  finishColor,
  isFloorTile,
  listWallAssignablePresets,
  materialLabel,
  tileSurfaceOf,
  wallFinish,
  wallHasFinishOverride,
  DEFAULT_TILE_BAND_HEIGHT_MM,
  DEFAULT_TILE_DEPTH_MM,
} from "./finishes.js";
import {
  addCatalogArticle,
  addEndFillersForSelection,
  addTileBandAboveSelectedWorktop,
  addWallEndFillerForSelection,
  addWorktopCutoutFromAppliance,
  addWorktopCutoutFromPreset,
  addWorktopSideboard,
  addWorktopWaterfall,
  alignSelectedCabinetsFlushFront,
  alignSelectedCabinetsToWallFace,
  alignSelectedCabinetsFaceAndFlushToWall,
  alignSelectedIslandRun,
  toggleWallFaceAlignRotate,
  useWallFaceAlignRotate,
  applyLFootprintToSelection,
  autoFillIslandRunGaps,
  addWorktopOnIslandSelection,
  applyMaterialToSelection,
  assignCoveringCodeToSelected,
  assignEdgeProfileToSelected,
  assignFinishToSelected,
  assignSplashPresetToSelected,
  assignWorktopCodeToSelected,
  autoAddSideboardsAlongRuns,
  autoCreateTileBandsAboveWorktops,
  autoFillRunGaps,
  beginObjectPropEdit,
  cancelObjectPropEdit,
  centerOnCatalogArticle,
  commitObjectPropEdit,
  distributeSelectedCabinetsEqualGaps,
  distributeSelectedIslandRun,
  duplicateSelected,
  insertFillerBetweenSelection,
  getSelectedInstallReferencePoint,
  getSelectedInstallSymbol,
  getSelectedPipeRun,
  assignWallFeatureCodeToSelected,
  getSelectedCeilingHeightZone,
  getSelectedTileArea,
  getSelectedWallFeature,
  patchObjectPropsLive,
  removeWallFeature,
  updateWallFeature,
  applyDoorFrontLibraryPreset,
  applyGlobalPlinthHeightInScene,
  applyHandleLibraryPreset,
  applyStyleLibraryToDrawingDefaults,
  getProjectPlinthHeightMm,
  resolveSceneAisleClearanceMm,
  setShopAisleClearanceMm,
  setProjectAisleClearanceMm,
  getShopAisleClearanceMm,
  getProjectAisleClearanceMm,
  getShopPlinthHeightMm,
  setProjectPlinthHeightMm,
  setShopPlinthHeightMm,
  patchSelectedApplianceConfig,
  patchSelectedHandle,
  placeCatalogMacro,
  selectObjectGroup,
  ungroupSelectedObjects,
  recomputeWorktopJoints,
  duplicateCeilingHeightZone,
  removeCeilingHeightZone,
  removeTileArea,
  removeWorktopCutout,
  removeWorktopSideboard,
  removeWorktopWaterfall,
  replaceSelectedWithCatalog,
  setPicklistQtyForCode,
  editSlopingCeilingDialog,
  getSlopingCeiling,
  setCeilingPitchMode,
  setRoomSurfaceFinish,
  setSelectedApplianceConfig,
  setSelectedDoorFront,
  setSelectedHandle,
  setSelectedId,
  setSelectedVeneer,
  setSlopingCeiling,
  clearAllWallFinishOverrides,
  setWallFinish,
  setWallFinishColor,
  setWallBoundary,
  convertSelectedToFalseWall,
  updateFalseWall,
  setWorktopJointStyle,
  setWorktopSideboardParams,
  setCabinetLightToggle,
  setWorktopWaterfallDropHeight,
  updateInstallReferencePoint,
  updateInstallSymbol,
  updateObjectProps,
  updatePipeRun,
  updateCeilingHeightZone,
  updateTileArea,
  useCadScene,
  runClashDetection,
  ignoreClash,
  clearIgnoredClashes,
  selectClashPair,
  fixClashByNudge,
  clashToastMessage,
  checkClashesAfterPlace,
  runDesignCheck,
  designCheckToastMessage,
  selectDesignFinding,
  fixDesignFinding,
  exportLastDesignCheckCsv,
} from "./sceneStore.js";
import { clearClashResults, useClashUi } from "./clash.js";
import {
  AISLE_CLEARANCE_MAX_MM,
  AISLE_CLEARANCE_MIN_MM,
  FURNITURE_CLEARANCE_HONESTY,
  supportsFurnitureClearanceBand,
} from "./furnitureClearance.js";
import {
  PLAN_SWING_ARCS_HONESTY,
  isSwingAppliance,
  isSwingCabinet,
  resolveCabinetSwingSide,
  resolveSwingDepthMm,
} from "./planSwingArcs.js";
import {
  clearDesignCheckResults,
  useDesignCheckUi,
} from "./designCheck.js";
import { HistoryListPanel } from "./HistoryListPanel.js";
import {
  CEILING_HEIGHT_ZONES_HONESTY,
  pitchRiseRunLabel,
} from "./slopingCeiling.js";
import {
  SIDEBOARD_EDGE_LABELS,
  WATERFALL_EDGE_LABELS,
  WORKTOP_CUTOUT_CATALOGUE,
  WORKTOP_CUTOUT_HONESTY,
  WORKTOP_EDGE_PROFILE_CATALOGUE,
  WORKTOP_SPLASH_CATALOGUE,
} from "./worktop.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { WorkflowSidebarGuide } from "./WorkflowPanels.js";
import { useWorkflow, type WorkflowStage } from "./workflow.js";

type SidebarTab =
  | "cursor"
  | "browser"
  | "materials"
  | "picklist"
  | "cloud";
type CatalogueTab = "kitchen" | "appliances";

const CATALOGUE_TABS: { id: CatalogueTab; label: string }[] = [
  { id: "kitchen", label: "Kitchen" },
  { id: "appliances", label: "Appliances" },
];

function categoriesForCatalogueTab(tab: CatalogueTab): CatalogCategory[] {
  if (tab === "appliances") return ["appliances"];
  return ["cabinets", "plumbing", "accessories", "decor"];
}

const CATEGORIES: {
  id: CatalogCategory;
  label: string;
  icon: string;
}[] = [
  { id: "cabinets", label: "Cabinets", icon: "cab" },
  { id: "appliances", label: "Appliances", icon: "app" },
  { id: "plumbing", label: "Plumbing", icon: "plumb" },
  { id: "accessories", label: "Accessories", icon: "acc" },
  { id: "decor", label: "Decor", icon: "decor" },
];

function CategoryIcon({ kind }: { kind: string }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (kind) {
    case "cab":
      return (
        <svg {...common}>
          <rect x="4" y="5" width="16" height="14" rx="1" />
          <path d="M12 5v14M4 12h16" />
        </svg>
      );
    case "app":
      return (
        <svg {...common}>
          <rect x="5" y="3" width="14" height="18" rx="1.5" />
          <circle cx="12" cy="12" r="3" />
          <path d="M9 6h6" />
        </svg>
      );
    case "plumb":
      return (
        <svg {...common}>
          <path d="M8 4v6a4 4 0 008 0V4" />
          <path d="M12 14v6M9 20h6" />
        </svg>
      );
    case "acc":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="10" rx="7" ry="4" />
          <path d="M5 10v4c0 2.2 3.1 4 7 4s7-1.8 7-4v-4" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M12 4c-2 3-5 5-5 8a5 5 0 0010 0c0-3-3-5-5-8z" />
          <path d="M12 17v3" />
        </svg>
      );
  }
}

function ArticleThumb({ article }: { article: CatalogArticle }) {
  const label = article.code.slice(0, 2);
  return (
    <div
      className="wf-card-thumb"
      style={{ background: article.color }}
      aria-hidden
    >
      <svg viewBox="0 0 64 64" className="wf-card-thumb-svg">
        <rect
          x="10"
          y="12"
          width="44"
          height="40"
          rx="2"
          fill="rgba(255,255,255,0.35)"
          stroke="rgba(0,0,0,0.25)"
          strokeWidth="1.2"
        />
        <text
          x="32"
          y="38"
          textAnchor="middle"
          fontSize="11"
          fill="rgba(0,0,0,0.55)"
          fontFamily="sans-serif"
        >
          {label}
        </text>
      </svg>
    </div>
  );
}

type PropDraft = {
  width: string;
  height: string;
  depth: string;
  rotYDeg: string;
  sku: string;
  name: string;
  z: string;
  trimOffsetMm: string;
};

function draftFromObject(obj: SceneObject): PropDraft {
  return {
    width: String(Math.round(obj.width)),
    height: String(Math.round(obj.height)),
    depth: String(Math.round(obj.depth)),
    rotYDeg: String(Math.round(obj.rotYDeg)),
    sku: obj.sku ?? "",
    name: obj.name,
    z: String(Math.round(obj.z)),
    trimOffsetMm: String(
      Math.round(obj.trimOffsetMm ?? defaultTrimOffsetMm(obj.kind)),
    ),
  };
}

function parsePositiveMm(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function parseMm(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

function parseRotation(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.round(n);
}

function ObjectPropertiesEditor({
  obj,
  walls,
}: {
  obj: SceneObject;
  walls: Wall[];
}) {
  const canRotateInPlan = useEditStore((state) => state.viewFocus === "plan");
  const [draft, setDraft] = useState<PropDraft>(() => draftFromObject(obj));
  const focusedField = useRef<keyof PropDraft | null>(null);

  useEffect(() => {
    setDraft(draftFromObject(obj));
    focusedField.current = null;
  }, [obj.id]);

  useEffect(() => {
    if (focusedField.current) return;
    setDraft(draftFromObject(obj));
  }, [obj]);

  const onFocus = (field: keyof PropDraft) => {
    focusedField.current = field;
    beginObjectPropEdit();
  };

  const onCommit = () => {
    focusedField.current = null;
    commitObjectPropEdit();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      focusedField.current = null;
      cancelObjectPropEdit();
      e.currentTarget.blur();
    }
  };

  const setNumField = (
    field: "width" | "height" | "depth" | "rotYDeg" | "z" | "trimOffsetMm",
    raw: string,
  ) => {
    setDraft((d) => ({ ...d, [field]: raw }));
    beginObjectPropEdit();
    let value: number | null = null;
    if (field === "rotYDeg") value = parseRotation(raw);
    else if (field === "z" || field === "trimOffsetMm") value = parseMm(raw);
    else value = parsePositiveMm(raw);
    if (value == null) return;
    patchObjectPropsLive(obj.id, { [field]: value });
  };

  const setTextField = (field: "sku" | "name", raw: string) => {
    setDraft((d) => ({ ...d, [field]: raw }));
    beginObjectPropEdit();
    patchObjectPropsLive(obj.id, { [field]: raw });
  };

  const onWallChange = (wallId: string) => {
    updateObjectProps(obj.id, {
      wallId: wallId === "" ? null : wallId,
    });
  };

  const covering = isCoveringKind(obj.kind);

  return (
    <div className="cad-props" id="object-props-editor">
      <div className="cad-props-name">{obj.name}</div>
      <p className="cad-muted cad-props-kind">{obj.kind}</p>

      <label className="cad-field">
        <span>Code</span>
        <input
          id="prop-code"
          value={draft.sku}
          onFocus={() => onFocus("sku")}
          onChange={(e) => setTextField("sku", e.target.value)}
          onBlur={onCommit}
          onKeyDown={onKeyDown}
        />
      </label>

      <label className="cad-field">
        <span>Label</span>
        <input
          id="prop-label"
          value={draft.name}
          onFocus={() => onFocus("name")}
          onChange={(e) => setTextField("name", e.target.value)}
          onBlur={onCommit}
          onKeyDown={onKeyDown}
        />
      </label>

      <div className="cad-props-dims" id="prop-dims-row">
        <label className="cad-field">
          <span>Width mm</span>
          <input
            id="prop-width"
            type="number"
            min={1}
            step={1}
            value={draft.width}
            onFocus={() => onFocus("width")}
            onChange={(e) => setNumField("width", e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="cad-field">
          <span>Depth mm</span>
          <input
            id="prop-depth"
            type="number"
            min={1}
            step={1}
            value={draft.depth}
            onFocus={() => onFocus("depth")}
            onChange={(e) => setNumField("depth", e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="cad-field">
          <span>Height mm</span>
          <input
            id="prop-height"
            type="number"
            min={1}
            step={1}
            value={draft.height}
            onFocus={() => onFocus("height")}
            onChange={(e) => setNumField("height", e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
      </div>

      {covering ? (
        <label className="cad-field">
          <span>{coveringTrimLabel(obj.kind)}</span>
          <input
            id="prop-trim-offset"
            type="number"
            min={0}
            step={1}
            value={draft.trimOffsetMm}
            onFocus={() => onFocus("trimOffsetMm")}
            onChange={(e) => setNumField("trimOffsetMm", e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
      ) : null}

      <div className="cad-props-dims" id="prop-pose-row">
        <label className="cad-field">
          <span>Rotation °</span>
          <input
            id="prop-rotation"
            disabled={!canRotateInPlan}
            title={canRotateInPlan ? undefined : "Focus the Plan view to rotate this object"}
            type="number"
            step={1}
            value={draft.rotYDeg}
            onFocus={() => onFocus("rotYDeg")}
            onChange={(e) => setNumField("rotYDeg", e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="cad-field">
          <span>{obj.kind === "window" ? "Sill height from floor (mm)" : "Height from floor (mm)"}</span>
          <input
            id="prop-z"
            type="number"
            min={0}
            step={1}
            value={draft.z}
            onFocus={() => onFocus("z")}
            onChange={(e) => setNumField("z", e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
      </div>

      <label className="cad-field">
        <span>Wall attachment</span>
        <select
          id="prop-wall"
          value={obj.wallId ?? ""}
          onChange={(e) => onWallChange(e.target.value)}
        >
          <option value="">None (freestanding)</option>
          {walls.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>

      {obj.kind === "door" ? (
        <label className="cad-field">
          <span>Door swing</span>
          <select
            id="prop-door-swing"
            value={obj.swing ?? "left"}
            onChange={(e) =>
              updateObjectProps(obj.id, {
                swing: e.target.value === "right" ? "right" : "left",
              })
            }
          >
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </label>
      ) : null}

      {isDoorOrWindow(obj.kind) ? <OpeningFramePanel obj={obj} /> : null}

      {obj.kind === "niche" ? (
        <p className="cad-muted cad-props-kind" id="prop-niche-hint">
          Niche depth is recess into the wall; set depth ≥ wall thickness for a
          through-passage.
        </p>
      ) : null}

      <dl className="cad-kv compact" id="prop-position-readout">
        <div>
          <dt>Pos X/Y</dt>
          <dd>
            {Math.round(obj.x)}, {Math.round(obj.y)}
          </dd>
        </div>
        <div>
          <dt>W×D×H</dt>
          <dd>
            {Math.round(obj.width)}×{Math.round(obj.depth)}×
            {Math.round(obj.height)}
          </dd>
        </div>
      </dl>

      {covering ? <CoveringAssignPanel obj={obj} /> : null}

      {obj.kind === "cabinet" ||
      obj.kind === "island" ||
      covering ? (
        <VeneerFinishPanel obj={obj} />
      ) : null}

      {isCabinetLikeForOptions(obj) ? (
        <>
          <CabinetRunToolsPanel obj={obj} />
          <HandleStylePanel obj={obj} />
          <DoorFrontPanel obj={obj} />
          <CabinetLightingPanel obj={obj} />
        </>
      ) : null}

      {isApplianceLikeForOptions(obj) ? (
        <ApplianceConfigPanel obj={obj} />
      ) : null}

      {supportsFurnitureClearanceBand(obj) ||
      isSwingCabinet(obj) ||
      isSwingAppliance(obj) ? (
        <SwingClearanceObjectPanel obj={obj} />
      ) : null}

      {obj.kind === "worktop" ? (
        <>
          <WorktopCatalogPanel worktop={obj} />
          <WorktopEdgeSplashPanel worktop={obj} />
          <WorktopSideboardPanel worktop={obj} />
          <WorktopWaterfallPanel worktop={obj} />
          <WorktopCutoutJointPanel worktop={obj} />
        </>
      ) : null}

      {isLightFixtureKind(obj.kind) ? <LightFixturePropsPanel obj={obj} /> : null}

      {isCabinetLikeForOptions(obj) ? (
        <HardwareFittingsObjectPanel obj={obj} />
      ) : null}

      <AssociatedProductsPanel obj={obj} />

      <div className="cad-props-actions">
        <button
          type="button"
          className="cad-props-dup"
          id="btn-duplicate-object"
          onClick={() => duplicateSelected()}
        >
          Duplicate
        </button>
        {isCabinetLikeForRun(obj) ? (
          <button
            type="button"
            className="cad-props-dup"
            id="btn-array-along-wall"
            onClick={() => openArrayAlongWallDialog()}
          >
            Array along wall…
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Door/window lintel · sill depth · reveal (Wave 11 · Lane 12).
 * Lintel is derived (sill + clear height); editing it keeps sill and adjusts height.
 */
function OpeningFramePanel({ obj }: { obj: SceneObject }) {
  const lintel = openingLintelHeightMm(obj);
  const sillDepth = openingSillDepthMm(obj);
  const reveal = openingRevealMm(obj);
  const [draft, setDraft] = useState({
    lintel: String(lintel),
    sillDepth: String(sillDepth),
    reveal: String(reveal),
  });
  const focused = useRef<"lintel" | "sillDepth" | "reveal" | null>(null);

  useEffect(() => {
    setDraft({
      lintel: String(openingLintelHeightMm(obj)),
      sillDepth: String(openingSillDepthMm(obj)),
      reveal: String(openingRevealMm(obj)),
    });
    focused.current = null;
  }, [obj.id]);

  useEffect(() => {
    if (focused.current) return;
    setDraft({
      lintel: String(openingLintelHeightMm(obj)),
      sillDepth: String(openingSillDepthMm(obj)),
      reveal: String(openingRevealMm(obj)),
    });
  }, [obj]);

  const onFocus = (field: "lintel" | "sillDepth" | "reveal") => {
    focused.current = field;
    beginObjectPropEdit();
  };

  const onCommit = () => {
    focused.current = null;
    commitObjectPropEdit();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      focused.current = null;
      cancelObjectPropEdit();
      e.currentTarget.blur();
    }
  };

  const setLintel = (raw: string) => {
    setDraft((d) => ({ ...d, lintel: raw }));
    beginObjectPropEdit();
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return;
    const height = clearHeightFromLintelMm(obj.z, n);
    patchObjectPropsLive(obj.id, { height });
  };

  const setSillDepth = (raw: string) => {
    setDraft((d) => ({ ...d, sillDepth: raw }));
    beginObjectPropEdit();
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return;
    patchObjectPropsLive(obj.id, { sillDepthMm: Math.round(n) });
  };

  const setReveal = (raw: string) => {
    setDraft((d) => ({ ...d, reveal: raw }));
    beginObjectPropEdit();
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return;
    patchObjectPropsLive(obj.id, { revealMm: Math.round(n) });
  };

  return (
    <div className="cad-covering-panel" id="opening-frame-panel">
      <div className="cad-covering-panel-title">Opening frame</div>
      <p className="cad-muted cad-covering-panel-hint" id="opening-frame-honesty">
        {OPENING_FRAME_HONESTY}
      </p>
      <div className="cad-props-dims" id="opening-frame-dims">
        <label className="cad-field">
          <span>Lintel height mm</span>
          <input
            id="prop-lintel-height"
            type="number"
            min={0}
            step={1}
            value={draft.lintel}
            onFocus={() => onFocus("lintel")}
            onChange={(e) => setLintel(e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="cad-field">
          <span>Sill depth mm</span>
          <input
            id="prop-sill-depth"
            type="number"
            min={0}
            step={1}
            value={draft.sillDepth}
            onFocus={() => onFocus("sillDepth")}
            onChange={(e) => setSillDepth(e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="cad-field">
          <span>Reveal mm</span>
          <input
            id="prop-opening-reveal"
            type="number"
            min={0}
            step={1}
            value={draft.reveal}
            onFocus={() => onFocus("reveal")}
            onChange={(e) => setReveal(e.target.value)}
            onBlur={onCommit}
            onKeyDown={onKeyDown}
          />
        </label>
      </div>
      <dl className="cad-kv compact" id="opening-frame-readout">
        <div>
          <dt>Clear H</dt>
          <dd>{Math.round(obj.height)} mm</dd>
        </div>
        <div>
          <dt>Sill H</dt>
          <dd>{Math.round(obj.z)} mm</dd>
        </div>
        <div>
          <dt>Lintel</dt>
          <dd>{lintel} mm</dd>
        </div>
      </dl>
    </div>
  );
}

function HardwareFittingsObjectPanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const heuristic = useMemo(() => heuristicHardwareQtys(obj), [obj]);
  const effective = useMemo(() => effectiveHardwareQtys(obj), [obj]);
  const lines = useMemo(() => hardwareLinesForObject(obj), [obj]);
  const overrides = obj.hardwareFittings;
  const hasOverride = hasHardwareFittingsOverride(overrides);

  const setKindQty = (kind: HardwareFittingKind, raw: string) => {
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 0) return;
    const next = mergeHardwareFittingsOverride(obj.hardwareFittings, {
      [kind]: n,
    });
    updateObjectProps(obj.id, { hardwareFittings: next });
  };

  const clearKind = (kind: HardwareFittingKind) => {
    const next = mergeHardwareFittingsOverride(obj.hardwareFittings, {
      [kind]: null,
    });
    updateObjectProps(obj.id, { hardwareFittings: next });
    showToast(`Reset ${HARDWARE_FITTING_KIND_LABELS[kind]} to heuristic`);
  };

  const clearAll = () => {
    updateObjectProps(obj.id, { hardwareFittings: undefined });
    showToast("Hardware overrides cleared");
  };

  return (
    <div className="cad-covering-panel" id="hardware-fittings-object-panel">
      <div className="cad-covering-panel-title">Hardware / fittings</div>
      <p className="cad-muted cad-covering-panel-hint" id="prop-hardware-honesty">
        {HARDWARE_FITTINGS_HONESTY} Edit counts to override heuristics; persists
        on this cabinet in .scproj. Not priced quote / materials BOM.
      </p>
      <div
        className="cad-props-dims"
        id="prop-hardware-overrides"
        data-testid="prop-hardware-override-grid"
      >
        {HARDWARE_FITTING_KINDS.map((kind) => {
          const isOverridden = overrides?.[kind] != null;
          return (
            <label
              key={kind}
              className="cad-field"
              id={`prop-hardware-field-${kind}`}
              htmlFor={`prop-hardware-qty-${kind}`}
            >
              <span>
                {HARDWARE_FITTING_KIND_LABELS[kind]}{" "}
                <span
                  className="cad-muted"
                  id={`prop-hardware-auto-${kind}`}
                >
                  (auto {heuristic[kind]})
                  {isOverridden ? " · override" : ""}
                </span>
              </span>
              <input
                type="number"
                min={0}
                step={1}
                className="wf-qty-input"
                id={`prop-hardware-qty-${kind}`}
                data-testid={`prop-hardware-qty-${kind}`}
                value={effective[kind]}
                aria-label={`${HARDWARE_FITTING_KIND_LABELS[kind]} quantity`}
                onFocus={() => beginObjectPropEdit()}
                onChange={(e) => {
                  beginObjectPropEdit();
                  const n = Number.parseInt(e.target.value, 10);
                  if (!Number.isFinite(n) || n < 0) return;
                  patchObjectPropsLive(obj.id, {
                    hardwareFittings: mergeHardwareFittingsOverride(
                      obj.hardwareFittings,
                      { [kind]: n },
                    ),
                  });
                }}
                onBlur={(e) => {
                  setKindQty(kind, e.target.value);
                  commitObjectPropEdit();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    (e.target as HTMLInputElement).blur();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    cancelObjectPropEdit();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
              {isOverridden ? (
                <button
                  type="button"
                  className="wf-footer-text"
                  id={`prop-hardware-reset-${kind}`}
                  data-testid={`prop-hardware-reset-${kind}`}
                  onClick={() => clearKind(kind)}
                >
                  Auto
                </button>
              ) : null}
            </label>
          );
        })}
      </div>
      {hasOverride ? (
        <button
          type="button"
          className="wf-footer-text"
          id="prop-hardware-reset-all"
          data-testid="prop-hardware-clear-overrides"
          onClick={clearAll}
        >
          Reset all to heuristic
        </button>
      ) : null}
      {lines.length === 0 ? (
        <p className="cad-muted" id="prop-hardware-empty">
          No accessory lines at current counts.
        </p>
      ) : (
        <ul className="wf-assoc-list" id="prop-hardware-list">
          {lines.map((l) => (
            <li
              key={`${l.kind}-${l.code}-${l.ruleId}`}
              className="wf-assoc-row"
              id={`prop-hardware-${l.kind}-${l.code}`}
            >
              <span>
                <strong>{l.code}</strong> ×{l.qty}{" "}
                <span className="cad-muted">
                  ({HARDWARE_FITTING_KIND_LABELS[l.kind]}
                  {l.ruleId.startsWith("local.override.")
                    ? " · override"
                    : ""}
                  )
                </span>
                {l.description ? ` — ${l.description}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AssociatedProductsPanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const lines = obj.associatedProducts ?? [];
  const rule = obj.sku ? getAssociationRule(obj.sku) : null;

  if (!lines.length && !rule) return null;

  const toggleOptional = (code: string, on: boolean) => {
    if (!rule) return;
    const current = new Map(
      (obj.associatedProducts ?? []).map((l) => [l.code, l]),
    );
    if (on) {
      const child = rule.children.find((c) => c.code === code);
      if (!child) return;
      current.set(code, {
        code: child.code,
        qty: child.qty,
        role: child.role,
        description: associationChildDescription(child),
      });
    } else {
      const existing = current.get(code);
      if (existing?.role === "mandatory") return;
      current.delete(code);
    }
    const next = [...current.values()];
    updateObjectProps(obj.id, {
      associatedProducts: next.length ? next : undefined,
    });
    showToast(
      on ? `Added associated ${code}` : `Removed associated ${code}`,
    );
  };

  const applyRuleDefaults = () => {
    if (!rule) return;
    const linesNext = buildAssociatedProductLines(
      rule,
      defaultAssociationSelection(rule),
    );
    updateObjectProps(obj.id, { associatedProducts: linesNext });
    showToast(`Applied association defaults (${linesNext.length})`);
  };

  return (
    <div className="cad-covering-panel" id="assoc-products-panel">
      <div className="cad-covering-panel-title">Associated products</div>
      <p className="cad-muted cad-covering-panel-hint">
        Linked BOM lines on this article (local rules — not BTR).
      </p>
      {lines.length > 0 ? (
        <ul className="wf-assoc-list" id="prop-assoc-list">
          {lines.map((l) => (
            <li key={`${l.role}-${l.code}`} className="wf-assoc-row">
              <span>
                <strong>{l.code}</strong> ×{l.qty}{" "}
                <span className="cad-muted">({l.role})</span>
                {l.description ? ` — ${l.description}` : ""}
              </span>
              {l.role === "optional" ? (
                <button
                  type="button"
                  className="wf-icon-btn"
                  id={`prop-assoc-rm-${l.code}`}
                  title="Remove optional"
                  aria-label={`Remove ${l.code}`}
                  onClick={() => toggleOptional(l.code, false)}
                >
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="cad-muted" id="prop-assoc-empty">
          No associations accepted yet.
        </p>
      )}
      {rule ? (
        <div className="cad-props-actions" id="prop-assoc-actions">
          <button
            type="button"
            className="cad-props-dup"
            id="btn-assoc-apply-defaults"
            onClick={applyRuleDefaults}
          >
            Apply rule defaults
          </button>
          {rule.children
            .filter((c) => c.role === "optional")
            .map((c) => {
              const on = lines.some((l) => l.code === c.code);
              return (
                <label
                  key={c.code}
                  className="cad-field cad-field-check"
                  id={`prop-assoc-opt-${c.code}`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => toggleOptional(c.code, e.target.checked)}
                  />
                  <span>
                    {c.code} (optional ×{c.qty})
                  </span>
                </label>
              );
            })}
        </div>
      ) : null}
    </div>
  );
}

function CabinetRunToolsPanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const beginPlaceCorner = useEditStore((s) => s.beginPlaceCornerCabinet);
  const beginPlaceIsland = useEditStore((s) => s.beginPlaceIslandRun);
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const setIslandPlaceSpec = useEditStore((s) => s.setIslandPlaceSpec);
  const wallFaceRotate = useWallFaceAlignRotate();
  const corner = isCornerCabinetLike(obj);
  const freestanding =
    obj.kind === "island" || obj.wallId == null || Boolean(obj.islandRunId);

  return (
    <div className="cad-covering-panel" id="cabinet-run-tools-panel">
      <div className="cad-covering-panel-title">Fillers / run / corner</div>
      <p className="cad-muted cad-covering-panel-hint">
        Gap fillers, flush / face-wall align, equal gaps, L-corner, islands.
        Persist in scene / .scproj; fillers roll into BOM by SKU.
      </p>
      <div className="cad-props-dims" id="cabinet-run-tools-row">
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-filler-between"
          onClick={() => {
            const r = insertFillerBetweenSelection();
            showToast(
              r.added > 0
                ? "Inserted gap filler"
                : (r.reason ?? "Select two cabinets"),
            );
          }}
        >
          Gap filler…
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-filler-auto"
          onClick={() => {
            const { added } = autoFillRunGaps();
            showToast(
              added > 0
                ? `Auto-added ${added} filler${added === 1 ? "" : "s"}`
                : "No run gaps",
            );
          }}
        >
          Auto fillers
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-filler-end-left"
          onClick={() => {
            const r = addEndFillersForSelection("left");
            showToast(
              r.added > 0
                ? `Added ${r.added} end filler${r.added === 1 ? "" : "s"}`
                : "No end filler needed",
            );
          }}
        >
          End L
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-filler-wall-left"
          onClick={() => {
            const r = addWallEndFillerForSelection("left");
            showToast(
              r.added > 0
                ? `Added wall-end filler`
                : (r.reason ?? "No wall gap"),
            );
          }}
        >
          Wall L
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-align-flush"
          onClick={() => {
            const { moved } = alignSelectedCabinetsFlushFront();
            showToast(
              moved > 0
                ? `Aligned ${moved} flush`
                : "Select 2+ cabinets",
            );
          }}
        >
          Flush fronts
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-align-wall-face"
          onClick={() => {
            const { moved, reason } = alignSelectedCabinetsToWallFace();
            showToast(
              moved > 0
                ? wallFaceRotate
                  ? `Faced + flushed ${moved}`
                  : `Flushed ${moved} to wall`
                : (reason ?? "Select cabinet(s)"),
            );
          }}
        >
          Flush to wall
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-wall-face-rotate"
          aria-pressed={wallFaceRotate}
          onClick={() => {
            const on = toggleWallFaceAlignRotate();
            showToast(
              on
                ? "Face wall when flushing: on"
                : "Face wall when flushing: off",
            );
          }}
        >
          {wallFaceRotate ? "Face: on" : "Face: off"}
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-align-face-and-flush"
          onClick={() => {
            const { moved, reason } =
              alignSelectedCabinetsFaceAndFlushToWall();
            showToast(
              moved > 0
                ? `Faced + flushed ${moved}`
                : (reason ?? "Select cabinet(s)"),
            );
          }}
        >
          Face + flush
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-distribute"
          onClick={() => {
            const { moved } = distributeSelectedCabinetsEqualGaps();
            showToast(
              moved > 0
                ? `Distributed ${moved}`
                : "Select 3+ cabinets",
            );
          }}
        >
          Equal gaps
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-place-corner"
          onClick={() => {
            beginPlaceCorner();
            setViewFocus("plan");
            showToast("Click near a wall corner on Plan");
          }}
        >
          Place corner
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-run-apply-l"
          onClick={() => {
            const { updated } = applyLFootprintToSelection();
            showToast(
              updated > 0
                ? `Applied L footprint (${updated})`
                : "Select a cabinet first",
            );
          }}
        >
          {corner ? "Refresh L" : "Apply L"}
        </button>
      </div>
      <div className="cad-covering-panel-title" id="island-run-tools-title">
        Island / freestanding
      </div>
      <p className="cad-muted cad-covering-panel-hint">
        Place multi-unit island runs (shared islandRunId), align/distribute,
        gap fillers (no wall ends), auto worktop. Local helpers — not BTR.
      </p>
      <div className="cad-props-dims" id="island-run-tools-row">
        <button
          type="button"
          className="wf-footer-text"
          id="btn-island-place-run"
          onClick={() => {
            setIslandPlaceSpec({ solidIsland: false, unitCount: 3 });
            beginPlaceIsland({ solidIsland: false, unitCount: 3 });
            setViewFocus("plan");
            showToast("Click plan to place 3-unit island run");
          }}
        >
          Place run
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-island-place-solid"
          onClick={() => {
            setIslandPlaceSpec({ solidIsland: true });
            beginPlaceIsland({ solidIsland: true });
            setViewFocus("plan");
            showToast("Click plan to place solid island (IS1800)");
          }}
        >
          Place solid
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-island-align"
          disabled={!freestanding}
          onClick={() => {
            const { moved } = alignSelectedIslandRun();
            showToast(
              moved > 0
                ? `Aligned ${moved} island unit${moved === 1 ? "" : "s"}`
                : "Select 2+ island / freestanding units",
            );
          }}
        >
          Align
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-island-distribute"
          disabled={!freestanding}
          onClick={() => {
            const { moved } = distributeSelectedIslandRun();
            showToast(
              moved > 0
                ? `Distributed ${moved}`
                : "Select 3+ island units",
            );
          }}
        >
          Gaps
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-island-fillers"
          disabled={!freestanding}
          onClick={() => {
            const { added } = autoFillIslandRunGaps();
            showToast(
              added > 0
                ? `Added ${added} island filler${added === 1 ? "" : "s"}`
                : "No island gaps",
            );
          }}
        >
          Fillers
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-island-worktop"
          disabled={!freestanding}
          onClick={() => {
            const id = addWorktopOnIslandSelection();
            showToast(
              id ? "Added island worktop" : "No island units for worktop",
            );
          }}
        >
          Worktop
        </button>
      </div>
    </div>
  );
}

function CoveringAssignPanel({ obj }: { obj: SceneObject }) {
  const articles = useMemo(
    () => coveringCatalogArticles(obj.kind),
    [obj.kind],
  );
  const showToast = usePerspectiveStore((s) => s.showToast);

  return (
    <div className="cad-covering-panel" id="covering-assign-panel">
      <div className="cad-covering-panel-title">Covering catalogue</div>
      <p className="cad-muted cad-covering-panel-hint">
        Assign a covering SKU; dims and code update on the selected panel.
      </p>
      <label className="cad-field">
        <span>Catalogue model / code</span>
        <select
          id="prop-covering-code"
          value={obj.sku ?? ""}
          onChange={(e) => {
            const code = e.target.value;
            if (!code) return;
            const ok = assignCoveringCodeToSelected(code);
            showToast(
              ok
                ? `Assigned covering code ${code}`
                : "Could not assign covering code",
            );
          }}
        >
          <option value="">Select covering article…</option>
          {articles.map((a) => (
            <option key={a.code} value={a.code}>
              {a.code} — {a.description} ({a.width}×{a.depth}×{a.height})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function VeneerFinishPanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const isCabinet = obj.kind === "cabinet" || obj.kind === "island";
  const covering = isCoveringKind(obj.kind);

  return (
    <div className="cad-covering-panel" id="veneer-finish-panel">
      <div className="cad-covering-panel-title">
        {covering ? "Finish / material" : "Veneer / finish"}
      </div>
      <p className="cad-muted cad-covering-panel-hint">
        {covering
          ? "Tint the covering in live 3D from catalog finishes."
          : "Apply a catalog finish to the cabinet front (veneer flag)."}
      </p>
      {isCabinet ? (
        <label className="cad-radio-row" id="prop-veneer-flag">
          <input
            type="checkbox"
            checked={Boolean(obj.veneer)}
            onChange={(e) => {
              const ok = setSelectedVeneer(e.target.checked);
              if (ok) {
                showToast(
                  e.target.checked
                    ? "Cabinet front marked as veneered"
                    : "Veneer flag cleared",
                );
              }
            }}
          />
          <span>Veneer front</span>
        </label>
      ) : null}
      <div className="cad-finish-swatches" id="prop-finish-swatches" role="list">
        {CATALOG_FINISHES.map((f) => {
          const active = obj.finishId === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="listitem"
              id={`prop-finish-${f.id}`}
              className={
                active ? "cad-finish-swatch active" : "cad-finish-swatch"
              }
              title={`${f.id} — ${f.name}`}
              style={{ background: f.color }}
              aria-pressed={active}
              onClick={() => {
                const ok = assignFinishToSelected(f.id, {
                  veneer: isCabinet ? true : undefined,
                });
                showToast(
                  ok
                    ? `Applied finish ${f.id} (${f.name})`
                    : "Finish already applied",
                );
              }}
            >
              <span className="cad-finish-swatch-code">{f.id}</span>
            </button>
          );
        })}
      </div>
      {obj.finishId || obj.color ? (
        <dl className="cad-kv compact" id="prop-finish-readout">
          <div>
            <dt>Finish</dt>
            <dd>{obj.finishId ?? "—"}</dd>
          </div>
          <div>
            <dt>Tint</dt>
            <dd>{obj.color ?? "—"}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}

function HandleStylePanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const [libTick, setLibTick] = useState(0);
  const handle = defaultArticleHandle(obj.handle ?? undefined);
  const codes = optionCodesForObject({ ...obj, handle });
  const library = useMemo(() => listHandleLibraryPresets(), [libTick]);

  return (
    <div className="cad-covering-panel" id="handle-style-panel">
      <div className="cad-covering-panel-title">Handle</div>
      <p className="cad-muted cad-covering-panel-hint">
        Style library + edge / offset. Live in elevation / perspective.{" "}
        {STYLE_LIBRARY_HONESTY}
      </p>
      <label className="cad-field">
        <span>Library preset</span>
        <select
          id="prop-handle-library"
          value={handle.presetId ?? ""}
          onChange={(e) => {
            const id = e.target.value;
            if (!id) return;
            const n = applyHandleLibraryPreset(id, "primary");
            showToast(
              n > 0
                ? `Handle library → ${library.find((p) => p.id === id)?.name ?? id}`
                : "Handle unchanged",
            );
          }}
        >
          <option value="">Custom / manual…</option>
          {library.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.code})
            </option>
          ))}
        </select>
      </label>
      <label className="cad-field">
        <span>Style</span>
        <select
          id="prop-handle-style"
          value={obj.handle ? handle.style : "none"}
          onChange={(e) => {
            const style = e.target.value as (typeof HANDLE_STYLES)[number];
            if (style === "none" && !obj.handle) {
              setSelectedHandle(defaultArticleHandle({ style: "none" }));
              showToast("Handle cleared (none)");
              return;
            }
            const ok = patchSelectedHandle({ style, presetId: undefined });
            showToast(
              ok
                ? `Handle → ${HANDLE_STYLE_LABELS[style]}`
                : "Handle unchanged",
            );
          }}
        >
          {CATALOG_HANDLE_STYLES.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </label>
      <label className="cad-field">
        <span>Position</span>
        <select
          id="prop-handle-position"
          value={handle.position}
          disabled={!obj.handle || handle.style === "none"}
          onChange={(e) => {
            const position = e.target.value as (typeof HANDLE_POSITIONS)[number];
            const ok = patchSelectedHandle({ position });
            showToast(
              ok
                ? `Handle position → ${HANDLE_POSITION_LABELS[position]}`
                : "Position unchanged",
            );
          }}
        >
          {HANDLE_POSITIONS.map((p) => (
            <option key={p} value={p}>
              {HANDLE_POSITION_LABELS[p]}
            </option>
          ))}
        </select>
      </label>
      <label className="cad-field">
        <span>Offset mm</span>
        <input
          id="prop-handle-offset"
          type="number"
          min={0}
          step={5}
          value={handle.offsetMm}
          disabled={!obj.handle || handle.style === "none"}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n)) return;
            patchSelectedHandle({
              offsetMm: Math.max(0, Math.round(n)),
            });
          }}
        />
      </label>
      <div className="cad-props-actions cad-worktop-panel-actions">
        <button
          type="button"
          className="cad-props-dup"
          id="btn-handle-default"
          onClick={() => {
            const n = applyHandleLibraryPreset("hdl-bar-160-chrome", "primary");
            showToast(n > 0 ? "Bar 160 chrome" : "Handle unchanged");
          }}
        >
          Default bar
        </button>
        <button
          type="button"
          className="cad-props-dup"
          id="btn-handle-save-custom"
          onClick={() => {
            if (!obj.handle || handle.style === "none") {
              showToast("Set a handle before saving");
              return;
            }
            const name = window.prompt("Custom handle preset name", "My handle");
            if (!name?.trim()) return;
            const saved = saveCustomHandleLibraryPreset({
              name: name.trim(),
              code: name.trim().replace(/\s+/g, "").slice(0, 10).toUpperCase() || "CUSTOM",
              style: handle.style,
              description: `Custom ${HANDLE_STYLE_LABELS[handle.style]}`,
              previewColor: handle.finishColor ?? "#8a9098",
              defaultPosition: handle.position,
              defaultOffsetMm: handle.offsetMm,
              lengthMm: handle.lengthMm,
              diameterMm: handle.diameterMm,
            });
            setLibTick((t) => t + 1);
            patchSelectedHandle({ presetId: saved.id });
            showToast(`Saved handle preset · ${saved.name}`);
          }}
        >
          Save custom
        </button>
        <button
          type="button"
          className="cad-props-dup"
          id="btn-handle-clear"
          onClick={() => {
            setSelectedHandle(null);
            showToast("Handle cleared");
          }}
        >
          Clear
        </button>
      </div>
      {codes.length > 0 ? (
        <p className="cad-muted" id="prop-handle-codes">
          Options: {codes.filter((c) => c.startsWith("HDL-")).join(", ") || "—"}
        </p>
      ) : null}
    </div>
  );
}

function DoorFrontPanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const [libTick, setLibTick] = useState(0);
  const front = obj.doorFront
    ? defaultDoorFront(obj.doorFront)
    : null;
  const fronts = doorFrontCatalogList();
  const library = useMemo(() => listDoorFrontLibraryPresets(), [libTick]);

  return (
    <div className="cad-covering-panel" id="door-front-panel">
      <div className="cad-covering-panel-title">Door / front</div>
      <p className="cad-muted cad-covering-panel-hint">
        Front library + material on this article. {STYLE_LIBRARY_HONESTY}
      </p>
      <label className="cad-field">
        <span>Library preset</span>
        <select
          id="prop-door-front-library"
          value={front?.presetId ?? ""}
          onChange={(e) => {
            const id = e.target.value;
            if (!id) return;
            const n = applyDoorFrontLibraryPreset(id, "primary");
            showToast(
              n > 0
                ? `Front library → ${library.find((p) => p.id === id)?.name ?? id}`
                : "Front unchanged",
            );
          }}
        >
          <option value="">Custom / manual…</option>
          {library.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.code})
            </option>
          ))}
        </select>
      </label>
      <label className="cad-field">
        <span>Front type</span>
        <select
          id="prop-door-front-type"
          value={front?.typeId ?? ""}
          onChange={(e) => {
            const typeId = e.target.value;
            if (!typeId) {
              setSelectedDoorFront(null);
              showToast("Door front cleared");
              return;
            }
            const preset = CATALOG_DOOR_FRONTS.find((f) => f.id === typeId);
            const ok = setSelectedDoorFront(
              defaultDoorFront({
                typeId: typeId as NonNullable<SceneObject["doorFront"]>["typeId"],
                finishId: front?.finishId ?? preset?.defaultFinishId,
                presetId: undefined,
              }),
            );
            showToast(
              ok
                ? `Front → ${preset?.name ?? typeId}`
                : "Front unchanged",
            );
          }}
        >
          <option value="">None</option>
          {fronts.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} — {f.description}
            </option>
          ))}
        </select>
      </label>
      <div className="cad-finish-swatches" id="prop-door-front-swatches" role="list">
        {CATALOG_FINISHES.map((f) => {
          const active = front?.finishId === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="listitem"
              id={`prop-door-front-finish-${f.id}`}
              className={
                active ? "cad-finish-swatch active" : "cad-finish-swatch"
              }
              title={`${f.id} — ${f.name}`}
              style={{ background: f.color }}
              aria-pressed={active}
              disabled={!front}
              onClick={() => {
                if (!front) return;
                const ok = setSelectedDoorFront({
                  ...front,
                  finishId: f.id,
                });
                showToast(
                  ok
                    ? `Front material → ${f.id}`
                    : "Front material unchanged",
                );
              }}
            >
              <span className="cad-finish-swatch-code">{f.id}</span>
            </button>
          );
        })}
      </div>
      <div className="cad-props-actions cad-worktop-panel-actions">
        <button
          type="button"
          className="cad-props-dup"
          id="btn-door-front-save-custom"
          disabled={!front}
          onClick={() => {
            if (!front) return;
            const name = window.prompt("Custom door-front preset name", "My front");
            if (!name?.trim()) return;
            const saved = saveCustomDoorFrontLibraryPreset({
              name: name.trim(),
              code: name.trim().replace(/\s+/g, "").slice(0, 10).toUpperCase() || "CUSTOM",
              typeId: front.typeId,
              description: DOOR_FRONT_TYPE_LABELS[front.typeId],
              previewColor:
                CATALOG_FINISHES.find((f) => f.id === front.finishId)?.color ??
                CATALOG_DOOR_FRONTS.find((f) => f.id === front.typeId)?.defaultColor ??
                "#d8dde3",
              finishId: front.finishId,
            });
            setLibTick((t) => t + 1);
            setSelectedDoorFront({ ...front, presetId: saved.id });
            showToast(`Saved front preset · ${saved.name}`);
          }}
        >
          Save custom
        </button>
      </div>
      {front ? (
        <dl className="cad-kv compact" id="prop-door-front-readout">
          <div>
            <dt>Type</dt>
            <dd>{front.typeId}</dd>
          </div>
          <div>
            <dt>Material</dt>
            <dd>{front.finishId ?? obj.finishId ?? "—"}</dd>
          </div>
          <div>
            <dt>Options</dt>
            <dd>{formatOptionCodesSuffix({ ...obj, doorFront: front }).replace(/^ · /, "") || "—"}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}

function StyleLibraryBrowserSection() {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const scene = useCadScene();
  const [libTick, setLibTick] = useState(0);
  const [pack, setPack] = useState<"handles" | "fronts">("handles");
  const handles = useMemo(() => listHandleLibraryPresets(), [libTick]);
  const fronts = useMemo(() => listDoorFrontLibraryPresets(), [libTick]);
  const selectedCabinets = (scene.selectedIds ?? [])
    .map((id) => scene.objects.find((o) => o.id === id))
    .filter((o): o is SceneObject => !!o && isCabinetLikeForOptions(o)).length;
  const allCabinets = scene.objects.filter(isCabinetLikeForOptions).length;

  const applyHandle = (
    preset: HandleLibraryPreset,
    scope: "selection" | "allCabinets",
  ) => {
    const n = applyHandleLibraryPreset(preset.id, scope);
    showToast(
      n > 0
        ? `Applied ${preset.name} to ${n} cabinet${n === 1 ? "" : "s"}`
        : scope === "selection"
          ? "Select cabinet(s) first"
          : "No cabinets to update",
    );
  };

  const applyFront = (
    preset: DoorFrontLibraryPreset,
    scope: "selection" | "allCabinets",
  ) => {
    const n = applyDoorFrontLibraryPreset(preset.id, scope);
    showToast(
      n > 0
        ? `Applied ${preset.name} to ${n} cabinet${n === 1 ? "" : "s"}`
        : scope === "selection"
          ? "Select cabinet(s) first"
          : "No cabinets to update",
    );
  };

  return (
    <section className="cad-panel" id="style-library-panel">
      <h3>Handle / front style library</h3>
      <p className="cad-muted" id="style-library-honesty">
        {STYLE_LIBRARY_HONESTY}
      </p>
      <div className="wf-attr-row" id="style-library-pack-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          id="style-lib-tab-handles"
          className={pack === "handles" ? "wf-attr-link active" : "wf-attr-link"}
          aria-selected={pack === "handles"}
          onClick={() => setPack("handles")}
        >
          Handles ({handles.length})
        </button>
        <button
          type="button"
          role="tab"
          id="style-lib-tab-fronts"
          className={pack === "fronts" ? "wf-attr-link active" : "wf-attr-link"}
          aria-selected={pack === "fronts"}
          onClick={() => setPack("fronts")}
        >
          Door fronts ({fronts.length})
        </button>
      </div>
      <p className="cad-muted">
        Selection: {selectedCabinets} · Cabinets in scene: {allCabinets}
      </p>
      <div className="cad-mat-grid" id="style-library-grid" role="list">
        {pack === "handles"
          ? handles.map((p) => (
              <div
                key={p.id}
                className="cad-mat-card"
                role="listitem"
                id={`style-handle-card-${p.id}`}
              >
                <button
                  type="button"
                  className="cad-mat-swatch"
                  style={{ background: p.previewColor }}
                  title={`${p.name} — apply to selection`}
                  id={`style-handle-apply-${p.id}`}
                  onClick={() => applyHandle(p, "selection")}
                />
                <div className="cad-mat-meta">
                  <div className="cad-mat-name">{p.name}</div>
                  <div className="cad-muted cad-mat-cat">
                    {p.code}
                    {p.lengthMm != null ? ` · ${p.lengthMm} mm` : ""}
                    {p.diameterMm != null ? ` · Ø${p.diameterMm}` : ""}
                    {p.builtin ? "" : " · custom"}
                  </div>
                  <div className="cad-mat-actions">
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`style-handle-sel-${p.id}`}
                      onClick={() => applyHandle(p, "selection")}
                    >
                      Selection
                    </button>
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`style-handle-all-${p.id}`}
                      onClick={() => applyHandle(p, "allCabinets")}
                    >
                      All cabs
                    </button>
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`style-handle-defaults-${p.id}`}
                      onClick={() => {
                        const ok = applyStyleLibraryToDrawingDefaults({
                          handlePresetId: p.id,
                        });
                        showToast(
                          ok
                            ? `Drawing default handle → ${p.name}`
                            : "Defaults unchanged",
                        );
                      }}
                    >
                      Defaults
                    </button>
                    {!p.builtin ? (
                      <button
                        type="button"
                        className="wf-footer-text"
                        id={`style-handle-del-${p.id}`}
                        onClick={() => {
                          if (deleteCustomHandleLibraryPreset(p.id)) {
                            setLibTick((t) => t + 1);
                            showToast(`Deleted ${p.name}`);
                          }
                        }}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))
          : fronts.map((p) => (
              <div
                key={p.id}
                className="cad-mat-card"
                role="listitem"
                id={`style-front-card-${p.id}`}
              >
                <button
                  type="button"
                  className="cad-mat-swatch"
                  style={{ background: p.previewColor }}
                  title={`${p.name} — apply to selection`}
                  id={`style-front-apply-${p.id}`}
                  onClick={() => applyFront(p, "selection")}
                />
                <div className="cad-mat-meta">
                  <div className="cad-mat-name">{p.name}</div>
                  <div className="cad-muted cad-mat-cat">
                    {p.code} · {DOOR_FRONT_TYPE_LABELS[p.typeId]}
                    {p.builtin ? "" : " · custom"}
                  </div>
                  <div className="cad-mat-actions">
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`style-front-sel-${p.id}`}
                      onClick={() => applyFront(p, "selection")}
                    >
                      Selection
                    </button>
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`style-front-all-${p.id}`}
                      onClick={() => applyFront(p, "allCabinets")}
                    >
                      All cabs
                    </button>
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`style-front-defaults-${p.id}`}
                      onClick={() => {
                        const ok = applyStyleLibraryToDrawingDefaults({
                          doorFrontPresetId: p.id,
                        });
                        showToast(
                          ok
                            ? `Drawing default front → ${p.name}`
                            : "Defaults unchanged",
                        );
                      }}
                    >
                      Defaults
                    </button>
                    {!p.builtin ? (
                      <button
                        type="button"
                        className="wf-footer-text"
                        id={`style-front-del-${p.id}`}
                        onClick={() => {
                          if (deleteCustomDoorFrontLibraryPreset(p.id)) {
                            setLibTick((t) => t + 1);
                            showToast(`Deleted ${p.name}`);
                          }
                        }}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
      </div>
    </section>
  );
}

function ApplianceConfigPanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const cfg = defaultApplianceConfig(obj, obj.applianceConfig);
  const codes = optionCodesForObject({ ...obj, applianceConfig: cfg });

  return (
    <div className="cad-covering-panel" id="appliance-config-panel">
      <div className="cad-covering-panel-title">Appliance configuration</div>
      <p className="cad-muted cad-covering-panel-hint">
        Niche dims, built-in vs freestanding, fuel and hinge.
      </p>
      <label className="cad-radio-row" id="prop-appliance-builtin">
        <input
          type="checkbox"
          checked={cfg.builtIn}
          onChange={(e) => {
            const ok = patchSelectedApplianceConfig({
              builtIn: e.target.checked,
              freestanding: !e.target.checked,
            });
            if (ok) {
              showToast(
                e.target.checked ? "Built-in appliance" : "Freestanding appliance",
              );
            }
          }}
        />
        <span>Built-in</span>
      </label>
      <label className="cad-radio-row" id="prop-appliance-freestanding">
        <input
          type="checkbox"
          checked={cfg.freestanding}
          onChange={(e) => {
            const ok = patchSelectedApplianceConfig({
              freestanding: e.target.checked,
              builtIn: !e.target.checked,
            });
            if (ok) {
              showToast(
                e.target.checked ? "Freestanding appliance" : "Built-in appliance",
              );
            }
          }}
        />
        <span>Freestanding</span>
      </label>
      <label className="cad-radio-row" id="prop-appliance-niche-fit">
        <input
          type="checkbox"
          checked={Boolean(cfg.nicheFit)}
          onChange={(e) => {
            patchSelectedApplianceConfig({ nicheFit: e.target.checked });
          }}
        />
        <span>Niche fit</span>
      </label>
      <label className="cad-field">
        <span>Fuel / type</span>
        <select
          id="prop-appliance-fuel"
          value={cfg.fuel ?? "electric"}
          onChange={(e) => {
            const fuel = e.target.value as (typeof APPLIANCE_FUELS)[number];
            const ok = patchSelectedApplianceConfig({ fuel });
            showToast(
              ok ? `Fuel → ${APPLIANCE_FUEL_LABELS[fuel]}` : "Fuel unchanged",
            );
          }}
        >
          {APPLIANCE_FUELS.map((f) => (
            <option key={f} value={f}>
              {APPLIANCE_FUEL_LABELS[f]}
            </option>
          ))}
        </select>
      </label>
      <label className="cad-field">
        <span>Door hinge</span>
        <select
          id="prop-appliance-hinge"
          value={cfg.hinge ?? "none"}
          onChange={(e) => {
            const hinge = e.target.value as (typeof APPLIANCE_HINGES)[number];
            const ok = patchSelectedApplianceConfig({ hinge });
            showToast(
              ok
                ? `Hinge → ${APPLIANCE_HINGE_LABELS[hinge]}`
                : "Hinge unchanged",
            );
          }}
        >
          {APPLIANCE_HINGES.map((h) => (
            <option key={h} value={h}>
              {APPLIANCE_HINGE_LABELS[h]}
            </option>
          ))}
        </select>
      </label>
      <label className="cad-field">
        <span>Swing depth (mm)</span>
        <input
          id="prop-appliance-swing-depth"
          type="number"
          min={1}
          max={3000}
          step={1}
          value={cfg.swingDepthMm ?? obj.width}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n) || n <= 0) return;
            patchSelectedApplianceConfig({ swingDepthMm: Math.round(n) });
          }}
        />
      </label>
      <div className="cad-props-dims" id="prop-appliance-niche-dims">
        <label className="cad-field">
          <span>Niche W</span>
          <input
            id="prop-niche-width"
            type="number"
            min={1}
            step={1}
            value={cfg.nicheWidthMm ?? obj.width}
            disabled={!cfg.nicheFit && !cfg.builtIn}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n) || n <= 0) return;
              patchSelectedApplianceConfig({ nicheWidthMm: Math.round(n) });
            }}
          />
        </label>
        <label className="cad-field">
          <span>Niche H</span>
          <input
            id="prop-niche-height"
            type="number"
            min={1}
            step={1}
            value={cfg.nicheHeightMm ?? obj.height}
            disabled={!cfg.nicheFit && !cfg.builtIn}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n) || n <= 0) return;
              patchSelectedApplianceConfig({ nicheHeightMm: Math.round(n) });
            }}
          />
        </label>
        <label className="cad-field">
          <span>Niche D</span>
          <input
            id="prop-niche-depth"
            type="number"
            min={1}
            step={1}
            value={cfg.nicheDepthMm ?? obj.depth}
            disabled={!cfg.nicheFit && !cfg.builtIn}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n) || n <= 0) return;
              patchSelectedApplianceConfig({ nicheDepthMm: Math.round(n) });
            }}
          />
        </label>
      </div>
      <div className="cad-props-actions cad-worktop-panel-actions">
        <button
          type="button"
          className="cad-props-dup"
          id="btn-appliance-from-dims"
          onClick={() => {
            setSelectedApplianceConfig(
              defaultApplianceConfig(obj, {
                ...cfg,
                nicheWidthMm: obj.width,
                nicheHeightMm: obj.height,
                nicheDepthMm: obj.depth,
                nicheFit: true,
              }),
            );
            showToast("Niche dims ← article W×H×D");
          }}
        >
          Niche = article
        </button>
        <button
          type="button"
          className="cad-props-dup"
          id="btn-appliance-clear"
          onClick={() => {
            setSelectedApplianceConfig(null);
            showToast("Appliance config cleared");
          }}
        >
          Clear
        </button>
      </div>
      {codes.length > 0 ? (
        <p className="cad-muted" id="prop-appliance-codes">
          Options: {codes.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

const WATERFALL_EDGES: WorktopWaterfallEdge[] = [
  "minX",
  "maxX",
  "minY",
  "maxY",
];

const SIDEBOARD_EDGES: WorktopSideboardEdge[] = [
  "minX",
  "maxX",
  "minY",
  "maxY",
];

function WorktopEdgeSplashPanel({ worktop }: { worktop: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const edgeId = worktop.edgeProfile?.presetId ?? "";
  const splashId = worktop.splash?.presetId ?? "none";

  return (
    <div className="cad-worktop-panel" id="worktop-edge-splash-panel">
      <div className="cad-worktop-panel-title">Edge profile / splash</div>
      <p className="cad-worktop-panel-hint cad-muted">
        Local catalogue presets (bullnose, bevel, upstand, tile splash). Codes
        roll into BOM / quote. Not a manufacturer CNC edge library.
      </p>
      <label className="cad-field">
        <span>Edge profile</span>
        <select
          id="prop-worktop-edge-profile"
          value={edgeId}
          onChange={(e) => {
            const id = e.target.value;
            const result = assignEdgeProfileToSelected(id);
            if (!result.ok) {
              showToast(result.reason);
              return;
            }
            const label =
              WORKTOP_EDGE_PROFILE_CATALOGUE.find((p) => p.id === id)?.label ??
              (id ? id : "cleared");
            showToast(
              id
                ? `Edge profile: ${label}`
                : "Edge profile cleared",
            );
          }}
        >
          <option value="">Select edge profile…</option>
          {WORKTOP_EDGE_PROFILE_CATALOGUE.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} ({p.code})
            </option>
          ))}
        </select>
      </label>
      {worktop.edgeProfile?.code ? (
        <p className="cad-muted" id="prop-worktop-edge-code">
          Edge BOM: {worktop.edgeProfile.code}
          {worktop.edgeProfile.detailMm
            ? ` · ${worktop.edgeProfile.detailMm} mm`
            : ""}
        </p>
      ) : null}
      <label className="cad-field">
        <span>Splash / upstand</span>
        <select
          id="prop-worktop-splash-preset"
          value={splashId}
          onChange={(e) => {
            const id = e.target.value || "none";
            const result = assignSplashPresetToSelected(id);
            if (!result.ok) {
              showToast(result.reason);
              return;
            }
            const label =
              WORKTOP_SPLASH_CATALOGUE.find((p) => p.id === id)?.label ?? id;
            showToast(
              id === "none"
                ? "Splash / upstand cleared"
                : `Splash: ${label}${
                    result.tileBandId ? " + tile band" : ""
                  }`,
            );
          }}
        >
          {WORKTOP_SPLASH_CATALOGUE.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
              {p.code ? ` (${p.code})` : ""}
            </option>
          ))}
        </select>
      </label>
      {worktop.splash?.code ? (
        <p className="cad-muted" id="prop-worktop-splash-code">
          Splash BOM: {worktop.splash.code} · {worktop.splash.mode} ·{" "}
          {Math.round(worktop.splash.heightMm)} mm
        </p>
      ) : null}
    </div>
  );
}

function WorktopCatalogPanel({ worktop }: { worktop: SceneObject }) {
  const catalogRev = useCatalogAccess((s) => s.revision);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const articles = useMemo(() => {
    const fromAccess = listWorktopBrowserArticles();
    return fromAccess.length > 0 ? fromAccess : worktopCatalogArticles();
  }, [catalogRev]);

  return (
    <div className="cad-worktop-panel" id="worktop-catalog-panel">
      <div className="cad-worktop-panel-title">Countertop code</div>
      <p className="cad-muted cad-worktop-panel-hint">
        Assign a catalogue worktop SKU; thickness and tint update from the
        article. Finish swatches below still apply live colour.
      </p>
      <label className="cad-field">
        <span>Catalogue model / code</span>
        <select
          id="prop-worktop-code"
          value={worktop.sku ?? ""}
          onChange={(e) => {
            const code = e.target.value;
            if (!code) return;
            const ok = assignWorktopCodeToSelected(code);
            showToast(
              ok
                ? `Assigned worktop code ${code}`
                : "Could not assign worktop code",
            );
          }}
        >
          <option value="">Select worktop article…</option>
          {articles.map((a) => (
            <option key={a.code} value={a.code}>
              {a.code} — {a.description} ({a.height} mm)
            </option>
          ))}
        </select>
      </label>
      <div className="cad-finish-swatches" id="prop-worktop-finish-swatches" role="list">
        {CATALOG_FINISHES.map((f) => {
          const active = worktop.finishId === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="listitem"
              id={`prop-worktop-finish-${f.id}`}
              className={
                active ? "cad-finish-swatch active" : "cad-finish-swatch"
              }
              title={`${f.id} — ${f.name}`}
              style={{ background: f.color }}
              aria-pressed={active}
              onClick={() => {
                const ok = assignFinishToSelected(f.id);
                showToast(
                  ok
                    ? `Applied finish ${f.id} (${f.name})`
                    : "Finish already applied",
                );
              }}
            >
              <span className="cad-finish-swatch-code">{f.id}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WorktopSideboardPanel({ worktop }: { worktop: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const sideboards = worktop.sideboards ?? [];

  return (
    <div className="cad-worktop-panel" id="worktop-sideboard-panel">
      <div className="cad-worktop-panel-title">Sideboard / dovetail</div>
      <p className="cad-muted cad-worktop-panel-hint">
        Short upstand returns with editable overhang and thickness. Mark
        dovetail on free ends; auto-fill wall-backed edges along runs.
      </p>
      <div className="cad-props-actions cad-worktop-panel-actions">
        {SIDEBOARD_EDGES.map((edge) => (
          <button
            key={edge}
            type="button"
            className="cad-props-dup"
            id={`btn-worktop-sideboard-${edge}`}
            onClick={() => {
              const result = addWorktopSideboard(worktop.id, edge);
              showToast(
                result.ok
                  ? `Sideboard on ${SIDEBOARD_EDGE_LABELS[edge]}`
                  : result.reason,
              );
            }}
          >
            {SIDEBOARD_EDGE_LABELS[edge]}
          </button>
        ))}
        <button
          type="button"
          className="cad-props-dup"
          id="btn-worktop-sideboard-dovetail-end"
          onClick={() => {
            const free = SIDEBOARD_EDGES.find(
              (e) =>
                !(worktop.sideboards ?? []).some((s) => s.edge === e) &&
                !(worktop.waterfalls ?? []).some((w) => w.edge === e),
            );
            if (!free) {
              showToast("No free edge for dovetail end");
              return;
            }
            const result = addWorktopSideboard(worktop.id, free, {
              dovetail: true,
            });
            showToast(
              result.ok
                ? `Dovetail end on ${SIDEBOARD_EDGE_LABELS[free]}`
                : result.reason,
            );
          }}
        >
          + Dovetail end
        </button>
        <button
          type="button"
          className="cad-props-dup"
          id="btn-worktop-auto-sideboards"
          onClick={() => {
            const { added } = autoAddSideboardsAlongRuns();
            showToast(
              added > 0
                ? `Added ${added} sideboard strip${added === 1 ? "" : "s"}`
                : "No new sideboard edges to add",
            );
          }}
        >
          Auto along runs
        </button>
      </div>
      {sideboards.length > 0 ? (
        <ul className="cad-worktop-sideboard-list" id="worktop-sideboard-list">
          {sideboards.map((s) => (
            <li key={s.id}>
              <span className="cad-worktop-waterfall-meta">
                {SIDEBOARD_EDGE_LABELS[s.edge]}
                {s.dovetail ? " · dovetail" : ""}
              </span>
              <label className="cad-worktop-waterfall-drop">
                <span>H</span>
                <input
                  id={`prop-sideboard-height-${s.id}`}
                  type="number"
                  min={20}
                  step={5}
                  value={Math.round(s.heightMm)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isFinite(n)) return;
                    setWorktopSideboardParams(worktop.id, s.id, {
                      heightMm: n,
                    });
                  }}
                />
                <span>mm</span>
              </label>
              <label className="cad-worktop-waterfall-drop">
                <span>Thk</span>
                <input
                  id={`prop-sideboard-thickness-${s.id}`}
                  type="number"
                  min={8}
                  step={1}
                  value={Math.round(s.thicknessMm ?? worktop.height)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isFinite(n)) return;
                    setWorktopSideboardParams(worktop.id, s.id, {
                      thicknessMm: n,
                    });
                  }}
                />
              </label>
              <label className="cad-worktop-waterfall-drop">
                <span>OH</span>
                <input
                  id={`prop-sideboard-overhang-${s.id}`}
                  type="number"
                  min={0}
                  step={5}
                  value={Math.round(s.overhangMm)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isFinite(n)) return;
                    setWorktopSideboardParams(worktop.id, s.id, {
                      overhangMm: n,
                    });
                  }}
                />
              </label>
              <label className="cad-radio-row" id={`prop-sideboard-dovetail-${s.id}`}>
                <input
                  type="checkbox"
                  checked={Boolean(s.dovetail)}
                  onChange={(e) =>
                    setWorktopSideboardParams(worktop.id, s.id, {
                      dovetail: e.target.checked,
                    })
                  }
                />
                <span>Dovetail</span>
              </label>
              {s.dovetail ? (
                <label className="cad-worktop-waterfall-drop">
                  <span>Overlap</span>
                  <input
                    id={`prop-sideboard-dovetail-overlap-${s.id}`}
                    type="number"
                    min={5}
                    step={5}
                    value={Math.round(s.dovetailOverlapMm ?? 25)}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (!Number.isFinite(n)) return;
                      setWorktopSideboardParams(worktop.id, s.id, {
                        dovetailOverlapMm: n,
                      });
                    }}
                  />
                </label>
              ) : null}
              <button
                type="button"
                className="cad-worktop-cutout-remove"
                id={`btn-remove-sideboard-${s.id}`}
                onClick={() => removeWorktopSideboard(worktop.id, s.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cad-muted">No sideboard returns yet.</p>
      )}
    </div>
  );
}

function WorktopWaterfallPanel({ worktop }: { worktop: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const waterfalls = worktop.waterfalls ?? [];

  return (
    <div className="cad-worktop-panel" id="worktop-waterfall-panel">
      <div className="cad-worktop-panel-title">Waterfall ends</div>
      <p className="cad-muted cad-worktop-panel-hint">
        Convert a plan edge into a linked vertical drop. Edit drop height to
        reach the floor or stop mid-panel.
      </p>
      <div className="cad-props-actions cad-worktop-panel-actions">
        {WATERFALL_EDGES.map((edge) => (
          <button
            key={edge}
            type="button"
            className="cad-props-dup"
            id={`btn-worktop-waterfall-${edge}`}
            onClick={() => {
              const result = addWorktopWaterfall(worktop.id, edge);
              showToast(
                result.ok
                  ? `Waterfall on ${WATERFALL_EDGE_LABELS[edge]}`
                  : result.reason,
              );
            }}
          >
            {WATERFALL_EDGE_LABELS[edge]}
          </button>
        ))}
      </div>
      {waterfalls.length > 0 ? (
        <ul className="cad-worktop-waterfall-list" id="worktop-waterfall-list">
          {waterfalls.map((w) => (
            <li key={w.id}>
              <span className="cad-worktop-waterfall-meta">
                {WATERFALL_EDGE_LABELS[w.edge]}
              </span>
              <label className="cad-worktop-waterfall-drop">
                <span>Drop</span>
                <input
                  id={`prop-waterfall-drop-${w.id}`}
                  type="number"
                  min={40}
                  step={10}
                  value={Math.round(w.dropHeightMm)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isFinite(n)) return;
                    setWorktopWaterfallDropHeight(worktop.id, w.id, n);
                  }}
                />
                <span>mm</span>
              </label>
              <button
                type="button"
                className="cad-worktop-cutout-remove"
                id={`btn-remove-waterfall-${w.id}`}
                onClick={() => removeWorktopWaterfall(worktop.id, w.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cad-muted">No waterfall ends yet.</p>
      )}
    </div>
  );
}


function CabinetLightingPanel({ obj }: { obj: SceneObject }) {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const handleLed = findLightFor(scene.objects, "handleLed", obj.id);
  const vitrine = findLightFor(scene.objects, "vitrineLight", obj.id);
  const underShelf = findLightFor(scene.objects, "underShelfLight", obj.id);
  const handleOn = Boolean(handleLed && handleLed.lightEnabled !== false);
  const vitrineOn = Boolean(vitrine && vitrine.lightEnabled !== false);
  const underShelfOn = Boolean(
    underShelf && underShelf.lightEnabled !== false,
  );
  const canHandle = isHandleLedCandidate(obj) || handleOn;
  const canVitrine = isTallCabinetLike(obj) || vitrineOn;
  const canUnderShelf = isUnderShelfCandidate(obj) || underShelfOn;
  const primary =
    (handleOn && handleLed) ||
    (vitrineOn && vitrine) ||
    (underShelfOn && underShelf) ||
    handleLed ||
    vitrine ||
    underShelf;
  const intensity = primary?.lightIntensity ?? DEFAULT_LIGHT_INTENSITY;
  const colorTemp =
    primary?.lightColorTemp ?? DEFAULT_LIGHT_COLOR_TEMP_K;
  const color = primary
    ? resolveLightColor(primary)
    : DEFAULT_LIGHT_COLOR;
  const codes = lightAccessoryCodesForCabinet(scene.objects, obj.id);

  const patchLinked = (patch: {
    lightIntensity?: number;
    lightColor?: string;
    lightColorTemp?: number;
    color?: string;
  }) => {
    for (const f of [handleLed, vitrine, underShelf]) {
      if (!f || f.lightEnabled === false) continue;
      updateObjectProps(f.id, patch);
    }
  };

  if (!canHandle && !canVitrine && !canUnderShelf) return null;

  return (
    <div className="cad-light-panel" id="cabinet-lighting-panel">
      <div className="cad-worktop-panel-title">Cabinet lighting</div>
      <p className="cad-muted cad-worktop-panel-hint">
        Handle / under-shelf / vitrine toggles. Live in Perspective; BOM codes
        when enabled.
      </p>
      {canHandle ? (
        <label className="cad-field cad-field-check">
          <input
            id="prop-cab-handle-led"
            type="checkbox"
            checked={handleOn}
            onChange={(e) => {
              const on = setCabinetLightToggle(
                obj.id,
                "handleLed",
                e.target.checked,
              );
              showToast(on ? "Handle LED on" : "Handle LED off");
            }}
          />
          <span>Handle LED</span>
        </label>
      ) : null}
      {canUnderShelf ? (
        <label className="cad-field cad-field-check">
          <input
            id="prop-cab-under-shelf"
            type="checkbox"
            checked={underShelfOn}
            onChange={(e) => {
              const on = setCabinetLightToggle(
                obj.id,
                "underShelfLight",
                e.target.checked,
              );
              showToast(on ? "Under-shelf LED on" : "Under-shelf LED off");
            }}
          />
          <span>Under-shelf LED</span>
        </label>
      ) : null}
      {canVitrine ? (
        <label className="cad-field cad-field-check">
          <input
            id="prop-cab-vitrine"
            type="checkbox"
            checked={vitrineOn}
            onChange={(e) => {
              const on = setCabinetLightToggle(
                obj.id,
                "vitrineLight",
                e.target.checked,
              );
              showToast(on ? "Vitrine light on" : "Vitrine light off");
            }}
          />
          <span>Vitrine / internal</span>
        </label>
      ) : null}
      {handleOn || vitrineOn || underShelfOn ? (
        <>
          <label className="cad-field">
            <span>Intensity</span>
            <input
              id="prop-cab-light-intensity"
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={intensity}
              onChange={(e) =>
                patchLinked({ lightIntensity: Number(e.target.value) })
              }
            />
            <span>{intensity.toFixed(2)}</span>
          </label>
          <label className="cad-field">
            <span>Color temp (K)</span>
            <input
              id="prop-cab-light-temp"
              type="range"
              min={2700}
              max={6500}
              step={50}
              value={colorTemp}
              onChange={(e) => {
                const k = Number(e.target.value);
                const hex = kelvinToLightHex(k);
                patchLinked({
                  lightColorTemp: k,
                  lightColor: hex,
                  color: hex,
                });
              }}
            />
            <span>{colorTemp} K</span>
          </label>
          <label className="cad-field">
            <span>Color</span>
            <input
              id="prop-cab-light-color"
              type="color"
              value={color}
              onChange={(e) =>
                patchLinked({
                  lightColor: e.target.value,
                  color: e.target.value,
                })
              }
            />
          </label>
        </>
      ) : null}
      {codes.length > 0 ? (
        <p className="cad-muted" id="prop-cab-light-codes">
          Accessories: {codes.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

function LightFixturePropsPanel({ obj }: { obj: SceneObject }) {
  const enabled = obj.lightEnabled !== false;
  const intensity = obj.lightIntensity ?? DEFAULT_LIGHT_INTENSITY;
  const colorTemp = obj.lightColorTemp ?? DEFAULT_LIGHT_COLOR_TEMP_K;
  const color = resolveLightColor(obj) || DEFAULT_LIGHT_COLOR;
  const label = isLightFixtureKind(obj.kind)
    ? lightFixtureLabel(obj.kind as LightFixtureKind)
    : obj.kind;

  return (
    <div className="cad-light-panel" id="light-fixture-props-panel">
      <div className="cad-worktop-panel-title">{label}</div>
      <p className="cad-muted cad-worktop-panel-hint">
        Intensity scales with Night / Day interior mood presets.
      </p>
      <label className="cad-field cad-field-check">
        <input
          id="prop-light-enabled"
          type="checkbox"
          checked={enabled}
          onChange={(e) =>
            updateObjectProps(obj.id, { lightEnabled: e.target.checked })
          }
        />
        <span>Enabled</span>
      </label>
      <label className="cad-field">
        <span>Intensity</span>
        <input
          id="prop-light-intensity"
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={intensity}
          onChange={(e) =>
            updateObjectProps(obj.id, {
              lightIntensity: Number(e.target.value),
            })
          }
        />
        <span>{intensity.toFixed(2)}</span>
      </label>
      <label className="cad-field">
        <span>Color temp (K)</span>
        <input
          id="prop-light-temp"
          type="range"
          min={2700}
          max={6500}
          step={50}
          value={colorTemp}
          onChange={(e) => {
            const k = Number(e.target.value);
            const hex = kelvinToLightHex(k);
            updateObjectProps(obj.id, {
              lightColorTemp: k,
              lightColor: hex,
              color: hex,
            });
          }}
        />
        <span>{colorTemp} K</span>
      </label>
      <label className="cad-field">
        <span>Light color</span>
        <input
          id="prop-light-color"
          type="color"
          value={color}
          onChange={(e) =>
            updateObjectProps(obj.id, {
              lightColor: e.target.value,
              color: e.target.value,
            })
          }
        />
      </label>
    </div>
  );
}

function WorktopCutoutJointPanel({ worktop }: { worktop: SceneObject }) {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const cutouts = worktop.cutouts ?? [];
  const joints = worktop.joints ?? [];
  const selectedAppliance = (scene.selectedIds ?? [])
    .map((id) => scene.objects.find((o) => o.id === id))
    .find((o) => o && o.id !== worktop.id);

  return (
    <div className="cad-worktop-panel" id="worktop-cutout-joint-panel">
      <div className="cad-worktop-panel-title">Cut-outs &amp; joints</div>
      <p className="cad-muted cad-worktop-panel-hint">
        Place a sink/hob cut-out from the library, or multi-select a sink/hob
        with this worktop and add from its footprint. {WORKTOP_CUTOUT_HONESTY}
      </p>
      <div
        className="cad-worktop-cutout-presets"
        id="worktop-cutout-preset-library"
      >
        {WORKTOP_CUTOUT_CATALOGUE.map((p) => (
          <button
            key={p.id}
            type="button"
            className="cad-props-dup cad-worktop-cutout-preset-btn"
            id={`btn-worktop-cutout-preset-${p.id}`}
            title={`${p.description ?? p.label} · ${p.code}`}
            onClick={() => {
              const result = addWorktopCutoutFromPreset(p.id, worktop.id);
              showToast(
                result.ok
                  ? `Added ${p.label} cut-out (${p.code})`
                  : result.reason,
              );
            }}
          >
            {p.label}
            <span className="cad-worktop-cutout-preset-dims">
              {p.widthMm}×{p.depthMm}
            </span>
          </button>
        ))}
      </div>
      <div className="cad-props-actions cad-worktop-panel-actions">
        <button
          type="button"
          className="cad-props-dup"
          id="btn-worktop-add-cutout"
          onClick={() => {
            const result = addWorktopCutoutFromAppliance(
              worktop.id,
              selectedAppliance?.id,
            );
            showToast(
              result.ok ? "Added worktop cut-out" : result.reason,
            );
          }}
        >
          Add cut-out from selection
        </button>
        <button
          type="button"
          className="cad-props-dup"
          id="btn-worktop-recompute-joints"
          onClick={() => {
            const n = recomputeWorktopJoints();
            showToast(
              n > 0
                ? `Recomputed ${n} worktop joint${n === 1 ? "" : "s"}`
                : "No abutting worktop spans",
            );
          }}
        >
          Recompute joints
        </button>
      </div>
      {cutouts.length > 0 ? (
        <ul className="cad-worktop-cutout-list" id="worktop-cutout-list">
          {cutouts.map((c) => (
            <li key={c.id}>
              <span>
                {c.label ?? (c.purpose === "Sink" ? "Sink" : "Hob")}{" "}
                {Math.round(c.maxX - c.minX)}×{Math.round(c.maxY - c.minY)}
                {c.code ? (
                  <span className="cad-muted"> · {c.code}</span>
                ) : null}
              </span>
              <button
                type="button"
                className="cad-worktop-cutout-remove"
                id={`btn-remove-cutout-${c.id}`}
                onClick={() => removeWorktopCutout(worktop.id, c.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cad-muted">No cut-outs yet.</p>
      )}
      {joints.length > 0 ? (
        <ul className="cad-worktop-joint-list" id="worktop-joint-list">
          {joints.map((j) => {
            const len = Math.round(
              Math.hypot(j.b.x - j.a.x, j.b.y - j.a.y),
            );
            const isDovetail = j.style === "dovetail";
            return (
              <li key={j.id}>
                <span>
                  {isDovetail ? "Dovetail" : "Butt"} joint
                  {j.otherWorktopId ? ` → ${j.otherWorktopId}` : ""} ({len} mm)
                  {isDovetail && j.overlapMm != null
                    ? ` · ${Math.round(j.overlapMm)} mm`
                    : ""}
                </span>
                <button
                  type="button"
                  className="cad-worktop-cutout-remove"
                  id={`btn-joint-style-${j.id}`}
                  onClick={() => {
                    const next = isDovetail ? "butt" : "dovetail";
                    const ok = setWorktopJointStyle(worktop.id, j.id, next);
                    showToast(
                      ok
                        ? `Joint set to ${next}`
                        : "Could not update joint style",
                    );
                  }}
                >
                  {isDovetail ? "Make butt" : "Make dovetail"}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="cad-muted">No joints (abutting spans).</p>
      )}
    </div>
  );
}

function InstallSymbolEditor() {
  const sym = getSelectedInstallSymbol();
  if (!sym) return null;
  return (
    <div className="cad-props-block" id="install-symbol-props">
      <p className="cad-muted">
        {sym.name} · {sym.kind}
        {sym.mount ? ` · ${sym.mount}` : ""}
      </p>
      <label className="cad-worktop-waterfall-drop">
        <span>H</span>
        <input
          id="prop-install-height"
          type="number"
          min={0}
          step={10}
          value={Math.round(sym.heightMm)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n)) return;
            updateInstallSymbol(sym.id, { heightMm: n });
          }}
        />
        <span>mm</span>
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>Code</span>
        <input
          id="prop-install-code"
          type="text"
          value={sym.code ?? ""}
          onChange={(e) =>
            updateInstallSymbol(sym.id, { code: e.target.value })
          }
        />
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>Note</span>
        <input
          id="prop-install-note"
          type="text"
          value={sym.note ?? ""}
          onChange={(e) =>
            updateInstallSymbol(sym.id, { note: e.target.value })
          }
        />
      </label>
    </div>
  );
}


function InstallReferencePointEditor() {
  const ref = getSelectedInstallReferencePoint();
  if (!ref) return null;
  return (
    <div className="cad-props-block" id="install-ref-props">
      <p className="cad-muted">Reference / datum · {ref.x}, {ref.y}</p>
      <label className="cad-worktop-waterfall-drop">
        <span>Name</span>
        <input
          id="prop-install-ref-name"
          type="text"
          value={ref.name}
          onChange={(e) =>
            updateInstallReferencePoint(ref.id, { name: e.target.value })
          }
        />
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>Code</span>
        <input
          id="prop-install-ref-code"
          type="text"
          value={ref.code ?? ""}
          onChange={(e) =>
            updateInstallReferencePoint(ref.id, { code: e.target.value })
          }
        />
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>X</span>
        <input
          id="prop-install-ref-x"
          type="number"
          step={1}
          value={Math.round(ref.x)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n)) return;
            updateInstallReferencePoint(ref.id, { x: n });
          }}
        />
        <span>mm</span>
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>Y</span>
        <input
          id="prop-install-ref-y"
          type="number"
          step={1}
          value={Math.round(ref.y)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n)) return;
            updateInstallReferencePoint(ref.id, { y: n });
          }}
        />
        <span>mm</span>
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>Note</span>
        <input
          id="prop-install-ref-note"
          type="text"
          value={ref.note ?? ""}
          onChange={(e) =>
            updateInstallReferencePoint(ref.id, { note: e.target.value })
          }
        />
      </label>
    </div>
  );
}

function PipeRunEditor() {
  const pipe = getSelectedPipeRun();
  if (!pipe) return null;
  return (
    <div className="cad-props-block" id="pipe-run-props">
      <p className="cad-muted">
        {pipe.name} · {pipe.media} · {pipe.route}
      </p>
      <label className="cad-worktop-waterfall-drop">
        <span>Ø</span>
        <input
          id="prop-pipe-diameter"
          type="number"
          min={6}
          step={1}
          value={Math.round(pipe.diameterMm)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n)) return;
            updatePipeRun(pipe.id, { diameterMm: n });
          }}
        />
        <span>mm</span>
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>H</span>
        <input
          id="prop-pipe-height"
          type="number"
          min={0}
          step={10}
          value={Math.round(pipe.heightMm)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n)) return;
            updatePipeRun(pipe.id, { heightMm: n });
          }}
        />
        <span>mm</span>
      </label>
      <label className="cad-worktop-waterfall-drop">
        <span>Code</span>
        <input
          id="prop-pipe-code"
          type="text"
          value={pipe.code ?? ""}
          onChange={(e) => updatePipeRun(pipe.id, { code: e.target.value })}
        />
      </label>
    </div>
  );
}

function DesignCheckPanel() {
  const scene = useCadScene();
  const checkUi = useDesignCheckUi();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const findings = checkUi.findings;
  const ranAt = checkUi.ranAt ?? scene.lastDesignCheckAt ?? null;
  const errors = findings.filter((f) => f.severity === "error").length;

  return (
    <section className="cad-panel" id="design-check-panel">
      <h3>
        Design check{" "}
        <span className="cad-muted">
          {ranAt == null
            ? "(not run)"
            : findings.length
              ? `(${findings.length}${errors ? ` · ${errors} err` : ""})`
              : "(none)"}
        </span>
      </h3>
      <div
        className="cad-row-actions"
        style={{ gap: "0.35rem", flexWrap: "wrap" }}
      >
        <button
          type="button"
          id="btn-design-check-run"
          className="wf-footer-text"
          onClick={() => {
            const r = runDesignCheck({ includeIgnoredClashes: true });
            showToast(designCheckToastMessage(r));
          }}
        >
          Check
        </button>
        <button
          type="button"
          id="btn-design-check-clear"
          className="wf-footer-text"
          disabled={findings.length === 0}
          onClick={() => {
            clearDesignCheckResults();
            showToast("Design check cleared");
          }}
        >
          Clear
        </button>
        <button
          type="button"
          id="btn-design-check-csv"
          className="wf-footer-text"
          disabled={findings.length === 0}
          onClick={() => {
            const ok = exportLastDesignCheckCsv();
            showToast(ok ? "Exported design-check CSV" : "Nothing to export");
          }}
        >
          CSV
        </button>
      </div>
      {ranAt != null ? (
        <p className="cad-muted" id="design-check-ran-at">
          Last run{" "}
          {new Date(ranAt).toLocaleString(undefined, {
            dateStyle: "short",
            timeStyle: "short",
          })}{" "}
          · heuristic local rules
        </p>
      ) : (
        <p className="cad-muted">
          Design → Check design… aggregates clashes, missing
          worktop/plinth/cornice, openings without wall, zero-price lines, open
          wall corners, orphan install, finishes, wall cabinets.
        </p>
      )}
      {findings.length > 0 ? (
        <ul className="cad-clash-list" id="design-check-finding-list">
          {findings.map((f) => (
            <li
              key={f.id}
              className={`cad-clash-item design-check-${f.severity}`}
              id={`design-check-row-${f.id}`}
            >
              <button
                type="button"
                className="cad-clash-select"
                id={`btn-design-check-jump-${f.id}`}
                title="Jump to / select"
                onClick={() => selectDesignFinding(f)}
              >
                <strong>{f.severity}</strong>
                <span className="cad-muted"> · {f.kind} · </span>
                {f.message}
              </button>
              <span className="cad-clash-actions">
                {f.fixAction && f.fixAction !== "select_only" ? (
                  <button
                    type="button"
                    id={`btn-design-check-fix-${f.id}`}
                    className="wf-footer-text"
                    title="Apply fix helper"
                    onClick={() => {
                      showToast(fixDesignFinding(f));
                    }}
                  >
                    Fix
                  </button>
                ) : null}
                <button
                  type="button"
                  id={`btn-design-check-select-${f.id}`}
                  className="wf-footer-text"
                  title="Select entities"
                  onClick={() => selectDesignFinding(f)}
                >
                  Go
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function ClashListPanel() {
  const scene = useCadScene();
  const clashUi = useClashUi();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const active = clashUi.hits.filter((h) => !h.ignored);
  const ignored = clashUi.hits.filter((h) => h.ignored);

  return (
    <section className="cad-panel" id="clash-list-panel">
      <h3>
        Clashes{" "}
        <span className="cad-muted">
          {clashUi.ranAt == null
            ? "(not run)"
            : active.length
              ? `(${active.length})`
              : "(none)"}
        </span>
      </h3>
      <div className="cad-row-actions" style={{ gap: "0.35rem", flexWrap: "wrap" }}>
        <button
          type="button"
          id="btn-clash-run"
          className="wf-footer-text"
          onClick={() => {
            const r = runClashDetection({ includeIgnored: true });
            showToast(
              r.active.length
                ? clashToastMessage(r.active)
                : "No footprint clashes",
            );
          }}
        >
          Check
        </button>
        <button
          type="button"
          id="btn-clash-clear"
          className="wf-footer-text"
          disabled={clashUi.hits.length === 0}
          onClick={() => {
            clearClashResults();
            showToast("Clash highlights cleared");
          }}
        >
          Clear
        </button>
        <button
          type="button"
          id="btn-clash-clear-ignored"
          className="wf-footer-text"
          disabled={(scene.ignoredClashKeys ?? []).length === 0}
          onClick={() => {
            clearIgnoredClashes();
            showToast("Ignored clash list cleared");
          }}
        >
          Reset ignores
        </button>
      </div>
      {active.length === 0 && ignored.length === 0 ? (
        <p className="cad-muted">
          Run Check from here, Design menu, or toolbar. AABB footprint overlap
          (cabinets / appliances / walls).
        </p>
      ) : (
        <ul className="cad-clash-list" id="clash-hit-list">
          {active.map((h) => (
            <li key={h.key} className="cad-clash-item" id={`clash-row-${h.key}`}>
              <button
                type="button"
                className="cad-clash-select"
                title="Select pair"
                onClick={() => selectClashPair(h)}
              >
                <strong>{h.aLabel}</strong>
                <span className="cad-muted"> ↔ </span>
                <strong>{h.bLabel}</strong>
                <span className="cad-muted">
                  {" "}
                  · {Math.round(h.overlapMm2)} mm²
                </span>
              </button>
              <span className="cad-clash-actions">
                <button
                  type="button"
                  id={`btn-clash-fix-${h.key}`}
                  className="wf-footer-text"
                  title="Nudge apart along shallow axis"
                  onClick={() => {
                    const ok = fixClashByNudge(h);
                    showToast(
                      ok
                        ? `Nudged ${h.aLabel} clear of ${h.bLabel}`
                        : "Could not auto-fix",
                    );
                  }}
                >
                  Fix
                </button>
                <button
                  type="button"
                  id={`btn-clash-ignore-${h.key}`}
                  className="wf-footer-text"
                  title="Ignore this pair (persisted)"
                  onClick={() => {
                    ignoreClash(h.key);
                    showToast(`Ignored ${h.aLabel} ↔ ${h.bLabel}`);
                  }}
                >
                  Ignore
                </button>
              </span>
            </li>
          ))}
          {ignored.map((h) => (
            <li
              key={`ign-${h.key}`}
              className="cad-clash-item cad-clash-ignored"
              id={`clash-ignored-${h.key}`}
            >
              <span className="cad-muted">
                Ignored: {h.aLabel} ↔ {h.bLabel}
              </span>
              <button
                type="button"
                className="wf-footer-text"
                onClick={() => {
                  clearIgnoredClashes(h.key);
                  showToast("Ignore removed");
                }}
              >
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


function SwingClearanceObjectPanel({ obj }: { obj: SceneObject }) {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const projectDepth = getProjectAisleClearanceMm();
  const effectiveClearance = resolveSceneAisleClearanceMm(obj);
  const showClearance = supportsFurnitureClearanceBand(obj);
  const showCabinetSwing = isSwingCabinet(obj);
  const showApplianceSwing = isSwingAppliance(obj);
  const inferredCabinetSide = showCabinetSwing
    ? resolveCabinetSwingSide(obj)
    : null;
  const swingDepth = resolveSwingDepthMm(obj);
  const [draftClearance, setDraftClearance] = useState(
    String(
      typeof obj.aisleClearanceMm === "number" && obj.aisleClearanceMm > 0
        ? Math.round(obj.aisleClearanceMm)
        : Math.round(effectiveClearance),
    ),
  );

  useEffect(() => {
    setDraftClearance(
      String(
        typeof obj.aisleClearanceMm === "number" && obj.aisleClearanceMm > 0
          ? Math.round(obj.aisleClearanceMm)
          : Math.round(resolveSceneAisleClearanceMm(obj)),
      ),
    );
  }, [obj.id, obj.aisleClearanceMm, projectDepth]);

  return (
    <div className="cad-covering-panel" id="swing-clearance-object-panel">
      <div className="cad-covering-panel-title">Swing / clearance</div>
      <p className="cad-muted cad-covering-panel-hint" id="swing-clearance-honesty">
        {showClearance ? FURNITURE_CLEARANCE_HONESTY : PLAN_SWING_ARCS_HONESTY}
      </p>
      {showCabinetSwing ? (
        <>
          <label className="cad-field">
            <span>Cabinet door swing</span>
            <select
              id="prop-cabinet-swing"
              value={obj.swing ?? inferredCabinetSide ?? "left"}
              onChange={(e) => {
                const swing = e.target.value === "right" ? "right" : "left";
                const ok = updateObjectProps(obj.id, { swing });
                showToast(ok ? `Cabinet swing → ${swing}` : "Swing unchanged");
              }}
            >
              <option value="left">Left hinge</option>
              <option value="right">Right hinge</option>
            </select>
          </label>
          <label className="cad-field">
            <span>Swing depth (mm)</span>
            <input
              id="prop-cabinet-swing-depth"
              type="number"
              min={1}
              max={3000}
              step={10}
              value={
                typeof obj.swingDepthMm === "number" && obj.swingDepthMm > 0
                  ? Math.round(obj.swingDepthMm)
                  : Math.round(swingDepth)
              }
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isFinite(n) || n <= 0) return;
                const ok = updateObjectProps(obj.id, {
                  swingDepthMm: Math.round(n),
                });
                if (ok) showToast(`Swing depth → ${Math.round(n)} mm`);
              }}
            />
          </label>
          <button
            type="button"
            className="wf-footer-text"
            id="btn-clear-cabinet-swing-depth"
            onClick={() => {
              updateObjectProps(obj.id, { swingDepthMm: undefined });
              showToast("Swing depth cleared (use width)");
            }}
          >
            Clear swing depth
          </button>
        </>
      ) : null}
      {showApplianceSwing ? (
        <dl className="cad-kv compact" id="prop-appliance-swing-readout">
          <div>
            <dt>Swing depth</dt>
            <dd>{Math.round(swingDepth)} mm</dd>
          </div>
        </dl>
      ) : null}
      {showClearance ? (
        <>
          <label className="cad-field" htmlFor="prop-object-aisle-clearance">
            <span>Aisle clearance (mm)</span>
            <input
              id="prop-object-aisle-clearance"
              type="number"
              min={AISLE_CLEARANCE_MIN_MM}
              max={AISLE_CLEARANCE_MAX_MM}
              step={1}
              value={draftClearance}
              onChange={(e) => setDraftClearance(e.target.value)}
              onBlur={() => {
                const n = Number(draftClearance);
                if (!Number.isFinite(n) || n <= 0) {
                  updateObjectProps(obj.id, { aisleClearanceMm: undefined });
                  setDraftClearance(String(Math.round(projectDepth)));
                  showToast("Object aisle → project default");
                  return;
                }
                const ok = updateObjectProps(obj.id, {
                  aisleClearanceMm: Math.round(n),
                });
                setDraftClearance(
                  String(Math.round(resolveSceneAisleClearanceMm(obj))),
                );
                if (ok) showToast(`Aisle clearance → ${Math.round(n)} mm`);
              }}
            />
          </label>
          <button
            type="button"
            className="wf-footer-text"
            id="btn-clear-object-aisle-clearance"
            onClick={() => {
              updateObjectProps(obj.id, { aisleClearanceMm: undefined });
              setDraftClearance(String(Math.round(getProjectAisleClearanceMm())));
              showToast("Cleared object aisle override");
            }}
          >
            Use project default
          </button>
        </>
      ) : null}
    </div>
  );
}

function GlobalAisleClearancePanel() {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const shopDepth = useGlobalSettingsStore((s) => s.defaultAisleClearanceMm);
  const projectDepth = getProjectAisleClearanceMm();
  const [draftProject, setDraftProject] = useState(
    String(Math.round(projectDepth)),
  );
  const [draftShop, setDraftShop] = useState(String(Math.round(shopDepth)));

  useEffect(() => {
    setDraftProject(String(Math.round(getProjectAisleClearanceMm())));
  }, [scene.aisleClearanceMm, shopDepth]);

  useEffect(() => {
    setDraftShop(String(Math.round(shopDepth)));
  }, [shopDepth]);

  return (
    <section className="cad-panel" id="global-aisle-clearance-panel">
      <h3>Aisle clearance</h3>
      <p className="cad-muted" id="global-aisle-clearance-honesty">
        {FURNITURE_CLEARANCE_HONESTY} Project + shop defaults; object override in
        properties. Does not affect footprint clash.
      </p>
      <label className="cad-field" htmlFor="global-aisle-project-mm">
        <span>Project default (mm)</span>
        <input
          id="global-aisle-project-mm"
          type="number"
          min={AISLE_CLEARANCE_MIN_MM}
          max={AISLE_CLEARANCE_MAX_MM}
          step={1}
          value={draftProject}
          onChange={(e) => setDraftProject(e.target.value)}
          onBlur={() => {
            const n = Number(draftProject);
            if (!Number.isFinite(n)) {
              setDraftProject(String(Math.round(getProjectAisleClearanceMm())));
              return;
            }
            const ok = setProjectAisleClearanceMm(n);
            setDraftProject(String(Math.round(getProjectAisleClearanceMm())));
            if (ok) showToast(`Project aisle → ${Math.round(n)} mm`);
          }}
        />
      </label>
      <label className="cad-field" htmlFor="global-aisle-shop-mm">
        <span>Shop default (mm)</span>
        <input
          id="global-aisle-shop-mm"
          type="number"
          min={AISLE_CLEARANCE_MIN_MM}
          max={AISLE_CLEARANCE_MAX_MM}
          step={1}
          value={draftShop}
          onChange={(e) => setDraftShop(e.target.value)}
          onBlur={() => {
            const n = Number(draftShop);
            if (!Number.isFinite(n)) {
              setDraftShop(String(Math.round(getShopAisleClearanceMm())));
              return;
            }
            const h = setShopAisleClearanceMm(n);
            setDraftShop(String(h));
            showToast(`Shop aisle → ${h} mm`);
          }}
        />
      </label>
    </section>
  );
}

function GlobalPlinthHeightPanel() {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const shopHeight = useGlobalSettingsStore((s) => s.defaultPlinthHeightMm);
  const projectHeight =
    scene.drawingDefaults?.plinthHeightMm ?? shopHeight ?? 100;
  const [draftProject, setDraftProject] = useState(String(Math.round(projectHeight)));
  const [draftShop, setDraftShop] = useState(String(Math.round(shopHeight)));

  useEffect(() => {
    setDraftProject(String(Math.round(getProjectPlinthHeightMm())));
  }, [scene.drawingDefaults?.plinthHeightMm, shopHeight]);

  useEffect(() => {
    setDraftShop(String(Math.round(shopHeight)));
  }, [shopHeight]);

  const plinthCount = scene.objects.filter((o) => o.kind === "plinth").length;
  const skirtingCount = scene.objects.filter((o) => o.kind === "skirting").length;

  return (
    <section className="cad-panel" id="global-plinth-height-panel">
      <h3>Plinth height</h3>
      <p className="cad-muted" id="global-plinth-height-honesty">
        Shop + project defaults. Apply updates base plinths / skirting only —
        cornice and pelmet runs stay put.
      </p>
      <label className="cad-field" htmlFor="global-plinth-project-mm">
        <span>Project default (mm)</span>
        <input
          id="global-plinth-project-mm"
          type="number"
          min={0}
          max={500}
          step={1}
          value={draftProject}
          onChange={(e) => setDraftProject(e.target.value)}
          onBlur={() => {
            const n = Number(draftProject);
            if (!Number.isFinite(n)) {
              setDraftProject(String(Math.round(getProjectPlinthHeightMm())));
              return;
            }
            setProjectPlinthHeightMm(n);
            setDraftProject(String(Math.round(getProjectPlinthHeightMm())));
          }}
        />
      </label>
      <label className="cad-field" htmlFor="global-plinth-shop-mm">
        <span>Shop default (mm)</span>
        <input
          id="global-plinth-shop-mm"
          type="number"
          min={0}
          max={500}
          step={1}
          value={draftShop}
          onChange={(e) => setDraftShop(e.target.value)}
          onBlur={() => {
            const n = Number(draftShop);
            if (!Number.isFinite(n)) {
              setDraftShop(String(Math.round(getShopPlinthHeightMm())));
              return;
            }
            const h = setShopPlinthHeightMm(n);
            setDraftShop(String(h));
          }}
        />
      </label>
      <dl className="cad-kv compact" id="global-plinth-presence">
        <div>
          <dt>Plinths in scene</dt>
          <dd>{plinthCount}</dd>
        </div>
        <div>
          <dt>Skirting in scene</dt>
          <dd>{skirtingCount}</dd>
        </div>
      </dl>
      <div className="shell-mod-actions">
        <button
          type="button"
          id="btn-global-plinth-apply"
          className="cad-dialog-btn"
          onClick={() => {
            const n = Number(draftProject);
            const height = Number.isFinite(n)
              ? n
              : getProjectPlinthHeightMm();
            const r = applyGlobalPlinthHeightInScene({
              heightMm: height,
              updateProjectDefault: true,
            });
            setDraftProject(String(r.heightMm));
            const updated = r.updatedPlinths + r.updatedSkirtings;
            showToast(
              updated > 0
                ? `Applied ${r.heightMm} mm → ${r.updatedPlinths} plinth, ${r.updatedSkirtings} skirting`
                : `No plinth/skirting to update (${r.heightMm} mm default kept)`,
            );
          }}
        >
          Apply to all base plinths / skirting
        </button>
        <button
          type="button"
          id="btn-global-plinth-apply-shop"
          className="cad-dialog-btn ghost"
          onClick={() => {
            const n = Number(draftShop);
            const height = Number.isFinite(n) ? n : getShopPlinthHeightMm();
            const shop = setShopPlinthHeightMm(height);
            setDraftShop(String(shop));
            const r = applyGlobalPlinthHeightInScene({
              heightMm: shop,
              updateProjectDefault: true,
              updateShopDefault: true,
            });
            setDraftProject(String(r.heightMm));
            const updated = r.updatedPlinths + r.updatedSkirtings;
            showToast(
              updated > 0
                ? `Shop+project ${r.heightMm} mm → ${r.updatedPlinths} plinth, ${r.updatedSkirtings} skirting`
                : `Shop+project default → ${r.heightMm} mm (no coverings present)`,
            );
          }}
        >
          Save shop + apply
        </button>
      </div>
    </section>
  );
}

function CursorTab() {
  const scene = useCadScene();
  const stage = useWorkflow((state) => state.stage);
  const selectedWall = scene.walls.find((w) => w.id === scene.selectedId);
  const selectedObj = scene.objects.find((o) => o.id === scene.selectedId);
  const selectedInstall = getSelectedInstallSymbol();
  const selectedInstallRef = getSelectedInstallReferencePoint();
  const selectedPipe = getSelectedPipeRun();

  return (
    <div className="wf-cursor-tab" id="cursor-tab-panel">
      <section className="cad-panel" id="object-properties-panel">
        <h3>Object properties</h3>
        {selectedObj ? (
          <ObjectPropertiesEditor obj={selectedObj} walls={scene.walls} />
        ) : selectedWall ? (
          <WallFinishEditor wall={selectedWall} />
        ) : selectedInstall ? (
          <InstallSymbolEditor />
        ) : selectedInstallRef ? (
          <InstallReferencePointEditor />
        ) : selectedPipe ? (
          <PipeRunEditor />
        ) : getSelectedTileArea() ? (
          <TileAreaEditor />
        ) : getSelectedCeilingHeightZone() ? (
          <CeilingHeightZoneEditor />
        ) : getSelectedWallFeature() ? (
          <WallFeatureEditor />
        ) : (
          <p className="cad-muted">No selection</p>
        )}
      </section>

      <GlobalAisleClearancePanel />

      <GlobalPlinthHeightPanel />

      <section className="cad-panel" id="cursor-info-panel">
        <h3>Cursor info</h3>
        <dl className="cad-kv">
          <div>
            <dt>Distance</dt>
            <dd>{scene.cursor.distanceMm.toFixed(0)} mm</dd>
          </div>
          <div>
            <dt>Angle</dt>
            <dd>{scene.cursor.angleDeg.toFixed(1)}°</dd>
          </div>
          <div>
            <dt>X / Y</dt>
            <dd>
              {scene.cursor.worldX} / {scene.cursor.worldY}
            </dd>
          </div>
          <div>
            <dt>Height</dt>
            <dd>{scene.cursor.heightMm} mm</dd>
          </div>
          <div>
            <dt>Wall</dt>
            <dd>
              {scene.activeWallId
                ? scene.walls.find((w) => w.id === scene.activeWallId)?.name ??
                  "—"
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Next object</dt>
            <dd>{scene.cursor.nextObjectId ?? "—"}</dd>
          </div>
        </dl>
      </section>

      <HistoryListPanel />

      <DesignCheckPanel />
      {stage === "furnishing" || stage === "worktops" ? <ClashListPanel /> : null}

      <section className="cad-panel" id="bulk-article-replace-panel">
        <h3>Bulk article replace</h3>
        <p className="cad-muted">
          Multi-select cabinets or filter by code; swap SKU and keep pose / dims.
        </p>
        <div className="cad-props-actions">
          <button
            type="button"
            id="btn-cursor-bulk-replace"
            onClick={() => openBulkArticleReplaceDialog()}
          >
            Bulk replace…
          </button>
        </div>
      </section>

      <section className="cad-panel cad-panel-grow" id="objects-list-panel">
        <h3>Objects</h3>
        <table className="cad-obj-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Position</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {scene.objects.map((o) => (
              <tr
                key={o.id}
                className={scene.selectedId === o.id ? "selected" : undefined}
                onClick={() => setSelectedId(o.id)}
                id={`obj-row-${o.id}`}
              >
                <td>{o.sku ?? o.id}</td>
                <td>
                  {Math.round(o.x)},{Math.round(o.y)}
                </td>
                <td>{o.description ?? o.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function AttrLinks<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (v: T | null) => void;
  format?: (v: T) => string;
}) {
  return (
    <div className="wf-attr-row">
      <span className="wf-attr-label">{label}:</span>{" "}
      {options.map((opt, i) => (
        <span key={opt}>
          {i > 0 ? <span className="wf-attr-sep"> / </span> : null}
          <button
            type="button"
            className={
              value === opt ? "wf-attr-link active" : "wf-attr-link"
            }
            id={`attr-${label}-${opt}`.replace(/\s+/g, "-")}
            onClick={() => onChange(value === opt ? null : opt)}
          >
            {format ? format(opt) : opt}
          </button>
        </span>
      ))}
    </div>
  );
}

type AssocPlaceMode = "add" | "replace";

type AssocPlaceRequest = {
  article: CatalogArticle;
  rule: CatalogAssociationRule;
  mode: AssocPlaceMode;
};

function AssociatedProductsPlaceDialog({
  request,
  onCancel,
  onConfirm,
}: {
  request: AssocPlaceRequest;
  onCancel: () => void;
  onConfirm: (lines: AssociatedProductLine[]) => void;
}) {
  const { article, rule } = request;
  const [selection, setSelection] = useState<AssociationSelection>(() =>
    defaultAssociationSelection(rule),
  );

  useEffect(() => {
    setSelection(defaultAssociationSelection(rule));
  }, [rule, article.code]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const valid = associationSelectionValid(rule, selection);
  const mandatory = rule.children.filter((c) => c.role === "mandatory");
  const optional = rule.children.filter((c) => c.role === "optional");

  return (
    <div
      className="cad-dialog-backdrop"
      role="presentation"
      onClick={onCancel}
      id="assoc-products-backdrop"
    >
      <div
        className="cad-dialog cad-dialog-assoc"
        id="assoc-products-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assoc-products-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cad-dialog-titlebar">
          <span id="assoc-products-title">
            Associated products · {article.code}
          </span>
          <button
            type="button"
            className="cad-dialog-x"
            id="assoc-products-close"
            onClick={onCancel}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="cad-dialog-body">
          <p className="cad-muted" id="assoc-products-parent">
            {article.description.replace(/\.$/, "")}
          </p>
          {rule.note ? (
            <p className="cad-dialog-note" id="assoc-products-note">
              {rule.note}
            </p>
          ) : null}

          {mandatory.length > 0 ? (
            <fieldset className="cad-fieldset" id="assoc-mandatory-set">
              <legend>Mandatory</legend>
              <ul className="wf-assoc-list">
                {mandatory.map((c) => (
                  <li key={c.code} className="wf-assoc-row">
                    <label className="cad-field cad-field-check">
                      <input
                        type="checkbox"
                        id={`assoc-mand-${c.code}`}
                        checked
                        disabled
                        readOnly
                      />
                      <span>
                        <strong>{c.code}</strong> ×{c.qty} —{" "}
                        {associationChildDescription(c)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}

          {optional.length > 0 ? (
            <fieldset className="cad-fieldset" id="assoc-optional-set">
              <legend>Optional</legend>
              <ul className="wf-assoc-list">
                {optional.map((c) => (
                  <li key={c.code} className="wf-assoc-row">
                    <label className="cad-field cad-field-check">
                      <input
                        type="checkbox"
                        id={`assoc-opt-${c.code}`}
                        checked={Boolean(selection[c.code])}
                        onChange={(e) =>
                          setSelection((prev) => ({
                            ...prev,
                            [c.code]: e.target.checked,
                          }))
                        }
                      />
                      <span>
                        <strong>{c.code}</strong> ×{c.qty} —{" "}
                        {associationChildDescription(c)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}

          <p className="cad-dialog-note" id="assoc-products-honesty">
            Local association rules only — not manufacturer BTR / CMC.
          </p>
        </div>
        <div className="cad-dialog-footer">
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="assoc-products-cancel"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="assoc-products-confirm"
            disabled={!valid}
            onClick={() =>
              onConfirm(buildAssociatedProductLines(rule, selection))
            }
          >
            {request.mode === "replace" ? "Replace" : "Place"}
          </button>
        </div>
      </div>
    </div>
  );
}

type FavouritesFilterMode = "off" | "user" | "shared" | "any";

function useCatalogMacrosList(): readonly CatalogMacro[] {
  return useSyncExternalStore(
    subscribeCatalogMacros,
    getCatalogMacrosSnapshot,
    getCatalogMacrosSnapshot,
  );
}

type MacroLibraryPanelProps = {
  idPrefix: string;
  /** When set, also allow "Save picklist as macro" using these articles. */
  picklistArticles?: CatalogArticle[];
};

function MacroLibraryPanel({
  idPrefix,
  picklistArticles,
}: MacroLibraryPanelProps) {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const macros = useCatalogMacrosList();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const selectedObjects = useMemo(() => {
    const ids = new Set(
      (scene.selectedIds?.length
        ? scene.selectedIds
        : scene.selectedId
          ? [scene.selectedId]
          : []) as string[],
    );
    return scene.objects.filter((o) => ids.has(o.id));
  }, [scene.objects, scene.selectedId, scene.selectedIds]);

  const selectionSkuCount = selectedObjects.filter((o) => o.sku).length;

  const onPlaceMacro = (macro: CatalogMacro, asGroup = true) => {
    const resolved = resolveMacroArticles(macro);
    if (!resolved.length) {
      showToast(`Macro "${macro.name}" has no resolvable articles`);
      return;
    }
    const ids = placeCatalogMacro(
      resolved.map(({ article, item }) => ({
        article,
        offsetX: item.offsetX,
        offsetY: item.offsetY,
        offsetZ: item.offsetZ,
      })),
      { asGroup, groupName: macro.name },
    );
    const clashes = checkClashesAfterPlace(ids);
    const base = asGroup
      ? `Placed macro "${macro.name}" as group (${ids.length} items)`
      : `Placed macro "${macro.name}" (${ids.length} items)`;
    showToast(
      clashes.length ? `${base} — ${clashToastMessage(clashes)}` : base,
    );
  };

  const promptName = (fallback: string) => {
    const name = window.prompt("Macro name", fallback) ?? "";
    return name.trim();
  };

  const onSaveSelection = (scope: "user" | "project") => {
    if (selectionSkuCount < 2) {
      showToast("Select 2+ catalog articles in the scene to save a macro");
      return;
    }
    const name = promptName(`My macro (${selectionSkuCount})`);
    if (!name) return;
    const macro = macroFromSceneObjects(name, selectedObjects, scope);
    if (!macro) return;
    if (scope === "project") {
      upsertProjectMacro(macro);
      showToast(`Saved project macro "${macro.name}" (${macro.items.length})`);
    } else {
      upsertUserMacro(macro);
      showToast(`Saved user macro "${macro.name}" (${macro.items.length})`);
    }
  };

  const onSavePicklist = (scope: "user" | "project") => {
    const articles = picklistArticles ?? [];
    if (articles.length < 2) {
      showToast("Need 2+ picklist lines to save a macro");
      return;
    }
    const name = promptName("Picklist set");
    if (!name) return;
    const base = macroFromArticles(name, articles);
    if (!base) return;
    if (scope === "project") {
      upsertProjectMacro({ ...base, scope: "project" });
    } else {
      upsertUserMacro(base);
    }
    showToast(`Saved macro "${name}" from picklist`);
  };

  const onRename = (macro: CatalogMacro) => {
    if (inferMacroScope(macro) === "builtin") return;
    const name = promptName(macro.name);
    if (!name || name === macro.name) return;
    renameMacro(macro.id, name);
    showToast(`Renamed macro → "${name}"`);
  };

  const onExportLibrary = () => {
    const userAndProject = macros.filter(
      (m) => inferMacroScope(m) !== "builtin",
    );
    if (!userAndProject.length) {
      showToast("No user/project macros to export");
      return;
    }
    const blob = new Blob([macrosToJson(userAndProject)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "studiocad-macros.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${userAndProject.length} macros`);
  };

  const onUngroup = () => {
    const n = ungroupSelectedObjects();
    showToast(
      n > 0 ? `Ungrouped ${n} object${n === 1 ? "" : "s"}` : "No group on selection",
    );
  };

  const onSelectGroup = () => {
    const gid = selectedObjects.find((o) => o.groupId)?.groupId;
    if (!gid) {
      showToast("Selection has no macro group");
      return;
    }
    const n = selectObjectGroup(gid);
    showToast(`Selected group (${n})`);
  };

  return (
    <div className="wf-macros wf-macro-library" id={`${idPrefix}-macros`}>
      <div className="wf-macros-header">
        <span className="wf-macros-label">Macro library</span>
        <span className="wf-macro-count" id={`${idPrefix}-macro-count`}>
          {macros.length}
        </span>
      </div>
      <p className="cad-muted wf-macro-honesty" id={`${idPrefix}-macro-honesty`}>
        {CATALOG_MACRO_HONESTY_NOTE}
      </p>
      <div className="wf-macro-actions" id={`${idPrefix}-macro-actions`}>
        <button
          type="button"
          className="wf-footer-text"
          id={`${idPrefix}-btn-save-macro-user`}
          disabled={selectionSkuCount < 2}
          title="Save scene selection as user macro (localStorage)"
          onClick={() => onSaveSelection("user")}
        >
          Save selection
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id={`${idPrefix}-btn-save-macro-project`}
          disabled={selectionSkuCount < 2}
          title="Save scene selection into this project file"
          onClick={() => onSaveSelection("project")}
        >
          Save → project
        </button>
        {picklistArticles ? (
          <button
            type="button"
            className="wf-footer-text"
            id={`${idPrefix}-btn-save-picklist-macro`}
            disabled={picklistArticles.length < 2}
            onClick={() => onSavePicklist("user")}
          >
            Save picklist
          </button>
        ) : null}
        <button
          type="button"
          className="wf-footer-text"
          id={`${idPrefix}-btn-select-macro-group`}
          onClick={onSelectGroup}
        >
          Select group
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id={`${idPrefix}-btn-ungroup-macro`}
          onClick={onUngroup}
        >
          Ungroup
        </button>
        <button
          type="button"
          className="wf-icon-btn"
          id={`${idPrefix}-btn-export-macros`}
          title="Export macros JSON"
          aria-label="Export macros"
          onClick={onExportLibrary}
        >
          ⇓
        </button>
        <button
          type="button"
          className="wf-icon-btn"
          id={`${idPrefix}-btn-import-macros`}
          title="Import macros JSON → user library"
          aria-label="Import macros"
          onClick={() => importRef.current?.click()}
        >
          ⇑
        </button>
        <input
          ref={importRef}
          id={`${idPrefix}-macros-import-input`}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            e.target.value = "";
            if (!file) return;
            void file.text().then((text) => {
              const result = importMacrosJson(text, "user");
              if (!result.ok) {
                showToast(result.error);
                return;
              }
              showToast(`Imported ${result.count} macros`);
            });
          }}
        />
      </div>
      <div className="wf-macros-list wf-macro-library-list" role="list">
        {macros.map((m) => {
          const scope = inferMacroScope(m);
          const expanded = expandedId === m.id;
          return (
            <div
              key={m.id}
              className="wf-macro-row wf-macro-library-row"
              id={`${idPrefix}-macro-${m.id}`}
              role="listitem"
            >
              <div className="wf-macro-row-main">
                <button
                  type="button"
                  className="wf-footer-add"
                  id={`${idPrefix}-btn-place-macro-${m.id}`}
                  title={`Place ${m.items.length} articles as group`}
                  onClick={() => onPlaceMacro(m, true)}
                >
                  {m.name}
                </button>
                <span
                  className={`wf-macro-scope wf-macro-scope-${scope}`}
                  title={
                    scope === "builtin"
                      ? "Built-in"
                      : scope === "project"
                        ? "Project file"
                        : "User (localStorage)"
                  }
                >
                  {scope === "builtin" ? "B" : scope === "project" ? "P" : "U"}
                </span>
                <span className="wf-macro-item-count">{m.items.length}</span>
                <button
                  type="button"
                  className="wf-icon-btn"
                  id={`${idPrefix}-btn-macro-expand-${m.id}`}
                  aria-expanded={expanded}
                  aria-label={`Details for ${m.name}`}
                  onClick={() =>
                    setExpandedId((cur) => (cur === m.id ? null : m.id))
                  }
                >
                  {expanded ? "∨" : "›"}
                </button>
                {scope !== "builtin" ? (
                  <>
                    <button
                      type="button"
                      className="wf-icon-btn"
                      id={`${idPrefix}-btn-rename-macro-${m.id}`}
                      aria-label={`Rename ${m.name}`}
                      onClick={() => onRename(m)}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="wf-icon-btn"
                      id={`${idPrefix}-btn-del-macro-${m.id}`}
                      aria-label={`Delete ${m.name}`}
                      onClick={() => {
                        deleteMacro(m.id);
                        showToast(`Deleted macro "${m.name}"`);
                      }}
                    >
                      ×
                    </button>
                  </>
                ) : null}
              </div>
              {expanded ? (
                <div
                  className="wf-macro-details"
                  id={`${idPrefix}-macro-details-${m.id}`}
                >
                  <p className="cad-muted">{macroItemCodesPreview(m, 8)}</p>
                  <button
                    type="button"
                    className="wf-footer-text"
                    id={`${idPrefix}-btn-place-macro-loose-${m.id}`}
                    onClick={() => onPlaceMacro(m, false)}
                  >
                    Place without group
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CatalogCompareDialog({
  rows,
  winnerCode,
  persistLocal,
  onClose,
  onClear,
  onRemove,
  onSelectWinner,
  onPlaceWinner,
  onAddAllToQuote,
  onTogglePersist,
}: {
  rows: CatalogCompareRow[];
  winnerCode: string | null;
  persistLocal: boolean;
  onClose: () => void;
  onClear: () => void;
  onRemove: (code: string) => void;
  onSelectWinner: (code: string) => void;
  onPlaceWinner: () => void;
  onAddAllToQuote: () => void;
  onTogglePersist: (persist: boolean) => void;
}) {
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="cad-dialog-backdrop"
      role="presentation"
      onClick={onClose}
      id="catalog-compare-backdrop"
    >
      <div
        className="cad-dialog cad-dialog-compare"
        id="catalog-compare-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-compare-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cad-dialog-titlebar">
          <span id="catalog-compare-title">
            Compare products · {rows.length}/{CATALOG_COMPARE_MAX}
          </span>
          <button
            type="button"
            className="cad-dialog-x"
            id="catalog-compare-close"
            onClick={onClose}
            aria-label="Close compare"
          >
            ×
          </button>
        </div>
        <div className="cad-dialog-body">
          <p className="cad-muted" id="catalog-compare-honesty">
            {CATALOG_COMPARE_HONESTY_NOTE}
          </p>
          {rows.length < 2 ? (
            <p className="cad-muted" id="catalog-compare-need-more">
              Pin 2–{CATALOG_COMPARE_MAX} articles in Browser to compare.
            </p>
          ) : (
            <div className="wf-compare-table-wrap" id="catalog-compare-table-wrap">
              <table className="wf-compare-table" id="catalog-compare-table">
                <thead>
                  <tr>
                    <th scope="row">Attribute</th>
                    {rows.map((r) => (
                      <th key={r.code} scope="col" id={`compare-col-${r.code}`}>
                        <button
                          type="button"
                          className={
                            winnerCode === r.code
                              ? "wf-compare-winner-btn active"
                              : "wf-compare-winner-btn"
                          }
                          id={`compare-pick-winner-${r.code}`}
                          title="Select as winner"
                          aria-pressed={winnerCode === r.code}
                          onClick={() => onSelectWinner(r.code)}
                        >
                          {r.code}
                          {winnerCode === r.code ? " ★" : ""}
                        </button>
                        <button
                          type="button"
                          className="wf-compare-remove"
                          id={`compare-remove-${r.code}`}
                          aria-label={`Remove ${r.code} from compare`}
                          onClick={() => onRemove(r.code)}
                        >
                          ×
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Description</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-desc`}>{r.description}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Dims (W×H×D)</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-dims`} className="wf-mono">
                        {r.dimsLabel}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">List</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-list`} className="wf-mono">
                        {formatPriceBookAmount(
                          r.price.list,
                          currencySymbol(r.price.currencyCode),
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Net</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-net`} className="wf-mono">
                        {formatPriceBookAmount(
                          r.price.net,
                          currencySymbol(r.price.currencyCode),
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Gross</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-gross`} className="wf-mono">
                        {formatPriceBookAmount(
                          r.price.gross,
                          currencySymbol(r.price.currencyCode),
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Options</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-opts`}>{r.optionsLabel}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Finishes</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-fin`}>
                        <span className="wf-compare-finishes">
                          {r.bodyColor ? (
                            <span
                              className="wf-compare-swatch"
                              style={{ background: r.bodyColor }}
                              title="Body color"
                              aria-hidden
                            />
                          ) : null}
                          {r.finishes.map((f) => (
                            <span
                              key={f.id}
                              className="wf-compare-swatch"
                              style={{ background: f.color }}
                              title={`${f.id} · ${f.name}`}
                              aria-label={f.name}
                            />
                          ))}
                          <span className="wf-mono">{r.finishesLabel}</span>
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Favourites</th>
                    {rows.map((r) => (
                      <td key={`${r.code}-fav`}>
                        {r.userFavourite ? "★ user" : "—"}
                        {r.sharedFavourite ? " · 📌 shared" : ""}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <label className="cad-field cad-field-check" htmlFor="compare-persist">
            <input
              type="checkbox"
              id="compare-persist"
              checked={persistLocal}
              onChange={(e) => onTogglePersist(e.target.checked)}
            />
            <span>Persist pins in localStorage</span>
          </label>
        </div>
        <div className="cad-dialog-footer" id="catalog-compare-footer">
          <button
            type="button"
            className="wf-footer-text"
            id="btn-compare-clear"
            onClick={onClear}
            disabled={rows.length === 0}
          >
            Clear
          </button>
          <button
            type="button"
            className="wf-footer-text"
            id="btn-compare-add-all"
            onClick={onAddAllToQuote}
            disabled={rows.length === 0}
            title="Place all pinned articles into the scene (feeds quote)"
          >
            Add all to quote
          </button>
          <button
            type="button"
            className="wf-footer-add"
            id="btn-compare-place-winner"
            onClick={onPlaceWinner}
            disabled={!winnerCode || rows.length < 1}
          >
            Place winner
          </button>
        </div>
      </div>
    </div>
  );
}

function BrowserTab() {
  const wallPlacement = useEditStore((state) => state.wallPlacement);
  const scene = useCadScene();
  const catalogRevision = useCatalogAccess((s) => s.revision);
  const catalogReady = useCatalogAccess((s) => s.ready);
  const catalogSource = useCatalogAccess((s) => s.source);
  const catalogArticleCount = useCatalogAccess((s) => s.status.articleCount);
  const compareCodes = useCatalogCompare((s) => s.codes);
  const compareOpen = useCatalogCompare((s) => s.open);
  const compareWinner = useCatalogCompare((s) => s.winnerCode);
  const comparePersist = useCatalogCompare((s) => s.persistLocal);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const offerTaxPct = useShellModulesStore((s) => s.offer.taxPct);
  const offerCurrency = useShellModulesStore((s) => s.offer.currencyCode);
  const projectPriceBook = useShellModulesStore(
    (s) => s.offer.priceBookOverrides ?? {},
  );
  const setOfferPriceBookOverride = useShellModulesStore(
    (s) => s.setOfferPriceBookOverride,
  );
  const favouritesImportRef = useRef<HTMLInputElement>(null);
  const [catalogueTab, setCatalogueTab] = useState<CatalogueTab>("kitchen");
  const [category, setCategory] = useState<CatalogCategory>("cabinets");
  const [codeQuery, setCodeQuery] = useState("");
  const [textQuery, setTextQuery] = useState("");
  const [favouritesFilter, setFavouritesFilter] =
    useState<FavouritesFilterMode>("off");
  const [favorites, setFavorites] = useState<Set<string>>(() =>
    loadCatalogFavorites(),
  );
  const [sharedFavorites, setSharedFavorites] = useState(() =>
    loadSharedCatalogFavorites(),
  );
  const [priceBook, setPriceBook] = useState<CatalogPriceBookDocument>(() =>
    loadCatalogPriceBook(),
  );
  const [priceBookDraft, setPriceBookDraft] = useState("");
  const [priceBookScope, setPriceBookScope] = useState<"shop" | "project">(
    "shop",
  );
  const [showPriceBook, setShowPriceBook] = useState(true);
  const [showAttrs, setShowAttrs] = useState(true);
  const [unitType, setUnitType] = useState<CatalogUnitType | null>(null);
  const [purpose, setPurpose] = useState<CatalogPurpose | null>(null);
  const [drawers, setDrawers] = useState<number | null>(null);
  const [doors, setDoors] = useState<number | null>(null);
  /** Exact width preset (also sets min=max range). */
  const [width, setWidth] = useState<number | null>(null);
  const [widthMin, setWidthMin] = useState<number | null>(null);
  const [widthMax, setWidthMax] = useState<number | null>(null);
  /** Exact height / depth filters (Winner Browser attribute inputs). */
  const [heightFilter, setHeightFilter] = useState<number | null>(null);
  const [depthFilter, setDepthFilter] = useState<number | null>(null);
  /** Optional bottom-front height — only filters when article.mountZMm is set. */
  const [bottomFrontFilter, setBottomFrontFilter] = useState<number | null>(
    null,
  );
  /** Inclusive list/net price range (price-book resolved). */
  const [priceMin, setPriceMin] = useState<number | null>(null);
  const [priceMax, setPriceMax] = useState<number | null>(null);
  const [priceBasis, setPriceBasis] =
    useState<CatalogPriceFilterBasis>("net");
  const [kindChips, setKindChips] = useState<SceneObjectKind[]>([]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [assocRequest, setAssocRequest] = useState<AssocPlaceRequest | null>(
    null,
  );

  useEffect(() => {
    ensureCatalogAccessStarted();
  }, []);

  useEffect(() => {
    const allowed = categoriesForCatalogueTab(catalogueTab);
    if (!allowed.includes(category)) {
      setCategory(allowed[0]!);
    }
  }, [catalogueTab, category]);

  const categoryCounts = useMemo(
    () => countBrowserArticlesByCategory(),
    [catalogRevision],
  );

  const tabCategories = useMemo(
    () =>
      CATEGORIES.filter((c) =>
        categoriesForCatalogueTab(catalogueTab).includes(c.id),
      ),
    [catalogueTab],
  );

  const kindChipOptions = useMemo(
    () => listCatalogKindChipOptions(listBrowserArticles()),
    [catalogRevision],
  );

  const effectiveWidthMin =
    widthMin != null ? widthMin : width != null ? width : null;
  const effectiveWidthMax =
    widthMax != null ? widthMax : width != null ? width : null;

  const filtered = useMemo(() => {
    const allowed = new Set(categoriesForCatalogueTab(catalogueTab));
    return searchBrowserArticles({
      codeQuery,
      textQuery,
      widthMin: effectiveWidthMin,
      widthMax: effectiveWidthMax,
      priceMin,
      priceMax,
      priceBasis,
      projectOverrides: projectPriceBook,
      taxPct: offerTaxPct,
      currencyCode: offerCurrency,
      kinds: kindChips,
    }).filter((a) => {
      if (!allowed.has(a.category)) return false;
      if (a.category !== category) return false;
      if (favouritesFilter === "user" && !favorites.has(a.code)) return false;
      if (
        favouritesFilter === "shared" &&
        !sharedFavorites.codes.has(a.code)
      ) {
        return false;
      }
      if (
        favouritesFilter === "any" &&
        !favorites.has(a.code) &&
        !sharedFavorites.codes.has(a.code)
      ) {
        return false;
      }
      if (unitType && a.unitType !== unitType) return false;
      if (purpose && a.purpose !== purpose) return false;
      if (drawers != null && a.drawers !== drawers) return false;
      if (doors != null && a.doors !== doors) return false;
      if (heightFilter != null && a.height !== heightFilter) return false;
      if (depthFilter != null && a.depth !== depthFilter) return false;
      if (
        bottomFrontFilter != null &&
        (a.mountZMm == null || a.mountZMm !== bottomFrontFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [
    catalogRevision,
    catalogueTab,
    category,
    codeQuery,
    textQuery,
    favouritesFilter,
    favorites,
    sharedFavorites,
    unitType,
    purpose,
    drawers,
    doors,
    heightFilter,
    depthFilter,
    bottomFrontFilter,
    effectiveWidthMin,
    effectiveWidthMax,
    priceMin,
    priceMax,
    priceBasis,
    projectPriceBook,
    offerTaxPct,
    offerCurrency,
    priceBook,
    kindChips,
  ]);

  const hasActiveDeepFilters =
    Boolean(codeQuery.trim()) ||
    Boolean(textQuery.trim()) ||
    favouritesFilter !== "off" ||
    unitType != null ||
    purpose != null ||
    drawers != null ||
    doors != null ||
    width != null ||
    widthMin != null ||
    widthMax != null ||
    heightFilter != null ||
    depthFilter != null ||
    bottomFrontFilter != null ||
    priceMin != null ||
    priceMax != null ||
    kindChips.length > 0;

  const clearDeepFilters = () => {
    setCodeQuery("");
    setTextQuery("");
    setFavouritesFilter("off");
    setUnitType(null);
    setPurpose(null);
    setDrawers(null);
    setDoors(null);
    setWidth(null);
    setWidthMin(null);
    setWidthMax(null);
    setHeightFilter(null);
    setDepthFilter(null);
    setBottomFrontFilter(null);
    setPriceMin(null);
    setPriceMax(null);
    setPriceBasis("net");
    setKindChips([]);
  };

  const toggleKindChip = (kind: SceneObjectKind) => {
    setKindChips((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
  };

  const onWidthPreset = (v: number | null) => {
    setWidth(v);
    if (v == null) return;
    // Preset locks both ends of the range to the discrete width.
    setWidthMin(null);
    setWidthMax(null);
  };

  const onWidthMinChange = (raw: string) => {
    setWidth(null);
    const n = Number.parseInt(raw, 10);
    setWidthMin(raw.trim() === "" || !Number.isFinite(n) ? null : n);
  };

  const onWidthMaxChange = (raw: string) => {
    setWidth(null);
    const n = Number.parseInt(raw, 10);
    setWidthMax(raw.trim() === "" || !Number.isFinite(n) ? null : n);
  };

  const onPriceMinChange = (raw: string) => {
    const t = raw.trim();
    if (t === "") {
      setPriceMin(null);
      return;
    }
    const n = Number(t);
    setPriceMin(Number.isFinite(n) ? n : null);
  };

  const onPriceMaxChange = (raw: string) => {
    const t = raw.trim();
    if (t === "") {
      setPriceMax(null);
      return;
    }
    const n = Number(t);
    setPriceMax(Number.isFinite(n) ? n : null);
  };

  const compareRows = useMemo(
    () =>
      buildCatalogCompareRows(compareCodes, {
        resolveArticle: resolveBrowserArticle,
        projectOverrides: projectPriceBook,
        taxPct: offerTaxPct,
        currencyCode: offerCurrency,
        userFavourites: favorites,
        sharedFavourites: sharedFavorites.codes,
      }),
    [
      compareCodes,
      catalogRevision,
      projectPriceBook,
      offerTaxPct,
      offerCurrency,
      favorites,
      sharedFavorites,
      priceBook,
    ],
  );

  const selectedArticle =
    filtered.find((a) => a.code === selectedCode) ??
    resolveBrowserArticle(selectedCode ?? "") ??
    null;

  const priceBookInfo = useMemo(() => {
    if (!selectedArticle) return null;
    return getBrowserArticlePriceBookInfo(selectedArticle.code, {
      projectOverrides: projectPriceBook,
      taxPct: offerTaxPct,
      currencyCode: offerCurrency,
    });
  }, [
    selectedArticle,
    projectPriceBook,
    offerTaxPct,
    offerCurrency,
    priceBook,
  ]);

  useEffect(() => {
    if (!selectedArticle || !priceBookInfo) {
      setPriceBookDraft("");
      return;
    }
    const active =
      priceBookScope === "project"
        ? projectPriceBook[selectedArticle.code]
        : priceBook.overrides[selectedArticle.code];
    setPriceBookDraft(
      active != null
        ? String(active)
        : priceBookInfo.net != null
          ? String(priceBookInfo.net)
          : "",
    );
  }, [
    selectedArticle?.code,
    priceBookScope,
    projectPriceBook,
    priceBook,
    priceBookInfo?.net,
  ]);

  const canReplace = Boolean(scene.selectedId && selectedArticle);
  const hasPlacedInstance = selectedArticle
    ? scene.objects.some((o) => o.sku === selectedArticle.code)
    : false;

  const toggleFavorite = (code: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      saveCatalogFavorites(next);
      return next;
    });
  };

  const toggleSharedFavorite = (code: string) => {
    setSharedFavorites((prev) => {
      const nextCodes = new Set(prev.codes);
      if (nextCodes.has(code)) nextCodes.delete(code);
      else nextCodes.add(code);
      const next = {
        name: prev.name || DEFAULT_SHARED_FAVORITES_NAME,
        codes: nextCodes,
      };
      saveSharedCatalogFavorites(next);
      return next;
    });
  };

  const cycleFavouritesFilter = () => {
    setFavouritesFilter((prev) => {
      if (prev === "off") return "user";
      if (prev === "user") return "shared";
      if (prev === "shared") return "any";
      return "off";
    });
  };

  const onExportFavourites = () => {
    const doc = buildCatalogFavouritesExport(favorites, sharedFavorites);
    const ok = downloadCatalogFavouritesJson(doc);
    showToast(
      ok
        ? "Favourites JSON downloaded (hand-share; no cloud sync)"
        : "Favourites export failed",
    );
  };

  const onImportFavouritesFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCatalogFavouritesExport(JSON.parse(text) as unknown);
      if (!parsed) {
        showToast("Invalid favourites JSON");
        return;
      }
      applyCatalogFavouritesExport(parsed);
      setFavorites(new Set(parsed.user));
      setSharedFavorites({
        name: parsed.shared.name,
        codes: new Set(parsed.shared.codes),
      });
      showToast(
        `Imported favourites (${parsed.user.length} user · ${parsed.shared.codes.length} shared)`,
      );
    } catch {
      showToast("Favourites import failed");
    }
  };

  const onApplyPriceBookOverride = () => {
    if (!selectedArticle) return;
    const n = Number.parseFloat(priceBookDraft.trim());
    if (!Number.isFinite(n) || n < 0) {
      showToast("Enter a valid unit price ≥ 0");
      return;
    }
    if (priceBookScope === "project") {
      setOfferPriceBookOverride(selectedArticle.code, n);
      showToast(`Project price-book: ${selectedArticle.code} → ${n}`);
    } else {
      const next = setCatalogPriceBookOverride(selectedArticle.code, n);
      setPriceBook(next);
      showToast(`Shop price-book: ${selectedArticle.code} → ${n}`);
    }
  };

  const onClearPriceBookOverride = () => {
    if (!selectedArticle) return;
    if (priceBookScope === "project") {
      setOfferPriceBookOverride(selectedArticle.code, null);
      showToast(`Cleared project override for ${selectedArticle.code}`);
    } else {
      const next = clearCatalogPriceBookOverride(selectedArticle.code);
      setPriceBook(next);
      showToast(`Cleared shop override for ${selectedArticle.code}`);
    }
  };

  const placeOrPrompt = (article: CatalogArticle, mode: AssocPlaceMode) => {
    const rule = getAssociationRule(article.code);
    if (rule && rule.children.length > 0) {
      setAssocRequest({ article, rule, mode });
      return;
    }
    if (mode === "replace") {
      replaceSelectedWithCatalog(article);
      showToast(`Replaced with ${article.code}`);
    } else {
      const id = addCatalogArticle(article, { wallPlacement });
      const clashes = checkClashesAfterPlace([id]);
      showToast(
        clashes.length
          ? `Placed ${article.code} — ${clashToastMessage(clashes)}`
          : `Placed ${article.code}`,
      );
    }
  };

  const onAdd = () => {
    if (!selectedArticle) return;
    placeOrPrompt(selectedArticle, "add");
  };

  const onReplace = () => {
    if (!selectedArticle) return;
    placeOrPrompt(selectedArticle, "replace");
  };

  const onAssocConfirm = (lines: AssociatedProductLine[]) => {
    if (!assocRequest) return;
    const { article, mode } = assocRequest;
    if (mode === "replace") {
      replaceSelectedWithCatalog(article, { associatedProducts: lines });
      showToast(
        `Replaced with ${article.code} (+${lines.length} associated)`,
      );
    } else {
      const id = addCatalogArticle(article, { associatedProducts: lines, wallPlacement });
      const clashes = checkClashesAfterPlace([id]);
      showToast(
        clashes.length
          ? `Placed ${article.code} (+${lines.length} assoc.) — ${clashToastMessage(clashes)}`
          : `Placed ${article.code} (+${lines.length} associated)`,
      );
    }
    setAssocRequest(null);
  };

  const onCenter = () => {
    if (!selectedArticle) return;
    centerOnCatalogArticle(selectedArticle);
  };

  const onToggleComparePin = (code: string) => {
    const result = toggleCatalogCompareCode(code);
    if (!result.ok) {
      showToast(
        result.reason?.startsWith("max")
          ? `Compare tray full (${CATALOG_COMPARE_MAX} max)`
          : "Could not pin for compare",
      );
      return;
    }
    const pinned = result.codes.includes(code);
    showToast(
      pinned
        ? `Compare pin ${code} (${result.codes.length}/${CATALOG_COMPARE_MAX})`
        : `Removed ${code} from compare`,
    );
  };

  const onPlaceCompareWinner = () => {
    const code = compareWinner ?? compareCodes[0];
    if (!code) return;
    const article = resolveBrowserArticle(code);
    if (!article) {
      showToast(`Unknown article ${code}`);
      return;
    }
    setSelectedCode(code);
    placeOrPrompt(article, "add");
  };

  const onAddAllCompareToQuote = () => {
    if (!compareCodes.length) return;
    const placed: string[] = [];
    for (const code of compareCodes) {
      const article = resolveBrowserArticle(code);
      if (!article) continue;
      const id = addCatalogArticle(article, { wallPlacement });
      placed.push(id);
    }
    if (!placed.length) {
      showToast("No compare articles to place");
      return;
    }
    const clashes = checkClashesAfterPlace(placed);
    showToast(
      clashes.length
        ? `Placed ${placed.length} compare articles — ${clashToastMessage(clashes)}`
        : `Placed ${placed.length} compare articles (quote lines from scene)`,
    );
  };

  const statusLabel = catalogReady
    ? `${catalogArticleCount} · ${catalogSource}`
    : "loading…";

  return (
    <div className="wf-browser wf-browser-classic" id="browser-tab-panel">
      {assocRequest ? (
        <AssociatedProductsPlaceDialog
          request={assocRequest}
          onCancel={() => setAssocRequest(null)}
          onConfirm={onAssocConfirm}
        />
      ) : null}
      {compareOpen ? (
        <CatalogCompareDialog
          rows={compareRows}
          winnerCode={compareWinner}
          persistLocal={comparePersist}
          onClose={() => setCatalogCompareOpen(false)}
          onClear={() => {
            clearCatalogCompare();
            showToast("Compare cleared");
          }}
          onRemove={(code) => {
            removeCatalogCompareCode(code);
          }}
          onSelectWinner={(code) => setCatalogCompareWinner(code)}
          onPlaceWinner={onPlaceCompareWinner}
          onAddAllToQuote={onAddAllCompareToQuote}
          onTogglePersist={(persist) => {
            setCatalogComparePersistLocal(persist);
            showToast(
              persist
                ? "Compare pins will persist in localStorage"
                : "Compare pins session-only",
            );
          }}
        />
      ) : null}
      <div className="wf-browser-advanced" hidden>
      <StyleLibraryBrowserSection />
      <div
        className="wf-catalogue-tabs"
        role="tablist"
        aria-label="Catalogue tabs"
      >
        {CATALOGUE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`catalogue-tab-${t.id}`}
            className={
              catalogueTab === t.id
                ? "wf-catalogue-tab active"
                : "wf-catalogue-tab"
            }
            aria-selected={catalogueTab === t.id}
            onClick={() => setCatalogueTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        <span
          className="wf-catalogue-status"
          id="catalog-access-status"
          title="ProductAccess"
        >
          {statusLabel}
        </span>
      </div>
      </div>

      <div className="wf-cat-strip" role="tablist" aria-label="Catalog categories">
        {tabCategories.map((c) => {
          const count = categoryCounts[c.id];
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              id={`cat-${c.id}`}
              className={
                category === c.id ? "wf-cat-btn active" : "wf-cat-btn"
              }
              aria-selected={category === c.id}
              title={`${c.label} (${count})`}
              aria-label={`${c.label}, ${count} articles`}
              data-count={count}
              onClick={() => setCategory(c.id)}
            >
              <CategoryIcon kind={c.icon} />
              <span className="wf-cat-count" aria-hidden>
                {count}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className="wf-cat-btn wf-cat-layout"
          id="btn-catalog-layout"
          title="Grid layout"
          aria-label="Grid layout"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
            <rect x="3" y="3" width="7" height="7" fill="currentColor" />
            <rect x="14" y="3" width="7" height="7" fill="currentColor" />
            <rect x="3" y="14" width="7" height="7" fill="currentColor" />
            <rect x="14" y="14" width="7" height="7" fill="currentColor" />
          </svg>
        </button>
      </div>

      <label className="wf-supplier" htmlFor="catalog-supplier">
        <span className="wf-field-label">Suppliers</span>
        <select id="catalog-supplier" defaultValue={CATALOG_SUPPLIER}>
          <option value={CATALOG_SUPPLIER}>{CATALOG_SUPPLIER}</option>
        </select>
      </label>

            <div className="wf-search-block" id="catalog-code-search-row">
        <div className="wf-search-label-row">
          <span className="wf-field-label">Product code Search</span>
          <span className="wf-article-count" id="catalog-article-count">
            {filtered.length} articles
          </span>
        </div>
        <div className="wf-search-row">
          <input
            id="catalog-code-search"
            type="search"
            value={codeQuery}
            onChange={(e) => setCodeQuery(e.target.value)}
            aria-label="Product code search"
            data-testid="catalog-code-search"
          />
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-code-filter"
            title="Filter by code"
            aria-label="Filter by code"
          >
            ▽
          </button>
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-code-more"
            title="Options"
            aria-label="Code search options"
          >
            ⋮
          </button>
        </div>
      </div>

      <div className="wf-search-block" id="catalog-text-search-row">
        <div className="wf-search-label-row">
          <span className="wf-field-label">Search text</span>
        </div>
        <div className="wf-search-row">
          <input
            id="catalog-text-search"
            type="search"
            value={textQuery}
            onChange={(e) => setTextQuery(e.target.value)}
            aria-label="Search text"
            data-testid="catalog-text-search"
          />
          <button
            type="button"
            className={
              textQuery.trim() ? "wf-icon-btn active" : "wf-icon-btn"
            }
            id="btn-text-filter"
            title="Text filter"
            aria-label="Text filter"
            aria-pressed={Boolean(textQuery.trim())}
          >
            ▽
          </button>
          <button
            type="button"
            className={
              favouritesFilter !== "off" ? "wf-icon-btn active" : "wf-icon-btn"
            }
            id="btn-favorites-only"
            title={`Favourites filter: ${favouritesFilter}`}
            aria-label={`Favourites-only filter: ${favouritesFilter}`}
            aria-pressed={favouritesFilter !== "off"}
            data-favourites-filter={favouritesFilter}
            data-testid="btn-favorites-only"
            onClick={cycleFavouritesFilter}
          >
            ★
          </button>
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-catalog-clear-filters"
            title="Clear Browser search and filters"
            aria-label="Clear catalog filters"
            data-testid="btn-catalog-clear-filters"
            disabled={!hasActiveDeepFilters}
            onClick={clearDeepFilters}
          >
            ✕
          </button>
        </div>
        <div className="wf-browser-advanced" hidden>
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-favourites-export"
            title="Export favourites JSON (hand-share)"
            aria-label="Export favourites"
            onClick={onExportFavourites}
          >
            ⇓
          </button>
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-favourites-import"
            title="Import favourites JSON"
            aria-label="Import favourites"
            onClick={() => favouritesImportRef.current?.click()}
          >
            ⇑
          </button>
          <input
            ref={favouritesImportRef}
            id="favourites-import-input"
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={(e) => {
              void onImportFavouritesFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <div className="wf-browser-advanced" hidden>
      <div
        className="wf-kind-chips"
        id="catalog-kind-chips"
        role="group"
        aria-label="Filter by article kind"
        data-testid="catalog-kind-chips"
      >
        {kindChipOptions.map((kind) => {
          const active = kindChips.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              id={`catalog-kind-chip-${kind}`}
              className={
                active ? "wf-kind-chip active" : "wf-kind-chip"
              }
              aria-pressed={active}
              data-kind={kind}
              data-testid={`catalog-kind-chip-${kind}`}
              onClick={() => toggleKindChip(kind)}
            >
              {catalogBrowserKindLabel(kind)}
            </button>
          );
        })}
      </div>

      <div
        className="wf-search-row wf-width-range-row"
        id="catalog-width-range-row"
        data-testid="catalog-width-range"
      >
        <label className="wf-width-range-label" htmlFor="catalog-width-min">
          Width
        </label>
        <input
          id="catalog-width-min"
          type="number"
          min={0}
          step={10}
          inputMode="numeric"
          placeholder="Min"
          value={widthMin ?? ""}
          onChange={(e) => onWidthMinChange(e.target.value)}
          aria-label="Minimum width mm"
          data-testid="catalog-width-min"
        />
        <span className="wf-width-range-sep" aria-hidden>
          –
        </span>
        <input
          id="catalog-width-max"
          type="number"
          min={0}
          step={10}
          inputMode="numeric"
          placeholder="Max"
          value={widthMax ?? ""}
          onChange={(e) => onWidthMaxChange(e.target.value)}
          aria-label="Maximum width mm"
          data-testid="catalog-width-max"
        />
        <span className="cad-muted wf-width-range-unit" id="catalog-width-unit">
          mm
        </span>
      </div>

      <div
        className="wf-search-row wf-width-range-row wf-price-range-row"
        id="catalog-price-range-row"
        data-testid="catalog-price-range"
      >
        <label className="wf-width-range-label" htmlFor="catalog-price-basis">
          Price
        </label>
        <select
          id="catalog-price-basis"
          className="wf-price-basis-select"
          value={priceBasis}
          onChange={(e) =>
            setPriceBasis(
              e.target.value === "list" ? "list" : "net",
            )
          }
          aria-label="Price filter basis list or net"
          data-testid="catalog-price-basis"
        >
          <option value="net">Net</option>
          <option value="list">List</option>
        </select>
        <input
          id="catalog-price-min"
          type="number"
          min={0}
          step={1}
          inputMode="decimal"
          placeholder="Min"
          value={priceMin ?? ""}
          onChange={(e) => onPriceMinChange(e.target.value)}
          aria-label="Minimum price"
          data-testid="catalog-price-min"
        />
        <span className="wf-width-range-sep" aria-hidden>
          –
        </span>
        <input
          id="catalog-price-max"
          type="number"
          min={0}
          step={1}
          inputMode="decimal"
          placeholder="Max"
          value={priceMax ?? ""}
          onChange={(e) => onPriceMaxChange(e.target.value)}
          aria-label="Maximum price"
          data-testid="catalog-price-max"
        />
        <span
          className="cad-muted wf-width-range-unit"
          id="catalog-price-unit"
        >
          {currencySymbol(offerCurrency)}
        </span>
      </div>

      <p className="cad-muted wf-fav-honesty" id="catalog-favourites-honesty">
        {FAVOURITES_HONESTY_NOTE}
      </p>

      <MacroLibraryPanel idPrefix="catalog" />
      </div>

      <button
        type="button"
        className="wf-attrs-toggle"
        id="btn-toggle-attrs"
        onClick={() => setShowAttrs((v) => !v)}
      >
        {showAttrs ? "∨ Hide all attributes" : "› Show all attributes"}
      </button>

      {showAttrs ? (
        <div className="wf-attrs" id="catalog-attributes">
          <div className="wf-browser-advanced" hidden>
            <AttrLinks
              label="Type"
              options={CATALOG_UNIT_TYPES}
              value={unitType}
              onChange={setUnitType}
            />
            <AttrLinks
              label="Purpose for"
              options={CATALOG_PURPOSES}
              value={purpose}
              onChange={setPurpose}
            />
          </div>
          <AttrLinks
            label="Drawers"
            options={[0, 1, 2, 3, 4, 5] as const}
            value={drawers}
            onChange={setDrawers}
            format={(n) => (n === 0 ? "None" : String(n))}
          />
          <AttrLinks
            label="Doors"
            options={[0, 1, 2, 3] as const}
            value={doors}
            onChange={setDoors}
            format={(n) => (n === 0 ? "None" : String(n))}
          />
          <AttrLinks
            label="Width"
            options={CATALOG_WIDTHS}
            value={width}
            onChange={onWidthPreset}
          />
          <div className="wf-attr-row wf-attr-inputs">
            <label className="wf-attr-label" htmlFor="catalog-height-filter">
              Height:
            </label>
            <input
              id="catalog-height-filter"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={heightFilter ?? ""}
              onChange={(e) => {
                const t = e.target.value.trim();
                if (t === "") {
                  setHeightFilter(null);
                  return;
                }
                const n = Number.parseInt(t, 10);
                setHeightFilter(Number.isFinite(n) ? n : null);
              }}
              aria-label="Height mm"
            />
          </div>
          <div className="wf-attr-row wf-attr-inputs">
            <label className="wf-attr-label" htmlFor="catalog-depth-filter">
              Depth:
            </label>
            <input
              id="catalog-depth-filter"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={depthFilter ?? ""}
              onChange={(e) => {
                const t = e.target.value.trim();
                if (t === "") {
                  setDepthFilter(null);
                  return;
                }
                const n = Number.parseInt(t, 10);
                setDepthFilter(Number.isFinite(n) ? n : null);
              }}
              aria-label="Depth mm"
            />
          </div>
          <div className="wf-attr-row wf-attr-inputs">
            <label
              className="wf-attr-label"
              htmlFor="catalog-bottom-front-filter"
            >
              Height bottom front:
            </label>
            <input
              id="catalog-bottom-front-filter"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={bottomFrontFilter ?? ""}
              onChange={(e) => {
                const t = e.target.value.trim();
                if (t === "") {
                  setBottomFrontFilter(null);
                  return;
                }
                const n = Number.parseInt(t, 10);
                setBottomFrontFilter(Number.isFinite(n) ? n : null);
              }}
              aria-label="Height bottom front mm"
              title="Filters articles that expose mountZMm (bottom-front height). Empty = no filter."
            />
          </div>
        </div>
      ) : null}

      <div className="wf-browser-advanced" hidden>
      <button
        type="button"
        className="wf-attrs-toggle"
        id="btn-toggle-pricebook"
        onClick={() => setShowPriceBook((v) => !v)}
      >
        {showPriceBook ? "∨ Hide price-book" : "› Show price-book"}
      </button>

      {showPriceBook && selectedArticle && priceBookInfo ? (
        <div className="wf-pricebook" id="catalog-pricebook-panel">
          <div className="wf-pricebook-header">
            <strong id="pricebook-article-code">{selectedArticle.code}</strong>
            <span className="cad-muted" id="pricebook-currency">
              {priceBookInfo.currencyCode}
            </span>
          </div>
          <dl className="wf-pricebook-grid" id="pricebook-info">
            <div>
              <dt>List</dt>
              <dd id="pricebook-list">
                {formatPriceBookAmount(
                  priceBookInfo.list,
                  currencySymbol(priceBookInfo.currencyCode),
                )}
              </dd>
            </div>
            <div>
              <dt>Net</dt>
              <dd id="pricebook-net">
                {formatPriceBookAmount(
                  priceBookInfo.net,
                  currencySymbol(priceBookInfo.currencyCode),
                )}
              </dd>
            </div>
            <div>
              <dt>Gross</dt>
              <dd id="pricebook-gross">
                {formatPriceBookAmount(
                  priceBookInfo.gross,
                  currencySymbol(priceBookInfo.currencyCode),
                )}
              </dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd id="pricebook-source">{priceBookInfo.source}</dd>
            </div>
          </dl>
          <div className="wf-pricebook-edit">
            <label className="wf-pricebook-scope" htmlFor="pricebook-scope">
              <span className="visually-hidden">Override scope</span>
              <select
                id="pricebook-scope"
                value={priceBookScope}
                onChange={(e) =>
                  setPriceBookScope(
                    e.target.value === "project" ? "project" : "shop",
                  )
                }
              >
                <option value="shop">Shop (localStorage)</option>
                <option value="project">Project offer</option>
              </select>
            </label>
            <input
              id="pricebook-unit-input"
              type="number"
              min={0}
              step="0.01"
              value={priceBookDraft}
              onChange={(e) => setPriceBookDraft(e.target.value)}
              aria-label="Unit price override"
              placeholder="Unit price"
            />
            <button
              type="button"
              className="wf-footer-text"
              id="btn-pricebook-apply"
              onClick={onApplyPriceBookOverride}
            >
              Set
            </button>
            <button
              type="button"
              className="wf-footer-text"
              id="btn-pricebook-clear"
              onClick={onClearPriceBookOverride}
            >
              Clear
            </button>
          </div>
          <p className="cad-muted wf-pricebook-honesty" id="pricebook-honesty">
            {PRICE_BOOK_HONESTY_NOTE}
          </p>
        </div>
      ) : null}

            </div>

<div className="wf-card-grid" id="catalog-card-grid">
        {filtered.length === 0 ? (
          <p className="cad-muted wf-empty">No matching articles</p>
        ) : (
          filtered.map((a) => (
            <article
              key={a.code}
              className={
                selectedCode === a.code
                  ? "wf-card selected"
                  : "wf-card"
              }
              id={`catalog-card-${a.code}`}
              onClick={() => setSelectedCode(a.code)}
              onDoubleClick={() => placeOrPrompt(a, "add")}
            >
              <div className="wf-card-chrome">
                <button
                  type="button"
                  className={
                    favorites.has(a.code)
                      ? "wf-card-star active"
                      : "wf-card-star"
                  }
                  id={`fav-${a.code}`}
                  aria-label="User favorite"
                  title="User favourite"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(a.code);
                  }}
                >
                  ★
                </button>
                <button
                  type="button"
                  className={
                    sharedFavorites.codes.has(a.code)
                      ? "wf-card-pin active"
                      : "wf-card-pin"
                  }
                  id={`shared-fav-${a.code}`}
                  aria-label="Shared shop favourite"
                  title={`${sharedFavorites.name || DEFAULT_SHARED_FAVORITES_NAME}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSharedFavorite(a.code);
                  }}
                >
                  📌
                </button>
                <button
                  type="button"
                  className={
                    compareCodes.includes(a.code)
                      ? "wf-card-compare active"
                      : "wf-card-compare"
                  }
                  id={`compare-pin-${a.code}`}
                  aria-label="Pin for compare"
                  title={`Pin for side-by-side compare (max ${CATALOG_COMPARE_MAX})`}
                  aria-pressed={compareCodes.includes(a.code)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleComparePin(a.code);
                  }}
                >
                  ⇄
                </button>
                {a.badge ? (
                  <span className="wf-card-badge" aria-hidden />
                ) : null}
                <button
                  type="button"
                  className="wf-card-more"
                  id={`more-${a.code}`}
                  aria-label="Article menu"
                  onClick={(e) => e.stopPropagation()}
                >
                  ⋮
                </button>
              </div>
              <ArticleThumb article={a} />
              <div className="wf-card-actions">
                <button
                  type="button"
                  className="wf-icon-btn"
                  id={`info-${a.code}`}
                  title={a.description}
                  aria-label="Info"
                  onClick={(e) => e.stopPropagation()}
                >
                  i
                </button>
                <button
                  type="button"
                  className="wf-icon-btn"
                  id={`cart-${a.code}`}
                  title="Add to scene"
                  aria-label="Add"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCode(a.code);
                    placeOrPrompt(a, "add");
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden>
                    <path
                      d="M6 7h15l-1.5 9h-12z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                    <circle cx="9" cy="20" r="1.4" fill="currentColor" />
                    <circle cx="17" cy="20" r="1.4" fill="currentColor" />
                    <path
                      d="M3 4h2l1 3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                  </svg>
                </button>
              </div>
              <div className="wf-card-meta">
                <strong className="wf-card-code">{a.code}</strong>
                <span className="wf-card-desc">{a.description}</span>
                <span className="wf-card-dims">
                  w: {a.width}, h: {a.height}, d: {a.depth}
                </span>
                {hasAssociationRule(a.code) ? (
                  <span
                    className="wf-card-assoc"
                    id={`assoc-badge-${a.code}`}
                    title="Has mandatory / optional associated products"
                  >
                    +assoc
                  </span>
                ) : null}
              </div>
            </article>
          ))
        )}
      </div>

      {compareCodes.length > 0 ? (
        <div className="wf-compare-tray" id="catalog-compare-tray">
          <div className="wf-compare-tray-codes">
            <span className="wf-compare-tray-label">
              Compare {compareCodes.length}/{CATALOG_COMPARE_MAX}
            </span>
            {compareCodes.map((code) => (
              <button
                key={code}
                type="button"
                className={
                  compareWinner === code
                    ? "wf-compare-chip active"
                    : "wf-compare-chip"
                }
                id={`compare-tray-chip-${code}`}
                title="Select winner / open compare"
                onClick={() => {
                  setCatalogCompareWinner(code);
                  setSelectedCode(code);
                  setCatalogCompareOpen(true);
                }}
              >
                {code}
              </button>
            ))}
          </div>
          <div className="wf-compare-tray-actions">
            <button
              type="button"
              className="wf-footer-text"
              id="btn-compare-open"
              disabled={compareCodes.length < 2}
              onClick={() => setCatalogCompareOpen(true)}
            >
              Open
            </button>
            <button
              type="button"
              className="wf-footer-text"
              id="btn-compare-tray-clear"
              onClick={() => {
                clearCatalogCompare();
                showToast("Compare cleared");
              }}
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      <footer className="wf-browser-footer" id="catalog-browser-footer">
        <div className="wf-footer-utils">
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-catalog-info"
            title={`ProductAccess · ${listBrowserArticles().length} articles`}
            aria-label="Info"
          >
            i
          </button>
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-catalog-refresh"
            title="Refresh"
            aria-label="Refresh"
            onClick={() => ensureCatalogAccessStarted()}
          >
            ↻
          </button>
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-catalog-settings"
            title="Feature flags / entitlement (local)"
            aria-label="Settings"
            onClick={() => {
              useFeatureFlagsStore.getState().openSettings();
            }}
          >
            ☰
          </button>
          <button
            type="button"
            className="wf-icon-btn"
            id="btn-catalog-delivery"
            title="Delivery"
            aria-label="Delivery"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
              <path
                d="M3 7h11v10H3zM14 10h4l3 3v4h-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <circle cx="7" cy="18.5" r="1.5" fill="currentColor" />
              <circle cx="17" cy="18.5" r="1.5" fill="currentColor" />
            </svg>
          </button>
        </div>
        <div className="wf-footer-actions">
          <button
            type="button"
            className="wf-footer-text"
            id="btn-catalog-center"
            disabled={!hasPlacedInstance}
            onClick={onCenter}
          >
            Center
          </button>
          <button
            type="button"
            className="wf-footer-text"
            id="btn-catalog-replace"
            disabled={!canReplace}
            onClick={onReplace}
          >
            Replace
          </button>
          <button
            type="button"
            className="wf-footer-add"
            id="btn-catalog-add"
            disabled={!selectedArticle}
            onClick={onAdd}
          >
            Add
          </button>
        </div>
      </footer>
    </div>
  );
}

function PicklistTab() {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const rows = useMemo(() => rollupBom(scene), [scene]);
  const hardwareLines = useMemo(
    () => buildHardwareFittingLines(scene),
    [scene],
  );
  const hardwareRollup = useMemo(
    () => rollupHardwareFittings(hardwareLines),
    [hardwareLines],
  );
  const picklistArticles = useMemo(() => {
    const articles: CatalogArticle[] = [];
    for (const r of rows) {
      for (let i = 0; i < r.qty; i += 1) {
        const a = resolveBrowserArticle(r.code);
        if (a) articles.push(a);
      }
    }
    return articles;
  }, [rows]);

  const onQtyChange = (code: string, raw: string) => {
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 0) return;
    const ok = setPicklistQtyForCode(code, n, resolveBrowserArticle);
    if (ok) showToast(`Qty ${code} → ${n}`);
  };

  return (
    <div className="wf-picklist" id="picklist-tab-panel">
      <div className="wf-bom-header">
        <h3>BOM / Picklist</h3>
        <div className="wf-bom-actions">
          <button
            type="button"
            className="wf-footer-text"
            id="btn-bom-export-csv"
            disabled={rows.length === 0}
            onClick={() => exportBomCsv(scene)}
          >
            Export CSV
          </button>
        </div>
      </div>

      <MacroLibraryPanel
        idPrefix="picklist"
        picklistArticles={picklistArticles}
      />

      {rows.length === 0 ? (
        <p className="cad-muted">No articles in project</p>
      ) : (
        <table className="cad-obj-table" id="picklist-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Qty</th>
              <th>Kind</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.code}
                id={`picklist-${r.code}`}
                onClick={() => {
                  const match = scene.objects.find(
                    (o) => (o.sku ?? o.id) === r.code,
                  );
                  if (match) setSelectedId(match.id);
                }}
              >
                <td>{r.code}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="wf-qty-input"
                    id={`picklist-qty-${r.code}`}
                    value={r.qty}
                    aria-label={`Quantity for ${r.code}`}
                    onChange={(e) => onQtyChange(r.code, e.target.value)}
                  />
                </td>
                <td>{r.kind}</td>
                <td>{r.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <section
        className="cad-covering-panel wf-hardware-pack"
        id="hardware-fittings-pack-panel"
      >
        <div className="wf-bom-header">
          <h3>Hardware / fittings</h3>
          <div className="wf-bom-actions">
            <button
              type="button"
              className="wf-footer-text"
              id="btn-hardware-export-csv"
              disabled={hardwareLines.length === 0}
              onClick={() => {
                const name = exportHardwareFittingsCsv(scene);
                showToast(`Downloaded ${name}`);
              }}
            >
              CSV
            </button>
            <button
              type="button"
              className="wf-footer-text"
              id="btn-hardware-export-sheet"
              disabled={hardwareLines.length === 0}
              onClick={() => {
                const name = exportHardwareFittingsSheet(scene);
                showToast(`Downloaded ${name}`);
              }}
            >
              Sheet
            </button>
            <button
              type="button"
              className="wf-footer-text"
              id="btn-hardware-print"
              disabled={hardwareLines.length === 0}
              onClick={() => printHardwareFittingsSheet(scene)}
            >
              Print…
            </button>
          </div>
        </div>
        <p className="cad-muted cad-covering-panel-hint" id="hardware-pack-honesty">
          {HARDWARE_FITTINGS_HONESTY} Qtys include per-cabinet overrides when
          set. Separate from materials BOM / quote.
        </p>
        {hardwareRollup.length === 0 ? (
          <p className="cad-muted" id="hardware-pack-empty">
            No hinge / runner / leg / connector lines yet.
          </p>
        ) : (
          <table className="cad-obj-table" id="hardware-pack-table">
            <thead>
              <tr>
                <th>Kind</th>
                <th>Code</th>
                <th>Qty</th>
                <th>Parents</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {hardwareRollup.map((r) => (
                <tr key={`${r.kind}-${r.code}`} id={`hardware-row-${r.code}`}>
                  <td>{HARDWARE_FITTING_KIND_LABELS[r.kind]}</td>
                  <td>{r.code}</td>
                  <td>{r.qty}</td>
                  <td>{r.parentCount}</td>
                  <td>{r.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function WallFinishEditor({ wall }: { wall: Wall }) {
  const scene = useCadScene();
  const inRoomDefinition = useWorkflow((state) => state.stage === "room");
  const showToast = usePerspectiveStore((s) => s.showToast);
  const room = scene.roomFinishes ?? createDefaultRoomFinishes();
  const finish = wallFinish(wall, room);
  const hasOverride = wallHasFinishOverride(wall);
  const [cat, setCat] = useState<"paint" | "tile" | "all">("all");
  const presets = listWallAssignablePresets(cat);
  const resolvedColor = finishColor(finish);
  const fw = wall.falseWall ?? (wall.boundary === "partition"
    ? { construction: "stud" as const, depthPreviewMm: 40 }
    : null);

  return (
    <div className="cad-props" id="wall-finish-editor">
      <div className="cad-props-name">{wall.name}</div>
      {inRoomDefinition ? (
        <label className="cad-field">
          <span>Wall role</span>
          <select
            id="wall-boundary-select"
            value={wall.boundary ?? "perimeter"}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "partition") {
                convertSelectedToFalseWall();
                setWallBoundary(wall.id, "partition");
              } else {
                setWallBoundary(
                  wall.id,
                  value === "virtual" ? "virtual" : undefined,
                );
                if (value === "perimeter" || value === "virtual") {
                  updateFalseWall(wall.id, { falseWall: null });
                }
              }
            }}
          >
            <option value="perimeter">Perimeter wall</option>
            <option value="virtual">Open-plan boundary</option>
            <option value="partition">Interior / false wall</option>
          </select>
        </label>
      ) : null}
      {fw && wall.boundary === "partition" ? (
        <div className="cad-false-wall-props" id="false-wall-props">
          <p className="cad-muted" id="false-wall-honesty">
            Local false wall / partition — not manufacturer room libraries.
          </p>
          <label className="cad-field">
            <span>Construction</span>
            <select
              id="prop-false-wall-construction"
              value={fw.construction}
              onChange={(e) =>
                updateFalseWall(wall.id, {
                  falseWall: {
                    construction: e.target.value as
                      | "stud"
                      | "block"
                      | "panel",
                  },
                })
              }
            >
              <option value="stud">Stud / drywall</option>
              <option value="block">Block / masonry</option>
              <option value="panel">Panel / board</option>
            </select>
          </label>
          <label className="cad-field">
            <span>Thickness (mm)</span>
            <input
              id="prop-false-wall-thickness"
              type="number"
              min={20}
              step={5}
              value={wall.thickness}
              onChange={(e) => {
                const n = Math.round(Number(e.target.value));
                if (Number.isFinite(n)) updateFalseWall(wall.id, { thickness: n });
              }}
            />
          </label>
          <label className="cad-field">
            <span>Height (mm)</span>
            <input
              id="prop-false-wall-height"
              type="number"
              min={100}
              step={10}
              value={wall.height}
              onChange={(e) => {
                const n = Math.round(Number(e.target.value));
                if (Number.isFinite(n)) updateFalseWall(wall.id, { height: n });
              }}
            />
          </label>
          <label className="cad-field">
            <span>Depth preview (mm)</span>
            <input
              id="prop-false-wall-depth"
              type="number"
              min={0}
              step={5}
              value={fw.depthPreviewMm ?? 0}
              onChange={(e) => {
                const n = Math.round(Number(e.target.value));
                if (Number.isFinite(n)) {
                  updateFalseWall(wall.id, {
                    falseWall: { depthPreviewMm: Math.max(0, n) },
                  });
                }
              }}
            />
          </label>
          <button
            type="button"
            className="cad-btn"
            id="btn-false-wall-place-offset"
            onClick={() => openFalseWallDialog()}
          >
            Place parallel false wall…
          </button>
        </div>
      ) : null}
      <p className="cad-muted">
        Per-wall paint / tile finish (overrides room walls)
      </p>
      <dl className="cad-kv compact" id="wall-finish-readout">
        <div>
          <dt>Thickness</dt>
          <dd>{wall.thickness} mm</dd>
        </div>
        <div>
          <dt>Height</dt>
          <dd>{wall.height} mm</dd>
        </div>
        <div>
          <dt>Finish</dt>
          <dd>
            <span
              className="cad-finish-dot"
              style={{ background: resolvedColor }}
              aria-hidden
            />
            {materialLabel(finish.materialId)}
          </dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd id="wall-finish-source">
            {hasOverride ? "Wall override" : "Room default"}
          </dd>
        </div>
      </dl>
      <div className="wf-attr-row" id="wall-finish-cat-row" role="tablist">
        {(["all", "paint", "tile"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            id={`wall-finish-cat-${c}`}
            className={cat === c ? "wf-attr-link active" : "wf-attr-link"}
            aria-selected={cat === c}
            onClick={() => setCat(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="cad-finish-swatches" id="wall-finish-swatches" role="list">
        {presets.map((p) => {
          const active =
            finish.materialId === p.id &&
            (!hasOverride || !wall.finish?.color);
          return (
            <button
              key={p.id}
              type="button"
              role="listitem"
              id={`wall-finish-${p.id}`}
              className={
                active ? "cad-finish-swatch active" : "cad-finish-swatch"
              }
              title={p.name}
              style={{ background: p.color }}
              aria-pressed={active}
              onClick={() => {
                setWallFinish(wall.id, { materialId: p.id });
                showToast(`${wall.name} → ${p.name}`);
              }}
            >
              <span className="cad-finish-swatch-code">
                {p.category.slice(0, 3)}
              </span>
            </button>
          );
        })}
      </div>
      <label className="cad-field" id="wall-finish-color-field">
        <span>Color override</span>
        <input
          id="wall-finish-color"
          type="color"
          value={resolvedColor}
          title="Optional albedo override for this wall"
          onChange={(e) => {
            const ok = setWallFinishColor(wall.id, e.target.value);
            if (ok) showToast(`Wall color → ${e.target.value}`);
          }}
        />
      </label>
      {hasOverride ? (
        <div className="wf-attr-row" id="wall-finish-actions">
          <button
            type="button"
            className="wf-footer-text"
            id="btn-wall-finish-clear-color"
            onClick={() => {
              setWallFinishColor(wall.id, null);
              showToast("Cleared wall color override");
            }}
          >
            Clear color
          </button>
          <button
            type="button"
            className="wf-footer-text"
            id="btn-wall-finish-clear"
            onClick={() => {
              setWallFinish(wall.id, null);
              showToast("Wall uses room default finish");
            }}
          >
            Use room default
          </button>
        </div>
      ) : (
        <p className="cad-muted" id="wall-finish-room-hint">
          Using room wall finish — pick a swatch to override this wall only
        </p>
      )}
    </div>
  );
}

function TileAreaEditor() {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const tile = getSelectedTileArea();
  if (!tile) return null;
  const presets = listMaterialPresets("tile");
  const floor = isFloorTile(tile);
  const surface = tileSurfaceOf(tile);
  const polyCount = tile.polygon?.length ?? 0;

  return (
    <div className="cad-props" id="tile-area-editor">
      <div className="cad-props-name">{tile.name}</div>
      <p className="cad-muted">
        Tile area · {surface}
        {polyCount >= 3 ? ` · free-draw (${polyCount} verts)` : " · rectangle"}
      </p>
      <dl className="cad-kv compact">
        {!floor ? (
          <div>
            <dt>Along</dt>
            <dd>{Math.round(tile.alongMm)} mm</dd>
          </div>
        ) : (
          <div>
            <dt>Origin X</dt>
            <dd>{Math.round(tile.alongMm)} mm</dd>
          </div>
        )}
        <div>
          <dt>W × H</dt>
          <dd>
            {Math.round(tile.widthMm)} × {Math.round(tile.heightMm)} mm
          </dd>
        </div>
        <div>
          <dt>{floor ? "Thickness" : "Z / depth"}</dt>
          <dd>
            {floor
              ? `${Math.round(tile.depthMm)} mm`
              : `${Math.round(tile.zMm)} / ${Math.round(tile.depthMm)} mm`}
          </dd>
        </div>
      </dl>
      {!floor && polyCount < 3 ? (
        <label className="cad-field">
          <span>Height mm</span>
          <input
            id="tile-prop-height"
            type="number"
            min={50}
            step={10}
            value={Math.round(tile.heightMm)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n) || n < 50) return;
              updateTileArea(tile.id, { heightMm: Math.round(n) });
            }}
          />
        </label>
      ) : null}
      <label className="cad-field">
        <span>{floor ? "Thickness mm" : "Depth mm"}</span>
        <input
          id="tile-prop-depth"
          type="number"
          min={1}
          step={1}
          value={Math.round(tile.depthMm)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n) || n < 1) return;
            updateTileArea(tile.id, { depthMm: Math.round(n) });
          }}
        />
      </label>
      <div className="cad-finish-swatches" id="tile-finish-swatches" role="list">
        {presets.map((p) => {
          const active = tile.finish.materialId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="listitem"
              id={`tile-finish-${p.id}`}
              className={
                active ? "cad-finish-swatch active" : "cad-finish-swatch"
              }
              title={p.name}
              style={{ background: p.color }}
              aria-pressed={active}
              onClick={() =>
                updateTileArea(tile.id, { finish: { materialId: p.id } })
              }
            >
              <span className="cad-finish-swatch-code">
                {p.category.slice(0, 3)}
              </span>
            </button>
          );
        })}
      </div>
      <p className="cad-muted">
        Textures are simple color/pattern presets — not photoreal material graphs.
      </p>
      <button
        type="button"
        className="wf-footer-text"
        id="btn-tile-remove"
        onClick={() => {
          removeTileArea(tile.id);
          showToast("Tile area removed");
        }}
      >
        Remove tile area
      </button>
      <p className="cad-muted">
        {floor
          ? "Floor tile"
          : `Wall: ${
              scene.walls.find((w) => w.id === tile.wallId)?.name ?? tile.wallId
            }`}
      </p>
    </div>
  );
}

function CeilingHeightZoneEditor() {
  const showToast = usePerspectiveStore((s) => s.showToast);
  const zone = getSelectedCeilingHeightZone();
  if (!zone) return null;
  const w = Math.round(zone.maxX - zone.minX);
  const d = Math.round(zone.maxY - zone.minY);
  const heightPresets = [2100, 2400, 2500, 2700, 3000] as const;

  return (
    <div
      className="cad-props"
      id="ceiling-height-zone-editor"
      data-testid="ceiling-height-zone-editor"
    >
      <div className="cad-props-name">
        {zone.label?.trim() || "Ceiling height zone"}
      </div>
      <p className="cad-muted">
        Flat height region · drag / corner handles on plan · 3D underside follows
      </p>
      <p className="cad-muted" id="ceil-zone-honesty">
        {CEILING_HEIGHT_ZONES_HONESTY}
      </p>
      <dl className="cad-kv compact">
        <div>
          <dt>Origin</dt>
          <dd>
            {Math.round(zone.minX)} / {Math.round(zone.minY)} mm
          </dd>
        </div>
        <div>
          <dt>W × D</dt>
          <dd>
            {w} × {d} mm
          </dd>
        </div>
      </dl>
      <label className="cad-field">
        <span>Height mm</span>
        <input
          id="ceil-zone-prop-height"
          data-testid="ceil-zone-prop-height"
          type="number"
          min={1800}
          max={6000}
          step={10}
          value={Math.round(zone.heightMm)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n) || n < 1800) return;
            updateCeilingHeightZone(zone.id, { heightMm: Math.round(n) });
          }}
        />
      </label>
      <div className="wf-attr-row" id="ceil-zone-height-presets">
        {heightPresets.map((h) => (
          <button
            key={h}
            type="button"
            className={
              Math.round(zone.heightMm) === h
                ? "wf-attr-link active"
                : "wf-attr-link"
            }
            id={`ceil-zone-height-${h}`}
            data-testid={`ceil-zone-height-${h}`}
            onClick={() => {
              updateCeilingHeightZone(zone.id, { heightMm: h });
              showToast(`Zone height → ${h} mm`);
            }}
          >
            {h}
          </button>
        ))}
      </div>
      <label className="cad-field">
        <span>Label</span>
        <input
          id="ceil-zone-prop-label"
          data-testid="ceil-zone-prop-label"
          type="text"
          value={zone.label ?? ""}
          placeholder={`${Math.round(zone.heightMm)} mm`}
          onChange={(e) => {
            const v = e.target.value;
            updateCeilingHeightZone(zone.id, {
              label: v.trim() ? v : undefined,
            });
          }}
        />
      </label>
      <div className="wf-attr-row" id="ceil-zone-rect-edits">
        <label className="cad-field">
          <span>Min X</span>
          <input
            id="ceil-zone-prop-minx"
            type="number"
            step={10}
            value={Math.round(zone.minX)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n)) return;
              updateCeilingHeightZone(zone.id, { minX: Math.round(n) });
            }}
          />
        </label>
        <label className="cad-field">
          <span>Min Y</span>
          <input
            id="ceil-zone-prop-miny"
            type="number"
            step={10}
            value={Math.round(zone.minY)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n)) return;
              updateCeilingHeightZone(zone.id, { minY: Math.round(n) });
            }}
          />
        </label>
        <label className="cad-field">
          <span>Max X</span>
          <input
            id="ceil-zone-prop-maxx"
            type="number"
            step={10}
            value={Math.round(zone.maxX)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n)) return;
              updateCeilingHeightZone(zone.id, { maxX: Math.round(n) });
            }}
          />
        </label>
        <label className="cad-field">
          <span>Max Y</span>
          <input
            id="ceil-zone-prop-maxy"
            type="number"
            step={10}
            value={Math.round(zone.maxY)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n)) return;
              updateCeilingHeightZone(zone.id, { maxY: Math.round(n) });
            }}
          />
        </label>
      </div>
      <div className="wf-attr-row" id="ceil-zone-editor-actions">
        <button
          type="button"
          className="wf-attr-link"
          id="btn-ceil-zone-duplicate"
          data-testid="btn-ceil-zone-duplicate"
          onClick={() => {
            const id = duplicateCeilingHeightZone(zone.id);
            showToast(id ? "Ceiling height zone duplicated" : "Duplicate failed");
          }}
        >
          Duplicate
        </button>
        <button
          type="button"
          className="wf-footer-text"
          id="btn-ceil-zone-remove"
          data-testid="btn-ceil-zone-remove"
          onClick={() => {
            removeCeilingHeightZone(zone.id);
            showToast("Ceiling height zone removed");
          }}
        >
          Remove height zone
        </button>
      </div>
    </div>
  );
}

function WallFeatureEditor() {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const feat = getSelectedWallFeature();
  if (!feat) return null;
  const presets = listMaterialPresets("wall");
  const articles = wallFeatureCatalogArticles(feat.kind);

  return (
    <div className="cad-props" id="wall-feature-editor">
      <div className="cad-props-name">{feat.name}</div>
      <p className="cad-muted">{WALL_FEATURE_KIND_LABELS[feat.kind]}</p>
      <dl className="cad-kv compact">
        <div>
          <dt>Along</dt>
          <dd>{Math.round(feat.alongMm)} mm</dd>
        </div>
        <div>
          <dt>W × H</dt>
          <dd>
            {Math.round(feat.widthMm)} × {Math.round(feat.heightMm)} mm
          </dd>
        </div>
        <div>
          <dt>Z / depth</dt>
          <dd>
            {Math.round(feat.zMm)} / {Math.round(feat.depthMm)} mm
          </dd>
        </div>
        <div>
          <dt>SKU</dt>
          <dd>{feat.sku ?? "—"}</dd>
        </div>
      </dl>
      {feat.kind === "featurePanel" ? (
        <>
          <label className="cad-field">
            <span>Width mm</span>
            <input
              id="wf-prop-width"
              type="number"
              min={50}
              step={10}
              value={Math.round(feat.widthMm)}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isFinite(n) || n < 50) return;
                updateWallFeature(feat.id, { widthMm: Math.round(n) });
              }}
            />
          </label>
          <label className="cad-field">
            <span>Height mm</span>
            <input
              id="wf-prop-height"
              type="number"
              min={50}
              step={10}
              value={Math.round(feat.heightMm)}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isFinite(n) || n < 50) return;
                updateWallFeature(feat.id, { heightMm: Math.round(n) });
              }}
            />
          </label>
        </>
      ) : (
        <label className="cad-field">
          <span>
            {feat.kind === "wallSkirting"
              ? "Skirting height mm"
              : "Profile height mm"}
          </span>
          <input
            id="wf-prop-profile-h"
            type="number"
            min={10}
            step={5}
            value={Math.round(feat.heightMm)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n) || n < 10) return;
              updateWallFeature(feat.id, {
                heightMm: Math.round(n),
                ...(feat.kind === "wallSkirting" ? { zMm: 0 } : {}),
              });
            }}
          />
        </label>
      )}
      {feat.kind !== "wallSkirting" ? (
        <label className="cad-field">
          <span>Height from floor (Z) mm</span>
          <input
            id="wf-prop-z"
            type="number"
            min={0}
            step={10}
            value={Math.round(feat.zMm)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n) || n < 0) return;
              updateWallFeature(feat.id, { zMm: Math.round(n) });
            }}
          />
        </label>
      ) : (
        <p className="cad-muted" id="wf-wall-skirting-floor-note">
          Wall skirting sits on the floor (Z = 0); height/depth/finish are
          independent of cabinet toe-kick covering.
        </p>
      )}
      <label className="cad-field">
        <span>Profile depth mm</span>
        <input
          id="wf-prop-depth"
          type="number"
          min={2}
          step={1}
          value={Math.round(feat.depthMm)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n) || n < 2) return;
            updateWallFeature(feat.id, { depthMm: Math.round(n) });
          }}
        />
      </label>
      <div className="cad-covering-panel" id="wf-catalog-panel">
        <div className="cad-covering-panel-title">Finish / accessory code</div>
        <p className="cad-muted cad-covering-panel-hint">
          Assign a catalogue SKU so the feature appears on BOM / quote lines.
        </p>
        <label className="cad-field">
          <span>Catalogue code</span>
          <select
            id="prop-wf-code"
            value={feat.sku ?? ""}
            onChange={(e) => {
              const code = e.target.value;
              if (!code) return;
              const ok = assignWallFeatureCodeToSelected(code);
              showToast(
                ok
                  ? `Assigned wall-feature code ${code}`
                  : "Could not assign code",
              );
            }}
          >
            <option value="">Select article…</option>
            {articles.map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} — {a.description}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="cad-finish-swatches" id="wf-finish-swatches" role="list">
        {presets.map((p) => {
          const active = feat.finish.materialId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="listitem"
              id={`wf-finish-${p.id}`}
              className={
                active ? "cad-finish-swatch active" : "cad-finish-swatch"
              }
              title={p.name}
              style={{ background: p.color }}
              aria-pressed={active}
              onClick={() =>
                updateWallFeature(feat.id, {
                  finish: { materialId: p.id },
                  color: p.color,
                })
              }
            >
              <span className="cad-finish-swatch-code">
                {p.category.slice(0, 3)}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="wf-footer-text"
        id="btn-wf-remove"
        onClick={() => {
          removeWallFeature(feat.id);
          showToast("Wall feature removed");
        }}
      >
        Remove {WALL_FEATURE_KIND_LABELS[feat.kind].toLowerCase()}
      </button>
      <p className="cad-muted">
        Wall:{" "}
        {scene.walls.find((w) => w.id === feat.wallId)?.name ?? feat.wallId}
      </p>
    </div>
  );
}

function MaterialLibraryTab() {
  const scene = useCadScene();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const ceilingZoneDraftHeightMm = useEditStore(
    (s) => s.ceilingZoneDraftHeightMm,
  );
  const setCeilingZoneDraftHeightMm = useEditStore(
    (s) => s.setCeilingZoneDraftHeightMm,
  );
  const room = scene.roomFinishes ?? createDefaultRoomFinishes();
  const [filter, setFilter] = useState<MaterialApplyTarget | "all">("all");
  const [tileH, setTileH] = useState(String(DEFAULT_TILE_BAND_HEIGHT_MM));
  const [tileD, setTileD] = useState(String(DEFAULT_TILE_DEPTH_MM));
  const selectedCount =
    scene.selectedIds?.length || (scene.selectedId ? 1 : 0);
  const selectedWallId =
    scene.walls.find((w) => w.id === scene.selectedId)?.id ??
    (scene.walls.some((w) => w.id === scene.activeWallId)
      ? scene.activeWallId
      : null);
  const wallOverrideCount = scene.walls.filter(wallHasFinishOverride).length;

  const presets =
    filter === "all" ? [...MATERIAL_LIBRARY] : listMaterialPresets(filter);

  const applyPreset = (
    materialId: MaterialPresetId,
    target: "selection" | "walls" | "floor" | "ceiling" | "wall",
  ) => {
    if (target === "selection") {
      const n = applyMaterialToSelection(materialId);
      showToast(
        n > 0
          ? `Applied ${materialLabel(materialId)} to ${n} object${n === 1 ? "" : "s"}`
          : "Select objects to apply material",
      );
      return;
    }
    if (target === "wall") {
      const wallId = selectedWallId;
      if (!wallId) {
        showToast("Select a wall first");
        return;
      }
      setWallFinish(wallId, { materialId });
      const wallName =
        scene.walls.find((w) => w.id === wallId)?.name ?? wallId;
      showToast(`${wallName} → ${materialLabel(materialId)}`);
      return;
    }
    setRoomSurfaceFinish(target, { materialId });
    showToast(`Room ${target} → ${materialLabel(materialId)}`);
  };

  return (
    <div className="wf-materials-tab" id="materials-tab-panel">
      <section className="cad-panel" id="room-finishes-panel">
        <h3>Room finishes</h3>
        <p className="cad-muted">
          Room-global wall / floor / ceiling defaults. Per-wall overrides
          below take precedence on plan and elevation.
        </p>
        <dl className="cad-kv compact" id="room-finish-readout">
          <div>
            <dt>Walls</dt>
            <dd>
              <span
                className="cad-finish-dot"
                style={{ background: finishColor(room.walls) }}
              />
              {materialLabel(room.walls.materialId)}
            </dd>
          </div>
          <div>
            <dt>Floor</dt>
            <dd>
              <span
                className="cad-finish-dot"
                style={{ background: finishColor(room.floor) }}
              />
              {materialLabel(room.floor.materialId)}
            </dd>
          </div>
          <div>
            <dt>Ceiling</dt>
            <dd>
              <span
                className="cad-finish-dot"
                style={{ background: finishColor(room.ceiling) }}
              />
              {materialLabel(room.ceiling.materialId)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="cad-panel" id="per-wall-finishes-panel">
        <h3>Per-wall finishes</h3>
        <p className="cad-muted">
          Assign paint or tile to one wall without changing room defaults or
          tile areas. {wallOverrideCount} override
          {wallOverrideCount === 1 ? "" : "s"} active.
        </p>
        <ul className="cad-wall-finish-list" id="per-wall-finish-list">
          {scene.walls.map((wall) => {
            const wf = wallFinish(wall, room);
            const overridden = wallHasFinishOverride(wall);
            const selected = wall.id === selectedWallId;
            return (
              <li
                key={wall.id}
                className={
                  selected
                    ? "cad-wall-finish-row selected"
                    : "cad-wall-finish-row"
                }
                id={`per-wall-row-${wall.id}`}
              >
                <button
                  type="button"
                  className="cad-wall-finish-select"
                  id={`per-wall-select-${wall.id}`}
                  title={`Select ${wall.name}`}
                  onClick={() => setSelectedId(wall.id)}
                >
                  <span
                    className="cad-finish-dot"
                    style={{ background: finishColor(wf) }}
                    aria-hidden
                  />
                  <span className="cad-wall-finish-name">{wall.name}</span>
                  <span className="cad-muted cad-wall-finish-meta">
                    {materialLabel(wf.materialId)}
                    {overridden ? " · override" : " · room"}
                  </span>
                </button>
                {overridden ? (
                  <button
                    type="button"
                    className="wf-footer-text"
                    id={`per-wall-clear-${wall.id}`}
                    onClick={() => {
                      setWallFinish(wall.id, null);
                      showToast(`${wall.name} → room default`);
                    }}
                  >
                    Clear
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="wf-attr-row" id="per-wall-finish-actions">
          <button
            type="button"
            className="wf-attr-link"
            id="btn-per-wall-clear-all"
            disabled={wallOverrideCount === 0}
            onClick={() => {
              const n = clearAllWallFinishOverrides();
              showToast(
                n > 0
                  ? `Cleared ${n} wall finish override${n === 1 ? "" : "s"}`
                  : "No wall overrides",
              );
            }}
          >
            Clear all overrides
          </button>
        </div>
      </section>

      <section className="cad-panel" id="sloping-ceiling-panel">
        <h3>Sloping ceiling</h3>
        <p className="cad-muted">
          Single or dual pitch with angle or rise/run. Syncs plan, elevation,
          and perspective.
        </p>
        {(() => {
          const sc = scene.slopingCeiling ?? getSlopingCeiling();
          return (
            <>
              <dl className="cad-kv compact" id="sloping-ceiling-readout">
                <div>
                  <dt>Mode</dt>
                  <dd>{sc.mode}</dd>
                </div>
                <div>
                  <dt>Pitch</dt>
                  <dd>
                    {sc.mode === "flat" ? "—" : pitchRiseRunLabel(sc)}
                  </dd>
                </div>
                <div>
                  <dt>High wall</dt>
                  <dd>{sc.highWallId ?? "—"}</dd>
                </div>
              </dl>
              <div className="wf-attr-row" id="sloping-ceiling-modes">
                {(["flat", "single", "dual"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={
                      sc.mode === m ? "wf-attr-link active" : "wf-attr-link"
                    }
                    id={`slope-mode-${m}`}
                    onClick={() => {
                      setCeilingPitchMode(m);
                      showToast(
                        m === "flat"
                          ? "Ceiling set to flat"
                          : `${m} pitch enabled`,
                      );
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="wf-attr-row" id="sloping-ceiling-actions">
                <button
                  type="button"
                  className="wf-attr-link"
                  id="slope-edit-dialog"
                  onClick={() => {
                    const ok = editSlopingCeilingDialog();
                    showToast(ok ? "Ceiling pitch updated" : "Cancelled");
                  }}
                >
                  Edit pitch…
                </button>
                <button
                  type="button"
                  className="wf-attr-link"
                  id="slope-angle-15"
                  disabled={sc.mode === "flat"}
                  onClick={() => {
                    setSlopingCeiling({ angleDeg: 15 });
                    showToast("Pitch → 15°");
                  }}
                >
                  15°
                </button>
                <button
                  type="button"
                  className="wf-attr-link"
                  id="slope-angle-30"
                  disabled={sc.mode === "flat"}
                  onClick={() => {
                    setSlopingCeiling({ angleDeg: 30 });
                    showToast("Pitch → 30°");
                  }}
                >
                  30°
                </button>
              </div>
            </>
          );
        })()}
      </section>

      <section className="cad-panel" id="ceiling-height-zones-panel">
        <h3>Ceiling height zones</h3>
        <p className="cad-muted">
          Draw / drag / resize flat regions on plan. Underside height overrides
          room or sloping pitch inside each rect; persists in .scproj.{" "}
          {(scene.ceilingHeightZones ?? []).length} zone
          {(scene.ceilingHeightZones ?? []).length === 1 ? "" : "s"}.
        </p>
        <p className="cad-muted" id="ceiling-height-zones-honesty">
          {CEILING_HEIGHT_ZONES_HONESTY}
        </p>
        <label className="cad-field" id="ceiling-zone-draft-height-field">
          <span>New zone height mm</span>
          <input
            id="ceiling-zone-draft-height"
            data-testid="ceiling-zone-draft-height"
            type="number"
            min={1800}
            max={6000}
            step={10}
            value={
              ceilingZoneDraftHeightMm ?? Math.round(scene.roomHeightMm)
            }
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n)) return;
              setCeilingZoneDraftHeightMm(Math.round(n));
            }}
          />
        </label>
        <div className="wf-attr-row" id="ceiling-zone-draft-presets">
          {([2100, 2400, 2700] as const).map((h) => (
            <button
              key={h}
              type="button"
              className={
                ceilingZoneDraftHeightMm === h
                  ? "wf-attr-link active"
                  : "wf-attr-link"
              }
              id={`ceiling-zone-draft-${h}`}
              data-testid={`ceiling-zone-draft-${h}`}
              onClick={() => {
                setCeilingZoneDraftHeightMm(h);
                showToast(`Draw height → ${h} mm`);
              }}
            >
              {h}
            </button>
          ))}
        </div>
        <div className="wf-attr-row" id="ceiling-height-zone-actions">
          <button
            type="button"
            className="wf-attr-link"
            id="btn-draw-ceiling-zone"
            data-testid="btn-draw-ceiling-zone"
            onClick={() => {
              useEditStore.getState().beginDrawCeilingZone();
              useEditStore.getState().setViewFocus("plan");
              const h = ceilingZoneDraftHeightMm ?? scene.roomHeightMm;
              showToast(
                `Click two corners for a ${Math.round(h)} mm ceiling height zone`,
              );
            }}
          >
            Draw zone…
          </button>
        </div>
        {(scene.ceilingHeightZones ?? []).length > 0 ? (
          <ul className="cad-wall-finish-list" id="ceiling-height-zone-list">
            {(scene.ceilingHeightZones ?? []).map((z) => {
              const selected = z.id === scene.selectedId;
              return (
                <li
                  key={z.id}
                  className={
                    selected
                      ? "cad-wall-finish-row selected"
                      : "cad-wall-finish-row"
                  }
                  id={`ceiling-zone-row-${z.id}`}
                >
                  <button
                    type="button"
                    className="cad-wall-finish-select"
                    id={`ceiling-zone-select-${z.id}`}
                    onClick={() => setSelectedId(z.id)}
                  >
                    <span className="cad-wall-finish-name">
                      {z.label?.trim() || `${Math.round(z.heightMm)} mm`}
                    </span>
                    <span className="cad-muted cad-wall-finish-meta">
                      {Math.round(z.maxX - z.minX)}×
                      {Math.round(z.maxY - z.minY)} · {Math.round(z.heightMm)}{" "}
                      mm
                    </span>
                  </button>
                  <button
                    type="button"
                    className="wf-footer-text"
                    id={`ceiling-zone-delete-${z.id}`}
                    onClick={() => {
                      removeCeilingHeightZone(z.id);
                      showToast("Ceiling height zone removed");
                    }}
                  >
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      <section className="cad-panel" id="material-library-panel">
        <h3>Material library</h3>
        <div className="wf-attr-row" id="material-filter-row">
          {(
            ["all", "wall", "floor", "ceiling", "tile", "object"] as const
          ).map((f) => (
            <button
              key={f}
              type="button"
              className={
                filter === f ? "wf-attr-link active" : "wf-attr-link"
              }
              id={`mat-filter-${f}`}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="cad-mat-grid" id="material-library-grid" role="list">
          {presets.map((p) => (
            <div
              key={p.id}
              className="cad-mat-card"
              role="listitem"
              id={`mat-card-${p.id}`}
            >
              <button
                type="button"
                className="cad-mat-swatch"
                style={{ background: p.color }}
                title={`${p.name} — click applies to selection`}
                id={`mat-apply-${p.id}`}
                onClick={() => applyPreset(p.id, "selection")}
              />
              <div className="cad-mat-meta">
                <div className="cad-mat-name">{p.name}</div>
                <div className="cad-muted cad-mat-cat">{p.category}</div>
                <div className="cad-mat-actions">
                  {p.appliesTo.includes("wall") ? (
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`mat-walls-${p.id}`}
                      onClick={() => applyPreset(p.id, "walls")}
                    >
                      Walls
                    </button>
                  ) : null}
                  {p.appliesTo.includes("floor") ? (
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`mat-floor-${p.id}`}
                      onClick={() => applyPreset(p.id, "floor")}
                    >
                      Floor
                    </button>
                  ) : null}
                  {p.appliesTo.includes("ceiling") ? (
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`mat-ceil-${p.id}`}
                      onClick={() => applyPreset(p.id, "ceiling")}
                    >
                      Ceiling
                    </button>
                  ) : null}
                  {p.appliesTo.includes("wall") ? (
                    <button
                      type="button"
                      className="wf-footer-text"
                      id={`mat-wall-${p.id}`}
                      onClick={() => applyPreset(p.id, "wall")}
                    >
                      Sel. wall
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="cad-muted">
          Selection: {selectedCount} — click swatch to apply finish/veneer.
        </p>
      </section>

      <section className="cad-panel" id="tile-band-panel">
        <h3>Tile bands & free-draw</h3>
        <p className="cad-muted">
          Auto splash above worktops, or free-draw rect/polygon on plan (floor)
          or elevation (wall).
        </p>
        <div className="cad-props-dims">
          <label className="cad-field">
            <span>Height mm</span>
            <input
              id="tile-band-height"
              type="number"
              min={50}
              step={10}
              value={tileH}
              onChange={(e) => setTileH(e.target.value)}
            />
          </label>
          <label className="cad-field">
            <span>Depth mm</span>
            <input
              id="tile-band-depth"
              type="number"
              min={1}
              step={1}
              value={tileD}
              onChange={(e) => setTileD(e.target.value)}
            />
          </label>
        </div>
        <div className="cad-props-actions">
          <button
            type="button"
            id="btn-tile-auto-bands"
            onClick={() => {
              const h = Number(tileH);
              const d = Number(tileD);
              const n = autoCreateTileBandsAboveWorktops({
                heightMm: Number.isFinite(h) ? h : DEFAULT_TILE_BAND_HEIGHT_MM,
                depthMm: Number.isFinite(d) ? d : DEFAULT_TILE_DEPTH_MM,
                finish: { materialId: "tile-ceramic-white" },
              });
              showToast(
                n > 0
                  ? `Created/updated ${n} tile band${n === 1 ? "" : "s"}`
                  : "No wall-run worktops for tile bands",
              );
            }}
          >
            Auto tiles above worktops
          </button>
          <button
            type="button"
            id="btn-tile-selected-worktop"
            onClick={() => {
              const h = Number(tileH);
              const d = Number(tileD);
              const id = addTileBandAboveSelectedWorktop({
                heightMm: Number.isFinite(h) ? h : DEFAULT_TILE_BAND_HEIGHT_MM,
                depthMm: Number.isFinite(d) ? d : DEFAULT_TILE_DEPTH_MM,
              });
              showToast(
                id
                  ? "Tile band above selected worktop"
                  : "Select a worktop first",
              );
            }}
          >
            Band selected worktop
          </button>
          <button
            type="button"
            id="btn-tile-draw-rect"
            onClick={() => {
              useEditStore.getState().beginDrawTile("rect");
              showToast("Tile rect: plan = floor, elevation = wall");
            }}
          >
            Draw tile rectangle
          </button>
          <button
            type="button"
            id="btn-tile-draw-poly"
            onClick={() => {
              useEditStore.getState().beginDrawTile("poly");
              showToast("Tile polygon: click verts, Enter to close");
            }}
          >
            Draw tile polygon
          </button>
        </div>
        <p className="cad-muted">
          Tile areas in scene: {(scene.tileAreas ?? []).length}
        </p>
      </section>

      <section className="cad-panel" id="decor-library-panel">
        <h3>Décor library</h3>
        <p className="cad-muted">
          Plants, stools, art, accessories — place as SceneObjects (persist in
          .scproj).
        </p>
        <div className="cad-props-actions cad-decor-list" id="decor-catalogue-list">
          {decorCatalogueArticles().map((a) => (
            <button
              key={a.code}
              type="button"
              id={`btn-decor-place-${a.code}`}
              title={`${a.width}×${a.height}×${a.depth} mm`}
              onClick={() => {
                useEditStore.getState().beginPlaceDecor(a.code);
                showToast(`Click plan to place ${a.description}`);
              }}
            >
              {a.description}
              <span className="cad-muted"> {a.code}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

const SIDEBAR_LABELS: Record<SidebarTab, string> = {
  cursor: "Cursor",
  browser: "Browser",
  materials: "Surfaces",
  picklist: "Picklist",
  cloud: "Cloud",
};

/** Winner reference: Cursor / Browser / Picklist (Surfaces relocated to object props). */
const SIDEBAR_TABS: Record<WorkflowStage, SidebarTab[]> = {
  setup: [],
  room: ["cursor", "browser", "picklist"],
  furnishing: ["cursor", "browser", "picklist"],
  worktops: ["cursor", "browser", "picklist"],
  panels: ["cursor", "browser", "picklist"],
  quote: [],
  delivery: ["cursor", "browser", "picklist", "cloud"],
};

export function RightSidebar() {
  const stage = useWorkflow((state) => state.stage);
  const tabs = SIDEBAR_TABS[stage];
  const [requestedTab, setTab] = useState<SidebarTab | null>(null);
  const panelOpenRequest = useCloudStore((state) => state.panelOpenRequest);
  const showToast = usePerspectiveStore((state) => state.showToast);
  const tab =
    requestedTab && tabs.includes(requestedTab)
      ? requestedTab
      : tabs.includes("browser")
        ? "browser"
        : tabs[0];

  useEffect(() => {
    const onBom = () => setTab("picklist");
    const onHardware = () => {
      setTab("picklist");
      window.setTimeout(() => {
        document
          .getElementById("hardware-fittings-pack-panel")
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }, 50);
    };
    const onCheck = () => setTab("cursor");
    const onHistory = () => {
      setTab("cursor");
      window.setTimeout(() => {
        document
          .getElementById("history-list-panel")
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }, 50);
    };
    const onMaterials = () => {
      /* Surfaces live under object/material controls; keep Cursor as fallback. */
      setTab("cursor");
      usePerspectiveStore
        .getState()
        .showToast("Materials — use selected object properties");
    };
    window.addEventListener("studiocad:open-bom", onBom);
    window.addEventListener("studiocad:open-hardware", onHardware);
    window.addEventListener("studiocad:open-clash", onCheck);
    window.addEventListener("studiocad:open-design-check", onCheck);
    window.addEventListener("studiocad:open-history", onHistory);
    window.addEventListener("studiocad:open-materials", onMaterials);
    return () => {
      window.removeEventListener("studiocad:open-bom", onBom);
      window.removeEventListener("studiocad:open-hardware", onHardware);
      window.removeEventListener("studiocad:open-clash", onCheck);
      window.removeEventListener("studiocad:open-design-check", onCheck);
      window.removeEventListener("studiocad:open-history", onHistory);
      window.removeEventListener("studiocad:open-materials", onMaterials);
    };
  }, []);

  useEffect(() => {
    if (panelOpenRequest > 0 && stage === "delivery" && !denyUnlessFeature("cloud")) setTab("cloud");
  }, [stage, panelOpenRequest]);

  return (
    <aside className="cad-right wf-right" id="cad-right-sidebar">
      <div className="wf-winner-hide-guide">
        <WorkflowSidebarGuide />
      </div>
      <div className="wf-tabs" role="tablist" aria-label="Stage tools">
        {tabs.map((id) => (
          <button
            type="button"
            role="tab"
            key={id}
            id={`tab-${id}`}
            className={tab === id ? "active" : undefined}
            aria-selected={tab === id}
            onClick={() => {
              const denied = id === "cloud" && denyUnlessFeature("cloud");
              if (denied) showToast(denied);
              else setTab(id);
            }}
          >
            {SIDEBAR_LABELS[id]}
          </button>
        ))}
      </div>
      <div className="wf-tab-body">
        {tab === "cursor" ? <CursorTab /> : null}
        {tab === "browser" ? <BrowserTab /> : null}
        {tab === "materials" ? <MaterialLibraryTab /> : null}
        {tab === "picklist" ? <PicklistTab /> : null}
        {tab === "cloud" ? <CloudServicesPanel /> : null}
      </div>
    </aside>
  );
}
