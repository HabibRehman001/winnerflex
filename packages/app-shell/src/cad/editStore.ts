import { create } from "zustand";
import {
  DEFAULT_ISLAND_PLACE_SPEC,
  type IslandRunPlaceSpec,
} from "./cabinetRunTools.js";
import type {
  FloorCeilingSubtype,
  InstallSymbolKind,
  PipeMediaType,
  PipeRoute,
  SurfaceSide,
} from "./sceneTypes.js";
import {
  FLOOR_CEILING_SUBTYPE_LABELS,
  INSTALL_KIND_LABELS,
  PIPE_DEFAULT_DIAMETER_MM,
  PIPE_MEDIA_LABELS,
  PIPE_ROUTE_LABELS,
} from "./sceneTypes.js";

export type EditMode =
  | "select"
  | "move"
  | "rotate"
  | "measure"
  | "calibrate-underlay"
  | "pan-underlay"
  | "annotate-text"
  | "annotate-callout"
  | "annotate-arrow"
  | "annotate-pen"
  | "draw-wall"
  | "draw-false-wall"
  | "draw-room"
  | "draw-worktop"
  | "draw-section"
  | "draw-pipe"
  | "draw-tile-rect"
  | "draw-tile-poly"
  | "draw-ceiling-zone"
  | "place-install"
  | "place-reference-point"
  | "place-camera-path-point"
  | "place-room-object"
  | "place-decor"
  | "place-corner-cabinet"
  | "place-island-run";

export type ViewFocus =
  | "plan"
  | "elevation"
  | "elevation-side"
  | "section"
  | "perspective";

export type RoomObjectPlaceSpec = {
  surface: SurfaceSide;
  subtype: FloorCeilingSubtype;
};

export type TileDrawStyle = "rect" | "poly";

export const EDIT_MODE_LABELS: Record<EditMode, string> = {
  select: "Select",
  move: "Move",
  rotate: "Rotate",
  measure: "Measure",
  "calibrate-underlay": "Calibrate underlay scale",
  "pan-underlay": "Pan plan underlay",
  "annotate-text": "Text annotation",
  "annotate-callout": "Callout",
  "annotate-arrow": "Arrow",
  "annotate-pen": "Pen / freehand",
  "draw-wall": "Add wall chain",
  "draw-false-wall": "Add false wall / partition",
  "draw-room": "Add rectangular room",
  "draw-worktop": "Draw worktop",
  "draw-section": "Place section cut",
  "draw-pipe": "Draw pipe run",
  "draw-tile-rect": "Draw tile rectangle",
  "draw-tile-poly": "Draw tile polygon",
  "draw-ceiling-zone": "Draw ceiling height zone",
  "place-install": "Place install symbol",
  "place-reference-point": "Place reference point",
  "place-camera-path-point": "Place camera path point",
  "place-room-object": "Place floor/ceiling object",
  "place-decor": "Place décor object",
  "place-corner-cabinet": "Place corner cabinet (L-snap)",
  "place-island-run": "Place island / freestanding run",
};

/** True when the edit mode is a whiteboard annotate / measure tool. */
export function isWhiteboardMode(mode: EditMode): boolean {
  return (
    mode === "measure" ||
    mode === "annotate-text" ||
    mode === "annotate-callout" ||
    mode === "annotate-arrow" ||
    mode === "annotate-pen"
  );
}

