import {
  defaultApplianceConfig,
  defaultArticleHandle,
  defaultDoorFront,
} from "./articleOptions.js";
import {
  buildCorniceForCabinet,
  buildEndFillerForCabinet,
  buildLightPelmetForCabinet,
  buildPlinthForCabinet,
  DEFAULT_PLINTH_HEIGHT_MM,
} from "./covering.js";
import {
  buildCeilingLight,
  buildPlinthLightForCabinet,
  buildSpotLight,
  buildUnderCabinetLightForCabinet,
} from "./lighting.js";
import {
  autoTileBandsAboveWorktops,
  createDefaultRoomFinishes,
} from "./finishes.js";
import { buildOpeningOnWall } from "./openings.js";
import {
  buildPositionNumberAssignments,
} from "./sections.js";
import {
  DEFAULT_PLAN_LAYERS,
  createDefaultPositionNumbers,
  type CadScene,
  type PlanLayerVisibility,
  type SceneObject,
} from "./sceneTypes.js";
import { SEED_VIEWPOINTS } from "./perspectiveStore.js";
import { cameraPathFromViewpoints } from "./cameraPath.js";
import { createDefaultSlopingCeiling } from "./slopingCeiling.js";
import {
  buildWorktopObject,
  cutoutFromApplianceFootprint,
  recomputeAllWorktopJoints,
} from "./worktop.js";

/** Demo kitchen plan size — shared by scene seed + survey wall-leg defaults. */
export const DEMO_KITCHEN_ROOM_W_MM = 4200;
export const DEMO_KITCHEN_ROOM_D_MM = 3600;
export const DEMO_KITCHEN_ROOM_H_MM = 2500;

/**
 * Sequential survey legs matching the seeded rectangular demo kitchen.
 * Exterior turns are 90° CCW (typed laser-entry sequence, not live hardware).
 */
export const DEMO_KITCHEN_SURVEY_WALL_LEGS: ReadonlyArray<{
  id: string;
  lengthMm: number;
  turnDeg: number;
  label: string;
}> = [
  {
    id: "leg-south",
    lengthMm: DEMO_KITCHEN_ROOM_W_MM,
    turnDeg: 90,
    label: "Wall 1 (South)",
  },
  {
    id: "leg-east",
    lengthMm: DEMO_KITCHEN_ROOM_D_MM,
    turnDeg: 90,
    label: "Wall 2 (East)",
  },
  {
    id: "leg-north",
    lengthMm: DEMO_KITCHEN_ROOM_W_MM,
    turnDeg: 90,
    label: "Wall 3 (North)",
  },
  {
    id: "leg-west",
    lengthMm: DEMO_KITCHEN_ROOM_D_MM,
    turnDeg: 90,
    label: "Wall 4 (West)",
  },
];

/**
 * Seeded kitchen roughly matching Winner Flex screenshot proportions (mm).
 * Rectangular room, wall run of cabinets, island, door, fridge, hood.
 */
