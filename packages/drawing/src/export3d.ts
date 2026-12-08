/**
 * Export surfaces — glTF / VRML-IFC hints / DrawingExporter prepare stubs.
 * Spec: docs/specs/drawing-import-export.md
 *
 * Legacy preview outputs are JSON summaries. Static CAD exchange uses exportDrawingModel.
 */

import { inspectStaticAsset, writeModelFile, type GltfFormat } from "@studiocad/model-io";
import { buildDrawingMesh } from "./drawingMesh.js";
import type {
  DocumentModel,
  DocumentObjectRef,
  DocumentRef,
  ObjectKind,
  SceneObject,
} from "./document.js";
import { findObject, toDocumentRef } from "./document.js";
import type { SceneGraph } from "./sceneGraph.js";
import { summarizeSceneGraph, type SceneGraphSummary } from "./sceneGraph.js";

export type IfcObjectCategory =
  | 0 // null / missing subtype
  | 1 // default furniture-like
  | 3 // flagged / selected subtypes
  | 4; // bit 0x100 set on subtype flags

export type ExportFormat = "gltf" | "glb" | "wrl" | "ifc";

/** Subtype flag mask used when classifying IFC category (behavioural). */
const IFC_SELECTED_MASK = 0x10050;
const IFC_FLAG_100 = 0x100;

export interface GltfExporter {
  exportFile(doc: DocumentRef, outPath: string): Promise<GltfExportSummary>;
}

export interface IfcExportHints {
  objectType(obj: DocumentObjectRef): IfcObjectCategory;
  composeLayerName(obj: DocumentObjectRef, base: string): string;
}

export interface DrawingExporter {
  prepareTextures(doc: DocumentRef): void;
  prepareObjects(doc: DocumentRef): void;
  prepareViews(doc: DocumentRef): void;
  prepareExport(doc: DocumentRef): void;
  exportFile(
    doc: DocumentRef,
    path: string,
    format: ExportFormat,
  ): Promise<ExportBundle>;
}

export interface GltfNodeStub {
  id: string;
  name: string;
  kind: ObjectKind;
  meshSource?: string;
  translation: [number, number, number];
  supplierHint?: string;
  importFlag?: boolean;
}

export interface GltfExportSummary {
  kind: "gltf_stub" | "glb_stub";
  format: "gltf" | "glb";
  outPath: string;
  documentId: string;
  documentTitle: string;
  asset: {
    generator: "StudioCAD DrawingExporter stub";
    version: "2.0";
  };
  scenes: Array<{ name: string; nodeIds: string[] }>;
  nodes: GltfNodeStub[];
  /** Texture prepare stub — MIME hints observed for png/jpeg. */
  textures: Array<{ uri: string; mimeType: string }>;
  prepared: {
    textures: boolean;
    objects: boolean;
    views: boolean;
  };
  stub: true;
}

export interface IfcProductStub {
  id: string;
  name: string;
  kind: ObjectKind;
  ifcCategory: IfcObjectCategory;
  layerName: string;
  meshSource?: string;
}

export interface IfcExportSummary {
  kind: "ifc_stub";
  format: "ifc";
  outPath: string;
  documentId: string;
  documentTitle: string;
  schemaHint: "IFC2X3/IFC4 category ints only (0/1/3/4)";
  products: IfcProductStub[];
  layers: string[];
  prepared: {
    textures: boolean;
    objects: boolean;
    views: boolean;
  };
  stub: true;
}

export interface WrlExportSummary {
  kind: "wrl_stub";
  format: "wrl";
  outPath: string;
  documentId: string;
  documentTitle: string;
  shapes: Array<{ id: string; name: string; kind: ObjectKind }>;
  stub: true;
}

export type ExportSummary =
  | GltfExportSummary
  | IfcExportSummary
  | WrlExportSummary;

export interface ExportBundle {
  summary: ExportSummary;
  /** Pretty JSON for download / status pane. */
  json: string;
  suggestedFileName: string;
}

export interface ExportObjectMeta {
  subtypeFlags?: number;
  layerBase?: string;
}

/**
 * IFC category from subtype flags (observed 0/1/3/4).
 */
export function classifyIfcObjectType(
  subtypeFlags: number | null | undefined,
): IfcObjectCategory {
  if (subtypeFlags == null) return 0;
  if ((subtypeFlags & IFC_FLAG_100) !== 0) return 4;
  if ((subtypeFlags & IFC_SELECTED_MASK) !== 0) return 3;
  return 1;
}