interface EditState {
  mode: EditMode;
  viewFocus: ViewFocus;
  wallPlacement: boolean;
  setWallPlacement: (enabled: boolean) => void;
  /** Kind used while mode === "place-install". */
  installPlaceKind: InstallSymbolKind;
  /** Spec used while mode === "place-room-object". */
  roomObjectPlace: RoomObjectPlaceSpec;
  /** Material preset id applied to newly free-drawn tile areas. */
  tileDrawFinishId: string;
  /** Catalog code queued for place-decor clicks. */
  decorPlaceCode: string | null;
  /** Spec used while mode === "place-island-run". */
  islandPlaceSpec: IslandRunPlaceSpec;
  /** Media used while mode === "draw-pipe". */
  pipeMedia: PipeMediaType;
  pipeDiameterMm: number;
  pipeRoute: PipeRoute;
  /**
   * Underside height (mm) applied when finishing draw-ceiling-zone.
   * Null → use scene.roomHeightMm at commit time.
   */
  ceilingZoneDraftHeightMm: number | null;
  setMode: (mode: EditMode) => void;
  setViewFocus: (focus: ViewFocus) => void;
  setInstallPlaceKind: (kind: InstallSymbolKind) => void;
  setRoomObjectPlace: (spec: RoomObjectPlaceSpec) => void;
  setTileDrawFinishId: (id: string) => void;
  setDecorPlaceCode: (code: string | null) => void;
  setIslandPlaceSpec: (patch: Partial<IslandRunPlaceSpec>) => void;
  setPipeMedia: (media: PipeMediaType) => void;
  setPipeDiameterMm: (mm: number) => void;
  setPipeRoute: (route: PipeRoute) => void;
  /** Enter place-install mode for a symbol kind (plan/elevation click). */
  beginPlaceInstall: (kind: InstallSymbolKind) => void;
  /** Enter place-reference-point mode (named XY datum on plan). */
  beginPlaceReferencePoint: () => void;
  /** Enter place-camera-path-point mode (walkthrough path on plan). */
  beginPlaceCameraPathPoint: () => void;
  /** Enter place-room-object mode (plan / perspective click). */
  beginPlaceRoomObject: (spec: RoomObjectPlaceSpec) => void;
  /** Enter free-draw tile mode (plan = floor, elevation = wall). */
  beginDrawTile: (style: TileDrawStyle) => void;
  /** Enter plan rect mode for a flat ceiling height zone. */
  beginDrawCeilingZone: () => void;
  setCeilingZoneDraftHeightMm: (mm: number | null) => void;
  /** Enter décor placement mode for a catalogue code. */
  beginPlaceDecor: (code: string) => void;
  /** Enter L-corner cabinet place mode (plan / perspective snap). */
  beginPlaceCornerCabinet: () => void;
  /** Enter freestanding island-run place mode (plan / perspective). */
  beginPlaceIslandRun: (spec?: Partial<IslandRunPlaceSpec>) => void;
  /** Enter draw-pipe mode with optional media/route. */
  beginDrawPipe: (opts?: {
    media?: PipeMediaType;
    diameterMm?: number;
    route?: PipeRoute;
  }) => void;
}

