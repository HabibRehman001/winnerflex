import type { ReactNode } from "react";
import {
  cloudStatusLabel,
  cloudStatusTone,
  useCloudStore,
} from "./cloudStore.js";
import { useEditStore, type EditMode, type ViewFocus } from "./editStore.js";
import { openFalseWallDialog } from "./FalseWallDialog.js";
import {
  denyUnlessFeature,
  useFeatureFlagsStore,
} from "./featureFlagsStore.js";
import {
  BUILTIN_LAYER_PRESET_IDS,
  LAYER_PRESET_LABELS,
  type BuiltinLayerPresetId,
} from "./layerPresets.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import { useWorkflow, workflowShowsTool } from "./workflow.js";
import { printWorkflowSheets } from "./WorkflowPanels.js";
import { saveProject } from "./projectStore.js";
import {
  addCeilingLightAt,
  addDoorOnSelectedWall,
  addFloorBeamAt,
  addFloorHatchAt,
  addHandleLeds,
  addNicheFromPreset,
  addNicheOnSelectedWall,
  addCorniceForWallCabinets,
  addLightPelmetsForWallCabinets,
  addPlinthLights,
  addPlinthsUnderBaseCabinets,
  addSkirtingsAlongBaseRuns,
  autoGenerateCoveringRuns,
  deepenThinPlinthsInScene,
  deepenThinSkirtingsInScene,
  syncSkirtingWithPlinthHeightsInScene,
  addSoffitAt,
  addSpotLightAt,
  addUnderCabinetLights,
  addUnderShelfLights,
  addVitrineLights,
  addWallEndFillerForSelection,
  addWallFeatureOnSelectedWall,
  addWallSkirtingOnAllWalls,
  addWallSkirtingOnSelectedWall,
  addWindowOnSelectedWall,
  alignSelectedCabinetsFlushFront,
  alignSelectedCabinetsToWallFace,
  alignSelectedCabinetsFaceAndFlushToWall,
  alignSelectedIslandRun,
  toggleWallFaceAlignRotate,
  useWallFaceAlignRotate,
  applyLayerPreset,
  autoAddKitchenLighting,
  autoFillIslandRunGaps,
  autoFillRunGaps,
  addWorktopCutoutFromAppliance,
  addWorktopCutoutFromPreset,
  addWorktopOnIslandSelection,
  addWorktopSpanningSelection,
  autoAddSideboardsAlongRuns,
  autoCreateTileBandsAboveWorktops,
  autoGenerateWorktopRuns,
  clearAnnotations,
  deleteSelectedWall,
  distributeSelectedCabinetsEqualGaps,
  distributeSelectedIslandRun,
  editSelectedWallLength,
  editSlopingCeilingDialog,
  joinSelectedWalls,
  splitSelectedWall,
  insertFillerBetweenSelection,
  nudgeSelectedByCalculator,
  openHistoryListPanel,
  redo,
  flipSectionLook,
  renumberPositionNumbers,
  resolveOpeningTargetWall,
  toggleAnnotationsLayer,
  generateFittingPlanLite,
  toggleLayerVisible,
  togglePositionNumbersVisible,
  undo,
  cutSelected,
  copySelected,
  pasteClipboard,
  mirrorSelected,
  useCadScene,
  useHistoryFlags,
  updateObjectProps,
  runClashDetection,
  clashToastMessage,
  runDesignCheck,
  designCheckToastMessage,
} from "./sceneStore.js";
import type { InstallSymbolKind } from "./sceneTypes.js";
import { INSTALL_KIND_LABELS } from "./sceneTypes.js";
import { wfIconSrc } from "./wfIcons.js";

type ToolBtn = {
  id: string;
  title: string;
  glyph?: string;
  icon?: ReactNode;
  color?: string;
  mode?: EditMode;
  view?: ViewFocus;
};

