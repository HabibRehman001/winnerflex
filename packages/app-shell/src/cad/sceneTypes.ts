/** Shared CAD scene graph types (clean-room; Winner Flex–like viewport sync). */

import type { FinishRef, MaterialPresetId } from "@studiocad/drawing";

export type Vec2 = { x: number; y: number };

export type { FinishRef, MaterialPresetId };

export type SceneObjectKind =
  | "wall"
  | "cabinet"
  | "island"
  | "door"
  | "window"
  | "niche"
  | "appliance"
  | "hood"
  | "worktop"
  | "plinth"
  | "skirting"
  | "filler"
  | "cornice"
  | "lightPelmet"
  | "ceilingLight"
  | "spotLight"
  | "underCabinetLight"
  | "plinthLight"
  | "handleLed"
  | "vitrineLight"
  | "underShelfLight"
  | "floorObject"
  | "ceilingObject"
  | "decor"
  | "annotation"
  | "mesh"
  | "other";

/** Floor / ceiling placeable subtypes (beams, soffits, hatches). */
export type FloorCeilingSubtype = "beam" | "soffit" | "hatch" | "generic";

/** Décor catalogue subtypes (plants, art, stools, accessories). */
export type DecorSubtype =
  | "plant"
  | "art"
  | "stool"
  | "accessory"
  | "generic";

export type SurfaceSide = "floor" | "ceiling";

/** Room sloping ceiling pitch (flat / single / dual). */
export type CeilingPitchMode = "flat" | "single" | "dual";

/**
 * Pitched ceiling plane(s) attached to room walls.
 * Angle or rise/run editable; heights sync across Plan / Elevation / Perspective.
 */
export interface SlopingCeiling {
  mode: CeilingPitchMode;
  /** Pitch from horizontal (degrees). Used when riseMm/runMm not both > 0. */
  angleDeg: number;
  /** Rise (mm) for rise:run annotation / alternate angle source. */
  riseMm: number;
  /** Run (mm) paired with riseMm. */
  runMm: number;
  /** Wall at the high side (single) or one abutment (dual). */
  highWallId: string | null;
  /** Dual pitch: optional second high wall; ridge is midway. */
  highWallIdB?: string | null;
  /** Absolute height at high side (mm); defaults to roomHeightMm. */
  highHeightMm?: number;
  /** Absolute height at low side / eaves (mm); derived from angle×span if unset. */
  lowHeightMm?: number;
}

/**
 * Flat ceiling height region on plan (Wave 11 types · Wave 13 W13-D UI).
 * Axis-aligned AABB in world mm; overrides sloping/room height inside the rect.
 * Drawn/edited on plan; 3D ceiling heightfield respects region heights.
 * Honesty: local height zones — not full BIM storeys.
 */
export interface CeilingHeightZone {
  id: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Absolute underside height from floor (mm). */
  heightMm: number;
  /** Optional display label; defaults to height readout. */
  label?: string;
}

/** Catalog purposes that drive sink/hob worktop cut-outs. */
export type WorktopCutoutPurpose = "Sink" | "Cooktops";

/**
 * Local sink/hob cut-out library kind (Wave 11).
 * Honesty: demo presets — not manufacturer CNC / template library.
 */
export type WorktopCutoutPresetKind =
  | "sink-single"
  | "sink-double"
  | "hob-600"
  | "hob-750";

/** Rectangular cut-out in plan (world mm), typically from a sink/hob footprint. */
export interface WorktopCutout {
  id: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  purpose: WorktopCutoutPurpose;
  /** Source appliance / sink object id when created from a footprint. */
  sourceObjectId?: string;
  /** Library preset id when placed from the sink/hob cut-out catalogue. */
  presetId?: WorktopCutoutPresetKind | string;
  /** BOM / quote / print code when set from a preset. */
  code?: string;
  /** Display label from catalogue (e.g. "Sink single"). */
  label?: string;
}

/** Seam join style between abutting worktop spans. */
export type WorktopJointStyle = "butt" | "dovetail";

/** Seam between abutting worktop spans (world mm plan segment). */
export interface WorktopJoint {
  id: string;
  a: Vec2;
  b: Vec2;
  /** Neighbor worktop id when the joint was derived from two spans. */
  otherWorktopId?: string;
  /** Manufacturing join style; defaults to butt. */
  style?: WorktopJointStyle;
  /** Dovetail finger / overlap depth (mm) when style === "dovetail". */
  overlapMm?: number;
}

/** Plan AABB edge of a worktop that can carry a waterfall / sideboard. */
export type WorktopWaterfallEdge = "minX" | "maxX" | "minY" | "maxY";

/** Alias — sideboard returns share the same plan edges as waterfalls. */
export type WorktopSideboardEdge = WorktopWaterfallEdge;

/**
 * Vertical waterfall end linked to a horizontal worktop (full drop).
 * Plan footprint is a thin strip along `edge`; perspective is a vertical slab.
 */
export interface WorktopWaterfall {
  id: string;
  edge: WorktopWaterfallEdge;
  /** Drop from worktop top face toward the floor (mm). */
  dropHeightMm: number;
  /**
   * Material thickness of the vertical slab (mm).
   * Defaults to the parent worktop thickness (`height`) when omitted.
   */
  thicknessMm?: number;
}

/**
 * Short sideboard / upstand return along a worktop edge (not a full waterfall).
 * Optional dovetail marks the return as a manufacturing end detail.
 */
