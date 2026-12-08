/**
 * Multi-room / multi-space floor plans for CadShell.
 *
 * Active space content lives on CadScene root fields (walls/objects/…).
 * Inactive spaces are parked in `scene.spaces`. Legacy single-room projects
 * omit spaceOrder/spaces and keep working unchanged until a second space is added.
 *
 * Wave 13 · W13-G: space view bookmarks (last layer preset + viewpoint per space)
 * and named space bookmarks (jump to space + camera viewpoint).
 */

import {
  createDefaultSlopingCeiling,
  normalizeCeilingHeightZones,
} from "./slopingCeiling.js";
import { createDefaultRoomFinishes } from "./finishes.js";
import {
  createDefaultPositionNumbers,
  type Annotation,
  type CadScene,
  type CadSpaceSnapshot,
  type CeilingHeightZone,
  type InstallDimAnnotation,
  type InstallReferencePoint,
  type InstallSymbol,
  type PipeRun,
  type SceneObject,
  type SectionPlane,
  type TileArea,
  type Wall,
  type WallFeature,
} from "./sceneTypes.js";

export const DEFAULT_SPACE_ID = "space-1";

export const SPACE_BOOKMARK_HONESTY =
  "Local space bookmarks — not Flex Cloud multi-space sync.";

export type CadSpaceListItem = {
  id: string;
  name: string;
  active: boolean;
};

/**
 * Auto-captured per-space view state restored on space switch.
 * Persists on CadScene.spaceViewBookmarks in .scproj.
 */
export type SpaceViewBookmark = {
  layerPresetId: string | null;
  viewpointId: string | null;
};

/**
 * Named user bookmark: active space + camera/viewpoint (+ optional layer preset).
 * Persists on CadScene.spaceBookmarks in .scproj.
 */
export type SpaceBookmark = {
  id: string;
  name: string;
  spaceId: string;
  viewpointId: string | null;
  layerPresetId?: string | null;
};