export function composeIfcLayerName(
  objName: string,
  base: string,
): string {
  const safe = objName.trim() || "object";
  return base ? `${base}/${safe}` : safe;
}

export function createIfcExportHints(
  resolve: (id: string) => ExportObjectMeta | undefined,
): IfcExportHints {
  return {
    objectType(obj) {
      const meta = resolve(obj.id);
      return classifyIfcObjectType(meta?.subtypeFlags);
    },
    composeLayerName(obj, base) {
      const meta = resolve(obj.id);
      return composeIfcLayerName(meta?.layerBase ?? obj.id, base);
    },
  };
}

function guessTextureMime(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".glb")) return "model/gltf-binary";
  return "application/octet-stream";
}

function collectTextureUris(doc: DocumentModel): string[] {
  const uris: string[] = [];
  for (const o of doc.objects) {
    if (o.meshSource) uris.push(o.meshSource);
  }
  return uris;
}

/** Room-object enumerate may stay a stub initially. */
export function enumerateExportObjects(doc: DocumentModel): SceneObject[] {
  return [...doc.objects];
}

export function buildGltfExportSummary(
  doc: DocumentModel,
  outPath: string,
  format: "gltf" | "glb" = "gltf",
  prepared = { textures: true, objects: true, views: true },
): GltfExportSummary {
  const objects = enumerateExportObjects(doc);
  const nodes: GltfNodeStub[] = objects.map((o) => ({
    id: o.id,
    name: o.name,
    kind: o.kind,
    meshSource: o.meshSource,
    translation: [o.transform.x, o.transform.y, o.transform.z],
    supplierHint: o.supplierHint,
    importFlag: o.importFlag,
  }));
  const textures = collectTextureUris(doc).map((uri) => ({
    uri,
    mimeType: guessTextureMime(uri),
  }));

  return {
    kind: format === "glb" ? "glb_stub" : "gltf_stub",
    format,
    outPath,
    documentId: doc.id,
    documentTitle: doc.title,
    asset: {
      generator: "StudioCAD DrawingExporter stub",
      version: "2.0",
    },
    scenes: [{ name: doc.title, nodeIds: nodes.map((n) => n.id) }],
    nodes,
    textures,
    prepared,
    stub: true,
  };
}

export function buildIfcExportSummary(
  doc: DocumentModel,
  outPath: string,
  hints?: IfcExportHints,
  prepared = { textures: true, objects: true, views: true },
  metaById?: Map<string, ExportObjectMeta>,
): IfcExportSummary {
  const resolveHints =
    hints ??
    createIfcExportHints((id) => metaById?.get(id));

  const products: IfcProductStub[] = enumerateExportObjects(doc).map((o) => {
    const ref = { id: o.id };
    const meta = metaById?.get(o.id);
    const category = resolveHints.objectType(ref);
    // Prefer name-based layer when meta lacks layerBase.
    const layerName = composeIfcLayerName(
      meta?.layerBase ?? o.name,
      "StudioCAD",
    );
    return {
      id: o.id,
      name: o.name,
      kind: o.kind,
      ifcCategory: category,
      layerName:
        meta?.layerBase != null
          ? resolveHints.composeLayerName(ref, "StudioCAD")
          : layerName,
      meshSource: o.meshSource,
    };
  });

  const layers = [...new Set(products.map((p) => p.layerName))];

  return {
    kind: "ifc_stub",
    format: "ifc",
    outPath,
    documentId: doc.id,
    documentTitle: doc.title,
    schemaHint: "IFC2X3/IFC4 category ints only (0/1/3/4)",
    products,
    layers,
    prepared,
    stub: true,
  };
}

export function buildWrlExportSummary(
  doc: DocumentModel,
  outPath: string,
): WrlExportSummary {
  return {
    kind: "wrl_stub",
    format: "wrl",
    outPath,
    documentId: doc.id,
    documentTitle: doc.title,
    shapes: enumerateExportObjects(doc).map((o) => ({
      id: o.id,
      name: o.name,
      kind: o.kind,
    })),
    stub: true,
  };
}

function fileNameFromPath(path: string, fallback: string): string {
  const base = path.split(/[/\\]/).pop();
  return base && base.length > 0 ? base : fallback;
}