export interface WorktopSideboard {
  id: string;
  edge: WorktopSideboardEdge;
  /** Rise above the worktop top face (mm). Typical 50–150. */
  heightMm: number;
  /**
   * Material thickness of the strip (mm).
   * Defaults to the parent worktop thickness (`height`) when omitted.
   */
  thicknessMm?: number;
  /** Outward overhang past the worktop plan edge (mm). */
  overhangMm: number;
  /** When true, the return is a dovetailed end. */
  dovetail?: boolean;
  /** Dovetail finger / overlap depth (mm) when dovetail is set. */
  dovetailOverlapMm?: number;
}

/**
 * Worktop edge-profile kind (local catalogue cue — not manufacturer CNC library).
 * Plan/Perspective draw simplified marks; BOM uses the preset `code`.
 */
export type WorktopEdgeProfileKind =
  | "square"
  | "bullnose"
  | "demiBullnose"
  | "bevel"
  | "chamfer"
  | "ogee"
  | "pencil"
  | "dupont";

/**
 * Assigned edge profile on a worktop run (persists on SceneObject / .scproj).
 * Honesty: local JSON catalogue — not manufacturer worktop CNC edge library.
 */
export interface WorktopEdgeProfile {
  /** Catalogue preset id (e.g. "bullnose"). */
  presetId: string;
  kind: WorktopEdgeProfileKind;
  /** BOM / quote / print code when set. */
  code: string;
  /** Display label from catalogue. */
  label?: string;
  /** Profile radius (bullnose / pencil) or bevel depth cue (mm). */
  detailMm?: number;
  /**
   * Edges carrying the profile. When omitted, all four AABB edges are marked
   * (plan cue); manufacturing still uses the catalogue code as a run option.
   */
  edges?: WorktopWaterfallEdge[];
}

/** Splash / upstand application mode for a worktop run. */
export type WorktopSplashMode = "tile" | "upstand" | "combined";

/**
 * Splash / upstand preset assigned to a worktop (persists .scproj).
 * May drive sideboard geometry and/or auto tile bands above the run.
 */
export interface WorktopSplashAssignment {
  /** Catalogue preset id. */
  presetId: string;
  /** BOM / quote code when set. */
  code: string;
  label?: string;
  mode: WorktopSplashMode;
  /** Splash / upstand rise (mm). */
  heightMm: number;
  /** Material / tile thickness cue (mm). */
  depthMm: number;
  /** Optional finish id for tile bands. */
  finishId?: string;
}

/**
 * False-wall / stud partition extras (Wave 13 · Lane B).
 * When set, wall is treated as an interior false wall (usually boundary=partition).
 */
export type FalseWallConstruction = "stud" | "block" | "panel";

export interface FalseWallMeta {
  construction: FalseWallConstruction;
  /** Optional B-face finish; A-face uses wall.finish / room default. */
  backFinish?: FinishRef;
  /** Extra depth cue beyond thickness for plan depth-preview edges (mm). */
  depthPreviewMm?: number;
}

export interface Wall {
  id: string;
  name: string;
  start: Vec2;
  end: Vec2;
  thickness: number;
  height: number;
  /** Virtual edges close open-plan rooms. Partitions sit inside the perimeter. */
  boundary?: "virtual" | "partition";
  /** Per-wall finish override; falls back to roomFinishes.walls. */
  finish?: FinishRef;
  /** Wave 13 · Lane B — false wall / stud partition meta (persists in .scproj). */
  falseWall?: FalseWallMeta;
}

/** Tile area surface — wall splash or floor polygon/rect. */
export type TileSurface = "wall" | "floor";

/**
 * Tile / splash area on a wall face or floor (elevation + plan cue + 3D slab).
 * Wall coords: along wall from wall.start; height from floor.
 * Floor coords: world plan XY; zMm is typically 0, heightMm unused for thickness
 * (depthMm is the vertical thickness of the floor tile slab).
 * Optional `polygon` enables free-draw beyond axis-aligned rectangles.
 */
export interface TileArea {
  id: string;
  name: string;
  /**
   * Wall id when surface === "wall".
   * For floor tiles use empty string or `"floor"`.
   */
  wallId: string;
  /** Defaults to "wall" when omitted (legacy rect bands). */
  surface?: TileSurface;
  /** Distance along wall axis from wall.start to left edge (mm). Floor: AABB min X. */
  alongMm: number;
  /** Horizontal span along the wall (mm). Floor: AABB width. */
  widthMm: number;
  /** Bottom of band above floor (mm). Floor tiles usually 0. */
  zMm: number;
  /** Vertical span (mm). Floor: AABB depth in plan Y. */
  heightMm: number;
  /** Protrusion from wall face / tile thickness (mm). */
  depthMm: number;
  finish: FinishRef;
  /** Source worktop id when auto-generated above a run. */
  sourceWorktopId?: string;
  /**
   * Free-draw polygon (≥3 verts, closed ring implied, no repeat vertex).
   * Wall: elevation space `{ x: alongMm, y: heightFromFloorMm }`.
   * Floor: world plan mm `{ x, y }`.
   * When set, AABB fields are the bounding box of the polygon.
   */
  polygon?: Vec2[];
}

/**
 * Wall-attached decorative feature: panel, dado / picture rail, or wall
 * skirting board (RE HasSkirting — distinct from cabinet toe-kick covering).
 * Same along-wall frame as TileArea; optional catalogue SKU for BOM / quote.
 */