function newSpaceId(): string {
  return `space-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Empty rectangular room snapshot (4 walls) for Add space. */
export function createEmptySpaceSnapshot(
  id: string,
  name: string,
  roomHeightMm = 2500,
): CadSpaceSnapshot {
  const roomW = 4000;
  const roomD = 3000;
  const wallT = 100;
  const wallH = roomHeightMm;
  const walls: Wall[] = [
    {
      id: `${id}-wall-south`,
      name: "Wall 1 (South)",
      start: { x: 0, y: 0 },
      end: { x: roomW, y: 0 },
      thickness: wallT,
      height: wallH,
    },
    {
      id: `${id}-wall-east`,
      name: "Wall 2 (East)",
      start: { x: roomW, y: 0 },
      end: { x: roomW, y: roomD },
      thickness: wallT,
      height: wallH,
    },
    {
      id: `${id}-wall-north`,
      name: "Wall 3 (North)",
      start: { x: roomW, y: roomD },
      end: { x: 0, y: roomD },
      thickness: wallT,
      height: wallH,
    },
    {
      id: `${id}-wall-west`,
      name: "Wall 4 (West)",
      start: { x: 0, y: roomD },
      end: { x: 0, y: 0 },
      thickness: wallT,
      height: wallH,
    },
  ];
  return {
    id,
    name,
    walls,
    objects: [],
    annotations: [],
    installSymbols: [],
    pipeRuns: [],
    installReferencePoints: [],
    installDimAnnotations: [],
    roomFinishes: createDefaultRoomFinishes(),
    tileAreas: [],
    wallFeatures: [],
    slopingCeiling: createDefaultSlopingCeiling(`${id}-wall-north`),
    ceilingHeightZones: [],
    sectionPlanes: [],
    activeSectionId: null,
    positionNumbers: createDefaultPositionNumbers(),
    roomHeightMm: wallH,
    selectedId: null,
    selectedIds: [],
    activeWallId: `${id}-wall-south`,
  };
}

/** Capture active root fields into a parked space snapshot. */
export function captureActiveSpace(scene: CadScene, spaceId: string): CadSpaceSnapshot {
  return {
    id: spaceId,
    name: scene.roomName?.trim() || "Room",
    walls: structuredClone(scene.walls) as Wall[],
    objects: structuredClone(scene.objects) as SceneObject[],
    annotations: structuredClone(scene.annotations ?? []) as Annotation[],
    installSymbols: structuredClone(scene.installSymbols ?? []) as InstallSymbol[],
    pipeRuns: structuredClone(scene.pipeRuns ?? []) as PipeRun[],
    installReferencePoints: structuredClone(
      scene.installReferencePoints ?? [],
    ) as InstallReferencePoint[],
    installDimAnnotations: structuredClone(
      scene.installDimAnnotations ?? [],
    ) as InstallDimAnnotation[],
    roomFinishes: structuredClone(
      scene.roomFinishes ?? createDefaultRoomFinishes(),
    ),
    tileAreas: structuredClone(scene.tileAreas ?? []) as TileArea[],
    wallFeatures: structuredClone(scene.wallFeatures ?? []) as WallFeature[],
    slopingCeiling: structuredClone(
      scene.slopingCeiling ??
        createDefaultSlopingCeiling(scene.activeWallId ?? scene.walls[0]?.id ?? null),
    ),
    ceilingHeightZones: structuredClone(
      scene.ceilingHeightZones ?? [],
    ) as CeilingHeightZone[],
    sectionPlanes: structuredClone(scene.sectionPlanes ?? []) as SectionPlane[],
    activeSectionId: scene.activeSectionId ?? null,
    positionNumbers: structuredClone(
      scene.positionNumbers ?? createDefaultPositionNumbers(),
    ),
    roomHeightMm:
      typeof scene.roomHeightMm === "number" && scene.roomHeightMm > 0
        ? scene.roomHeightMm
        : 2500,
    selectedId: scene.selectedId ?? null,
    selectedIds: Array.isArray(scene.selectedIds) ? [...scene.selectedIds] : [],
    activeWallId: scene.activeWallId ?? null,
  };
}

/** Hoist a parked snapshot onto CadScene root (active) fields. */
export function applySpaceToScene(
  scene: CadScene,
  snap: CadSpaceSnapshot,
): CadScene {
  return {
    ...scene,
    roomName: snap.name,
    walls: structuredClone(snap.walls),
    objects: structuredClone(snap.objects),
    annotations: structuredClone(snap.annotations ?? []),
    installSymbols: structuredClone(snap.installSymbols ?? []),
    pipeRuns: structuredClone(snap.pipeRuns ?? []),
    installReferencePoints: structuredClone(snap.installReferencePoints ?? []),
    installDimAnnotations: structuredClone(snap.installDimAnnotations ?? []),
    roomFinishes: structuredClone(
      snap.roomFinishes ?? createDefaultRoomFinishes(),
    ),
    tileAreas: structuredClone(snap.tileAreas ?? []),
    wallFeatures: structuredClone(snap.wallFeatures ?? []),
    slopingCeiling: structuredClone(
      snap.slopingCeiling ??
        createDefaultSlopingCeiling(snap.activeWallId ?? snap.walls[0]?.id ?? null),
    ),
    ceilingHeightZones: structuredClone(snap.ceilingHeightZones ?? []),
    sectionPlanes: structuredClone(snap.sectionPlanes ?? []),
    activeSectionId: snap.activeSectionId ?? null,
    positionNumbers: structuredClone(
      snap.positionNumbers ?? createDefaultPositionNumbers(),
    ),
    roomHeightMm: snap.roomHeightMm > 0 ? snap.roomHeightMm : 2500,
    selectedId: snap.selectedId ?? null,
    selectedIds: Array.isArray(snap.selectedIds) ? [...snap.selectedIds] : [],
    activeWallId: snap.activeWallId ?? null,
    activeSpaceId: snap.id,
    cursor: {
      worldX: 0,
      worldY: 0,
      distanceMm: 0,
      angleDeg: 0,
      heightMm: 0,
      wallId: null,
      nextObjectId: null,
    },
  };
}

/**
 * Ensure space bookkeeping exists. Legacy single-room scenes get a synthetic
 * space-1 entry without changing geometry.
 */
export function ensureSpaceBookkeeping(scene: CadScene): CadScene {
  const order =
    Array.isArray(scene.spaceOrder) && scene.spaceOrder.length > 0
      ? [...scene.spaceOrder]
      : null;
  if (order && scene.activeSpaceId && order.includes(scene.activeSpaceId)) {
    return {
      ...scene,
      spaces: scene.spaces ?? {},
      spaceOrder: order,
    };
  }
  const id =
    (typeof scene.activeSpaceId === "string" && scene.activeSpaceId) ||
    DEFAULT_SPACE_ID;
  return {
    ...scene,
    activeSpaceId: id,
    spaceOrder: order && order.length > 0 ? order : [id],
    spaces: scene.spaces ?? {},
  };
}

/** List spaces for UI tabs (always ≥1). Does not mutate. */
export function listCadSpaces(scene: CadScene): CadSpaceListItem[] {
  const order =
    Array.isArray(scene.spaceOrder) && scene.spaceOrder.length > 0
      ? scene.spaceOrder
      : [scene.activeSpaceId || DEFAULT_SPACE_ID];
  const activeId = scene.activeSpaceId || order[0]!;
  const parked = scene.spaces ?? {};
  return order.map((id) => {
    const active = id === activeId;
    const name = active
      ? scene.roomName?.trim() || "Room"
      : parked[id]?.name?.trim() || `Room`;
    return { id, name, active };
  });
}

/** Park active → spaces, restore target onto root. */
export function switchCadSpace(scene: CadScene, targetId: string): CadScene | null {
  const base = ensureSpaceBookkeeping(scene);
  if (!base.spaceOrder!.includes(targetId)) return null;
  const activeId = base.activeSpaceId!;
  if (targetId === activeId) return null;

  const parkedActive = captureActiveSpace(base, activeId);
  const target = base.spaces?.[targetId];
  if (!target) return null;

  const nextSpaces: Record<string, CadSpaceSnapshot> = {
    ...(base.spaces ?? {}),
    [activeId]: parkedActive,
  };
  delete nextSpaces[targetId];

  return applySpaceToScene(
    {
      ...base,
      spaces: nextSpaces,
      spaceOrder: base.spaceOrder,
    },
    target,
  );
}

/** Add a new empty space and switch to it. */
export function addCadSpace(
  scene: CadScene,
  name?: string,
): { scene: CadScene; id: string } {
  const base = ensureSpaceBookkeeping(scene);
  const activeId = base.activeSpaceId!;
  const parkedActive = captureActiveSpace(base, activeId);
  const id = newSpaceId();
  const label =
    (name?.trim() ||
      `Room ${(base.spaceOrder?.length ?? 1) + 1}`).trim() || "Room";
  const snap = createEmptySpaceSnapshot(id, label, base.roomHeightMm);

  const nextSpaces: Record<string, CadSpaceSnapshot> = {
    ...(base.spaces ?? {}),
    [activeId]: parkedActive,
  };

  const next = applySpaceToScene(
    {
      ...base,
      spaces: nextSpaces,
      spaceOrder: [...(base.spaceOrder ?? [activeId]), id],
    },
    snap,
  );
  return { scene: next, id };
}

/** Duplicate the active space (geometry + installs) as a new named space. */
export function duplicateCadSpace(
  scene: CadScene,
  name?: string,
): { scene: CadScene; id: string } {
  const base = ensureSpaceBookkeeping(scene);
  const activeId = base.activeSpaceId!;
  const parkedActive = captureActiveSpace(base, activeId);
  const id = newSpaceId();
  const label =
    (name?.trim() || `${parkedActive.name} copy`).trim() || "Room copy";
  const clone = structuredClone(parkedActive) as CadSpaceSnapshot;
  clone.id = id;
  clone.name = label;

  const nextSpaces: Record<string, CadSpaceSnapshot> = {
    ...(base.spaces ?? {}),
    [activeId]: parkedActive,
  };

  const next = applySpaceToScene(
    {
      ...base,
      spaces: nextSpaces,
      spaceOrder: [...(base.spaceOrder ?? [activeId]), id],
    },
    clone,
  );
  return { scene: next, id };
}

/** Rename a space (active → roomName; parked → snapshot.name). */
export function renameCadSpace(
  scene: CadScene,
  spaceId: string,
  name: string,
): CadScene | null {
  const label = name.trim();
  if (!label) return null;
  const base = ensureSpaceBookkeeping(scene);
  if (!base.spaceOrder!.includes(spaceId)) return null;

  if (spaceId === base.activeSpaceId) {
    if (label === base.roomName) return null;
    return { ...base, roomName: label };
  }
  const parked = base.spaces?.[spaceId];
  if (!parked) return null;
  if (parked.name === label) return null;
  return {
    ...base,
    spaces: {
      ...base.spaces,
      [spaceId]: { ...parked, name: label },
    },
  };
}

/**
 * Delete a space. Cannot delete the last remaining space.
 * If deleting active, switches to another space first.
 */
export function deleteCadSpace(
  scene: CadScene,
  spaceId: string,
): CadScene | null {
  const base = ensureSpaceBookkeeping(scene);
  const order = base.spaceOrder ?? [];
  if (order.length <= 1) return null;
  if (!order.includes(spaceId)) return null;

  let working: CadScene = base;
  if (spaceId === base.activeSpaceId) {
    const fallback = order.find((id) => id !== spaceId);
    if (!fallback) return null;
    const switched = switchCadSpace(working, fallback);
    if (!switched) return null;
    working = switched;
  }

  const nextOrder = (working.spaceOrder ?? []).filter((id) => id !== spaceId);
  const nextSpaces = { ...(working.spaces ?? {}) };
  delete nextSpaces[spaceId];

  const nextViewBookmarks = { ...(working.spaceViewBookmarks ?? {}) };
  delete nextViewBookmarks[spaceId];
  const nextNamedBookmarks = (working.spaceBookmarks ?? []).filter(
    (b) => b.spaceId !== spaceId,
  );

  return {
    ...working,
    spaceOrder: nextOrder,
    spaces: nextSpaces,
    spaceViewBookmarks: nextViewBookmarks,
    spaceBookmarks: nextNamedBookmarks,
  };
}

/** Capture current layer preset + viewpoint for a space (switch / bookmark). */
export function captureSpaceViewBookmark(
  scene: CadScene,
  viewpointIdOverride?: string | null,
): SpaceViewBookmark {
  const viewpointId =
    viewpointIdOverride !== undefined
      ? viewpointIdOverride
      : typeof scene.activeViewpointId === "string" ||
          scene.activeViewpointId === null
        ? scene.activeViewpointId
        : null;
  return {
    layerPresetId:
      typeof scene.activeLayerPresetId === "string" ||
      scene.activeLayerPresetId === null
        ? scene.activeLayerPresetId
        : null,
    viewpointId,
  };
}

/** Merge a per-space auto bookmark into scene.spaceViewBookmarks. */
export function withSpaceViewBookmark(
  scene: CadScene,
  spaceId: string,
  bookmark: SpaceViewBookmark,
): CadScene {
  if (!spaceId) return scene;
  return {
    ...scene,
    spaceViewBookmarks: {
      ...(scene.spaceViewBookmarks ?? {}),
      [spaceId]: {
        layerPresetId: bookmark.layerPresetId,
        viewpointId: bookmark.viewpointId,
      },
    },
  };
}

export function normalizeSpaceViewBookmark(
  raw: unknown,
): SpaceViewBookmark | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const layerPresetId =
    typeof r.layerPresetId === "string" || r.layerPresetId === null
      ? (r.layerPresetId as string | null)
      : null;
  const viewpointId =
    typeof r.viewpointId === "string" || r.viewpointId === null
      ? (r.viewpointId as string | null)
      : null;
  return { layerPresetId, viewpointId };
}

export function normalizeSpaceViewBookmarks(
  raw: unknown,
): Record<string, SpaceViewBookmark> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, SpaceViewBookmark> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key !== "string" || !key.trim()) continue;
    const bm = normalizeSpaceViewBookmark(val);
    if (bm) out[key] = bm;
  }
  return out;
}

export function normalizeSpaceBookmark(raw: unknown): SpaceBookmark | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id.trim()) return null;
  if (typeof r.name !== "string" || !r.name.trim()) return null;
  if (typeof r.spaceId !== "string" || !r.spaceId.trim()) return null;
  const viewpointId =
    typeof r.viewpointId === "string" || r.viewpointId === null
      ? (r.viewpointId as string | null)
      : null;
  const layerPresetId =
    typeof r.layerPresetId === "string" || r.layerPresetId === null
      ? (r.layerPresetId as string | null)
      : undefined;
  return {
    id: r.id.trim(),
    name: r.name.trim(),
    spaceId: r.spaceId.trim(),
    viewpointId,
    ...(layerPresetId !== undefined ? { layerPresetId } : {}),
  };
}

export function normalizeSpaceBookmarks(raw: unknown): SpaceBookmark[] {
  if (!Array.isArray(raw)) return [];
  const out: SpaceBookmark[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const bm = normalizeSpaceBookmark(item);
    if (!bm || seen.has(bm.id)) continue;
    seen.add(bm.id);
    out.push(bm);
  }
  return out;
}

function newSpaceBookmarkId(): string {
  return `sbm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Build a named bookmark from the current active space + viewpoint. */
export function createSpaceBookmarkFromScene(
  scene: CadScene,
  name: string,
  opts?: { viewpointId?: string | null },
): SpaceBookmark | null {
  const base = ensureSpaceBookkeeping(scene);
  const spaceId = base.activeSpaceId;
  if (!spaceId) return null;
  const view = captureSpaceViewBookmark(base, opts?.viewpointId);
  return {
    id: newSpaceBookmarkId(),
    name: name.trim() || base.roomName?.trim() || "Space bookmark",
    spaceId,
    viewpointId: view.viewpointId,
    layerPresetId: view.layerPresetId,
  };
}

/** Normalize optional spaces fields from JSON (fail-soft). */
export function normalizeCadSpacesFields(
  raw: Record<string, unknown>,
): Pick<CadScene, "spaces" | "spaceOrder" | "activeSpaceId"> {
  const spaces: Record<string, CadSpaceSnapshot> = {};
  if (raw.spaces && typeof raw.spaces === "object" && !Array.isArray(raw.spaces)) {
    for (const [key, val] of Object.entries(
      raw.spaces as Record<string, unknown>,
    )) {
      const snap = normalizeSpaceSnapshot(key, val);
      if (snap) spaces[snap.id] = snap;
    }
  }

  let spaceOrder: string[] | undefined;
  if (Array.isArray(raw.spaceOrder)) {
    const ids = raw.spaceOrder.filter((id): id is string => typeof id === "string");
    if (ids.length > 0) spaceOrder = ids;
  }

  let activeSpaceId: string | null | undefined;
  if (typeof raw.activeSpaceId === "string" && raw.activeSpaceId) {
    activeSpaceId = raw.activeSpaceId;
  } else if (raw.activeSpaceId === null) {
    activeSpaceId = null;
  }

  /* Legacy / single-room: omit fields so files stay lean. */
  if (
    !spaceOrder &&
    Object.keys(spaces).length === 0 &&
    (activeSpaceId === undefined || activeSpaceId === null)
  ) {
    return {};
  }

  if (!spaceOrder || spaceOrder.length === 0) {
    const active =
      (typeof activeSpaceId === "string" && activeSpaceId) || DEFAULT_SPACE_ID;
    spaceOrder = [active, ...Object.keys(spaces).filter((id) => id !== active)];
  }

  if (!activeSpaceId || !spaceOrder.includes(activeSpaceId)) {
    activeSpaceId = spaceOrder[0]!;
  }

  /* Drop parked entries not in order; keep order ids that aren't parked (active). */
  const trimmed: Record<string, CadSpaceSnapshot> = {};
  for (const id of spaceOrder) {
    if (id === activeSpaceId) continue;
    if (spaces[id]) trimmed[id] = spaces[id]!;
  }

  return {
    spaces: trimmed,
    spaceOrder,
    activeSpaceId,
  };
}

function normalizeSpaceSnapshot(
  fallbackId: string,
  raw: unknown,
): CadSpaceSnapshot | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.walls) || !Array.isArray(r.objects)) return null;
  const id =
    typeof r.id === "string" && r.id ? r.id : fallbackId || DEFAULT_SPACE_ID;
  const name =
    typeof r.name === "string" && r.name.trim() ? r.name.trim() : "Room";
  return {
    id,
    name,
    walls: r.walls as Wall[],
    objects: r.objects as SceneObject[],
    annotations: Array.isArray(r.annotations) ? (r.annotations as Annotation[]) : [],
    installSymbols: Array.isArray(r.installSymbols)
      ? (r.installSymbols as InstallSymbol[])
      : [],
    pipeRuns: Array.isArray(r.pipeRuns) ? (r.pipeRuns as PipeRun[]) : [],
    installReferencePoints: Array.isArray(r.installReferencePoints)
      ? (r.installReferencePoints as InstallReferencePoint[])
      : [],
    installDimAnnotations: Array.isArray(r.installDimAnnotations)
      ? (r.installDimAnnotations as InstallDimAnnotation[])
      : [],
    roomFinishes:
      r.roomFinishes && typeof r.roomFinishes === "object"
        ? (r.roomFinishes as CadSpaceSnapshot["roomFinishes"])
        : createDefaultRoomFinishes(),
    tileAreas: Array.isArray(r.tileAreas) ? (r.tileAreas as TileArea[]) : [],
    wallFeatures: Array.isArray(r.wallFeatures)
      ? (r.wallFeatures as WallFeature[])
      : [],
    slopingCeiling:
      r.slopingCeiling && typeof r.slopingCeiling === "object"
        ? (r.slopingCeiling as CadSpaceSnapshot["slopingCeiling"])
        : createDefaultSlopingCeiling(null),
    ceilingHeightZones: normalizeCeilingHeightZones(r.ceilingHeightZones),
    sectionPlanes: Array.isArray(r.sectionPlanes)
      ? (r.sectionPlanes as SectionPlane[])
      : [],
    activeSectionId:
      typeof r.activeSectionId === "string" || r.activeSectionId === null
        ? (r.activeSectionId as string | null)
        : null,
    positionNumbers:
      r.positionNumbers && typeof r.positionNumbers === "object"
        ? (r.positionNumbers as CadSpaceSnapshot["positionNumbers"])
        : createDefaultPositionNumbers(),
    roomHeightMm:
      typeof r.roomHeightMm === "number" && r.roomHeightMm > 0
        ? r.roomHeightMm
        : 2500,
    selectedId:
      typeof r.selectedId === "string" || r.selectedId === null
        ? (r.selectedId as string | null)
        : null,
    selectedIds: Array.isArray(r.selectedIds)
      ? r.selectedIds.filter((x): x is string => typeof x === "string")
      : [],
    activeWallId:
      typeof r.activeWallId === "string" || r.activeWallId === null
        ? (r.activeWallId as string | null)
        : null,
  };
}