function Ico({ children }: { children: ReactNode }) {
  return (
    <svg
      className="cad-tool-svg"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const ICO = {
  back: (
    <Ico>
      <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </Ico>
  ),
  plan: (
    <Ico>
      <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2 6h12M6 2v12" stroke="currentColor" strokeWidth="1" />
    </Ico>
  ),
  grid: (
    <Ico>
      <path
        d="M2 2h12v12H2zM2 6h12M2 10h12M6 2v12M10 2v12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </Ico>
  ),
  scaleChrome: (
    <Ico>
      <path
        d="M2 12h12M2 12V9M14 12V9M5 12V10M8 12V10M11 12V10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M8 2l2.2 5H5.8L8 2z" fill="currentColor" />
    </Ico>
  ),
  swings: (
    <Ico>
      <path
        d="M3 13V3h10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M3 3a9 9 0 0 1 9 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeDasharray="2.5 2"
      />
    </Ico>
  ),
  clearances: (
    <Ico>
      <rect
        x="3"
        y="2"
        width="10"
        height="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <rect
        x="3"
        y="8"
        width="10"
        height="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeDasharray="2.5 2"
      />
    </Ico>
  ),
  elev: (
    <Ico>
      <path d="M2 13h12M3 13V7l5-4 5 4v6" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </Ico>
  ),
  elevSide: (
    <Ico>
      <path d="M3 13h10M4 13V5h8v8" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M4 9h8" stroke="currentColor" strokeWidth="1" />
    </Ico>
  ),
  section: (
    <Ico>
      <path
        d="M2 8h12M4 5l-2 3 2 3M12 5l2 3-2 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  posNum: (
    <Ico>
      <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M6.2 10V6h1.6c.9 0 1.4.4 1.4 1.1S8.7 8.2 7.8 8.2H6.2M6.2 8.2H8" stroke="currentColor" strokeWidth="1.2" />
    </Ico>
  ),
  persp: (
    <Ico>
      <path
        d="M2 11L8 3l6 8H2zM5 11v2h6v-2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  save: (
    <Ico>
      <path
        d="M3 2h8l2 2v10H3V2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M5 2v4h5V2M5 10h6" stroke="currentColor" strokeWidth="1.1" />
    </Ico>
  ),
  print: (
    <Ico>
      <path
        d="M4 6V2h8v4M4 10v4h8v-4M3 6h10v4H3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  undo: (
    <Ico>
      <path
        d="M4 7c2-3 6-3 8 0M4 7l2-2M4 7l2 2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </Ico>
  ),
  redo: (
    <Ico>
      <path
        d="M12 7c-2-3-6-3-8 0M12 7l-2-2M12 7l-2 2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </Ico>
  ),
  history: (
    <Ico>
      <path
        d="M3 4h10M3 8h10M3 12h7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </Ico>
  ),
  toolkit: (
    <Ico>
      <path
        d="M5 11l6-6M4 12l1.5-1.5M10.5 5.5L12 4"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <circle cx="4.5" cy="12.5" r="1.2" fill="currentColor" />
      <path d="M9 3l4 4-1.5 1.5-4-4z" fill="currentColor" opacity="0.85" />
    </Ico>
  ),
  worktop: (
    <Ico>
      <rect
        x="2"
        y="5"
        width="12"
        height="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M4 11v2M12 11v2M3 8h10" stroke="currentColor" strokeWidth="1.1" />
    </Ico>
  ),
  plinth: (
    <Ico>
      <path
        d="M2 12h12M3 12V9h10v3M4 9V7h8v2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  filler: (
    <Ico>
      <path
        d="M3 3h3v10H3zM10 3h3v10h-3zM7 5h2v6H7z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  align: (
    <Ico>
      <path
        d="M2 3h12M4 6h3v7H4zM9 6h3v7H9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  alignWall: (
    <Ico>
      <path
        d="M2 2v12M4 4h3v8H4zM9 4h3v8H9zM13 3h1v10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  alignWallFace: (
    <Ico>
      <path
        d="M2 2v12M13 3h1v10M5 5l3 3-3 3M9 4h3v8H9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  distribute: (
    <Ico>
      <path
        d="M2 3v10M14 3v10M5 5h2v6H5zM9 5h2v6H9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  corner: (
    <Ico>
      <path
        d="M3 3h10v4H7v6H3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  island: (
    <Ico>
      <path
        d="M3 5h10v6H3zM5 4h2v1M9 4h2v1M5 11h2v1M9 11h2v1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  clash: (
    <Ico>
      <path
        d="M3 3h5v5H3zM8 8h5v5H8z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M5 11l6-6" stroke="currentColor" strokeWidth="1.4" />
    </Ico>
  ),
  light: (
    <Ico>
      <circle cx="8" cy="7" r="3" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M8 2v1.2M8 10.8V12M3.5 7H4.7M11.3 7H12.5M4.8 3.8l.9.9M10.3 9.3l.9.9M4.8 10.2l.9-.9M10.3 4.7l.9-.9"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </Ico>
  ),
  spot: (
    <Ico>
      <path
        d="M8 3l2 4H6l2-4zM5 12h6M7 7v5M9 7v5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  underCabLight: (
    <Ico>
      <path
        d="M2 5h12v3H2zM3 11h10M4 11v2M12 11v2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M3 9.5h10" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
    </Ico>
  ),
  worktopCutout: (
    <Ico>
      <rect
        x="2"
        y="4"
        width="12"
        height="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <rect
        x="5"
        y="6"
        width="6"
        height="4"
        fill="currentColor"
        opacity="0.55"
      />
    </Ico>
  ),
  worktopDraw: (
    <Ico>
      <rect
        x="3"
        y="4"
        width="10"
        height="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeDasharray="2 1.5"
      />
    </Ico>
  ),
  tileBand: (
    <Ico>
      <rect
        x="2"
        y="3"
        width="12"
        height="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M2 8h12M6 3v10M10 3v10"
        stroke="currentColor"
        strokeWidth="1"
      />
    </Ico>
  ),
  tileRect: (
    <Ico>
      <rect
        x="3"
        y="3"
        width="10"
        height="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M3 8h10M8 3v10" stroke="currentColor" strokeWidth="1" />
    </Ico>
  ),
  tilePoly: (
    <Ico>
      <path
        d="M8 2l5 4-2 7H5L3 6z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </Ico>
  ),
  decor: (
    <Ico>
      <path
        d="M8 13V7M5 9c0-2 1.5-4 3-5 1.5 1 3 3 3 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="8" cy="5" r="1.4" fill="currentColor" />
    </Ico>
  ),
  slopingCeiling: (
    <Ico>
      <path
        d="M2 12h12M2 12L8 4l6 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  floorBeam: (
    <Ico>
      <rect
        x="2"
        y="7"
        width="12"
        height="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  soffit: (
    <Ico>
      <path
        d="M2 4h12v3H2zM4 7v5M12 7v5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  floorHatch: (
    <Ico>
      <rect
        x="3"
        y="3"
        width="10"
        height="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.1" />
    </Ico>
  ),
  worktopAuto: (
    <Ico>
      <rect
        x="1.5"
        y="5"
        width="5"
        height="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <rect
        x="7"
        y="5"
        width="3.5"
        height="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <rect
        x="11"
        y="5"
        width="3.5"
        height="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path d="M2 5h12" stroke="currentColor" strokeWidth="1.4" />
    </Ico>
  ),
  sideboard: (
    <Ico>
      <rect
        x="2"
        y="7"
        width="12"
        height="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <rect
        x="2"
        y="3"
        width="12"
        height="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M14 4l1.5 1.5L14 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </Ico>
  ),
  zoomIn: (
    <Ico>
      <circle cx="7" cy="7" r="4" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M10 10l3.5 3.5M5.5 7h3M7 5.5v3" stroke="currentColor" strokeWidth="1.3" />
    </Ico>
  ),
  zoomOut: (
    <Ico>
      <circle cx="7" cy="7" r="4" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M10 10l3.5 3.5M5.5 7h3" stroke="currentColor" strokeWidth="1.3" />
    </Ico>
  ),
  zoomFit: (
    <Ico>
      <circle cx="7" cy="7" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M9.5 9.5L13 13M3 3h3M3 3v3M13 3h-3M13 3v3M3 13h3M3 13v-3M13 13h-3M13 13v-3" stroke="currentColor" strokeWidth="1.2" />
    </Ico>
  ),
  text: (
    <Ico>
      <path d="M4 4h8M8 4v9" stroke="currentColor" strokeWidth="1.5" />
    </Ico>
  ),
  comment: (
    <Ico>
      <path
        d="M3 3h10v7H7l-3 3V3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  pen: (
    <Ico>
      <path
        d="M3 13l7-7 3 3-7 7H3v-3zM9.5 6.5l3 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  arrow: (
    <Ico>
      <path d="M3 12L12 3M12 3H7M12 3v5" stroke="currentColor" strokeWidth="1.3" />
    </Ico>
  ),
  measure: (
    <Ico>
      <path d="M2 12L12 2M4 12h-2v-2M12 4V2h-2" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5 9l1-1M7 7l1-1M9 5l1-1" stroke="currentColor" strokeWidth="1.1" />
    </Ico>
  ),
  select: (
    <Ico>
      <path d="M3 2l8 5-3.5 1L6 13z" fill="currentColor" />
    </Ico>
  ),
  move: (
    <Ico>
      <path d="M8 2v12M2 8h12M8 2l-2 2M8 2l2 2M8 14l-2-2M8 14l2-2M2 8l2-2M2 8l2 2M14 8l-2-2M14 8l-2 2" stroke="currentColor" strokeWidth="1.2" fill="none" />
    </Ico>
  ),
  rotate: (
    <Ico>
      <path
        d="M12 6a4.5 4.5 0 1 0 1 3.5M12 6V3M12 6h3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  cloud: (
    <Ico>
      <path
        d="M5 12h7a3 3 0 0 0 .2-6 3.5 3.5 0 0 0-6.7-1A2.5 2.5 0 0 0 5 12z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </Ico>
  ),
  wall: (
    <Ico>
      <path
        d="M2 12h12M3 12V5h10v7M6 5v7M10 5v7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  room: (
    <Ico>
      <rect
        x="2.5"
        y="2.5"
        width="11"
        height="11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  wallLen: (
    <Ico>
      <path
        d="M2 8h12M4 6v4M12 6v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  wallSplit: (
    <Ico>
      <path
        d="M2 8h5M9 8h5M8 3v10M5.5 5.5 8 8l2.5-2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  wallJoin: (
    <Ico>
      <path
        d="M2 8h4M10 8h4M6 5v6M10 5v6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  wallDel: (
    <Ico>
      <path
        d="M3 12h10M4 12V6h8v6M6 4h4M7 8v2M9 8v2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </Ico>
  ),
  door: (
    <Ico>
      <path
        d="M3 14V3h8v11M11 3a8 8 0 0 1 0 11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </Ico>
  ),
  window: (
    <Ico>
      <rect
        x="2.5"
        y="3.5"
        width="11"
        height="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M8 3.5v9M2.5 8h11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      />
    </Ico>
  ),
  niche: (
    <Ico>
      <path
        d="M3 3h10v10H3zM5 5h6v6H5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </Ico>
  ),
  socket: (
    <Ico>
      <rect
        x="3"
        y="3"
        width="10"
        height="10"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <circle cx="6.2" cy="8" r="1" fill="currentColor" />
      <circle cx="9.8" cy="8" r="1" fill="currentColor" />
      <path d="M8 4.5v2" stroke="currentColor" strokeWidth="1.2" />
    </Ico>
  ),
  switch: (
    <Ico>
      <circle
        cx="8"
        cy="8"
        r="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M8 4.5v4l2.5 2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  water: (
    <Ico>
      <path
        d="M8 2.5c-2.5 3.2-4 5.2-4 7.2a4 4 0 0 0 8 0c0-2-1.5-4-4-7.2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  drain: (
    <Ico>
      <circle
        cx="8"
        cy="8"
        r="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M5 5l6 6M11 5l-6 6" stroke="currentColor" strokeWidth="1.3" />
    </Ico>
  ),
  gas: (
    <Ico>
      <path
        d="M8 13c2.2 0 4-1.6 4-3.6 0-2.2-1.6-3.6-2.6-5.2-.4-.7-1.4-.7-1.8 0C6.6 5.8 5 7.2 5 9.4 5 11.4 6.8 13 8 13z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </Ico>
  ),
  refPoint: (
    <Ico>
      <circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 2v3M8 11v3M2 8h3M11 8h3" stroke="currentColor" strokeWidth="1.3" />
    </Ico>
  ),
    installLayer: (
    <Ico>
      <path
        d="M3 4h10v2H3zM3 7h10v2H3zM3 10h10v2H3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <circle cx="12" cy="5" r="1.4" fill="currentColor" />
    </Ico>
  ),
  floorDrain: (
    <Ico>
      <circle
        cx="8"
        cy="8"
        r="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5 5l6 6M11 5l-6 6" stroke="currentColor" strokeWidth="1.1" />
    </Ico>
  ),
  floorSupply: (
    <Ico>
      <circle
        cx="8"
        cy="8"
        r="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M8 4.5v7M5.5 8h5" stroke="currentColor" strokeWidth="1.3" />
    </Ico>
  ),
  extract: (
    <Ico>
      <rect
        x="3"
        y="3"
        width="10"
        height="10"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M5 8h6M8 5v6" stroke="currentColor" strokeWidth="1.2" />
    </Ico>
  ),
  ceilingOutlet: (
    <Ico>
      <circle
        cx="8"
        cy="8"
        r="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeDasharray="2 1.5"
      />
      <circle cx="8" cy="8" r="1.6" fill="currentColor" />
    </Ico>
  ),
  ceilingVent: (
    <Ico>
      <rect
        x="3"
        y="4"
        width="10"
        height="8"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M5 6.5h6M5 8h6M5 9.5h6" stroke="currentColor" strokeWidth="1.1" />
    </Ico>
  ),
  pipe: (
    <Ico>
      <path
        d="M3 11c2-4 3-6 5-6s3 2 5 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="3" cy="11" r="1.4" fill="currentColor" />
      <circle cx="13" cy="11" r="1.4" fill="currentColor" />
    </Ico>
  ),
};

function ToolGroup({
  children,
  id,
}: {
  children: ReactNode;
  id?: string;
}) {
  return (
    <div className="cad-tool-group" id={id}>
      {children}
    </div>
  );
}

function IconBtn({
  t,
  active,
  disabled,
  onClick,
}: {
  t: ToolBtn;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const show = useWorkflow((state) => workflowShowsTool(state.stage, t.id));
  if (!show) return null;
  const wfSrc = wfIconSrc(t.id);
  return (
    <button
      type="button"
      title={t.title}
      id={`tool-${t.id}`}
      className={active ? "cad-tool active" : "cad-tool"}
      disabled={disabled}
      onClick={onClick}
    >
      <span
        className="cad-tool-glyph"
        style={!wfSrc && t.color ? { color: t.color } : undefined}
        aria-hidden
      >
        {wfSrc ? (
          <img className="cad-tool-img" src={wfSrc} alt="" draggable={false} />
        ) : (
          (t.icon ?? t.glyph)
        )}
      </span>
    </button>
  );
}

/**
 * Dense WF 12.6a4–style icon toolbar with grouped actions and purple active state.
 */
export function DrawingToolbar() {
  const mode = useEditStore((s) => s.mode);
  const setMode = useEditStore((s) => s.setMode);
  const viewFocus = useEditStore((s) => s.viewFocus);
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const installPlaceKind = useEditStore((s) => s.installPlaceKind);
  const beginPlaceInstall = useEditStore((s) => s.beginPlaceInstall);
  const beginPlaceReferencePoint = useEditStore((s) => s.beginPlaceReferencePoint);
  const beginPlaceCameraPathPoint = useEditStore(
    (s) => s.beginPlaceCameraPathPoint,
  );
  const beginPlaceRoomObject = useEditStore((s) => s.beginPlaceRoomObject);
  const beginDrawTile = useEditStore((s) => s.beginDrawTile);
  const beginDrawCeilingZone = useEditStore((s) => s.beginDrawCeilingZone);
  const beginPlaceDecor = useEditStore((s) => s.beginPlaceDecor);
  const beginDrawPipe = useEditStore((s) => s.beginDrawPipe);
  const pipeMedia = useEditStore((s) => s.pipeMedia);
  const pipeRoute = useEditStore((s) => s.pipeRoute);
  const pipeDiameterMm = useEditStore((s) => s.pipeDiameterMm);
  const gridVisible = useGlobalSettingsStore((s) => s.gridVisible);
  const setGridVisible = useGlobalSettingsStore((s) => s.setGridVisible);
  const showPlanScaleChrome = useGlobalSettingsStore(
    (s) => s.showPlanScaleChrome,
  );
  const setShowPlanScaleChrome = useGlobalSettingsStore(
    (s) => s.setShowPlanScaleChrome,
  );
  const setPipeMedia = useEditStore((s) => s.setPipeMedia);
  const setPipeRoute = useEditStore((s) => s.setPipeRoute);
  const roomObjectPlace = useEditStore((s) => s.roomObjectPlace);
  const maximized = usePerspectiveStore((s) => s.maximized);
  const toggleMaximized = usePerspectiveStore((s) => s.toggleMaximized);
  const issueCameraCommand = usePerspectiveStore((s) => s.issueCameraCommand);
  const cloudStatus = useCloudStore((s) => s.status);
  const cloudSignedIn = useCloudStore((s) => s.signedIn);
  const cloudUserName = useCloudStore((s) => s.userDisplayName);
  const requestOpenCloudPanel = useCloudStore((s) => s.requestOpenPanel);
  const cloudTone = cloudStatusTone(cloudStatus);
  const { canUndo, canRedo, undoLabel, redoLabel } = useHistoryFlags();
  const scene = useCadScene();
  const wallFaceRotate = useWallFaceAlignRotate();
  const activeStage = useWorkflow((state) => state.stage);
  const selectedObject = scene.objects.find((obj) => obj.id === scene.selectedId);
  const hasWall =
    scene.walls.some((w) => w.id === scene.selectedId) ||
    Boolean(
      scene.activeWallId &&
        scene.walls.some((w) => w.id === scene.activeWallId),
    );
  const canPlaceOpening = Boolean(resolveOpeningTargetWall());

  const focusView = (focus: ViewFocus) => {
    setViewFocus(focus);
    if (focus === "perspective") {
      if (!maximized) toggleMaximized();
      return;
    }
    if (maximized) toggleMaximized();
    if (focus === "plan") {
      window.dispatchEvent(new Event("studiocad:plan-zoom-all"));
    }
  };

  const zoomPlan = (kind: "in" | "out" | "fit") => {
    if (kind === "fit") {
      window.dispatchEvent(new Event("studiocad:plan-zoom-all"));
      issueCameraCommand({ type: "zoom-all" });
      return;
    }
    window.dispatchEvent(
      new Event(
        kind === "in" ? "studiocad:plan-zoom-in" : "studiocad:plan-zoom-out",
      ),
    );
    issueCameraCommand({ type: kind === "in" ? "zoom-in" : "zoom-out" });
  };

  return (
    <div className="cad-iconbar" id="drawing-toolbar" role="toolbar" aria-label="Drawing tools">
      <div className="cad-iconbar-main">


        <ToolGroup id="tool-group-views">
          <IconBtn
            t={{
              id: "view-plan",
              title: "Plan (top-down)",
              icon: ICO.plan,
              color: "#5b4a8a",
              view: "plan",
            }}
            active={viewFocus === "plan" && !maximized}
            onClick={() => focusView("plan")}
          />
          <IconBtn
            t={{
              id: "view-elev-front",
              title: "Front elevation",
              icon: ICO.elev,
              color: "#3d6b9a",
              view: "elevation",
            }}
            active={viewFocus === "elevation" && !maximized}
            onClick={() => focusView("elevation")}
          />
          <IconBtn
            t={{
              id: "view-elev-side",
              title: "Side elevation",
              icon: ICO.elevSide,
              color: "#3d6b9a",
              view: "elevation-side",
            }}
            active={viewFocus === "elevation-side" && !maximized}
            onClick={() => focusView("elevation-side")}
          />
          <IconBtn
            t={{
              id: "view-section",
              title: "Sectional cut view",
              icon: ICO.section,
              color: "#8a4a2a",
              view: "section",
            }}
            active={viewFocus === "section" && !maximized}
            onClick={() => focusView("section")}
          />
          <IconBtn
            t={{
              id: "view-perspective",
              title: "Perspective",
              icon: ICO.persp,
              color: "#2a7a5a",
              view: "perspective",
            }}
            active={viewFocus === "perspective" || maximized}
            onClick={() => focusView("perspective")}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-file">
          <IconBtn
            t={{
              id: "save",
              title: "Save project (.studiocad.json)",
              icon: ICO.save,
              color: "#3a5a8a",
            }}
            onClick={() => saveProject()}
          />
          <IconBtn
            t={{
              id: "print",
              title: "Print",
              icon: ICO.print,
              color: "#6a4a9a",
            }}
            onClick={printWorkflowSheets}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-history">
          <IconBtn
            t={{
              id: "undo",
              title:
                canUndo && undoLabel ? `Undo · ${undoLabel}` : "Undo",
              icon: ICO.undo,
              color: "#c45c26",
            }}
            disabled={!canUndo}
            onClick={() => undo()}
          />
          <IconBtn
            t={{
              id: "redo",
              title:
                canRedo && redoLabel ? `Redo · ${redoLabel}` : "Redo",
              icon: ICO.redo,
              color: "#c45c26",
            }}
            disabled={!canRedo}
            onClick={() => redo()}
          />
          <IconBtn
            t={{
              id: "history",
              title: "History…",
              icon: ICO.history,
              color: "#c45c26",
            }}
            onClick={() => openHistoryListPanel()}
          />
        </ToolGroup>

        <ToolGroup id="tool-group-clipboard">
          <IconBtn
            t={{
              id: "cut",
              title: "Cut selection",
              icon: ICO.copy,
              color: "#3d6b9a",
            }}
            onClick={() => cutSelected()}
          />
          <IconBtn
            t={{
              id: "copy",
              title: "Copy selection",
              icon: ICO.copy,
              color: "#3d6b9a",
            }}
            onClick={() => copySelected()}
          />
          <IconBtn
            t={{
              id: "paste",
              title: "Paste",
              icon: ICO.copy,
              color: "#3d6b9a",
            }}
            onClick={() => pasteClipboard()}
          />
          <IconBtn
            t={{
              id: "mirror",
              title: "Mirror selection",
              icon: ICO.copy,
              color: "#3d6b9a",
            }}
            onClick={() => mirrorSelected()}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-toolkit">
          <IconBtn
            t={{
              id: "worktop-span",
              title: "Add worktop spanning cabinets",
              icon: ICO.worktop,
              color: "#5a6570",
            }}
            onClick={() => {
              const id = addWorktopSpanningSelection();
              usePerspectiveStore
                .getState()
                .showToast(
                  id
                    ? "Added worktop spanning cabinets"
                    : "No base cabinets to span",
                );
            }}
          />
          <IconBtn
            t={{
              id: "worktop-draw",
              title: "Draw worktop rectangle",
              icon: ICO.worktopDraw,
              color: "#5a6570",
              mode: "draw-worktop",
            }}
            active={mode === "draw-worktop"}
            onClick={() => {
              setMode("draw-worktop");
              setViewFocus("plan");
            }}
          />
          <IconBtn
            t={{
              id: "worktop-cutout",
              title:
                "Add sink/hob cut-out (selection, or library: 1 single / 2 double / 3 hob600 / 4 hob750)",
              icon: ICO.worktopCutout,
              color: "#5a6570",
            }}
            onClick={() => {
              const pick = window.prompt(
                "Cut-out: Enter for selection · 1 sink single · 2 sink double · 3 hob 600 · 4 hob 750",
                "",
              );
              if (pick === null) return;
              const trimmed = pick.trim();
              const presetMap: Record<string, string> = {
                "1": "sink-single",
                "2": "sink-double",
                "3": "hob-600",
                "4": "hob-750",
                "sink-single": "sink-single",
                "sink-double": "sink-double",
                "hob-600": "hob-600",
                "hob-750": "hob-750",
              };
              const presetId = trimmed ? presetMap[trimmed] : undefined;
              const result = presetId
                ? addWorktopCutoutFromPreset(presetId)
                : addWorktopCutoutFromAppliance();
              usePerspectiveStore
                .getState()
                .showToast(
                  result.ok
                    ? presetId
                      ? `Added ${presetId} cut-out`
                      : "Added worktop cut-out"
                    : result.reason,
                );
            }}
          />
          <IconBtn
            t={{
              id: "worktop-auto-run",
              title: "Auto-generate worktops along cabinet runs",
              icon: ICO.worktopAuto,
              color: "#5a6570",
            }}
            onClick={() => {
              const { added, blocked } = autoGenerateWorktopRuns();
              usePerspectiveStore
                .getState()
                .showToast(
                  blocked ? "Resolve cabinet overlaps in Furnishing before generating worktops" : added > 0
                    ? `Auto-generated ${added} worktop run${added === 1 ? "" : "s"}`
                    : "No uncovered cabinet runs to cover",
                );
            }}
          />
          <IconBtn
            t={{
              id: "worktop-auto-sideboard",
              title: "Auto sideboard / dovetail strips along worktop runs",
              icon: ICO.sideboard,
              color: "#5a6570",
            }}
            onClick={() => {
              const { added } = autoAddSideboardsAlongRuns();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} sideboard strip${added === 1 ? "" : "s"}`
                    : "No new sideboard edges to add",
                );
            }}
          />
          <IconBtn
            t={{
              id: "tile-auto-bands",
              title: "Auto tile bands above worktops",
              icon: ICO.tileBand,
              color: "#6a8aaa",
            }}
            onClick={() => {
              const n = autoCreateTileBandsAboveWorktops({
                finish: { materialId: "tile-ceramic-white" },
              });
              usePerspectiveStore
                .getState()
                .showToast(
                  n > 0
                    ? `Tile bands: ${n}`
                    : "No wall-run worktops for tile bands",
                );
            }}
          />
          <IconBtn
            t={{
              id: "tile-draw-rect",
              title: "Draw tile rectangle (plan=floor, elevation=wall)",
              icon: ICO.tileRect,
              color: "#6a8aaa",
              mode: "draw-tile-rect",
            }}
            active={mode === "draw-tile-rect"}
            onClick={() => {
              beginDrawTile("rect");
              usePerspectiveStore
                .getState()
                .showToast("Tile rect: plan floor or elevation wall");
            }}
          />
          <IconBtn
            t={{
              id: "tile-draw-poly",
              title: "Free-draw tile polygon (plan=floor, elevation=wall)",
              icon: ICO.tilePoly,
              color: "#6a8aaa",
              mode: "draw-tile-poly",
            }}
            active={mode === "draw-tile-poly"}
            onClick={() => {
              beginDrawTile("poly");
              usePerspectiveStore
                .getState()
                .showToast("Tile polygon: click verts, Enter to close");
            }}
          />
          <IconBtn
            t={{
              id: "place-decor",
              title: "Place décor (plant — click plan)",
              icon: ICO.decor,
              color: "#5a8a6a",
              mode: "place-decor",
            }}
            active={mode === "place-decor"}
            onClick={() => {
              beginPlaceDecor("PLNT-01");
              if (viewFocus !== "plan" && viewFocus !== "perspective") {
                setViewFocus("plan");
              }
              usePerspectiveStore
                .getState()
                .showToast("Click plan to place décor (Room menu for more)");
            }}
          />
          <IconBtn
            t={{
              id: "sloping-ceiling",
              title: "Edit sloping ceiling (pitch / rise·run)",
              icon: ICO.slopingCeiling,
              color: "#6a7a8a",
            }}
            onClick={() => {
              const ok = editSlopingCeilingDialog();
              usePerspectiveStore
                .getState()
                .showToast(ok ? "Ceiling pitch updated" : "Cancelled");
            }}
          />
          <IconBtn
            t={{
              id: "ceiling-height-zone",
              title: "Draw ceiling height zone (flat labeled region)",
              icon: ICO.tileRect,
              color: "#c45c26",
              mode: "draw-ceiling-zone",
            }}
            active={mode === "draw-ceiling-zone"}
            onClick={() => {
              beginDrawCeilingZone();
              if (viewFocus !== "plan") setViewFocus("plan");
              usePerspectiveStore
                .getState()
                .showToast("Click two corners for a flat ceiling height zone");
            }}
          />
          <IconBtn
            t={{
              id: "place-floor-beam",
              title: "Place floor beam",
              icon: ICO.floorBeam,
              color: "#8a8070",
              mode: "place-room-object",
            }}
            active={
              mode === "place-room-object" &&
              roomObjectPlace.surface === "floor" &&
              roomObjectPlace.subtype === "beam"
            }
            onClick={() => {
              beginPlaceRoomObject({ surface: "floor", subtype: "beam" });
              if (viewFocus !== "plan" && viewFocus !== "perspective") {
                setViewFocus("plan");
              }
            }}
          />
          <IconBtn
            t={{
              id: "place-soffit",
              title: "Place soffit",
              icon: ICO.soffit,
              color: "#9a9080",
              mode: "place-room-object",
            }}
            active={
              mode === "place-room-object" &&
              roomObjectPlace.subtype === "soffit"
            }
            onClick={() => {
              beginPlaceRoomObject({ surface: "ceiling", subtype: "soffit" });
              if (viewFocus !== "plan" && viewFocus !== "perspective") {
                setViewFocus("plan");
              }
            }}
          />
          <IconBtn
            t={{
              id: "place-floor-hatch",
              title: "Place floor hatch",
              icon: ICO.floorHatch,
              color: "#5a6570",
              mode: "place-room-object",
            }}
            active={
              mode === "place-room-object" &&
              roomObjectPlace.subtype === "hatch"
            }
            onClick={() => {
              beginPlaceRoomObject({ surface: "floor", subtype: "hatch" });
              if (viewFocus !== "plan") setViewFocus("plan");
            }}
          />
          <IconBtn
            t={{
              id: "add-floor-beam-center",
              title: "Add floor beam at room center",
              icon: ICO.floorBeam,
              color: "#8a8070",
            }}
            onClick={() => {
              addFloorBeamAt();
              usePerspectiveStore.getState().showToast("Added floor beam");
            }}
          />
          <IconBtn
            t={{
              id: "add-soffit-center",
              title: "Add soffit at room center",
              icon: ICO.soffit,
              color: "#9a9080",
            }}
            onClick={() => {
              addSoffitAt();
              usePerspectiveStore.getState().showToast("Added soffit");
            }}
          />
          <IconBtn
            t={{
              id: "add-floor-hatch-center",
              title: "Add floor hatch at room center",
              icon: ICO.floorHatch,
              color: "#5a6570",
            }}
            onClick={() => {
              addFloorHatchAt();
              usePerspectiveStore.getState().showToast("Added floor hatch");
            }}
          />
          <IconBtn
            t={{
              id: "plinths",
              title: "Add plinth runs under base cabinets",
              icon: ICO.plinth,
              color: "#3a3f46",
            }}
            onClick={() => {
              const { added } = addPlinthsUnderBaseCabinets({ asRuns: true });
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} plinth strip${added === 1 ? "" : "s"}`
                    : "No base cabinets need plinths",
                );
            }}
          />
          <IconBtn
            t={{
              id: "plinths-deepen",
              title: "Deepen thin plinths to 150 mm",
              icon: ICO.plinth,
              color: "#1a1d21",
            }}
            onClick={() => {
              const { updated } = deepenThinPlinthsInScene();
              usePerspectiveStore
                .getState()
                .showToast(
                  updated > 0
                    ? `Deepened ${updated} thin plinth${updated === 1 ? "" : "s"}`
                    : "No thin plinths to deepen",
                );
            }}
          />
          <IconBtn
            t={{
              id: "skirtings",
              title: "Add skirting / toe-kick along base runs",
              icon: ICO.plinth,
              color: "#1e3a4a",
            }}
            onClick={() => {
              const { added } = addSkirtingsAlongBaseRuns({
                asRuns: true,
                syncWithPlinthHeight: true,
              });
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} skirting strip${added === 1 ? "" : "s"}`
                    : "No base cabinets need skirting",
                );
            }}
          />
          <IconBtn
            t={{
              id: "skirtings-deepen",
              title: "Deepen thin skirting to 150 mm",
              icon: ICO.plinth,
              color: "#0e2a3a",
            }}
            onClick={() => {
              const { updated } = deepenThinSkirtingsInScene();
              usePerspectiveStore
                .getState()
                .showToast(
                  updated > 0
                    ? `Deepened ${updated} skirting strip${updated === 1 ? "" : "s"}`
                    : "No thin skirting to deepen",
                );
            }}
          />
          <IconBtn
            t={{
              id: "skirtings-sync",
              title: "Sync skirting height with plinth",
              icon: ICO.plinth,
              color: "#2a5a7a",
            }}
            onClick={() => {
              const { updated } = syncSkirtingWithPlinthHeightsInScene();
              usePerspectiveStore
                .getState()
                .showToast(
                  updated > 0
                    ? `Synced ${updated} skirting height${updated === 1 ? "" : "s"}`
                    : "No skirting to sync with plinth",
                );
            }}
          />
          <IconBtn
            t={{
              id: "cornice-runs",
              title: "Add cornice along wall-cabinet runs",
              icon: ICO.plinth,
              color: "#6a7580",
            }}
            onClick={() => {
              const { added } = addCorniceForWallCabinets({ asRuns: true });
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} cornice run${added === 1 ? "" : "s"}`
                    : "No wall cabinets for cornice",
                );
            }}
          />
          <IconBtn
            t={{
              id: "pelmet-runs",
              title: "Add light pelmets along wall-cabinet runs",
              icon: ICO.underCabLight,
              color: "#3a3f46",
            }}
            onClick={() => {
              const { added } = addLightPelmetsForWallCabinets({
                asRuns: true,
              });
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} pelmet run${added === 1 ? "" : "s"}`
                    : "No wall cabinets for light pelmets",
                );
            }}
          />
          <IconBtn
            t={{
              id: "covering-auto",
              title:
                "Auto covering runs (plinth + skirting + cornice + pelmet)",
              icon: ICO.plinth,
              color: "#2a5a7a",
            }}
            onClick={() => {
              const r = autoGenerateCoveringRuns();
              const n =
                r.plinths + r.skirtings + r.cornices + r.pelmets;
              usePerspectiveStore
                .getState()
                .showToast(
                  n > 0
                    ? `Coverings: ${r.plinths} plinth, ${r.skirtings} skirting, ${r.cornices} cornice, ${r.pelmets} pelmet`
                    : "No coverings needed",
                );
            }}
          />
          <IconBtn
            t={{
              id: "filler-between",
              title: "Insert filler between two selected cabinets",
              icon: ICO.filler,
              color: "#5a6570",
            }}
            onClick={() => {
              const r = insertFillerBetweenSelection();
              usePerspectiveStore
                .getState()
                .showToast(
                  r.added > 0
                    ? `Inserted filler (${r.ids.length})`
                    : (r.reason ?? "Could not insert filler"),
                );
            }}
          />
          <IconBtn
            t={{
              id: "filler-auto-run",
              title: "Auto-fill gaps in cabinet run (+ wall ends)",
              icon: ICO.filler,
              color: "#5a6570",
            }}
            onClick={() => {
              const { added } = autoFillRunGaps();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Auto-added ${added} filler${added === 1 ? "" : "s"}`
                    : "No run gaps to fill",
                );
            }}
          />
          <IconBtn
            t={{
              id: "filler-wall-left",
              title: "Wall-end filler (left of selection)",
              icon: ICO.filler,
              color: "#6a7580",
            }}
            onClick={() => {
              const r = addWallEndFillerForSelection("left");
              usePerspectiveStore
                .getState()
                .showToast(
                  r.added > 0
                    ? `Added ${r.added} wall-end filler${r.added === 1 ? "" : "s"}`
                    : (r.reason ?? "No wall-end gap"),
                );
            }}
          />
          <IconBtn
            t={{
              id: "align-flush-front",
              title: "Align cabinets — flush fronts",
              icon: ICO.align,
              color: "#3d6a8a",
            }}
            onClick={() => {
              const { moved } = alignSelectedCabinetsFlushFront();
              usePerspectiveStore
                .getState()
                .showToast(
                  moved > 0
                    ? `Aligned ${moved} cabinet${moved === 1 ? "" : "s"} flush`
                    : "Select 2+ cabinets on a run to align",
                );
            }}
          />
          <IconBtn
            t={{
              id: "align-wall-face",
              title: wallFaceRotate
                ? "Align cabinets — face wall + flush (toggle on)"
                : "Align cabinets — flush back to wall face",
              icon: ICO.alignWall,
              color: "#3d6a8a",
            }}
            active={wallFaceRotate}
            onClick={() => {
              const { moved, reason } = alignSelectedCabinetsToWallFace();
              usePerspectiveStore
                .getState()
                .showToast(
                  moved > 0
                    ? wallFaceRotate
                      ? `Faced + flushed ${moved} cabinet${moved === 1 ? "" : "s"}`
                      : `Flushed ${moved} cabinet${moved === 1 ? "" : "s"} to wall`
                    : (reason ?? "Select cabinet(s) near a wall"),
                );
            }}
          />
          <IconBtn
            t={{
              id: "align-wall-face-rotate",
              title:
                "Toggle: face wall when flushing (backs rotate toward wall)",
              icon: ICO.alignWallFace,
              color: "#3d6a8a",
            }}
            active={wallFaceRotate}
            onClick={() => {
              const on = toggleWallFaceAlignRotate();
              usePerspectiveStore
                .getState()
                .showToast(
                  on
                    ? "Face wall when flushing: on"
                    : "Face wall when flushing: off (translate only)",
                );
            }}
          />
          <IconBtn
            t={{
              id: "align-face-and-flush",
              title: "Align + face wall — rotate backs to wall, then flush",
              icon: ICO.alignWallFace,
              color: "#3d6a8a",
            }}
            onClick={() => {
              const { moved, reason } =
                alignSelectedCabinetsFaceAndFlushToWall();
              usePerspectiveStore
                .getState()
                .showToast(
                  moved > 0
                    ? `Faced + flushed ${moved} cabinet${moved === 1 ? "" : "s"}`
                    : (reason ?? "Select cabinet(s) near a wall"),
                );
            }}
          />
          <IconBtn
            t={{
              id: "distribute-equal-gaps",
              title: "Distribute cabinets — equal gaps",
              icon: ICO.distribute,
              color: "#3d6a8a",
            }}
            onClick={() => {
              const { moved } = distributeSelectedCabinetsEqualGaps();
              usePerspectiveStore
                .getState()
                .showToast(
                  moved > 0
                    ? `Distributed ${moved} cabinet${moved === 1 ? "" : "s"}`
                    : "Select 3+ cabinets on a run to distribute",
                );
            }}
          />
          <IconBtn
            t={{
              id: "place-corner-cabinet",
              title: "Place corner cabinet (L-snap to wall corner)",
              icon: ICO.corner,
              color: "#8a6a3d",
              mode: "place-corner-cabinet",
            }}
            active={mode === "place-corner-cabinet"}
            onClick={() => {
              setMode("place-corner-cabinet");
              setViewFocus("plan");
              usePerspectiveStore
                .getState()
                .showToast("Click near a wall corner to place L-corner cabinet");
            }}
          />
          <IconBtn
            t={{
              id: "place-island-run",
              title: "Place island / freestanding run (click plan)",
              icon: ICO.island,
              color: "#a07840",
              mode: "place-island-run",
            }}
            active={mode === "place-island-run"}
            onClick={() => {
              useEditStore.getState().beginPlaceIslandRun();
              setViewFocus("plan");
              usePerspectiveStore
                .getState()
                .showToast(
                  "Click plan to place freestanding island run (3×600 default)",
                );
            }}
          />
          <IconBtn
            t={{
              id: "island-align",
              title: "Align island / freestanding run — flush fronts",
              icon: ICO.align,
              color: "#a07840",
            }}
            onClick={() => {
              const { moved } = alignSelectedIslandRun();
              usePerspectiveStore
                .getState()
                .showToast(
                  moved > 0
                    ? `Aligned ${moved} island unit${moved === 1 ? "" : "s"}`
                    : "Select 2+ freestanding / island units",
                );
            }}
          />
          <IconBtn
            t={{
              id: "island-distribute",
              title: "Distribute island / freestanding run — equal gaps",
              icon: ICO.distribute,
              color: "#a07840",
            }}
            onClick={() => {
              const { moved } = distributeSelectedIslandRun();
              usePerspectiveStore
                .getState()
                .showToast(
                  moved > 0
                    ? `Distributed ${moved} island unit${moved === 1 ? "" : "s"}`
                    : "Select 3+ freestanding / island units",
                );
            }}
          />
          <IconBtn
            t={{
              id: "island-fillers",
              title: "Auto-fill gaps in island / freestanding run",
              icon: ICO.filler,
              color: "#a07840",
            }}
            onClick={() => {
              const { added } = autoFillIslandRunGaps();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} island filler${added === 1 ? "" : "s"}`
                    : "No island-run gaps to fill",
                );
            }}
          />
          <IconBtn
            t={{
              id: "island-worktop",
              title: "Auto worktop on island / freestanding run",
              icon: ICO.worktop,
              color: "#a07840",
            }}
            onClick={() => {
              const id = addWorktopOnIslandSelection();
              usePerspectiveStore
                .getState()
                .showToast(
                  id
                    ? "Added island worktop"
                    : "Select island / freestanding base units first",
                );
            }}
          />
          <IconBtn
            t={{
              id: "check-design",
              title: "Check design (clashes, coverings, openings, prices)",
              icon: ICO.clash,
              color: "#b71c1c",
            }}
            onClick={() => {
              setViewFocus("plan");
              const r = runDesignCheck({ includeIgnoredClashes: true });
              usePerspectiveStore
                .getState()
                .showToast(designCheckToastMessage(r));
            }}
          />
          <IconBtn
            t={{
              id: "check-clashes",
              title: "Check clashes (footprint AABB)",
              icon: ICO.clash,
              color: "#c62828",
            }}
            onClick={() => {
              setViewFocus("plan");
              const r = runClashDetection({ includeIgnored: true });
              window.dispatchEvent(new CustomEvent("studiocad:open-clash"));
              usePerspectiveStore
                .getState()
                .showToast(
                  r.active.length
                    ? clashToastMessage(r.active)
                    : "No footprint clashes",
                );
            }}
          />
          <IconBtn
            t={{
              id: "ceiling-light",
              title: "Add ceiling light",
              icon: ICO.light,
              color: "#c9a227",
            }}
            onClick={() => {
              addCeilingLightAt();
              usePerspectiveStore.getState().showToast("Added ceiling light");
            }}
          />
          <IconBtn
            t={{
              id: "spot-light",
              title: "Add spot light",
              icon: ICO.spot,
              color: "#c9a227",
            }}
            onClick={() => {
              addSpotLightAt();
              usePerspectiveStore.getState().showToast("Added spot light");
            }}
          />
          <IconBtn
            t={{
              id: "under-cab-lights",
              title: "Add under-cabinet LEDs",
              icon: ICO.underCabLight,
              color: "#c9a227",
            }}
            onClick={() => {
              const { added } = addUnderCabinetLights();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} under-cabinet LED${added === 1 ? "" : "s"}`
                    : "No wall cabinets need under-cabinet LEDs",
                );
            }}
          />
          <IconBtn
            t={{
              id: "plinth-lights",
              title: "Add plinth LEDs",
              icon: ICO.plinth,
              color: "#c9a227",
            }}
            onClick={() => {
              const { added } = addPlinthLights();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} plinth LED${added === 1 ? "" : "s"}`
                    : "No base cabinets need plinth LEDs",
                );
            }}
          />
          <IconBtn
            t={{
              id: "handle-leds",
              title: "Add handle LEDs (integrated)",
              icon: ICO.light,
              color: "#c9a227",
            }}
            onClick={() => {
              const { added } = addHandleLeds();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} handle LED${added === 1 ? "" : "s"}`
                    : "No integrated-handle cabinets need LEDs",
                );
            }}
          />
          <IconBtn
            t={{
              id: "vitrine-lights",
              title: "Add vitrine / internal lights",
              icon: ICO.spot,
              color: "#c9a227",
            }}
            onClick={() => {
              const { added } = addVitrineLights();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} vitrine light${added === 1 ? "" : "s"}`
                    : "No tall cabinets need vitrine lights",
                );
            }}
          />
          <IconBtn
            t={{
              id: "under-shelf-lights",
              title: "Add under-shelf LEDs",
              icon: ICO.underCabLight,
              color: "#c9a227",
            }}
            onClick={() => {
              const { added } = addUnderShelfLights();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} under-shelf LED${added === 1 ? "" : "s"}`
                    : "No wall/tall cabinets need under-shelf LEDs",
                );
            }}
          />
          <IconBtn
            t={{
              id: "auto-lights",
              title: "Auto lighting (under-cab + plinth)",
              icon: ICO.light,
              color: "#a07820",
            }}
            onClick={() => {
              const r = autoAddKitchenLighting();
              const n = r.underCabinet + r.plinth;
              usePerspectiveStore
                .getState()
                .showToast(
                  n > 0
                    ? `Auto lighting: ${r.underCabinet} under-cab, ${r.plinth} plinth`
                    : "Kitchen lighting already complete",
                );
            }}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-zoom">
          <IconBtn
            t={{
              id: "zoom-in",
              title: "Zoom in",
              icon: ICO.zoomIn,
              color: "#2a6090",
            }}
            onClick={() => zoomPlan("in")}
          />
          <IconBtn
            t={{
              id: "zoom-out",
              title: "Zoom out",
              icon: ICO.zoomOut,
              color: "#2a6090",
            }}
            onClick={() => zoomPlan("out")}
          />
          <IconBtn
            t={{
              id: "zoom-fit",
              title: "Zoom fit / all",
              icon: ICO.zoomFit,
              color: "#5b4a8a",
            }}
            active
            onClick={() => zoomPlan("fit")}
          />
          <IconBtn
            t={{
              id: "plan-grid",
              title: gridVisible
                ? "Hide plan grid overlay"
                : "Show plan grid overlay",
              icon: ICO.grid,
              color: "#5a6570",
            }}
            active={gridVisible}
            onClick={() => setGridVisible(!gridVisible)}
          />
          <IconBtn
            t={{
              id: "plan-scale-chrome",
              title: showPlanScaleChrome
                ? "Hide plan scale bar / north arrow"
                : "Show plan scale bar / north arrow",
              icon: ICO.scaleChrome,
              color: "#3d5a80",
            }}
            active={showPlanScaleChrome}
            onClick={() => setShowPlanScaleChrome(!showPlanScaleChrome)}
          />
          <IconBtn
            t={{
              id: "plan-swings-layer",
              title:
                scene.layers.swings !== false
                  ? "Hide door / appliance swing arcs"
                  : "Show door / appliance swing arcs",
              icon: ICO.swings,
              color: "#8b5a2b",
            }}
            active={scene.layers.swings !== false}
            onClick={() => toggleLayerVisible("swings")}
          />
          <IconBtn
            t={{
              id: "plan-clearances-layer",
              title:
                scene.layers.clearances !== false
                  ? "Hide furniture clearance bands"
                  : "Show furniture clearance bands",
              icon: ICO.clearances,
              color: "#2f6fed",
            }}
            active={scene.layers.clearances !== false}
            onClick={() => toggleLayerVisible("clearances")}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-install">
          {(
            [
              { kind: "socket" as InstallSymbolKind, icon: ICO.socket, color: "#2f6fed" },
              { kind: "switch" as InstallSymbolKind, icon: ICO.switch, color: "#2f6fed" },
              { kind: "water" as InstallSymbolKind, icon: ICO.water, color: "#1a7a9c" },
              { kind: "drain" as InstallSymbolKind, icon: ICO.drain, color: "#5a6570" },
              { kind: "gas" as InstallSymbolKind, icon: ICO.gas, color: "#c45c26" },
              { kind: "floorDrain" as InstallSymbolKind, icon: ICO.floorDrain, color: "#5a6570" },
              { kind: "floorSupply" as InstallSymbolKind, icon: ICO.floorSupply, color: "#1a7a9c" },
              { kind: "extract" as InstallSymbolKind, icon: ICO.extract, color: "#00897b" },
              { kind: "ceilingOutlet" as InstallSymbolKind, icon: ICO.ceilingOutlet, color: "#2f6fed" },
              { kind: "ceilingVent" as InstallSymbolKind, icon: ICO.ceilingVent, color: "#00897b" },
            ]
          ).map(({ kind, icon, color }) => (
            <IconBtn
              key={kind}
              t={{
                id: `install-${kind}`,
                title: `Place ${INSTALL_KIND_LABELS[kind].toLowerCase()}`,
                icon,
                color,
                mode: "place-install",
              }}
              active={mode === "place-install" && installPlaceKind === kind}
              onClick={() => {
                beginPlaceInstall(kind);
                if (viewFocus !== "plan" && viewFocus !== "elevation") {
                  setViewFocus("plan");
                }
              }}
            />
          ))}
          <IconBtn
            t={{
              id: "draw-pipe",
              title: `Draw pipe run (${pipeMedia} · ${pipeRoute} · Ø${pipeDiameterMm}mm) — click polyline, Enter/dbl-click finish`,
              icon: ICO.pipe,
              color: "#1a7a9c",
              mode: "draw-pipe",
            }}
            active={mode === "draw-pipe"}
            onClick={() => {
              beginDrawPipe();
              setViewFocus("plan");
            }}
          />
          <IconBtn
            t={{
              id: "pipe-media-cycle",
              title: `Pipe media: ${pipeMedia} (click to cycle water/gas/drain)`,
              glyph: pipeMedia === "water" ? "W" : pipeMedia === "gas" ? "G" : "D",
              color: "#1a7a9c",
            }}
            active={mode === "draw-pipe"}
            onClick={() => {
              const order = ["water", "gas", "drain"] as const;
              const i = order.indexOf(pipeMedia);
              setPipeMedia(order[(i + 1) % order.length]!);
            }}
          />
          <IconBtn
            t={{
              id: "pipe-route-cycle",
              title: `Pipe route: ${pipeRoute} (click to cycle floor/wall/ceiling)`,
              glyph: pipeRoute === "floor" ? "Fl" : pipeRoute === "wall" ? "Wa" : "Ce",
              color: "#5b4a8a",
            }}
            active={mode === "draw-pipe"}
            onClick={() => {
              const order = ["floor", "wall", "ceiling"] as const;
              const i = order.indexOf(pipeRoute);
              setPipeRoute(order[(i + 1) % order.length]!);
            }}
          />
          <IconBtn
            t={{
              id: "place-reference-point",
              title: "Place install reference / datum point",
              icon: ICO.refPoint,
              color: "#b45309",
              mode: "place-reference-point",
            }}
            active={mode === "place-reference-point"}
            onClick={() => {
              beginPlaceReferencePoint();
              setViewFocus("plan");
            }}
          />
          <IconBtn
            t={{
              id: "place-camera-path-point",
              title:
                "Place walkthrough / camera path point (local WebGL — not Flex Cloud tour)",
              glyph: "▶",
              color: "#0f766e",
              mode: "place-camera-path-point",
            }}
            active={mode === "place-camera-path-point"}
            onClick={() => {
              beginPlaceCameraPathPoint();
              setViewFocus("plan");
            }}
          />
          <IconBtn
            t={{
              id: "fitting-plan-lite",
              title: "Generate fitting-plan lite dims (symbols + pipes + refs)",
              glyph: "FP",
              color: "#5b4a8a",
            }}
            active={(scene.installDimAnnotations ?? []).length > 0}
            onClick={() => {
              const n = generateFittingPlanLite();
              usePerspectiveStore
                .getState()
                .showToast(
                  n > 0
                    ? `Fitting-plan lite: ${n} dim(s)`
                    : "No install items to dimension",
                );
              setViewFocus("plan");
            }}
          />
          <IconBtn
            t={{
              id: "install-layer",
              title: "Toggle install layer (symbols + pipes + refs)",
              icon: ICO.installLayer,
              color: "#5b4a8a",
            }}
            active={scene.layers.install !== false}
            onClick={() => toggleLayerVisible("install")}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-layer-presets">
          {BUILTIN_LAYER_PRESET_IDS.map((id) => {
            const label = LAYER_PRESET_LABELS[id as BuiltinLayerPresetId];
            const short =
              id === "furniture"
                ? "F"
                : id === "install"
                  ? "I"
                  : id === "worktop"
                    ? "W"
                    : id === "covering"
                      ? "C"
                      : "A";
            return (
              <IconBtn
                key={id}
                t={{
                  id: `layer-preset-${id}`,
                  title: `Layer preset: ${label}`,
                  glyph: short,
                  color: "#3a5a7a",
                }}
                active={scene.activeLayerPresetId === id}
                onClick={() => {
                  applyLayerPreset(id);
                  usePerspectiveStore
                    .getState()
                    .showToast(`Layer preset: ${label}`);
                }}
              />
            );
          })}
        </ToolGroup>


        <ToolGroup id="tool-group-annotate">
          <IconBtn
            t={{
              id: "draw-section",
              title: "Place section cut (two clicks in plan)",
              icon: ICO.section,
              color: "#8a4a2a",
              mode: "draw-section",
            }}
            active={mode === "draw-section"}
            onClick={() => {
              setViewFocus("plan");
              setMode(mode === "draw-section" ? "select" : "draw-section");
            }}
          />
          <IconBtn
            t={{
              id: "flip-section",
              title: "Flip section look direction",
              icon: ICO.section,
              color: "#8a4a2a",
            }}
            disabled={(scene.sectionPlanes ?? []).length === 0}
            onClick={() => {
              if (flipSectionLook()) {
                setViewFocus("section");
                usePerspectiveStore.getState().showToast("Section look flipped");
              }
            }}
          />
          <IconBtn
            t={{
              id: "pos-numbers",
              title: "Toggle object position numbers",
              icon: ICO.posNum,
              color: "#1e5aab",
            }}
            active={
              scene.layers.positionNumbers !== false &&
              scene.positionNumbers?.visible !== false
            }
            onClick={() => togglePositionNumbersVisible()}
          />
          <IconBtn
            t={{
              id: "renumber",
              title: "Renumber articles (cabinets / appliances)",
              icon: ICO.posNum,
              color: "#1e5aab",
            }}
            onClick={() => {
              const n = renumberPositionNumbers();
              usePerspectiveStore
                .getState()
                .showToast(`Renumbered ${n} articles`);
            }}
          />
          <IconBtn
            t={{
              id: "annotate-pen",
              title: "Pen / freehand (local whiteboard)",
              icon: ICO.pen,
              color: "#1e5aab",
              mode: "annotate-pen",
            }}
            active={mode === "annotate-pen"}
            onClick={() => {
              setViewFocus("plan");
              setMode(mode === "annotate-pen" ? "select" : "annotate-pen");
            }}
          />
          <IconBtn
            t={{
              id: "annotate-arrow",
              title: "Arrow annotation",
              icon: ICO.arrow,
              color: "#1e5aab",
              mode: "annotate-arrow",
            }}
            active={mode === "annotate-arrow"}
            onClick={() => {
              setViewFocus("plan");
              setMode(mode === "annotate-arrow" ? "select" : "annotate-arrow");
            }}
          />
          <IconBtn
            t={{
              id: "text",
              title: "Text annotation",
              icon: ICO.text,
              color: "#1e5aab",
              mode: "annotate-text",
            }}
            active={mode === "annotate-text"}
            onClick={() =>
              setMode(mode === "annotate-text" ? "select" : "annotate-text")
            }
          />
          <IconBtn
            t={{
              id: "comment",
              title: "Callout (leader + text)",
              icon: ICO.comment,
              color: "#1e5aab",
              mode: "annotate-callout",
            }}
            active={mode === "annotate-callout"}
            onClick={() => {
              setViewFocus("plan");
              setMode(
                mode === "annotate-callout" ? "select" : "annotate-callout",
              );
            }}
          />
          <IconBtn
            t={{
              id: "measure",
              title: "Measure (two clicks → mm)",
              icon: ICO.measure,
              color: "#c62828",
              mode: "measure",
            }}
            active={mode === "measure"}
            onClick={() =>
              setMode(mode === "measure" ? "select" : "measure")
            }
          />
          <IconBtn
            t={{
              id: "ann-layer",
              title: "Toggle whiteboard / annotations layer",
              icon: ICO.text,
              color: "#6e7781",
            }}
            active={scene.layers.annotations !== false}
            onClick={() => toggleAnnotationsLayer()}
          />
          <IconBtn
            t={{
              id: "ann-clear",
              title: "Clear all whiteboard marks",
              icon: ICO.comment,
              color: "#c62828",
            }}
            disabled={(scene.annotations ?? []).length === 0}
            onClick={() => {
              const n = clearAnnotations();
              usePerspectiveStore
                .getState()
                .showToast(
                  n > 0
                    ? `Cleared ${n} whiteboard mark${n === 1 ? "" : "s"}`
                    : "No marks to clear",
                );
            }}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-edit-modes">
          <IconBtn
            t={{
              id: "select",
              title: "Select",
              icon: ICO.select,
              mode: "select",
            }}
            active={mode === "select"}
            onClick={() => setMode("select")}
          />
          <IconBtn
            t={{
              id: "move",
              title: "Move",
              icon: ICO.move,
              mode: "move",
            }}
            active={mode === "move"}
            onClick={() => setMode("move")}
          />
          <IconBtn
            t={{
              id: "nudge-calc",
              title: "Nudge XY (calculator =600+20)",
              icon: ICO.move,
              color: "#3d6b9a",
            }}
            onClick={() => {
              const ok = nudgeSelectedByCalculator();
              usePerspectiveStore
                .getState()
                .showToast(ok ? "Nudged selection" : "Select an object first");
            }}
          />
          <IconBtn
            t={{
              id: "rotate",
              title: viewFocus === "plan" ? "Rotate selected object 90°" : "Focus the Plan view to rotate",
              icon: ICO.rotate,
              mode: "rotate",
            }}
            disabled={viewFocus !== "plan" || !selectedObject}
            onClick={() => {
              if (selectedObject) {
                updateObjectProps(selectedObject.id, { rotYDeg: (selectedObject.rotYDeg + 90) % 360 });
              }
            }}
          />
        </ToolGroup>


        <ToolGroup id="tool-group-room">
          <IconBtn
            t={{
              id: "add-wall",
              title: "Add wall chain (click corners; Enter finish)",
              icon: ICO.wall,
              color: "#5a6a7a",
              mode: "draw-wall",
            }}
            active={mode === "draw-wall"}
            onClick={() => {
              setViewFocus("plan");
              setMode(mode === "draw-wall" ? "select" : "draw-wall");
            }}
          />
          <IconBtn
            t={{
              id: "add-false-wall",
              title: "Add false wall / partition (click corners; Enter finish)",
              icon: ICO.wall,
              color: "#7a5a4a",
              mode: "draw-false-wall",
            }}
            active={mode === "draw-false-wall"}
            onClick={() => {
              setViewFocus("plan");
              setMode(
                mode === "draw-false-wall" ? "select" : "draw-false-wall",
              );
            }}
          />
          <IconBtn
            t={{
              id: "place-false-wall",
              title: "Place false wall offset from selected host wall…",
              icon: ICO.wallLen,
              color: "#7a5a4a",
            }}
            disabled={!hasWall}
            onClick={() => {
              setViewFocus("plan");
              openFalseWallDialog();
            }}
          />
          <IconBtn
            t={{
              id: "add-room",
              title: "Add rectangular room",
              icon: ICO.room,
              color: "#5a6a7a",
              mode: "draw-room",
            }}
            active={mode === "draw-room"}
            onClick={() => {
              setViewFocus("plan");
              setMode(mode === "draw-room" ? "select" : "draw-room");
            }}
          />
          <IconBtn
            t={{
              id: "edit-wall-length",
              title: "Edit wall length (numeric)",
              icon: ICO.wallLen,
              color: "#3d6b9a",
            }}
            disabled={!hasWall}
            onClick={() => editSelectedWallLength()}
          />
          <IconBtn
            t={{
              id: "split-wall",
              title: "Split wall at distance…",
              icon: ICO.wallSplit,
              color: "#6a5a3a",
            }}
            disabled={!hasWall}
            onClick={() => {
              const id = splitSelectedWall();
              usePerspectiveStore
                .getState()
                .showToast(id ? "Wall split" : "Split cancelled / too short");
            }}
          />
          <IconBtn
            t={{
              id: "join-walls",
              title: "Join colinear abutting walls",
              icon: ICO.wallJoin,
              color: "#3a6a5a",
            }}
            disabled={!hasWall}
            onClick={() => {
              const id = joinSelectedWalls();
              usePerspectiveStore
                .getState()
                .showToast(
                  id
                    ? "Walls joined"
                    : "Need two colinear abutting walls",
                );
            }}
          />
          <IconBtn
            t={{
              id: "delete-wall",
              title: "Delete wall",
              icon: ICO.wallDel,
              color: "#a04040",
            }}
            disabled={!hasWall}
            onClick={() => deleteSelectedWall()}
          />
          <IconBtn
            t={{
              id: "add-door",
              title: "Add door opening on selected wall",
              icon: ICO.door,
              color: "#8b5a2b",
            }}
            disabled={!canPlaceOpening}
            onClick={() => {
              const id = addDoorOnSelectedWall(false);
              usePerspectiveStore
                .getState()
                .showToast(id ? "Added door" : "Select a wall first");
            }}
          />
          <IconBtn
            t={{
              id: "add-window",
              title: "Add window opening on selected wall",
              icon: ICO.window,
              color: "#3d7ea6",
            }}
            disabled={!canPlaceOpening}
            onClick={() => {
              const id = addWindowOnSelectedWall(false);
              usePerspectiveStore
                .getState()
                .showToast(id ? "Added window" : "Select a wall first");
            }}
          />
          <IconBtn
            t={{
              id: "add-niche",
              title: "Add niche / passage (preset library) on selected wall",
              icon: ICO.niche,
              color: "#9a7b4f",
            }}
            disabled={!canPlaceOpening}
            onClick={() => {
              const id = addNicheFromPreset(true);
              usePerspectiveStore
                .getState()
                .showToast(
                  id
                    ? "Added niche from preset"
                    : "Select a wall first / cancelled",
                );
            }}
          />
          <IconBtn
            t={{
              id: "add-niche-raw",
              title: "Add niche with free W×H×D prompt",
              glyph: "▭",
              color: "#9a7b4f",
            }}
            disabled={!canPlaceOpening}
            onClick={() => {
              const id = addNicheOnSelectedWall(true);
              usePerspectiveStore
                .getState()
                .showToast(id ? "Added niche" : "Select a wall first");
            }}
          />
          <IconBtn
            t={{
              id: "add-wall-skirting",
              title: "Add wall skirting board on selected wall",
              glyph: "▁",
              color: "#7a5a30",
            }}
            disabled={!hasWall}
            onClick={() => {
              const ids = addWallSkirtingOnSelectedWall();
              usePerspectiveStore
                .getState()
                .showToast(
                  ids.length > 0
                    ? `Added ${ids.length} wall skirting strip${ids.length === 1 ? "" : "s"}`
                    : "Select a wall first",
                );
            }}
          />
          <IconBtn
            t={{
              id: "add-wall-skirting-all",
              title: "Add wall skirting on all walls",
              glyph: "▂",
              color: "#6a4a28",
            }}
            disabled={!hasWall}
            onClick={() => {
              const { added } = addWallSkirtingOnAllWalls();
              usePerspectiveStore
                .getState()
                .showToast(
                  added > 0
                    ? `Added ${added} wall skirting strip${added === 1 ? "" : "s"}`
                    : "All walls already have wall skirting",
                );
            }}
          />
          <IconBtn
            t={{
              id: "add-dado",
              title: "Add dado rail on selected wall",
              glyph: "═",
              color: "#8a6a3a",
            }}
            disabled={!hasWall}
            onClick={() => {
              const id = addWallFeatureOnSelectedWall("dadoRail");
              usePerspectiveStore
                .getState()
                .showToast(id ? "Added dado rail" : "Select a wall first");
            }}
          />
          <IconBtn
            t={{
              id: "add-picture-rail",
              title: "Add picture rail on selected wall",
              glyph: "─",
              color: "#6a7a4a",
            }}
            disabled={!hasWall}
            onClick={() => {
              const id = addWallFeatureOnSelectedWall("pictureRail");
              usePerspectiveStore
                .getState()
                .showToast(id ? "Added picture rail" : "Select a wall first");
            }}
          />
          <IconBtn
            t={{
              id: "add-feature-panel",
              title: "Add feature panel on selected wall",
              glyph: "▮",
              color: "#7a5a6a",
            }}
            disabled={!hasWall}
            onClick={() => {
              const id = addWallFeatureOnSelectedWall("featurePanel");
              usePerspectiveStore
                .getState()
                .showToast(id ? "Added feature panel" : "Select a wall first");
            }}
          />
        </ToolGroup>
      </div>

      <div className="cad-iconbar-right">
        <span className="cad-iconbar-user" title="Signed-in user">
          {cloudSignedIn ? cloudUserName || "Designer" : "Designer"}
        </span>
        <button
          type="button"
          className="cad-tool cad-help-chip"
          id="tool-help"
          title="Feature coverage honesty"
          onClick={() => useFeatureFlagsStore.getState().openHelpCoverage()}
        >
          ?
        </button>
        {activeStage === "delivery" ? <button
          type="button"
          className={`cad-tool cad-notify cloud-tone-${cloudTone}`}
          id="tool-cloud"
          title={`${cloudStatusLabel(cloudStatus)} — open CloudServices`}
          aria-label={`${cloudStatusLabel(cloudStatus)} — open CloudServices`}
          onClick={() => {
            const denied = denyUnlessFeature("cloud");
            if (denied) {
              usePerspectiveStore.getState().showToast(denied);
              return;
            }
            requestOpenCloudPanel();
          }}
        >
          <span className="cad-tool-glyph" aria-hidden>
            {ICO.cloud}
          </span>
          <span
            className={`cad-notify-dot cloud-dot-${cloudTone}`}
            aria-hidden
          />
        </button> : null}
      </div>
    </div>
  );
}