export type WallFeatureKind =
  | "featurePanel"
  | "dadoRail"
  | "pictureRail"
  | "wallSkirting";

export interface WallFeature {
  id: string;
  kind: WallFeatureKind;
  name: string;
  wallId: string;
  /** Distance along wall axis from wall.start to left edge (mm). */
  alongMm: number;
  /** Horizontal span along the wall (mm). */
  widthMm: number;
  /** Bottom of feature above floor (mm). */
  zMm: number;
  /** Vertical span / profile height (mm). */
  heightMm: number;
  /** Profile depth / panel thickness protruding from wall face (mm). */
  depthMm: number;
  finish: FinishRef;
  /** Catalogue / finish accessory code for BOM & quote lines. */
  sku?: string;
  /** Optional catalog finish id (CATALOG_FINISHES). */
  finishId?: string;
  color?: string;
  description?: string;
}

export const WALL_FEATURE_KIND_LABELS: Record<WallFeatureKind, string> = {
  featurePanel: "Feature panel",
  dadoRail: "Dado rail",
  pictureRail: "Picture rail",
  wallSkirting: "Wall skirting",
};

/** Room-level default finishes (walls without override, floor, ceiling). */
export interface RoomFinishes {
  walls: FinishRef;
  floor: FinishRef;
  ceiling: FinishRef;
}

/** Cabinet / island handle style (Master §2). */
export type HandleStyle =
  | "none"
  | "bar"
  | "knob"
  | "integrated"
  | "cup"
  | "bow";

/** Which front edge the handle sits on. */
export type HandlePosition = "left" | "right" | "top" | "bottom";

/** Per-article handle configuration persisted on SceneObject. */
export interface ArticleHandle {
  style: HandleStyle;
  position: HandlePosition;
  /**
   * Offset (mm) from the chosen edge toward the cabinet centre.
   * For left/right: distance from that vertical edge.
   * For top/bottom: distance from that horizontal edge.
   */
  offsetMm: number;
  /** Demo style-library preset id (local packs — not manufacturer BTR). */
  presetId?: string;
  /** Visible grip length (mm) for bar / cup / bow — elev / perspective. */
  lengthMm?: number;
  /** Knob / cup diameter (mm). */
  diameterMm?: number;
  /** Metal / finish colour for 3D + elevation marks. */
  finishColor?: string;
}

/** Door / drawer front style ids (catalog presets). */
export type DoorFrontTypeId =
  | "slab"
  | "shaker"
  | "frame"
  | "glass"
  | "laminate"
  | "reeded"
  | "highgloss"
  | "matte";

/** Per-article door front selection. */
export interface ArticleDoorFront {
  typeId: DoorFrontTypeId;
  /** Optional finish override (CATALOG_FINISHES id); falls back to object.finishId. */
  finishId?: string;
  /** Demo style-library preset id (local packs — not manufacturer fronts). */
  presetId?: string;
}

/**
 * Accepted associated / linked product line on a placed article.
 * Persists on SceneObject / .scproj; rolls into BOM & quote.
 * Local rules only — not manufacturer BTR.
 */
export interface AssociatedProductLine {
  code: string;
  qty: number;
  role: "mandatory" | "optional";
  description?: string;
}

/**
 * Per-object hardware qty overrides (Wave 13 · W13-A).
 * Undefined fields keep local heuristic counts; set fields replace that kind.
 * Persist on SceneObject / .scproj — local CadShell only, not manufacturer BTR.
 */
export interface HardwareFittingsOverride {
  hinge?: number;
  runner?: number;
  leg?: number;
  connector?: number;
}

/** Appliance fuel / energy type. */
export type ApplianceFuel = "electric" | "gas" | "induction" | "other";

/** Appliance door hinge side. */
export type ApplianceHinge = "left" | "right" | "top" | "none";

/**
 * Integrated appliance configuration (Master §2).
 * Niche dims describe the clear opening; builtIn vs freestanding are exclusive flags.
 */
export interface ApplianceConfig {
  /** True when the unit sits in a cabinet niche / housing. */
  builtIn: boolean;
  /** True when the unit stands free (not built-in). */
  freestanding: boolean;
  fuel?: ApplianceFuel;
  hinge?: ApplianceHinge;
  /**
   * Plan swing arc radius / leaf depth (mm). When unset, defaults to carcass
   * width. Guide overlay only — not manufacturer clearance.
   */
  swingDepthMm?: number;
  /** When true, niche dims drive housing fit checks / BOM codes. */
  nicheFit?: boolean;
  nicheWidthMm?: number;
  nicheHeightMm?: number;
  nicheDepthMm?: number;
}