export function createDemoKitchenScene(): CadScene {
  const roomW = DEMO_KITCHEN_ROOM_W_MM;
  const roomD = DEMO_KITCHEN_ROOM_D_MM;
  const wallT = 100;
  const wallH = DEMO_KITCHEN_ROOM_H_MM;

  const walls = [
    {
      id: "wall-south",
      name: "Wall 1 (South)",
      start: { x: 0, y: 0 },
      end: { x: roomW, y: 0 },
      thickness: wallT,
      height: wallH,
      /** Demo per-wall tile override (room default remains paint-warm). */
      finish: { materialId: "tile-subway-grey" as const },
    },
    {
      id: "wall-east",
      name: "Wall 2 (East)",
      start: { x: roomW, y: 0 },
      end: { x: roomW, y: roomD },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-north",
      name: "Wall 3 (North)",
      start: { x: roomW, y: roomD },
      end: { x: 0, y: roomD },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-west",
      name: "Wall 4 (West)",
      start: { x: 0, y: roomD },
      end: { x: 0, y: 0 },
      thickness: wallT,
      height: wallH,
    },
  ];

  const plinthH = DEFAULT_PLINTH_HEIGHT_MM;
  const baseTop = 720;
  const islandTop = 900;

  const cabBase1: SceneObject = {
    id: "cab-base-1",
    kind: "cabinet",
    name: "Base cabinet",
    sku: "BO14752",
    description: "Base unit 600",
    wallId: "wall-north",
    x: 600,
    y: roomD - 580,
    z: plinthH,
    width: 600,
    depth: 560,
    height: baseTop - plinthH,
    rotYDeg: 0,
    color: "#d8dde3",
    handle: defaultArticleHandle({ style: "bar", position: "right" }),
    doorFront: defaultDoorFront({ typeId: "slab", finishId: "WHT" }),
  };
  const cabBase2: SceneObject = {
    id: "cab-base-2",
    kind: "cabinet",
    name: "Base cabinet",
    sku: "BO14753",
    description: "Base unit 800",
    wallId: "wall-north",
    x: 1200,
    y: roomD - 580,
    z: plinthH,
    width: 800,
    depth: 560,
    height: baseTop - plinthH,
    rotYDeg: 0,
    color: "#d8dde3",
    handle: defaultArticleHandle({ style: "bar", position: "left" }),
    doorFront: defaultDoorFront({ typeId: "shaker", finishId: "CRM" }),
  };
  const cabSink: SceneObject = {
    id: "cab-sink",
    kind: "cabinet",
    name: "Sink base",
    sku: "SK1200",
    description: "Sink unit 1200",
    wallId: "wall-north",
    x: 2000,
    y: roomD - 580,
    z: plinthH,
    width: 1200,
    depth: 560,
    height: baseTop - plinthH,
    rotYDeg: 0,
    color: "#cfd6de",
    handle: defaultArticleHandle({
      style: "integrated",
      position: "top",
      offsetMm: 20,
    }),
    doorFront: defaultDoorFront({ typeId: "slab", finishId: "GRY" }),
  };
  const cabCorner: SceneObject = {
    id: "cab-corner",
    kind: "cabinet",
    name: "Corner base",
    sku: "CR900",
    description: "Corner unit",
    wallId: "wall-east",
    x: roomW - 900,
    y: roomD - 900,
    z: plinthH,
    width: 900,
    depth: 900,
    height: baseTop - plinthH,
    rotYDeg: 0,
    color: "#d2d8e0",
    // L footprint cue (Wave 6 Lane B) — outer 900×900 with 600 mm legs.
    outline: [
      { x: roomW - 900, y: roomD - 900 },
      { x: roomW, y: roomD - 900 },
      { x: roomW, y: roomD - 900 + 600 },
      { x: roomW - 900 + 600, y: roomD - 900 + 600 },
      { x: roomW - 900 + 600, y: roomD },
      { x: roomW - 900, y: roomD },
    ],
  };
  const cabEast1: SceneObject = {
    id: "cab-east-1",
    kind: "cabinet",
    name: "Base cabinet",
    sku: "BO14600",
    description: "Base unit 600",
    wallId: "wall-east",
    x: roomW - 580,
    y: 1600,
    z: plinthH,
    width: 560,
    depth: 600,
    height: baseTop - plinthH,
    rotYDeg: 90,
    color: "#d8dde3",
  };
  const island: SceneObject = {
    id: "island",
    kind: "island",
    name: "Kitchen island",
    sku: "IS1800",
    description: "Island 1800×900",
    wallId: null,
    x: 1400,
    y: 1200,
    z: plinthH,
    width: 1800,
    depth: 900,
    height: islandTop - plinthH,
    rotYDeg: 0,
    color: "#c4a574",
    islandRunId: "island-run-demo",
    groupId: "island-run-demo",
    groupName: "Island",
    handle: defaultArticleHandle({ style: "knob", position: "bottom", offsetMm: 50 }),
    doorFront: defaultDoorFront({ typeId: "laminate", finishId: "LAM-OAK" }),
    veneer: true,
    finishId: "LAM-OAK",
  };
  const wallCab1: SceneObject = {
    id: "wall-cab-1",
    kind: "cabinet",
    name: "Wall cabinet",
    sku: "WC600",
    description: "Wall unit 600",
    wallId: "wall-north",
    x: 600,
    y: roomD - 340,
    z: 1400,
    width: 600,
    depth: 320,
    height: 720,
    rotYDeg: 0,
    color: "#e2e6eb",
    handle: defaultArticleHandle({ style: "bar", position: "bottom" }),
    doorFront: defaultDoorFront({ typeId: "glass" }),
  };
  const wallCab2: SceneObject = {
    id: "wall-cab-2",
    kind: "cabinet",
    name: "Wall cabinet",
    sku: "WC800",
    description: "Wall unit 800",
    wallId: "wall-north",
    x: 1200,
    y: roomD - 340,
    z: 1400,
    width: 800,
    depth: 320,
    height: 720,
    rotYDeg: 0,
    color: "#e2e6eb",
  };

  const objects: SceneObject[] = [
    cabBase1,
    cabBase2,
    cabSink,
    cabCorner,
    cabEast1,
    {
      id: "fridge",
      kind: "appliance",
      name: "Refrigerator",
      sku: "RF1850",
      description: "Tall fridge",
      wallId: "wall-east",
      x: roomW - 620,
      y: 400,
      z: 0,
      width: 600,
      depth: 650,
      height: 1850,
      rotYDeg: 90,
      color: "#e8eaee",
      applianceConfig: defaultApplianceConfig(
        { width: 600, height: 1850, depth: 650 },
        {
          builtIn: true,
          freestanding: false,
          fuel: "electric",
          hinge: "right",
          nicheFit: true,
          nicheWidthMm: 600,
          nicheHeightMm: 1780,
          nicheDepthMm: 560,
        },
      ),
    },
    {
      id: "hood",
      kind: "hood",
      name: "Range hood",
      sku: "HD900",
      description: "Wall hood",
      wallId: "wall-east",
      x: roomW - 400,
      y: 2300,
      z: 1400,
      width: 320,
      depth: 900,
      height: 400,
      rotYDeg: 90,
      color: "#9aa3ad",
    },
    island,
    buildOpeningOnWall(walls[0]!, "door", {
      id: "door-south",
      centerT: 3250,
      width: 900,
      height: 2100,
      name: "Entry door",
      sku: "DR900",
      swing: "left",
    }),
    buildOpeningOnWall(walls[1]!, "window", {
      id: "window-east",
      centerT: 900,
      width: 1200,
      height: 1400,
      z: 900,
      sillDepthMm: 40,
      revealMm: 15,
      name: "East window",
      sku: "WN1200",
    }),
    buildOpeningOnWall(walls[3]!, "niche", {
      id: "niche-west",
      centerT: 1800,
      width: 600,
      height: 600,
      depth: 80,
      z: 400,
      name: "West niche",
      sku: "NC600",
    }),
    wallCab1,
    wallCab2,
    // Coverings: plinths under base run + island.
    buildPlinthForCabinet(cabBase1, { id: "plinth-base-1" }),
    buildPlinthForCabinet(cabBase2, { id: "plinth-base-2" }),
    buildPlinthForCabinet(cabSink, { id: "plinth-sink" }),
    buildPlinthForCabinet(cabCorner, { id: "plinth-corner" }),
    buildPlinthForCabinet(cabEast1, { id: "plinth-east-1" }),
    buildPlinthForCabinet(island, { id: "plinth-island" }),
    // End filler between fridge run and east base.
    buildEndFillerForCabinet(cabEast1, "left", { id: "filler-east-1-left" }),
    // Cornice + light pelmets on wall cabinets.
    buildCorniceForCabinet(wallCab1, { id: "cornice-wall-1" }),
    buildCorniceForCabinet(wallCab2, { id: "cornice-wall-2" }),
    buildLightPelmetForCabinet(wallCab1, { id: "pelmet-wall-1" }),
    buildLightPelmetForCabinet(wallCab2, { id: "pelmet-wall-2" }),
    // Design-time light fixtures (mood-linked in perspective).
    buildCeilingLight({
      id: "ceil-light-1",
      x: roomW / 2,
      y: roomD / 2,
      roomHeightMm: wallH,
    }),
    buildSpotLight({
      id: "spot-island",
      x: roomW / 2,
      y: roomD / 2 + 200,
      z: 2100,
    }),
    buildUnderCabinetLightForCabinet(wallCab1, { id: "ucab-light-1" }),
    buildUnderCabinetLightForCabinet(wallCab2, { id: "ucab-light-2" }),
    buildPlinthLightForCabinet(cabBase1, { id: "plinth-light-1" }),
    buildPlinthLightForCabinet(island, { id: "plinth-light-island" }),
    // Undermount sink bowl (catalog purpose Sink) on the sink base.
    {
      id: "sink-bowl",
      kind: "appliance",
      name: "1½ bowl sink",
      sku: "SNK-1_5",
      description: "1½ bowl sink",
      wallId: "wall-north",
      x: 2200,
      y: roomD - 540,
      z: baseTop - 40,
      width: 800,
      depth: 500,
      height: 200,
      rotYDeg: 0,
      color: "#aeb3b9",
      applianceConfig: defaultApplianceConfig(
        { width: 800, height: 200, depth: 500 },
        { builtIn: true, freestanding: false, hinge: "none", nicheFit: false },
      ),
    },
    // Integrated dishwasher on west wall (plan swing cue from hinge side).
    {
      id: "dishwasher",
      kind: "appliance",
      name: "Dishwasher",
      sku: "DW600",
      description: "Dishwasher",
      wallId: "wall-west",
      x: 20,
      y: 1400,
      z: 0,
      width: 580,
      depth: 600,
      height: 820,
      rotYDeg: -90,
      color: "#d8dde3",
      applianceConfig: defaultApplianceConfig(
        { width: 580, height: 820, depth: 600 },
        {
          builtIn: true,
          freestanding: false,
          fuel: "electric",
          hinge: "left",
          nicheFit: true,
          nicheWidthMm: 600,
          nicheHeightMm: 820,
          nicheDepthMm: 560,
        },
      ),
    },
    // Induction hob on the island (catalog purpose Cooktops).
    {
      id: "hob-island",
      kind: "appliance",
      name: "Induction hob 800",
      sku: "HB800",
      description: "Induction hob 800",
      wallId: null,
      x: 1900,
      y: 1380,
      z: islandTop,
      width: 800,
      depth: 520,
      height: 55,
      rotYDeg: 0,
      color: "#2d3238",
      applianceConfig: defaultApplianceConfig(
        { width: 800, height: 55, depth: 520 },
        {
          builtIn: true,
          freestanding: false,
          fuel: "induction",
          hinge: "none",
          nicheFit: true,
          nicheWidthMm: 780,
          nicheHeightMm: 50,
          nicheDepthMm: 490,
        },
      ),
    },
    // North run split into two abutting spans (joint at x=2000).
    buildWorktopObject({
      id: "worktop-north-l",
      name: "Worktop (north left)",
      sku: "WT38",
      minX: 580,
      minY: roomD - 600,
      maxX: 2000,
      maxY: roomD - 20,
      z: baseTop,
    }),
    buildWorktopObject({
      id: "worktop-north-r",
      name: "Worktop (north right)",
      sku: "WT38",
      minX: 2000,
      minY: roomD - 600,
      maxX: 3220,
      maxY: roomD - 20,
      z: baseTop,
    }),
    // Island worktop (rectangle + outline).
    buildWorktopObject({
      id: "worktop-island",
      name: "Worktop (island)",
      sku: "WT38",
      minX: 1380,
      minY: 1180,
      maxX: 3220,
      maxY: 2120,
      z: islandTop,
    }),
  ];

  const sink = objects.find((o) => o.id === "sink-bowl");
  const hob = objects.find((o) => o.id === "hob-island");
  const wtRight = objects.find((o) => o.id === "worktop-north-r");
  const wtIsland = objects.find((o) => o.id === "worktop-island");
  if (sink && wtRight) {
    const cut = cutoutFromApplianceFootprint(wtRight, sink);
    if (cut) wtRight.cutouts = [cut];
  }
  if (hob && wtIsland) {
    const cut = cutoutFromApplianceFootprint(wtIsland, hob);
    if (cut) wtIsland.cutouts = [cut];
  }
  const objectsWithJoints = recomputeAllWorktopJoints(objects);

  const roomFinishes = createDefaultRoomFinishes();
  roomFinishes.walls = { materialId: "paint-warm" };
  roomFinishes.floor = { materialId: "wood-oak" };
  roomFinishes.ceiling = { materialId: "paint-white" };

  const sceneBase: CadScene = {
    projectName: "StudioCAD Demo Kitchen",
    roomName: "Kitchen",
    selectedId: "island",
    selectedIds: ["island"],
    activeWallId: "wall-south",
    walls,
    objects: objectsWithJoints,
    annotations: [
      { id: "ann-1", text: "BO14752", x: 900, y: roomD - 720 },
      { id: "ann-2", text: "Island", x: 2300, y: 1650 },
    ],
    roomFinishes,
    tileAreas: [],
    wallFeatures: [],
    slopingCeiling: createDefaultSlopingCeiling("wall-north"),
    /* Wave 13 · W13-D — demo flat height bay (drag handles on plan). */
    ceilingHeightZones: [
      {
        id: "ceil-zone-demo-bay",
        minX: 400,
        minY: 200,
        maxX: 1700,
        maxY: 1500,
        heightMm: 2200,
        label: "Dropped bay 2200",
      },
    ],
    viewpoints: SEED_VIEWPOINTS.map((v) => ({ ...v })),
    activeViewpointId: "vp-corner",
    /* Seeded local walkthrough path from viewpoints — not Flex Cloud tour. */
    cameraPath: cameraPathFromViewpoints(
      SEED_VIEWPOINTS.map((v) => ({ ...v })),
      { name: "Demo walkthrough", mode: "walk", loop: false },
    ),
    installSymbols: [
      {
        id: "inst-socket-1",
        kind: "socket",
        name: "Socket",
        x: 900,
        y: 60,
        heightMm: 1100,
        wallId: "wall-south",
        wallOffsetMm: 900,
        faceOffsetMm: 60,
        code: "E-SOCKET",
      },
      {
        id: "inst-switch-1",
        kind: "switch",
        name: "Switch",
        x: 400,
        y: 60,
        heightMm: 1100,
        wallId: "wall-south",
        wallOffsetMm: 400,
        faceOffsetMm: 60,
        code: "E-SWITCH",
      },
      {
        id: "inst-water-1",
        kind: "water",
        name: "Water",
        x: 2500,
        y: roomD - 60,
        heightMm: 600,
        wallId: "wall-north",
        wallOffsetMm: 1700,
        faceOffsetMm: 60,
        code: "P-WATER",
      },
      {
        id: "inst-drain-1",
        kind: "drain",
        name: "Drain",
        x: 2600,
        y: roomD - 400,
        heightMm: 50,
        mount: "floor",
        wallId: null,
        code: "P-DRAIN",
        note: "Floor gully",
      },
      {
        id: "inst-gas-1",
        kind: "gas",
        name: "Gas",
        x: roomW - 60,
        y: 1800,
        heightMm: 700,
        mount: "wall",
        wallId: "wall-east",
        wallOffsetMm: 1800,
        faceOffsetMm: 60,
        code: "P-GAS",
      },
      {
        id: "inst-floor-supply-1",
        kind: "floorSupply",
        name: "Floor supply",
        x: 2400,
        y: roomD - 400,
        heightMm: 0,
        mount: "floor",
        wallId: null,
        code: "P-FSUP",
      },
      {
        id: "inst-extract-1",
        kind: "extract",
        name: "Extract",
        x: 2000,
        y: 1500,
        heightMm: wallH - 20,
        mount: "ceiling",
        wallId: null,
        code: "M-EXTRACT",
      },
      {
        id: "inst-ceiling-outlet-1",
        kind: "ceilingOutlet",
        name: "Ceiling outlet",
        x: 1200,
        y: 1200,
        heightMm: wallH - 20,
        mount: "ceiling",
        wallId: null,
        code: "E-COUT",
      },
    ],
    pipeRuns: [
      {
        id: "pipe-water-1",
        name: "Water run",
        media: "water",
        diameterMm: 15,
        points: [
          { x: 2500, y: roomD - 60 },
          { x: 2500, y: roomD - 400 },
          { x: 2400, y: roomD - 400 },
        ],
        heightMm: 50,
        route: "floor",
        code: "PIPE-W",
        fromSymbolId: "inst-water-1",
        toSymbolId: "inst-floor-supply-1",
      },
      {
        id: "pipe-drain-1",
        name: "Drain run",
        media: "drain",
        diameterMm: 50,
        points: [
          { x: 2600, y: roomD - 400 },
          { x: 2600, y: roomD - 800 },
          { x: roomW - 100, y: roomD - 800 },
        ],
        heightMm: 50,
        route: "floor",
        code: "PIPE-D",
        fromSymbolId: "inst-drain-1",
        toSymbolId: null,
      },
    ],
    installReferencePoints: [
      {
        id: "ref-rp1",
        name: "RP1",
        x: 500,
        y: 500,
        code: "RP1",
        note: "Room datum",
        wallId: "wall-south",
      },
      {
        id: "ref-rp2",
        name: "RP2",
        x: roomW - 500,
        y: roomD - 500,
        code: "RP2",
        wallId: "wall-north",
      },
    ],
    installDimAnnotations: [],
    cursor: {
      worldX: 2100,
      worldY: 1800,
      distanceMm: 0,
      angleDeg: 0,
      heightMm: 0,
      wallId: null,
      nextObjectId: "island",
    },
    roomHeightMm: wallH,
    snapEnabled: true,
    snapMm: 50,
    layers: { ...DEFAULT_PLAN_LAYERS },
    activeLayerPresetId: "all",
    customLayerPresets: [],
    activeInstallDimStyleId: "standard",
    installDimStyleLibrary: [],
    lightingProfiles: [],
    activeLightingProfileId: null,
    spaceBookmarks: [],
    spaceViewBookmarks: {},
    sectionPlanes: [
      {
        id: "section-a",
        name: "A",
        a: { x: 400, y: 900 },
        b: { x: 3600, y: 900 },
        lookSign: 1,
        depthMm: 600,
      },
    ],
    activeSectionId: "section-a",
    positionNumbers: {
      ...createDefaultPositionNumbers(),
      assignments: {},
    },
    ignoredClashKeys: [],
  };

  sceneBase.positionNumbers.assignments = buildPositionNumberAssignments(
    sceneBase.objects,
  );
  sceneBase.tileAreas = autoTileBandsAboveWorktops(sceneBase, {
    heightMm: 450,
    depthMm: 10,
    finish: { materialId: "tile-subway-grey" },
  });
  return sceneBase;
}