export function bundleExportSummary(summary: ExportSummary): ExportBundle {
  const json = JSON.stringify(summary, null, 2);
  return {
    summary,
    json,
    suggestedFileName: fileNameFromPath(
      summary.outPath,
      `export.${summary.format}.json`,
    ),
  };
}

/**
 * High-level stub export used by app-shell File → Export.
 * Optionally attaches a scene-graph summary for the UI readout.
 */
export function exportDocumentStub(
  doc: DocumentModel,
  format: ExportFormat,
  outPath?: string,
  graph?: SceneGraph,
): ExportBundle & { scene?: SceneGraphSummary } {
  const path =
    outPath ??
    `StudioCAD/export/${sanitizeFilePart(doc.title)}.${format === "glb" ? "glb" : format}`;

  let summary: ExportSummary;
  if (format === "ifc") {
    summary = buildIfcExportSummary(doc, path);
  } else if (format === "wrl") {
    summary = buildWrlExportSummary(doc, path);
  } else {
    summary = buildGltfExportSummary(
      doc,
      path,
      format === "glb" ? "glb" : "gltf",
    );
  }

  const bundle = bundleExportSummary(summary);
  return {
    ...bundle,
    scene: graph ? summarizeSceneGraph(graph, doc) : undefined,
  };
}

function sanitizeFilePart(name: string): string {
  return name.replace(/[^\w.-]+/g, "_").slice(0, 64) || "document";
}

export function exportDrawingModel(doc: DocumentModel, format: GltfFormat) {
  const scene = buildDrawingMesh(doc);
  return {
    ...writeModelFile(format, scene),
    triangles: inspectStaticAsset(scene).triangles,
    fileName: `${sanitizeFilePart(doc.title)}.${format}`,
  };
}

/** Trigger a browser download of the stub JSON (no new deps). */
export function downloadExportJson(
  bundle: ExportBundle,
  fileName?: string,
): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([bundle.json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName ?? bundle.suggestedFileName.replace(/\.(gltf|glb|ifc|wrl)$/i, ".json");
  if (!a.download.endsWith(".json")) a.download = `${a.download}.json`;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function createGltfExporter(
  loadDoc: (ref: DocumentRef) => DocumentModel | null,
): GltfExporter {
  return {
    async exportFile(docRef, outPath) {
      const doc = loadDoc(docRef);
      if (!doc) {
        throw new Error(`export_failed: unknown document ${docRef.id}`);
      }
      const format = outPath.toLowerCase().endsWith(".glb") ? "glb" : "gltf";
      return buildGltfExportSummary(doc, outPath, format);
    },
  };
}

export function createDrawingExporter(
  loadDoc: (ref: DocumentRef) => DocumentModel | null,
): DrawingExporter {
  const prepared = {
    textures: false,
    objects: false,
    views: false,
    export: false,
  };

  return {
    prepareTextures() {
      prepared.textures = true;
    },
    prepareObjects() {
      prepared.objects = true;
    },
    prepareViews() {
      prepared.views = true;
    },
    prepareExport() {
      prepared.export = true;
    },
    async exportFile(docRef, path, format) {
      const doc = loadDoc(docRef);
      if (!doc) {
        throw new Error(`export_failed: unknown document ${docRef.id}`);
      }
      if (!prepared.export) {
        this.prepareTextures(docRef);
        this.prepareObjects(docRef);
        this.prepareViews(docRef);
        this.prepareExport(docRef);
      }
      void toDocumentRef(doc);
      const flags = {
        textures: prepared.textures,
        objects: prepared.objects,
        views: prepared.views,
      };
      if (format === "ifc") {
        return bundleExportSummary(
          buildIfcExportSummary(doc, path, undefined, flags),
        );
      }
      if (format === "wrl") {
        return bundleExportSummary(buildWrlExportSummary(doc, path));
      }
      return bundleExportSummary(
        buildGltfExportSummary(
          doc,
          path,
          format === "glb" ? "glb" : "gltf",
          flags,
        ),
      );
    },
  };
}

/** Convenience: IFC type for a live document object. */
export function ifcCategoryForObject(
  doc: DocumentModel,
  ref: DocumentObjectRef,
  subtypeFlags?: number,
): IfcObjectCategory {
  const obj = findObject(doc, ref.id);
  if (!obj) return 0;
  return classifyIfcObjectType(subtypeFlags);
}