export interface SceneObject {
  id: string;
  kind: SceneObjectKind;
  name: string;
  sku?: string;
  description?: string;
  wallId?: string | null;
  /** Plan origin (mm), world XY. */
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  /** Degrees around world Z (plan). */
  rotYDeg: number;
  /**
   * Door / cabinet door swing hinge side.
   * Doors: explicit. Cabinets/islands: optional override; otherwise inferred
   * from handle position (hinge opposite handle).
   */
  swing?: "left" | "right";
  /**
   * Per-object aisle clearance depth (mm) in front of base furniture.
   * Overrides project / shop default when set. Guide overlay only.
   */
  aisleClearanceMm?: number;
  /**
   * Plan swing arc radius / door leaf depth (mm) for cabinets / islands.
   * Appliances may also set `applianceConfig.swingDepthMm`. Guide overlay only.
   */
  swingDepthMm?: number;
  /**
   * Wall openings (`door` / `window` / `niche`):
   * - width × height = clear opening in the wall face
   * - depth = door leaf / window frame thickness, or niche recess depth
   * - z = sill height (0 for floor-level doors)
   * Niches with depth ≈ wall thickness act as through-passages.
   * Door/window frame extras (Wave 11 · Lane 12):
   * - sillDepthMm = sill ledge projection into the room
   * - revealMm = plaster/frame reveal around the clear opening
   * Lintel height is derived as z + height (not stored separately).
   */
  color?: string;
  /**
   * Door/window sill ledge depth into the room (mm). Persists in .scproj.
   * Undefined → kind default (see openings.ts).
   */
  sillDepthMm?: number;
  /**
   * Door/window reveal around the clear opening (mm). Persists in .scproj.
   * Undefined → DEFAULT_OPENING_REVEAL_MM.
   */
  revealMm?: number;
  /**
   * Trim / recess offset (mm). Plinth toe-kick recess, cornice/pelmet
   * front overhang, or filler front inset.
   */
  trimOffsetMm?: number;
  /**
   * Parent cabinet/island ids for covering panels (plinth / cornice / pelmet /
   * filler). Single-unit coverings use one id; run strips spanning a contiguous
   * bank list every covered unit. Survives .scproj round-trip.
   */
  coveringParentIds?: string[];
  /** Catalog finish / material id (see CATALOG_FINISHES). */
  finishId?: string;
  /**
   * When true on a cabinet/island, the front is treated as veneered and
   * uses finishId/color for the live 3D tint.
   */
  veneer?: boolean;
  /**
   * Per-article handle style / edge / offset (cabinets & islands).
   * Persists on the instance in CadScene / .scproj.
   */
  handle?: ArticleHandle;
  /**
   * Door / drawer front style + optional finish override (cabinets & islands).
   */
  doorFront?: ArticleDoorFront;
  /**
   * Appliance configuration (niche dims, built-in vs freestanding, fuel, hinge).
   */
  applianceConfig?: ApplianceConfig;
  /**
   * Mandatory / optional associated products accepted at place time.
   * Included in BOM / quote; survives .scproj round-trip with the parent.
   */
  associatedProducts?: AssociatedProductLine[];
  /**
   * Optional hinge / runner / leg / connector qty overrides (Wave 13 · W13-A).
   * Hardware BOM / tech pack / CSV use these when set; otherwise heuristics.
   * Survives .scproj round-trip with the parent cabinet / island.
   */
  hardwareFittings?: HardwareFittingsOverride;
  /**
   * Shared id when objects were placed together as a macro / group.
   * Selecting any member can expand to the whole group in the UI.
   */
  groupId?: string;
  /** Display name of the macro/group that created this instance. */
  groupName?: string;
  /**
   * Shared id for a freestanding / island cabinet run (Wave 10).
   * Units with the same id align, distribute, fill gaps, and auto-worktop
   * as one bank. Survives .scproj round-trip; wallId stays null.
   */
  islandRunId?: string;
  /**
   * Blob or remote URL for an imported .gltf/.glb (kind === "mesh").
   * Perspective loads this via GLTFLoader / drei useGLTF.
   */
  gltfUrl?: string;
  /** Original file name for imported models. */
  sourceFileName?: string;
  /**
   * Companion blob URLs keyed by file name (external .gltf buffers/images).
   */
  gltfCompanionUrls?: Record<string, string>;
  /**
   * Local AABB min corner in metres at import time — used to seat the mesh
   * so plan origin matches the footprint rectangle.
   */
  gltfOriginOffset?: { x: number; y: number; z: number };
  /**
   * Optional plan polygon in absolute world mm (closed ring, no repeat vertex).
   * When set, Plan draws the polygon; width/depth remain the AABB.
   * For worktops, height is thickness (mm).
   */
  outline?: Vec2[];
  /** Sink/hob cut-outs (worktop only); plan + perspective hole. */
  cutouts?: WorktopCutout[];
  /** Joints / seams between abutting worktop spans. */
  joints?: WorktopJoint[];
  /** Waterfall ends (worktop only); linked vertical drops to floor/mid-height. */
  waterfalls?: WorktopWaterfall[];
  /** Sideboard / dovetail returns (worktop only); short upstand strips. */
  sideboards?: WorktopSideboard[];
  /**
   * Edge profile from local catalogue (worktop only).
   * Persists in .scproj; appears on BOM / worktop print when `code` is set.
   */
  edgeProfile?: WorktopEdgeProfile;
  /**
   * Splash / upstand preset from local catalogue (worktop only).
   * May sync sideboard strips + tile bands; BOM uses `code` when set.
   */
  splash?: WorktopSplashAssignment;
  /**
   * Design-time light fixture fields (ceiling / spot / under-cabinet / plinth /
   * handle LED / vitrine / under-shelf).
   * When unset, lights default to enabled at intensity 1 with `color` / warm white.
   */
  lightEnabled?: boolean;
  /** Relative fixture intensity (0–2 typical); scaled by Night/Day mood recipe. */
  lightIntensity?: number;
  /** Emitter color hex; falls back to `color` then warm white. */
  lightColor?: string;
  /** Color temperature in Kelvin (≈2700–6500); drives preview tint when set. */
  lightColorTemp?: number;
  /**
   * Subtype for floorObject / ceilingObject (beam, soffit, hatch, generic).
   */
  surfaceObjectSubtype?: FloorCeilingSubtype;
  /**
   * Subtype for décor catalogue objects (plant, art, stool, accessory).
   */
  decorSubtype?: DecorSubtype;
}

