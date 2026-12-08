/**
 * Room / worktop / cabinet / decor drawing placeholders — clean-room helpers.
 * Uses shared domain shapes + document/scene-graph APIs (no vendor paste).
 */

import {
  createEntityId,
  type Cabinet,
  type CatalogArticle,
  type DecorPlaceholder,
  type EntityId,
  type Room,
  type Worktop,
} from "@studiocad/shared";
import { createDecorPlaceholder } from "./decor.js";
import {
  insertObject,
  type DocumentModel,
  type SceneObject,
} from "./document.js";
import type { SceneGraph, SceneNode } from "./sceneGraph.js";

export type PlaceholderResult<T> = {
  document: DocumentModel;
  graph: SceneGraph;
  entity: T;
  object: SceneObject;
};

function cloneRootWithChildren(
  graph: SceneGraph,
  mapChildren: (children: SceneNode[]) => SceneNode[],
): SceneGraph {
  return {
    root: {
      ...graph.root,
      children: mapChildren(
        graph.root.children.map((c) => ({ ...c, children: [...c.children] })),
      ),
    },
  };
}

function findRoomNode(
  nodes: SceneNode[],
  roomId: string,
): SceneNode | undefined {
  for (const n of nodes) {
    if (n.id === roomId && n.kind === "room") return n;
    const hit = findRoomNode(n.children, roomId);
    if (hit) return hit;
  }
  return undefined;
}

function nestUnderRoomOrRoot(
  graph: SceneGraph,
  roomId: string | undefined,
  node: SceneNode,
): SceneGraph {
  return cloneRootWithChildren(graph, (children) => {
    if (!roomId) return [...children, node];
    const roomNode = findRoomNode(children, roomId);
    if (!roomNode) return [...children, node];
    return children.map((c) => {
      if (c.id !== roomId) return c;
      return { ...c, children: [...c.children, node] };
    });
  });
}

const DEFAULT_ROOM_HEIGHT_MM = 2500;

/** Append a Room placeholder to the document and as a scene-graph child of root. */
export function addRoomPlaceholder(
  doc: DocumentModel,
  graph: SceneGraph,
  opts?: {
    name?: string;
    widthMm?: number;
    depthMm?: number;
    heightMm?: number;
  },
): PlaceholderResult<Room> {
  const index = doc.objects.filter((o) => o.kind === "room").length + 1;
  const heightMm = opts?.heightMm ?? DEFAULT_ROOM_HEIGHT_MM;
  const room: Room = {
    id: createEntityId(),
    name: opts?.name ?? `Room ${index}`,
    footprintMm: {
      width: opts?.widthMm ?? 3600,
      depth: opts?.depthMm ?? 2400,
    },
    heightMm,
    wallIds: [],
    cabinetIds: [],
    worktopIds: [],
    decorIds: [],
  };

  const document = insertObject(doc, {
    id: room.id,
    kind: "room",
    name: room.name,
    dimensions: { widthMm: room.footprintMm.width, depthMm: room.footprintMm.depth, heightMm },
    supplierHint: `${room.footprintMm.width}×${room.footprintMm.depth}×${room.heightMm} mm`,
    transform: { x: 0, y: 0, z: 0 },
  });
  const object = document.objects[document.objects.length - 1]!;

  const roomNode: SceneNode = {
    id: room.id,
    name: room.name,
    kind: "room",
    transform: { x: 0, y: 0, z: 0 },
    children: [],
  };
  const nextGraph = cloneRootWithChildren(graph, (children) => [
    ...children,
    roomNode,
  ]);

  return { document, graph: nextGraph, entity: room, object };
}

/**
 * Append a Worktop placeholder. Prefer nesting under the last room in the
 * document/graph; otherwise attach under the scene root.
 */
