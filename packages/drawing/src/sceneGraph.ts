/**
 * Lightweight scene-graph stub for the drawing document.
 * Original structure — not a port of TPhDocDataMgr internals.
 */

import { createEntityId, type EntityId } from "@studiocad/shared";
import type { DocumentModel, ObjectKind } from "./document.js";

export interface SceneNodeTransform {
  x: number;
  y: number;
  z: number;
  rotYDeg?: number;
}

export interface SceneNode {
  id: EntityId;
  name: string;
  kind: ObjectKind;
  transform: SceneNodeTransform;
  children: SceneNode[];
  /** Optional link to catalog article code. */
  articleCode?: string;
  /** Path of imported mesh (glTF stub). */
  meshSource?: string;
}

export interface SceneGraph {
  root: SceneNode;
}

export function createSceneGraph(title = "Scene"): SceneGraph {
  return {
    root: {
      id: createEntityId(),
      name: title,
      kind: "other",
      transform: { x: 0, y: 0, z: 0 },
      children: [],
    },
  };
}

export function addChild(parent: SceneNode, child: Omit<SceneNode, "id" | "children"> & {
  id?: EntityId;
  children?: SceneNode[];
}): SceneNode {
  const node: SceneNode = {
    id: child.id ?? createEntityId(),
    name: child.name,
    kind: child.kind,
    transform: child.transform,
    children: child.children ?? [],
    articleCode: child.articleCode,
    meshSource: child.meshSource,
  };
  parent.children.push(node);
  return node;
}

export function findNode(
  root: SceneNode,
  id: EntityId,
): SceneNode | undefined {
  if (root.id === id) return root;
  for (const child of root.children) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return undefined;
}

export function countNodes(root: SceneNode): number {
  return 1 + root.children.reduce((n, c) => n + countNodes(c), 0);
}

export interface SceneTreeLine {
  depth: number;
  id: string;
  name: string;
  kind: ObjectKind;
  meshSource?: string;
}

export interface SceneGraphSummary {
  rootName: string;
  nodeCount: number;
  /** Direct children of root (imported objects). */
  objectCount: number;
  byKind: Partial<Record<ObjectKind, number>>;
  /** Nodes (or document objects) with kind === "room". */
  rooms: Array<{ id: string; name: string }>;
  tree: SceneTreeLine[];
}

function walkTree(node: SceneNode, depth: number, out: SceneTreeLine[]): void {
  out.push({
    depth,
    id: node.id,
    name: node.name,
    kind: node.kind,
    meshSource: node.meshSource,
  });
  for (const child of node.children) {
    walkTree(child, depth + 1, out);
  }
}

function tallyKind(
  node: SceneNode,
  into: Partial<Record<ObjectKind, number>>,
): void {
  into[node.kind] = (into[node.kind] ?? 0) + 1;
  for (const child of node.children) tallyKind(child, into);
}

/** Rooms from graph nodes plus any document objects marked as room. */
export function listRooms(
  graph: SceneGraph,
  doc?: DocumentModel,
): Array<{ id: string; name: string }> {
  const rooms: Array<{ id: string; name: string }> = [];
  const seen = new Set<string>();

  function visit(node: SceneNode) {
    if (node.kind === "room" && !seen.has(node.id)) {
      seen.add(node.id);
      rooms.push({ id: node.id, name: node.name });
    }
    for (const child of node.children) visit(child);
  }
  visit(graph.root);

  if (doc) {
    for (const o of doc.objects) {
      if (o.kind === "room" && !seen.has(o.id)) {
        seen.add(o.id);
        rooms.push({ id: o.id, name: o.name });
      }
    }
  }
  return rooms;
}

export function flattenSceneTree(root: SceneNode): SceneTreeLine[] {
  const out: SceneTreeLine[] = [];
  walkTree(root, 0, out);
  return out;
}

/**
 * Readout for the viewport placeholder — counts, rooms, indented tree.
 */
export function summarizeSceneGraph(
  graph: SceneGraph,
  doc?: DocumentModel,
): SceneGraphSummary {
  const byKind: Partial<Record<ObjectKind, number>> = {};
  tallyKind(graph.root, byKind);
  // Prefer document object counts for "imported objects" when provided.
  if (doc) {
    const docKinds: Partial<Record<ObjectKind, number>> = {};
    for (const o of doc.objects) {
      docKinds[o.kind] = (docKinds[o.kind] ?? 0) + 1;
    }
    return {
      rootName: graph.root.name,
      nodeCount: countNodes(graph.root),
      objectCount: doc.objects.length,
      byKind: Object.keys(docKinds).length > 0 ? docKinds : byKind,
      rooms: listRooms(graph, doc),
      tree: flattenSceneTree(graph.root),
    };
  }
  return {
    rootName: graph.root.name,
    nodeCount: countNodes(graph.root),
    objectCount: graph.root.children.length,
    byKind,
    rooms: listRooms(graph),
    tree: flattenSceneTree(graph.root),
  };
}