/** Whiteboard mark kinds (§17 annotate / measure). Legacy entries omit kind → text. */
export type AnnotationKind =
  | "text"
  | "callout"
  | "arrow"
  | "pen"
  | "measure";

/** Sheet / viewport the mark belongs to. Defaults to plan. */
export type AnnotationView = "plan" | "elevation";

/**
 * Whiteboard overlay mark persisted on CadScene / .scproj.
 * Local-only — not Flex Cloud collaborative whiteboard.
 *
 * Plan coords: world mm XY.
 * Elevation coords: x = along wall (mm), y = height from floor (mm); set wallId.
 */
export interface Annotation {
  id: string;
  /** Defaults to "text" when omitted (legacy .scproj / demo). */
  kind?: AnnotationKind;
  text: string;
  x: number;
  y: number;
  /** End point for arrow / measure / callout text anchor. */
  x2?: number;
  y2?: number;
  /** Freehand stroke polyline (kind === "pen"), world or elev mm. */
  points?: Vec2[];
  /** Which drawing sheet; defaults to "plan". */
  view?: AnnotationView;
  /** Elevation wall attachment when view === "elevation". */
  wallId?: string | null;
  /** Optional stroke / fill hint (CSS color). */
  color?: string;
}

export const ANNOTATION_KIND_LABELS: Record<AnnotationKind, string> = {
  text: "Text",
  callout: "Callout",
  arrow: "Arrow",
  pen: "Pen",
  measure: "Measure",
};

export function resolveAnnotationKind(a: Annotation): AnnotationKind {
  return a.kind ?? "text";
}

export function resolveAnnotationView(a: Annotation): AnnotationView {
  return a.view ?? "plan";
}

/** Euclidean length for measure / arrow (or polyline length for pen). */
export function annotationDistanceMm(a: Annotation): number {
  if (a.points && a.points.length >= 2) {
    let len = 0;
    for (let i = 1; i < a.points.length; i++) {
      const p0 = a.points[i - 1]!;
      const p1 = a.points[i]!;
      len += Math.hypot(p1.x - p0.x, p1.y - p0.y);
    }
    return len;
  }
  return Math.hypot((a.x2 ?? a.x) - a.x, (a.y2 ?? a.y) - a.y);
}

/** Display label — measure falls back to “N mm” when text empty. */
export function annotationDisplayText(a: Annotation): string {
  const kind = resolveAnnotationKind(a);
  if (kind === "measure") {
    const t = a.text?.trim();
    if (t) return t;
    return `${Math.round(annotationDistanceMm(a))} mm`;
  }
  return a.text ?? "";
}

/** Electrical / plumbing install symbols (plan + elevation marks). */
export type InstallSymbolKind =
  | "socket"
  | "switch"
  | "water"
  | "drain"
  | "gas"
  /** Floor gully / floor drain (plan disc distinct from wall drain). */
  | "floorDrain"
  /** Floor supply point. */
  | "floorSupply"
  /** Extract / extract fan (typically ceiling). */
  | "extract"
  /** Ceiling electrical outlet. */
  | "ceilingOutlet"
  /** Ceiling ventilation grille. */
  | "ceilingVent";

/** Where the symbol mounts in the room volume. */
export type InstallMount = "wall" | "floor" | "ceiling";

export interface InstallSymbol {
  id: string;
  kind: InstallSymbolKind;
  name: string;
  /** Plan position (world mm). */
  x: number;
  y: number;
  /** Mount height from floor (mm) — elevation mark. */
  heightMm: number;
  /** Wall / floor / ceiling mount (defaults from kind when omitted). */
  mount?: InstallMount;
  /** Optional wall attachment. */
  wallId?: string | null;
  /** Offset along wall from wall.start (mm). */
  wallOffsetMm?: number;
  /** Offset from wall face into room (mm). */
  faceOffsetMm?: number;
  /** BOM / schedule code. */
  code?: string;
  note?: string;
}

/** Pipe / service media for install runs. */
export type PipeMediaType = "water" | "gas" | "drain";

/** Route surface hint for pipe runs (plan polyline). */
export type PipeRoute = "wall" | "floor" | "ceiling";

/**
 * Simple pipe / service run (polyline in plan).
 * Diameter + media type persist; length feeds install BOM / DXF.
 */
export interface PipeRun {
  id: string;
  name: string;
  media: PipeMediaType;
  /** Nominal outer diameter (mm). */
  diameterMm: number;
  /** Plan polyline vertices (world mm). */
  points: Vec2[];
  /** Elevation of run centreline from floor (mm). */
  heightMm: number;
  route: PipeRoute;
  code?: string;
  note?: string;
  /** Optional linked install symbol endpoints. */
  fromSymbolId?: string | null;
  toSymbolId?: string | null;
}

/**
 * Named installation reference / datum point on plan (XY marker).
 * Wave 6 · W6-H — leaders/dims to nearest wall; fitting-plan lite.
 */