export const useEditStore = create<EditState>((set, get) => ({
  mode: "select",
  viewFocus: "plan",
  wallPlacement: true,
  setWallPlacement: (wallPlacement) => set({ wallPlacement }),
  installPlaceKind: "socket",
  roomObjectPlace: { surface: "floor", subtype: "beam" },
  tileDrawFinishId: "tile-ceramic-white",
  decorPlaceCode: null,
  islandPlaceSpec: { ...DEFAULT_ISLAND_PLACE_SPEC },
  pipeMedia: "water",
  pipeDiameterMm: PIPE_DEFAULT_DIAMETER_MM.water,
  pipeRoute: "floor",
  ceilingZoneDraftHeightMm: 2400,
  setMode: (mode) => {
    if (get().mode === mode) return;
    set({ mode });
  },
  setViewFocus: (viewFocus) => {
    if (get().viewFocus === viewFocus) return;
    set({ viewFocus });
  },
  setInstallPlaceKind: (kind) => {
    if (get().installPlaceKind === kind) return;
    set({ installPlaceKind: kind });
  },
  setRoomObjectPlace: (spec) => {
    const cur = get().roomObjectPlace;
    if (cur.surface === spec.surface && cur.subtype === spec.subtype) return;
    set({ roomObjectPlace: spec });
  },
  setTileDrawFinishId: (id) => {
    if (get().tileDrawFinishId === id) return;
    set({ tileDrawFinishId: id });
  },
  setDecorPlaceCode: (code) => {
    if (get().decorPlaceCode === code) return;
    set({ decorPlaceCode: code });
  },
  setIslandPlaceSpec: (patch) => {
    const cur = get().islandPlaceSpec;
    const next: IslandRunPlaceSpec = {
      ...cur,
      ...patch,
      unitCount: Math.max(
        1,
        Math.floor(patch.unitCount ?? cur.unitCount),
      ),
      unitWidthMm: Math.max(
        100,
        Math.round(patch.unitWidthMm ?? cur.unitWidthMm),
      ),
      depthMm: Math.max(200, Math.round(patch.depthMm ?? cur.depthMm)),
      gapMm: Math.max(0, Math.round(patch.gapMm ?? cur.gapMm)),
      rotYDeg: ((patch.rotYDeg ?? cur.rotYDeg) % 360 + 360) % 360,
      solidWidthMm: Math.max(
        400,
        Math.round(patch.solidWidthMm ?? cur.solidWidthMm),
      ),
      solidDepthMm: Math.max(
        400,
        Math.round(patch.solidDepthMm ?? cur.solidDepthMm),
      ),
      solidIsland: patch.solidIsland ?? cur.solidIsland,
    };
    set({ islandPlaceSpec: next });
  },
  setPipeMedia: (media) => {
    const cur = get();
    if (cur.pipeMedia === media) return;
    set({
      pipeMedia: media,
      pipeDiameterMm: PIPE_DEFAULT_DIAMETER_MM[media],
    });
  },
  setPipeDiameterMm: (mm) => {
    const n = Math.max(6, Math.round(mm));
    if (get().pipeDiameterMm === n) return;
    set({ pipeDiameterMm: n });
  },
  setPipeRoute: (route) => {
    if (get().pipeRoute === route) return;
    set({ pipeRoute: route });
  },
  beginPlaceInstall: (kind) => {
    set({ mode: "place-install", installPlaceKind: kind });
  },
  beginPlaceReferencePoint: () => {
    set({ mode: "place-reference-point" });
  },
  beginPlaceCameraPathPoint: () => {
    set({ mode: "place-camera-path-point" });
  },
  beginPlaceRoomObject: (spec) => {
    set({ mode: "place-room-object", roomObjectPlace: spec });
  },
  beginDrawTile: (style) => {
    set({
      mode: style === "rect" ? "draw-tile-rect" : "draw-tile-poly",
    });
  },
  beginDrawCeilingZone: () => {
    set({ mode: "draw-ceiling-zone" });
  },
  setCeilingZoneDraftHeightMm: (mm) => {
    if (mm == null) {
      if (get().ceilingZoneDraftHeightMm == null) return;
      set({ ceilingZoneDraftHeightMm: null });
      return;
    }
    const n = Math.max(1800, Math.min(6000, Math.round(mm)));
    if (get().ceilingZoneDraftHeightMm === n) return;
    set({ ceilingZoneDraftHeightMm: n });
  },
  beginPlaceDecor: (code) => {
    set({ mode: "place-decor", decorPlaceCode: code });
  },
  beginPlaceCornerCabinet: () => {
    set({ mode: "place-corner-cabinet" });
  },
  beginPlaceIslandRun: (spec) => {
    const cur = get().islandPlaceSpec;
    const next = spec ? { ...cur, ...spec } : cur;
    set({
      mode: "place-island-run",
      islandPlaceSpec: {
        ...DEFAULT_ISLAND_PLACE_SPEC,
        ...next,
        unitCount: Math.max(1, Math.floor(next.unitCount)),
        unitWidthMm: Math.max(100, Math.round(next.unitWidthMm)),
        depthMm: Math.max(200, Math.round(next.depthMm)),
        gapMm: Math.max(0, Math.round(next.gapMm)),
        rotYDeg: ((next.rotYDeg % 360) + 360) % 360,
        solidWidthMm: Math.max(400, Math.round(next.solidWidthMm)),
        solidDepthMm: Math.max(400, Math.round(next.solidDepthMm)),
      },
    });
  },
  beginDrawPipe: (opts) => {
    const media = opts?.media ?? get().pipeMedia;
    const route = opts?.route ?? get().pipeRoute;
    const diameterMm =
      opts?.diameterMm ??
      (opts?.media ? PIPE_DEFAULT_DIAMETER_MM[opts.media] : get().pipeDiameterMm);
    set({
      mode: "draw-pipe",
      pipeMedia: media,
      pipeRoute: route,
      pipeDiameterMm: Math.max(6, Math.round(diameterMm)),
    });
  },
}));

export function installPlaceModeLabel(kind: InstallSymbolKind): string {
  return `Place ${INSTALL_KIND_LABELS[kind].toLowerCase()}`;
}

export function roomObjectPlaceModeLabel(spec: RoomObjectPlaceSpec): string {
  if (spec.subtype === "hatch") return "Place floor hatch";
  if (spec.subtype === "soffit") return "Place soffit";
  const sub = FLOOR_CEILING_SUBTYPE_LABELS[spec.subtype].toLowerCase();
  return `Place ${spec.surface} ${sub}`;
}

export function tileDrawModeLabel(mode: EditMode): string {
  if (mode === "draw-tile-rect") return "Draw tile rectangle";
  if (mode === "draw-tile-poly") return "Draw tile polygon";
  return "Draw tile";
}

export function drawPipeModeLabel(
  media: PipeMediaType,
  route: PipeRoute,
  diameterMm: number,
): string {
  return `Draw ${PIPE_MEDIA_LABELS[media].toLowerCase()} ${PIPE_ROUTE_LABELS[route].toLowerCase()} pipe Ø${diameterMm}`;
}

/** Snap a world coordinate to the mm grid. */
export function snapWorld(v: number, step: number): number {
  if (step <= 0) return v;
  return Math.round(v / step) * step;
}
