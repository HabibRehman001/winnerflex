/**
 * Drawing document stubs — original schema.
 * Behavioural refs: BINARY_RE_DRAWING.md (DocDataMgr / base objects).
 */

import { createEntityId, type CatalogArticle, type EntityId } from "@studiocad/shared";
import type { StaticAsset } from "@studiocad/model-io";
import type { GltfJsonSummary } from "./gltfJson.js";

/** High-level scene object kinds (room/wall/cabinet/worktop/generic3d). */
export type ObjectKind =
  | "room"
  | "wall"
  | "cabinet"
  | "worktop"
  | "sink"
  | "generic3d"
  | "other";

export interface DocumentObjectRef {
  id: string;
}

export interface DocumentRef {
  id: string;
}

export interface ObjectDimensions {
  widthMm: number;
  depthMm: number;
  heightMm: number;
}

export interface SceneObject {
  id: EntityId;
  kind: ObjectKind;
  name: string;
  /** Observed default when markAsImported — prodacc “No supplier”. */
  supplierHint?: string;
  /** Maps to observed import flag bit (flagA → obj flag). */
  importFlag?: boolean;
  transform: { x: number; y: number; z: number };
  /** Mesh source path after glTF land. */
  meshSource?: string;
  meshAsset?: StaticAsset;
  dimensions?: ObjectDimensions;
  worktop?: { thicknessMm: number; outlineMm: Array<{ x: number; y: number }> };
  article?: CatalogArticle;
  materialIds?: string[];
  paletteIds?: string[];
  /** Optional décor instance id. */
  decorId?: number;
  /**
   * Optional room assignment (cabinet/worktop stub; décor uses Decor3D.roomId).
   * Null/undefined = unassigned.
   */
  roomId?: EntityId | null;
  /**
   * Minimal glTF JSON parse summary (asset / mesh / node counts).
   * Present when Import had .gltf source text.
   */
  gltfSummary?: GltfJsonSummary;
  /** True when this object is a child summary row (mesh/node name). */
  gltfSummaryChild?: boolean;
}

export interface DocumentModel {
  id: EntityId;
  title: string;
  objects: SceneObject[];
  selectedWallId?: EntityId;
  usedColors: string[];
  /** Front décor id for getFrontDecor(-1 → null). */
  frontDecorId?: number;
}

export function createEmptyDocument(title = "Untitled"): DocumentModel {
  return {
    id: createEntityId(),
    title,
    objects: [],
    usedColors: [],
  };
}

export function toDocumentRef(doc: DocumentModel): DocumentRef {
  return { id: doc.id };
}

export function insertObject(
  doc: DocumentModel,
  partial: Omit<SceneObject, "id"> & { id?: EntityId },
): DocumentModel {
  const obj: SceneObject = { ...partial, id: partial.id ?? createEntityId() };
  return { ...doc, objects: [...doc.objects, obj] };
}

export function updateObject(
  doc: DocumentModel,
  id: EntityId,
  patch: Partial<Omit<SceneObject, "id">>,
): DocumentModel {
  return {
    ...doc,
    objects: doc.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
  };
}

export function findObject(
  doc: DocumentModel,
  id: string,
): SceneObject | undefined {
  return doc.objects.find((o) => o.id === id);
}