export interface InstallReferencePoint {
  id: string;
  /** Display name e.g. "RP1", "Datum A". */
  name: string;
  /** Plan position (world mm). */
  x: number;
  y: number;
  /** Optional schedule / sheet code. */
  code?: string;
  note?: string;
  /** Optional cached nearest wall (recomputed if omitted). */
  wallId?: string | null;
}

/**
 * Persisted fitting-plan dimension / leader annotation (install layer).
 * Generated by fitting-plan lite; not Winner MSA / ERP background jobs.
 */
export interface InstallDimAnnotation {
  id: string;
  /** Source entity id (symbol / pipe / reference / wall chain). */
  targetId: string;
  targetKind: "symbol" | "pipe" | "ref" | "chain";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Dimension label (typically mm distance). */
  label: string;
  wallId?: string | null;
}

export interface CursorInfo {
  worldX: number;
  worldY: number;
  distanceMm: number;
  angleDeg: number;
  heightMm: number;
  wallId: string | null;
  nextObjectId: string | null;
}

/**
 * Plan section cut line (world mm). Elevation-like sectional view looks along
 * the left-hand normal of a→b when lookSign === 1.
 */
export interface SectionPlane {
  id: string;
  name: string;
  a: Vec2;
  b: Vec2;
  /** +1 = look left of a→b; −1 = look right. */
  lookSign: 1 | -1;
  /** Half-depth of the cut band around the plane (mm). */
  depthMm: number;
}

/** Object position / article numbers on plan & elevations (§8). */
export interface PositionNumberSettings {
  visible: boolean;
  showOnElevations: boolean;
  /** objectId → 1-based position number. */
  assignments: Record<string, number>;
}

export function createDefaultPositionNumbers(): PositionNumberSettings {
  return {
    visible: true,
    showOnElevations: true,
    assignments: {},
  };
}

/** Plan / Room layer toggles (Winner Flex–style show/hide). */
export type PlanLayerId =
  | "walls"
  | "cabinets"
  | "appliances"
  | "doors"
  | "swings"
  | "clearances"
  | "islands"
  | "hoods"
  | "worktops"
  | "coverings"
  | "lights"
  | "tiles"
  | "wallFeatures"
  | "dimensions"
  | "annotations"
  | "install"
  | "sections"
  | "positionNumbers"
  | "floorCeiling"
  | "ceilingZones";

export type PlanLayerVisibility = Record<PlanLayerId, boolean>;

export const DEFAULT_PLAN_LAYERS: PlanLayerVisibility = {
  walls: true,
  cabinets: true,
  appliances: true,
  doors: true,
  swings: true,
  clearances: true,
  islands: true,
  hoods: true,
  worktops: true,
  coverings: true,
  lights: true,
  tiles: true,
  wallFeatures: true,
  dimensions: true,
  annotations: true,
  install: true,
  sections: true,
  positionNumbers: true,
  floorCeiling: true,
  ceilingZones: true,
};

export const PLAN_LAYER_LABELS: Record<PlanLayerId, string> = {
  walls: "Walls",
  cabinets: "Cabinets",
  appliances: "Appliances",
  doors: "Doors / openings",
  swings: "Door / appliance swings",
  clearances: "Furniture clearance bands",
  islands: "Islands",
  hoods: "Hoods",
  worktops: "Worktops",
  coverings: "Coverings",
  lights: "Lights",
  tiles: "Tile areas",
  wallFeatures: "Feature panels / rails / skirting",
  dimensions: "Dimensions",
  annotations: "Whiteboard / annotations",
  install: "Install / electrical",
  sections: "Section marks",
  positionNumbers: "Position numbers",
  floorCeiling: "Floor / ceiling objects",
  ceilingZones: "Ceiling height zones",
};

export const FLOOR_CEILING_SUBTYPE_LABELS: Record<FloorCeilingSubtype, string> =
  {
    beam: "Beam",
    soffit: "Soffit",
    hatch: "Floor hatch",
    generic: "Generic",
  };

export const DECOR_SUBTYPE_LABELS: Record<DecorSubtype, string> = {
  plant: "Plant",
  art: "Wall art",
  stool: "Stool",
  accessory: "Accessory",
  generic: "Decor",
};

export const INSTALL_KIND_LABELS: Record<InstallSymbolKind, string> = {
  socket: "Socket",
  switch: "Switch",
  water: "Water",
  drain: "Drain",
  gas: "Gas",
  floorDrain: "Floor drain",
  floorSupply: "Floor supply",
  extract: "Extract",
  ceilingOutlet: "Ceiling outlet",
  ceilingVent: "Ceiling vent",
};

/** Default mount heights (mm from floor). */
export const INSTALL_DEFAULT_HEIGHT_MM: Record<InstallSymbolKind, number> = {
  socket: 300,
  switch: 1100,
  water: 600,
  drain: 50,
  gas: 700,
  floorDrain: 0,
  floorSupply: 0,
  extract: 2450,
  ceilingOutlet: 2450,
  ceilingVent: 2450,
};

export const INSTALL_DEFAULT_CODE: Record<InstallSymbolKind, string> = {
  socket: "E-SOCKET",
  switch: "E-SWITCH",
  water: "P-WATER",
  drain: "P-DRAIN",
  gas: "P-GAS",
  floorDrain: "P-FDRN",
  floorSupply: "P-FSUP",
  extract: "M-EXTRACT",
  ceilingOutlet: "E-COUT",
  ceilingVent: "M-CVENT",
};