export function addWorktopPlaceholder(
  doc: DocumentModel,
  graph: SceneGraph,
  opts?: { name?: string; thicknessMm?: number; roomId?: EntityId },
): PlaceholderResult<Worktop> {
  const rooms = doc.objects.filter((o) => o.kind === "room");
  const roomId: EntityId =
    opts?.roomId ?? rooms[rooms.length - 1]?.id ?? createEntityId();
  const index = doc.objects.filter((o) => o.kind === "worktop").length + 1;
  const thicknessMm = opts?.thicknessMm ?? 38;
  const worktop: Worktop = {
    id: createEntityId(),
    roomId,
    name: opts?.name ?? `Worktop ${index}`,
    thicknessMm,
    outlineMm: [
      { x: 0, y: 0 },
      { x: 2400, y: 0 },
      { x: 2400, y: 600 },
      { x: 0, y: 600 },
    ],
  };

  const nestRoomId = rooms.some((r) => r.id === roomId) ? roomId : undefined;
  const document = insertObject(doc, {
    id: worktop.id,
    kind: "worktop",
    name: worktop.name,
    roomId: nestRoomId,
    worktop: { thicknessMm, outlineMm: worktop.outlineMm },
    supplierHint: `${thicknessMm} mm · room ${worktop.roomId.slice(0, 8)}…`,
    transform: { x: 0, y: thicknessMm, z: 0 },
  });
  const object = document.objects[document.objects.length - 1]!;

  const worktopNode: SceneNode = {
    id: worktop.id,
    name: worktop.name,
    kind: "worktop",
    transform: { x: 0, y: thicknessMm, z: 0 },
    children: [],
  };

  const nextGraph = nestUnderRoomOrRoot(graph, nestRoomId, worktopNode);
  return { document, graph: nextGraph, entity: worktop, object };
}

/**
 * Append a Cabinet placeholder (no catalog required). Nests under the last
 * room when present; otherwise under the scene root.
 */
export function addCabinetPlaceholder(
  doc: DocumentModel,
  graph: SceneGraph,
  opts?: {
    name?: string;
    widthMm?: number;
    heightMm?: number;
    depthMm?: number;
    roomId?: EntityId;
    articleCode?: string;
  },
): PlaceholderResult<Cabinet> {
  const rooms = doc.objects.filter((o) => o.kind === "room");
  const roomId: EntityId =
    opts?.roomId ?? rooms[rooms.length - 1]?.id ?? createEntityId();
  const index = doc.objects.filter((o) => o.kind === "cabinet").length + 1;
  const widthMm = opts?.widthMm ?? 600;
  const heightMm = opts?.heightMm ?? 720;
  const depthMm = opts?.depthMm ?? 560;
  const offsetX = doc.objects.filter((o) => o.kind === "cabinet").length * (widthMm + 20);
  const articleCode = opts?.articleCode ?? `CAB-${widthMm}`;

  const cabinet: Cabinet = {
    id: createEntityId(),
    roomId,
    articleCode,
    name: opts?.name ?? `Cabinet ${index}`,
    widthMm,
    heightMm,
    depthMm,
    opened: false,
  };

  const document = insertObject(doc, {
    id: cabinet.id,
    kind: "cabinet",
    name: cabinet.name,
    roomId: rooms.some((room) => room.id === roomId) ? roomId : undefined,
    dimensions: { widthMm, heightMm, depthMm },
    supplierHint: `${articleCode} · ${widthMm}×${heightMm}×${depthMm} mm`,
    transform: { x: offsetX, y: 0, z: 0 },
  });
  const object = document.objects[document.objects.length - 1]!;

  const cabinetNode: SceneNode = {
    id: cabinet.id,
    name: cabinet.name,
    kind: "cabinet",
    transform: { x: offsetX, y: 0, z: 0 },
    children: [],
    articleCode,
  };

  const nextGraph = nestUnderRoomOrRoot(
    graph,
    rooms.some((r) => r.id === roomId) ? roomId : undefined,
    cabinetNode,
  );

  return { document, graph: nextGraph, entity: cabinet, object };
}

export interface CatalogPlaceOptions {
  /** Force decor instead of cabinet (default: infer from article code). */
  asDecor?: boolean;
  roomId?: EntityId;
  /** Offset along X for successive placements (mm). */
  offsetXMm?: number;
}

function inferCabinetWidthMm(article: CatalogArticle): number {
  const m = article.code.match(/(\d{3,4})/);
  if (!m) return 600;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 300 && n <= 1200 ? n : 600;
}

function shouldPlaceAsDecor(
  article: CatalogArticle,
  opts?: CatalogPlaceOptions,
): boolean {
  if (opts?.asDecor === true) return true;
  if (opts?.asDecor === false) return false;
  const code = article.code.toUpperCase();
  return (
    code.startsWith("TAP") ||
    code.startsWith("SINK") ||
    code.includes("DECOR") ||
    code.includes("HANDLE")
  );
}