/** Empty rectangular room for Design → New project. */
export function createEmptyProjectScene(
  projectName = "Untitled project",
  roomName = "Room 1",
  options?: { blankPerimeter?: boolean },
): CadScene {
  const roomW = 4000;
  const roomD = 3000;
  const wallT = 100;
  const wallH = 2500;
  const walls = [
    {
      id: "wall-south",
      name: "Wall 1 (South)",
      start: { x: 0, y: 0 },
      end: { x: roomW, y: 0 },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-east",
      name: "Wall 2 (East)",
      start: { x: roomW, y: 0 },
      end: { x: roomW, y: roomD },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-north",
      name: "Wall 3 (North)",
      start: { x: roomW, y: roomD },
      end: { x: 0, y: roomD },
      thickness: wallT,
      height: wallH,
    },
    {
      id: "wall-west",
      name: "Wall 4 (West)",
      start: { x: 0, y: roomD },
      end: { x: 0, y: 0 },
      thickness: wallT,
      height: wallH,
    },
  ];
  const layers: PlanLayerVisibility = { ...DEFAULT_PLAN_LAYERS };
  return {
    projectName,
    roomName,
    selectedId: null,
    selectedIds: [],
    activeWallId: options?.blankPerimeter ? null : "wall-south",
    walls: options?.blankPerimeter ? [] : walls,
    objects: [],
    annotations: [],
    installSymbols: [],
    pipeRuns: [],
    installReferencePoints: [],
    installDimAnnotations: [],
    roomFinishes: createDefaultRoomFinishes(),
    tileAreas: [],
    wallFeatures: [],
    slopingCeiling: createDefaultSlopingCeiling("wall-north"),
    ceilingHeightZones: [],
    viewpoints: [],
    activeViewpointId: null,
    cameraPath: null,
    cursor: {
      worldX: roomW / 2,
      worldY: roomD / 2,
      distanceMm: 0,
      angleDeg: 0,
      heightMm: 0,
      wallId: null,
      nextObjectId: null,
    },
    roomHeightMm: wallH,
    snapEnabled: true,
    snapMm: 50,
    layers,
    activeLayerPresetId: "all",
    customLayerPresets: [],
    activeInstallDimStyleId: "standard",
    installDimStyleLibrary: [],
    lightingProfiles: [],
    activeLightingProfileId: null,
    spaceBookmarks: [],
    spaceViewBookmarks: {},
    sectionPlanes: [],
    activeSectionId: null,
    positionNumbers: createDefaultPositionNumbers(),
    ignoredClashKeys: [],
  };
}

export function roomBounds(scene: CadScene): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of scene.walls) {
    minX = Math.min(minX, w.start.x, w.end.x);
    minY = Math.min(minY, w.start.y, w.end.y);
    maxX = Math.max(maxX, w.start.x, w.end.x);
    maxY = Math.max(maxY, w.start.y, w.end.y);
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 4000, maxY: 3000 };
  }
  return { minX, minY, maxX, maxY };
}