export const INSTALL_DEFAULT_MOUNT: Record<InstallSymbolKind, InstallMount> = {
  socket: "wall",
  switch: "wall",
  water: "wall",
  drain: "floor",
  gas: "wall",
  floorDrain: "floor",
  floorSupply: "floor",
  extract: "ceiling",
  ceilingOutlet: "ceiling",
  ceilingVent: "ceiling",
};

export const PIPE_MEDIA_LABELS: Record<PipeMediaType, string> = {
  water: "Water",
  gas: "Gas",
  drain: "Drain",
};

export const PIPE_DEFAULT_DIAMETER_MM: Record<PipeMediaType, number> = {
  water: 15,
  gas: 22,
  drain: 50,
};

export const PIPE_DEFAULT_CODE: Record<PipeMediaType, string> = {
  water: "PIPE-W",
  gas: "PIPE-G",
  drain: "PIPE-D",
};

export const PIPE_ROUTE_LABELS: Record<PipeRoute, string> = {
  wall: "Wall",
  floor: "Floor",
  ceiling: "Ceiling",
};

/**
 * Named Perspective camera bookmark (meters, Y-up).
 * Persisted in CadScene / .scproj / .studiocad.json for presentation restore.
 */
export interface SavedCameraViewpoint {
  id: string;
  name: string;
  position: [number, number, number];
  target: [number, number, number];
  /** Vertical field of view in degrees (PerspectiveCamera.fov). */
  fov: number;
}

/** Walk (eye-level) vs orbit (elevated look-at) when playing a camera path. */
export type CameraPathPlayMode = "walk" | "orbit";

/**
 * One authored walkthrough / camera-path stop on the plan (mm, SVG y-down).
 * Optional viewpointId links look-at / FOV during Perspective playback.
 * Honesty: local WebGL path — not Flex Cloud tour.
 */
export interface CameraPathPoint {
  id: string;
  /** Plan X mm. */
  x: number;
  /** Plan Y mm. */
  y: number;
  /** Eye height mm from floor (default ≈ 1600). */
  eyeHeightMm?: number;
  /** Optional display label (defaults to P1, P2, …). */
  name?: string;
  /** Optional linked SavedCameraViewpoint id for look-at / FOV. */
  viewpointId?: string | null;
  /** Optional dwell override at this point (seconds). */
  dwellSec?: number;
}

/**
 * Authorable camera path persisted on CadScene / .scproj.
 * Played locally in Perspective WebGL — not a Flex Cloud / Showcase360 tour.
 */
export interface CameraPath {
  id: string;
  name: string;
  /** Default play style (UI may override per-play). */
  mode: CameraPathPlayMode;
  points: CameraPathPoint[];
  /** Seconds to travel between consecutive points. */
  segmentSec?: number;
  /** Default dwell at each point (seconds). */
  dwellSec?: number;
  /** When true, playback loops until stopped. */
  loop?: boolean;
}

/** One fixture row inside a named design-time lighting profile. */
export interface DesignLightingFixtureSnap {
  objectId: string;
  kind: SceneObjectKind;
  lightEnabled: boolean;
  lightIntensity: number;
  lightColor: string;
  lightColorTemp?: number;
  /** Parent cabinet id when the fixture was linked via description. */
  parentId?: string;
}

/**
 * Named design-time lighting profile (fixture set + intensities).
 * Persisted on CadScene / .scproj — independent of Perspective mood presets.
 */
export interface DesignLightingProfile {
  id: string;
  name: string;
  fixtures: DesignLightingFixtureSnap[];
  savedAt?: string;
}

/**
 * Parked (inactive) room/space content for multi-room floor plans.
 * The active space always lives on CadScene root fields (walls/objects/…).
 * Legacy single-room projects omit `spaces` / `spaceOrder` entirely.
 */
export interface CadSpaceSnapshot {
  id: string;
  name: string;
  walls: Wall[];
  objects: SceneObject[];
  annotations: Annotation[];
  installSymbols: InstallSymbol[];
  pipeRuns: PipeRun[];
  installReferencePoints: InstallReferencePoint[];
  installDimAnnotations: InstallDimAnnotation[];
  roomFinishes: RoomFinishes;
  tileAreas: TileArea[];
  wallFeatures: WallFeature[];
  slopingCeiling: SlopingCeiling;
  /** Flat ceiling height regions (plan labels + height overrides). */
  ceilingHeightZones: CeilingHeightZone[];
  sectionPlanes: SectionPlane[];
  activeSectionId: string | null;
  positionNumbers: PositionNumberSettings;
  roomHeightMm: number;
  selectedId: string | null;
  selectedIds: string[];
  activeWallId: string | null;
}

/**
 * Plan floorplan image underlay (scan-to-trace lite).
 * Honesty: local image only — not LiDAR / Cyncly Scan / PDF raster engine.
 */
export type PlanImageUnderlay = {
  dataUrl: string;
  fileName?: string;
  /** 0–1 */
  opacity: number;
  /** World origin of image top-left (SVG y-down plan space). */
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  visible: boolean;
  /**
   * Plan pan nudge (mm) applied on top of x/y.
   * Display origin = (x + offsetX, y + offsetY). Persisted in .scproj.
   */
  offsetX?: number;
  /** Plan pan nudge (mm); see offsetX. */
  offsetY?: number;
  /** Natural image pixel width (for mm/px calibration). */
  naturalWidthPx?: number;
  /** Natural image pixel height (for mm/px calibration). */
  naturalHeightPx?: number;
  /** Uniform millimetres per image pixel (derived or user-set). */
  mmPerPx?: number;
  /** When true, block opacity / scale / calibrate / pan edits until unlocked. */
  locked?: boolean;
};