/**
 * Place a CatalogArticle into the drawing as a Cabinet (default) or Decor
 * placeholder. Nests under the last room when present.
 */
export function placeCatalogArticleInDrawing(
  doc: DocumentModel,
  graph: SceneGraph,
  article: CatalogArticle,
  opts?: CatalogPlaceOptions,
): PlaceholderResult<Cabinet | DecorPlaceholder> {
  if (shouldPlaceAsDecor(article, opts)) {
    return addDecorFromArticle(doc, graph, article, opts);
  }
  return addCabinetFromArticle(doc, graph, article, opts);
}

/** Insert a Cabinet placeholder derived from a catalog article. */
export function addCabinetFromArticle(
  doc: DocumentModel,
  graph: SceneGraph,
  article: CatalogArticle,
  opts?: CatalogPlaceOptions,
): PlaceholderResult<Cabinet> {
  const rooms = doc.objects.filter((o) => o.kind === "room");
  const roomId: EntityId =
    opts?.roomId ?? rooms[rooms.length - 1]?.id ?? createEntityId();
  const widthMm = inferCabinetWidthMm(article);
  const depthMm = 560;
  const heightMm = 720;
  const offsetX =
    opts?.offsetXMm ??
    doc.objects.filter((o) => o.kind === "cabinet").length * (widthMm + 20);

  const cabinet: Cabinet = {
    id: createEntityId(),
    roomId,
    articleCode: article.code,
    name: article.name,
    widthMm,
    heightMm,
    depthMm,
    opened: false,
  };

  const finishHint = article.finishCodes?.[0];
  const document = insertObject(doc, {
    id: cabinet.id,
    kind: "cabinet",
    name: cabinet.name,
    roomId: rooms.some((room) => room.id === roomId) ? roomId : undefined,
    dimensions: { widthMm, heightMm, depthMm },
    article,
    supplierHint: [
      article.code,
      `${widthMm}×${heightMm}×${depthMm}`,
      finishHint,
      article.unitPrice != null ? `@ ${article.unitPrice.toFixed(2)}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    importFlag: true,
    transform: { x: offsetX, y: 0, z: 0 },
    materialIds: article.finishCodes,
  });
  const object = document.objects[document.objects.length - 1]!;

  const cabinetNode: SceneNode = {
    id: cabinet.id,
    name: cabinet.name,
    kind: "cabinet",
    transform: { x: offsetX, y: 0, z: 0 },
    children: [],
  };

  const nextGraph = nestUnderRoomOrRoot(
    graph,
    rooms.some((r) => r.id === roomId) ? roomId : undefined,
    cabinetNode,
  );

  return { document, graph: nextGraph, entity: cabinet, object };
}

/** Insert a Decor placeholder derived from a catalog article. */
export function addDecorFromArticle(
  doc: DocumentModel,
  graph: SceneGraph,
  article: CatalogArticle,
  opts?: CatalogPlaceOptions,
): PlaceholderResult<DecorPlaceholder> {
  const rooms = doc.objects.filter((o) => o.kind === "room");
  const roomId = opts?.roomId ?? rooms[rooms.length - 1]?.id;
  const offsetX =
    opts?.offsetXMm ??
    doc.objects.filter((o) => o.kind === "other" || o.kind === "sink").length *
      120;

  const decor = createDecorPlaceholder(article.name, {
    materialHint: article.finishCodes?.[0] ?? article.code,
    colorId: article.finishCodes?.[0],
  });

  const kind = article.code.toUpperCase().includes("SINK") ? "sink" : "other";
  const document = insertObject(doc, {
    id: decor.id,
    kind,
    name: decor.name,
    roomId,
    article,
    supplierHint: [article.code, decor.materialHint]
      .filter(Boolean)
      .join(" · "),
    importFlag: true,
    transform: { x: offsetX, y: 0, z: 0 },
    materialIds: article.finishCodes,
    decorId: undefined,
  });
  const object = document.objects[document.objects.length - 1]!;

  const decorNode: SceneNode = {
    id: decor.id,
    name: decor.name,
    kind,
    transform: { x: offsetX, y: 0, z: 0 },
    children: [],
  };

  const nextGraph = nestUnderRoomOrRoot(graph, roomId, decorNode);
  return { document, graph: nextGraph, entity: decor, object };
}