export interface CadScene {
  projectName: string;
  drawingDefaults?: import("./drawingDefaults.js").DrawingDefaults;
  /** Optional plan scan / floorplan image underlay. */
  planUnderlay?: PlanImageUnderlay | null;
  /** Display name for the current (active) room/space (Room menu). */
  roomName: string;
  /** Primary selection (sidebar / elevation focus). */
  selectedId: string | null;
  /** Multi-select set; includes selectedId when set. */
  selectedIds: string[];
  activeWallId: string | null;
  walls: Wall[];
  objects: SceneObject[];
  annotations: Annotation[];
  /** Electrical / plumbing / sanitary install symbols. */
  installSymbols: InstallSymbol[];
  /** Pipe / service runs (polyline + diameter + media). */
  pipeRuns: PipeRun[];
  /** Named install reference / datum points (XY markers). */
  installReferencePoints: InstallReferencePoint[];
  /** Fitting-plan lite dimension / leader annotations (install layer). */
  installDimAnnotations: InstallDimAnnotation[];
  /** Room wall / floor / ceiling finish presets (§5). */
  roomFinishes: RoomFinishes;
  /** Tile / splash rectangles on walls. */
  tileAreas: TileArea[];
  /** Feature panels, dado rails, picture rails on walls. */
  wallFeatures: WallFeature[];
  /** Pitched / sloping ceiling (flat when mode === "flat"). */
  slopingCeiling: SlopingCeiling;
  /** Flat ceiling height regions on plan (Wave 11). */
  ceilingHeightZones: CeilingHeightZone[];
  /** Plan section cut planes (§8 sectional views). */
  sectionPlanes: SectionPlane[];
  /** Active section shown in the sectional viewport. */
  activeSectionId: string | null;
  /** Sequential article position numbers on drawings. */
  positionNumbers: PositionNumberSettings;
  cursor: CursorInfo;
  roomHeightMm: number;
  /** Grid / move snap (mm). */
  snapEnabled: boolean;
  snapMm: number;
  layers: PlanLayerVisibility;
  /**
   * Active named layer preset id (Furniture / Install / Worktop / Covering / All /
   * custom). Persists in .scproj; custom bodies also in localStorage +
   * `customLayerPresets` for project portability (Wave 13 · W13-G).
   */
  activeLayerPresetId: string | null;
  /**
   * Project-embedded custom layer presets (portability with .scproj).
   * Built-ins are not stored here. Honesty: local layer chrome — not Flex Cloud.
   */
  customLayerPresets?: import("./layerPresets.js").NamedLayerPreset[];
  /**
   * Active install dim / leader style template id (Wave 13 · W13-C).
   * Persists in .scproj; built-ins + localStorage customs; optional scene library.
   */
  activeInstallDimStyleId?: string | null;
  /**
   * Project-embedded custom install dim style presets (portability with .scproj).
   * Built-ins are not stored here.
   */
  installDimStyleLibrary?: import("./installDimStyles.js").InstallDimStylePreset[];
  /** Named Perspective camera bookmarks (presentation / showcase). */
  viewpoints: SavedCameraViewpoint[];
  /** Last restored / saved viewpoint id (optional). */
  activeViewpointId: string | null;
  /**
   * Named space bookmarks: jump to spaceId + camera/viewpoint id
   * (Wave 13 · W13-G). Persists in .scproj.
   */
  spaceBookmarks?: import("./cadSpaces.js").SpaceBookmark[];
  /**
   * Auto per-space last layer preset + viewpoint, restored on space switch.
   * Keyed by space id. Persists in .scproj.
   */
  spaceViewBookmarks?: Record<
    string,
    import("./cadSpaces.js").SpaceViewBookmark
  >;
  /**
   * Local walkthrough / camera path (plan points → Perspective play).
   * Honesty: WebGL path — not Flex Cloud tour.
   */
  cameraPath?: CameraPath | null;
  /** Named design-time lighting profiles (fixture set + intensities). */
  lightingProfiles?: DesignLightingProfile[];
  /** Last applied / saved design lighting profile id. */
  activeLightingProfileId?: string | null;
  /**
   * Multi-room: ordered space ids for tabs. Omitted on legacy single-room files.
   * Active space content is on root fields; inactive entries live in `spaces`.
   */
  spaceOrder?: string[];
  /** Multi-room: id of the space currently on root fields. */
  activeSpaceId?: string | null;
  /** Multi-room: parked (inactive) space snapshots keyed by id. */
  spaces?: Record<string, CadSpaceSnapshot>;
  /**
   * Ignored clash pair keys (`idA|idB`, sorted). Persists in .scproj so
   * intentionally overlapping pairs stay silenced across reloads.
   */
  ignoredClashKeys?: string[];
  /**
   * Project default aisle clearance depth (mm) for furniture bands / design-check.
   * Per-object `aisleClearanceMm` overrides; unset falls back to shop prefs then 1000.
   * Guide overlays only — not building-code egress.
   */
  aisleClearanceMm?: number;
  /**
   * Last Design → Check design… run timestamp (ms). Persists in .scproj.
   * Heuristic local suite — not manufacturer validation.
   */
  lastDesignCheckAt?: number | null;
}

export type CadSceneListener = () => void;
